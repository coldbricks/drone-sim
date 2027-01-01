// The physics of everything that breaks, as programs for the graphics card. The method is Augmented Vertex Block Descent (C. Giles, E. Diaz,
// C. Yuksel, SIGGRAPH 2025): thing after thing finds the place where all the forces on it are in balance, all things of one color at the same time.
// What touches or is glued together is held by up to four points, each with a force that is remembered from step to step.
// Thing 0 is the ground: it never moves. Thing 1 is the drone: it moves on its own.

import { AIR } from './fall.js';

/** A strong graphics card holds twice as many pieces, and four times as many joints between them: a wooden house has more than three for each of its pieces, and a street full of them ran out of joints first. That has to be known before anything else is read: the page says it in card.js, and the physics has it in its name. */
export const MANY = globalThis.MANY ?? (typeof WorkerGlobalScope !== 'undefined' && globalThis.name === 'many');
const twice = MANY ? 2 : 1;
export const SIZES = { things: twice * 32768, bonds: twice * twice * 98304, contacts: twice * 131072, cells: 262144, entries: twice * 524288, pairs: twice * 262144, hash: 524288, hits: twice * 1024, big: 64, colors: 16, grid: 1024, cell: 1.5, near: 32, wires: 192, places: twice * 12 };
const S = SIZES;

const HEAD = /* wgsl */`
const THINGS = ${S.things}u; const BONDS = ${S.bonds}u; const CONTACTS = ${S.contacts}u; const CELLS = ${S.cells}u; const ENTRIES = ${S.entries}u; const PAIRS = ${S.pairs}u; const HASH = ${S.hash}u; const HITS = ${S.hits}u;
const PLACES = ${S.places}; const WET = 65536.; const NONE = 0xffffffffu; const GLASS = 5u; const LAST = ${S.colors - 4}u; const SPILL = ${S.colors - 1}u; const GRID = ${S.grid}; const CELL = ${S.cell};
const NEAR = ${S.near}u; const FIRST = 2u * (BONDS + CONTACTS); const SIDE = FIRST + THINGS; const TOTAL = SIDE + NEAR * THINGS; const TURNS = TOTAL + 1u; // LAST, and two more after it: the turns of what is large. SPILL: the very last one, for what found no place in its own. Then: where in links the first bonds, the holds side by side, the number of contacts, and the things of every color are

struct Now { // the same for all steps of one go
  h: f32, n: u32, bonds: u32, nbig: u32,
  stiff: f32, grow: f32, fade: f32, settle: u32, // how stiff a joint is to begin with, how fast things get stiffer, how fast they forget that, 1 while a new building finds its rest
  push: vec4f, // gravity, and an earthquake; how much of a small swing dies in every step
  land: array<vec4f, PLACES>, // pictures of the ground, wherever something breaks: x and z of the corner, size of a cell, 1 if it is there
  blast: array<vec4f, 4>, // where and how far, which way and how fast, then who feels it: from one thing up to another, or everybody, how fast it whirls, and whether it pulls like a weight does, and last where it ends when it is a line
  storm: array<vec4f, 2>, // a tornado: where its middle is, how wide its core is and how fast the wind goes there, then how high the ground is, how high it reaches, and how fast all of it moves
  big: array<vec4u, ${S.big / 4}>, // what is too large for the cells, or too heavy for its neighbors. Whatever finds no place here is looked for in the cells like everything else
  rope: vec4f, // which thing hangs, how long; how many colors get a turn of their own; how far to go past the balance
  tune: vec4f, // stiffness to begin with and at most, how much force is remembered, how fast forces learn
  apart: vec4f, // of an overlap: which part of it goes in one step, how stiff, how fast at most, how much may stay
  room: array<vec4u, 4>, // for how many things of each color there is time
  late: vec4f, // once the worst is over: how hard wood rubs on wood. So much of every turn dies in a second, or a frame rocks on its last nail for a minute. y: 0 to 1, how tight everything is held that still trembles after that
  base: vec4f, // x: how low the cells begin: the land may lie anywhere, from the bottom of a canyon to its rim. y: how many wires hold something up, see guys()
  tears: vec4f, // x: within which part of its reach a blast tears every joint, y: only what is at least so high above it gets thrown up. z, w: how much of what a joint of concrete held its bars hold, pulled and sideways
  seas: array<vec4f, ${Math.ceil(S.places / 4)}>, // how high the water stands at each of these places, far below everything where there is none
}
struct Pose { p: vec4f, q: vec4f }
struct Motion { l: vec4f, a: vec4f } // meters and radians per second; l.w: how fast it fell a step ago
struct Step { l: vec4f, a: vec4f } // how far it goes in this step; l.w: how many holds it has, a.w: when it has its turn: color + 16 * place in the list of that color
struct Thing { half: vec3f, ball: f32, inertia: vec3f, mass: f32, home: vec3f, kind: u32, drag: f32, grip: f32, big: f32, pad: f32 } // big: it is on the list of those
struct Point { ra: vec3f, gap: f32, rb: vec3f, kn: f32, force: vec3f, kt: f32, slip: vec2f, gave: vec2f } // gave: 1 when a joint gives way in this step, pulled and sideways. For what only touches: x is 1 when it is a hit that begins with a force of its own, y is how fast the two came together there
struct Hold { a: u32, b: u32, n: u32, bonded: u32, normal: vec3f, grip: f32, pull: f32, shear: f32, unit: f32, fresh: f32, at: array<Point, 4> }
struct Memory { la: vec3f, kn: f32, lb: vec3f, kt: f32, force: vec3f, sticks: f32 }
struct Glue { normal: vec4f, /* w: how far it gives before it tears, or below 0: it is whole, and hangs on its bars once it cracks, see tough.js */ la: array<vec4f, 4>, lb: array<vec4f, 4> }
struct Box { lo: vec3f, big: f32, hi: vec3f, pad: f32 }
struct Entry { thing: u32, cell: u32, next: u32 }

fn turn(q: vec4f, v: vec3f) -> vec3f { let t = 2. * cross(q.xyz, v); return v + q.w * t + cross(q.xyz, t); }
fn back(q: vec4f, v: vec3f) -> vec3f { return turn(vec4f(-q.xyz, q.w), v); }
fn axes(q: vec4f) -> mat3x3f { return mat3x3f(turn(q, vec3f(1., 0., 0.)), turn(q, vec3f(0., 1., 0.)), turn(q, vec3f(0., 0., 1.))); }
fn many(q: vec4f, p: vec4f) -> vec4f { return vec4f(q.w * p.xyz + p.w * q.xyz + cross(q.xyz, p.xyz), q.w * p.w - dot(q.xyz, p.xyz)); }
/** A direction along a surface, the other one is across it. Forces are remembered in these from step to step, so they must not jump when a wall or a floor trembles: that happens only at a slope of 75 degrees, where hardly anything is. The same as in smash.js. */
/** Is that a number at all? Once in a hundred thousand steps the balance of a thing that is squeezed from all sides has none. Written down, it would spread from joint to joint, and a whole tower would be gone within a moment. Looked at bit by bit: a compiler may take it for granted that nothing like that exists. */
fn sane(v: vec3f) -> bool { let b = bitcast<vec3u>(v) & vec3u(0x7f800000u); return b.x != 0x7f800000u && b.y != 0x7f800000u && b.z != 0x7f800000u; }
fn side1(n: vec3f) -> vec3f { let v = select(vec3f(0., n.z, -n.y), vec3f(n.z, 0., -n.x), abs(n.y) < .25); return v * inverseSqrt(dot(v, v)); }
`;

/** Everything except the balance itself. */
export const WGSL = /* wgsl */`${HEAD}
@group(0) @binding(0) var<uniform> now: Now;
@group(0) @binding(1) var<storage, read_write> pose: array<Pose>;
@group(0) @binding(2) var<storage, read_write> motion: array<Motion>;
@group(0) @binding(3) var<storage, read_write> go: array<Step>;
@group(0) @binding(4) var<storage, read> things: array<Thing>;
@group(0) @binding(5) var<storage, read_write> marks: array<atomic<u32>>; // per thing: first contact, then its color, then 1 once it is gone, then how many of its joints broke, then how fast it was before this step
@group(0) @binding(6) var<storage, read_write> boxes: array<Box>;
@group(0) @binding(7) var<storage, read_write> holds: array<Hold>; // first the bonds, then the contacts
@group(0) @binding(8) var<storage, read_write> memory: array<Memory>; // four per contact
@group(0) @binding(9) var<storage, read_write> glue: array<Glue>;
@group(0) @binding(10) var<storage, read_write> links: array<vec2u>; // two per hold: the next one on the list of a thing, and what is on its other end; then the first bond of every thing; then all that hold right now, side by side: jumping through a list costs a wait for the memory every time
@group(0) @binding(11) var<storage, read_write> cells: array<atomic<u32>>;
@group(0) @binding(12) var<storage, read_write> entries: array<Entry>;
@group(0) @binding(13) var<storage, read_write> pairs: array<vec2u>;
@group(0) @binding(14) var<storage, read_write> hash: array<atomic<u32>>; // pair of things + 1, and after all those the contact
@group(0) @binding(15) var<storage, read_write> out: array<atomic<u32>>; // counters, then what was hit
@group(0) @binding(16) var land: texture_2d_array<f32>;

// counters
const C_ENTRIES = 0u; const C_PAIRS = 1u; const C_CONTACTS = 2u; const C_FAST = 3u; const C_DOWN = 4u; const C_MOVING = 5u; // of the last step
const C_HITS = 6u; const C_BROKEN = 7u; const C_DRONE = 8u; const C_CLASH = 9u; const C_COLORS = 10u; // of all steps in one go
const C_ARGS = 16u; // workgroups for the pairs, for the contacts and for the entries, three numbers each
const C_TURNS = 32u; // how many things each color has, in the last step
const HIT0 = 64u;

fn alive(i: u32) -> bool { return (things[i].kind & 0x10000u) != 0u && atomicLoad(&marks[2u * THINGS + i]) == 0u; }
fn brittle(i: u32) -> bool { return (things[i].kind & 0xffu) == GLASS; }
fn tear(k: u32) { atomicAdd(&marks[3u * THINGS + holds[k].a], 1u); atomicAdd(&marks[3u * THINGS + holds[k].b], 1u); holds[k].n = 0u; }
fn split(k: u32) { atomicAdd(&marks[3u * THINGS + holds[k].a], 1u); atomicAdd(&marks[3u * THINGS + holds[k].b], 1u); holds[k].pull *= now.tears.z; holds[k].shear *= now.tears.w; holds[k].fresh = 0.; glue[k].normal.w = -glue[k].normal.w; } // cracked: what is left are the bars
const TOUGH = array<f32, 9>(13., 22., 27., 1e6, 1e6, 1e6, 19., 6., 1e6); // brick concrete wood steel plastic glass stone plaster sheet: hit at this speed (m/s) by something as heavy as a wall it goes to pieces, some later than others
fn crushed(i: u32, energy: f32) -> bool { let k = things[i].kind; if (i < 2u || things[i].ball > 0. || (k & 0x20000u) != 0u) { return false; } let v = TOUGH[min(k & 0xffu, 8u)] * (.7 + 2.5 * fract(f32(i) * .754877666)); return energy > .5 * things[i].mass * v * v; }
fn driven(i: u32) -> bool { return i < 2u; }
fn count(c: u32) { atomicAdd(&out[c], 1u); }

// ------------------------------------------------ the ground

var<private> field: i32; // which of the pictures of the ground counts for the thing one looks at
/** The one whose middle is the closest: the page picks it the same way (on() in wreck.js). Beyond all of them the ground goes on as it is at the rim. */
fn stands(p: vec4f) { field = -1; var low = 1e9; for (var k = 0; k < PLACES; k++) { let l = now.land[k]; let r = .5 * f32(GRID) * l.z; let d = max(abs(p.x - l.x - r), abs(p.z - l.y - r)); if (l.w > 0. && d < low) { low = d; field = k; } } }
/** One of its heights. The bed of a lake or a river is written so much higher that one sees it is one. */
fn bed(i: vec2i) -> f32 { let h = textureLoad(land, i, field, 0).r; return select(h, h - WET, h > .5 * WET); }
fn height(x: f32, z: f32) -> f32 {
  if (field < 0) { return -1e6; }
  let l = now.land[field]; let c = clamp(vec2f(x - l.x, z - l.y) / l.z - .5, vec2f(0.), vec2f(f32(GRID) - 1.001)); let i = vec2i(floor(c)); let f = c - floor(c);
  return mix(mix(bed(i), bed(i + vec2i(1, 0)), f.x), mix(bed(i + vec2i(0, 1)), bed(i + vec2i(1, 1)), f.x), f.y);
}
fn slope(x: f32, z: f32) -> vec3f { let e = .3; return normalize(vec3f(height(x - e, z) - height(x + e, z), 2. * e, height(x, z - e) - height(x, z + e))); }

struct Out { normal: vec3f, gap: f32 }
/** The way out of the ground for a point: up, or sideways when it is deep inside a wall. Above it: how far away it is. */
fn wayOut(p: vec3f) -> Out {
  let y = height(p.x, p.z); let n = slope(p.x, p.z); var o = Out(n, (p.y - y) * n.y);
  if (y - p.y < .45 || o.gap > -.3) { return o; }
  for (var r = .25; r < 1.6; r += .25) { for (var k = 0; k < 8; k++) { let d = vec2f(cos(f32(k) * .7853982), sin(f32(k) * .7853982)); if (height(p.x + d.x * r, p.z + d.y * r) < p.y + .05) { return Out(vec3f(d.x, 0., d.y), -r); } } }
  return o;
}

/** Is there water on the map? A deep hole beside a lake has none. */
fn wet(x: f32, z: f32) -> bool { let l = now.land[field]; let i = vec2i(floor(vec2f(x - l.x, z - l.y) / l.z)); return all(i >= vec2i(0)) && all(i < vec2i(GRID)) && textureLoad(land, i, field, 0).r > .5 * WET; }
/** How high the water stands around there. */
fn sea() -> f32 { if (field < 0) { return -1e6; } return now.seas[field / 4][field % 4]; }
/** Is it in a lake or a river? The ground lies far under the water there (wreck-worker.js), so a cellar right beside it stays dry. */
fn soaked(p: vec3f, tall: f32) -> bool { let s = sea(); return s > -1e5 && p.y - tall < s && height(p.x, p.z) < s - 3.5 && wet(p.x, p.z); }

/** How much of a thing one sees from a direction, in square meters. a: its axes. */
fn front(t: Thing, a: mat3x3f, way: vec3f) -> f32 { if (t.ball > 0.) { return 3.14 * t.ball * t.ball; } return 4. * (t.half.y * t.half.z * abs(dot(a[0], way)) + t.half.x * t.half.z * abs(dot(a[1], way)) + t.half.x * t.half.y * abs(dot(a[2], way))); }

// ------------------------------------------------ what is close to what

@compute @workgroup_size(64) fn predict(@builtin(global_invocation_id) id: vec3u) {
  let i = id.x;
  if (i >= now.n) { return; }
  atomicStore(&marks[i], links[FIRST + i].x); // contacts come in front of the bonds
  if (i == 0u || !alive(i)) { go[i] = Step(vec4f(0.), vec4f(0.)); boxes[i] = Box(vec3f(1e9), 0., vec3f(-1e9), 0.); return; }
  let t = things[i]; let x = pose[i]; var m = motion[i]; let h = now.h; let a = axes(x.q); let tall = select(abs(a[0].y) * t.half.x + abs(a[1].y) * t.half.y + abs(a[2].y) * t.half.z, t.ball, t.ball > 0.); stands(x.p);
  if (i > 1u && soaked(x.p.xyz, tall)) { // water carries it, more or less, and slows it down. What is hollow fills up
    let bulk = select(8. * t.half.x * t.half.y * t.half.z, 4.19 * t.ball * t.ball * t.ball, t.ball > 0.); let made = t.kind & 0xffu; let dense = max(t.mass / max(1000. * bulk, 1e-6), select(.3, 1.25, made == 3u || made == GLASS || made == 8u));
    let part = clamp((sea() - x.p.y + tall) / (2. * tall), 0., 1.); let less = exp(-h * part * (.7 + .55 * length(m.l.xyz) / (dense * max(tall, .05))));
    m = Motion(vec4f(m.l.xyz * less + vec3f(0., h * 9.81 * part / dense, 0.), m.l.w), vec4f(m.a.xyz * exp(-h * part * 2.2), m.a.w)); motion[i] = m;
  }
  let quick = max(length(m.l.xyz) + length(m.a.xyz) * length(t.half), 0.);
  if (now.blast[0].w > 0. && i > 1u && feels(i)) { // something burst here: it throws everything around it out of the way
    let d = x.p.xyz - heart(x.p.xyz); let far = length(d); let k = 1. - far / now.blast[0].w;
    if (k > 0.) { // pressure is a force for every square meter: a sheet of drywall is gone long before a pillar moves
      let light = sqrt(150. * front(t, a, d / max(far, 1e-3)) / t.mass); let gets = select(clamp(light, .8, 2.6), clamp(light, .08, 1.), t.ball > 0.) * select(1., .6, (t.kind & 0x800000u) != 0u); // the wind goes through a mast
      if (now.blast[2].w > 0.) { // what pulls like a weight does that to a pillar just like to a sheet of paper, and holds back whatever flies past it
        m.l = vec4f(m.l.xyz * (1. - .06 * k) + k * (now.blast[1].xyz + now.blast[1].w * d / (far + .2) + now.blast[2].z * vec3f(d.z, 0., -d.x) / (far + .2)), m.l.w); motion[i] = m;
      } else {
      m.l = vec4f(m.l.xyz + k * gets * (now.blast[1].xyz * select(0., 1., d.y >= now.tears.y) + now.blast[1].w * d / (far + .2) + now.blast[2].z * vec3f(d.z, 0., -d.x) / (far + .2)), m.l.w); motion[i] = m; }
    }
  }
  if (now.storm[0].w > 0. && i > 1u) { // the wind pushes at whatever stands in it, and what is light goes along
    let q = x.p.xz - now.storm[0].xy; if (dot(q, q) < 62500. && x.p.y < now.storm[1].y) {
      let rel = gale(x.p.xyz) - m.l.xyz; let fast = length(rel); let held = select(1., .5, length(m.l.xyz) < 1.5); // in a house that still stands most of it has walls around it
      if (fast > 6.) { m.l = vec4f(m.l.xyz + min(.3, h * .66 * fast * held * front(t, a, rel / fast) / t.mass) * rel, m.l.w); motion[i] = m; }
    }
  }
  atomicStore(&marks[4u * THINGS + i], bitcast<u32>(max(quick, length(m.l.xyz))));
  let fall = clamp(-(m.l.y - m.l.w) / h / 9.81, 0., 1.); // what is held does not fall: starting from there it needs fewer rounds
  go[i] = Step(vec4f(h * m.l.xyz + select(h * h * fall * now.push.xyz, vec3f(0.), i == 1u), 0.), vec4f(h * m.a.xyz, 0.));
  let e = select(abs(a[0]) * t.half.x + abs(a[1]) * t.half.y + abs(a[2]) * t.half.z, vec3f(t.ball), t.ball > 0.) + .02 + h * length(m.a.xyz) * .5 * length(t.half);
  let far = h * m.l.xyz; boxes[i] = Box(x.p.xyz - e + min(far, vec3f(0.)), t.big, x.p.xyz + e + max(far, vec3f(0.)), 0.);
}

/** The cells go on without an end, and after a mile their numbers begin anew: two things that far apart may have the same one, and never touch. */
/** The closest spot of what bursts: one point, or somewhere along a line. */
fn heart(p: vec3f) -> vec3f { let a = now.blast[0].xyz; if (now.blast[3].w == 0.) { return a; } let u = now.blast[3].xyz - a; return a + clamp(dot(p - a, u) / max(dot(u, u), 1e-6), 0., 1.) * u; }
/** The wind of a tornado at a spot, against the clock as seen from above, as it is north of the equator. The same as in twister.js. */
fn gale(p: vec3f) -> vec3f {
  let s = now.storm[0]; let q = p.xz - s.xy; let r = max(length(q), .5); let u = q / r; let high = max(0., p.y - now.storm[1].x); let turns = s.w * select(pow(s.z / r, .7), r / s.z, r < s.z);
  return vec3f(u.y, 0., -u.x) * turns - vec3f(u.x, 0., u.y) * turns * (.15 + .5 * exp(-high / 30.)) + vec3f(now.storm[1].z, s.w * .5 * exp(-r * r / (1.7 * s.z * s.z)), now.storm[1].w);
}
fn feels(i: u32) -> bool { let who = now.blast[2]; return who.y == 0. || (f32(i) >= who.x && f32(i) < who.y); }
fn cellOf(p: vec3f) -> vec3i { return vec3i(floor((p - vec3f(0., now.base.x, 0.)) / CELL)); }
fn packed(c: vec3i) -> u32 { let k = vec3u(c) & vec3u(1023u); return k.x | (k.y << 10u) | (k.z << 20u); }
fn bucket(c: u32) -> u32 { var h = c * 0x9E3779B1u; h ^= h >> 15u; h *= 0x85EBCA77u; h ^= h >> 13u; return h % CELLS; }

@compute @workgroup_size(64) fn insert(@builtin(global_invocation_id) id: vec3u) {
  let i = id.x;
  if (i == 0u || i >= now.n) { return; }
  let b = boxes[i];
  if (b.lo.x > b.hi.x || b.big > 0.) { return; }
  let lo = cellOf(b.lo); let hi = min(cellOf(b.hi), lo + 5);
  for (var z = lo.z; z <= hi.z; z++) { for (var y = lo.y; y <= hi.y; y++) { for (var x = lo.x; x <= hi.x; x++) {
    let e = atomicAdd(&out[C_ENTRIES], 1u);
    if (e >= ENTRIES) { return; }
    let c = packed(vec3i(x, y, z));
    entries[e] = Entry(i, c, atomicExchange(&cells[bucket(c)], e + 1u));
  } } }
}

fn glued(a: u32, b: u32) -> bool {
  var l = links[FIRST + a].x;
  while (l != NONE) { let e = links[l]; if (e.y == b && holds[l >> 1u].n > 0u) { return true; } l = e.x; }
  return false;
}
fn lies(leaves: u32, on: u32) -> bool { return (leaves & 0x280000u) == 0x280000u && (on & 0x180000u) == 0u; }
fn meets(a: u32, b: u32) -> bool { // parts of the drone and the drone itself leave each other alone, and leaves only stop what is large and heavy, until their tree comes down: then they lie on everything that is no tree
  let ka = things[a].kind; let kb = things[b].kind;
  if (((ka | kb) & 0x80000u) != 0u && a > 1u && b > 1u && things[a].ball < .3 && things[b].ball < .3 && !lies(ka, kb) && !lies(kb, ka)) { return false; }
  return ((ka | kb) & 0x20000u) == 0u || (a > 1u && b > 1u && (ka & kb & 0x20000u) == 0u);
}
/** Still held by every joint it had. Two like that in the same building (and joined to it: a sofa is not) stay out of each other's way by themselves: what touches in a wall needs no contact until something breaks. */
fn intact(i: u32) -> bool { return (things[i].kind & 0xff00u) != 0u && (things[i].kind & 0x40000u) == 0u && atomicLoad(&marks[3u * THINGS + i]) == 0u && links[FIRST + i].x != NONE; }
fn pair(a: u32, b: u32) { if (!meets(a, b)) { return; } if (((things[a].kind ^ things[b].kind) & 0xff00u) == 0u && intact(a) && intact(b)) { let v = motion[a].l.xyz - motion[b].l.xyz; if (dot(v, v) < 1.) { return; } } if (glued(a, b)) { return; } let k = atomicAdd(&out[C_PAIRS], 1u); if (k < PAIRS) { pairs[k] = vec2u(min(a, b), max(a, b)); } }
fn over(a: Box, b: Box) -> bool { return all(a.lo <= b.hi) && all(b.lo <= a.hi); }

@compute @workgroup_size(64) fn meet(@builtin(global_invocation_id) id: vec3u) {
  if (id.x >= min(atomicLoad(&out[C_ENTRIES]), ENTRIES)) { return; }
  let e = entries[id.x]; let a = boxes[e.thing]; var l = e.next;
  while (l != 0u) {
    let f = entries[l - 1u];
    if (f.cell == e.cell && f.thing != e.thing) { let b = boxes[f.thing]; if (over(a, b) && packed(cellOf(max(a.lo, b.lo))) == e.cell) { pair(e.thing, f.thing); } } // in the first cell both are in, so only once
    l = f.next;
  }
}

fn bigOne(k: u32) -> u32 { return now.big[k / 4u][k % 4u]; }
@compute @workgroup_size(64) fn meetBig(@builtin(global_invocation_id) id: vec3u) {
  let i = id.x;
  if (i == 0u || i >= now.n) { return; }
  let a = boxes[i];
  if (a.lo.x > a.hi.x) { return; }
  for (var k = 0u; k < now.nbig; k++) { let j = bigOne(k); if (j != i && (a.big == 0. || i < j) && over(a, boxes[j])) { pair(i, j); } }
}

@compute @workgroup_size(1) fn argsEntries() { let n = min(atomicLoad(&out[C_ENTRIES]), ENTRIES); atomicStore(&out[C_ARGS + 8u], (n + 63u) / 64u); atomicStore(&out[C_ARGS + 9u], 1u); atomicStore(&out[C_ARGS + 10u], 1u); }
@compute @workgroup_size(1) fn argsPairs() { let n = min(atomicLoad(&out[C_PAIRS]), PAIRS); atomicStore(&out[C_ARGS], (n + 63u) / 64u); atomicStore(&out[C_ARGS + 1u], 1u); atomicStore(&out[C_ARGS + 2u], 1u); }
@compute @workgroup_size(1) fn argsContacts() { let n = min(atomicLoad(&out[C_CONTACTS]), CONTACTS); atomicStore(&out[C_ARGS + 4u], (n + 63u) / 64u); atomicStore(&out[C_ARGS + 5u], 1u); atomicStore(&out[C_ARGS + 6u], 1u); links[TOTAL] = vec2u(n, 0u); }

// ------------------------------------------------ where they touch

struct Touch { a: vec3f, gap: f32, b: vec3f } // a point on each of both, from their middles
var<private> spots: array<Touch, 8>;
var<private> found: u32;

fn shape(i: u32) -> mat3x3f { return axes(pose[i].q); }

/** Two boxes: the direction in which they overlap least, and the corners of the patch where they touch. Gives the direction from b to a. */
fn boxes2(i: u32, j: u32, room: f32) -> vec3f {
  let A = shape(i); let B = shape(j); let ha = things[i].half; let hb = things[j].half; let d = pose[i].p.xyz - pose[j].p.xyz;
  found = 0u;
  var best = -1e9; var which = 0; var L = vec3f(0.);
  for (var k = 0; k < 3; k++) { let s = abs(dot(d, A[k])) - ha[k] - dot(hb, abs(vec3f(dot(A[k], B[0]), dot(A[k], B[1]), dot(A[k], B[2])))); if (s > room) { return L; } if (s > best) { best = s; which = k; L = A[k]; } }
  for (var k = 0; k < 3; k++) { let s = abs(dot(d, B[k])) - hb[k] - dot(ha, abs(vec3f(dot(B[k], A[0]), dot(B[k], A[1]), dot(B[k], A[2])))); if (s > room) { return L; } if (s > best + .001) { best = s; which = 3 + k; L = B[k]; } }
  let flat = best;
  for (var k = 0; k < 3; k++) { for (var m = 0; m < 3; m++) {
    let c = cross(A[k], B[m]); let l = length(c);
    if (l < .05) { continue; }
    let x = c / l; let s = abs(dot(d, x)) - dot(ha, abs(vec3f(dot(x, A[0]), dot(x, A[1]), dot(x, A[2])))) - dot(hb, abs(vec3f(dot(x, B[0]), dot(x, B[1]), dot(x, B[2]))));
    if (s > room) { return L; }
    if (s > best && s > flat + .004 + .06 * abs(flat)) { best = s; which = 6 + 3 * k + m; L = x; }
  } }
  let n = select(-L, L, dot(d, L) >= 0.);
  if (which >= 6) { // edge on edge
    let k = (which - 6) / 3; let m = (which - 6) % 3; var p = pose[i].p.xyz; var q = pose[j].p.xyz;
    for (var x = 0; x < 3; x++) { if (x != k) { p += A[x] * ha[x] * select(1., -1., dot(n, A[x]) > 0.); } if (x != m) { q += B[x] * hb[x] * select(-1., 1., dot(n, B[x]) > 0.); } }
    let u = A[k]; let v = B[m]; let w = p - q; let b = dot(u, v); let e = dot(u, w); let f = dot(v, w); let D = max(1. - b * b, 1e-4);
    p += u * clamp((b * f - e) / D, -ha[k], ha[k]); q += v * clamp((f - b * e) / D, -hb[m], hb[m]);
    spots[0] = Touch(p - pose[i].p.xyz, best, q - pose[j].p.xyz); found = 1u; return n;
  }
  // face on something: that face, seen from above, cuts off what sticks out of the other one's face
  let own = which < 3; let k = which % 3; let R = select2(B, A, own); let I = select2(A, B, own); let hr = select(hb, ha, own); let hi = select(ha, hb, own); let up = select(n, -n, own); // away from the face
  let cr = select(pose[j].p.xyz, pose[i].p.xyz, own); let ci = select(pose[i].p.xyz, pose[j].p.xyz, own); let e1 = R[(k + 1) % 3]; let e2 = R[(k + 2) % 3]; let r = vec2f(hr[(k + 1) % 3], hr[(k + 2) % 3]); let top = cr + up * hr[k];
  let g = vec3f(dot(I[0], up), dot(I[1], up), dot(I[2], up)); var m = 0; if (abs(g.y) > abs(g.x)) { m = 1; } if (abs(g.z) > abs(g[m])) { m = 2; }
  let mid = ci - I[m] * hi[m] * sign(g[m]) - top; let u = I[(m + 1) % 3] * hi[(m + 1) % 3]; let v = I[(m + 2) % 3] * hi[(m + 2) % 3];
  let M = vec3f(dot(mid, e1), dot(mid, e2), dot(mid, up)); let U = vec3f(dot(u, e1), dot(u, e2), dot(u, up)); let V = vec3f(dot(v, e1), dot(v, e2), dot(v, up));
  var poly: array<vec3f, 9>; var next: array<vec3f, 9>; var c = 4;
  poly[0] = M + U + V; poly[1] = M - U + V; poly[2] = M - U - V; poly[3] = M + U - V;
  for (var s = 0; s < 4; s++) {
    let ax = s / 2; let sg = select(-1., 1., s % 2 == 0); let lim = r[ax]; var q = 0;
    for (var x = 0; x < c; x++) {
      let a = poly[x]; let b = poly[(x + 1) % c]; let da = lim - sg * a[ax]; let db = lim - sg * b[ax];
      if (da >= 0. && q < 9) { next[q] = a; q++; }
      if (((da > 0. && db < 0.) || (da < 0. && db > 0.)) && q < 9) { next[q] = mix(a, b, da / (da - db)); q++; }
    }
    c = min(q, 9); poly = next;
    if (c == 0) { return n; }
  }
  // of those the deepest, the one farthest from it, and the ones farthest to both sides
  var p0 = 0; var used = 0; for (var x = 0; x < c; x++) { if (poly[x].z < poly[p0].z - 1e-4) { p0 = x; } if (poly[x].z < room) { used++; } }
  if (used == 0) { return n; }
  if (best > -.004) { var lo = vec2f(1e9); var hi2 = vec2f(-1e9); for (var x = 0; x < c; x++) { lo = min(lo, poly[x].xy); hi2 = max(hi2, poly[x].xy); } let w = hi2 - lo; if (min(w.x, w.y) < .006 && room < .03) { return n; } } // only along an edge, and nothing moves: neighbors in a wall
  var pick = array<i32, 4>(p0, -1, -1, -1); var far = 1e-4; var hiA = 1e-4; var loA = -1e-4;
  for (var x = 0; x < c; x++) { if (poly[x].z < room) { let w = poly[x].xy - poly[p0].xy; if (dot(w, w) > far) { far = dot(w, w); pick[1] = x; } } }
  if (pick[1] >= 0) { let w = poly[pick[1]].xy - poly[p0].xy; for (var x = 0; x < c; x++) { if (poly[x].z < room) { let y = poly[x].xy - poly[p0].xy; let area = w.x * y.y - w.y * y.x; if (area > hiA) { hiA = area; pick[2] = x; } if (area < loA) { loA = area; pick[3] = x; } } } }
  for (var x = 0; x < 4; x++) { if (pick[x] >= 0) {
    let y = poly[pick[x]]; let on = top + e1 * y.x + e2 * y.y; let off = on + up * y.z;
    spots[found] = Touch(select(off, on, own) - pose[i].p.xyz, y.z, select(on, off, own) - pose[j].p.xyz); found++;
  } }
  return n;
}
fn select2(a: mat3x3f, b: mat3x3f, c: bool) -> mat3x3f { if (c) { return b; } return a; }

fn ballBox(i: u32, j: u32) -> vec3f { // i is the ball
  let q = pose[j].q; let p = back(q, pose[i].p.xyz - pose[j].p.xyz); let h = things[j].half; let c = clamp(p, -h, h); let d = p - c; let l = length(d); let r = things[i].ball;
  var n: vec3f; var gap: f32; var on = c;
  if (l > 1e-5) { n = d / l; gap = l - r; } else { let s = h - abs(p); if (s.x < s.y && s.x < s.z) { n = vec3f(sign(p.x), 0., 0.); on.x = h.x * n.x; gap = -s.x - r; } else if (s.y < s.z) { n = vec3f(0., sign(p.y), 0.); on.y = h.y * n.y; gap = -s.y - r; } else { n = vec3f(0., 0., sign(p.z)); on.z = h.z * n.z; gap = -s.z - r; } }
  n = turn(q, n); spots[0] = Touch(-n * r, gap, turn(q, on)); found = 1u;
  return n;
}

fn slot(key: u32) -> u32 { var h = key * 0x9E3779B1u; h ^= h >> 16u; h *= 0xC2B2AE35u; h ^= h >> 15u; return h % HASH; }
fn recall(key: u32) -> u32 { var s = slot(key); for (var k = 0; k < 24; k++) { let v = atomicLoad(&hash[s]); if (v == key + 1u) { return atomicLoad(&hash[HASH + s]); } if (v == 0u) { return NONE; } s = (s + 1u) % HASH; } return NONE; }

/** Writes down that two things touch, with the forces from the step before where the same points touched. */
fn touching(a: u32, b: u32, n: vec3f) {
  if (found == 0u) { return; }
  let c = atomicAdd(&out[C_CONTACTS], 1u);
  if (c >= CONTACTS) { return; }
  let k = BONDS + c; let ta = things[a]; let tb = things[b]; let ma = select(ta.mass, 1e9, a == 1u); let mb = select(tb.mass, 1e9, b < 2u); let unit = ma * mb / (ma + mb) / (now.h * now.h);
  let was = recall(a * THINGS + b); let va = motion[a]; let vb = motion[b]; let xa = pose[a]; let xb = pose[b]; let t1 = side1(n); let t2 = cross(n, t1);
  var H: Hold; H.a = a; H.b = b; H.n = found; H.bonded = 0u; H.normal = n; H.grip = sqrt(ta.grip * tb.grip); H.pull = 0.; H.shear = 0.; H.unit = unit; H.fresh = 0.;
  let soft = ((ta.kind | tb.kind) & 0x80000u) != 0u && a > 1u && b > 1u && ta.ball < .3 && tb.ball < .3; if (soft) { let own = (ta.kind & 0x80000u) != 0u; H.pull = -3. * 9.81 * select(tb.mass, ta.mass, own) * min(1., face(select(ta.half, tb.half, own)) / face(select(tb.half, ta.half, own))) / f32(found); } // see press(). A crown holds three times what it weighs, spread over all it lies on
  // What was put into something else, a house around a tree or a ball in the air, does not blow it apart: the two leave each other alone until they are out of each other
  if (a > 1u && b > 1u && ((ta.kind ^ tb.kind) & 0xff00u) != 0u) {
    var deep = 0.; for (var x = 0u; x < found; x++) { deep = min(deep, spots[x].gap); }
    if (was == NONE) { if (deep < -.08 - now.h * (length(va.l.xyz - vb.l.xyz) + length(va.a.xyz) * length(ta.half) + length(vb.a.xyz) * length(tb.half))) { H.bonded = 2u; } } else if (memory[4u * was].sticks > 1.5) { H.bonded = 2u; }
    if (H.bonded == 2u) { H.n = 0u; holds[k] = H; return; }
  }
  var hard = 0.;
  for (var x = 0u; x < found; x++) {
    var p: Point; p.ra = spots[x].a; p.rb = spots[x].b; p.gap = spots[x].gap; p.kn = unit * now.tune.x; p.kt = unit * now.tune.x * .7; p.force = vec3f(0.); p.slip = vec2f(0.);
    if (was != NONE) {
      let la = back(xa.q, p.ra); let lb = back(xb.q, p.rb); var near = .0036; var y = 0u;
      for (var m = 0u; m < 4u; m++) { let o = memory[4u * was + m]; if (o.kn > 0.) { let d = select(la - o.la, lb - o.lb, b > 0u && things[b].mass < ta.mass); if (dot(d, d) < near) { near = dot(d, d); y = m + 1u; } } }
      if (y > 0u) {
        let o = memory[4u * was + y - 1u]; p.force = o.force * now.tune.z; p.kn = max(p.kn, o.kn * now.fade); p.kt = max(p.kt, o.kt * now.fade);
        if (o.sticks > 0.) { // it did not slide: the same two spots still belong together
          p.ra = turn(xa.q, o.la); if (b > 0u) { p.rb = turn(xb.q, o.lb); } else { p.rb = o.lb; }
          let d = xa.p.xyz + p.ra - xb.p.xyz - p.rb; p.gap = dot(d, n); p.slip = vec2f(dot(d, t1), dot(d, t2));
          if (dot(p.slip, p.slip) > .0009) { p.ra = spots[x].a; p.rb = spots[x].b; p.gap = spots[x].gap; p.slip = vec2f(0.); }
        }
      }
    }
    p.gave.y = -dot(n, va.l.xyz + cross(va.a.xyz, p.ra) - vb.l.xyz - cross(vb.a.xyz, p.rb)); hard = max(hard, p.gave.y);
    H.at[x] = p;
  }
  if (hard > .5 && !soft && max(ta.ball, tb.ball) > .3) { // a ball hits something: it begins with the very force that stops the two, the same for both. From nothing each would find a force of its own, and in the few rounds there are they would not agree. Not for boards: one that lies between eight others would be stopped eight times
    for (var x = 0u; x < found; x++) {
      let p = H.at[x]; let over = now.h * p.gave.y - max(p.gap, 0.); if (over <= 0.) { continue; }
      let sa = back(xa.q, cross(p.ra, n)); let sb = back(xb.q, cross(p.rb, n)); let light = select(1. / ta.mass + dot(sa, sa / ta.inertia), 0., a == 1u) + select(1. / tb.mass + dot(sb, sb / tb.inertia), 0., b < 2u);
      let need = over / (light * now.h * now.h * f32(found)); if (need > p.force.x) { H.at[x].force.x = need; H.at[x].gave.x = 1.; } // see ready()
    }
  }
  if (was == NONE && hard > 5. && !soft && now.settle == 0u && H.at[0].gap < hard * now.h) { let e = .5 * unit * now.h * now.h * hard * hard; H.fresh = select(0., 1., crushed(a, e)) + select(0., 2., crushed(b, e)); }
  holds[k] = H;
  links[2u * k] = vec2u(atomicExchange(&marks[a], 2u * k), b);
  if (b > 0u) { links[2u * k + 1u] = vec2u(atomicExchange(&marks[b], 2u * k + 1u), a); }
  if (was == NONE && hard > .7 && now.settle == 0u && H.at[0].gap < hard * now.h) { let light = select(a, b, b > 0u && tb.mass < ta.mass); hit(xa.p.xyz + H.at[0].ra, .5 * unit * now.h * now.h * hard * hard, things[light].kind & 0xffu, hard, light); }
  if (a == 1u && hard > 0. && H.at[0].gap < hard * now.h) { atomicMax(&out[C_DRONE], u32(hard * 1000.)); }
}

fn face(h: vec3f) -> f32 { return max(h.x * h.y, max(h.y * h.z, h.x * h.z)); } // the largest side of a box, as a part of the same for all

/** For the ears, and for dust. what: the material, 0x100: a joint broke, 0x200: the whole thing went to pieces, 0x400: it fell into the water; then energy is its mass. 0x800: a wire snapped, who: THINGS and its number. */
fn hit(p: vec3f, energy: f32, what: u32, speed: f32, who: u32) {
  let k = atomicAdd(&out[C_HITS], 1u); let o = HIT0 + 8u * (k % HITS);
  atomicStore(&out[o], bitcast<u32>(p.x)); atomicStore(&out[o + 1u], bitcast<u32>(p.y)); atomicStore(&out[o + 2u], bitcast<u32>(p.z)); atomicStore(&out[o + 3u], bitcast<u32>(energy)); atomicStore(&out[o + 4u], what); atomicStore(&out[o + 5u], bitcast<u32>(speed)); atomicStore(&out[o + 6u], who);
}

@compute @workgroup_size(64) fn touch(@builtin(global_invocation_id) id: vec3u) {
  if (id.x >= min(atomicLoad(&out[C_PAIRS]), PAIRS)) { return; }
  let p = pairs[id.x]; var a = p.x; var b = p.y; let ra = things[a].ball; let rb = things[b].ball;
  let v = motion[a].l.xyz - motion[b].l.xyz; let room = .02 + min(now.h * length(v), .5);
  if (ra == 0. && rb == 0.) { let n = boxes2(a, b, room); touching(a, b, n); return; }
  if (ra > 0. && rb > 0.) { let d = pose[a].p.xyz - pose[b].p.xyz; let l = length(d); let gap = l - ra - rb; if (gap < room) { let n = d / max(l, 1e-4); spots[0] = Touch(-n * ra, gap, n * rb); found = 1u; touching(a, b, n); } return; }
  if (ra == 0.) { let t = a; a = b; b = t; }
  let n = ballBox(a, b); if (spots[0].gap < room) { touching(a, b, n); }
}

@compute @workgroup_size(64) fn stand(@builtin(global_invocation_id) id: vec3u) { // on the ground
  let i = id.x;
  if (i < 2u || i >= now.n || !alive(i)) { return; }
  let t = things[i]; let x = pose[i]; let room = .02 + min(now.h * length(motion[i].l.xyz), .5); let top = boxes[i]; stands(x.p);
  if (top.lo.y > height(x.p.x, x.p.z) + 12.) { return; }
  if (t.ball > 0.) {
    let o = wayOut(x.p.xyz - vec3f(0., t.ball, 0.)); let g = height(x.p.x, x.p.z); let n = slope(x.p.x, x.p.z); let gap = (x.p.y - g) * n.y - t.ball;
    if (gap < room) { spots[0] = Touch(-n * t.ball, gap, x.p.xyz - n * (t.ball + gap)); found = 1u; touching(i, 0u, n); }
    for (var k = 0; k < 8; k++) { // walls around it
      let d = vec2f(cos(f32(k) * .7853982), sin(f32(k) * .7853982));
      for (var r = .25 * t.ball; r <= t.ball; r += .25 * t.ball) { let q = x.p.xz + d * r; if (height(q.x, q.y) > x.p.y + .3 * t.ball) { let m = vec3f(-d.x, 0., -d.y); spots[0] = Touch(-m * t.ball, r - t.ball, x.p.xyz - m * r); found = 1u; touching(i, 0u, m); return; } }
    }
    return;
  }
  let R = axes(x.q); var gaps: array<f32, 8>; var at: array<vec3f, 8>; var low = 0; var n = vec3f(0., 1., 0.);
  for (var k = 0; k < 8; k++) {
    let r = R * (t.half * vec3f(select(-1., 1., (k & 1) != 0), select(-1., 1., (k & 2) != 0), select(-1., 1., (k & 4) != 0))); let o = wayOut(x.p.xyz + r);
    at[k] = r; gaps[k] = o.gap; if (o.gap < gaps[low] || k == 0) { low = k; n = o.normal; }
  }
  if (gaps[low] > room) { return; }
  found = 0u;
  for (var m = 0; m < 4; m++) { // the four lowest corners
    var b = -1; for (var k = 0; k < 8; k++) { if (gaps[k] < room && (b < 0 || gaps[k] < gaps[b])) { b = k; } }
    if (b < 0) { break; }
    spots[found] = Touch(at[b], gaps[b], x.p.xyz + at[b] - n * gaps[b]); found++; gaps[b] = 1e9;
  }
  touching(i, 0u, n);
}

/** Bonds go along with what they hold. */
@compute @workgroup_size(64) fn bind(@builtin(global_invocation_id) id: vec3u) {
  let k = id.x;
  if (k >= now.bonds || holds[k].n == 0u) { return; }
  let a = holds[k].a; let b = holds[k].b; if (!alive(a) || (b > 0u && !alive(b))) { holds[k].n = 0u; return; }
  let xa = pose[a]; let xb = pose[b]; let g = glue[k]; let n = turn(xa.q, g.normal.xyz); let t1 = side1(n); let t2 = cross(n, t1); let unit = holds[k].unit;
  holds[k].normal = n;
  if (now.blast[0].w > 0. && feels(a)) { let c = xa.p.xyz + turn(xa.q, g.la[0].xyz); let near = length(c - heart(c)) / (now.blast[0].w * now.tears.x); if (near < 1.) { if (g.normal.w < 0. && near > .6) { split(k); } else if (g.normal.w < .1 || near < .5) { tear(k); return; } } } // steel buckles where concrete is gone, and a bit farther away that hangs on its bars
  for (var x = 0u; x < holds[k].n; x++) {
    let ra = turn(xa.q, g.la[x].xyz); var rb = g.lb[x].xyz; if (b > 0u) { rb = turn(xb.q, rb); }
    let d = xa.p.xyz + ra - xb.p.xyz - rb; let o = holds[k].at[x];
    holds[k].at[x].ra = ra; holds[k].at[x].rb = rb; holds[k].at[x].gap = dot(d, n); holds[k].at[x].slip = vec2f(dot(d, t1), dot(d, t2));
    holds[k].at[x].kn = max(unit * now.stiff, o.kn * now.fade); holds[k].at[x].kt = max(unit * now.stiff, o.kt * now.fade);
  }
}

@compute @workgroup_size(1) fn hang() { // the ball on a cable
  let i = u32(now.rope.x);
  if (i == 0u || !alive(i)) { return; }
  let d = pose[1].p.xyz - pose[i].p.xyz; let l = length(d); let c = atomicAdd(&out[C_CONTACTS], 1u);
  if (c >= CONTACTS || l < 1e-3) { return; }
  let k = BONDS + c; let unit = things[i].mass / (now.h * now.h); let n = d / l;
  var H: Hold; H.a = i; H.b = 1u; H.n = 1u; H.normal = n; H.unit = unit; H.at[0].gap = now.rope.y - l; H.at[0].kn = unit; H.at[0].kt = 0.; H.at[0].force = vec3f(things[i].mass * 9.81 * step(now.rope.y * .98, l), 0., 0.); H.at[0].ra = vec3f(0.); H.at[0].rb = vec3f(0.);
  holds[k] = H; links[2u * k] = vec2u(atomicExchange(&marks[i], 2u * k), 1u);
}

// ------------------------------------------------ neighbors get different colors

fn rank(i: u32) -> u32 { return i * 0x9E3779B1u; } // who gives way: mixed up, or it would take one round per thing in a row
fn colorAt(i: u32) -> u32 { return atomicLoad(&marks[THINGS + i]); }
/** The wires that hold up a mast. Each is a contact turned around: a spring that pulls as soon as it is tight, and never pushes. They stand behind the things: half is where it is fixed to its thing, inertia the spot in the ground, kind the thing, ball how long it is when nothing pulls, mass how many newtons it holds: by then a strand of steel is three quarters of a percent longer.
 *  Behind the marks of the things is what each of them carried a step ago, or SNAPPED. */
const SNAPPED = 0xffffffffu;
@compute @workgroup_size(16) fn guys(@builtin(global_invocation_id) id: vec3u) {
  let w = id.x; if (f32(w) >= now.base.y) { return; }
  let t = things[THINGS + w]; let i = t.kind; let was = atomicLoad(&marks[5u * THINGS + w]);
  if (i < 2u || was == SNAPPED || !alive(i)) { return; }
  let ra = turn(pose[i].q, t.half); let d = t.inertia - pose[i].p.xyz - ra; let l = length(d);
  if (l < .98 * t.ball || l < 1e-3) { atomicStore(&marks[5u * THINGS + w], 0u); return; } // it hangs loose
  let c = atomicAdd(&out[C_CONTACTS], 1u); if (c >= CONTACTS) { return; }
  let k = BONDS + c; let stiff = 130. * t.mass / t.ball;
  var H: Hold; H.a = i; H.b = 0u; H.n = 1u; H.normal = d / l; H.unit = stiff; H.pull = -3. * t.mass; H.fresh = 4.; H.at[0].gap = t.ball - l; H.at[0].kn = stiff; H.at[0].force = vec3f(max(0., stiff * (l - t.ball)), 0., 0.); H.at[0].ra = ra; H.at[0].rb = t.inertia; H.at[1].ra = vec3f(f32(w), 0., 0.);
  holds[k] = H; links[2u * k] = vec2u(atomicExchange(&marks[i], 2u * k), 0u);
}

@compute @workgroup_size(64) fn color(@builtin(global_invocation_id) id: vec3u) {
  let i = id.x;
  if (i < 2u || i >= now.n) { return; }
  if (!alive(i)) { atomicStore(&marks[THINGS + i], 99u); return; }
  let mine = colorAt(i); var taken = 0u; var l = atomicLoad(&marks[i]);
  if (boxes[i].big > 0.) { // what is large comes after all that it touches, and two of those that touch each other one after the other
    var twice = mine < LAST || mine >= SPILL;
    while (l != NONE) { let e = links[l]; if (e.y > 1u && holds[l >> 1u].n > 0u && boxes[e.y].big > 0.) { let c = colorAt(e.y); if (c >= LAST && c < SPILL) { taken |= 1u << (c - LAST); if (c == mine && rank(e.y) > rank(i)) { twice = true; } } } l = e.x; }
    if (twice) { let free = ~taken & ((1u << (SPILL - LAST)) - 1u); atomicStore(&marks[THINGS + i], LAST + select(firstTrailingBit(free), i % (SPILL - LAST), free == 0u)); }
    return;
  }
  var clash = mine >= LAST;
  while (l != NONE) { let e = links[l]; if (e.y > 1u && holds[l >> 1u].n > 0u) { let c = colorAt(e.y); if (c < LAST) { taken |= 1u << c; if (c == mine && rank(e.y) > rank(i)) { clash = true; } } } l = e.x; }
  if (!clash) { atomicMax(&out[C_COLORS], mine + 1u); return; }
  let free = ~taken & ((1u << LAST) - 1u);
  if (free == 0u) { count(C_CLASH); atomicStore(&marks[THINGS + i], (i * 7u) % LAST); return; }
  atomicStore(&marks[THINGS + i], firstTrailingBit(free)); atomicMax(&out[C_COLORS], firstTrailingBit(free) + 1u);
}

/** All that hold a thing right now, side by side. What does not fit stays on its list, that is slower. */
@compute @workgroup_size(64) fn ready(@builtin(global_invocation_id) id: vec3u) {
  let i = id.x;
  if (i < 2u || i >= now.n) { return; }
  var c = 0u; var rest = NONE; var l = select(NONE, atomicLoad(&marks[i]), alive(i));
  while (l != NONE) { let e = links[l]; if (holds[l >> 1u].n > 0u) { if (c == NEAR) { rest = l; break; } links[SIDE + NEAR * i + c] = vec2u(l, e.y); c++; } l = e.x; }
  links[FIRST + i].y = rest; go[i].l.w = f32(c); go[i].a.w = -1.;
  if (!alive(i)) { return; }
  if (boxes[i].big > 0.) { // two that are large and hit each other begin where the hit leaves them: they are so stiff that from anywhere else they would find each other, but not their way anymore
    let t = things[i]; let q = pose[i].q; var pushed = vec3f(0.); var twisted = vec3f(0.);
    for (var m = 0u; m < c; m++) {
      let e = links[SIDE + NEAR * i + m]; let k = e.x >> 1u; if (k < BONDS || e.y < 2u || boxes[e.y].big == 0.) { continue; }
      for (var x = 0u; x < holds[k].n; x++) { let p = holds[k].at[x]; if (p.gave.x == 0.) { continue; } let first = (e.x & 1u) == 0u; let F = select(-1., 1., first) * p.force.x * holds[k].normal; pushed += F; twisted += cross(select(p.rb, p.ra, first), F); }
    }
    go[i].l += vec4f(now.h * now.h / t.mass * pushed, 0.); go[i].a += vec4f(now.h * now.h * turn(q, back(q, twisted) / t.inertia), 0.);
  }
  var mine = colorAt(i); if (mine < LAST && mine >= u32(now.rope.z)) { mine = SPILL; }
  var place = atomicAdd(&out[C_TURNS + mine], 1u); if (mine < SPILL && place >= now.room[mine / 4u][mine % 4u]) { mine = SPILL; place = atomicAdd(&out[C_TURNS + SPILL], 1u); }
  links[TURNS + mine * THINGS + place].x = i; go[i].a.w = f32(mine + 16u * place);
}

// ------------------------------------------------ the end of a step

fn shatter(i: u32) { if (atomicExchange(&marks[2u * THINGS + i], 1u) == 0u) { hit(pose[i].p.xyz, things[i].mass, (things[i].kind & 0xffu) | 0x200u, length(motion[i].l.xyz), i); } }

/** Too much for the glue: first it gives a little, which eats up the blow, then it is gone for good. It stays the way it was bent, like a nail: if it pulled back like a spring, one hit would make everything pop off, all over the house. */
@compute @workgroup_size(64) fn crack(@builtin(global_invocation_id) id: vec3u) {
  let k = id.x;
  if (k >= now.bonds || holds[k].n == 0u || now.settle > 0u) { return; }
  let H = holds[k]; var bent = 0.; let ga = go[H.a]; let gb = go[H.b]; let n = H.normal; let t1 = side1(n); let t2 = cross(n, t1);
  let bars = glue[k].normal.w < 0.; let give = select(glue[k].normal.w, .012, bars);
  for (var x = 0u; x < H.n; x++) {
    let p = H.at[x]; let f = p.force; let u = ga.l.xyz + cross(ga.a.xyz, p.ra) - gb.l.xyz - cross(gb.a.xyz, p.rb);
    let off = p.gap + dot(n, u); let slid = p.slip + vec2f(dot(t1, u), dot(t2, u)); let one = f.x <= -H.pull * .999 && off > 0.; let two = length(f.yz) >= (H.shear + H.grip * max(f.x, 0.)) * .999;
    if (one || two) { let w = vec3f(select(0., off, one), select(vec2f(0.), slid, two)); bent = max(bent, length(w)); var d = n * w.x + t1 * w.y + t2 * w.z; if (H.b > 0u) { d = back(pose[H.b].q, d); } glue[k].lb[x] = vec4f(glue[k].lb[x].xyz + d, 0.); }
    if (one || two || p.gave.x + p.gave.y > 0.) { holds[k].at[x].gave = vec2f(select(0., 1., one), select(0., 1., two)); }
  }
  if (bent == 0.) { return; }
  bent += H.fresh; holds[k].fresh = bent; // for a joint this is how far it gave already
  if (bent < give) { return; }
  if (bars) { split(k); } else { tear(k); } count(C_BROKEN);
  if (brittle(H.a)) { shatter(H.a); } if (brittle(H.b)) { shatter(H.b); }
  let p = pose[H.a].p.xyz + H.at[0].ra; let v = length(motion[H.a].l.xyz - motion[H.b].l.xyz);
  if (atomicLoad(&out[C_HITS]) < 24u || (k * 7919u + atomicLoad(&out[C_BROKEN])) % 3u == 0u) { // one beam that snaps is always heard, of a whole avalanche every third is enough
    hit(p, H.pull * .02, (things[H.a].kind & 0xffu) | 0x100u, v, H.a); }
}

/** Writes down for the next step where things touched and how hard. */
@compute @workgroup_size(64) fn keepInMind(@builtin(global_invocation_id) id: vec3u) {
  let c = id.x;
  if (c >= min(atomicLoad(&out[C_CONTACTS]), CONTACTS)) { return; }
  let H = holds[BONDS + c]; let key = H.a * THINGS + H.b;
  if (H.fresh == 4.) { // a wire: it keeps its own books
    let w = u32(H.at[1].ra.x); let at = 5u * THINGS + w; let g = go[H.a]; let pulls = max(0., H.at[0].force.x - H.at[0].kn * (max(H.at[0].gap, 0.) + dot(H.normal, g.l.xyz + cross(g.a.xyz, H.at[0].ra))));
    if (now.settle == 0u && pulls > things[THINGS + w].mass) { atomicStore(&marks[at], SNAPPED); hit(H.at[0].rb, 900., 0x803u, 9., THINGS + w); } else { atomicStore(&marks[at], bitcast<u32>(pulls)); }
    return;
  }
  if (now.settle == 0u && (brittle(H.a) || brittle(H.b))) { var f = 0.; for (var x = 0u; x < H.n; x++) { f += length(H.at[x].force); } for (var s = 0; s < 2; s++) { let i = select(H.a, H.b, s == 1); if (brittle(i) && f > 25. * 9.81 * things[i].mass + 400.) { shatter(i); } } }
  let gone = u32(H.fresh); if ((gone & 1u) != 0u) { shatter(H.a); } if ((gone & 2u) != 0u) { shatter(H.b); } // crushed, but only after it held against the blow for a step
  // The force of a blow is over with this step. Whoever begins the next one with it throws light things into the sky, so only what still leans on something counts
  var stays = 1.; { var sum = 0.; var lost = 0.; let va = motion[H.a]; let vb = motion[H.b]; for (var x = 0u; x < H.n; x++) { let p = H.at[x]; let v = -dot(H.normal, va.l.xyz + cross(va.a.xyz, p.ra) - vb.l.xyz - cross(vb.a.xyz, p.rb)); sum += p.force.x; lost += p.force.x * max(0., p.gave.y - max(v, 0.) - .3); } if (lost > 0.) { stays = clamp(1. - H.unit * now.h * lost / (sum * sum), 0., 1.); } }
  for (var x = 0u; x < 4u; x++) {
    var m: Memory; m.kn = 0.; m.sticks = select(0., 2., H.bonded == 2u);
    if (x < H.n) { let p = H.at[x]; m.la = back(pose[H.a].q, p.ra); m.lb = p.rb; if (H.b > 0u) { m.lb = back(pose[H.b].q, p.rb); } m.kn = p.kn; m.kt = p.kt; m.force = stays * p.force; m.sticks = select(0., 1., length(p.force.yz) < H.grip * p.force.x * .98); }
    memory[4u * c + x] = m;
  }
  if (H.b == 1u && H.a > 1u) { return; }
  var s = slot(key); for (var k = 0; k < 24; k++) { let r = atomicCompareExchangeWeak(&hash[s], 0u, key + 1u); if (r.exchanged || r.old_value == key + 1u) { atomicStore(&hash[HASH + s], c); return; } s = (s + 1u) % HASH; }
}

/** How fast everything is after the balance. */
@compute @workgroup_size(64) fn speed(@builtin(global_invocation_id) id: vec3u) {
  let i = id.x;
  if (i == 0u || i >= now.n || !alive(i)) { return; }
  let g = go[i]; let old = motion[i].l.y; var v = g.l.xyz / now.h; var w = g.a.xyz / now.h;
  if (i > 1u && now.settle == 0u) { // nothing leaves a pile-up faster than what drove into it: a small thing that was held between heavy ones would be shot into the sky
    let own = bitcast<f32>(atomicLoad(&marks[4u * THINGS + i])); var most = own;
    for (var c = 0u; c < u32(g.l.w); c++) { let e = links[SIDE + NEAR * i + c]; if (e.y > 0u && holds[e.x >> 1u].n > 0u) { most = max(most, bitcast<f32>(atomicLoad(&marks[4u * THINGS + e.y]))); } }
    most = max(own, min(most, 70.)) + .4; let s = length(v) + length(w) * length(things[i].half); if (s > most) { v *= most / s; w *= most / s; } // flying and spinning together, counted as in predict(): each on its own, one would feed the other
  }
  motion[i] = Motion(vec4f(v, old), vec4f(w, 0.));
}

@compute @workgroup_size(64) fn finish(@builtin(global_invocation_id) id: vec3u) {
  let i = id.x;
  if (i == 0u || i >= now.n) { return; }
  let t = things[i];
  if (!alive(i)) { if ((t.kind & 0xff00u) != 0u && (t.kind & 0x100000u) == 0u) { count(C_DOWN); } pose[i].p.w = 1.; return; } // gone: the picture leaves it out
  var g = go[i]; let h = now.h; var m = motion[i]; stands(pose[i].p); let water = sea();
  if (!sane(g.l.xyz) || !sane(g.a.xyz) || !sane(m.l.xyz) || !sane(m.a.xyz)) { g = Step(vec4f(0., 0., 0., g.l.w), vec4f(0., 0., 0., g.a.w)); m = Motion(vec4f(0.), vec4f(0.)); motion[i] = m; } // see sane()
  if (i > 1u && now.settle == 0u && m.l.y < -1.5 && pose[i].p.y > water && pose[i].p.y + g.l.y <= water && soaked(pose[i].p.xyz, 1.)) { hit(vec3f(pose[i].p.x, water, pose[i].p.z), t.mass, (t.kind & 0xffu) | 0x400u, length(m.l.xyz), i); } // it falls in
  if (i > 1u) {
    let fast = length(m.a.xyz); if (fast > 40.) { m.a *= 40. / fast; }
    let slow = exp(-h * (t.drag + ${AIR})); let calm = select(1., .9, now.settle > 0u);
    m.l = vec4f(m.l.xyz * slow * calm, m.l.w); m.a = vec4f(m.a.xyz * exp(-h * (.4 * t.drag + .25)) * calm, 0.);
    if ((g.l.w == 0. || (t.kind & 0x400000u) != 0u) && t.ball == 0. && t.drag == 0. && now.settle == 0u) { // whatever flies by itself has the air against it: a pane or a sheet of drywall never gets faster than 10 or 12 m/s, a brick hardly notices. A street sign has it, too, with the post it is screwed to
      let v = length(m.l.xyz); if (v > 1.) { m.l = vec4f(m.l.xyz / (1. + h * v * .66 * front(t, axes(pose[i].q), m.l.xyz / v) / t.mass), m.l.w); }
    }
    if (g.l.w > 0.) { let falls = select(smoothstep(.5, .9, (m.l.y - m.l.w) / (now.push.y * h)), 0., now.settle > 0u); // two boards that are nailed together touch something, too, and still nothing holds them in the air
      let sways = (t.kind & 0x800000u) != 0u && now.settle == 0u && pose[i].p.y > height(pose[i].p.x, pose[i].p.z) + 4.; // a mast on a point: held back like a house, it would never tip over
      let k = 1. - (1. - falls) * select(max(now.push.w, .35 * now.late.y), .002, sways) * (1. - smoothstep(.05 + .5 * now.late.y, .6 + 3.4 * now.late.y, length(m.l.xyz) + length(m.a.xyz) * length(t.half))); m.l = vec4f(m.l.xyz * k, m.l.w); m.a *= k * select(exp(-h * now.late.x), 1., sways); } // what touches something swings itself to rest, like every real building
    motion[i] = m;
  }
  pose[i].p = vec4f(pose[i].p.xyz + g.l.xyz, min(.5, .125 * f32(atomicLoad(&marks[3u * THINGS + i])))); // the picture wants to know how broken it is
  let l = length(g.a.xyz); if (l > 1e-9) { pose[i].q = normalize(many(vec4f(g.a.xyz * (sin(.5 * l) / l), cos(.5 * l)), pose[i].q)); }
  if (i > 1u) {
    let v = length(m.l.xyz) + length(m.a.xyz) * length(t.half) * .7; atomicMax(&out[C_FAST], u32(min(v, 4000.) * 1e6)); if (v > .06) { count(C_MOVING); }
    let d = pose[i].p.xyz - t.home; if ((t.kind & 0xff00u) != 0u && (t.kind & 0x100000u) == 0u && dot(d, d) > .25) { count(C_DOWN); } // what grew there does not count
  }
}
`;

// ------------------------------------------------ the balance

const PRESS = /* wgsl */`
struct Push { f: vec3f, kn: f32, kt: f32 }
/** The force at one point for how far both go in this step, and how it changes with that. u: how far a went past b there. reach: how far it may still move: what
 *  is that close stays in the balance, or it would jump right through. What overlaps already may stay as it is, it only must not get worse. pull: what a joint holds; less than 0 for branches, which bend out of the way when something pushes harder than that. */
fn press(p: Point, n: vec3f, t1: vec3f, t2: vec3f, u: vec3f, grip: f32, pull: f32, shear: f32, reach: f32) -> Push {
  let raw = p.force.x - p.kn * (select(p.gap, 0., p.gap < 0. || pull > 0.) + dot(n, u)); let soft = pull < 0. && raw > -pull; let f = select(max(raw, -max(pull, 0.)), -pull, soft); var o: Push;
  let want = p.force.yz - p.kt * vec2f(dot(t1, u), dot(t2, u)); let l = length(want); let s = min(1., (grip * max(f, 0.) + shear) / max(l, 1e-9));
  o.kn = select(0., p.kn, raw > -max(pull, 0.) - p.kn * reach && !soft); o.kt = p.kt * s; o.f = vec3f(f, want * s);
  return o;
}
/** How hard to push a part of the overlap away. What does not touch yet may come all the way: held back here, everything would be braked by a cushion of air right before it hits. What slides is only pushed out, not held back: that would turn a car that skids nose down into the road. */
fn part(p: Point, n: vec3f, t1: vec3f, t2: vec3f, u: vec3f, bonded: bool, unit: f32, grip: f32) -> Push {
  let k = unit * now.apart.y; let most = now.apart.z * now.h; var o: Push; let gap = p.gap + select(now.apart.w, 0., bonded); // a hair of overlap keeps contacts alive
  let c = select(clamp(gap * now.apart.x, -most, most), gap, !bonded && gap > 0.) + dot(n, u); if ((bonded && p.gave.x == 0.) || (!bonded && c < 0.)) { o.kn = k; o.f.x = -k * c; }
  let d = clamp(p.slip * now.apart.x, vec2f(-most), vec2f(most)) + vec2f(dot(t1, u), dot(t2, u)); if ((bonded && p.gave.y == 0.) || (!bonded && length(p.force.yz) < grip * p.force.x * .98)) { o.kt = k * select(.3, 1., bonded); let e = -o.kt * d; o.f.y = e.x; o.f.z = e.y; }
  return o;
}
`;

/** One thing after the other finds its balance, all of one color at the same time. These run a hundred times per step, so they only know what they need.
 *  wide: a group of 32 for every thing, each takes one point where something holds it, then they add up: much shorter than one after the other. */
export const BALANCE = (wide) => /* wgsl */`${wide ? 'enable subgroups;\ndiagnostic(off, subgroup_uniformity);' : ''}${HEAD}
override COLOR: u32 = 0u;
override APART: bool = false; // the second half of a step: moves what overlaps apart, without giving it speed
@group(0) @binding(0) var<uniform> now: Now;
@group(0) @binding(1) var<storage, read> pose: array<Pose>;
@group(0) @binding(2) var<storage, read> motion: array<Motion>;
@group(0) @binding(3) var<storage, read_write> go: array<Step>;
@group(0) @binding(4) var<storage, read> things: array<Thing>;
@group(0) @binding(7) var<storage, read> holds: array<Hold>;
@group(0) @binding(10) var<storage, read> links: array<vec2u>;
${PRESS}
fn inv(m: mat3x3f) -> mat3x3f { let c0 = cross(m[1], m[2]); let c1 = cross(m[2], m[0]); let c2 = cross(m[0], m[1]); return transpose(mat3x3f(c0, c1, c2)) * (1. / dot(m[0], c0)); }

// what pulls at a thing, everything divided by mass / h², so the numbers stay small: force and turning force, and how both change when it moves (A, D: xx yy zz and xy xz yz; B: every column)
var<private> gl: vec3f; var<private> ga: vec3f; var<private> A0: vec3f; var<private> A1: vec3f; var<private> D0: vec3f; var<private> D1: vec3f; var<private> B0: vec3f; var<private> B1: vec3f; var<private> B2: vec3f;

fn add(e: vec2u, x: u32, l0: vec3f, a0: vec3f, k0: f32, reach: f32) {
  let k = e.x >> 1u; let first = (e.x & 1u) == 0u;
  if (x >= holds[k].n) { return; }
  let o = go[e.y]; let n = holds[k].normal; let p = holds[k].at[x]; let bonded = holds[k].bonded > 0u; let t1 = side1(n); let t2 = cross(n, t1); let sg = select(-1., 1., first);
  let r = select(p.rb, p.ra, first); let q = select(p.ra, p.rb, first); let u = sg * (l0 + cross(a0, r) - o.l.xyz - cross(o.a.xyz, q)); var f: Push;
  if (APART) { if (holds[k].pull < 0.) { return; } f = part(p, n, t1, t2, u, bonded, holds[k].unit, holds[k].grip); } else { f = press(p, n, t1, t2, u, holds[k].grip, holds[k].pull, holds[k].shear, reach); }
  let F = sg * (n * f.f.x + t1 * f.f.y + t2 * f.f.z) / k0; let kt = f.kt / k0; let dk = f.kn / k0 - kt; let w = cross(r, n); let kr = kt * r; let dn = dk * n; let dw = dk * w;
  gl += F; ga += cross(r, F);
  A0 += kt + dn * n; A1 += vec3f(dn.x * n.y, dn.x * n.z, dn.y * n.z);
  D0 += dot(r, kr) - kr * r + dw * w; D1 += vec3f(dw.x * w.y - kr.x * r.y, dw.x * w.z - kr.x * r.z, dw.y * w.z - kr.y * r.z);
  B0 += vec3f(0., -kr.z, kr.y) + dw.x * n; B1 += vec3f(kr.z, 0., -kr.x) + dw.y * n; B2 += vec3f(-kr.y, kr.x, 0.) + dw.z * n;
}

@compute @workgroup_size(${wide ? 32 : 64}) fn solve(${wide ? '@builtin(workgroup_id) id: vec3u, @builtin(local_invocation_index) lane: u32' : '@builtin(global_invocation_id) id: vec3u'}) {
  if (id.x >= THINGS) { return; }
  let i = links[TURNS + COLOR * THINGS + id.x].x; let me = go[i]; if (i < 2u || i >= now.n || me.a.w != f32(COLOR + 16u * id.x)) { return; } // an old entry, or none yet: that would be the ground, which has no mass
  let t = things[i]; let m = motion[i]; let h = now.h; let k0 = t.mass / (h * h); let R = axes(pose[i].q); let l0 = me.l.xyz; let a0 = me.a.xyz;
  var fl = h * m.l.xyz - l0; if (!APART) { fl += h * h * now.push.xyz; } let da = h * m.a.xyz - a0; let reach = length(fl) + length(da) * length(t.half) + 1e-5;
  let many = u32(me.l.w); let base = SIDE + NEAR * i; var more = NONE; if (many == NEAR) { more = links[FIRST + i].y; }
  ${wide ? `for (var c = lane >> 2u; c < many; c += 8u) { add(links[base + c], lane & 3u, l0, a0, k0, reach); }
  if (lane >= 28u) { while (more != NONE) { let e = links[more]; add(vec2u(more, e.y), lane & 3u, l0, a0, k0, reach); more = e.x; } } // more than 32: rare
  gl = subgroupAdd(gl); ga = subgroupAdd(ga); A0 = subgroupAdd(A0); A1 = subgroupAdd(A1); D0 = subgroupAdd(D0); D1 = subgroupAdd(D1); B0 = subgroupAdd(B0); B1 = subgroupAdd(B1); B2 = subgroupAdd(B2);
  if (lane > 0u) { return; }`
  : `for (var c = 0u; c < many; c++) { for (var x = 0u; x < 4u; x++) { add(links[base + c], x, l0, a0, k0, reach); } }
  while (more != NONE) { let e = links[more]; for (var x = 0u; x < 4u; x++) { add(vec2u(more, e.y), x, l0, a0, k0, reach); } more = e.x; }`}
  let I = t.inertia / t.mass; let X = R[0]; let Y = R[1]; let Z = R[2];
  D0 += I.x * X * X + I.y * Y * Y + I.z * Z * Z; D1 += I.x * vec3f(X.x * X.y, X.x * X.z, X.y * X.z) + I.y * vec3f(Y.x * Y.y, Y.x * Y.z, Y.y * Y.z) + I.z * vec3f(Z.x * Z.y, Z.x * Z.z, Z.y * Z.z);
  gl += fl; ga += X * (I.x * dot(X, da)) + Y * (I.y * dot(Y, da)) + Z * (I.z * dot(Z, da)); A0 += 1.;
  let A = mat3x3f(vec3f(A0.x, A1.x, A1.y), vec3f(A1.x, A0.y, A1.z), vec3f(A1.y, A1.z, A0.z)); let D = mat3x3f(vec3f(D0.x, D1.x, D1.y), vec3f(D1.x, D0.y, D1.z), vec3f(D1.y, D1.z, D0.z)); let B = mat3x3f(B0, B1, B2);
  // two halves: first how it turns, then how it moves
  let Ai = inv(A); let AB = Ai * B; let Bt = transpose(B); let y = inv(D - Bt * AB) * (ga - Bt * (Ai * gl)); let x = Ai * (gl - B * y);
  let far = select(mix(now.rope.w, 1., smoothstep(.001, .006, (length(l0) + length(a0)) * select(1., .27, now.settle > 0u))), 1., APART); // what stands goes a bit past the balance: its neighbors push back, and all of it gets there in fewer rounds. What is shaken or flies would only get faster that way, and shake off what is nailed to it
  if (sane(x) && sane(y)) { go[i] = Step(vec4f(l0 + far * x, me.l.w), vec4f(a0 + far * y, me.a.w)); }
}`;

/** The forces learn from what is still wrong, every point on its own. */
export const LEARN = /* wgsl */`${HEAD}
@group(0) @binding(0) var<uniform> now: Now;
@group(0) @binding(3) var<storage, read> go: array<Step>;
@group(0) @binding(7) var<storage, read_write> holds: array<Hold>;
@group(0) @binding(10) var<storage, read> links: array<vec2u>;
${PRESS}
@compute @workgroup_size(64) fn learn(@builtin(global_invocation_id) id: vec3u) {
  var k = id.x >> 2u; let x = id.x & 3u;
  if (k >= now.bonds) { k -= now.bonds; if (k >= links[TOTAL].x) { return; } k += BONDS; }
  if (x >= holds[k].n || (k >= BONDS && holds[k].fresh == 4.)) { return; } // a wire is a spring: how hard it pulls is known already
  let a = go[holds[k].a]; let b = go[holds[k].b]; let n = holds[k].normal; let t1 = side1(n); let t2 = cross(n, t1); let unit = holds[k].unit; let top = unit * now.tune.y;
  let p = holds[k].at[x]; let u = a.l.xyz + cross(a.a.xyz, p.ra) - b.l.xyz - cross(b.a.xyz, p.rb); let f = press(p, n, t1, t2, u, holds[k].grip, holds[k].pull, holds[k].shear, 0.);
  if (!sane(f.f) || !sane(p.force)) { holds[k].at[x].force = vec3f(0.); return; }
  holds[k].at[x].force = mix(p.force, f.f, now.tune.w);
  if (f.kn > 0.) { holds[k].at[x].kn = min(p.kn + now.grow * unit * abs(f.f.x - p.force.x) / p.kn * 1000., top); }
  if (f.kt >= p.kt * .999) { holds[k].at[x].kt = min(p.kt + now.grow * unit * length(f.f.yz - p.force.yz) / max(p.kt, 1.) * 1000., top); }
}`;
