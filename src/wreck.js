// What one sees of the smashing: buildings, steel balls, dust, and the parts of a drone that came apart. The physics runs on the graphics card, told
// what to do by a worker (wreck-worker.js) that sends back where everything went; the picture runs a few steps behind it (steady.js), so there is always a
// next place to move toward, at any speed of time. A second worker (cook-worker.js) gets the buildings ready. Everything hangs in a frame of its own that stands at one spot on Earth.
import { BoxGeometry, BufferAttribute, BufferGeometry, Color, DataUtils, DoubleSide, CylinderGeometry, DynamicDrawUsage, Euler, Group, HalfFloatType, InstancedMesh, Matrix4, Mesh, MeshStandardMaterial, NearestFilter, OrthographicCamera, Quaternion, RGBAFormat, Scene, ShaderMaterial, SphereGeometry, Vector3, Vector4, WebGLRenderTarget } from 'three';
import { Aside, stood } from './aside.js';
import { Blocks, PAD0, PADS, SITES, chances, slot } from './blocks.js';
import { Desk } from './desk.js';
import { Bits, Dust, RAIN, rested } from './dust.js';
import { Dyes } from './dyes.js';
import { breaks, crumble } from './crumble.js';
import { Fire } from './fire.js';
import { Gush } from './gush.js';
import { Spray } from './spray.js';
import { SOUND } from './fleet.js';
import { nudged } from './fitted.js';
import { Gap, REACH as WIDEST } from './gap.js';
import { MOST as TREES, REACH, RIM, bed, between2, deck, floor, footprints, hedge, holes, lined, plant, rim } from './grove.js';
import { approach, lies, ramped, steps } from './doors.js';
import { wallColor } from './facade.js';
import { Hues, MOST as DOTS } from './hues.js';
import { Street } from './street.js';
import { EARTH, HEAVY, LEAF, MADE, OIL, SKIN, TAR, WALL } from './kit.js';
import { Portraits, slices } from './portraits.js';
import { DRIVEN, PLANS, RIDES } from './plans.js';
import { mast } from './masts.js';
import { PROPS } from './props.js';
import { PHOTO, Skins } from './skins.js';
import { shape as shapes } from './scans.js';
import { Smoke } from './smoke.js';
import { kick, still, stirs } from './wash.js';
import { readScan } from './scan.js';
import { Town } from './town.js';
import { cellar, cloud, jump, kindle, load, next as spreads, oil, sap, shell, spread, station, tank } from './charges.js';
import { Under, lift } from './under.js';
import { like } from './landmarks.js';
import { lines, paint, parked, tarmac } from './lots.js';
import { readback } from './readback.js';
import { RING, TIGHT, WIDE, crop, lines as spread2, net } from './bare.js';
import { apart, beside, cover, fringe, onto, within } from './real.js';
import { rest } from './slices.js';
import { MANY, SIZES } from './smash.wgsl.js';
import { decked, ground as below, measure, tinted } from './spans.js';
import { Pace, Steady } from './steady.js';
import { at as flown, drops, toward, way as headed } from './fall.js';
import { gauge, holes as spouts } from './tanks.js';
import { RUN, STRIP, drop, half as halfRow, lane, plane, strip } from './strike.js';
import { Still } from './still.js';
import { Sums } from './sums.js';
import { Bill } from './bill.js';
import { FLAME, ROCKET, Trail } from './puffs.js';
import { Rocket } from './rocket.js';
import { together } from './lamp.js';
import { hidden } from './skyfall.js';
import { Thrown } from './thrown.js';
import { gale } from './twister.js';
import { Blaze } from './blaze.js';
import { EDGE, LOT, Pit, blown, fallen, paved } from './pits.js';
import { Tape } from './tape.js';
import { foot, level, photo, piece } from './yard.js';
import { picture } from './pictures.js';
import { Soils, plain } from './soils.js';

export const KINDS = [...Object.keys(PLANS), 'cable'];
export const nameOf = (kind) => PLANS[kind]?.name ?? 'BALL ON A CABLE';
/** What one can throw. */
const burns = (reach) => 1.6 * reach; // it burns wider than it breaks
const burned = (wide) => 0.45 * wide / 5.8; // after so many seconds a ball of burning gasoline that wide has no more fuel: it gets 5.8 meters wide for the cube root of its kilograms, and lasts 0.45 seconds for it (after A. F. Roberts, 1982)
const smooth = (v) => { const t = Math.max(0, Math.min(1, v)); return t * t * (3 - 2 * t); };
export const ARMS = [...[2, 12, 36, 100].map((tons) => ({ tons, mass: Math.round(tons * 907.18474) })), { name: 'FLARE', mass: 60, r: 0.13, color: 0xff6a2a, flare: true }, { name: 'BOMB', mass: 1400, r: 0.42, color: 0x2c3327, boom: { reach: 10, out: 25, tnt: 600 } }, { name: 'METEOR', mass: 260000, r: 2.5, color: 0x2a1c14, boom: { reach: 19, out: 36, through: true, tnt: 2600, rock: true } }, { name: 'AIRSTRIKE', mass: 340, r: 0.26, color: 0x2c3327, boom: { reach: 8, out: 23, through: true, tnt: 170 }, row: true }, { name: 'EARTHQUAKE', quake: true }, { name: 'MISSILE', mass: 90, r: 0.09, color: 0xe8e8e6, boom: { reach: 8, out: 24, through: true, tnt: 60 }, rocket: true }, { name: 'CLUSTER', mass: 430, r: 0.26, color: 0xcfc9b4, boom: { reach: 5.5, out: 18, tnt: 6 }, split: { n: 26, high: 64, long: 44, wide: 15, roll: 0.34 } }, { name: 'LASER', mass: 0, color: 0xff5a26, laser: 5 }, { name: 'ROD', mass: 9000, r: 0.15, color: 0xffd9a0, boom: { reach: 13, out: 32, tnt: 4000, rock: true }, rod: true }, { name: 'THE BIG ONE', mass: 9800, r: 0.62, color: 0x4d5235, boom: { reach: 48, out: 46 } }, { name: 'BLACK HOLE', mass: 3000, r: 0.34, color: 0x050507, boom: { reach: 9, out: 12 }, hole: { reach: 46, long: 7 } }, { name: 'TORNADO', mass: 0, color: 0x8a8f94, twister: { r: 15, v: 98, long: 30, speed: 13 } }, { name: 'BUNKER BUSTER', mass: 13600, r: 0.62, color: 0x6b6f66, boom: { reach: 17, out: 32, tnt: 1500 }, drill: { fast: 170, late: 0.55 } }];
/** Where a blow is: one spot, or every few meters along a line. */
const along = ({ p, to }) => { if (!to) return [p]; const n = Math.max(1, Math.ceil(Math.hypot(...to.map((v, k) => v - p[k])) / 3)); return Array.from({ length: n + 1 }, (_, j) => p.map((v, k) => v + (to[k] - v) * j / n)); };
const SHREDS = { [MADE.brick]: [0.12, 0.8], [MADE.concrete]: [0.14, 0.7], [MADE.stone]: [0.13, 0.7], [MADE.wood]: [0.34, 0.14], [MADE.plaster]: [0.17, 0.1], [MADE.glass]: [0.09, 0.1], [MADE.sheet]: [0.12, 0.2], [MADE.steel]: [0.09, 0.3] }; // what an explosion tears out of a wall: how large, and how flat
const DUSTY = new Set([MADE.brick, MADE.concrete, MADE.stone, MADE.plaster]);
const CORNERS = [[-1, -1], [1, -1], [-1, 1], [1, 1]];
const AWAY = Symbol('away'); // what somebody in the line says when the physics does not know the place anymore, see #placed
const AIRS = 5.6; // a soft ball of air of radius r that swells by s a second, blown in 20 times a second, gives so many s * r^3 cubic meters a second
const BLOW = 75; // how fast the blow goes through the street, in m/s
const HOMES = MANY ? 22 : 14, FADE = 0.45; // so many real houses stand open at once, and how long Google's trees take to go, in seconds
const STILL = 3000, MIDDLE = 1900; // for so many milliseconds nothing of it may have moved before something makes room for others, less from far away, and so far from the middle of its numbers, in meters, the physics still knows a wall to a tenth of a millimeter
const ASKS = 3; // so many questions are on the way to the physics at once
const WAVE = 38; // how fast the picture of a low house goes, in m/s
const BLAST = 11; // meters: so far around a bomb of the big plane nothing stays as it was
const ROW = 62; // meters: so far around the one that gets smashed ours take the place of Google's houses
const MUTE = Object.fromEntries(['hit', 'boom', 'quake', 'falls', 'crash', 'strike'].map((k) => [k, () => {}]));
const LYING = 60, FAR = 700; // so many steel balls stay where they came to rest, and how far away the drone is from everything before the physics lets go of it, in meters
const BALLS = 60, LARGEST = 16000, STEEL = 7800, SPEED = 34, AHEAD = 0.03, SIGHT = 2600, SLOW = 0.14, HALF = 128, CABLE = 7, LAST = 1.5; // LAST: so many seconds before something hits the physics takes it over
const lum = (c) => 0.21 * c[0] + 0.72 * c[1] + 0.07 * c[2];
/** The color most of them have, neither the bright ones nor the dark ones. */
const usual = (all) => { const some = all.sort((a, b) => lum(a) - lum(b)).slice(Math.floor(0.35 * all.length), Math.ceil(0.65 * all.length)); return [0, 1, 2].map((k) => some.reduce((s, c) => s + c[k], 0) / some.length); };
const _in2 = new Vector3(), _v = new Vector3(), _w = new Vector3(), _q = new Quaternion(), _inv2 = new Quaternion(), _c = new Color(), _m = new Matrix4(), _inv = new Matrix4(), _up = new Vector3(0, 1, 0), _ahead = new Vector3(0, 0, 1);
const DOWN = new Vector3(0, -1, 0);
const NONE = { raw: [], px: [], x: 1e9, z: 1e9, half: 1 }; // a place nobody knows
const fitting = ({ plan, b }) => Boolean(plan) && plan.size >= 250 && !['house', 'shed', 'church', 'canopy'].includes(plan.kind) && !b.parts?.some((q) => q.to === null); // is it one of the large ones whose walls follow the picture, see #fits()?
const square = (i, j) => (i + 32768) * 65536 + j + 32768; // one number for a square of a grid that goes on forever
const spans = new WeakMap();
/** From where to where a list of columns goes, see gap.js: [i, k, i, k]. */
const span = (list) => {
  let s = spans.get(list);
  if (s?.n === list.length) return s;
  spans.set(list, s = Object.assign([Infinity, Infinity, -Infinity, -Infinity], { n: list.length }));
  for (let q = 0; q < list.length; q += 4) { s[0] = Math.min(s[0], list[q]); s[1] = Math.min(s[1], list[q + 1]); s[2] = Math.max(s[2], list[q]); s[3] = Math.max(s[3], list[q + 1]); }
  return s;
};
const LAWN = [0.045, 0.062, 0.022]; // what lies around a house as long as nobody knows its color
export const radius = (kg) => Math.cbrt(3 * kg / (4 * Math.PI * STEEL));

/** What would be built, see-through, right where it would stand. */
class Ghost extends Group {
  constructor() {
    super();
    const uniforms = this.uniforms = { color: { value: new Color(0.3, 0.8, 1) }, t: { value: 0 } }, vertexShader = /* glsl */`
      varying vec3 inBlock, halfBlock, side; varying float high;
      void main() { vec3 s = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz)); inBlock = position * s; halfBlock = s * .5; side = abs(normal);
        vec4 p = instanceMatrix * vec4(position, 1.); high = p.y; gl_Position = projectionMatrix * modelViewMatrix * p; }`, fragmentShader = /* glsl */`
      uniform vec3 color; uniform float t; varying vec3 inBlock, halfBlock, side; varying float high;
      void main() { vec3 d = (halfBlock - abs(inBlock)) / max(fwidth(inBlock), 1e-5) + side * 99.; float line = 1. - smoothstep(.6, 1.7, min(d.x, min(d.y, d.z)));
        gl_FragColor = vec4(color * 1.1, .2 + .38 * line + .12 * smoothstep(.86, 1., sin(high * 1.1 - t * 5.))); }`;
    // first only how far away it is, then the color: so one sees its outside and not all the blocks behind each other
    const g = new BoxGeometry(1, 1, 1), first = new ShaderMaterial({ vertexShader, fragmentShader: 'void main(){gl_FragColor=vec4(0.);}', colorWrite: false }), then = new ShaderMaterial({ uniforms, vertexShader, fragmentShader, transparent: true, depthWrite: false });
    this.passes = [first, then].map((m, i) => { const x = new InstancedMesh(g, m, LARGEST + 1); x.frustumCulled = false; x.renderOrder = 6 + i; x.count = 0; this.add(x); return x; });
    this.passes[1].instanceMatrix = this.passes[0].instanceMatrix;
    this.visible = false;
  }

  /** The blocks of a building, and the concrete under them. */
  take(kind, look) {
    if (this.kind === kind && this.look === look) return;
    this.kind = kind;
    this.look = look;
    const { pad } = PLANS[kind], [first] = this.passes, n = look ? look.length / 16 : 0;
    for (let i = 0; i < n; i++) { const o = 16 * i; first.setMatrixAt(i, _m.compose(_v.set(look[o + 4], look[o + 5], look[o + 6]), _q.set(look[o + 8], look[o + 9], look[o + 10], look[o + 11]), _w.set(look[o], look[o + 1], look[o + 2]))); }
    first.setMatrixAt(n, _m.compose(_v.set(0, -0.08, 0), _q.identity(), _w.set(pad[0], 0.16, pad[1])));
    first.instanceMatrix.needsUpdate = true;
    for (const x of this.passes) x.count = n + 1;
  }
}

export class Wreck {
  kind = KINDS[0];
  picking = false; // is the see-through one shown?
  view = null; // the camera, or null as long as one looks around with a headset
  site = null; // where it would stand, or null where there is no level ground
  thrown = 0; // balls since everything stood
  hold = 0; // how far the trigger for slow motion is pulled
  arm = ARMS[1]; // what gets thrown
  hot = false; // does everything explode? See charges.js
  loud = 0; // how much is coming down right now, 0 to 1
  slow = false; // slow motion
  pace = 1; // how fast time passes otherwise
  on = false;
  armed = false; // on, but not armed: the weapons are safe, and what is broken stays that way
  all = 0; // blocks that were built, and how many are not in their place anymore
  down = 0;
  built = []; // { kind, at, turn, size, tall, slot, first, n }
  group = new Group();
  clock = 0; // time of the physics, in seconds, as far as it is shown
  cooked = new Map(); // kind -> { n, look, tall }: buildings that are ready to be put up
  told = {};
  #sketched = new Map(); // kind -> how it will look, before it is ready
  #cooking = new Map();
  #base = new Float32Array(SIZES.things * 8); // where everything stands before it is hit
  #count = 2; // things the picture knows of
  #t0 = 0;
  #t1 = 0;
  #time = new Steady();
  #awake = false; // is anything still to come from the physics?
  #dozes = false; // something burns, but nothing moves
  #late = 0; // 0 to 1: is the worst over?
  #cinders = []; // what has burned and is not taken away yet
  #raked = 0; // when that was done the last time
  dot = 5e-4; // how many meters one dot of the picture covers a meter away
  #sorted = 0; // when it last looked which trees are far away
  #beats = 0; // pictures for the headset
  #hand = false; // it is on
  #asks = null; // what push() is going to ask for
  #tense = 0; // until when what was thrown should have arrived
  #reports = []; // later than #t1
  #spare = []; // memory the worker can use again
  #single = new Map(); // balls (from 1) and parts of the drone (from -1): where they are among the things
  #before = new Map(); // the same one step ago
  #balls = new Map(); // number -> { r, arm }
  #shaded = ''; // what the last shadows were made for
  #rising = 0; // until when a building is being put up
  #parts = new Map(); // number -> mesh
  #ball = 0;
  #tag = 0;
  #hung = 0; // the ball on the cable
  desk = this.#front();
  #works = false; // did it ever?
  #waiting = 0; // questions on the way
  marks = []; // { p, r, k, full, from }: burnt and dusty ground
  #pace = new Pace();
  idle = undefined; // in a headset: so many milliseconds the page waited for the card in the last picture
  #ticked = 0; // when the clock went on the last time, ms
  #run = 0;
  #fell = 0;
  #building = false;
  /** Where the physics knows the ground: up to two dozen places at once on a strong card, wherever something breaks. { which: its number there, x, y, z, half, land: how high everything is, see #measure, seen: which picture that was made from, used: when somebody needed it last, stirred: when something moved there last, soil, meadow, look: the colors of its ground }. */
  #grounds = [];
  #arena = null; // the one of them that is worked on right now
  #mid = null; // where the middle of the numbers of the physics is, see mid in smash.js
  /** The ground at the one that is worked on. */
  get land() { return this.#arena?.land ?? null; }
  #lively = []; // what moves right now, see #stirs
  #stirred = -1;
  #nextArena = 0;
  #reading = null;
  #taking = null; // a picture of the ground for the see-through one that is on its way
  #nextTake = 0;
  #nextLook = 0;
  #seen = -1;
  #lastKey = '';
  #lastGround = null;
  #flashes = []; // { p, r, light, from, long, ball, high }: what lights up everything around it. ball: for so many seconds a ball of fire goes on burning there, and rises, up to so high
  #fires = []; // { i, from, until, r }: things that burn
  blaze = new Blaze(); // how the fire goes from one to the next
  wind = [0, 0]; // m/s, to the east and to the south
  wet = 0; // rain or snow, 0 to 1
  #ashes = new Set(); // what burned away in this moment: it does not splinter
  #charred = new Set();
  #blackened = 0;
  #breath = 0; // when the smoke last heard of the time
  #lots = new Map(); // real houses that are open: their number -> { home, top, dirt }: Google's walls and roof do not count there anymore
  #waking = new Map(); // name -> the promise that a real house will stand there
  #full = new Map(); // name -> until when nothing asks for it again by itself, because it could not be put up
  #still = false; // somebody wants to see the replay: nothing new comes up now
  #tiles = []; // the last places whose tiles are kept: { x, z, off, ready, sharp }
  #opening = new Set(); // the places that are being measured right now: { x, z, half, done }
  #ruins = new Set(); // names of those that were broken and cleared away
  #kept = []; // names of real houses that are ready, the latest last
  #nextEye = 0;
  #nextComing = 0;
  #nextFlight = 0; // when to look again where the balls are going
  #nextRattle = 0;
  #rattled = new Set(); // houses whose windows burst already when something faster than sound came by
  #moving = null; // the promise that the ground somewhere else will be known
  #rustle = 0;
  #since = 0;
  #blown = new Set(); // fronts whose windows are gone
  meadow = { meadow: { value: null }, meadowBox: { value: new Vector4() } }; // Google's ground from above, without its light: what lies under our trees and around our houses has its color from there
  #planting = null; // trees that are on their way
  #eye = new Vector3(); // where the drone is
  #fronts = new Map(); // id of a house -> { home, top, size, tall, columns, fade, on, since }: ours in place of Google's, only to look at, see street.js. since: the moment it took over, Infinity as long as it waits
  #blast = null; // the first blow around here: { x, z, r: how far it has come }. Until then Google's picture of the street is left alone
  #rowing = null; // some more of them are on their way
  #row = { home: null, done: true, at: 0 }; // around which house, are all of them there, and when it last looked
  #tried = new Map(); // houses around which there is nothing to plant, or it is done: id -> what was known about that place then
  #groves = 0; // counts them
  #parks = []; // pieces of parking lots whose cars are ours: { id, x, z, r, y, top, cars: their numbers, spots, columns, cells, lows, mesh, fade }, see lots.js
  #parking = null; // the next one is on its way
  #passed = new Set(); // the pieces that are done, or where nothing stands
  #lost = new Map(); // where a car is gone for good: piece of a lot -> the middles of those stalls
  valet = null; // who parks cars: { open, room, park(list), unpark(numbers), still(numbers) }, see roadway.js
  #unlit = null; // { land, color }: what color Google's picture has around here, without its light
  #cooks = 0; // how many are being made ready ahead of time
  #next = null; // houses next to one that breaks: a map of 2 m cells, to notice when something falls on them
  #jobs = []; // whatever changes which places the physics knows, or what stands in them, one after the other: { f, rank, ok, mild }
  #works2 = false; // is one of them at it?
  #since0 = 0; // the first run of this round
  #offset = 0;
  pits = []; // craters, see pits.js
  wash = null; // what the drone's propellers do to the air, see wash.js, and at: where in the scene. main.js says so once per picture
  #digs = 0; // how often one of them came or went
  #rested = ''; // which shadows of what does not move are drawn already
  #shelved = 0; // counts what the physics handed out, see #shelve
  #lying = []; // steel balls that came to rest somewhere else: { p, q, r, arm }
  #stumps = new Map(); // towers of which ours stand in the picture instead of Google's, see unveil(): key -> { columns, low, top, fade }
  #olds = []; // the ground of a place the physics let go of keeps its colors: { soil, low }
  #nextNear = 0;
  #away = 0; // how many pieces of what stands aside are not in their place
  #downs = 0; // the same for what the physics has
  #here = 0; // how many pieces of buildings the physics has
  #rolls = 0; // how many balls it has
  #later = 0; // when to look who stands next to what broke
  aimed = null; // the real house one looks at: { home, part, name }
  later = null; // a list: what the graphics card has to work out for the next picture goes there, and somebody does it when the last one is handed over
  load = 0; // how much of the graphics card the physics and the smoke need, 0 to 1. A guess from what was measured: a step takes 1.9 ms, and one more for 18,000 things
  behind = false; // the physics does not keep up: then there are fewer pictures (pace.js), so it gets its share of the graphics card
  #watch = { from: 0, asked: 0, newest: 0 };
  effort = { steps: 0, ms: 0, n: 0, moving: 0, contacts: 0 }; // what the physics has done so far, and how long that took
  sums = new Sums(); // what the last hit did, for Newton's page
  bill = new Bill(); // what this round costs
  #billed = -1; // when that is added up again
  tape = new Tape((navigator.deviceMemory ?? 8) > 7 ? 5e8 : 2e8); // what happened since everything stood
  film = null; // while one watches it again: { want: the time to be shown, hook: where the cable hangs, ... }, see watch()

  /** told: crash(speed) when the drone ran into something, hit(strength, material, place) for the ears. */
  constructor({ world, light, renderer, terrain, told, ask, soil = null, fine = true }) { // fine: is there room for sharp surfaces on the graphics card?
    Object.assign(this, { world, light, renderer, terrain, told, fine });
    const cube = light.uniforms.chances?.value ?? chances();
    this.gap = world.gap = new Gap(renderer, cube, MANY ? 34 : fine ? 20 : 8); // so many pages each way: 1,156 of them take 265 MB
    this.town = new Town(ask, { read: readScan, changed: (ids) => this.#forget(ids), over: (lat, lon) => this.#ask({ do: 'spans', lat, lon }, this.cook).then((d) => d.spans) });
    this.town.scanned = (row, col) => world.open?.anew(row, col); // now the map shows the trees, too
    if (world.open) world.open.free = (lat, lon, far) => this.#untouched(lat, lon, far);
    light.useGap(this.gap);
    const { group } = this, steel = new MeshStandardMaterial({ roughness: 0.32, metalness: 0.95 }), rope = new MeshStandardMaterial({ color: 0x2b2d30, roughness: 0.7 });
    for (const m of [steel, rope]) light.dress(m);
    group.matrixAutoUpdate = false;
    world.geo.add(group);
    const things = this.things = new Still();
    this.soils = things.gather = new Soils(renderer, things);
    this.gray = new Color(0x8d9299);
    this.skins = new Skins(renderer, fine ? 2048 : 1024);
    this.blocks = new Blocks(light, this.skins, cube, this.gap.uniforms);
    this.street = new Street(light, this.skins, cube, this.gap.uniforms);
    this.under = soil && new Under(soil);
    this.aside = new Aside(Array.from({ length: fine ? (MANY ? 3 : 6) : 1 }, () => new Blocks(light, this.skins, cube, this.gap.uniforms)));
    this.hues = new Hues(renderer, world.open ? 1 : undefined); // Google's picture shows walls darker than they are
    this.portraits = new Portraits(renderer, DOTS, MANY);
    const faced = (b) => { b.uniforms.hues.value = this.hues.texture; for (const [k, v] of Object.entries(this.portraits.uniforms)) b.uniforms[k].value = v; };
    for (const b of [this.blocks, this.street.blocks, ...this.aside.shelves]) faced(b);
    this.dyes = new Dyes(renderer, this.blocks.goods.crowns);
    if (world.open) this.blocks.goods.crowns.crownTone.value.set(0.52, 0.66, 0.72); // there they stand among trees of that map, which are darker than Google's
    this.blocks.goods.crowns.dyes.value = this.dyes.texture;
    this.balls = new InstancedMesh(new SphereGeometry(1, 48, 28), steel, BALLS + 2 + LYING);
    this.balls.instanceMatrix.setUsage(DynamicDrawUsage);
    for (let i = 0; i < BALLS + 2 + LYING; i++) this.balls.setColorAt(i, this.gray);
    this.balls.frustumCulled = false;
    this.balls.count = 0;
    this.#bomb(light).catch((err) => console.warn('The bombs stay plain:', err.message));
    this.soil = this.#soil(light);
    this.white = new MeshStandardMaterial({ color: 0xb9b9b2, roughness: 0.85, metalness: 0, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -8 }); // the lines on a parking lot
    light.dress(this.white);
    this.leaves = this.#foliage(light);
    this.dust = new Dust(light);
    this.water = new Spray(light);
    this.bits = new Bits(light, this.skins);
    this.smoke = new Smoke(renderer, light, this.blocks.chances);
    this.fire = this.smoke.fire = new Fire(renderer, light);
    this.smoke.over = (target, veil, camera, finish) => this.fire.draw(target, veil, camera, this.group.matrixWorld, this.smoke.on ? this.smoke.box : null, finish);
    this.rope = new Mesh(new CylinderGeometry(0.02, 0.02, 1, 6), rope);
    this.rope.visible = this.rope.frustumCulled = false;
    things.moves(this.rope);
    things.add(...this.blocks.meshes, ...this.street.blocks.meshes, ...this.aside.shelves.flatMap((b) => b.meshes), this.balls, this.rope, this.bits);
    this.ghost = new Ghost();
    group.add(things, this.dust, this.water, this.ghost);
    // the same things once more, for their shadows only
    this.stage = new Scene();
    this.shade = new Group();
    this.rest = new Scene(); // and of those that do not move
    this.resting = new Group();
    this.shade.matrixAutoUpdate = this.resting.matrixAutoUpdate = false;
    const round = this.round = new InstancedMesh(this.balls.geometry, light.caster, 1);
    round.instanceMatrix = this.balls.instanceMatrix;
    round.frustumCulled = false;
    this.shade.add(...this.blocks.shades, round, ...this.bits.shades);
    this.resting.add(...this.street.blocks.shades, ...this.aside.shelves.flatMap((b) => b.shades));
    this.blocks.goods.load(things, this.shade, async (n, less) => (await this.#ask({ do: 'tree', n, less }, this.cook)).tree);
    Promise.all(this.aside.shelves.map((b) => b.goods.adopt(this.blocks.goods, things, this.resting))).catch((err) => console.warn(`furniture stays plain where the physics is not: ${err.message}`));
    this.aside.more = () => { // one more before they are full: what is broken stays broken
      if (this.aside.shelves.length >= (fine ? 14 : 2)) return;
      const b = new Blocks(light, this.skins, cube, this.gap.uniforms);
      faced(b);
      things.add(...b.meshes);
      this.resting.add(...b.shades);
      b.goods.adopt(this.blocks.goods, things, this.resting).then(() => { b.goods.ready = true; }).catch((err) => console.warn(`furniture stays plain there: ${err.message}`));
      this.aside.open(b);
    };
    this.stage.add(this.shade);
    this.rest.add(this.resting);
    this.#hire();
    const dress = (again) => this.skins.load().catch((err) => { console.warn('surfaces:', err.message); this.skins.loading = null; if (again) setTimeout(dress, 3000); }); // without them everything has plain colors, and breaks all the same
    dress(true);
  }

  #front() { return new Desk((why) => { console.error('The physics stopped:', why); if (this.on) this.told.failed?.(why, this.#works); }); }

  /** One worker for the physics, and one that makes the buildings. */
  #hire() {
    const { desk } = this, one = (file, name) => Object.assign(new Worker(file, { type: 'module', name }), { onmessage: ({ data }) => { if (desk === this.desk) this.#news(data); }, onerror: (e) => desk.fail(e.message) });
    this.worker = one('wreck-worker.js', MANY ? 'many' : 'few');
    this.cook = one('cook-worker.js', 'cook');
    this.masons = Array.from({ length: this.fine ? 3 : 1 }, () => one('cook-worker.js', 'mason')); // who lays out the pieces of a house that will not wait for the physics
    const { port1, port2 } = new MessageChannel(); // what is finished goes from one to the other, not through here
    this.worker.postMessage({ do: 'port', port: port1 }, [port1]);
    this.cook.postMessage({ do: 'port', port: port2 }, [port2]);
    if (this.#hand) this.cook.postMessage({ do: 'hand', on: true });
    this.#cook(this.kind).catch(() => {});
  }

  /** It worked, and then the graphics card or a worker was gone, a new driver is enough for that. When everything begins anew anyway, so does the physics. */
  #revive() {
    for (const w of [this.worker, this.cook, ...this.masons]) w.terminate();
    this.#sketches.clear();
    this.desk = this.#front();
    this.#works = false;
    this.#cooking.clear();
    this.cooked.clear();
    this.#kept = [];
    this.#waiting = 0;
    this.#awake = this.moving = false;
    this.#coming2 = [];
    this.#hire();
  }

  /** Earth and gravel, where a real house stood. meadow: the colors of the ground around it. */
  #soil(light, meadow = this.meadow) {
    const m = new MeshStandardMaterial({ roughness: 1, metalness: 0 });
    light.dress(m);
    const dressed = m.onBeforeCompile;
    m.onBeforeCompile = (s) => {
      dressed(s);
      Object.assign(s.uniforms, this.skins.uniforms, meadow);
      s.vertexShader = plain(s.vertexShader).replace('#include <common>', '#include <common>\nattribute float kind; attribute vec3 yard; attribute vec2 cover; varying vec3 spot, up0, yard0; varying vec2 cover0; varying float what;').replace('#include <begin_vertex>', '#include <begin_vertex>\nspot = position; up0 = normal; what = kind; yard0 = yard; cover0 = cover;');
      s.fragmentShader = s.fragmentShader.replace('open(sunDepth, sunBox, inWorld, outward', 'open(sunDepth, sunBox, inWorld + vec3(0., .3, 0.), outward') // the map's ground ends in rags above ours, and left black spots between them
        .replace('#include <common>', `#include <common>\nvarying vec3 spot, up0, yard0; varying vec2 cover0; varying float what;\n${PHOTO}
          uniform sampler2D meadow; uniform vec4 meadowBox;
          /** What color Google's ground has at a spot. Where something stood it goes on from all sides: the coarser mipmaps know what lies around the gap. */
          vec4 lawn(vec2 p) {
            vec4 sum = vec4(0.); float left = 1.; vec2 uv = (p - meadowBox.xy) * vec2(1., -1.) * meadowBox.z + vec2(0., 1.);
            for (int l = 0; l < 9 && left > .03; l++) { vec4 t = textureLod(meadow, uv, float(l)); float a = left * smoothstep(.02, .7, t.a); if (a > 0.) sum += vec4(t.rgb / max(t.a, 1e-4), 1.) * a; left -= a; }
            return left < .5 ? vec4(sum.rgb / max(sum.a, 1e-4), 1.) : vec4(0.);
          }`)
        .replace('#include <color_fragment>', `bool wall0 = abs(up0.y) < .5; vec3 along0 = wall0 ? normalize(cross(vec3(0., 1., 0.), up0)) : vec3(1., 0., 0.); vec2 on0 = wall0 ? vec2(dot(spot, along0), spot.y) : spot.xz * .7; bool pit0 = what > .1 && what < .2; bool slab0 = what > .3 && what < .34; int k0 = what > .6 ? P_OLDBRICK : what > .35 ? P_CONCRETE : slab0 ? P_BROKEN : wall0 && !pit0 ? P_ROCK : P_RUBBLE;
          Skin s0 = photo(k0, on0, dFdx(on0), dFdy(on0), vec3(0., 0., 1.), vec3(0., 0., 1.), 0.); diffuseColor.rgb = k0 == P_RUBBLE ? dye(s0.color, P_RUBBLE, pit0 ? yard0 : vec3(.155, .125, .092), pit0 ? .93 : .85) : k0 == P_ROCK ? dye(s0.color, P_ROCK, vec3(.17, .15, .125), .7) : k0 == P_CONCRETE && yard0.x > 0. ? dye(s0.color, P_CONCRETE, yard0, .85) : s0.color * .8; ownShut = s0.shut; vec2 lean0 = s0.lean.xy;
          vec2 at1 = spot.xz, dx1 = dFdx(at1), dy1 = dFdy(at1); vec3 yard1 = yard0; vec2 cover1 = cover0;
          if (slab0) { vec3 tar0 = yard0; if (meadowBox.w > .5) { vec4 l1 = lawn(at1); if (l1.a > 0.) tar0 = l1.rgb; } diffuseColor.rgb = dye(s0.color, P_BROKEN, wall0 ? yard0 * .6 : tar0, .9); lean0 *= .5; } // its color is the one it has in the picture, and where it broke it is black
          if ((pit0 || slab0) && cover0.x > .01) { float lump0 = s0.color.g / MEAN[P_RUBBLE].g; float luck0 = smoothstep(.2, .8, snowGrain(vec3(spot.x * 7., 1.7, spot.z * 7.))); if (cover0.x > .18 + .42 * clamp(lump0 - .35, 0., 1.3) + .3 * luck0) discard; } // what was thrown out lies there in crumbs
          if (pit0 || slab0) cover1.x = 0.;
          if (meadowBox.w > .5 && what < .1) { vec4 l0 = lawn(at1); if (l0.a > 0.) { yard1 = l0.rgb; cover1.y = smoothstep(1.02, 1.2, l0.g / max(max(l0.r, l0.b), 1e-4)); } }
          if (cover1.x > .004) { // around the house it is what the picture shows there
            Skin g0 = photo(P_GRASS, at1, dx1, dy1, vec3(0., 0., 1.), vec3(0., 0., 1.), 0.), h0 = photo(P_BROKEN, at1, dx1, dy1, vec3(0., 0., 1.), vec3(0., 0., 1.), 0.); // asphalt: little stones, no seams
            float grass0 = smoothstep(.25, .6, cover1.y + (dot(g0.color, vec3(.33)) / dot(MEAN[P_GRASS], vec3(.33)) - 1.) * .18), much0 = smoothstep(.2, .7, cover1.x + (s0.color.g / MEAN[P_RUBBLE].g - 1.) * .3);
            if (what > .03 && what < .07) { diffuseColor.rgb = yard1; lean0 = vec2(0.); much0 = 0.; } // water is smooth
            diffuseColor.rgb = mix(diffuseColor.rgb, mix(dye(h0.color, P_BROKEN, yard1, .9), dye(g0.color, P_GRASS, yard1, .93), grass0), much0); ownShut = mix(ownShut, mix(h0.shut, g0.shut, grass0), much0); lean0 = mix(lean0, mix(h0.lean.xy, g0.lean.xy, grass0), much0);
          }`)
        .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\nmaterial.specularColor = material.specularColorBlended = vec3(0.); material.specularF90 = 0.;') // no sheen: on something as dark as asphalt it makes a third of the light, and Google's next to it has none
        .replace('#include <normal_fragment_maps>', 'normal = normalize(normal + mat3(viewMatrix) * (wall0 ? along0 * lean0.x + vec3(0., lean0.y, 0.) : vec3(lean0.x, 0., -lean0.y)) * .8);');
    };
    m.customProgramCacheKey = () => 'soil';
    m.soil = true; // all that wear the same one are drawn together
    return m;
  }

  /** The wall of leaves where a hole in Google's trees ends (grove.js): in the color of the tree that goes on there, and darker toward its foot. */
  #foliage(light) {
    const m = new MeshStandardMaterial({ roughness: 1, metalness: 0, side: DoubleSide });
    light.dress(m);
    const dressed = m.onBeforeCompile;
    m.onBeforeCompile = (s) => {
      dressed(s);
      Object.assign(s.uniforms, { dyes: this.blocks.goods.crowns.dyes, chances: this.blocks.uniforms.chances });
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform sampler2D dyes; attribute vec2 leaf; varying vec3 dye0; varying vec3 spot; varying float up1;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nspot = position; up1 = leaf.y; int k1 = -1 - int(leaf.x); dye0 = texelFetch(dyes, ivec2(k1 & 255, k1 >> 8), 0).rgb; dye0 *= dye0;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform highp sampler3D chances; varying vec3 dye0; varying vec3 spot; varying float up1; float leafy(vec3 p) { vec3 i = floor(p), f = p - i; return textureLod(chances, (i + f * f * (3. - 2. * f) + .5) / 128., 0.).r; }')
        .replace('#include <color_fragment>', `float near1 = clamp(.05 / max(length(fwidth(spot)), 1e-4), 0., 1.), n1 = leafy(spot * 2.3) * .4 + leafy(spot * vec3(6.7, 9.1, 6.7) + 7.) * .35 + mix(.5, leafy(spot * vec3(19., 27., 19.) + 3.), near1) * .25; // branches, twigs and leaves; from far away they are one
          vec3 leaf1 = vec3(.040, .054, .022); if (dye0.g > .001) leaf1 = mix(dye0, leaf1 * dye0.g / leaf1.g, .5);
          diffuseColor.rgb = leaf1 * mix(.10, .85, pow(clamp(up1, 0., 1.), 1.6)) * (.3 + 1.3 * smoothstep(.3, .7, n1));`);
    };
    m.customProgramCacheKey = () => 'foliage';
    return m;
  }

  /** The spot on Earth everything is counted from. It stays for as long as something is there, or on its way: a bomb that falls from high up would go off a mile away, and smoke, the pieces of a plane and whoever hangs on a parachute would be gone all at once. */
  #anchor(pos) {
    if (this.anchored && (this.own.length || this.#balls.size || this.#loose.size || this.#waking.size || this.#moving || this.#building || this.#planting || this.#held || this.film || this.#in(pos).setY(0).length() < (this.#scars() || this.smoke.shows || this.aloft?.() ? WIDEST - HALF : 1225))) return;
    if (!this.#idle()) for (const b of [...this.built]) this.#drop(b);
    const e = this.world.toEarth(pos), was = this.anchored ? this.group.matrixWorld.clone() : null;
    if (was) this.#only();
    this.world.frame(e.lat, e.lon, e.h, 0, this.group.matrix);
    this.group.updateMatrixWorld(true);
    if (was) this.#carry(was.premultiply(_m.copy(this.group.matrixWorld).invert()));
    this.town.settle((lat, lon) => { const p = this.#in(this.world.toWorld(lat, lon, e.h)); return [p.x, p.z]; });
    this.anchored = true;
    this.#unground(); // it is counted from the old spot
    this.#frames++;
    this.tape.clear(null, this.marks);
  }
  aloft = null; // is anything of a plane still coming down? See skyhigh.js
  #frames = 0; // how many times that has been another spot
  #held = 0; // so many are just getting something ready, and count on it

  /** Finds out what is there: houses, trees, and how high the ground is under them. */
  #around2(spot, near, sure) { this.under?.near(spot.lat, spot.lon); return this.town.look(spot, near, sure); }
  /** The same for a spot of the frame that something is on its way to: nobody may forget who stands there. */
  #listed(p, near) { return this.#around2(this.world.toEarth(this.#out(new Vector3(p.x, p.y, p.z))), near, true); }

  /** Nothing of ours stands or lies within so many meters. Otherwise the picture has to stay as it is there: the holes in it fit. */
  #untouched(lat, lon, far) { if (!this.touched && !this.#fronts.size && !this.#stumps.size) return true; const p = this.#in(this.world.toWorld(lat, lon, 0)).clone(), near = (x, z, r) => Math.hypot(x - p.x, z - p.z) < 0.75 * far + r; return !this.built.some((b) => near(b.at[0], b.at[2], (b.size ?? 20) + 25)) && !this.aside.list.some(({ item: b }) => near(b.at[0], b.at[2], (b.size ?? 20) + 25)) && !this.pits.some((q) => near(q.x, q.z, q.wide1 + 10)) && ![...this.#fronts.values()].some((f) => near(f.home?.x ?? p.x, f.home?.z ?? p.z, 30)); }
  /** On the map without Google the laser scans around the drone are read also while the weapons are safe: without them there are no trees. */
  scout({ pos, vel }) { if (!this.on && !this.film && vel.length() < 60) this.town.look(this.world.toEarth(_v.copy(pos).addScaledVector(vel, 2))); }

  /** What stands there without the trees. */
  get own() { return this.built.filter((b) => !b.trees && !b.car); }

  /** Does anything that somebody built stand anywhere? */
  /** Is anything of ours out there: something built, something broken, a hole in the ground? */
  get touched() { return this.built.length > 0 || this.pits.length > 0 || this.aside.list.length > 0 || this.#loose.size > 0; }
  get any() { return this.own.length > 0 || this.aside.list.some((r) => !r.item.trees && !r.item.car); }

  /** Is nothing there but trees nobody has touched? Then the physics may look at another place, and they stay behind: Google's come back. */
  #idle() {
    if (this.#awaits || this.own.length || this.built.some((b) => b.car || b.trees?.some((t) => t.down))) return false;
    if (!this.built.length && ![...this.#fronts.values()].some((f) => !f.on)) return true;
    for (const b of [...this.built]) { this.#drop(b); this.#shut(b.columns); }
    this.#unfront(true);
    if (!this.aside.size && !this.#fronts.size && !this.pits.length && !this.#parks.length && !this.#stumps.size) { this.gap.clear(); this.light.setHoles(false); }
    this.light.opened();
    return true;
  }

  // ------------------------------------------------ what stays where it is while the physics is somewhere else

  /** Takes some of what stands here out of the physics, one after the other. It stays in the picture just as it lies there now, see aside.js. Whatever gets hit in that moment stays where it is, unless all of them have to go. */
  #shelve(items, all = false) { return this.#shelving = this.#shelving.then(() => this.#lift(items, all)).catch((err) => { console.warn('It could not be kept:', err.message); }); }
  #shelving = Promise.resolve();
  async #lift(items, all) {
    const asked = performance.now(), run = this.#run, { aside, blocks } = this, L = blocks.look.image.data, u = blocks.uniforms;
    const dt = Math.max(1 / 240, this.#t1 - this.#t0), was = this.older, is = this.newer;
    const got = await Promise.all(items.filter((b) => b.first !== undefined && !b.leaves).map(async (item) => { const id = ++this.#shelved, { first } = item; item.leaves = true; return { id, item, first, pose: (await this.#ask({ do: 'lift', first, id }).finally(() => { item.leaves = false; })).lifted }; }));
    for (const { id, item, first, pose } of got) try {
      if (run !== this.#run || !pose || !this.built.includes(item) || item.first !== first || (!all && item.struck > asked)) { this.worker.postMessage({ do: 'lose', ids: [id] }); continue; } // it was cleared away in the meantime
      const { n, slot: s, home, at } = item, own = !home && !item.trees && !item.car, look = L.slice(16 * first, 16 * (first + n)), k = PAD0 + s;
      if (home) this.#down2(pose, look, first, was, is, dt);
      const pad = own ? { look: L.slice(16 * k, 16 * k + 16), pose: this.#base.slice(8 * k, 8 * k + 8) } : null;
      for (let i = 0; i < n; i++) look[16 * i + 12] -= slot(s);
      if (pad) pad.look[12] -= slot(s);
      if (home && this.#on(at[0], at[2])) item.columns ??= this.#shell(home, at[1], item.part);
      const r = { id, item, look, pose, kin: blocks.joined(first, n), site: u.sites.value[s].toArray(), paint: u.paints.value[s], pad, down: item.trees || item.car ? 0 : this.#fallen(item, look, pose) };
      this.#stows(r); // what is broken stays broken, from far away with fewer pieces
      if (!aside.list.some((x) => x.item === item)) { this.worker.postMessage({ do: 'lose', ids: [id] }); continue; }
      this.#drop(item, true);
      if (home) this.#felt.set(item.kind, asked); // from now on it misses what blows up beside it
      item.first = item.slot = undefined;
    } catch (err) { // that one is gone. All the others are still to come, or the physics would be full of what it does not have anymore, and nobody could open another house
      console.warn('One of them could not be kept:', err.message, typeof DEV === 'undefined' ? '' : err.stack);
      this.worker.postMessage({ do: 'lose', ids: [id] });
      this.#drop(item);
      this.#ruins.delete(item.kind);
      this.#shut(item.columns);
    }
    this.#shaded = '';
    this.#tally();
  }

  /** The last few pieces of a ruin that are still in the air when it leaves the physics lie where they would have come down. pose, look: of all of them, was, is: where everything was a step ago and is now. */
  #down2(pose, look, first, was, is, dt) {
    for (let o = 0, l = 0, q = 8 * first; o < pose.length; o += 8, l += 16, q += 8) {
      if (pose[o + 3] > 0.75 || pose[o + 1] < -4000) continue;
      const v = [0, 1, 2].map((k) => (is[q + k] - was[q + k]) / dt);
      if (!(v[1] < -2.5 || Math.hypot(...v) > 5) || Math.hypot(...v) > 90) continue;
      const y0 = this.#floor(pose[o], pose[o + 2], pose[o + 1]), t = (v[1] + Math.sqrt(Math.max(0, v[1] * v[1] + 19.62 * Math.max(0, pose[o + 1] - y0)))) / 9.81, x = pose[o] + v[0] * t, z = pose[o + 2] + v[2] * t, y = this.#floor(x, z, pose[o + 1]);
      if (!(y > -4000) || y > pose[o + 1]) continue;
      pose[o] = x;
      pose[o + 1] = y + 0.15 + 0.35 * Math.min(look[l], look[l + 1], look[l + 2]);
      pose[o + 2] = z;
    }
  }

  /** How many of its pieces are not in their place anymore. */
  #fallen({ at, turn: a }, look, pose) {
    const c = Math.cos(a), s = Math.sin(a);
    let n = 0;
    for (let o = 0, p = 0; p < pose.length; o += 16, p += 8) if (pose[p + 3] > 0.75 || Math.hypot(at[0] + look[o + 4] * c + look[o + 6] * s - pose[p], at[1] + look[o + 5] - pose[p + 1], at[2] - look[o + 4] * s + look[o + 6] * c - pose[p + 2]) > 0.5) n++;
    return n;
  }

  /** What goes first when there is no room for more: trees nobody has touched, then cars, then trees, then real houses. What somebody built goes last, and in all of that the farthest away first. */
  #spare2() {
    const eye = this.#in(this.#eye), rank = ({ item: b }) => (b.trees ? (b.trees.some((t) => t.down) ? 2 : 0) : b.car ? 1 : b.home ? 3 : 4), far = ({ item: { at } }) => Math.hypot(at[0] - eye.x, at[2] - eye.z);
    return this.aside.list.reduce((a, r) => (!a || rank(r) < rank(a) || (rank(r) === rank(a) && far(r) > far(a)) ? r : a), null);
  }

  /** It gets a place among everything that lies aside. What is broken stays broken, from far away with fewer pieces, and only when that does not help one of them goes. Null if there is no room at all. */
  #stows(r) {
    for (let one; ;) {
      if ((one = this.aside.put(r, this.dyes))) return one;
      if (!this.aside.crowded && this.aside.squeeze(this.#in(this.#eye).toArray(), this.dyes)) continue;
      const old = this.#spare2();
      if (!old) return null;
      this.#forfeit(old);
    }
  }
  /** One of them goes for good, and Google's picture is whole again there. */
  #forfeit(r) {
    const { item } = r, { home } = item;
    this.aside.drop(r);
    if (r.id) this.worker.postMessage({ do: 'lose', ids: [r.id] });
    this.#free(item);
    if (home) { this.#ruins.delete(item.kind); if (!this.#fronts.has(home.id) && !this.#kin(home.id)) this.#unlot(home.id); }
    this.#shut(item.columns);
    this.#tally();
  }

  /** Does another part of that house still lie somewhere? */
  #kin(id) { return this.built.some((b) => b.home?.id === id) || this.aside.list.some((r) => r.item.home?.id === id); }

  /** Nobody needs what lies around one of them anymore. */
  #free(b) { b.unpin(); if (!b.mesh) return; this.things.remove(b.mesh); b.mesh.geometry.dispose(); for (const m of b.mesh.children) m.geometry.dispose(); }

  /** Google's picture is whole again in these columns, except where something else of ours is. */
  #shut(columns) {
    const { gap } = this;
    if (!columns?.length || !gap.used) return;
    gap.shut(columns);
    const here = span(columns), too = ({ columns: c }) => { if (!c?.length || c === columns) return false; const [a, b, d, e] = span(c); return a <= here[2] && d >= here[0] && b <= here[3] && e >= here[1]; }; // those next to it that lost something, too
    for (const b of [...this.built, ...this.aside.list.map((r) => r.item)]) if (too(b)) this.#hole(b);
    for (const f of this.#fronts.values()) if (f.on && too(f)) this.#open2(f, Math.round(255 * f.fade));
    for (const p of this.pits) if (too(p)) gap.column(p.columns, p.low, p.top);
    for (const p of this.#parks) if (too(p)) this.#clear2(p);
    for (const s of this.#stumps.values()) if (too(s)) this.#cut(s);
    gap.flush();
    this.light.opened();
  }

  /** All of the hole that belongs to one of them. */
  #hole(b) { if (b.trees) this.gap.column(b.columns, b.at[1] - 12, b.at[1] + b.tall + 12, Math.round(255 * b.fade)); else if (b.home && b.atOnce && b.wave) this.gap.column(b.columns, b.at[1] - 4, b.at[1] + b.roof); }

  /** Pictures of the ground that nothing wears anymore. */
  #tidy() {
    const worn = new Set([...this.things.children.map((m) => m.material), ...this.#grounds.map((g) => g.soil)]);
    this.#olds = this.#olds.filter((o) => { if (worn.has(o.soil)) return true; o.low?.dispose(); o.soil.dispose(); return false; });
  }

  // ------------------------------------------------ the places the physics knows

  /** Which of them counts at a spot of the frame: the one whose middle is the closest, as on the graphics card (stands() in smash.wgsl.js). Null where nobody knows the ground. */
  #on(x, z) { let best = null, low = Infinity; for (const g of this.#grounds) { const d = Math.max(Math.abs(x - g.x), Math.abs(z - g.z)); if (d < low && d < g.half) { low = d; best = g; } } return best; }
  /** All of them that reach into a circle around a spot: where two lie over each other both have to hear what changes there. */
  #spanning(x, z, r) { return this.#grounds.filter((g) => Math.abs(x - g.x) < g.half + r && Math.abs(z - g.z) < g.half + r); }
  /** From now on that one is worked on. */
  #focus(p) { const g = this.#on(p.x, p.z); if (g) { this.#arena = g; g.used = performance.now(); } return g; }
  /** Says that something is on its way there: it stays for a while. */
  #needs(p, ms = 0) { const g = this.#on(p.x, p.z); if (g) g.used = Math.max(g.used, performance.now() + ms); }

  /** Is a house there about to fall, or something about to hit it? Then the place stays. */
  #falling2(g) { const now = performance.now(); return this.built.some((b) => (now - (b.struck ?? -1e9) < (b.seen ? STILL : 3500) || now < (b.due ?? 0) + 400) && this.#on(b.at[0], b.at[2]) === g); }
  /** Which of them the physics can do without: far from the drone and from the next spot, where nothing moves and nothing is on its way. Null when all of them are needed. */
  #least(to) {
    const me = this.#in(this.#eye), now = performance.now(), worth = (g) => Math.min(Math.hypot(g.x - me.x, g.z - me.z), Math.hypot(g.x - to.x, g.z - to.z) + 60) - (now - g.stirred < STILL ? 4e4 : 0) - (now - g.used < 6000 ? 2e4 : 0), free = this.#grounds.filter((g) => !this.#falling2(g));
    return free.length ? free.reduce((a, g) => (worth(g) > worth(a) ? g : a)) : null;
  }

  /** The physics lets go of one place, and goes on everywhere else. What was built, broke or fell there stays in the picture just as it lies there now. False if everything was cleared away in the meantime, or if something fell there in that moment. */
  async #abandon(g) {
    const run = this.#run, here = () => this.built.filter((b) => this.#on(b.at[0], b.at[2]) === g);
    await this.#shelve(here().filter((b) => !b.home || b.seen));
    if (run !== this.#run) return false;
    if (!this.#grounds.includes(g)) return true;
    if (here().some((b) => b.home && b.seen)) return false; // something hit it just now: somebody needs this place
    this.#lay(g);
    for (const b of here()) { this.#drop(b); if (b.trees) this.#shut(b.columns); }
    for (const [id, f] of [...this.#fronts]) if (!f.on && this.#on(f.home.x, f.home.z) === g) this.#google(id);
    for (const [id, { home }] of [...this.#lots]) if (this.#on(home.x, home.z) === g && !this.#fronts.has(id) && !this.#kin(id)) this.#unlot(id);
    this.#quit(g);
    this.#tally();
    return true;
  }
  #quit(g) {
    this.worker.postMessage({ do: 'leave', which: g.which });
    this.#grounds = this.#grounds.filter((x) => x !== g);
    this.#past(g);
    if (this.#arena === g) this.#arena = this.#grounds.at(-1) ?? null;
    this.#tidy();
  }

  /** What is left of one of them: the colors of its ground, as long as something wears them. */
  #past(g) { g.look?.top.dispose(); if (g.soil) this.#olds.push({ soil: g.soil, low: g.look?.low }); g.look = null; }

  /** The physics forgets all of them. */
  #unground() {
    for (const g of this.#grounds) { this.worker.postMessage({ do: 'leave', which: g.which }); this.#past(g); }
    this.#grounds = [];
    this.#arena = this.#mid = null;
    this.#tidy();
  }

  /** Who can leave the physics: what nobody has seen yet and nothing is about to hit, and what has come to rest. is(b): who counts. Nothing stops in the middle of its fall: as long as something moves or came just now it stays. calm: only what has been still for a long time. */
  #resting(is, calm = false) {
    const now = performance.now(), me = this.#in(this.#eye), old = (b) => now - (b.came ?? 0), rests = (b) => now - (b.stirred ?? 0), still = (b) => { const far = Math.hypot(b.at[0] - me.x, b.at[1] - me.y, b.at[2] - me.z); return far > 400 ? 900 : far > 150 ? 1800 : STILL; }, needed = (b) => now < (b.due ?? 0) + 400 || (b.waits > 0 && old(b) < 9000) || (b.home && !b.seen ? now < Math.max((b.came ?? 0) + (b.due ? 1500 : 9000), (b.struck ?? 0) + 3500) : old(b) < still(b) || now - (b.struck ?? 0) < 1500), all = this.built.filter((b) => b.first !== undefined && !b.leaves && is(b) && !needed(b));
    return all.filter((b) => (b.home && !b.seen) || rests(b) > (calm ? 1 : 0.4) * still(b));
  }
  /** Who of them goes best: first what nobody has seen, then what is far away and has been still for a long time. */
  #calmest(is) {
    const now = performance.now(), me = this.#in(this.#eye), all = this.#resting(is, true), worth = (b) => (b.home && !b.seen ? 1e5 : 0) + Math.hypot(b.at[0] - me.x, b.at[2] - me.z) + 4 * Math.min(60, (now - (b.stirred ?? 0)) / 1000);
    return (all.length ? all : this.#resting(is)).reduce((a, b) => (!a || worth(b) > worth(a) ? b : a), null);
  }
  /** They leave it, and stay in the picture if anybody has seen them. */
  async #putAway(...list) {
    const some = list.filter((b) => !b.home || b.seen);
    if (some.length) await this.#shelve(some);
    for (const b of list) {
      if (!this.built.includes(b) || (b.home && b.seen)) continue; // seen: something hit it just now, and it stays
      const hit = b.home && !b.car && performance.now() - (b.struck ?? -1e9) < 15000;
      this.#drop(b);
      if (b.trees) this.#shut(b.columns);
      if (hit) { this.#felt.delete(b.kind); this.#owed.set(b.kind, { h: { home: b.home, part: b.part, name: b.kind }, to: new Vector3(...b.at), t: b.struck, near: 0, tries: 2 }); } // it was hit, and had to go before anybody saw what that did: it is still owed all of it
    }
  }
  /** Makes room in one piece, out of what has come to rest: one after the other only leaves gaps nothing fits into. False when there is not enough of it. what: { kind }, or { id } of something that lies aside. */
  async #roomFor(what, is) {
    const run = this.#run, may = this.#resting(is), { go } = await this.#ask({ do: 'room', ...what, may: may.map((b) => b.first) });
    if (!go || run !== this.#run) return false;
    await this.#putAway(...may.filter((b) => go.includes(b.first) && this.built.includes(b)));
    return run === this.#run;
  }

  #nextRelief = 0;
  /** While something falls, what has come to rest somewhere else only costs time: every piece in the physics is worked out a hundred and twenty times a second, whether it moves or not. It lies in the picture from then on, and comes back when something hits it. */
  #relieve() {
    const now = performance.now();
    if (now < this.#nextRelief || !this.#awake || this.#dozes) return;
    this.#nextRelief = now + 250;
    const n = this.built.reduce((sum, b) => sum + (b.first === undefined ? 0 : b.n), 0);
    if (n < 9000) return;
    const all = this.#resting((b) => !b.leaves, true).sort((a, b) => b.n - a.n), list = [];
    let some = 0;
    for (const b of all) { if (list.length > 3 || some > 9000) break; list.push(b); some += b.n; }
    if (list.length) this.#putAway(...list).catch(() => {});
  }

  /** Which of all that is there moves right now, as far as anybody can see from here: some pieces of each speak for all of it. */
  #stirs() {
    const now = performance.now(), A = this.older, P = this.newer, dt = Math.max(1 / 240, this.#t1 - this.#t0), eye = this.#in(this.#eye).clone();
    this.#lively = this.built.filter((b) => {
      if (b.first === undefined || !b.n) return false;
      const step = Math.max(1, Math.floor(b.n / 40)), far = Math.hypot(b.at[0] - eye.x, b.at[1] - eye.y, b.at[2] - eye.z), least = Math.max(0.25, 0.0026 * far) * dt; // three dots of the picture in a second
      let n = 0;
      for (let i = b.first + Math.floor(Math.random() * step); i < b.first + b.n; i += step) { const o = 8 * i; if (P[o + 3] < 0.95 && Math.abs(P[o] - A[o]) + Math.abs(P[o + 1] - A[o + 1]) + Math.abs(P[o + 2] - A[o + 2]) > least) n++; }
      const moves = n > (far > 400 || (far > 60 && now - Math.max(b.came ?? 0, b.struck ?? 0) > 7000) ? 2 : 0); // the last few pieces that still slide somewhere
      if (moves) { b.stirred = now; const g = this.#on(b.at[0], b.at[2]); if (g) g.stirred = now; }
      return moves || now - (b.stirred ?? 0) < 300;
    });
  }
  /** One of their pieces, any of them, or null when there is none. all: what is there. */
  #anyOf(all) { let r = Math.floor(Math.random() * all.reduce((s, b) => s + (b.first === undefined ? 0 : b.n), 0)); for (const b of all) { if (b.first === undefined) continue; if (r < b.n) return b.first + r; r -= b.n; } return null; }
  /** The physics lets go of everything. What was built, broke or fell stays in the picture just as it lies there now, with the holes in Google's picture that belong to it. Only what nobody has touched is put away. False if everything was cleared away in the meantime. */
  async #part() {
    const run = this.#run, from = this.#since0;
    await this.#shelve(this.built.filter((b) => !b.home || b.seen), true);
    if (run !== this.#run) return false;
    this.#lay();
    for (const b of this.built.splice(0)) { this.#free(b); if (b.trees) this.#shut(b.columns); }
    this.#sweep(false, true);
    this.#since0 = from; // it is still the same round
    for (const p of this.pits) p.from = -Infinity; // the next tape begins with them
    this.#unground();
    return true;
  }

  /** Steel balls stay where they lie, and one that still flies lies on the ground. g: only those at one of the places. */
  #lay(g = null) {
    const A = this.older, P = this.newer, dt = Math.max(1 / 240, this.#t1 - this.#t0);
    for (const [id, i] of this.#single) {
      const { r, arm, boom } = (id > 0 && id !== this.#hung && this.#balls.get(id)) || {}, o = 8 * i;
      if (!r || arm.flare || P[o + 1] < -4000 || (g && this.#on(P[o], P[o + 2]) !== g)) continue;
      if (boom) { this.#fliesOn(id, i, dt); continue; } // it is still on its way, and goes off where it comes down
      const flies = Math.hypot(P[o] - A[o], P[o + 1] - A[o + 1], P[o + 2] - A[o + 2]) / dt > 1.5;
      this.#lying.push({ p: [P[o], flies ? this.#floor(P[o], P[o + 2], P[o + 1]) + r : P[o + 1], P[o + 2]], q: [...P.subarray(o + 4, o + 8)], r, arm });
      if (g) { this.#balls.delete(id); this.worker.postMessage({ do: 'gone', ids: [id] }); }
    }
    this.#lying.splice(0, Math.max(0, this.#lying.length - LYING));
  }

  /** The physics knows a place from now on. What lies there goes back into it when something is about to hit it, or somebody comes close. */
  #return(g) {
    const { gap } = this, inside = ([x, , z], r) => Math.max(Math.abs(x - g.x), Math.abs(z - g.z)) + r < HALF - 2;
    this.#lying = this.#lying.filter((b) => { // nobody notices that they are a little lower for a moment
      if (!inside(b.p, 2 * b.r) || this.#balls.size >= BALLS / 2) return true;
      const id = ++this.#ball;
      this.#balls.set(id, { r: b.r, arm: b.arm });
      this.tape.balls.set(id, { r: b.r, arm: b.arm });
      this.worker.postMessage({ do: 'ball', id, p: b.p, v: [0, 0, 0], r: b.r, mass: b.arm.mass });
      return false;
    });
    if (this.built.length || this.#fronts.size || this.pits.length || this.#parks.length) this.#colored(g);
    this.#tidy();
    this.#firm();
    if (!this.tape.length) this.tape.holes = gap.used ? gap.copy() : null; // they are there already when the tape begins
    if (gap.used) { this.light.setHoles(true); this.light.opened(); }
  }

  /** What lies aside goes back into the physics, the closest first: from now on it breaks again. list: see aside.js. room: does something else make room for it? One after the other, with whatever else changes a place. */
  async #fetch(list, room = true) {
    const run = this.#run, { aside } = this, all = new Set(list.map((r) => r.item));
    for (const r of list) {
      const { item } = r, { home, trees, car, at, turn, size } = item, own = !home && !trees && !car, kin = (b) => (own ? !b.home && !b.trees && !b.car : home ? b.home : !b.car);
      if (!aside.list.includes(r) || item.flat || !this.#known({ x: at[0], z: at[2] }, 2)) continue;
      const full = () => (own && this.own.filter((b) => !b.home).length >= PADS) || (home && this.built.filter((b) => b.home).length >= HOMES) || this.#slot(item) === undefined;
      let built = null;
      for (;;) {
        const none = full();
        if (!none) ({ built } = await this.#ask(r.id ? { do: 'back', id: r.id, run, by: r.by } : { do: 'build', kind: item.kind, made: this.cooked.get(item.kind)?.made, at, turn, run }));
        if (run !== this.#run) return;
        if (built && !built.no) break;
        const old = room && none ? this.#calmest((b) => !all.has(b) && kin(b)) : null;
        if (none && !old) break; // it is full: this one stays as it is
        if (old) await this.#putAway(old); else if (!room || !await this.#roomFor(r.id ? { id: r.id } : { kind: item.kind }, (b) => !all.has(b))) break;
        if (run !== this.#run) return;
      }
      if (!built || built.no) { r.full = performance.now(); continue; }
      const place = this.#slot(item);
      aside.drop(r);
      if (!trees && !car) this.#downs += r.down ?? 0; // the physics may be asleep, and then it does not say so itself
      Object.assign(item, { first: built.first, n: built.n, stamp: built.stamp, mass: built.mass, bonds: built.bonds, slot: place, came: performance.now(), unpin: car ? () => {} : this.world.pin(this.#out(new Vector3(...at)), size + 8) });
      this.#ruins.delete(item.kind);
      this.built.push(item);
      for (const t of item.trees ?? []) if (!t.down) t.lit = undefined; // whatever was about to blow up is not anymore
      this.#set(item, r);
    }
    this.#pads();
    this.#tally();
    this.#firm();
  }
  /** Puts one of them back into the pictures the way it lay aside. */
  #set(item, { look, pose, kin, site, paint, pad }) {
    const { blocks } = this, u = blocks.uniforms, L = blocks.look.image.data, B = this.#base, { first, n, slot: s, home } = item, k = PAD0 + s;
    L.set(look, 16 * first);
    blocks.join(first, n, kin);
    for (let i = first; i < first + n; i++) L[16 * i + 12] += slot(s);
    B.set(pose, 8 * first);
    if (pad) { L.set(pad.look, 16 * k); L[16 * k + 12] += slot(s); B.set(pad.pose, 8 * k); }
    for (const t of [this.older, this.newer]) { t.set(pose, 8 * first); if (pad) t.set(pad.pose, 8 * k); }
    u.veiled.value[s] = home ? 1 : 0;
    u.paints.value[s] = paint;
    u.sites.value[s].set(...site);
    u.births.value[s].set(-99, 0);
    blocks.look.needsUpdate = blocks.older.needsUpdate = blocks.newer.needsUpdate = true;
    this.#count = Math.max(this.#count, first + n);
    blocks.add(first, n);
    item.old = home ? { gone: item.gone.slice(), lost: item.lost } : true;
    this.#keep(item);
  }

  /** So far away that everything is counted from another spot of the Earth from now on: only what somebody built comes along. */
  #only() {
    for (const r of [...this.aside.list]) if (r.item.home || r.item.trees || r.item.car) this.#forfeit(r);
    this.#unfront();
    for (const p of [...this.pits]) this.#fill(p, true);
    this.gap.clear();
    this.#stumps.clear();
    this.#ruins.clear(); // all of them stand there again
    this.light.setHoles(false);
    this.#lying = [];
    this.marks = [];
    this.#clean();
  }

  /** The same things in the new frame. m: from the old one into it. */
  #carry(m) {
    const list = [...this.aside.list], at = new Vector3(), q = new Quaternion(), turn = 2 * Math.atan2(q.setFromRotationMatrix(m).y, q.w);
    this.aside.clear();
    const move = (pose) => { for (let o = 0; o < pose.length; o += 8) { if (pose[o + 1] > -4000) _v.fromArray(pose, o).applyMatrix4(m).toArray(pose, o); _inv2.fromArray(pose, o + 4).premultiply(q).toArray(pose, o + 4); } return pose; };
    at.setFromMatrixPosition(m);
    for (const r of list) {
      const { item } = r, by = r.by ? { at: _v.fromArray(r.by.at).applyMatrix4(m).toArray(), q: _inv2.fromArray(r.by.q).premultiply(q).toArray() } : { at: at.toArray(), q: q.toArray() };
      _v.fromArray(item.at).applyMatrix4(m).toArray(item.at);
      item.turn += turn;
      item.low += item.at[1] - r.site[1];
      const now = this.aside.put({ ...r, pose: move(r.pose), pad: r.pad && { look: r.pad.look, pose: move(r.pad.pose) }, site: [...item.at, item.turn] });
      if (now) now.by = r.id ? by : null;
    }
  }

  /** How much of what stands anywhere is down, and how much there is. */
  #tally() {
    const add = (list) => list.reduce((s, b) => s + (b.n ?? 0), 0), far = this.aside.list.filter((r) => !r.item.trees && !r.item.car);
    this.#here = add(this.own);
    this.all = this.#here + add(far.map((r) => r.item));
    this.#away = far.reduce((s, r) => s + r.down, 0);
    this.down = this.#downs + this.#away;
  }

  /** Somebody comes close to what stands aside: it has to be solid again before they are there. And the physics lets go of a place far away where everything has come to rest. */
  #close({ pos, vel }) {
    const now = performance.now();
    if (now < this.#nextNear || this.#still || this.#building) return;
    this.#nextNear = now + 120;
    const p = this.#in(pos), v = _w.copy(vel).applyQuaternion(_q.setFromRotationMatrix(_inv)), fast = v.length(), run = this.#run, turn = (work) => this.#inLine(() => (this.on && this.#runs(run) ? work() : null));
    const far = this.#moving ? null : this.#grounds.find((g) => Math.hypot(p.x - g.x, p.z - g.z) > FAR && now - g.stirred > 20000 && now - g.used > 20000);
    if (far) { far.used = now; turn(() => (this.#grounds.includes(far) && !this.#moving ? this.#abandon(far) : null)); return; }
    for (const r of this.aside.near(p.x, p.z, 26 + 1.6 * fast)) {
      const { item } = r, [x, y, z] = item.at, t = fast > 0.5 ? Math.max(0, Math.min(1.6, ((x - p.x) * v.x + (z - p.z) * v.z) / (fast * fast))) : 0;
      if (now - (r.full ?? -1e9) < 4000 || p.y + Math.min(0, v.y * 1.6) > y + item.tall + 14 || Math.hypot(x - p.x - v.x * t, z - p.z - v.z * t) > item.size + 14) continue; // there was no room for it, or somebody only passes by
      r.full = now;
      if (this.#known({ x, z }, 14)) turn(() => this.#fetch([r])); else if (!this.#moving) this.#go(new Vector3(x, y, z), fast > 12 ? 250 : 2600);
      return;
    }
  }
  /** Is something broken, or does something lie around, that would be whole again, or gone, if everything were counted from another spot of the Earth? */
  #scars() {
    const down = (b) => b.car || (b.trees ? b.trees.some((t) => t.down) : b.home && b.seen);
    return this.pits.length > 0 || this.#lying.length > 0 || [...this.#fronts.values()].some((f) => f.on) || this.aside.list.some((r) => down(r.item)) || this.built.some(down);
  }

  #ask(message, who = this.worker) { return this.desk.ask(who, message); }
  /** Why nothing breaks anymore, or null. */
  get failed() { return this.desk.failed; }

  /** Is the physics as fast as real time? If not there are fewer pictures per second until it is: what falls too slowly looks worse than 80 pictures instead of 240. */
  #share(dt) {
    const w = this.#watch, now = performance.now();
    w.asked += dt;
    if (now - w.from < 350) return;
    const got = this.#time.newest - w.newest, k = w.asked > 0.02 && this.moving && got > 0 ? got / w.asked : 1;
    this.behind = this.moving && k < 0.93;
    this.speed = k;
    Object.assign(w, { from: now, asked: 0, newest: this.#time.newest });
  }

  /** From the scene into the frame of the smashing, and back. */
  #in(v, out = new Vector3()) { return out.copy(v).applyMatrix4(_inv.copy(this.group.matrixWorld).invert()); }
  #out(v, out = new Vector3()) { return out.copy(v).applyMatrix4(this.group.matrixWorld); }

  /** Has a building glued and settled. That takes up to a second, once per kind. */
  #never = new Set(); // what nobody knows how to build
  #cook(kind, real = null) {
    if (real?.plan && !this.#cooking.has(kind)) real = { ...real, ...this.#coarse(real.plan) };
    if (!PLANS[kind] && !RIDES[kind] && !mast(kind) && !real) return Promise.resolve(null);
    if (!this.#cooking.has(kind)) {
      if (!real && PLANS[kind]) this.#ask({ do: 'sketch', kind }, this.cook).then((d) => this.#sketched.set(kind, d.look), () => {});
      this.#cooking.set(kind, (real?.plan ? this.#way(real.plan).then(() => this.#ask({ do: 'cook', kind, real }, this.cook)) : this.#ask({ do: 'cook', kind, real }, this.cook)).then(({ cooked }) => {
        if (!cooked) { this.#cooking.delete(kind); throw Object.assign(new Error('it came down without the physics'), { quiet: true }); }
        this.cooked.set(kind, cooked);
        return cooked;
      }, (err) => { console.warn(`${kind} cannot be built:`, err.message); this.#never.add(kind); setTimeout(() => { this.#cooking.delete(kind); this.#never.delete(kind); }, 15000); throw err; })); // and is tried again after a while
    }
    if (real) {
      this.#kept = [...this.#kept.filter((k) => k !== kind), kind];
      const old = this.#kept.filter((k) => this.cooked.has(k) && !this.#waking.has(k) && !this.built.some((b) => b.kind === k) && !this.aside.list.some((r) => r.item.kind === k)).slice(0, this.fine ? -40 : -14);
      if (old.length) { this.#kept = this.#kept.filter((k) => !old.includes(k)); for (const k of old) { this.#cooking.delete(k); this.cooked.delete(k); } this.worker.postMessage({ do: 'forget', kinds: old }); }
    }
    return this.#cooking.get(kind);
  }

  /** How large the panels of a house are at least, and how many pieces it has at most. With nine thousand each, three would be all the physics can hold: seen from far away, or when many come down at once, fewer do. */
  #coarse({ id }) {
    const home = this.town.homes.get(id), me = this.#in(this.#eye), far = home?.x === undefined ? 0 : Math.hypot(home.x - me.x, home.z - me.z, me.y - (this.#landAt(home.x, home.z) ?? me.y)), full = this.built.reduce((n, b) => n + (b.n ?? 0), 0) / SIZES.things;
    return far > 500 || full > 0.6 ? { least: 2, most: 4200 } : far > 200 || full > 0.35 ? { least: 1.5, most: 6000 } : { least: 0, most: undefined };
  }

  /** Which side of a house looks to the street, and where its garage is (doors.js). Its plan knows that before anything is built of it, and it never changes after that. If the photo takes too long it goes without. */
  async #way(plan) {
    plan.gear = Boolean(this.world.open);
    if (plan.own) return this.#like(plan);
    if (plan.kind === 'bridge') return this.#span(plan);
    if (plan.kind === 'tank') return this.#like(plan);
    await this.#fits(plan);
    const home = plan.land && this.town.homes.get(plan.id);
    if (!home || home.plan !== plan || plan.way !== undefined) return;
    const next = this.town.near(home.x, home.z, home.r + 21).map((o) => o.home).filter((o) => o !== home), [x0, z0] = home.corner;
    plan.way = await (home.way ??= Promise.race([approach(home, plan, (x, z) => next.some((o) => Math.hypot(x0 + x - o.x, z0 + z - o.z) < o.r && within(o.out, x0 + x, z0 + z))).catch(() => null), new Promise((ok) => { setTimeout(ok, 700, null); })]));
  }

  /** So do the walls of a large building, see nudged() in fitted.js. Only then is nothing seen of ours that stands out in front of the picture when something breaks. It happens while the workshop waits, so it may not take long. */
  async #fits(plan) {
    const home = this.town.homes.get(plan.id);
    if (this.world.open || !home || home.plan !== plan || !fitting(home) || this.#lots.has(home.id)) return;
    if (home.fits?.plan !== plan) home.fits = { plan, done: this.#walls(home, plan).catch((err) => console.warn('the walls of', plan.id, err.message)) };
    await home.fits.done;
  }
  async #walls(home, plan) {
    this.town.put(home);
    const { x, z, out } = home, c = Math.cos(plan.turn), n = Math.sin(plan.turn), p = new Vector3(), q = new Vector3(), spot = (u, v, y) => p.set(x + u * c + v * n, y, z + v * c - u * n), end = performance.now() + 900;
    const feet = out.map(([a, b]) => { const l = Math.hypot(a - x, b - z) || 1, at = this.world.hit(this.#out(p.set(a + 5 * (a - x) / l, 700, b + 5 * (b - z) / l)).clone(), DOWN, 1500, true); return at ? this.#in(at).y : null; }).filter((y) => y !== null).sort((a, b) => a - b);
    if (feet.length < 3) return;
    const foot = feet[Math.floor(0.3 * feet.length)], next = this.town.near(x, z, home.r + 8).map((o) => o.home).filter((o) => o !== home && o.out.length);
    const far = (u, v, du, dv, y) => { const from = this.#out(spot(u, v, foot + y)).clone(), way = this.#out(spot(u + du, v + dv, foot + y), q).clone().sub(from).normalize(), at = this.world.hit(from, way, 12, true); return at ? at.distanceTo(from) : at; };
    const free = (u, v) => { const { x: a, z: b } = spot(u, v, 0); return !next.some((o) => Math.hypot(a - o.x, b - o.z) < o.r + 1 && (within(o.out, a, b) || beside(o.out, a, b) < 1)); };
    for (;;) { // the search trees of the map may still be on their way
      const got = await nudged(plan, far, free, rest);
      if (home.plan !== plan || this.#lots.has(home.id)) return;
      if (got === undefined && performance.now() < end) { await new Promise((ok) => { setTimeout(ok, 60); }); continue; }
      if (got !== undefined) plan.fit = true; // and nobody moves all of it after that, see #align()
      if (got) { Object.assign(plan, got); home.frame = -1; this.town.put(home); }
      return;
    }
  }

  /** A landmark follows Google's picture of it, see like() in landmarks.js. */
  async #like(plan) {
    const home = this.town.homes.get(plan.id);
    if (!home || home.plan !== plan || plan.liked) return;
    plan.liked = true;
    this.town.put(home);
    const { x, z } = home, c = Math.cos(plan.turn), n = Math.sin(plan.turn), p = new Vector3(), high = (u, v) => { const at = this.world.hit(this.#out(p.set(x + u * c + v * n, 700, z + v * c - u * n)).clone(), DOWN, 1500); return at ? this.#in(at).y : null; };
    if (plan.kind === 'tank') { const y = high(0, 0); if (y !== null) await this.world.fineAt(this.#out(p.set(x, y, z)).clone(), home.r + 8, 2000); }
    const l = await (plan.kind === 'tank' ? gauge : like)(plan, high, rest);
    if (!l || home.plan !== plan || this.#lots.has(home.id)) return;
    Object.assign(plan, l.plan);
    home.dx = (home.dx ?? 0) + l.by[0] * c + l.by[1] * n;
    home.dz = (home.dz ?? 0) + l.by[1] * c - l.by[0] * n;
    home.frame = -1;
    this.town.put(home);
  }

  /** A bridge is as high and as wide as Google's picture has it, see measure() in spans.js. Throws when that shows none there. */
  async #span(plan) {
    const home = this.town.homes.get(plan.id), { under } = this;
    if (!home || home.plan !== plan || plan.rows) return;
    this.town.put(home);
    const { x, z, lat, lon } = home, p = new Vector3(), hit = (u, v, from = 900) => { const at = this.world.hit(this.#out(p.set(x + u, from, z + v)).clone(), DOWN, 1800); return at && this.#in(at).y; }, place = (u, v) => [lat - v / 110950, lon + u / (111320 * Math.cos(lat * Math.PI / 180))], y = hit(0, 0);
    if (y !== null) await this.world.fineAt(this.#out(p.set(x, y, z)).clone(), home.r + 12, 2600);
    for (let i = 0; i < 20 && under && under.at(lat, lon) === null; i++) await new Promise((ok) => { setTimeout(ok, 100); }); // the ground under it is on its way
    const free = (a, b) => { const from = this.#out(p.set(x + a[0], a[1], z + a[2])).clone(), way = this.#out(p.set(x + b[0], b[1], z + b[2])).clone().sub(from), far = way.length(), at = this.world.hit(from, way.divideScalar(far), far); return at ? at.distanceTo(from) / far : 1; };
    const got = await measure(plan, { high: hit, low: (u, v) => under?.at(...place(u, v)) ?? null, wet: (u, v) => Boolean(under?.wet(...place(u, v))), free });
    if (got) { got.sea = this.world.toEarth(this.#out(p.set(x, got.base, z))).h; got.face = await this.#tar(home, got).catch(() => null); if (got.face) got.tar = tinted(got.face); got.side = await this.#girders(home, got).catch(() => null); }
    if (home.plan !== plan || this.#lots.has(home.id)) return;
    if (got) Object.assign(plan, got); else home.plan = 0;
    home.frame = -1;
    this.town.put(home);
    if (!got) throw Object.assign(new Error('The picture shows no bridge there'), { quiet: true });
  }

  /** What color the asphalt or the concrete on a bridge has in the picture, linear, or null. */
  async #tar({ x, z, r }, { rows, base, H }) {
    const n = 128, half = r + 2, px = new Uint16Array(4 * n * n), t = this.terrain.colors(this.group.matrixWorld, [x, base + H, z], half, n, this.light, null, 3), all = [];
    try { await readback(this.renderer, t, px); } finally { t.dispose(); }
    for (const q of rows) if (!q.over) for (let o = 1 - q.l; o < q.r - 1; o += 0.8) {
      const i = Math.floor((q.x - q.u[1] * o + half) / (2 * half) * n), j = Math.floor((1 - (q.z + q.u[0] * o + half) / (2 * half)) * n), k = 4 * (j * n + i), c = [0, 1, 2, 3].map((e) => DataUtils.fromHalfFloat(px[k + e] ?? 0));
      if (i >= 0 && j >= 0 && i < n && j < n && c[3] > 0.5) all.push([c[0] / c[3], c[1] / c[3], c[2] / c[3]]);
    }
    return all.length < 25 ? null : usual(all); // neither the cars nor the lines
  }

  /** And its girders, seen from the side that has more light: { tint, strong: how much of a color that is, 0 to 1 }, or null. */
  async #girders({ x, z }, { rows, base, thick, covered }) {
    const W = 64, H = 8, a = rows[0], b = rows.at(-1), m = rows[rows.length >> 1], l = Math.hypot(b.x - a.x, b.z - a.z) || 1, u = (b.x - a.x) / l, v = (b.z - a.z) / l, cam = new OrthographicCamera(-6, 6, base + m.y - 0.4, base + m.y - Math.max(1.2, thick - 0.4), 0, 2.4), px = new Uint16Array(4 * W * H);
    let best = null;
    cam.matrixAutoUpdate = cam.matrixWorldAutoUpdate = false;
    if (!covered) for (const q of [1, -1]) {
      const out = [-v * q, u * q], far = (q > 0 ? m.r : m.l) + 1.4, t = new WebGLRenderTarget(W, H, { type: HalfFloatType, format: RGBAFormat, minFilter: NearestFilter, magFilter: NearestFilter });
      cam.matrixWorld.multiplyMatrices(this.group.matrixWorld, _m.set(out[1], 0, out[0], x + m.x + out[0] * far, 0, 1, 0, 0, -out[0], 0, out[1], z + m.z + out[1] * far, 0, 0, 0, 1));
      cam.matrix.copy(cam.matrixWorld);
      cam.matrixWorldInverse.copy(cam.matrixWorld).invert();
      try { this.terrain.plain(t, cam, this.light); await readback(this.renderer, t, px); } finally { t.dispose(); }
      const all = [];
      for (let k = 0; k < px.length; k += 4) { const c = [0, 1, 2, 3].map((e) => DataUtils.fromHalfFloat(px[k + e])); if (c[3] > 0.5) all.push([c[0] / c[3], c[1] / c[3], c[2] / c[3]]); }
      if (all.length < 90) continue;
      const c = usual(all), high = Math.max(...c), strong = 1 - Math.min(...c) / Math.max(high, 1e-4);
      if (!best || lum(c) > best.lum) best = { lum: lum(c), strong, tint: tinted(c) };
    }
    return best;
  }

  /** What was prepared of these houses is out of date. */
  #forget(ids) {
    const kinds = [...this.#cooking.keys()].filter((k) => ids.includes(k.slice(0, k.lastIndexOf('/'))) && !this.#waking.has(k) && !this.built.some((b) => b.kind === k));
    if (!kinds.length) return;
    this.#kept = this.#kept.filter((k) => !kinds.includes(k));
    for (const k of kinds) { this.#cooking.delete(k); this.cooked.delete(k); }
    this.worker.postMessage({ do: 'forget', kinds });
    this.aimed = null;
  }

  // ------------------------------------------------ what the worker says

  #news(d) {
    if (d.tick) this.#waiting--;
    if (!this.desk.hear(d)) return;
    if (d.tick) { this.#awake = Boolean(d.awake); this.#works = true; }
    if (d.steps) { const e = this.effort; e.steps += d.steps; e.ms += d.took; Object.assign(e, { n: d.n, moving: d.moving, contacts: d.contacts }); }
    if (d.pose) {
      if (d.run === this.#run) { this.#reports.push(d); this.#time.report(d.time, (this.#ticked - (d.at - performance.timeOrigin)) / 1000); if (d.crash > 0) this.told.crash(d.crash); } else this.#spare.push(d.pose);
    }
  }

  /** One report later: what was new is old now. */
  #turn({ pose, n, seen, snapped, hits, time, down, single, awake, doze, late = 0, bangs = [], did, broken }) {
    if (n < this.#count) pose.set(this.#base.subarray(8 * n, 8 * this.#count), 8 * n);
    for (const b of this.built) if (b.stamp > seen) pose.set(this.#base.subarray(8 * b.first, 8 * (b.first + b.n)), 8 * b.first); // it was made before this building came, and still has what stood in its place before
    pose.set(this.#base.subarray(8 * PAD0), 8 * PAD0);
    if (down !== this.#downs) this.#fell = time;
    if (!this.film) this.tape.add({ time, pose, n: Math.max(n, this.#count), down, awake, hits, single, bangs, hung: this.#hung });
    this.#spare.push(this.blocks.turn(pose));
    this.#before = this.#single;
    this.#single = new Map(single);
    this.#t0 = this.#t1;
    this.#t1 = time;
    if (this.#coming2.length && !this.film) this.#arrive(seen); // whoever drives in right now does not belong into what happened before
    for (const b of this.built) if (b.car) for (let k = 0; k < 3; k++) b.at[k] = pose[8 * b.first + k];
    for (const [first, k] of snapped ?? []) this.built.find((b) => b.first === first)?.cut?.set(k, time);
    this.#downs = down;
    this.down = down + this.#away;
    this.#dozes = Boolean(doze);
    this.#late = late;
    this.moving = awake && !doze;
    this.#holes(pose);
    for (const first of did ?? []) { const b = this.built.find((x) => x.first === first); if (b) { b.waits = Math.max(0, (b.waits ?? 0) - 1); b.struck = performance.now(); } }
    const went = []; // what one sees of them
    for (const bang of bangs) {
      const mine = this.film ? -1 : this.#posted.findIndex((q) => Math.hypot(...q.p.map((x, j) => x - bang.p[j])) < 0.5); // everybody has seen that one already, no matter how long the physics took
      if (mine >= 0) this.#posted.splice(mine, 1);
      if (!this.film) { bang.sat = !bang.to && this.#seated(bang.p); this.#blows.push({ ...bang, t: performance.now() }); if (this.#blows.length > 200) this.#blows.shift(); this.#hurts(bang, seen); this.#unheard(bang); }
      if (bang.quiet) continue; // that one has a look of its own
      went.push({ bang, mine: mine >= 0 }); // the hole comes before anything lands there
      const { p: [x, y, z], reach, gas } = bang, tree = this.film ? null : this.#boiled.find((s) => !s.up && Math.hypot(s.x - x, s.z - z) < 2.5);
      if (!gas) { const size = blown(Math.min(24, reach), y - this.#floor(x, z, y) - 0.13 * reach), g = this.#on(x, z); if (this.film || (g && !(g.land.blind && !this.town.lost) && (!size || this.#known({ x, z }, 2.1 * size.r + 5)))) this.#crater(x, z, size); else this.#undug.push({ x, y, z, reach, t: performance.now() }); } // right at the rim of what it knows it has to get to know more first
      if (tree) { tree.up = true; const r = Math.min(2.6, 0.7 + 0.07 * tree.t.h); this.#crater(tree.x, tree.z, { r, deep: 0.45 * r }); } // its roots come out
    }
    this.#knocks(hits);
    for (const { bang, mine } of went) {
      if (this.#seen3(bang, mine ? 6 : 1) || mine) this.#scorch(bang.p, bang.reach); else this.#bang(bang);
      if (this.hot && !this.film) this.#kindle(bang.p, bang.reach);
    }
    if (!this.film && time > this.#t0) this.#thud(time - this.#t0);
    if (!this.film && this.hot && Math.abs(time - this.#sniffed) > 0.15) { this.#sniffed = time; this.#gas(); }
    if (!this.film) this.#spread(time);
    if (Math.abs(time - this.#stirred) > 0.12) { this.#stirred = time; this.#stirs(); }
    this.#stir(Math.max(1 / 240, time - this.#t0));
    if (!this.film && time >= this.#billed) { this.#billed = time + 0.22; this.bill.take({ built: this.built, now: this.newer, base: this.#base, look: this.blocks.look.image.data }); this.tape.cost(time, this.bill.total); this.#says.cost?.(this.bill); }
    if (!this.film) this.sums.take({ t: time, dt: time - this.#t0, built: this.built, now: this.newer, was: this.older, base: this.#base, look: this.blocks.look.image.data, single: this.#single, hits, broken, bang: went.at(-1)?.bang ?? null, home: this.#in(this.#eye).toArray() });
  }

  /** Wherever a piece of a real house is not in its place anymore, Google's picture of it has a hole from now on. A whole wall that only leans opens little by little.
   *  Of a low house all of it goes, in a wave that starts where it was hit: up close a thin skin with a hole in it looks like paper. */
  #holes(pose, steps = 1) { // steps: so many are told at once
    const B = this.#base;
    let left = 2500 * steps, any = false; // so many at a time, or it takes too long
    for (const b of this.built) {
      if (!b.home || b.first === undefined || !b.gone) continue;
      const { first, n, gone, opens } = b, c = Math.cos(b.turn), s = Math.sin(b.turn), [x0, y0, z0] = b.at, L = this.blocks.look.image.data;
      let some = false, from = b.wave ? null : b.enter ?? null;
      for (let i = 0; i < n && left > 0; i++) {
        if (gone[i] === 4) continue;
        const o = 8 * (first + i), w = pose[o + 3], far = w > 0.75 ? 9 : Math.hypot(pose[o] - B[o], pose[o + 1] - B[o + 1], pose[o + 2] - B[o + 2]), level = far > 1.1 || (w > 0 && far > 0.14) ? 4 : far > 0.35 ? 1 + Math.floor((far - 0.35) / 0.25) : 0;
        if (level <= gone[i]) continue;
        gone[i] = level;
        if (level === 4) { b.lost++; b.stirred = performance.now(); } // of many thousands only these few moved, and #stirs may not have seen one of them
        if (b.atOnce) { // a loose board or a broken window is not worth it, a hole one could drive through is, also when it is only two pieces of a large roof
          const l = 16 * (first + i), was = b.hurt ?? 0;
          if (!b.wave && L[l + 3] !== MADE.glass && was < 6 && (b.hurt = was + Math.max(1, L[l] * L[l + 1] * L[l + 2] / Math.min(L[l], L[l + 1], L[l + 2]) / 0.75)) >= 6) from = [B[o], B[o + 2]];
          continue;
        }
        left--;
        some = true;
        const e = 7 * i, x = opens[e], z = opens[e + 2];
        const [y, high] = this.#skyward(b, opens[e + 1], opens[e + 4]);
        this.gap.open(x0 + x * c + z * s, y0 + y, z0 - x * s + z * c, opens[e + 3], high, opens[e + 5], c, s, [0, 110, 150, 190, 255][level]);
      }
      const all = () => this.#shell(b.home, y0, b.part);
      if (from) b.wave = { ...this.gap.spread(all(), ...from), done: 0, t: this.#t1 };
      if (b.wave && b.wave.done < b.wave.far.length) {
        const w = b.wave, r = 2.5 + WAVE * (this.#t1 - w.t), was = w.done;
        while (w.done < w.far.length && w.far[w.done] < r) w.done++;
        this.gap.column(w.list.slice(4 * was, 4 * w.done), y0 - 4, y0 + b.roof);
        if (!this.film?.quiet) for (let k = was; k < w.done; k += 9) { const [x, z] = this.gap.spot(w.list, k); this.#puff(x, y0 + 0.4 + b.tall * Math.random(), z, 0.9 + 0.8 * Math.random(), { dust: 0.2, tone: 0.2, swell: 3 }, 0.6); } // the blow shakes the dust out of it
        some = true;
      }
      if (!b.atOnce && b.lost > 0.68 * n && !b.last) b.last = { y: y0 + b.roof, columns: all() }; // what is still in the air of the picture now does not belong there anymore
      if (b.last && b.last.y > this.#deep(y0)) { const y = b.last.y; b.last.y -= steps * Math.max(0.5, b.tall / 60); this.gap.column(b.last.columns, b.last.y, y); some = true; }
      if (!some) continue;
      any = true;
      if (!b.seen) { b.seen = true; if (!this.film) this.#blast ??= { x: x0, z: z0, r: 0 }; this.blocks.add(first, n); const lot = this.#lots.get(b.home.id); if (lot) { this.#shown(lot, true); this.#dig(lot, true); if (b.shape.rows) for (const o of [...this.#lots.values()]) if (o.home.plan?.rows && Math.hypot(o.home.x - x0, o.home.z - z0) < o.home.r + b.size + 3) this.#edges(o); } if (!this.film) this.#later ||= performance.now() + 70; }
    }
    if (any && this.gap.flush()) { this.light.setHoles(true); this.light.opened(); }
    if (!this.film) { this.#felled(pose); this.#falling(pose); }
  }

  /** How high the picture goes within a building: the highest spot of it that is not at the rim, where a tree may lean over. */
  #peak(home) {
    const { out } = home, l = this.#on(home.x, home.z)?.land, step = home.r > 40 ? 1.5 : 0.75;
    let high = -Infinity;
    if (l) for (let x = home.x - home.r; x < home.x + home.r; x += step) for (let z = home.z - home.r; z < home.z + home.r; z += step) { const h = this.#landAt(x, z, l); if (h !== null && h > high && within(out, x, z) && beside(out, x, z) > 1.5) high = h; }
    return high;
  }
  /** A piece of the roof takes everything with it that the picture has on top of it, all the way up. y, half: the middle and half the height of what opens, over the floor of the house. */
  #skyward({ roof, tall }, y, half) { const top = y + half, low = y - half; return top > tall && roof > top ? [(low + roof) / 2, (roof - low) / 2] : [y, half]; }
  /** How far down the picture goes inside a house whose floor lies at y. Google has nothing below a roof, but on the map without Google the slope goes on under it, and would stick out of the floor. */
  #deep(y) { return y + (this.world.open ? -1.2 : 0.3); }

  /** The columns of Google's picture that go with a house, or with one part of a large one: up to the walls next door, and down to the ground. */
  #shell(home, y0, part) {
    const next = this.town.near(home.x, home.z, home.r + 4).map((o) => o.home).filter((o) => o !== home), rows = home.plan?.rows, tips = rows ? [[rows[0], -1], [rows.at(-1), 1]] : []; // only those can stand in the way, not the whole town. tips: where a bridge goes on, or the road does, the picture stays
    return this.gap.columns(home.out, 3.4, rows ? y0 - 1.2 : this.#deep(y0), (x, z) => next.some((o) => Math.hypot(o.x - x, o.z - z) < o.r + 0.4 && (within(o.out, x, z) || beside(o.out, x, z) <= 0.4)), (x, z, d) => this.#sill(x, z, d, y0, home), (x, z) => this.town.part(home, x, z) === part && !tips.some(([r, way]) => way * ((x - home.x - r.x) * r.u[0] + (z - home.z - r.z) * r.u[1]) > 0.1), home.plan?.open ? null : (x, z, d) => { const y = this.#earth(x, z, d, y0, home, false), up = this.#stands(x, z) - y; return up > 0.45 && up < 4.5 ? y - 0.35 : null; });
  }

  /** Google's walls stand a bit off the line, and their feet would stay as a skirt around the house. So right at the wall its ground goes, too, down to ours (#dirt), and farther out everything that stands on it. */
  #sill(x, z, d, top, home) {
    const y = this.#earth(x, z, d, top, home, false);
    if (home.plan?.floor) { // what one sees under a bridge stays: the roads there, and the next bridge. Lamps and signs stand a step outside of it, and go with it
      if (!home.plan.open) return d < 1.7 ? y - 1.2 : y + 0.4;
      return d < 1.4 ? y + 1.1 : top - 1.6 + home.plan.rows.reduce((a, r) => { const off = Math.hypot(home.x + r.x - x, home.z + r.z - z); return off < a[0] ? [off, r.y] : a; }, [Infinity, 0])[1];
    }
    const is = home.ramps?.length ? ramped(home.ramps, x, z, y) : y;
    return d < 1.7 ? Math.min(is, top) - 1.2 : Math.abs(is - y) > 0.03 ? Math.min(is, y) - 0.35 : this.town.rise(home, x, z) === null ? Math.max(top + 0.3, y + 0.4) : y + 0.4;
  }

  /** The highest that Google's picture has on a square meter. */
  #stands(x, z) {
    const { raw, x: x0, z: z0, half } = this.#on(x, z)?.land ?? NONE, n = SIZES.grid, cell = 2 * half / n;
    let most = -Infinity;
    for (let v = -0.4; v < 0.5; v += cell) for (let u = -0.4; u < 0.5; u += cell) { const i = Math.floor((x + u - x0 + half) / cell), j = Math.floor((z + v - z0 + half) / cell), h = i < 0 || j < 0 || i >= n || j >= n ? 0 : raw[(n - 1 - j) * n + i]; if (h > 0 && h > most) most = h; }
    return most - 5000;
  }

  /** How many pieces burn. */
  get burning() { return this.#fires.length; }
  /** All that burns right now, in the frame of the smashing, see hearths() in gusts.js. */
  flames() { const P = this.newer, t = this.clock; return this.#fires.filter((f) => P[8 * f.i + 1] > -4000 && P[8 * f.i + 3] < 0.95).map((f) => ({ x: P[8 * f.i] + (f.off?.[0] ?? 0), y: P[8 * f.i + 1] + (f.off?.[1] ?? f.up ?? 0), z: P[8 * f.i + 2] + (f.off?.[2] ?? 0), r: f.r, oil: Boolean(f.oil), k: Math.max(0, Math.min(1, (t - f.from) * 0.4, (f.until - t) * 0.35)) })); }

  /** The gas stations around: { lamps: where they hang, in the scene, high: how high over the ground, wide: how far each of them shines, whole: how much of the roof still hangs there, n: a number of its own }. */
  forecourts() {
    const out = [];
    for (const h of this.town.homes.values()) {
      if (h.b.kind !== 'canopy' || h.none || !this.town.plan(h)) continue;
      const { half: [X, Z], H, seed } = h.plan, c = Math.cos(h.plan.turn), s = Math.sin(h.plan.turn), { x, z } = this.town.put(h), at = (u, v, y = 0) => this.#out(new Vector3(x + u * c + v * s, y, z + v * c - u * s)), long = X >= Z, L = Math.max(X, Z), W = Math.min(X, Z);
      if (h.court?.frame !== h.frame) { // the ground is where the lowest spot next to it is
        const low = [-1, 1].flatMap((e) => [-0.6, 0, 0.6].map((k) => { const p = long ? at(k * X, e * (Z + 2.6)) : at(e * (X + 2.6), k * Z); return this.world.floorAt(p.x, p.z); })).filter((y) => y !== null && Number.isFinite(y));
        if (!low.length) continue;
        const n = Math.max(1, Math.round(2 * L / 7)), y = Math.min(...low), high = H - 1.05;
        h.court = { frame: h.frame, high, wide: W + 5.5, n: seed % 997, lamps: Array.from({ length: n }, (_, i) => { const l = -L + (i + 0.5) * 2 * L / n, p = long ? at(l, 0) : at(0, l); p.y = y + high; return p; }) };
      }
      const item = this.built.find((b) => b.home === h) ?? this.aside.list.find((q) => q.item.home === h)?.item;
      out.push({ ...h.court, whole: item?.n ? Math.max(0, 1 - 2.2 * (item.lost ?? 0) / item.n) : 1 });
    }
    return out;
  }

  /** Light in the windows of all that can break. share: of them, outages: where the power is gone, [x, z, how far around it, for how many seconds] in the scene. A house that was hit hard loses it, too. */
  lights(share, outages) {
    const time = this.clock, flick = (s) => (s < 0 ? 1 : s > 0.9 ? 0 : Math.sin(s * 61) > 0.1 ? 0.7 : 0), gone = share > 0 ? outages.filter((o) => o.z > 0).map((o) => { const p = this.#in(_v.set(o.x, 0, o.y)); return [p.x, p.z, o.z, o.w]; }) : [];
    for (const { uniforms: u } of [this.blocks, this.street.blocks, ...this.aside.shelves]) {
      u.atHome.value = share;
      if (share > 0) u.sites.value.forEach((at, s) => { let k = 1; for (const [x, z, far, for0] of gone) if (Math.hypot(at.x - x, at.z - z) < far) k = Math.min(k, flick(for0 - 0.02 * s)); u.homes.value[s] = k; });
    }
    if (share > 0) for (const b of this.built) if (b.hurt >= 3) this.blocks.uniforms.homes.value[b.slot] *= flick(time - (b.dark ??= time));
  }

  get newer() { return this.blocks.newer.image.data; }
  get older() { return this.blocks.older.image.data; }

  /** Dust, splinters and noise for the hardest knocks of a step. */
  #knocks(hits) {
    const loud = [], wets = [], { look } = this.blocks, at = this.#t1;
    let sum = 0;
    for (let i = 3; i < hits.length; i += 7) sum += hits[i + 1] & 0x400 ? 0 : Math.min(hits[i], 4e5);
    this.loud = Math.min(1, this.loud + sum / 3e7 + hits.length / 7 * 0.0006);
    const cars = this.built.filter((b) => b.car && b.first !== undefined), riding = (q) => cars.some((b) => q >= b.first && q < b.first + b.n); // what rides around on wheels has no plaster in it
    for (let i = 0; i < hits.length; i += 7) {
      const x = hits[i], y = hits[i + 1], z = hits[i + 2], energy = hits[i + 3], what = hits[i + 4], speed = hits[i + 5], m = what & 0xff, o = 16 * hits[i + 6], s = look.image.data;
      if (what & 0x400) { wets.push([energy, x, y, z, speed]); continue; } // into the water
      if (m === LEAF) { // a crown: leaves come off it, no dust
        const p = 8 * hits[i + 6], b = this.newer, a = this.older, dt = Math.max(1 / 240, at - this.#t0), v = [0, 1, 2].map((k) => Math.max(-25, Math.min(25, 0.35 * (b[p + k] - a[p + k]) / dt)));
        if (energy > 150 || what & 0x100) this.bits.burst(Math.round(Math.min(90, 8 + energy / 60)), [x, y, z], [s[o] * 0.35, s[o + 1] * 0.35, s[o + 2] * 0.35], null, v, 1.5 + 0.35 * speed, 0.075, 0.2, LEAF, this.#lands(x, z, y), at);
        loud.push([Math.max(0.14, Math.min(0.6, Math.log10(1 + energy / 40) / 5)), i, m]);
        if (what & 0x100) { this.bits.burst(9, [x, y, z], [0.12, 0.12, 0.12], null, v, 2 + 0.2 * speed, 0.2, 0.14, MADE.wood, this.#lands(x, z, y), at); loud.push([0.3, i, MADE.wood]); } // the branch it hung on
        continue;
      }
      if (what & 0x200 && this.#ashes.delete(hits[i + 6])) continue; // it burned away
      if (what & 0x200) { // the whole thing went to pieces
        const p = 8 * hits[i + 6], b = this.newer, a = this.older, dt = Math.max(1 / 240, at - this.#t0), size = [s[o], s[o + 1], s[o + 2]], v = [0, 1, 2].map((k) => Math.max(-40, Math.min(40, (b[p + k] - a[p + k]) / dt))), q = _q.set(b[p + 4], b[p + 5], b[p + 6], b[p + 7]), bulk = size[0] * size[1] * size[2], half = size.map((k) => k / 2);
        if (m === MADE.glass) this.bits.burst(Math.round(10 + 22 * Math.min(3, size[0] * size[1])), [x, y, z], half, q, v.map((k) => 0.6 * k), 1 + 0.2 * speed, 0.085, 0.1, m, this.#lands(x, z, y), at);
        else {
          this.bits.burst(Math.round(Math.min(46, 9 + 130 * bulk)), [x, y, z], half, q, v.map((k) => 0.75 * k), 1 + 0.12 * speed, m === MADE.wood ? 0.42 : 0.1 + 0.16 * Math.cbrt(bulk), m === MADE.wood ? 0.14 : 0.8, m, this.#lands(x, z, y), at);
          this.#puff(x, y, z, 0.4 + 0.9 * Math.cbrt(bulk), { dust: DUSTY.has(m) ? 1 : riding(hits[i + 6]) ? 0.05 : 0.3, tone: m === MADE.brick ? 0.9 : m === MADE.wood ? 0.3 : 0, v: v.map((k) => 0.25 * k), swell: 4 }, 1);
        }
        loud.push([m === MADE.glass ? 0.42 + 0.1 * Math.min(3, size[0] * size[1]) : 0.5, i, m]);
        continue;
      }
      const road = this.#paved3(x, z, y), metal = m === MADE.sheet || m === MADE.steel;
      if (metal && speed > 4 && energy > 200 && !(what & 0x100)) { // metal on asphalt, or on metal: no dust, but sparks
        this.fire.on = true;
        this.fire.embers.burst(Math.round(Math.min(26, 3 + 0.5 * speed + energy / 6e4)), [x, y + 0.05, z], 0.16, [0, 0.8, 0], 1.6 + 0.42 * Math.min(24, speed), 0.55, 0.012, 0.5, this.#lands(x, z, y), at, 1.35);
      }
      const joint = what & 0x100, hard = joint ? 0.25 : Math.max(0, Math.min(1, Math.log10(1 + energy / 30) / 4.6)), dusty = DUSTY.has(m);
      if (m !== MADE.plastic && energy > 400 && Math.random() < 0.55) {
        if (m === MADE.sheet || (m === MADE.steel && road) || (cars.length && riding(hits[i + 6]))) { if (road && Math.random() < 0.3) this.bits.burst(Math.round(Math.min(10, 1 + energy / 40000)), [x, y, z], [0.3, 0.1, 0.3], null, [0, 1.2, 0], 1 + 0.2 * speed, 0.05, 0.7, MADE.stone, this.#lands(x, z, y), at); } else if (dusty || Math.random() < 0.25) this.#puff(x, y, z, Math.min(2.4, 0.3 + 0.032 * Math.cbrt(energy)), { dust: (dusty ? 1 : 0.35) * Math.min(0.55, 0.07 + energy / 2.5e5), tone: m === MADE.brick ? 0.85 : m === MADE.wood ? 0.35 : 0.06, swell: Math.min(9, 1 + energy / 4e4) }, 0.6 + 0.08 * speed);
        if (m !== MADE.steel) this.bits.burst(Math.round(Math.min(14, 1 + energy / 5000)), [x, y, z], [0.3, 0.2, 0.3], null, [0, 0.6, 0], 1 + 0.35 * speed, m === MADE.wood ? 0.16 : 0.07, m === MADE.wood ? 0.16 : 0.7, m, this.#lands(x, z, y), at);
      }
      if (joint && (look.image.data[o + 13] & 31) === SKIN.front && !this.#blown.has(hits[i + 6]) && this.newer[8 * hits[i + 6] + 3] > 0.2) this.#shatter(hits[i + 6], loud, i);
      if (hard > 0.12) loud.push([hard, i, m]);
    }
    for (const w of wets.sort((p, q) => q[0] * q[4] - p[0] * p[4]).slice(0, 14)) this.#plunge(...w);
    loud.sort((p, q) => q[0] - p[0]);
    for (const [hard, i, m] of loud.slice(0, 12)) this.#says.hit(hard, m, this.#out(_v.set(hits[i], hits[i + 1], hits[i + 2])));
  }

  /** The windows of a front that came loose burst. */
  #shatter(j, loud, i) {
    this.#blown.add(j);
    const s = this.blocks.look.image.data, o = 16 * j, p = 8 * j, b = this.newer, q = _q.set(b[p + 4], b[p + 5], b[p + 6], b[p + 7]);
    if (this.#blown.size < 900) this.bits.burst(26, [b[p], b[p + 1], b[p + 2]], [s[o] * 0.45, s[o + 1] * 0.3, 0.12], q, [0, 0, 0], 3.5, 0.11, 0.1, MADE.glass, this.#lands(b[p], b[p + 2], b[p + 1]), this.#t1);
    loud.push([0.5, i, MADE.glass]);
  }

  /** Fire, smoke and flying bits. */
  #bang({ p: [x, y0, z], reach, out, gas, up = 0, tnt = 0, rock = false }) { // rock: no explosive, but a stone that came down so fast that it does the same
    const y = y0 + up, at = this.#t1, { dust } = this, r = () => (Math.random() - 0.5) * 2, hole = this.pits.findLast((p) => p.from === at && p.far(x, z) < 1), floor = this.#footing(x, z, y) + (hole?.on ? hole.deep : 0); // how high the ground was a moment ago
    this.#glazier([x, y, z], reach);
    const S = burns(reach) * (gas && !up ? 1.45 : 1), low = y - floor < 0.5 * S, any = (a, b) => a + (b - a) * Math.random(), away = (up) => { const a = 2 * Math.PI * Math.random(), flat = Math.sqrt(Math.max(0, 1 - up * up)); return [flat * Math.cos(a), up, flat * Math.sin(a)]; };
    const ground = (u, w) => this.#bed(u, w, y), wet = low && this.#wet(x, z), less = wet ? 0.15 : 1; // everything that flies has to know where it lands
    const real = tnt && !gas && this.smoke.holds(x, y, z), soil = Boolean(real) && y - floor < 0.35 * reach && !wet && !this.#hard(x, z) && !this.#homeAt({ x, y, z }, 0);
    if (real) this.#erupts({ x, y, z, floor, R: cloud(tnt) * (wet ? 0.6 : 1), low, soil, rock, wet });
    else if (this.smoke.holds(x, y, z)) {
      const { smoke } = this, blow = ([u, v, w], f, r, s, o) => smoke.add([x + f * u, y + f * v, z + f * w], r, { ...o, v: [s * u, s * v, s * w] });
      smoke.wild = 1;
      if (gas) { if (!smoke.on) smoke.finer = 1.5; smoke.fuel = 1; smoke.fed = Math.max(smoke.fed, at + rested.s + burned(S)); }
      const vast = S > 45; // a really big one: the limit on how hard the air may swell is made for all the others
      if (vast) { smoke.loft = 1; smoke.fuel = Math.max(smoke.fuel, 0.6); }
      smoke.add([x, y, z], 0.1 * S * (wet ? 0.6 : 1), { heat: 1.9, soot: wet ? 0 : 0.7, swell: vast ? 22 : 16 });
      for (let k = 0; k < (vast ? 15 : 7) * less; k++) blow(away(low ? any(0, 0.8) : any(-0.7, 0.9)), any(0.05, vast ? 0.3 : 0.17) * S, any(0.055, 0.12) * S, any(0.3, 0.9) * S, { heat: 1.7, soot: 1.5, swell: vast ? any(20, 30) : any(6, 24) }); // several hearts, or it blows up like a balloon
      for (let k = 0; k < 16 * less; k++) { // tongues that shoot out of it, thinner and faster toward their tips
        const w = away(low ? any(0.05, 1) : any(-0.8, 1)), s = S * any(0.6, 1) * any(0.8, 1.9), r = any(0.6, 1.2) * S;
        for (let n = 0; n < 4; n++) blow(w, (0.12 + 0.085 * n) * S, (0.07 - 0.011 * n) * r, s * (0.7 + 0.32 * n), { heat: 1.45 - 0.16 * n, soot: 2 });
      }
      if (low && !wet) for (let k = 0; k < 34; k++) { const a = 2 * Math.PI * (k + Math.random()) / 34, s = S * any(1, 2), f = any(0.18, 0.4) * S; smoke.add([x + f * Math.cos(a), floor + 0.05 * S, z + f * Math.sin(a)], any(0.05, 0.085) * S, { dust: vast ? 0.8 : 0.16, soot: vast ? 0.01 : 0, tone: 0.2, v: [s * Math.cos(a), 0.03 * s, s * Math.sin(a)] }); } // a flat ring of dust that runs out over the ground
    } else {
      for (let k = 0; k < 26; k++) { const a = Math.random() * 2 * Math.PI, up = Math.random(), s = reach * (0.5 + 0.9 * Math.random()); dust.send(x + r(), y + r() * 0.6, z + r(), s * Math.cos(a) * Math.sqrt(1 - up * up), s * (0.25 + up), s * Math.sin(a) * Math.sqrt(1 - up * up), reach * (0.22 + 0.2 * Math.random()), 2, at, 0.7 + 0.8 * Math.random()); }
      for (let k = 0; k < 18; k++) dust.send(x + 2 * r(), y + r(), z + 2 * r(), reach * 0.35 * r(), reach * (0.35 + 0.5 * Math.random()), reach * 0.35 * r(), reach * (0.25 + 0.2 * Math.random()), 1.5, at + 0.08, 3 + 3 * Math.random());
      for (let k = 0; k < 28; k++) { const a = 2 * Math.PI * k / 28, s = reach * (1.4 + 0.5 * Math.random()); dust.send(x + Math.cos(a), floor + 0.6, z + Math.sin(a), s * Math.cos(a), 0.6, s * Math.sin(a), reach * 0.2, 0.2, at, 2.4 + 1.5 * Math.random()); }
    }
    this.fire.land(_w.set(x, y, z));
    this.fire.on = true;
    this.fire.embers.burst(Math.round((tnt ? 16 : 70) * less * reach), [x, y, z], 0.09 * S, [0, 0.12 * out, 0], (tnt ? 2.4 : 1.5) * out, low ? 0.85 : 0.2, 0.035, tnt && !rock ? 0.8 : 2.6, ground, at, 1.25);
    if (!tnt || rock) this.fire.embers.burst(Math.round(26 * less * reach), [x, y + 0.1 * S, z], 0.2 * S, [0, 0.3 * out, 0], 0.5 * out, 0.9, 0.05, 6, ground, at, 0.9); // those that sail for a long time
    for (let k = 0, n = Math.round((rock ? 30 : tnt ? 0 : 4 + 0.42 * reach) * less); k < n; k++) { // what flies far and burns on the way: every piece draws its own trail
      const d = away(low ? any(rock ? 0.3 : 0.12, 0.97) : any(-0.3, 0.97)), s = rock ? cloud(tnt) * any(1.2, 2.8) : out * (0.3 + 1.2 * Math.random() ** 1.8), o = rock ? d : away(low ? any(0, 1) : any(-1, 1)), f = rock ? 0.4 * cloud(tnt) : 0.34 * S * Math.random(), p = [x + f * o[0], y + (rock ? 1 : 0.5) * f * o[1], z + f * o[2]], v = d.map((c) => s * c), long = any(0.8, 4.2), fat = 0.5 + 1.1 * Math.random() ** 2;
      this.fire.trails.add(p, v, (rock ? 0.02 : 0.009) * S * fat, long, ground, at);
      this.fire.embers.one(p, v, 0.04 + 0.003 * S * fat, long, ground, at);
    }
    this.#flashes.push({ p: [x, y + 0.2 * reach, z], r: (tnt ? 1 : 0.5) * S, light: rock ? 320 : tnt ? 190 : 70, from: at + rested.s, long: rock ? 0.2 : tnt ? 0.11 : 0.10 + 0.012 * reach, fire: 1, ball: gas ? burned(S) : 0, high: S });
    this.wave = { p: [x, y, z], from: at + rested.s, reach: 4.5 * S };
    if (wet) this.#splash(x, floor, z, 0.55 * reach); else this.#scorch([x, y, z], reach);
    const bits = (n, big, flat, made) => this.bits.burst(n, [x, y, z], [0.1 * reach, 0.05 * reach, 0.1 * reach], null, [0, 0.35 * out, 0], 0.8 * out, big, flat, made, ground, at);
    if (!this.film) for (const b of this.built) if (b.shape?.oil && !b.burns && Math.hypot(b.at[0] - x, b.at[2] - z) < b.shape.r + reach) b.heat = at + 1.5; // if it leaks, it burns
    if (gas) { bits(46, 0.1, 0.2, MADE.sheet); bits(60, 0.07, 0.35, MADE.plastic); } // a car, and nothing else
    else if (!wet) for (const [made, n] of this.#torn(x, z, reach)) bits(n, ...SHREDS[made] ?? SHREDS[MADE.concrete], made);
    if (soil) this.bits.burst(Math.round(6 * reach), [x, floor + 0.2, z], [0.12 * reach, 0.1, 0.12 * reach], null, [0, 1.5 * out, 0], 1.1 * out, 0.02 * reach, 0.7, EARTH, ground, at); // clods that go far
    this.loud = 1;
    this.#says.boom(this.#out(_v.set(x, y, z)).clone(), reach, out, wet, Boolean(gas));
  }

  /** What flies out of an explosion, and how much of each: what the building next to it is made of. Gives a map, material -> how many. */
  #torn(x, z, reach) {
    const L = this.blocks.look.image.data, out = new Map(), near = this.built.filter((b) => !b.trees && !b.car && b.n && b.first !== undefined && Math.hypot(b.at[0] - x, b.at[2] - z) < b.size + reach);
    if (!near.length) { const kind = this.town.near(x, z, 0.5 * reach)[0]?.home.plan?.kind; return new Map(!kind ? [[MADE.stone, 40]] : kind === 'house' || kind === 'shed' ? [[MADE.wood, 70], [MADE.plaster, 40], [MADE.brick, 14]] : [[MADE.concrete, 90], [MADE.plaster, 24], [MADE.glass, 24]]); }
    for (let k = 0; k < 48; k++) { const b = near[Math.floor(Math.random() * near.length)], made = L[16 * (b.first + Math.floor(Math.random() * b.n)) + 3], m = SHREDS[made] ? made : MADE.concrete; out.set(m, (out.get(m) ?? 0) + 5); }
    return out;
  }

  /** What real explosives look like, after footage of 1,300 pounds of them on a field: white for an instant, flames for three pictures, and then it is black, because there is not enough oxygen in TNT to burn its own soot. It shoots
   *  out in lumps and fingers, spikes of earth fly ahead of it, and when it stands the earth comes down again from under it and runs out over the ground. R: how far its cloud reaches, low: it went off at the ground, soil: and that is earth, wet: no, water: then most of the cloud is spray, and white. */
  #erupts({ x, y, z, floor, R, low, soil, rock, wet }) {
    const { smoke } = this, at = this.#t1, any = (a, b) => a + (b - a) * Math.random(), way = (a, up) => { const flat = Math.sqrt(Math.max(0, 1 - up * up)); return [flat * Math.cos(a), up, flat * Math.sin(a)]; }, turn = any(0, 2 * Math.PI), round = (up) => way(any(0, 2 * Math.PI), up);
    const blow = ([u, v, w], f, r, s, o) => smoke.add([x + f * u, Math.max(floor + 0.4 * r, y + f * v), z + f * w], r, { ...o, v: [s * u, s * v, s * w], free: true }), few = R < 8, dirt = wet ? { dust: 0.7, tone: 2 } : { dust: few || rock ? 0.5 : low ? 0.12 : 0.6, tone: rock ? 0.3 : 0.06 }, black = wet ? 0.35 : few || rock ? 1 : low ? 3 : 1.6; // few: only some pounds of it make a gray puff
    if (!smoke.on) smoke.finer = 0.75;
    smoke.blast();
    if (R > 12) this.fire.hides([x, y, z], R, at);
    smoke.loft = Math.max(smoke.loft, 0.3 * Math.min(1, R / 27));
    smoke.add([x, y + 0.05 * R, z], 0.17 * R, { heat: 2.8, soot: 0.8, swell: 14, free: true });
    const lobes = low ? [...Array.from({ length: 6 }, (_, k) => [way(turn + (k + any(-0.3, 0.3)) * Math.PI / 3, any(0.2, 0.65)), any(0.5, 1.08)]), [round(any(0.82, 0.97)), any(0.9, 1.3)], [round(any(0.7, 0.9)), any(0.8, 1.1)]] : Array.from({ length: 9 }, () => [round(any(-0.85, 0.95)), any(0.55, 0.9)]);
    for (const [d, long] of lobes) for (let j = 0; j < 4; j++) { const L = long * R; blow(d.map((c) => c + any(-0.16, 0.16)), (0.07 + 0.088 * j) * L, (0.115 + 0.016 * j) * L, (0.65 + 0.33 * j) * L, { ...dirt, heat: 2.1 - 0.45 * j, soot: black, swell: any(5, 9) }); }
    for (let k = 0; k < 12; k++) { const d = round(low ? any(0.15, 1) : any(-0.8, 1)), L = R * any(0.75, 1.25); for (let j = 0; j < 4; j++) blow(d, (0.22 + 0.08 * j) * L, (0.08 - 0.012 * j) * L, (1.1 + 0.3 * j) * L, { ...dirt, heat: 1.1 - 0.3 * j, soot: black }); } // thinner and faster toward their tips
    if (low) for (let k = 0; k < 30; k++) { const a = 2 * Math.PI * (k + Math.random()) / 30, f = R * any(0.3, 0.55), s = R * any(1, 1.9); smoke.add([x + f * Math.cos(a), floor + 0.04 * R, z + f * Math.sin(a)], R * any(0.04, 0.07), { dust: 0.35, soot: 0.004, tone: wet ? 2 : soil ? 0.42 : 0.15, v: [s * Math.cos(a), 0.05 * s, s * Math.sin(a)], free: true }); } // what the shock wave whirls up runs out over the ground
    if (!soil) return;
    for (let k = 0; k < 5; k++) { // in sheaves, never evenly all around
      const a = turn + (k + any(0, 0.8)) * 0.4 * Math.PI, up = any(0.55, 0.95);
      for (let i = 0, n = 3 + Math.floor(any(0, 4)); i < n; i++) { const d = way(a + any(-0.22, 0.22), Math.min(0.99, up + any(-0.08, 0.08))), s = R * any(3, 5.2), f = 0.2 * R; this.fire.trails.add([x + f * d[0], floor + f * d[1], z + f * d[2]], d.map((c) => s * c), R * any(0.02, 0.05), 1.3, -1e4, at, true); }
    }
    for (let k = 0; k < 7; k++) { const a = turn + (k + Math.random()) * 0.9, f = R * any(0.1, 0.55); this.#sheds.push({ x: x + f * Math.cos(a), z: z + f * Math.sin(a), floor, R, r: R * any(0.045, 0.08), high: R * any(0.6, 1), from: at + rested.s + any(0.6, 1.3), had: 0, ran: 0 }); }
  }

  #sheds = []; // earth that is coming down again from under such a cloud
  /** It falls in curtains, a second and a half long each, and where they reach the ground it runs out as pale dust. */
  #shed() {
    const now = this.clock + rested.s, any = (a, b) => a + (b - a) * Math.random(), fell = (t) => (t > 0 ? 17 * (t - 1.5 * (1 - Math.exp(-t / 1.5))) : 0); // the air stops it at 17 meters a second
    this.#sheds = this.#sheds.filter((s) => {
      const t = now - s.from;
      if (t < 0) return true;
      for (const n = Math.round(40 * Math.min(t, 3)); s.had < n; s.had++) { const late = any(0, 1.5), h = s.high - fell(t - late); if (t > late && h > 0) this.smoke.add([s.x + any(-1, 1) * s.r, s.floor + h, s.z + any(-1, 1) * s.r], s.r * any(0.7, 1.2), { dust: 0.34, soot: 0.002, tone: 0.42, v: [0, -Math.min(17, 9 * (t - late)), 0], free: true }); }
      if (fell(t) > s.high) { s.down ??= t; for (const n = Math.round(40 * Math.min(1.5, t - s.down)); s.ran < n; s.ran++) { const a = any(0, 2 * Math.PI), v = any(0.12, 0.3) * s.R; this.smoke.add([s.x + 1.5 * s.r * Math.cos(a), s.floor + 0.6 * s.r, s.z + 1.5 * s.r * Math.sin(a)], s.r * any(0.8, 1.5), { dust: 0.3, soot: 0.002, tone: 0.42, swell: 2, v: [v * Math.cos(a), 0.15 * v, v * Math.sin(a)], free: true }); } }
      return t < 6 && !(s.down && t > s.down + 1.5);
    });
  }

  /** What an explosion leaves behind: burnt ground and burning wood. */
  #scorch([x, y, z], reach) {
    const S = burns(reach), floor = this.#footing(x, z, y);
    if (y - floor < 0.5 * S) this.#stain({ p: [x, floor, z], r: 0.74 * S, k: 0, full: 0.96, from: this.#t1 + 0.25, long: 0.9 });
    this.#ignite([x, y, z], 0.75 * reach, Math.round(0.6 * reach));
  }

  /** Who hears of it. */
  get #says() { return this.film?.quiet ? MUTE : this.told; }

  /** Some dust, or a puff of it where there is no air to blow it into. */
  #puff(x, y, z, r, o, wild = 1) { if (!this.smoke.add([x, y, z], r, o) && o.dust > 0.03) this.dust.puff(x, y, z, 1.7 * r, o.tone > 1 ? 0 : o.tone ?? 0, this.#t1, wild); }

  /** Sets some of the wood around a spot on fire. */
  #ignite([x, y, z], reach, n) {
    if (this.film) return; // the tape knows
    const P = this.newer, L = this.blocks.look.image.data, at = this.#t1, near = this.built.filter((b) => b.first !== undefined && Math.hypot(b.at[0] - x, b.at[2] - z) < (b.size ?? 60) + reach + 8);
    for (let k = 0; k < 400 && n > 0; k++) {
      const i = this.#anyOf(near), o = 8 * i, m = L[16 * i + 3];
      if (i === null) return;
      if (P[o + 3] > 0.75 || (m !== MADE.wood && m !== MADE.plastic) || Math.hypot(P[o] - x, P[o + 1] - y, P[o + 2] - z) > reach) continue;
      if (this.blaze.light(i, L, at)) n--;
    }
  }

  /** The fire goes on, see blaze.js: what caught it, what is gone, and what turned black. */
  #spread(t) {
    const { blaze, newer: P } = this, L = this.blocks.look.image.data, had = blaze.burning.size;
    for (const [id, i] of this.#single) { // a flare sets fire to what it lies on
      const ball = id > 0 ? this.#balls.get(id) : null; // the pieces of a drone have numbers below 0
      if (!ball?.arm.flare) continue;
      ball.lit ??= { from: t, next: t + 0.25 };
      if (!ball.lit.seen) { ball.lit.seen = true; this.#fires.push({ i, from: t - 1, until: t + 14, r: 0.3 }); }
      if (t > ball.lit.next && t < ball.lit.from + 13) { ball.lit.next = t + 0.3; this.#ignite([P[8 * i], P[8 * i + 1], P[8 * i + 2]], 1.15, 1); }
    }
    this.#flares();
    const pools = this.#runs2 || this.#fires.some((f) => f.oil) || this.#pools.length > 0 || this.#lit.size > 0;
    if (!had && !blaze.burning.size && !pools && !this.burnt) return;
    const d = blaze.tick(t, { built: this.built, now: P, look: L, wind: this.wind, wet: this.wet, sea: this.#grounds.some((g) => g.land.wet) ? (x, z) => this.#swims(x, z)?.y ?? null : null }) ?? { ash: [], burst: [] }, on = blaze.burning.size > 0 || pools;
    for (const f of blaze.lit.splice(0)) { this.#fires.push({ i: f.i, from: f.from, until: f.until, r: 0.35 + 0.6 * f.big }); this.tape.note(this.clock, 'burn', f.i, f.until - f.from, 0.35 + 0.6 * f.big); }
    for (const i of d.ash) { this.#ashes.add(i); this.fire.embers.burst(3, [P[8 * i], P[8 * i + 1], P[8 * i + 2]], 0.3, [0, 1.6, 0], 1.1, 0.8, 0.03, 3.5, this.#floor(P[8 * i], P[8 * i + 2], P[8 * i + 1]), t, 0.8); }
    if (this.#ashes.size > 4000) this.#ashes.clear();
    this.#cinders.push(...d.ash, ...d.burst);
    if (on !== this.burnt || (this.#cinders.length && (this.#late < 1 || t > this.#raked + 1 || t < this.#raked))) { // once the worst is over, once a second is enough: every time the physics has to get up for it
      this.burnt = on;
      this.#raked = t;
      this.worker.postMessage({ do: 'burnt', on, ids: this.#cinders.splice(0) });
    }
    if (on && !this.#dozes) this.moving = true;
  }

  /** What burns turns black after a moment. */
  #char(i) {
    if (this.#charred.has(i)) return;
    this.#charred.add(i);
    const L = this.blocks.look.image.data, o = 16 * i, dark = 0x15120f;
    L[o + 7] %= WALL; // it does not wear the color of the house anymore, nor its picture
    L[o + 14] = dark;
    if (L[o + 15] > 0) L[o + 15] = 0x1c1815;
    this.#sooty = true;
  }
  #sooty = false;

  /** What the propellers of the drone do to the air below, see wash.js. dt: seconds since the last time. */
  #blow(dt) {
    const { smoke, wash: w } = this;
    smoke.fan = null;
    if (!w || !smoke.box || !(dt > 0)) return;
    const p = this.#in(w.at), q = this.#in(_v.copy(w.at).add(_w.fromArray(w.way)), _w), way = [q.x - p.x, q.y - p.y, q.z - p.z];
    if (!smoke.holds(p.x, p.y - 1, p.z)) return;
    const r = Math.max(0.9, smoke.finest), at = [p.x + r * way[0], p.y + r * way[1], p.z + r * way[2]];
    smoke.fan = (step) => { const k = Math.min(7, kick(w.push, step, r)); smoke.add(at, r, { v: way.map((x) => k * x) }); };
    if (way[1] > -0.5) return; // it blows somewhere else
    const floor = this.#floor(p.x, p.z, p.y), high = p.y - floor, up = stirs(still(w, high)), x = p.x + high * way[0] * 0.7, z = p.z + high * way[2] * 0.7;
    if (up > 0 && high < 60 && this.#dusty(x, z)) smoke.add([x, floor + 0.35, z], 1 + 0.6 * w.wide, { dust: up * dt, tone: 0.5 });
  }

  /** Does fine dust lie there? Around a crater, where something came down, and on bare soil. */
  #dusty(x, z) { return this.marks.some((m) => !m.foam && Math.hypot(m.p[0] - x, m.p[2] - z) < 1.1 * m.r) || this.pits.some((p) => p.on && Math.hypot(p.x - x, p.z - z) < 2.4 * p.wide1); }

  /** A tower that comes down: every floor that is pressed flat blows its air out of the windows below, with all the dust in it. The cloud swallows what falls, and where it hits the ground it runs along the streets, brighter and lower.
   *  Measured in films of real ones: 25 floors are gone in 3.5 seconds, the cloud is half again as wide as the tower, and the wave along the ground does 10 to 15 meters a second. */
  #holder = null; // the tower that has the air to itself, and until when
  #taken(q = null) { const h = this.#holder; return Boolean(h) && h.q !== q && h.until > this.clock && h.until < this.clock + 6 && this.built.includes(h.q); } // the clock may have begun anew since then, or the tower is gone
  #thick(dt, live) {
    const { older: a, newer: b } = this;
    for (const q of live) {
      if (!(q.tall > 16) || !(q.n > 600)) continue;
      const f = q.falls ??= { much: 0, next: 0, low: 0 }, going = [];
      let n = 0;
      for (let k = 0; k < 40; k++) { const i = q.first + Math.floor(Math.random() * q.n), o = 8 * i, v = (b[o + 1] - a[o + 1]) / dt; if (b[o + 3] > 0.75 || b[o + 1] < -4000) continue; n++; if (v < -4 && v > -70) going.push(o); }
      f.much += ((n ? going.length / n : 0) - f.much) * Math.min(1, dt / 0.25);
      if (f.much < 0.05) continue;
      if (f.much > 0.1 && !this.film && !this.#taken(q)) { this.#holder = { q, until: this.clock + 5 }; if (this.clock > (f.box ?? -1)) { f.box = this.clock + 2; this.#cloud(q); } } // its dust needs all of the air there is, and keeps it until it is down
      if ((f.next += dt) < 0.045 || !going.length) continue;
      f.next = 0;
      const [x, y, z] = q.at, low = Math.min(...going.map((o) => b[o + 1])), rush = going.reduce((s, o) => s + (a[o + 1] - b[o + 1]) / dt, 0) / going.length;
      // a building is nine tenths air, and all of that has to get out from under what comes down: for a tower that is a small storm, and it drives the dust ahead of it
      const air = 0.9 * (1.15 * q.size) ** 2 * rush * Math.min(1, 2.2 * f.much), R = Math.max(4, 0.4 * q.size), under = Math.max(y + 0.5 * R, low - 0.5 * R);
      for (let k = 0; k < 3; k++) { const t = 2 * Math.PI * (k + Math.random()) / 3; this.smoke.add([x + 0.45 * q.size * Math.cos(t), under, z + 0.45 * q.size * Math.sin(t)], R, { swell: air / (3 * R ** 3 * AIRS), free: true }); }
      const wide = Math.max(1.8, Math.min(6.5, 0.16 * q.size)), strong = Math.min(1, 0.45 + 1.8 * f.much);
      for (let k = 0; k < 6; k++) { const o = going[Math.floor(Math.random() * going.length)], t = Math.atan2(b[o + 2] - z, b[o] - x) + 1.2 * (Math.random() - 0.5), out = 3 + 7 * Math.random(); this.#puff(b[o], b[o + 1], b[o + 2], wide * (0.6 + 0.6 * Math.random()), { dust: 0.85 * strong, soot: 0.012, tone: 0.1, swell: 1.5, v: [out * Math.cos(t), -5, out * Math.sin(t)] }, 0.8); }
      for (let k = 0, left = 5; k < 50 && left > 0; k++) { // out of the windows of the floors that are next
        const o = 8 * (q.first + Math.floor(Math.random() * q.n)), u = b[o] - x, w = b[o + 2] - z, r = Math.hypot(u, w), out = 15 + 12 * Math.random();
        if (b[o + 3] !== 0 || r < 0.5 * q.size || b[o + 1] > low + 3 || b[o + 1] < low - 16 || b[o + 1] < y + 2) continue;
        left--;
        this.#puff(b[o] + u / r, b[o + 1], b[o + 2] + w / r, 1.5 + 0.8 * Math.random(), { dust: 0.9 * strong, soot: 0.01, tone: 0.1, v: [out * u / r, 0.5, out * w / r] }, 0.6);
      }
      if (low < y + Math.max(9, 0.3 * q.tall)) for (let k = 0; k < 6; k++) { const t = 2 * Math.PI * Math.random(), r = q.size * (0.7 + 0.5 * Math.random()), u = x + r * Math.cos(t), w = z + r * Math.sin(t), out = 11 + 10 * Math.random(); this.#puff(u, this.#floor(u, w, y) + 1.6, w, wide * (0.5 + 0.5 * Math.random()), { dust: 0.95 * strong, soot: 0.006, tone: 0.3, swell: 1.2, v: [out * Math.cos(t), 1.2, out * Math.sin(t)] }, 0.8); }
    }
  }

  /** What falls drags air and dust along, what burns gives off flames and smoke. Once per step. */
  #stir(dt) {
    const { smoke, older: a, newer: b } = this, L = this.blocks.look.image.data, at = this.#t1;
    const live = this.#lively.filter((q) => !q.car && q.first !== undefined), all0 = live.reduce((s, q) => s + q.n, 0); // cars leave no dust behind
    if (this.moving) for (let k = 0, left = Math.min(56, all0 >> 2); k < Math.min(300, all0) && left > 0; k++) {
      const i = this.#anyOf(live), o = 8 * i;
      if (b[o + 3] > 0.75) continue;
      const v = [0, 1, 2].map((c) => (b[o + c] - a[o + c]) / dt), fast = Math.hypot(...v);
      if (fast < 2.5 || fast > 60 || L[16 * i + 3] === MADE.sheet || L[16 * i + 3] === MADE.steel || L[16 * i + 3] === MADE.glass || L[16 * i + 3] === MADE.plastic) continue; // these make no dust
      left--;
      const l = 16 * i, bulk = L[l] * L[l + 1] * L[l + 2], m = L[l + 3];
      if (m === LEAF) { if (Math.random() < 0.6) this.bits.burst(2, [b[o], b[o + 1], b[o + 2]], [0.4 * L[l], 0.4 * L[l + 1], 0.4 * L[l + 2]], null, v.map((x) => 0.5 * x), 1.5, 0.07, 0.2, LEAF, this.#floor(b[o], b[o + 2], b[o + 1]), at); continue; } // a crown loses leaves on the way down
      smoke.add([b[o], b[o + 1], b[o + 2]], 0.35 + 0.6 * Math.cbrt(bulk), { v: v.map((x) => 0.4 * x), dust: DUSTY.has(m) ? 0.14 : 0.05, tone: m === MADE.brick ? 0.85 : m === MADE.wood ? 0.35 : 0.05 });
    }
    if (this.moving) this.#thick(dt, live);
    smoke.oil = this.#fires.some((f) => f.oil && at > f.from + 0.3 && at < f.until - 3);
    const all = this.#fires.length, few = Math.min(64, all), more = Math.min(6, all / Math.max(1, few)), hot = 9 * more ** 0.3 * (1 - 0.3 * Math.min(1, all / 60)), black = 0.9 * more ** 0.85 * (1 + 1.5 * Math.min(1, all / 60)), oily = 7 * more ** 0.8, first = Math.floor(Math.random() * all); // a house has hundreds of flames: every time some of them speak for all. The more of it burns, the less air is left for the flames: then it makes black smoke instead
    const full = new Map(), B = this.#base, high = (f) => { if (!f.up) return 0; if (!full.has(f.oil)) full.set(f.oil, f.oil.wall.filter((i) => Math.hypot(b[8 * i] - B[8 * i], b[8 * i + 1] - B[8 * i + 1], b[8 * i + 2] - B[8 * i + 2]) < 1.2).length > 0.8 * f.oil.wall.length); return full.get(f.oil) ? f.up * (1 - 0.6 * (at - f.from) / (f.until - f.from)) : 0; }; // burning oil in a tank that still holds it: up on its surface, and that goes down
    for (let q = 0; q < few; q++) { const f = this.#fires[(first + Math.floor(q * all / few)) % all], o = 8 * f.i, k = Math.min(1, (at - f.from) * 0.5, (f.until - at) * 0.35); if (b[o + 3] < 0.75 && b[o + 1] > -4000 && k > 0) smoke.add([b[o] + (f.off?.[0] ?? 0) + (Math.random() - 0.5) * f.r, b[o + 1] + (f.off?.[1] ?? high(f)) + 0.15 + 0.3 * Math.random(), b[o + 2] + (f.off?.[2] ?? 0) + (Math.random() - 0.5) * f.r], f.r * (0.7 + 0.5 * Math.random()), { heat: (f.oil ? oily : hot) * dt * k * (0.6 + 0.8 * Math.random()), soot: (f.oil ? 0.95 * oily : black) * dt * k, v: [0, 6 * dt, 0] }); }
    for (let q = 0; q < all / 26; q++) { const f = this.#fires[Math.floor(Math.random() * all)], o = 8 * f.i; if (Math.random() < 0.5 && b[o + 3] < 0.75 && b[o + 1] > -4000) this.fire.embers.one([b[o] + (f.off?.[0] ?? 0) + f.r * (Math.random() - 0.5), b[o + 1] + (f.off?.[1] ?? 0) + 0.3, b[o + 2] + (f.off?.[2] ?? 0) + f.r * (Math.random() - 0.5)], [0.6 * (Math.random() - 0.5) + 0.35 * this.wind[0], 2.4 + 2.5 * Math.random(), 0.6 * (Math.random() - 0.5) + 0.35 * this.wind[1]], 0.02 + 0.02 * Math.random(), 2.5 + 4 * Math.random(), this.#floor(b[o], b[o + 2], b[o + 1]), at); }
    this.#fires = this.#fires.filter((f) => { if (at > f.from + 2.2 && !f.off) this.#char(f.i); return at < f.until && b[8 * f.i + 3] < 0.95; });
    if (this.#sooty && performance.now() - this.#blackened > 350) { this.#sooty = false; this.#blackened = performance.now(); this.blocks.look.needsUpdate = true; }
    this.#leaks(dt);
    this.#plume(dt);
  }

  /** Over a tank that burns the smoke rises for hundreds of meters. That does not fit into any box: higher up it goes on as single clouds, with the wind. */
  #plume(dt) {
    const at = this.#t1, { smoke: { box, u }, dust } = this, tanks = new Set();
    if (!box) return;
    for (const f of this.#fires) if (f.oil && at > f.oil.from + 6 && at < f.until - 6) tanks.add(f.oil);
    const { x: u0, z: w0 } = u.breeze.value, any = (s) => s * (Math.random() - 0.5);
    for (const { at: [x, , z], r } of tanks) if (Math.random() < 14 * dt) { const up = 0.45 + 0.3 * Math.random(), t = up * box.high / 11; dust.send(x + t * u0 + any(r), box.y + up * box.high, z + t * w0 + any(r), 1.3 * u0 + any(2.5), 10 + 6 * Math.random(), 1.3 * w0 + any(2.5), 8 + 0.55 * r, 3, at, 20 + 12 * Math.random()); }
  }

  /** Ground that is burnt or covered with dust from now on. The oldest goes when there are too many. */
  #stain(m) { m.from += rested.s; if (m.gone) m.gone += rested.s; this.marks.push(m); if (this.marks.length > 8) this.marks.shift(); return m; }

  /** How strong they are by now, and where in the scene. */
  #stains(dt) {
    const at = this.clock + rested.s, { marks } = this;
    let warm = 0;
    for (const b of this.built) { // a house that comes down leaves a gray ring around it
      if (!b.n || !b.size || b.trees || b.car) continue;
      if (!b.home && this.moving) {
        const P = this.newer, B = this.#base, now = b.first + Math.floor(Math.random() * 97);
        let n = 0, off = 0;
        for (let i = now; i < b.first + b.n; i += Math.ceil(b.n / 60)) { const o = 8 * i; n++; if (P[o + 3] > 0.75 || Math.hypot(P[o] - B[o], P[o + 1] - B[o + 1], P[o + 2] - B[o + 2]) > 1.1) off++; }
        b.off = (b.off ?? 0) + ((n ? off / n : 0) - (b.off ?? 0)) * 0.1;
      }
      const share = Math.min(1, 1.5 * (b.home ? b.lost / b.n : b.off ?? 0));
      if (share > 0.12 && !b.shape?.oil) (b.stain ??= this.#stain({ p: [b.at[0], b.at[1], b.at[2]], r: 1.25 * b.size + 3, k: 0, full: 0, from: this.clock, long: 2.5 })).full = -0.85 * share;
    }
    for (const m of marks) if (m.gone && at > m.gone) { m.full = 0; m.long = 9; } // foam
    for (const m of marks) { m.k += (m.full - m.k) * (at < m.from ? 0 : 1 - Math.exp(-3 * dt / m.long)); if (m.full > 0 && !m.wet && at > m.from) warm = Math.max(warm, 55 * Math.exp((m.from - at) / 25)); }
    this.light.mark(marks.map((m) => ({ at: this.#out(_v.fromArray(m.p)).clone(), r: m.r, k: m.foam ? m.k - 1 : m.wet ? m.k + 1 : m.k })), warm);
  }

  /** The wave of pressure of the last explosion as finish.js wants it, or null. */
  get pressure() {
    const w = this.wave, t = w ? this.clock + rested.s - w.from : 0, r = 4 + 215 * t; // a little slower than sound, or nobody would see it
    if (!w || t < 0 || r > w.reach) return null;
    return { at: this.#out(_v.fromArray(w.p)).clone(), r, thick: 1.6 + 0.045 * r, hard: 0.028 * (1 - r / w.reach) ** 1.5 };
  }

  /** The light of fire and explosions, on everything around. */
  #glare() {
    const { flash, flashLight, sunLight } = this.light.uniforms, now = this.clock + rested.s, t0 = this.clock, lamps = []; // now: the clock of the physics stands still where nothing moves, and no light may wait for that
    const dark = 1 - Math.min(1, sunLight.value.y / 2); // by day a fire hardly shows on what is around it, and by night a ball of fire makes a street as bright as day
    let blink = 0;
    this.#flashes = this.#flashes.filter((f) => now < f.from + Math.max(9 * f.long, 2 * (f.ball || 0)));
    for (const f of this.#flashes) {
      const s = now - f.from, t = s / f.long;
      if (t < 0) continue;
      const k = f.light * (Math.exp(-t) + (f.fire ? 0.2 * Math.exp(-t / 3.2) * (1 + 0.22 * Math.sin(s * 31) + 0.16 * Math.sin(s * 53 + 1)) : 0.12 * Math.exp(-t / 3))), ball = f.ball ? (5 + 60 * dark) * (1 - smooth((s / f.ball - 0.45) / 1.5)) * (1 + 0.10 * Math.sin(s * 23) + 0.07 * Math.sin(s * 41 + 2)) : 0;
      blink = Math.max(blink, k);
      lamps.push({ p: [f.p[0], f.p[1] + (f.ball ? Math.min(0.9 * f.high, 7 * s) : 0), f.p[2]], r: f.r, k: k + ball, cold: f.cold });
    }
    const falls = this.fire.falling; // it lights up what it will hit
    if (falls) { const { b, big } = falls.own; lamps.push({ p: b.value.toArray(), r: 7 * big.value, k: 7 + Math.sin(t0 * 61) }); }
    if (this.#fires.length) { // the fires together, flickering. What counts is how much burns: a pool of gasoline lights up the block, a burning chair its room
      const P = this.newer, p = [0, 0, 0];
      let size = 0, oil = 0;
      for (const f of this.#fires) { const w = Math.min(1, (now - f.from) / 1.5) * (f.r ?? 0.5) ** 2; if (w <= 0 || P[8 * f.i + 1] < -4000) continue; size += w; if (f.oil) oil += w; for (let k = 0; k < 3; k++) p[k] += w * (P[8 * f.i + k] + (f.off?.[k] ?? 0)); }
      if (size > 0) lamps.push({ p: [p[0] / size, p[1] / size + 0.8 + 0.5 * Math.sqrt(size) + (oil > 90 ? 14 : 0), p[2] / size], r: Math.min(18, 1 + Math.sqrt(2.5 * size)), k: (2.5 + 48 * dark) * (0.8 + 0.12 * Math.sin(now * 23) + 0.08 * Math.sin(now * 37 + 2)) }); // over a burning tank it burns high up
    }
    this.smoke.blink = blink;
    const one = together(lamps);
    if (!one) { flashLight.value.set(0, 0, 0); return; }
    const at = this.#out(_v.fromArray(one.p));
    flash.value.set(at.x, at.y, at.z, one.r);
    flashLight.value.fromArray(one.tint).multiplyScalar(one.k);
  }

  /** Puts the air for the smoke around a spot, with the building that stands there. boom: how far an explosion there reaches: its cloud needs room, or it ends in a flat lid. tnt: so much of it goes off, see cloud(). */
  #air(p, boom = 0, least = 0, tnt = 0) {
    const { smoke } = this, S = burns(boom), R = tnt ? cloud(tnt) : 0, vast = S > 45, row = tnt > 0 && least > 80, wide = Math.max(least, S && (vast ? 2.3 * S : 10 + 1.6 * S), R && 10 + 1.6 * R), tall = Math.max(S && (vast ? 5.2 * S : 12 + 1.8 * S), R && 12 + 2.9 * R, least && (row ? 0.85 * least : Math.min(160, 45 + 1.4 * least))); // over tanks it burns fifty meters high, and what comes of a really big one climbs for a long time
    if (boom < 17 && this.#taken()) return; // a tower comes down right now
    if (smoke.holds(p.x, p.y, p.z) && ((smoke.on && !MANY) || (smoke.box.high >= 0.8 * tall && smoke.box.half >= 0.8 * wide))) return; // a fire that is larger than its box gets straight sides. The cloud that is there stays where it is, see KEEPS in smoke.js
    let near = null, best = 30;
    if (!row) for (const b of this.own) { const d = Math.hypot(p.x - b.at[0], p.z - b.at[2]) - b.size; if (d < best) { best = d; near = b; } }
    const dip = 0.16 * boom;
    let box = near ? [near.at, Math.min(vast ? 180 : 125, Math.max(22, wide, near.size + 13, 0.68 * near.tall + near.size * 0.6)), Math.max(tall, 1.25 * near.tall + 12)] : [[p.x, p.y, p.z], Math.max(24, wide), Math.max(24, tall)];
    const [[x, y, z], half, high] = box; // dust runs down a slope and over the edge of a deck, so its floor is where the lowest street is
    let low = y;
    for (let j = -3; j <= 3; j++) for (let i = -3; i <= 3; i++) low = Math.min(low, this.#landAt(x + 0.25 * i * half, z + 0.25 * j * half) ?? y);
    low = Math.max(low, y - 0.25 * high) - dip; // there will be a hole
    box = [[x, low, z], half, high + y - low];
    this.#box(...box);
    this.tape.note(this.clock, 'air', ...box);
  }

  #box(at, half, high) {
    this.smoke.place(at, half, high, (x, z) => this.#floor(x, z, at[1]));
  }

  /** The same for bits that fly off from there: next to a crater each of them has to know where it lands. */
  #lands(x, z, y) { return this.pits.some((p) => p.on && Math.hypot(p.x - x, p.z - z) < p.wide1 + 25) || this.#swims(x, z) ? (u, w) => this.#bed(u, w, y) : this.#floor(x, z, y); }

  /** The same, but on a lake it is under the water: crumbs and sparks do not lie on it. */
  #bed(x, z, y) { const water = this.#swims(x, z); return water ? water.y - 1.5 : this.#footing(x, z, y); }
  /** The ground itself, no matter what stands there, for what comes through a roof at y. */
  #cellar(x, z, y) {
    const l = this.#on(x, z)?.land, f = this.#floor(x, z, y), bare = l?.bare ? this.#landAt(x, z, { ...l, px: l.bare }) : null;
    if (bare !== null) return Math.min(f, bare);
    const home = this.town.near(x, z, 1)[0]?.home, tall = (home && this.town.plan(home)?.tall) || 0;
    return tall ? cellar(f, tall, Array.from({ length: 8 }, (_, k) => this.#landAt(home.x + (home.r + 3) * Math.cos(k * Math.PI / 4), home.z + (home.r + 3) * Math.sin(k * Math.PI / 4)))) : f;
  }
  /** How deep something that goes through a whole building gets: into its own cellar, and not down to the lowest street around it. A tower on a plaza stands five floors above that. */
  #undercroft(x, z, y) {
    const low = this.#cellar(x, z, y), home = this.town.near(x, z, 1)[0]?.home, sill = home && this.town.plan(home) ? this.built.find((b) => b.home === home && b.first !== undefined)?.at[1] ?? this.#lots.get(home.id)?.top ?? this.#around(home) : null;
    return sill === null || sill > y ? low : Math.max(low, sill - 2);
  }
  /** The ground below something that blows up. Where a house stands that the physics does not have yet, it takes the roof for the ground: not for somebody who hits its wall. */
  #footing(x, z, y) {
    const f = this.#floor(x, z, y), l = f > y + 2.5 ? this.#on(x, z)?.land : null;
    if (!l) return f;
    const bare = l.bare ? this.#landAt(x, z, { ...l, px: l.bare }) : null;
    return bare !== null && bare < y ? bare : y - 30;
  }

  /** How high the ground is at a spot, for what falls there. */
  #floor(x, z, y) {
    for (const b of this.built) if (!b.home && !b.trees && !b.car) { const c = Math.cos(b.turn), s = Math.sin(b.turn), u = x - b.at[0], v = z - b.at[2], w = PLANS[b.kind].pad; if (Math.abs(u * c - v * s) < w[0] / 2 && Math.abs(u * s + v * c) < w[1] / 2) return b.at[1]; }
    const h = this.#landAt(x, z) ?? this.ground?.at(x, z) ?? -1e6, b = this.#beyond;
    return h > -1e5 ? h : b && Math.hypot(x - b[0], z - b[2]) < 90 ? b[1] : y - 30;
  }

  /** Is there a road? */
  #road(x, z) { const l = this.#on(x, z)?.land, n = SIZES.grid; if (!l?.road) return false; const i = Math.floor((x - l.x + l.half) / (2 * l.half) * n), j = Math.floor((z - l.z + l.half) / (2 * l.half) * n); return i >= 0 && j >= 0 && i < n && j < n && l.road[(n - 1 - j) * n + i] > 0; }

  /** Is there asphalt or concrete on the ground: a road, a parking lot, a runway? tarmac(p): the same for the runways, in the scene. */
  #hard(x, z) { return this.#road(x, z) || this.town.parks(x, z) || Boolean(this.tarmac?.(this.#out(_v.set(x, 0, z)))); }

  /** Does something hit a road there, and not what lies on it? */
  #paved3(x, z, y) { const l = this.#on(x, z)?.land, n = SIZES.grid; if (!l?.road) return false; const i = Math.floor((x - l.x + l.half) / (2 * l.half) * n), j = Math.floor((z - l.z + l.half) / (2 * l.half) * n), o = (n - 1 - j) * n + i; return i >= 0 && j >= 0 && i < n && j < n && l.road[o] > 0 && y < l.px[o] - 5000 + 1.2; }

  /** The ground the physics knows, at a spot. l: the one of the places that is asked, or whichever counts there. */
  #landAt(x, z, l = this.#on(x, z)?.land) {
    const n = SIZES.grid;
    if (!l) return null;
    const i = Math.floor((x - l.x + l.half) / (2 * l.half) * n), j = Math.floor((z - l.z + l.half) / (2 * l.half) * n), h = i < 0 || j < 0 || i >= n || j >= n ? 0 : l.px[(n - 1 - j) * n + i];
    return h > 0 ? h - 5000 : null;
  }

  // ------------------------------------------------ Google's ground

  /** Takes another picture of the ground at one of the places, or, without any, where the fine tiles are kept, as soon as more of them are there. */
  async #survey(g = null) {
    const t = performance.now(), frame = this.#frames, run = this.#run, gone = () => run !== this.#run || frame !== this.#frames || !this.#grounds.includes(g);
    if (!g && (this.#reading || t < this.#nextArena || !this.moving)) return;
    while (this.#reading) await this.#reading; // one after the other: of two at once the older one might be done last
    g ??= this.#grounds.find((o) => o.seen !== this.light.version && t - o.stirred < STILL && this.#tiles.some((p) => Math.hypot(p.x - o.x, p.z - o.z) < 70));
    if (!g || gone()) return;
    const seen = this.light.version;
    this.#nextArena = t + 1500;
    this.#reading = this.#measure(g).then(async (land) => {
      if (gone()) return;
      Object.assign(g, { land, seen });
      if (!await this.#worn(land, run, true) || gone()) return;
      this.#tellGround(g);
      this.#digs2(g);
    }).catch((err) => { console.warn('The ground could not be measured:', err.message); }).finally(() => { this.#reading = null; });
    await this.#reading;
  }
  #nextBlind = 0;
  #round = 0;
  /** A place may have been measured before anybody knew who stands there. Then a roof counts as ground, and a bomb digs a hole into it. So it is measured again as soon as the list is there, one place after the other. */
  #sees() {
    const now = performance.now(), { town } = this;
    if (now < this.#nextBlind || this.film || this.#reading || !this.#grounds.length) return;
    this.#nextBlind = now + 150;
    const blind = this.#grounds.filter((g) => g.land.blind), g = blind.find((o) => town.knows(o.x, o.z, HALF));
    if (g) { this.#survey(g); return; }
    for (const o of blind) this.#listed(o, 45);
    const o = this.#grounds[this.#round++ % this.#grounds.length], { land } = o;
    if (land.list === town.homes || land.blind) return;
    land.list = town.homes;
    const had = new Set(land.every);
    if (town.near(o.x, o.z, 110).some(({ home }) => !had.has(home) && !home.busy && home.r > 4 && Math.max(Math.abs(home.x - o.x), Math.abs(home.z - o.z)) < HALF - 4)) this.#survey(o); // a better list came
  }
  /** Does nobody know yet who stands there? When no list answers at all it does not matter. */
  #dark2({ x, z }, far = 12) { return !this.town.lost && !this.town.knows(x, z, far); }

  /** What broke there before counts, too: floors that lie open, and ground where trees or their wax stood. False when everything was cleared away in the meantime. fresh: it is known already, but its picture is another one now. */
  async #worn(land, run, fresh = false) {
    const near = (x, z, r) => Math.max(Math.abs(x - land.x), Math.abs(z - land.z)) < land.half + r;
    for (const lot of [...this.#lots.values()]) if (lot.level && near(lot.home.x, lot.home.z, lot.home.r + 4)) { await this.#level(lot, false, [land], fresh); if (run !== this.#run) return false; }
    for (const b of [...this.built, ...this.aside.list.map((r) => r.item)]) if (b.trees) this.#sink(b, land);
    for (const p of this.#parks) this.#flatten(p, land);
    for (const s of this.#stumps.values()) this.#raze(s, land);
    await this.#pave(land);
    for (const p of this.pits) if (near(p.x, p.z, p.wide1)) this.#dug(p, land);
    return run === this.#run;
  }
  // ------------------------------------------------ craters

  /** Does a bridge still stand at a spot? There is no earth on it. */
  #spans(x, z) {
    const y = this.#landAt(x, z);
    return this.town.near(x, z, 0.5).some(({ home }) => home.b.kind === 'bridge' && home.plan !== 0 && (!home.plan?.floor || y > this.#around(home) + below(home.plan.floor, x - home.x, z - home.z)[0] + 2));
  }

  /** The earth flies out: a hole in Google's ground, and ours in it. x, z: where, in the frame. size: { r, deep }, see pits.js. kick: what stands there is torn loose, a blast has done that already. True if there is one now. */
  #crater(x, z, size, kick = false) {
    const { gap } = this, place = this.#on(x, z), land = place?.land, hard = this.#hard(x, z);
    if (hard) size = paved(size);
    if (!size || !land || this.film || !this.#known({ x, z }, 2.1 * size.r + 5)) return false;
    if (this.#spans(x, z)) return false;
    if (this.#wet(x, z)) { if (kick) this.#splash(x, this.#landAt(x, z), z, size.r); return false; }
    const y = this.#high('px', x, z, land), around = Array.from({ length: 12 }, (_, k) => this.#high('px', x + 1.2 * size.r * Math.cos(k * Math.PI / 6), z + 1.2 * size.r * Math.sin(k * Math.PI / 6), land)).filter((h) => h !== null).sort((a, b) => a - b);
    const bare = this.#high('bare', x, z, land);
    if (y === null || y > (around[3] ?? y) + 2 + 0.4 * size.r || (bare !== null && y > bare + 3.2 + 0.2 * size.r)) return false; // a roof, no matter how wide it is
    for (const b of this.built) if (!b.home && !b.trees && !b.car) { const c = Math.cos(b.turn), s = Math.sin(b.turn), u = x - b.at[0], v = z - b.at[2], w = PLANS[b.kind].pad; if (Math.abs(u * c - v * s) < w[0] / 2 && Math.abs(u * s + v * c) < w[1] / 2) return false; } // concrete
    const old = this.pits.filter((p) => p.on && p.far(x, z) < 0.6), most = old.reduce((m, p) => Math.max(m, p.deep), 0), r = size.r * Math.min(1.7, 1 + 0.16 * old.length), deep = old.length ? Math.min(size.deep, 0.5 * size.deep + 0.25 * Math.max(0, size.deep - most)) : size.deep; // the second one in the same spot does not go as deep again, but the hole gets wider with every one
    const ground = (u, v) => { // the bare ground: no roof, no car and no bush
      const far = Math.hypot(u - x, v - z), least = y - 0.6 - 0.55 * far, most = y + 0.6 + 0.55 * far, b = this.#high('bare', u, v, land), h = this.#high('px', u, v, land), w = this.#high('raw', u, v, land);
      let g = b ?? h ?? y;
      if (g > most || g < least) g = h !== null && h > least && h < most ? h : y;
      return w !== null && w > g && w < g + 0.45 && far > r ? w : g; // Google's is a little uneven
    };
    const pipe = !old.length && r > 2 && deep > 0.8 && this.#paved3(x, z, y); // asked before anything is dug: afterward the road is not up there anymore
    const pit = new Pit({ x, z, r, deep, ground, hard });
    pit.from = this.#t1;
    pit.low = pit.at(x, z) - 4;
    pit.top = y + 3.5 + 0.2 * r;
    pit.mesh = new Mesh(pit.geometry, this.#soilAt(x, z));
    pit.mesh.receiveShadow = true;
    pit.shade = new Mesh(pit.solid, this.light.blocks.caster);
    this.#colored(place);
    this.#hollow();
    pit.columns = gap.rounds([{ x, z, r: 1.15 * r }], EDGE).flatMap((c) => { const v = Math.round(255 * Math.max(0, Math.min(1, (r + 1 - pit.far(c.x, c.z) * r) / 0.45))); return v ? [c.i, c.k, v, -1e5] : []; });
    const close = (u, v, far) => Math.hypot(u - x, v - z) < far + pit.wide1;
    for (const lot of this.#lots.values()) { // what other ground of ours there is goes below it
      if (!close(lot.home.x, lot.home.z, 1.5 * lot.home.r + 22)) continue; // it reaches 14 meters beyond the corners of its house
      const d = lot.dirt.geometry, { high: two } = lot.dirt.userData, told = () => { d.attributes.position.needsUpdate = true; };
      pit.lower(d.attributes.position.array, told);
      for (const h of two ?? []) pit.lower(d.attributes.position.array, () => {}, h);
      for (const m of [lot.edge, lot.steps]) if (m) pit.lower(m.geometry.attributes.position.array, () => { m.geometry.attributes.position.needsUpdate = true; });
    }
    for (const g of [...[...this.built, ...this.aside.list.map((s) => s.item)].flatMap((b) => (b.trees && b.mesh && close(b.at[0], b.at[2], 1.5 * b.size + 12) ? [b.mesh.geometry] : [])), ...this.pits.filter((p) => close(p.x, p.z, p.wide1)).map((p) => p.geometry), ...this.#parks.filter((p) => close(p.x, p.z, p.r + 30)).flatMap((p) => [p.mesh.geometry, ...p.mesh.children.map((m) => m.geometry)])]) pit.lower(g.attributes.position.array, () => { g.attributes.position.needsUpdate = true; });
    this.pits.push(pit);
    if (this.pits.length > (this.fine ? 160 : 40)) { const eye = this.#in(this.#eye), worth = (p) => p.r / (1 + Math.hypot(p.x - eye.x, p.z - eye.z) / 60); this.#fill(this.pits.reduce((a, p) => (p !== pit && (a === pit || worth(p) < worth(a)) ? p : a))); } // the hole of some roots, or one far away
    this.#pit(pit, true);
    for (const g of this.#spanning(x, z, pit.wide1)) this.#tellPiece(this.#dug(pit, g.land), g);
    if (kick) this.worker.postMessage({ do: 'burst', p: [x, y - 0.3, z], v: [0, 0, 0], reach: 1.9 * r, out: 0 });
    this.#earthy(pit);
    this.#shaded = '';
    if (pipe && this.gush.main([x, y, z], pit.at(x, z), this.#t1 + rested.s, this.#t1)) this.told.broke?.('hydrant', this.#out(_v.set(x, y, z)).clone());
    return true;
  }

  /** Ground of ours that is new goes below the craters that are there already. x, z, far: where it lies and how far it reaches. highs: other heights it may have. */
  #below(g, x, z, far, highs = null) {
    const { position } = g.attributes;
    for (const p of this.pits) if (p.on && Math.hypot(p.x - x, p.z - z) < far + p.wide1) { p.lower(position.array, () => { position.needsUpdate = true; }); for (const h of highs ?? []) p.lower(position.array, () => {}, h); }
  }

  /** It is in the picture, or not: in the replay it is there from its moment on. */
  #pit(p, on) {
    p.on = on;
    this.#digs++;
    if (on) { this.things.add(p.mesh); this.resting.add(p.shade); } else { this.things.remove(p.mesh); this.resting.remove(p.shade); }
    if (!on) return;
    this.smoke.sink(p.x, p.z, p.wide1, (u, v) => p.at(u, v));
    this.bits.sink((u, v) => (Math.abs(u - p.x) < p.wide1 && Math.abs(v - p.z) < p.wide1 ? p.at(u, v) : null));
    this.gap.column(p.columns, p.low, p.top);
    if (this.gap.flush()) { this.light.setHoles(true); this.light.opened(); }
  }

  /** Google's ground is back there. all: every other one goes as well, and the ground is measured anew. */
  #fill(p, all = false) {
    const later = this.pits.slice(this.pits.indexOf(p) + 1);
    this.pits = this.pits.filter((x) => x !== p);
    this.#pit(p, false);
    p.fill(later);
    p.geometry.dispose();
    p.solid.dispose();
    this.#shut(p.columns);
    if (all) return;
    for (const g of this.#grounds) { // it is for the physics, too: what fell in there lies on the ground again
      const { land } = g, was = p.was?.get(land), n = SIZES.grid;
      if (!was) continue;
      const { i, j, w, h, px, raw, bare } = was;
      for (let b = 0, k = 0; b < h; b++) for (let a = 0; a < w; a++, k++) { const o = (n - 1 - b - j) * n + a + i; land.px[o] = px[k]; land.raw[o] = raw[k]; if (bare) land.bare[o] = bare[k]; }
      for (const q of later) { const b = q.was?.get(land); if (b && b.i < i + w && b.i + b.w > i && b.j < j + h && b.j + b.h > j) this.#dug(q, land, was); } // only those that lie in the same piece of it
      this.#tellPiece({ i, j, w, h }, g);
    }
    p.was = null;
  }
  /** Tells the physics how high a piece of the ground is now. g: at which of the places, soft: nothing stands there that would lose its hold. */
  #tellPiece({ i, j, w, h }, g, soft = false) {
    const n = SIZES.grid, { px, wet: all, sea = null } = g.land, y = new Float32Array(w * h).fill(NaN), wet = all ? new Uint8Array(w * h) : null;
    for (let b = 0; b < h; b++) for (let a = 0; a < w; a++) { const o = (n - 1 - j - b) * n + i + a, v = px[o]; if (v > 0) y[b * w + a] = v - 5000; if (wet) wet[b * w + a] = all[o]; }
    this.worker.postMessage({ do: 'dig', which: g.which, y, i, j, w, h, wet, sea, soft }, wet ? [y.buffer, wet.buffer] : [y.buffer]);
  }
  /** The physics falls into it, too. land: the ground at one of the places. Gives which piece of it that was. The crater remembers how high it was before. only: just in this piece, a crater below it was filled in. */
  #dug(p, land, only = null) {
    const n = SIZES.grid, { px, raw, bare, house, x, z, half } = land, { i, j, w, h, y, inside } = p.map(x - half, z - half, 2 * half / n, n), mid = p.at(p.x, p.z) + p.deep;
    if (!only) { p.was ??= new Map(); for (const l of p.was.keys()) if (!this.#grounds.some((g) => g.land === l)) p.was.delete(l); p.was.set(land, { i, j, w, h, px: new Float32Array(w * h), raw: new Float32Array(w * h), bare: bare && new Float32Array(w * h) }); }
    const was = p.was.get(land);
    for (let b = 0, k = 0; b < h; b++) for (let a = 0; a < w; a++, k++) {
      if (only && (a + i < only.i || a + i >= only.i + only.w || b + j < only.j || b + j >= only.j + only.h)) continue;
      const o = (n - 1 - b - j) * n + a + i;
      was.px[k] = px[o]; was.raw[k] = raw[o]; if (bare) was.bare[k] = bare[o];
      if (y[k] !== y[k] || (house?.[((b + j) >> 1) * (n / 2) + ((a + i) >> 1)] && px[o] - 5000 > mid + 2.2 + 0.4 * p.r)) continue; // a roof stays
      px[o] = y[k] + 5000;
      if (inside[k]) { raw[o] = px[o]; if (bare) bare[o] = px[o]; }
    }
    return { i, j, w, h };
  }

  /** The earth that flies out of it: every lump lands where the ground is then. */
  #earthy(p) {
    const { x, z, r, deep, hard: tar } = p, g = 9.81, at = this.#t1, y = p.at(x, z) + deep, list = [], many = Math.round(Math.min(520, 60 * r ** 1.25)), hard = 1.5 * Math.sqrt(2 * g * deep), any = (a, b) => a + (b - a) * Math.random();
    for (let k = 0; k < many; k++) {
      const a = 2 * Math.PI * Math.random(), s = 0.85 * r * Math.sqrt(Math.random()), out = hard * any(0.25, 0.8), up = hard * any(0.6, 1.5) * (1.15 - 0.5 * s / r), from = [x + s * Math.cos(a), y + 0.1, z + s * Math.sin(a)], v = [out * Math.cos(a), up, out * Math.sin(a)];
      const t = 2 * up / g, u = from[0] + v[0] * t, w = from[2] + v[2] * t;
      list.push({ p: from, v, big: (0.05 + 0.03 * r) * (0.35 + 1.4 * Math.random() ** 2) * (tar && k % 5 < 3 ? 1.8 : 1), flat: 0.7, made: tar && k % 5 < 3 ? TAR : EARTH, floor: p.at(u, w) ?? this.#floor(u, w, y) });
    }
    this.bits.send(list, at);
    for (let k = 0, n = Math.round(10 + 5 * r); k < n; k++) { const a = 2 * Math.PI * (k + Math.random()) / n, s = r * any(0.15, 0.9), out = hard * any(0.15, 0.45); this.#puff(x + s * Math.cos(a), y + 0.3, z + s * Math.sin(a), (0.35 + 0.16 * r) * any(0.7, 1.3), { dust: 0.2, tone: tar ? 0.12 : 0.42, swell: 2, v: [out * Math.cos(a), hard * any(0.35, 1.1), out * Math.sin(a)] }, 0.8); }
  }

  /** The same for a spot of the place the physics knows, without asking the maps: { y: how high the water stands } or null. */
  #swims(x, z) { const l = this.#on(x, z)?.land, n = SIZES.grid, i = l?.wet ? Math.floor((x - l.x + l.half) / (2 * l.half) * n) : -1, j = l?.wet ? Math.floor((z - l.z + l.half) / (2 * l.half) * n) : -1; return i >= 0 && j >= 0 && i < n && j < n && l.wet[(n - 1 - j) * n + i] ? { y: l.sea } : null; }

  /** Is a spot of the frame in a lake or a river? */
  #wet(x, z) { const at = this.under ? this.#landAt(x, z) : null, e = at !== null && this.world.toEarth(this.#out(_v.set(x, at, z))); return Boolean(e) && this.under.wet(e.lat, e.lon); }

  /** Nothing is in the air anymore. */
  #clean() {
    for (const x of [this.dust, this.bits, this.fire, this.smoke]) x.clear();
    this.#spouts = [];
    this.#sheds = [];
    this.#drills = [];
    this.#drops = [];
    this.raid = null;
    this.#breath = this.clock;
    rested.s = 0;
  }

  #spouts = []; // where water is just shooting up
  #spray({ x, y, z }) { return (a, s, h, big, dust, out, v) => this.#puff(x + s * Math.cos(a), y + h, z + s * Math.sin(a), big, { dust, tone: 2, swell: 1.2, v: [out * Math.cos(a), v, out * Math.sin(a)] }); }

  /** The column rises for half a second, not all at once: the air would stop that right away. */
  #spout() {
    this.#spouts = this.#spouts.filter((s) => {
      const t = Math.max(0, this.clock + rested.s - s.from) / s.long, { r, up } = s, spray = this.#spray(s);
      for (const n = Math.round((26 + 5 * r) * Math.min(1, t)); s.had < n; s.had++) { const q = Math.sqrt(Math.random()), h = Math.random(); spray(2 * Math.PI * Math.random(), 0.34 * r * q, 0.2 + 1.1 * r * h, (0.22 + 0.11 * r) * (0.7 + 0.6 * Math.random()), 0.7, 0.05 * up, up * (1.5 - 0.7 * t) * (1 - 0.5 * q)); } // the faster the closer to the middle
      return t < 1;
    });
  }

  /** Water does not keep a hole. It shoots up as a white column, runs out in a ring, and what comes down again leaves foam. r: how large the crater would be. */
  #splash(x, y, z, r) {
    const at = this.#t1, any = (a, b) => a + (b - a) * Math.random(), up = 9 + 2.6 * r, spray = this.#spray({ x, y, z });
    for (let k = 0, n = Math.round(9 + r); k < n; k++) { const a = 2 * Math.PI * (k + Math.random()) / n, fast = up * any(0.5, 0.95); for (let i = 0; i < 4; i++) spray(a, (0.35 + 0.12 * i) * r, 0.3 + 0.2 * i * r, (0.17 + 0.06 * r) * (1 - 0.14 * i), 0.5, fast * (0.35 + 0.1 * i), fast * (0.6 + 0.17 * i)); } // jets lean out of it all around
    for (let k = 0; k < 40; k++) spray(2 * Math.PI * (k + Math.random()) / 40, any(0.7, 1) * r, 0.25, (0.2 + 0.07 * r) * any(0.7, 1.2), 0.24, up * any(0.35, 0.75), 0.5); // and a ring runs out over the water
    this.#spouts.push({ x, y, z, r, up, from: at + rested.s, long: 0.35 + 0.05 * r, had: 0 });
    this.gush.splash([x, y, z], 0.9 * up, 0.34 * up, 0.4 * r, 1.4 + 0.5 * r, at + rested.s);
    this.gush.splash([x, y, z], 0.45 * up, 0.7 * up, 0.7 * r, 1.2 + 0.4 * r, at + rested.s);
    this.#stain({ p: [x, y, z], r: 2.3 * r, k: 0, full: -0.95, from: at + 0.3, long: 1.4, gone: at + 7, foam: true });
    this.#says.splash?.(this.#out(_v.set(x, y, z)).clone(), r);
  }

  #poured = { t: 0, all: 0, big: 0, heard: 0 }; // how much of that there was lately
  /** Something falls into a lake or a river: a splash, foam that stays for a while, and it is gone. The heavier and faster, the higher. mass: in kg. */
  #plunge(mass, x, y, z, speed) {
    const p = this.#poured, at = this.#t1, r = 0.085 * Math.cbrt(mass) * Math.max(0.6, Math.min(1.5, speed / 14)), gone = Math.max(0, at - p.t), any = (a, b) => a + (b - a) * Math.random();
    p.all = Math.max(0, p.all - 70 * gone);
    p.big = Math.max(0, p.big - 5 * gone);
    p.t = at;
    if (r > 1.6 && p.big < 5) { p.big++; this.#splash(x, y, z, r); return; }
    if (p.all > 70 || r < 0.12) return; // hundreds of pieces at once: nobody counts them
    p.all++;
    const spray = this.#spray({ x, y, z }), up = 2.4 + 3.4 * r + 0.16 * speed;
    for (let k = 0, n = Math.round(4 + 4 * r); k < n; k++) spray(2 * Math.PI * (k + Math.random()) / n, any(0.4, 0.9) * r, 0.1, any(0.16, 0.3) * (0.5 + r), 0.42, up * any(0.12, 0.3), up * any(0.45, 1));
    this.gush.splash([x, y, z], 0.85 * up, 0.5 * up, 0.5 * r, 0.5 + 0.9 * r, at + rested.s);
    const foam = this.marks.find((m) => m.foam && Math.hypot(m.p[0] - x, m.p[2] - z) < 0.75 * m.r);
    if (foam) { foam.gone = Math.max(foam.gone, at + rested.s + 5); foam.r = Math.min(13, foam.r + 0.1 * r); } else if (this.marks.filter((m) => m.foam).length < 5) this.#stain({ p: [x, y, z], r: Math.max(3.5, 4.5 * r), k: 0, full: -0.8, from: at, long: 0.9, gone: at + 5, foam: true });
    if (at > p.heard + 0.11) { p.heard = at; this.#says.splash?.(this.#out(_v.set(x, y, z)).clone(), Math.max(0.5, 1.6 * r)); }
  }

  /** Steel that comes down on the ground buries itself. */
  #thud(dt) {
    const P = this.newer, A = this.older;
    for (const [id, i] of this.#single) {
      const ball = id > 0 && id !== this.#hung ? this.#balls.get(id) : null, o = 8 * i;
      if (!ball || ball.arm.flare || ball.boom || P[o + 1] < -4000 || !this.#before.has(id)) continue;
      const v = [0, 1, 2].map((k) => (P[o + k] - A[o + k]) / dt), was = ball.v;
      ball.v = v;
      if (!was || was[1] > -5 || v[1] < 0.45 * was[1] || this.#t1 < (ball.dug ?? -9) + 0.4) continue;
      const h = this.#landAt(P[o], P[o + 2]);
      if (h === null || Math.abs(P[o + 1] - ball.r - h) > 0.5 + 0.02 * Math.hypot(...was)) continue; // it lies on something
      ball.dug = this.#t1;
      const flat = Math.hypot(was[0], was[2]) ** 2 - Math.hypot(v[0], v[2]) ** 2, size = fallen(0.5 * ball.arm.mass * (was[1] ** 2 + 0.6 * Math.max(0, flat))); // what it loses there goes into the ground
      this.#crater(P[o], P[o + 2], size && { r: Math.max(size.r, 0.8 * ball.r), deep: Math.max(size.deep, 0.3 * ball.r) }, true);
    }
  }

  /** Google's ground around a spot, and what is under the trees there. */
  async #measure({ x, y, z }) {
    const own = Boolean(this.world.open), [px, floor0] = await Promise.all([false, true].map((bald) => (own || !bald ? this.terrain.raw(this.group.matrixWorld, [x, y, z], HALF, SIZES.grid, bald) : null))), land = { px, raw: px.slice(), x, y, z, half: HALF, homes: this.town.known(x, z, HALF), blind: !this.town.knows(x, z, HALF), list: this.town.homes };
    await this.#leaves(land);
    if (floor0) await this.#exactly(land, floor0);
    await this.#waters(land);
    return land;
  }

  /** The map without Google has a ground of its own under its trees, so nobody has to guess it. bald: the same picture without the trees. */
  async #exactly({ px, bare, house }, bald) {
    const n = SIZES.grid, M = n / 2;
    for (let j = 0; j < n; j++) {
      const r = rest(); if (r) await r;
      for (let i = 0, a = (n - 1 - j) * n; i < n; i++) if (bald[a + i] > 0 && !house[(j >> 1) * M + (i >> 1)]) px[a + i] = bare[a + i] = bald[a + i];
    }
  }

  /** A tree does not stop a steel ball, and nothing stays lying on its leaves: what is tall, is no house, and has ground under it that the laser saw, is left out. A few milliseconds per picture. */
  async #leaves(land) {
    const { px, raw, x: x0, z: z0, half } = land, n = SIZES.grid, cell = 2 * half / n, every = land.every = this.town.near(x0, z0, 110, true).map((o) => o.home), M = n / 2, under = land.bare = new Float32Array(n * n), house = land.house = new Uint8Array(M * M), done = new Uint8Array(M * M), col = (u) => Math.max(0, Math.min(n - 1, Math.floor((u - x0 + half) / cell))), row = (v) => col(v - z0 + x0);
    const sharp = this.#tiles.some((p) => p.sharp && Math.hypot(p.x - x0, p.z - z0) < 70); // before all of the picture is there, it says nothing
    for (const h of every) if (h.b.id[0] === 'l' || (h.b.id[0] === 'f' && !h.b.moved)) { // nobody has drawn it, and only one of both others knows it
      if (this.town.mistaken(h)) h.none = true; else if (sharp) h.none = this.#flat(h, land);
      const r = rest();
      if (r) await r;
    }
    const all = every.filter((h) => !h.none);
    for (const { out } of all) {
      const X = out.map((p) => p[0]), Z = out.map((p) => p[1]);
      cover(out, 0.8, [x0 - half + cell, z0 - half + cell, 2 * cell, 2 * cell], [col(Math.min(...X) - 0.8) >> 1, row(Math.min(...Z) - 0.8) >> 1, col(Math.max(...X) + 0.8) >> 1, row(Math.max(...Z) + 0.8) >> 1], (i, j) => { house[j * M + i] = 1; });
      const r = rest();
      if (r) await r;
    }
    for (const home of all) {
      const lies = this.town.lies(home);
      if (!lies) continue;
      const [a, b] = home.corner, low = this.#around(home, land);
      if (low === null) continue;
      const last = row(lies.box[3] + b) >> 1, left = col(lies.box[0] + a) >> 1, right = col(lies.box[2] + a) >> 1;
      for (let j = row(lies.box[1] + b) >> 1; j <= last; j++) for (let i = left; i <= right; i++) { // the laser saw a spot every two feet or so: half a meter is fine enough
        const k = j * M + i;
        if (i % 64 === 0) { const r = rest(); if (r) await r; }
        if (done[k]) continue;
        if (house[k]) { done[k] = 1; continue; }
        const u = x0 - half + (2 * i + 1) * cell - a, v = z0 - half + (2 * j + 1) * cell - b, bare = low + (home.sink ?? 0) + lies(u, v) + 5000, seen = lies.seen(u, v), o = (n - 1 - 2 * j) * n + 2 * i;
        if (seen) done[k] = 1;
        for (const q of [o, o + 1, o - n, o - n + 1]) { under[q] = bare; if (seen && raw[q] > bare + 2.2) px[q] = bare; } // for the trees: under a dense one nobody saw it, but it goes on there
      }
    }
    await this.#woods(land);
  }

  /** A lake or a river is no ground: what falls in sinks, or swims. The maps know where they are, and as long as the picture stays just as high they go on from there, up to a bank or a pier. land.sea: how high the water stands, land.wet: where it is. */
  async #waters(land) {
    const { raw, x: x0, z: z0, half } = land, { under } = this, n = SIZES.grid, W = 128, k = n / W, step = 2 * half / W, e = under && this.world.toEarth(this.#out(_v.set(x0, 0, z0))), kx = e && 111320 * Math.cos(e.lat * Math.PI / 180), on = new Uint8Array(W * W), high = (o) => { const i = o % W, j = (o - i) / W; return raw[(n - 1 - (j + 0.5) * k) * n + (i + 0.5) * k] - 5000; }, level = [];
    if (!e) return;
    for (let o = 0; o < on.length; o++) {
      if (o % W === 0) { const r = rest(); if (r) await r; }
      const i = o % W, j = (o - i) / W, h = high(o);
      if (h > -5000 && under.wet(e.lat - ((j + 0.5) * step - half) / 110950, e.lon + ((i + 0.5) * step - half) / kx)) { on[o] = 1; level.push(h); }
    }
    const sea = level.length > 60 ? lift(level, 0.2) : null;
    if (sea === null) return;
    let edge = [...on.keys()].filter((o) => on[o]);
    for (let far = 0; far < 10 && edge.length; far++) edge = edge.flatMap((o) => { const i = o % W; return [i > 0 ? o - 1 : -1, i < W - 1 ? o + 1 : -1, o - W, o + W].filter((q) => q >= 0 && q < W * W && !on[q] && Math.abs(high(q) - sea) < 0.3 && (on[q] = 1)); });
    land.sea = sea;
    land.wet = new Uint8Array(n * n);
    for (let j = 0; j < n; j++) { const r = rest(); if (r) await r; for (let i = 0, a = (n - 1 - j) * n, b = Math.floor(j / k) * W; i < n; i++) if (on[b + Math.floor(i / k)] && Math.abs(raw[a + i] - 5000 - sea) < 0.7) land.wet[a + i] = 1; }
  }

  /** Under trees far from any house the maps know how high the ground is, and Google's picture lies higher or lower than that everywhere by the same (under.js). */
  async #woods(land) {
    const { px, raw, bare, house, x: x0, z: z0, half } = land, n = SIZES.grid, M = n / 2, w = this.#wooded2?.trees === this.town.known(x0, z0, half) && this.#wooded2.frame === this.#frames && this.#wooded2.x === x0 && this.#wooded2.z === z0 ? this.#wooded2 : await this.#crowned(raw, house, x0, z0, half);
    if (!w) return;
    this.#wooded2 = w;
    land.decks = w.decks;
    for (let k = 0; k < w.at.length; k++) {
      if (k % 20000 === 0) { const r = rest(); if (r) await r; }
      const i = w.at[k] % M, j = (w.at[k] - i) / M, g = w.ground[k];
      if (house[w.at[k]]) continue;
      for (let c = 0; c < 4; c++) {
        const o = (n - 1 - 2 * j - (c >> 1)) * n + 2 * i + (c & 1), h = raw[o];
        if (bare[o] > 0) continue;
        bare[o] = h > 0 ? Math.min(g, h) : g;
        if (h > g + 2.2) px[o] = bare[o];
      }
    }
  }
  #wooded2 = null;

  /** Which half meters lie under trees, and how high the ground is there by the maps: { trees, x, z, at, ground }, or null if nobody knows. It stays the same as long as the place does. */
  async #crowned(raw, house, x0, z0, half) {
    const { trees } = this.town, wood = this.under && trees.length ? this.town.wood(x0, z0, 1.45 * half) : [];
    if (!wood.length) return null;
    const n = SIZES.grid, M = n / 2, cell = 2 * half / n, W = 65, step = 2 * half / (W - 1), e = this.world.toEarth(this.#out(_v.set(x0, 0, z0))), kx = 111320 * Math.cos(e.lat * Math.PI / 180), map = new Float32Array(W * W), off = [];
    for (let j = 0; j < W; j++) for (let i = 0; i < W; i++) map[j * W + i] = this.under.at(e.lat - (j * step - half) / 110950, e.lon + (i * step - half) / kx) ?? NaN;
    { const r = rest(); if (r) await r; }
    const high = (u, v) => { const a = Math.max(0, Math.min(W - 1.001, u / step)), b = Math.max(0, Math.min(W - 1.001, v / step)), i = Math.floor(a), j = Math.floor(b), p = a - i, q = b - j, o = j * W + i; return (map[o] * (1 - p) + map[o + 1] * p) * (1 - q) + (map[o + W] * (1 - p) + map[o + W + 1] * p) * q; }; // from the corner of the place
    for (let j = 6; j < n; j += 11) for (let i = 6; i < n; i += 11) { const h = raw[(n - 1 - j) * n + i]; if (h > 0 && !house[(j >> 1) * M + (i >> 1)]) off.push(h - 5000 - high((i + 0.5) * cell, (j + 0.5) * cell)); }
    const up = lift(off);
    if (up === null) return null;
    const under = new Uint8Array(M * M), at = [], ground = [], decks = new Map(), two = 2 * cell, col = (v) => Math.max(0, Math.min(M - 1, Math.floor(v / two)));
    const pixel = (x, z) => { const i = Math.floor((x - x0 + half) / cell), j = Math.floor((z - z0 + half) / cell); return i < 4 || j < 4 || i > n - 5 || j > n - 5 ? -1 : (n - 1 - j) * n + i; };
    for (const [k, t] of wood.entries()) {
      if (k % 60 === 0) { const r = rest(); if (r) await r; }
      const r = t.r + 5, x = t.x - x0 + half, z = t.z - z0 + half, street = x > 0 && z > 0 && x < 2 * half && z < 2 * half ? high(x, z) + up + 5000 : 0, top = street > 0 ? deck(raw, n, pixel, t, street) : null;
      if (top !== null) decks.set(t.x + ',' + t.z, top - street); // so much less of it is tree
      for (let j = col(z - r); j <= col(z + r); j++) for (let i = col(x - r); i <= col(x + r); i++) {
        const o = j * M + i, u = (i + 0.5) * two, v = (j + 0.5) * two;
        if (under[o] || (u - x) ** 2 + (v - z) ** 2 > r * r) continue;
        under[o] = 1;
        const h = top === null ? 0 : raw[(n - 1 - 2 * j) * n + 2 * i], g = top !== null && h > top - 1 ? top : high(u, v) + up + 5000; // beside the deck it goes down
        if (g > 0) { at.push(o); ground.push(g); }
      }
    }
    return { trees: this.town.known(x0, z0, half), frame: this.#frames, x: x0, z: z0, at: Int32Array.from(at), ground: Float32Array.from(ground), decks };
  }

  /** Where a road runs, the road is the ground: in the picture there are cars that melted into it and trees that hang over it, and whoever drives there would jump. paved(at, half, n, into): how high the roads are, NaN beside them, see roadway.js. */
  async #pave(land) {
    const n = SIZES.grid, y = await this.paved?.(this.#out(_v.set(land.x, 0, land.z)).clone(), HALF, n, this.group).catch(() => null);
    if (!y) return;
    const { px, house, bare } = land, M = n / 2, on = land.road = new Uint8Array(n * n);
    for (let j = 0; j < n; j++) for (let i = 0, a = (n - 1 - j) * n, b = j * n; i < n; i++) { const h = y[b + i] + 5000, was = px[a + i]; if (h === h) on[a + i] = 1; if (h === h && was > h - 0.7 && was < h + (house?.[(j >> 1) * M + (i >> 1)] ? 0.7 : 30)) px[a + i] = bare[a + i] = h; }
  }

  /** Tells the physics how high the ground is at one of the places. */
  #tellGround(g) {
    const { px, x, z, half, sea = null } = g.land, copy = px.slice(), wet = g.land.wet?.slice() ?? null;
    this.#mid ??= { x, z };
    this.worker.postMessage({ do: 'ground', px: copy, x, z, half, wet, sea, which: g.which, pads: [...this.built, ...this.aside.list.map((r) => r.item)].filter((b) => !b.home && !b.trees && !b.car).map((b) => ({ x: b.at[0], z: b.at[2], w: PLANS[b.kind].pad[0], d: PLANS[b.kind].pad[1], turn: b.turn, top: b.at[1] })) }, wet ? [copy.buffer, wet.buffer] : [copy.buffer]);
  }
  /** Something changed around a spot: all the places that reach there hear of it. */
  #changed(x, z, r) {
    const n = SIZES.grid, cell = 2 * HALF / n, col = (v) => Math.max(0, Math.min(n - 1, Math.floor(v / cell)));
    for (const g of this.#spanning(x, z, r)) { const i = col(x - r - g.x + HALF), j = col(z - r - g.z + HALF), w = col(x + r - g.x + HALF) - i + 1, h = col(z + r - g.z + HALF) - j + 1; this.#tellPiece({ i, j, w, h }, g, true); }
  }
  /** The lowest that Google's picture has within a few steps of a spot: the ground there, also under the eaves of a roof. */
  #lowest(x, z, r = 1.7) {
    const land = this.#on(x, z)?.land;
    if (!land) return null; // nobody knows it, or it was cleared away in the meantime
    const { raw, x: x0, z: z0, half } = land, n = SIZES.grid;
    let low = Infinity;
    for (const [u, v] of RING) { const i = Math.floor((x + r * u - x0 + half) / (2 * half) * n), j = Math.floor((z + r * v - z0 + half) / (2 * half) * n), h = i < 0 || j < 0 || i >= n || j >= n ? 0 : raw[(n - 1 - j) * n + i]; if (h > 0 && h < low) low = h; }
    return low < Infinity ? low - 5000 : null;
  }

  /** How high the bare ground is d meters outside the wall of a house whose floor lies at top. The laser scan knows it. Without one: what stands there may be a part of the house the lists do not know, or a tree, so it does not rise faster than a slope would, and right at the wall it is level: nothing may stick in it. open: as it is once the house breaks, else the ground goes right up to its walls. */
  #earth(x, z, d, top, home, open = true) {
    if (home.plan?.floor) return Math.min(d > 0 ? this.#lowest(x, z, 0.6) ?? Infinity : Infinity, top + below(home.plan.floor, x - home.x, z - home.z)[0]);
    const up = this.town.rise(home, x, z);
    if (up === null) return Math.min(this.#lowest(x, z, 1.7 + 0.3 * d) ?? top, top + 0.45 * Math.max(0, d - 0.9));
    return Math.min(this.#lowest(x, z, 0.6) ?? Infinity, top + up * (open ? Math.min(1, d / 1.5) : 1));
  }

  /** The houses right next to one that are still whole. */
  #next2(home) { return this.town.near(home.x, home.z, home.r + 5).map((o) => o.home).filter((o) => o !== home && !this.#lots.has(o.id)); }

  /** Inside an open house only its own floor counts, not Google's roof, and around it not what Google's walls stand off the line. bared: for a bridge, only what the pictures of the ground need to know. lands: the ground at some of the places, or at all of them that reach there. fresh: the picture there is another one now. */
  async #level(lot, bared = false, lands = this.#spanning(lot.home.x, lot.home.z, lot.home.r + 16).map((g) => g.land), fresh = true) {
    const { home, top } = lot, { out, plan } = home, deep = plan?.floor, n = SIZES.grid, cell = 2 * HALF / n, rim = 3.2, X = out.map((p) => p[0]), Z = out.map((p) => p[1]), col = (v) => Math.floor(v / cell), mid = (i) => (i + 0.5) * cell, pause = async () => { const r = rest(); if (r) await r; };
    const all = lands.map((l) => [l, Math.round((l.x - HALF) / cell), Math.round((l.z - HALF) / cell)]), each = (i, j, f) => { for (const [l, a, b] of all) if (i >= a && j >= b && i < a + n && j < b + n) f(l, (n - 1 - j + b) * n + i - a); }; // all places lie on the same squares, see #site: what is found out for one of them counts for the others
    if (!bared) { // along its walls
      if (fresh || !lot.rim) lot.rim = await this.#rimmed(lot, rim, cell);
      for (let q = 0; q < lot.rim.length; q += 5) {
        const [i, j, is, h, wet] = [lot.rim[q], lot.rim[q + 1], lot.rim[q + 2], lot.rim[q + 3], lot.rim[q + 4]];
        each(i, j, (l, o) => {
          if (l.px[o] <= 0) return;
          if (Math.abs(is - h) > 0.02) l.px[o] = is + 5000; else if (l.px[o] > top + 5000.02) l.px[o] = Math.min(l.px[o], h + 5000);
          if (wet) { l.sea ??= h; (l.wet ??= new Uint8Array(n * n))[o] = 1; }
        });
        if (q % 5120 === 0) await pause();
      }
    }
    for (let j = col(Math.min(...Z)); j <= col(Math.max(...Z)); j++) { // and inside
      const v = mid(j), cuts = [];
      out.forEach(([a, b], i) => { const [c, d] = out[(i + 1) % out.length]; if ((b > v) !== (d > v)) cuts.push(a + (c - a) * (v - b) / (d - b)); });
      cuts.sort((a, b) => a - b);
      for (let k = 1; k < cuts.length; k += 2) {
        const from = col(cuts[k - 1] + cell / 2), to = col(cuts[k] - cell / 2);
        if (!deep) { for (const [l, a, b] of all) if (j >= b && j < b + n && to >= a && from < a + n) { const o = (n - 1 - j + b) * n - a; l.px.fill(top + 5000, o + Math.max(from, a), o + Math.min(to, a + n - 1) + 1); } continue; }
        for (let i = from; i <= to; i++) {
          const [h, wet] = below(deep, mid(i) - home.x, v - home.z);
          each(i, j, (l, o) => {
            if (!bared) { const v = h + top + 5000, was = l.opened ??= new Uint8Array(n * n); l.px[o] = was[o] ? Math.min(l.px[o], v) : v; was[o] = 1; } // where two of them cross, the lower one is the ground until it falls, too
            if (wet && !bared) { l.sea ??= h + top; (l.wet ??= new Uint8Array(n * n))[o] = 1; }
            if (l.bare) l.bare[o] = h + top + 5000;
          });
          if (i % 32 === 0) await pause();
        }
      }
      if (j % 16 === 0) await pause();
    }
    if (bared) for (let j = col(Math.min(...Z) - 15); j <= col(Math.max(...Z) + 15); j++) for (let i = col(Math.min(...X) - 15); i <= col(Math.max(...X) + 15); i++) { // beside it one sees the ground, and what color it has
      let h = null;
      each(i, j, ({ bare }, o) => { if (bare && !(bare[o] > 0)) bare[o] = h ??= below(deep, mid(i) - home.x, mid(j) - home.z)[0] + top + 5000; });
      if (i % 64 === 0) await pause();
    }
    if (!bared) for (const { i, wall, at } of plan?.feet ?? []) { // every pier stands as deep as the deepest one, and nothing may push it up
      const { x: a, z: b, u: [c, d], l, r } = plan.rows[i], spots = wall ? Array.from({ length: Math.ceil(l + r) + 1 }, (_, k) => [a - d * (k - l), b + c * (k - l), 1.1]) : at.map(([p, q, s]) => [p, q, s + 0.35]);
      for (const [p, q, s] of spots) for (let j2 = col(home.z + q - s); j2 <= col(home.z + q + s); j2++) for (let i2 = col(home.x + p - s); i2 <= col(home.x + p + s); i2++) if (Math.hypot(mid(i2) - home.x - p, mid(j2) - home.z - q) < s) each(i2, j2, ({ px }, o) => { px[o] = Math.min(px[o], top + 5000); });
    }
  }
  /** How high it is along the walls of an open house: which square of the ground, how high with the steps and ramps, and without them, and is there water. */
  async #rimmed({ home, top }, rim, cell) {
    const { out, built = [], plan } = home, deep = plan?.floor, X = out.map((p) => p[0]), Z = out.map((p) => p[1]), col = (v) => Math.floor(v / cell), grid = [cell / 2, cell / 2, cell, cell], box = [col(Math.min(...X) - rim), col(Math.min(...Z) - rim), col(Math.max(...X) + rim), col(Math.max(...Z) + rim)], w = box[2] - box[0] + 1, next = new Uint8Array(w * (box[3] - box[1] + 1)), list = [], known = new Map(), all = [];
    for (const { out: p } of this.#next2(home)) { const x = p.map((q) => q[0]), z = p.map((q) => q[1]); cover(p, 1e-3, grid, [Math.max(box[0], col(Math.min(...x))), Math.max(box[1], col(Math.min(...z))), Math.min(box[2], col(Math.max(...x))), Math.min(box[3], col(Math.max(...z)))], (i, j) => { next[(j - box[1]) * w + i - box[0]] = 1; }); }
    fringe(out, rim, grid, box, (i, j, u, v, far) => { if (!next[(j - box[1]) * w + i - box[0]]) list.push(i, j, u, v, far); });
    for (let q = 0; q < list.length; q += 5) {
      if (q % 640 === 0) { const r = rest(); if (r) await r; }
      const u = list[q + 2], v = list[q + 3], key = square(list[q] >> 1, list[q + 1] >> 1), tight = !deep && list[q + 4] < TIGHT;
      let h = tight ? this.#earth(u, v, 0, top, home) : known.get(key); // the ground does not change within two feet
      if (h === undefined) known.set(key, h = this.#earth(u, v, list[q + 4], top, home));
      all.push(list[q], list[q + 1], built.length ? ramped(built, u, v, h) : h, h, deep && below(deep, u - home.x, v - home.z)[1] ? 1 : 0);
    }
    return all;
  }

  #aloft = -Infinity; // until when something is on its way that was thrown
  #loose = new Map(); // what left the drone already, and the physics does not have yet: number -> see thrown.js
  /** Does one of them hang in the air, because what it hits is not ready yet? */
  get hovers() { for (const s of this.#loose.values()) if (s.waits) return true; return false; }
  /** Is something still on its way? */
  get #awaits() { return this.clock + rested.s < this.#aloft; }

  /** Does the physics know the ground at a spot (in the frame of the smashing), and so far around it? */
  #known(p, room = 12) { // over the edge of a place the next one goes on
    const g = this.#on(p.x, p.z);
    return Boolean(g) && ((Math.abs(p.x - g.x) < g.half - room && Math.abs(p.z - g.z) < g.half - room) || (this.#mesh && room > 3 && CORNERS.every(([a, b]) => this.#on(p.x + a * room, p.z + b * room))));
  }
  /** Are there enough places for a whole part of town? Then they lie side by side like tiles, and what reaches over the edge of one takes the next one as well. With only a few each of them has to hold all of what happens there. */
  get #mesh() { return this.#most > 8; }
  /** How high it is at a spot. what: 'px' what counts as ground, 'raw' as in the picture, 'bare' without trees and houses. l: the ground at the place that is asked first. Null where nobody knows. */
  #high(what, x, z, l = null) {
    if (!l || Math.abs(x - l.x) >= l.half || Math.abs(z - l.z) >= l.half) l = this.#on(x, z)?.land;
    const n = SIZES.grid, h = l?.[what]?.[(n - 1 - Math.floor((z - l.z + l.half) / (2 * l.half) * n)) * n + Math.floor((x - l.x + l.half) / (2 * l.half) * n)];
    return h > 0 ? h - 5000 : null;
  }
  // ------------------------------------------------ what one can do

  /** The next thing to build. It is shown where one looks. */
  pick(step = 1) { if (this.picking || step === 0) this.kind = KINDS[(KINDS.indexOf(this.kind) + step + KINDS.length) % KINDS.length]; this.picking = true; this.#cook(this.kind).then(() => this.#cook(KINDS[(KINDS.indexOf(this.kind) + step + KINDS.length) % KINDS.length])).catch(() => {}); return this.kind; }

  /** Never mind. */
  drop() { const was = this.picking; this.picking = false; return was; }

  /** Lets go of the ball on the cable. True if there was one. */
  cut() { if (!this.#hung) return false; this.worker.postMessage({ do: 'hang' }); this.#hung = 0; return true; }

  /** Finds where it would stand: level ground where one looks. ray: { eye, dir } in the scene. */
  #look(ray, drone) {
    const { world } = this, now = performance.now(), plan = PLANS[this.kind];
    if (!plan) { this.site = null; return; }
    if (!this.anchored) { const at = world.hit(ray.eye, ray.dir, 900) ?? this.#ahead(ray.dir, drone); if (!at) return; this.#anchor(at); }
    const eye = this.#in(ray.eye).toArray(), dir = ray.dir.clone().applyQuaternion(_q.setFromRotationMatrix(_inv)).toArray(), g = this.ground;
    let far = g?.meet(eye, dir, 900) ?? null;
    const at = far !== null && [0, 1, 2].map((k) => eye[k] + dir[k] * far), good = at && g.holds(at[0], at[2], 20);
    if (!this.#taking && now > this.#nextTake && (!good || this.light.version !== this.#seen)) { // a new picture of the ground: somewhere else, or because more of it is loaded now
      this.#nextTake = now + 350;
      this.#seen = this.light.version;
      const p = good ? _v.fromArray(at) : world.hit(ray.eye, ray.dir, 900) ?? this.#ahead(ray.dir, drone);
      if (p) this.#taking = this.terrain.take(this.group.matrixWorld, (good ? p : this.#in(p)).toArray(), 110, 440).then((t) => { this.ground = t; }, () => {}).finally(() => { this.#taking = null; });
    }
    if (!at) return;
    const key = at.map((v) => Math.round(v * 8)).join() + this.kind;
    if (g === this.#lastGround && key === this.#lastKey) return;
    if (this.site?.moved && now < this.#nextLook) return; // searching around takes longer
    this.#nextLook = now + 90;
    this.#lastGround = g;
    this.#lastKey = key;
    this.site = g.spot(plan.pad, at, this.#in(drone.pos).toArray(), this.own.map((b) => ({ x: b.at[0], z: b.at[2], half: b.size })));
    if (this.site) this.site.kind = this.kind;
  }

  /** For the first building: level ground ahead of the drone, in plain sight and not on a roof if there is any. */
  async #open(ray, drone) {
    const at = this.#ahead(ray.dir, drone), plan = PLANS[this.kind];
    if (!at) return null;
    this.#anchor(at);
    const up = Math.max(0, drone.pos.y - at.y), far = Math.max(45, Math.min(150, 2.1 * up)), eye = this.#in(drone.pos).toArray(), way = this.#in(at).sub(_v.fromArray(eye)).setY(0).normalize(), tall = (await this.#cook(this.kind)).tall;
    const g = await this.terrain.take(this.group.matrixWorld, [eye[0] + way.x * far, this.#in(at).y, eye[2] + way.z * far], 110, 440);
    this.ground = g;
    let best = null;
    for (let d = far * 0.6; d < far * 1.7; d += 5) for (const side of [0, -7, 7, -14, 14, -21, 21]) {
      const x = eye[0] + way.x * d - way.z * side, z = eye[2] + way.z * d + way.x * side, y = g.at(x, z), s = y > -1e5 && g.spot(plan.pad, [x, y, z], eye, [], 0);
      if (!s) continue;
      const hidden = [0.1, 0.6].some((k) => { const to = [s.at[0] - eye[0], s.at[1] + 1 + k * tall - eye[1], s.at[2] - eye[2]], l = Math.hypot(...to); return g.meet(eye, to.map((v) => v / l), l - 4) !== null; });
      const bad = Math.abs(d - far) * 0.25 + Math.abs(side) * 0.4 + 1.5 * (s.at[1] - s.low) + 1.2 * s.at[1] + (hidden ? 60 : 0);
      if (!best || bad < best.bad) best = { ...s, bad };
    }
    return best && { ...best, kind: this.kind };
  }

  // ------------------------------------------------ the trees

  /** Has real trees planted around a house, in place of Google's waxy ones, before anything flies: so nothing changes at the moment of the hit. at: a spot of the scene there. */
  #forest(home, at) {
    const { town } = this, spot = this.#in(at).clone(), known = town.known(spot.x, spot.z, REACH), tried = this.#tried.get(home.id);
    if (this.#row.home !== home && !this.#still) this.#row = { home, done: false, at: 0 }; // and the houses around it
    if (this.#still || this.#planting || !this.blocks.goods.ready || !town.trees.length || tried === known || this.built.some((b) => b.trees && Math.hypot(b.at[0] - home.x, b.at[2] - home.z) < 15)) return;
    this.#planting = this.#plant(home, spot).then((done) => { if (done) this.#tried.set(home.id, known); }).catch((err) => { console.warn('No trees:', err.message); }).finally(() => { this.#planting = null; });
  }

  /** Has real trees planted wherever a row of bombs comes down: Google's would just stand there afterward. spots: [x, z] each. */
  async #strip(aim, spots) {
    const { town } = this;
    await this.#lots3(spots, aim.y, BLAST + 3);
    await this.#planting;
    const ours = this.built.flatMap((b) => b.trees ?? []), wax = town.wood(aim.x, aim.z, REACH).some((t) => !this.#swims(t.x, t.z) && spots.some(([x, z]) => Math.hypot(t.x - x, t.z - z) < t.r + BLAST) && !ours.some((o) => Math.hypot(o.x - t.x, o.z - t.z) < 2));
    if (!wax || this.#planting || !this.on || !this.blocks.goods.ready) return;
    const e = this.world.toEarth(this.#out(_v.copy(aim)).clone()), place = town.clearing(e.lat, e.lon);
    await (this.#planting = this.#plant(place, aim.clone(), spots).catch((err) => { console.warn('No trees:', err.message); }).finally(() => { this.#planting = null; }));
  }

  /** Has the ground measured that far around a spot, unless that is known. */
  async #reach(at, reach, gone) {
    const knows = () => this.#known(at, reach + 6), fresh = () => { const g = knows() && this.#on(at.x, at.z); return g && g.land.homes === this.town.known(g.x, g.z, HALF); }; // else it was measured before anybody knew what stands there
    if (fresh()) return true;
    await this.#load(at);
    if (gone()) return false;
    const g = knows() ? this.#on(at.x, at.z) : null;
    if (g && !fresh()) await this.#survey(g); else if (!g) await this.#go(at.clone(), 2600, reach + 6);
    return !gone() && this.#known(at, 20);
  }
  /** The work for that. The long parts of it run beside everything else, only what changes the place waits in the line. True when it is done, or there is nothing to do. spots: only close to these. */
  async #plant(home, at, spots = null) {
    const { gap, town, things } = this, run = this.#run, reach = this.fine || spots ? REACH : 0.75 * REACH, most = this.fine ? TREES : TREES / 2, gone = () => !this.on || !this.#runs(run) || this.film, turn = (work) => this.#inLine(() => (gone() ? null : work()), spots ? 0 : 2);
    if (!(await this.#reach(at, reach, gone))) return false;
    town.put(home);
    const { land } = this.#on(at.x, at.z), pick = (what) => (x, z) => this.#high(what, x, z, land);
    const near = town.near(home.x, home.z, reach + 14).map((o) => o.home);
    for (const h of near) if (!h.busy && !this.#lots.has(h.id)) await this.#align(h); // or a piece of their walls counts as a tree
    const own = Boolean(this.world.open), here = { raw: pick('raw'), bare: pick('bare'), own }, wood = await lined(town.wood(home.x, home.z, reach + 14).filter((t) => !this.#swims(t.x, t.z)).map((t) => { const less = this.#on(t.x, t.z)?.land.decks?.get(t.x + ',' + t.z); return less ? { ...t, h: Math.max(2, t.h - less), base: Math.max(0, t.base - less) } : t; }), home.x, home.z, here), had = this.built.flatMap((b) => b.trees ?? []);
    here.house = await footprints(land, near.map((h) => h.out), wood);
    const first = spots ? wood.filter((t) => !had.some((o) => Math.hypot(o.x - t.x, o.z - t.z) < 2)).map((t) => ({ ...t, far: Math.min(...spots.map(([x, z]) => Math.hypot(t.x - x, t.z - z))) - t.r })).sort((a, b) => a.far - b.far) : wood;
    const me = this.#in(this.#eye).clone(), ground = pick('px');
    let list = (await plant(first, { ...here, reach: spots ? BLAST : reach, most })).filter((t) => !had.some((o) => Math.hypot(o.x - t.x, o.z - t.z) < 1.5) && !(Math.hypot(me.x - t.x, me.z - t.z) < t.r + 1.5 && me.y > t.y + 0.1 * t.h && me.y < t.y + t.h + 1.5)); // none right where the drone is
    if (gone() || !list.length) return !gone();
    let others, columns, cells;
    const cut = async () => {
      others = wood.filter((t) => !list.some((o) => Math.hypot(o.x - t.x, o.z - t.z) < 2) && !had.some((o) => Math.hypot(o.x - t.x, o.z - t.z) < 2)); // those that stay Google's
      here.foreign = between2(list, others);
      here.most = (x, z) => list.reduce((m, t) => (Math.hypot(t.x - x, t.z - z) < t.r + RIM + 1 ? Math.max(m, t.y + t.h) : m), -Infinity) + 4;
      columns = await holes(gap.rounds(list, RIM), here);
      cells = Array.from({ length: columns.length / 4 }, (_, k) => gap.spot(columns, k).map((v) => v - 0.5));
    };
    await cut();
    const all = list.length, open = ({ x, z }) => cells.some(([u, v]) => x > u - 0.02 && x < u + 1.02 && z > v - 0.02 && z < v + 1.02);
    list = list.filter((t) => Math.abs((ground(t.x, t.z) ?? t.y) - t.y) < 0.6 || open(t)); // one beside a deck may lie on the deck in the lists. Nothing opens there, and it would stand inside of it
    if (!list.length) return true;
    if (list.length < all) await cut();
    const y0 = here.bare(home.x, home.z) ?? list.map((t) => t.y).sort((a, b) => a - b)[list.length >> 1], kind = `trees/${++this.#groves}`, cooked = await this.#cook(kind, { trees: list.map((t) => ({ ...t, x: t.x - home.x, y: t.y - y0, z: t.z - home.z })) });
    if (gone() || !this.#known(at, 20)) return false;
    this.#hollow();
    const net = await bed(cells, own ? { ...here, bare: (x, z) => { const y = here.bare(x, z); return y === null ? null : y - 0.4; } } : here, 14), like = home.plan === 0 ? [...town.homes.values()].filter((h) => h.b.scan?.p).sort((a, b) => Math.hypot(a.lat - home.lat, a.lon - home.lon) - Math.hypot(b.lat - home.lat, b.lon - home.lon))[0] ?? null : home, look = await floor(net.spots, home, list, reach, like); // a forest has no roof to compare the colors of the photo with
    return turn(async () => {
      if (!this.#known(at, 20)) return false;
      const g = new BufferGeometry(), m = net.spots.length;
      for (const [name, a, size] of [['position', net.position, 3], ['kind', new Float32Array(m), 1], ['yard', look?.yard ?? new Float32Array(3 * m), 3], ['cover', look?.cover ?? new Float32Array(2 * m), 2]]) g.setAttribute(name, new BufferAttribute(a, size));
      g.setIndex(net.index);
      g.computeVertexNormals();
      const mesh = new Mesh(g, this.#soilAt(home.x, home.z)), off = this.world.pin(this.#out(new Vector3(home.x, y0, home.z)), reach + 8), item = { kind, trees: list, from: cooked.from, columns, cells, lows: Float32Array.from(cells, ([x, z]) => here.bare(x + 0.5, z + 0.5) ?? list.reduce((a, t) => (Math.hypot(t.x - x, t.z - z) < Math.hypot(a.x - x, a.z - z) ? t : a)).y), fade: 0, home: null, at: [home.x, y0, home.z], low: y0 - 1, turn: 0, size: reach, tall: cooked.tall, mesh, unpin: off };
      const edges = own ? [] : rim(cells, here, (x, z) => { const near = here.house.is(x, z, 0.8) ? [] : others.filter((t) => Math.hypot(t.x - x, t.z - z) < t.r + 2.5); return !near.length || (here.raw(x, z) ?? 0) > Math.max(...near.map((t) => t.y + t.h)) + 2.5; }); // what is higher than the trees there is a wall
      mesh.receiveShadow = true;
      things.add(mesh);
      this.built.push(item);
      this.#below(g, item.at[0], item.at[2], reach + 16);
      this.#colored(this.#on(at.x, at.z)); // that is where they have their colors from
      const no = await this.#stand(item, Boolean(spots));
      if (no || gone() || !this.built.includes(item)) { if (this.built.includes(item)) { this.built = this.built.filter((b) => b !== item); this.#free(item); } return Boolean(no); }
      const dyes = this.dyes.take(edges.flatMap(({ at: [a, b, c, d], out: [u, v] }) => [a + 1.6 * u, b + 1.6 * v, c + 1.6 * u, d + 1.6 * v]));
      edges.forEach((e, i) => { e.dye = [dyes[2 * i], dyes[2 * i + 1]]; });
      item.rim = edges;
      for (const p of this.#spanning(home.x, home.z, reach + 8)) this.#sink(item, p.land);
      this.#firm();
      this.#changed(home.x, home.z, reach + 8);
      return true;
    });
  }

  // ------------------------------------------------ parking lots

  /** Has the cars on the lots around a spot of the frame replaced by some that are made of parts, before anything flies: Google's have melted into the ground there. Null when there is nothing to do. */
  #lot(p, reach = 26) {
    if (this.#parking || this.#still || this.film || !this.valet?.open) return null;
    const next = this.town.yards(p.x, p.z, reach).find((l) => !this.#passed.has(l.id));
    if (!next) return null;
    return this.#parking = this.#park(next, p.y).then((done) => { if (done) this.#passed.add(next.id); }).catch((err) => { this.#passed.add(next.id); console.warn('No cars there:', err.message); }).finally(() => { this.#parking = null; });
  }

  /** All of them that something is about to come down on. spots: [x, z] each. */
  async #lots3(spots, y, reach) { for (const [x, z] of spots) for (let k = 0; k < 8; k++) { if (this.#parking) await this.#parking; const next = this.#lot({ x, y, z }, reach); if (!next) break; await next; } }

  /** The work for that, beside everything else. True when it is done, or there is nothing to do. */
  async #park(lot, y) {
    const run = this.#run, gone = () => !this.on || !this.#runs(run) || this.film || !this.valet?.open, turn = (work) => this.#inLine(() => (gone() ? null : work()), 2), at = new Vector3(lot.mid[0], y, lot.mid[1]);
    if (!(await this.#reach(at, 18, gone))) return false;
    const { gap } = this, place = this.#on(at.x, at.z), land = place?.land, there = () => this.#grounds.includes(place) && place.land === land;
    if (!land) return false;
    const n = SIZES.grid, M = n / 2, cell = 2 * land.half / n, spot = (x, z) => { const i = Math.floor((x - land.x + land.half) / cell), j = Math.floor((z - land.z + land.half) / cell); return i < 0 || j < 0 || i >= n || j >= n ? -1 : (n - 1 - j) * n + i; };
    const raw = (x, z) => { const o = spot(x, z), h = o < 0 ? 0 : land.raw[o]; return h > 0 ? h - 5000 : null; }, house = (x, z) => { const i = Math.floor((x - land.x + land.half) / cell) >> 1, j = Math.floor((z - land.z + land.half) / cell) >> 1; return i >= 0 && j >= 0 && i < M && j < M && land.house?.[j * M + i] > 0; };
    const had = [...this.#parks.flatMap((p) => p.spots), ...this.built.flatMap((b) => (b.trees ?? []).map((t) => [t.x, t.z]))], pits = this.pits.filter((p) => p.on), closed = (x, z) => house(x, z) || this.#road(x, z) || had.some(([a, b]) => Math.hypot(a - x, b - z) < 2.2) || pits.some((p) => p.far(x, z) < 1.3);
    const found = await parked(lot, raw, closed);
    if (gone() || !there()) return false;
    if (!found) return true;
    const { cars, ground, over, rest: left, tall } = found, high = Math.max(...cars.map((c) => c.y)), low = Math.min(...cars.map((c) => c.y)), [x0, z0, x1, z1] = lot.box, floor = { x0, z0, n: Math.ceil((x1 - x0) / 0.5), m: Math.ceil((z1 - z0) / 0.5) };
    floor.y = new Float32Array(floor.n * floor.m); // how high all of it is, 5000 added, and 0 beside it
    for (let j = 0; j < floor.m; j++) { for (let i = 0; i < floor.n; i++) { const a = x0 + (i + 0.5) / 2, b = z0 + (j + 0.5) / 2; if (within(lot.ring, a, b)) floor.y[j * floor.n + i] = ground(a, b) + 5000; } const r = rest(2); if (r) await r; }
    const color = await this.#colors(place);
    if (gone() || !there()) return false;
    const ways = [[0.9, 0], [-0.9, 0], [0, 0.9], [0, -0.9]], plain = await tarmac([x0 - 6, z0 - 6, x1 + 6, z1 + 6], color, (a, b) => within(lot.ring, a, b) && Math.abs(over(a, b)) < 0.12 && ways.every(([u, v]) => over(a + u, b + v) < 0.25) && !closed(a, b)) ?? (() => [0.09, 0.09, 0.09]);
    if (gone() || !there()) return false;
    this.#hollow();
    const under = gap.rounds([...cars, ...left].flatMap(({ at: [x, z], n: v }) => [-1.7, 0, 1.7].map((s) => ({ x: x + v[0] * s, z: z + v[1] * s, r: 1.1 }))), 1.3), columns = [];
    for (const c of under) if (!house(c.x, c.z) && !tall(c.x, c.z)) { const g = ground(c.x, c.z); columns.push(c.i, c.k, 255, Math.min(g, raw(c.x, c.z) ?? g) - 0.6); } // under every car and around it: where the lump ends flat, it still has its color
    const cells = Array.from({ length: columns.length / 4 }, (_, k) => gap.spot(columns, k).map((v) => v - 0.5)), lows = Float32Array.from(cells, ([x, z]) => ground(x + 0.5, z + 0.5)), net = await bed(cells, { raw, bare: ground });
    const slowly = async () => { const r = rest(); if (r) await r; return !gone() && there(); };
    return turn(async () => {
      if (!there()) return false;
      const m = net.spots.length, g = new BufferGeometry(), own = new Set(cells.map(([x, z]) => `${x},${z}`)), item = { id: lot.id, x: lot.mid[0], z: lot.mid[1], r: 42, y: low, top: high + 3.1, spots: cars.map((c) => c.at), columns, cells, lows, floor, fade: 0, cars: [] };
      const tar = new Float32Array(3 * m);
      for (let i = 0; i < m; i++) tar.set(plain(net.position[3 * i], net.position[3 * i + 2]), 3 * i);
      for (const [name, a, size] of [['position', net.position, 3], ['kind', new Float32Array(m).fill(LOT), 1], ['yard', tar, 3], ['cover', Float32Array.from({ length: 2 * m }, (_, i) => (i % 2 ? 0 : 1)), 2]]) g.setAttribute(name, new BufferAttribute(a, size));
      g.setIndex(net.index);
      g.computeVertexNormals();
      item.mesh = new Mesh(g, this.#soilAt(item.x, item.z));
      item.mesh.receiveShadow = true;
      const all = lines(cars, (x, z) => own.has(`${Math.floor(x)},${Math.floor(z)}`)), l = new BufferGeometry();
      l.setAttribute('position', new BufferAttribute(Float32Array.from(all.flatMap((q) => q.flatMap(([x, z]) => [x, ground(x, z) - 0.03, z]))), 3));
      l.setAttribute('normal', new BufferAttribute(Float32Array.from({ length: 12 * all.length }, (_, i) => (i % 3 === 1 ? 1 : 0)), 3));
      l.setIndex(all.flatMap((_, k) => [4 * k, 4 * k + 2, 4 * k + 1, 4 * k, 4 * k + 3, 4 * k + 2]));
      const white = new Mesh(l, this.white);
      white.receiveShadow = true;
      item.mesh.add(white);
      if (!(await slowly())) return false;
      const far = (p) => Math.hypot(p.x - at.x, p.z - at.z);
      while (this.#parks.length && (this.#parks.length > 11 || this.valet.room < cars.length)) this.#vacate(this.#parks.reduce((a, p) => (far(p) > far(a) ? p : a))); // the farthest one makes room
      item.unpin = this.world.pin(this.#out(new Vector3(item.x, low, item.z)), 50);
      const lost = this.#lost.get(lot.id) ?? [], here = cars.map((c) => !lost.some(([x, z]) => Math.hypot(c.at[0] - x, c.at[1] - z) < 1.6)), ids = this.valet.park(cars.map((c, k) => here[k] && this.#stands2(c, paint([1.5, -0.2, -1.6].map((s) => color(c.x + Math.sin(c.h) * s, c.z - Math.cos(c.h) * s)), plain(c.x, c.z), c.seed))).filter(Boolean));
      item.cars = here.map((is) => (is && ids.length ? ids.shift() : -1)); // where one was wrecked before, the stall stays empty
      this.things.add(item.mesh);
      this.#parks.push(item);
      const far2 = Math.hypot(x1 - x0, z1 - z0) / 2 + 8;
      for (const p of this.#spanning(item.x, item.z, far2)) this.#flatten(item, p.land);
      if (await slowly()) this.#changed(item.x, item.z, far2);
      return true;
    });
  }

  /** How a car of lots.js stands in the scene. tint: its color. */
  #stands2({ x, y, z, h, up, lean, kind }, tint) {
    const ahead = new Vector3(Math.sin(h), Math.tan(up), -Math.cos(h)).normalize(), left = new Vector3(-Math.cos(h), lean, -Math.sin(h)), q = new Quaternion();
    left.addScaledVector(ahead, -left.dot(ahead)).normalize();
    q.setFromRotationMatrix(new Matrix4().makeBasis(left, new Vector3().crossVectors(ahead, left), ahead));
    return { at: this.#out(new Vector3(x, y - 0.04, z)).clone(), q: q.premultiply(this.turned.clone()), kind, paint: tint };
  }

  /** What color Google's picture has at a spot of the frame, seen from above and without its light: a function of x, z that gives [r, g, b], linear, or null. */
  async #colors(g) {
    const { land } = g;
    if (this.#unlit?.land === land) return this.#unlit.color;
    const { x, z, half } = land, n = 512, px = new Uint16Array(4 * n * n), t = this.terrain.colors(this.group.matrixWorld, [x, g.y, z], half, n, this.light, null, 3);
    try { await readback(this.renderer, t, px); } finally { t.dispose(); }
    const color = (u, v) => {
      const i = Math.floor((u - x + half) / (2 * half) * n), j = Math.floor((1 - (v - z + half) / (2 * half)) * n), o = 4 * (j * n + i);
      if (i < 0 || j < 0 || i >= n || j >= n) return null;
      const [r, g, b, a] = [0, 1, 2, 3].map((k) => DataUtils.fromHalfFloat(px[o + k]));
      return a > 0.5 ? [r / a, g / a, b / a] : null;
    };
    this.#unlit = { land, color };
    return color;
  }

  /** Takes Google's cars out of the picture there, as far as they have faded. */
  #clear2(p) { this.gap.column(p.columns, p.y - 12, p.top, Math.round(255 * p.fade)); }

  /** Where they stood is flat ground now, and one knows how high the rest of the lot is. land: the ground at one of the places. */
  #flatten({ cells, lows, floor: f }, land) {
    const { px, bare, house, x, z, half } = land, n = SIZES.grid, cell = 2 * half / n;
    for (let j = Math.max(0, Math.ceil((f.z0 - z + half) / cell)); j < Math.min(n, (f.z0 + f.m / 2 - z + half) / cell); j++) for (let i = Math.max(0, Math.ceil((f.x0 - x + half) / cell)); i < Math.min(n, (f.x0 + f.n / 2 - x + half) / cell); i++) {
      const a = Math.floor(2 * (x - half + (i + 0.5) * cell - f.x0)), b = Math.floor(2 * (z - half + (j + 0.5) * cell - f.z0)), h = a < 0 || b < 0 || a >= f.n || b >= f.m ? 0 : f.y[b * f.n + a], o = (n - 1 - j) * n + i;
      if (h > 0 && bare && !(bare[o] > 0) && !house?.[(j >> 1) * (n / 2) + (i >> 1)]) bare[o] = h;
    }
    for (const [k, [u, v]] of cells.entries()) for (let b = cell / 2; b < 1; b += cell) for (let a = cell / 2; a < 1; a += cell) {
      const i = Math.floor((u + a - x + half) / cell), j = Math.floor((v + b - z + half) / cell), o = (n - 1 - j) * n + i;
      if (i < 0 || j < 0 || i >= n || j >= n) continue;
      px[o] = Math.min(px[o] || Infinity, lows[k] + 5000);
      if (bare) bare[o] = lows[k] + 5000;
    }
  }

  /** Google's cars are back there. */
  #vacate(p) {
    const left = new Set(this.valet?.still(p.cars)), lost = p.spots.filter((_, k) => !left.has(p.cars[k]));
    if (lost.length) this.#lost.set(p.id, lost);
    this.#parks = this.#parks.filter((x) => x !== p);
    this.#passed.delete(p.id);
    this.valet?.unpark(p.cars);
    this.#free(p);
    this.#shut(p.columns);
  }

  /** How far away the ground is that is ours because something of Google's was cut out there, along a ray in the frame. Infinity: it does not meet any. */
  #ours(o, d) {
    let far = Infinity;
    if (d.y > -0.01) return far;
    for (const p of this.#parks) {
      let t = (p.y - o.y) / d.y;
      const { mesh: { geometry: { attributes: { position: { array: P } } } } } = p;
      for (let k = 0, h = p.y; k < 3; k++) { // on a slope it is somewhere else than thought at first
        const x = o.x + d.x * t, z = o.z + d.z * t;
        let near = Infinity;
        for (let i = 0; i < P.length; i += 3) { const e = (P[i] - x) ** 2 + (P[i + 2] - z) ** 2; if (e < near) { near = e; h = P[i + 1]; } }
        if (near > (k ? 1.1 : 900)) { t = Infinity; break; }
        t = (h - o.y) / d.y;
      }
      if (t > 0 && t < far) far = t;
    }
    return far;
  }

  /** Where a hole in Google's trees ends one would look under them, and there is nothing: so there stands a wall of leaves. Where the next hole begins there is none. One grove at a time. */
  #hedge() {
    const { gap } = this, all = [...this.built, ...this.aside.list.map((r) => r.item)].filter((b) => b.rim?.length && b.fade === 1), b = all[this.#trims++ % Math.max(1, all.length)];
    if (!b || b.trimmed === gap.version) return;
    b.trimmed = gap.version;
    const edges = b.rim.filter((e) => !gap.at(this.#out(_v.set(e.x, e.low + 1.5, e.z))));
    if (edges.length === (b.hedged ?? 0)) return;
    b.hedged = edges.length;
    for (const m of [...b.mesh.children]) { b.mesh.remove(m); m.geometry.dispose(); }
    if (!edges.length) return;
    const { position, leaf, index } = hedge(edges), g = new BufferGeometry().setAttribute('position', new BufferAttribute(position, 3)).setAttribute('leaf', new BufferAttribute(leaf, 2)), m = new Mesh(g, this.leaves);
    g.setIndex(index);
    g.computeVertexNormals();
    m.receiveShadow = true;
    b.mesh.add(m);
    m.updateMatrixWorld(true); // nobody else does that for what comes in later, see still.js
  }
  #trims = 0;

  /** Where the wax is gone, things fall down to the ground. lows: how high that was when it was planted, for where nobody knows it anymore. land: the ground at one of the places. */
  #sink({ cells, lows }, land) {
    const { px, bare, x, z, half } = land, n = SIZES.grid, cell = 2 * half / n, col = (v, m) => Math.floor((v - m + half) / cell);
    for (const [k, [u, v]] of cells.entries()) {
      const low = lows?.[k] > -4999 ? lows[k] + 5000 : 0;
      for (let b = cell / 2; b < 1; b += cell) for (let a = cell / 2; a < 1; a += cell) { const i = col(u + a, x), j = col(v + b, z), o = (n - 1 - j) * n + i, h = bare[o] > 0 ? bare[o] : low; if (i >= 0 && j >= 0 && i < n && j < n && h > 0) px[o] = Math.min(px[o], h); }
    }
  }

  /** From now on there may be holes in Google's picture. There has to be room for them: what fell first, or was only looked at, goes for that. */
  #hollow(need = 24) {
    const { gap } = this;
    if (!gap.on) gap.start(this.group.matrixWorld);
    if (gap.room >= need) return;
    const eye = this.#in(this.#eye), far = (p) => Math.hypot(p.x - eye.x, p.z - eye.z); // without room nothing opens anymore: a house comes down, and its picture still stands there. So what is far away is given up, craters before houses
    for (const p of [...this.pits].sort((a, b) => far(b) - far(a))) { if (gap.room >= need || far(p) < 150) break; this.#fill(p); }
    for (let old; gap.room < need && (old = this.#spare2());) this.#forfeit(old);
  }

  /** What the ground is made of at a spot: every place has the colors that Google's ground has there. */
  #soilAt(x, z) { const g = this.#on(x, z); return g ? this.#soilOf(g) : this.soil; }
  #soilOf(g) { return g.soil ??= this.#soil(this.light, g.meadow = { meadow: { value: null }, meadowBox: { value: new Vector4() } }); }

  /** What color Google's trees and Google's ground have at one of the places: the graphics card looks at them from above, and ours get the same (goods.js, #soil). The trees keep theirs from the moment they are planted, see dyes.js. */
  #colored(g) {
    if (!g) return;
    const { x, y, z, half, land } = g, { crowns, crownBox } = this.blocks.goods.crowns, box = [x - half, z - half, 0.5 / half, 1];
    if (g.look?.land !== land) {
      const take = (n, bare) => this.terrain.colors(this.group.matrixWorld, [x, y, z], half, n, this.light, bare), look = { land, top: take(512), low: take(this.fine && !this.world.open ? 2048 : 1024, level(land, SIZES.grid)) };
      this.#soilOf(g);
      g.meadow.meadow.value = look.low.texture;
      g.meadow.meadowBox.value.set(...box);
      for (const t of [g.look?.top, g.look?.low]) t?.dispose();
      g.look = look;
    }
    crowns.value = g.look.top.texture;
    crownBox.value.set(...box);
  }
  /** Takes Google's picture away where our trees stand, at once or as far as `most` says (up to 255). */
  #unwax(b, most = 255) {
    this.gap.column(b.columns, b.at[1] - 12, b.at[1] + b.tall + 12, most);
    if (this.gap.flush()) { this.light.setHoles(true); if (most === 255) this.light.opened(); }
  }

  /** Google's picture of a tower is left out, and ours stands there instead (aerials.js). key: which one, at: its foot in the scene, r: so far around it, tall: in meters, at once: it was like that already. Gives false as long as that cannot be. */
  unveil(key, at, r, tall, atOnce = false) {
    if (this.#stumps.has(key)) return true;
    if (!this.on || this.failed || this.film) return false;
    if (!this.anchored) this.#anchor(at);
    const p = this.#in(at), { gap } = this;
    this.#hollow();
    if (!gap.holds(p.x, p.z, r + 3) || gap.room < 12) return false;
    const s = { columns: gap.rounds([{ x: p.x, z: p.z, r }], 0.4).flatMap((c) => [c.i, c.k, 255, -1e5]), low: p.y + 0.9, top: p.y + tall + 8, fade: atOnce ? 1 : 0, y: p.y };
    this.#stumps.set(key, s);
    for (const g of this.#spanning(p.x, p.z, r + 2)) this.#raze(s, g.land);
    this.#changed(p.x, p.z, r + 2);
    if (atOnce) { this.#cut(s); gap.flush(); this.light.setHoles(true); this.light.opened(); }
    return true;
  }
  /** Google's is back there. */
  veil(key) { const s = this.#stumps.get(key); if (!s || this.film) return; this.#stumps.delete(key); this.#shut(s.columns); for (const g of this.#grounds) g.seen = -1; }
  /** In the picture it is a block as high as the tower. For whatever falls there it is flat ground from now on. */
  #raze({ columns, y }, land) {
    const n = SIZES.grid, cell = 2 * land.half / n;
    for (let c = 0; c < columns.length; c += 4) for (let b = cell / 2; b < 1; b += cell) for (let a = cell / 2; a < 1; a += cell) {
      const i = Math.floor((columns[c] + a - land.x + land.half) / cell), j = Math.floor((columns[c + 1] + b - land.z + land.half) / cell), o = (n - 1 - j) * n + i;
      if (i < 0 || j < 0 || i >= n || j >= n) continue;
      for (const px of [land.px, land.raw, land.bare]) if (px) px[o] = Math.min(px[o] || Infinity, y + 5000);
    }
  }
  #cut(s) { this.gap.column(s.columns, s.low, s.top, Math.round(255 * s.fade)); }

  /** It goes grain by grain, and ours have been standing in it all the time. */
  #dissolve(dt) {
    const wax = (b) => { if (b.trees && b.fade < 1) { b.fade = Math.min(1, b.fade + dt / FADE); this.#unwax(b, Math.round(255 * b.fade)); } };
    for (const b of this.built) if (b.first !== undefined) wax(b);
    for (const { item } of this.aside.list) wax(item);
    for (const p of this.#parks) if (p.fade < 1) { p.fade = Math.min(1, p.fade + dt / FADE); this.#clear2(p); if (this.gap.flush()) { this.light.setHoles(true); if (p.fade === 1) this.light.opened(); } }
    for (const s of this.#stumps.values()) if (s.fade < 1) { s.fade = Math.min(1, s.fade + dt / FADE); this.#cut(s); if (this.gap.flush()) { this.light.setHoles(true); if (s.fade === 1) this.light.opened(); } }
    const blow = this.#blast;
    if (blow) { // it rolls through the street, and one house after the other becomes ours in its dust
      blow.r += BLOW * dt * (this.slow ? SLOW : this.pace * (1 - (1 - SLOW) * this.hold));
      const next = [...this.#fronts.values()].find((f) => f.since === Infinity && Math.hypot(f.home.x - blow.x, f.home.z - blow.z) - f.home.r < blow.r); // one per picture
      if (next) { next.since = this.clock; for (let q = 0; q < next.columns.length; q += 4 * 14) { const [x, z] = this.gap.spot(next.columns, q / 4); this.#puff(x, next.top + 0.3 + next.tall * Math.random() ** 1.5, z, 0.8 + 0.9 * Math.random(), { dust: 0.13, tone: 0.2, swell: 3 }, 0.6); } }
    }
    for (const f of this.#fronts.values()) if (f.since < Infinity && f.fade < 1) { f.fade = Math.min(1, f.fade + dt / FADE); this.#open2(f, Math.round(255 * f.fade)); if (this.gap.flush()) { this.light.setHoles(true); if (f.fade === 1) this.light.opened(); } }
  }

  /** The same in the replay, by its clock. */
  #unveil() {
    for (const p of this.pits) if (this.clock >= p.from && !p.on) { p.dig(true); this.#pit(p, true); if (!this.film.quiet) this.#earthy(p); }
    for (const f of this.#fronts.values()) { const most = Math.round(255 * Math.max(0, Math.min(1, (this.clock - f.since) / FADE))); if (most > f.open) { f.open = most; this.#open2(f, most); if (this.gap.flush()) { this.light.setHoles(true); if (most === 255) this.light.opened(); } } }
  }

  /** Which trees came down, and on what: the house one of them falls on has to stand there before it arrives. */
  #felled(pose) {
    const B = this.#base;
    for (const b of this.built) if (b.trees && b.first !== undefined) b.trees.forEach((t, k) => {
      const i = b.first + b.from[k] + 1, o = 8 * i, x = pose[o] - B[o], z = pose[o + 2] - B[o + 2], far = Math.hypot(x, z); // the second piece of the trunk
      if (!t.down && (pose[o + 3] > 0.75 || far + Math.abs(pose[o + 1] - B[o + 1]) > 0.9)) { t.down = true; this.#later ||= performance.now() + 70; if (this.hot && !t.lit) this.#boil(b, k, 0); }
      if (far < (t.leans ?? 0.2) || far > 6 || pose[o + 3] > 0.75) return;
      t.leans = 2 * far; // and once more when it leans further
      const h = this.#under(t, x / far, z / far);
      if (h && !this.#there(h.name)) this.#wake(h, new Vector3(h.x, pose[o + 1], h.z), false);
    });
  }

  /** These blow up in a moment. */
  #fuse(list) { if (list.length) this.worker.postMessage({ do: 'fuse', list, run: this.#run }); }

  /** An explosion takes the trees around it along. */
  #kindle([x, , z], reach) {
    const from = this.#boiled.findLast((s) => Math.hypot(s.x - x, s.z - z) < 1.5), away = from ? from.away + 1 : 0; // was that a tree itself?
    for (const b of this.built) {
      if (!b.trees || b.first === undefined) continue;
      for (const k of kindle(b.trees, x, z, reach, away)) this.#boil(b, k, away);
    }
  }

  /** One tree goes up in a moment: in the middle of its crown, or the branches would stay. */
  #boil(b, k, away) {
    const t = b.trees[k], P = this.newer, end = b.first + (b.from[k + 1] ?? b.n), [x, y, z] = [t.x, t.y + 0.55 * t.h, t.z];
    let best = -1, near = 0.6 * t.h + 2;
    for (let i = b.first + b.from[k]; i < end; i++) { const o = 8 * i, far = Math.hypot(P[o] - x, P[o + 1] - y, P[o + 2] - z); if (P[o + 3] <= 0.75 && far < near) { near = far; best = i; } }
    t.lit = true;
    if (best < 0) return;
    this.#fuse([{ i: best, ...sap(t) }]);
    this.#boiled.push({ x: t.x, z: t.z, away, t });
    if (this.#boiled.length > 300) this.#boiled.splice(0, 100);
  }
  #boiled = []; // where trees went up, and how many others went before them

  /** What is thrown blows up like this, or not at all. */
  #boom(arm) { return arm.boom ?? (this.hot && arm.tons ? shell(arm.mass) : undefined); }

  /** A building that lost some of itself goes up a moment later, once. */
  #gas() {
    const P = this.newer, B = this.#base;
    for (const b of this.built) {
      if (b.trees || b.car || b.blew || b.first === undefined || !b.n) continue;
      let n = 0, off = 0;
      for (let i = b.first; i < b.first + b.n; i += Math.ceil(b.n / (b.n > 4000 ? 600 : 150))) { const o = 8 * i; n++; if (P[o + 3] > 0.75 || Math.hypot(P[o] - B[o], P[o + 1] - B[o + 1], P[o + 2] - B[o + 2]) > 0.8) off++; }
      if (off < (b.shape?.oil ? 0.012 : b.n > 4000 ? 0.015 : 0.06) * n + (b.spared ?? 0)) continue; // a hundred pieces of a tower are a big hole, too
      const { home } = b, now = performance.now(), chain = home && now - (home.went ?? -1e9) < 6000 ? home.chain : 0;
      if (chain && Math.random() > 0.4 ** chain) { b.spared = off; continue; } // a large building has a dozen wings, and each one that goes takes fewer of the others along. The next bomb may
      b.blew = true;
      if (home) { home.chain = chain + 1; home.went = now; }
      if (b.shape?.oil) { this.#oil(b, 0); continue; }
      if (b.shape?.kind === 'canopy') { const all = station(); this.#fuse(spread(P, b.first, b.n, all.length).map((c, k) => ({ ...c, ...all[k] }))); this.#spills(b, all[0].in + 0.5); continue; }
      const { n: count, reach, out } = load(b.size ?? 8, b.tall ?? 6);
      this.#fuse(spread(P, b.first, b.n, count).map((c, k) => ({ ...c, reach, out, ...(k % 3 ? { tnt: Math.round((reach / 3.5) ** 3) } : {}) }))); // gas burns only here and there in a tower, the others are short and dark as in a real demolition
    }
  }

  /** A tank full of oil goes up, burns for minutes, and may take the ones next to it along. away: how many went before it. */
  #oil(b, away) {
    const P = this.newer, B = this.#base, { r, H } = b.shape, all = oil(r, H), low = [], first = this.clock + all[0].in;
    b.blew = true;
    b.away = away;
    for (let i = b.first; i < b.first + b.n; i++) if (B[8 * i + 1] < b.at[1] + 0.3 && P[8 * i + 3] <= 0.75) low.push(i); // what it stands on
    if (!low.length) return;
    let u = 0, v = 0;
    for (let i = b.first; i < b.first + b.n; i++) if (P[8 * i + 3] > 0.75 || Math.hypot(P[8 * i] - B[8 * i], P[8 * i + 2] - B[8 * i + 2]) > 0.8) { u += B[8 * i] - b.at[0]; v += B[8 * i + 2] - b.at[2]; } // to the side where it is open already
    const l = Math.hypot(u, v), a = l > r ? Math.atan2(v, u) : 2 * Math.PI * Math.random(), x = b.at[0] + 0.36 * r * Math.cos(a), z = b.at[2] + 0.36 * r * Math.sin(a), mid = low.reduce((p, i) => (Math.hypot(B[8 * i] - x, B[8 * i + 2] - z) < Math.hypot(B[8 * p] - x, B[8 * p + 2] - z) ? i : p));
    all[0].lift = [-7 * Math.cos(a), all[0].lift, -7 * Math.sin(a)]; // the roof comes down beside it, on the far side of the hole
    const near = low.filter((i) => i !== mid && Math.hypot(B[8 * i] - B[8 * mid], B[8 * i + 2] - B[8 * mid + 2]) < 6);
    this.#fuse(all.map((c, k) => ({ ...c, i: k === 0 ? mid : k === 1 ? near[0] ?? mid : low[Math.floor(Math.random() * low.length)] })));
    this.#pool(b, low, first);
    for (const { home } of this.town.near(b.at[0], b.at[2], b.shape.r + 34)) {
      const plan = home.b.farm > 1 || home.plan?.kind === 'tank' ? this.town.plan(home) : null, name = `${home.id}/0`;
      if (!plan?.oil || home === b.home || this.#lit.has(name) || this.#ruins.has(name) || this.built.some((o) => o.kind === name && o.blew)) continue;
      const wait = spreads(Math.hypot(home.x - b.at[0], home.z - b.at[2]) - r - plan.r, r, away);
      if (wait === null) continue;
      this.#lit.set(name, { at: this.clock + wait, away: away + 1 });
      if (this.#known(home, home.r + 4)) this.#wake({ home, part: 0, name }, new Vector3(home.x, b.at[1] + 0.5 * plan.H, home.z), false).then((up) => { if (!up) this.#lit.delete(name); });
    }
  }
  /** What is in a tank burns from now on. low: the pieces it stands on, first: when it begins, leak: where it ran out before. */
  #pool(b, low, first, leak = null) {
    const B = this.#base, { r, H } = b.shape;
    b.burns = true;
    const rings = Array.from({ length: 12 }, () => [-1, 1e9]), a0 = (i) => Math.atan2(B[8 * i + 2] - b.at[2], B[8 * i] - b.at[0]) / (2 * Math.PI) + 0.5;
    for (let i = b.first; i < b.first + b.n; i++) if (Math.abs(Math.hypot(B[8 * i] - b.at[0], B[8 * i + 2] - b.at[2]) - r) < 0.3) { const k = Math.min(11, Math.floor(12 * a0(i))), off = Math.abs(B[8 * i + 1] - b.at[1] - 0.45 * H); if (off < rings[k][1]) rings[k] = [i, off]; }
    const wall = rings.map(([i]) => i).filter((i) => i >= 0); // as long as it stands the oil burns up there, and not on the ground
    this.#stain({ p: [b.at[0], b.at[1] + 0.1, b.at[2]], r: 1.5 * r + 3, k: 0, full: 0.98, from: first + 0.3, long: 9 }); // it runs out, and burns there, too
    const oil = { wall, at: [...b.at], r, from: first };
    const wide = Math.min(3.6, 1.2 + 0.13 * r), long = () => 60 + 80 * Math.random();
    if (leak?.spill) { // it burns where it ran out to, and in the holes. With the roof still on there is no air in there for more
      const P = this.newer, { p: [x, y, z], r: R } = leak.spill, away = (i) => Math.hypot(P[8 * i] - x, P[8 * i + 2] - z), i = low.reduce((a, c) => (away(c) < away(a) ? c : a)), o = 8 * i;
      const lay = (u, h, v, size, late) => { const from = first + late; this.#pools.push({ i, from, until: from + long(), r: size, oil, up: 0, off: [u - P[o], h - P[o + 1], v - P[o + 2]] }); };
      for (let k = 0; k < 30; k++) { const a = 2 * Math.PI * Math.random(), d = 0.95 * R * Math.sqrt((k + Math.random()) / 30), u = x + d * Math.cos(a), v = z + d * Math.sin(a); if (Math.hypot(u - b.at[0], v - b.at[2]) > r + 0.8) lay(u, this.#floor(u, v, y + 1), v, wide, 1.2 * d / R); } // the flames run over it
      for (const { a, y: up, area } of leak.holes.slice(0, 5)) lay(b.at[0] + (r + 0.3) * Math.cos(a), b.at[1] + up, b.at[2] + (r + 0.3) * Math.sin(a), Math.min(wide, 0.6 * Math.sqrt(area)), 1 + Math.random());
      const lid = [];
      for (let k = b.first; k < b.first + b.n; k++) if (B[8 * k + 1] > b.at[1] + H - 0.2 && Math.hypot(B[8 * k] - b.at[0], B[8 * k + 2] - b.at[2]) < r - 0.6) lid.push(k);
      if (lid.filter((k) => P[8 * k + 3] < 0.75 && Math.hypot(P[8 * k] - B[8 * k], P[8 * k + 1] - B[8 * k + 1], P[8 * k + 2] - B[8 * k + 2]) < 1).length > 0.7 * lid.length) return;
    }
    for (let k = 0, many = Math.min(low.length, 14 + Math.round(1.6 * r)); k < many; k++) {
      const i = low[Math.floor((k + Math.random()) / many * low.length)], from = first + 0.15 + 0.7 * Math.random();
      this.#pools.push({ i, from, until: from + long(), r: wide, oil, up: Math.hypot(B[8 * i] - b.at[0], B[8 * i + 2] - b.at[2]) < r - 1 ? 0.55 * H : 0 });
    }
  }

  /** Where the tanks are that may go up together with this one: the middle of them, and how much room their smoke needs. */
  #farm(home) {
    const on = [home], gap = (a, b) => Math.hypot(a.x - b.x, a.z - b.z) - a.plan.r - b.plan.r;
    for (const h of on) for (const { home: o } of this.town.near(h.x, h.z, h.r + 40)) if (on.length < HOMES && !on.includes(o) && this.town.plan(o)?.oil && gap(h, o) < jump(h.plan.r)) on.push(o);
    const [x0, x1, z0, z1] = [[-1, 'x'], [1, 'x'], [-1, 'z'], [1, 'z']].map(([s, k]) => s * Math.max(...on.map((h) => s * h[k] + h.r)));
    return { x: (x0 + x1) / 2, z: (z0 + z1) / 2, half: Math.max(60, Math.min(118, Math.max(x1 - x0, z1 - z0) / 2 + 24)), many: on.length };
  }
  #lit = new Map(); // tanks that are about to go up, by name
  /** What ran out of the pumps of a gas station burns on the ground, wherever it got to. late: in so many seconds. */
  #spills(b, late) {
    const first = this.clock + late, [x, y, z] = b.at, R = Math.min(6.5, 0.55 * (b.size ?? 9)), oil = { wall: [], at: [...b.at], r: 0.5 * R, from: first };
    const lay = (d, r, long) => { const a = 2 * Math.PI * Math.random(); this.#pools.push({ i: b.first, b, spot: [x + d * Math.cos(a), y, z + d * Math.sin(a)], from: first + 2 * d / R, until: first + long, r, oil, up: 0 }); };
    for (let k = 0; k < 13; k++) lay(R * Math.sqrt((k + Math.random()) / 13), 1 + 0.9 * Math.random(), 24 + 34 * Math.random()); // one large pool, close together, or they would be torches on a parking lot
    for (let k = 0; k < 4; k++) lay(R * (1.1 + 0.9 * Math.random()), 0.3 + 0.25 * Math.random(), 8 + 14 * Math.random()); // and a few puddles that burn low, and not for long
    this.#stain({ p: [x, y + 0.1, z], r: R + 3, k: 0, full: 0.95, from: first, long: 6 });
  }
  /** A flame that burns on the bare ground hangs on a piece that lies there, because only pieces can burn. */
  #lays({ b, spot: [x, , z], ...f }) {
    const P = this.newer, y = this.#floor(x, z, b.at[1] + 1);
    let best = null, least = Infinity;
    for (let i = b.first; i < b.first + b.n; i++) { const o = 8 * i; if (P[o + 3] > 0.75 || P[o + 1] < -4000) continue; const d = Math.hypot(P[o] - x, P[o + 2] - z) + 9 * Math.max(0, P[o + 1] - y - 0.6); if (d < least) { least = d; best = i; } }
    return best === null ? null : { ...f, i: best, off: [x - P[8 * best], y - P[8 * best + 1], z - P[8 * best + 2]] };
  }
  #pools = []; // oil that is about to burn

  /** A tank that only has a hole: what is in there shoots out in a thick black stream, until it stands as low as the hole. Next to a fire it burns. */
  #leaks(dt) {
    const at = this.#t1, P = this.newer, B = this.#base, look = this.blocks.look.image.data;
    let runs = false;
    for (const b of this.built) {
      if (!b.shape?.oil || b.blew || b.first === undefined || !b.n) continue;
      const { r, H } = b.shape;
      let k = this.#leaking.get(b.kind);
      if (!k) { k = { level: 0.8 * H, next: 0, holes: [], wall: [], spill: null }; for (let i = b.first; i < b.first + b.n; i++) if (look[16 * i + 3] === MADE.sheet && B[8 * i + 1] < b.at[1] + H - 0.4 && Math.abs(Math.hypot(B[8 * i] - b.at[0], B[8 * i + 2] - b.at[2]) - r) < 0.3) k.wall.push(i); this.#leaking.set(b.kind, k); }
      if (at > k.next || at < k.next - 1) { k.next = at + 0.3; k.holes = spouts(k.wall, P, B, b.at, k.level, (i) => look[16 * i] * look[16 * i + 1]); }
      for (const h of k.holes) {
        const fast = 0.75 * Math.sqrt(19.62 * Math.max(0, k.level - h.y));
        if (fast < 1.2) continue;
        runs = true;
        const wide = Math.min(1.7, 0.42 * Math.sqrt(h.area)), c = Math.cos(h.a), s = Math.sin(h.a), x = b.at[0] + (r + 0.15) * c, z = b.at[2] + (r + 0.15) * s, y = b.at[1] + h.y, far = fast * Math.sqrt(2 * Math.max(0.1, h.y) / 9.81), floor = this.#floor(x + far * c, z + far * s, y);
        k.level -= 2 * dt * Math.min(8, h.area) * fast / (Math.PI * r * r);
        this.bits.burst(Math.round(dt * 800 * wide + Math.random()), [x, y, z], [0.5 * wide * Math.abs(s) + 0.05, 0.35 * wide, 0.5 * wide * Math.abs(c) + 0.05], null, [fast * c, 0, fast * s], 0.35 + 0.05 * fast, 0.27, 0.7, OIL, floor, at);
        k.spill ??= this.#stain({ p: [x + far * c, floor, z + far * s], r: 2.5, k: 0, full: 0.97, from: at + 0.4, long: 1.2 });
        k.spill.r = Math.min(1.2 * r + 5, k.spill.r + 0.8 * dt);
      }
      if (this.film || b.burns || !k.holes.length) continue;
      const near = [...this.#single].some(([id, i]) => this.#balls.get(id)?.lit && Math.hypot(P[8 * i] - (k.spill?.p[0] ?? 1e9), P[8 * i + 2] - (k.spill?.p[2] ?? 1e9)) < k.spill.r); // a flare lies in it
      if (near || b.heat > at) { const low = []; for (let i = b.first; i < b.first + b.n; i++) if (B[8 * i + 1] < b.at[1] + 0.3 && P[8 * i + 3] <= 0.75) low.push(i); if (low.length) this.#pool(b, low, this.clock + 0.4, k); }
    }
    this.#runs2 = runs;
  }
  #leaking = new Map(); // what runs out of which tank

  gush = new Gush({
    embers: (...a) => { this.fire.on = true; this.fire.embers.burst(...a); },
    floor: (x, z, y) => this.#floor(x, z, y), puff: (x, y, z, r, o) => this.#puff(x, y, z, r, o), mark: (m) => this.#stain(m), marked: (m) => this.marks.includes(m),
    flash: (f) => this.#flashes.push(f), bang: (p, reach) => this.#says.pop?.(this.#out(_v.fromArray(p)).clone(), reach),
  });

  /** What stands along the street and has broken since the last picture: see gush.js. */
  #broken(air) {
    for (const b of this.built) {
      if (!b.prop || b.broke || b.first === undefined || Gush.whole(b, this.newer, this.#base)) continue;
      b.broke = true;
      this.gush.broke({ name: b.name, at: b.foot, turn: b.way }, air, this.clock);
      this.told.broke?.(b.name, this.#out(_v.fromArray(b.foot)).clone());
    }
  }
  #runs2 = false; // something does right now

  /** Whose turn it is by now. */
  #flares() {
    const t = this.clock;
    for (const p of this.#pools) if (p.from <= t) { const f = p.spot ? this.#lays(p) : p; if (!f) continue; this.#fires.push(f); this.tape.note(t, 'burn', f.i, f.until - f.from, f.r, f.oil, f.up, f.off); }
    this.#pools = this.#pools.filter((f) => f.from > t);
    for (const [name, { at, away }] of this.#lit) {
      if (t < at) continue;
      const b = this.built.find((o) => o.kind === name && o.first !== undefined && o.n);
      if (b && !b.blew) this.#oil(b, away); else if (!b && t < at + 4) continue; // it is still on its way
      this.#lit.delete(name);
    }
  }
  #sniffed = 0;

  /** The house a tree comes down on that falls this way, if there is one. */
  #under({ x, z, h }, dx, dz) {
    for (let s = 1; s < 0.95 * h; s += 0.5) {
      const home = this.town.near(x + s * dx, z + s * dz, 0.2)[0]?.home;
      if (!home) continue;
      const u = x + (s + 0.7) * dx, v = z + (s + 0.7) * dz, part = this.town.part(home, u, v), name = `${home.id}/${part}`;
      return this.#ruins.has(name) || this.built.some((b) => b.kind === name) ? null : { home, part, name, x: u, z: v };
    }
    return null;
  }

  // ------------------------------------------------ Google's buildings

  /** Of several bridges one above the other: is it that one? Its piers count, too. */
  #meant(home, { x, y, z }) {
    const { plan } = home;
    if (!plan?.rows || y === undefined) return true;
    const u = x - home.x, v = z - home.z, r = plan.rows.reduce((a, b) => (Math.hypot(b.x - u, b.z - v) < Math.hypot(a.x - u, a.z - v) ? b : a)), up = y - this.#around(home) - r.y;
    return up > -3.6 ? up < (plan.covered ? 4 : 12) : plan.feet.some((f) => (f.wall ? Math.hypot(plan.rows[f.i].x - u, plan.rows[f.i].z - v) < 9 : f.at.some(([a, b, s]) => Math.hypot(a - u, b - v) < s + 1.8)));
  }

  /** The real house at a spot of the frame, or within `room` meters of it. */
  #homeAt(p, room = 2.5) {
    const n = this.town.near(p.x, p.z, room).find(({ home }) => this.#meant(home, p));
    if (!n) return null;
    const part = this.town.part(n.home, p.x, p.z);
    return { home: n.home, part, name: `${n.home.id}/${part}` };
  }

  /** Are there real buildings around a spot of the scene? They break, too. */
  async real(pos) {
    await this.#around2(this.world.toEarth(pos));
    this.#anchor(pos);
    const p = this.#in(pos);
    return this.town.near(p.x, p.z, 150).length > 0;
  }

  /** What one looks at gets ready before anything flies there: the lists of the place, and the inside of that house. */
  #eyeing(ray) {
    const now = performance.now(), { world, town } = this;
    if (now < this.#nextEye) return;
    this.#nextEye = now + 200;
    const at = world.hit(ray.eye, ray.dir, SIGHT);
    if (!at) { this.aimed = null; return; }
    const spot = world.toEarth(at);
    this.#around2(spot);
    photo(Math.floor(spot.lat * 100), Math.floor(spot.lon * 100)); // so it is there when the first wall falls
    if (!this.anchored || !this.#scars()) this.#anchor(at); // whoever only looks far away does not mend what is broken here
    const h = this.#homeAt(this.#in(at));
    if (h?.name !== this.aimed?.name) { this.aimed = h; this.#since = now; return; }
    const p = this.#in(at);
    if (!h && Math.hypot(p.x - this.#gaze[0], p.z - this.#gaze[1]) > 12) { this.#gaze = [p.x, p.z]; this.#since = now; return; } // over a forest: only where one looks for a moment
    const rests = (!this.#awake || this.#dozes) && now - this.#since > 300 && ray.eye.distanceTo(at) < 1200 && Math.hypot(p.x, p.z) < WIDEST - HALF; // farther away nothing gets ready until something flies there
    if (now - this.#since > 400 && rests) this.#wooded(p, at, h?.home);
    if (rests && !this.#planting) this.#lot(p);
    if (now - this.#since > 250 && !this.#moving && !this.#held && !this.#known(p, 34) && ray.eye.distanceTo(at) < 1500 && this.#spare3(p)) this.#go(p.clone(), 1500, 34); // whatever is thrown there does not have to wait for it
    if (this.#cooks || now - this.#since < 250) return;
    const first = Boolean(h && town.plan(h.home) && !this.#cooking.has(h.name)), next = first ? h : now - this.#since > 500 && (!h || this.cooked.has(h.name)) ? this.#nearby(p, 65, this.fine ? 12 : 5).find((x) => !this.#cooking.has(x.name)) : null; // and then what stands around it: whatever is hit next is ready then
    if (!next) return;
    this.#cooks++;
    if (first && !this.#known(this.#in(at), 14)) this.#load(this.#in(at));
    this.#cook(next.name, { plan: town.plan(next.home), part: next.part }).catch(() => {}).finally(() => { this.#cooks--; });
  }

  #gaze = [0, 0];

  /** Has the trees around a spot planted: around the house there, or in the middle of a forest. at: the same spot in the scene. */
  #wooded(p, at, home = null) {
    const { town } = this, { x, z } = p, e = this.world.toEarth(at), place = home ?? town.near(x, z, 30)[0]?.home ?? (town.wood(x, z, 26).length ? town.clearing(e.lat, e.lon) : null);
    if (place) this.#forest(place, at);
  }

  /** The houses and parts of houses within reach of one, the closest first. home: that one, or null for something of our own at x, z. */
  #beside(home, x, z, reach, size = home ? Math.max(...home.out.map(([a, b]) => Math.hypot(a - x, b - z))) : 0) {
    const list = [];
    for (const { home: h } of this.town.near(x, z, size + reach)) {
      const shape = this.town.plan(h), far = h === home ? 0 : home ? apart(h.out, home.out) : within(h.out, x, z) ? 0 : beside(h.out, x, z);
      if (shape && far < reach) shape.parts.forEach((box, part) => { const name = `${h.id}/${part}`; if (!this.#ruins.has(name) && !this.built.some((b) => b.kind === name)) list.push({ home: h, part, name, far: far + part * 0.01, box, shape }); });
    }
    return list.sort((a, b) => a.far - b.far);
  }

  /** The parts of real houses around a spot that still stand as Google has them, the closest first. */
  #nearby(p, reach, most) {
    const out = [];
    for (const { home, far: off } of this.town.near(p.x, p.z, reach).slice(0, 2 * most)) {
      const shape = this.town.plan(home);
      if (!shape) continue;
      const c = Math.cos(shape.turn), s = Math.sin(shape.turn), u = (p.x - home.x) * c - (p.z - home.z) * s, v = (p.x - home.x) * s + (p.z - home.z) * c;
      shape.parts.forEach((b, part) => { const far = b ? Math.hypot(Math.max(b[0] - u, 0, u - b[2]), Math.max(b[1] - v, 0, v - b[3])) : off, name = `${home.id}/${part}`; if (far <= reach && !this.#ruins.has(name) && !this.built.some((x) => x.kind === name)) out.push({ home, part, name, far }); });
    }
    return out.sort((a, b) => a.far - b.far).slice(0, most);
  }

  /** Google's tiles of a whole place, whether one looks there or not: there has to be a ground behind the houses, too. The last few places keep theirs. */
  #load(to) {
    const had = this.#tiles.find((p) => Math.hypot(p.x - to.x, p.z - to.z) < 70);
    if (had) { this.#tiles = [...this.#tiles.filter((p) => p !== had), had]; return had.ready; }
    const spot = this.#out(to).clone(), place = { x: to.x, z: to.z, off: this.world.pin(spot, 185, 5), sharp: false, ready: null };
    place.ready = this.world.fineAt(spot, 120, 2600).then((all) => (place.sharp = all));
    this.#tiles.push(place);
    while (this.#tiles.length > (this.fine ? 6 : 2)) this.#tiles.shift().off();
    return place.ready;
  }
  /** Is it not worth asking for that house without being told to? It is there or on its way, there was no room for it a moment ago, or somebody wants to see the replay and waits until nothing is on its way anymore. */
  #there(name) { return this.#still || this.#waking.has(name) || this.#ruins.has(name) || this.built.some((b) => b.kind === name) || performance.now() < (this.#full.get(name) ?? 0); }

  /** Has the inside of a real house put up behind Google's picture of it. to: the spot where it matters. Gives what stands there then, or null. */
  #wake(h, to, room = true, due = 0, rank = 1) { // room: may something older be cleared away for it? due: in so many milliseconds something hits it, and until then it stays. rank: see #inLine
    const up = this.built.find((b) => b.kind === h.name), until = performance.now() + due, stays = (b) => { if (b && due) b.due = Math.max(b.due ?? 0, until); return b; };
    if (up || (this.#ruins.has(h.name) && !this.#halfway(h.name))) return Promise.resolve(stays(up) ?? null);
    const plan = this.town.plan(h.home);
    if (!plan) return Promise.resolve(null);
    h.home.busy = true;
    if (!this.cooked.has(h.name)) this.cook.postMessage({ do: 'hurry', kind: h.name });
    if (!this.#waking.has(h.name)) {
      const p = this.#cook(h.name, { plan, part: h.part }).then((c) => this.#placed(h.home, to, rank, () => this.#enter(h, to, c.shape, c, room), h.home)).catch((err) => { if (!err.quiet) console.warn('A building could not be put up:', err.message, typeof DEV === 'undefined' ? '' : err.stack); return null; }).finally(() => { if (this.#waking.get(h.name) === p) this.#waking.delete(h.name); });
      this.#waking.set(h.name, p);
    }
    return this.#waking.get(h.name).then(stays);
  }

  /** What is on its way gets the houses ready it is about to hit: the ball on the cable, and one that flies on behind the first house. One that is put up around a ball would burst. */
  #coming() {
    const now = performance.now(), dt = this.#t1 - this.#t0, a = this.older, b = this.newer;
    if (!(dt > 0) || now < this.#nextFlight || !this.#single.size) return;
    this.#nextFlight = now + 60;
    for (const [id, i] of this.#single) {
      const ball = id > 0 ? this.#balls.get(id) : null, hung = id === this.#hung, o = 8 * i, r = ball?.r || 0.5, [vx, vy, vz] = [0, 1, 2].map((k) => (b[o + k] - a[o + k]) / dt);
      if (!ball || (!hung && (Math.hypot(vx, vz) < 8 || this.town.near(b[o], b[o + 2], 0.1).length))) continue; // as long as it is in a house nobody knows whether it comes out again
      for (const s of hung ? [0, 0.5, 1, 1.6, 2.4] : [0.1, 0.25, 0.45, 0.7, 1]) {
        const x = b[o] + vx * s, z = b[o + 2] + vz * s, y = b[o + 1] + (hung ? 0 : vy * s - 4.9 * s * s);
        if (!hung && !this.#known({ x, z }, 14)) break; // it only passes by there. The physics waits where it will come down
        for (const { home } of this.town.near(x, z, r + 1.5).slice(0, 3)) {
          const part = this.town.part(home, x, z), name = `${home.id}/${part}`;
          if (this.#there(name)) continue;
          const eye = this.#out(new Vector3(home.x, y + 40, home.z)), roof = this.world.hit(eye, this.#out(new Vector3(home.x, y + 39, home.z)).sub(eye).normalize(), 120);
          if (!roof || this.#in(roof).y < y - r - 2) continue; // it passes high over it
          this.#wake({ home, part, name }, new Vector3(x, y, z), hung);
          return; // one after the other
        }
      }
    }
  }

  /** The physics gets to know one more place, and goes on everywhere else. What lies there goes back into it. Several of them are measured side by side. most: so many milliseconds may Google's tiles take, somebody has thrown something and waits. room: so much ground it needs around that spot. */
  #go(to, most = 2600, room = 14) {
    if (this.#known(to, room)) { this.#focus(to); return Promise.resolve(); }
    const covers = (x, z, far = 0) => [...this.#opening].find((o) => Math.max(Math.abs(x - o.x), Math.abs(z - o.z)) < o.half - far);
    if (!this.#mesh) return covers(to.x, to.z, room)?.done ?? this.#explore(this.#site(to, room), most);
    return Promise.all([[0, 0], ...CORNERS].map(([a, b]) => [to.x + a * room, to.z + b * room]).filter(([x, z]) => !this.#on(x, z)).map(([x, z]) => covers(x, z)?.done ?? this.#explore(this.#site({ x, y: to.y, z }, 0), most))).then(() => {});
  }
  /** One of them, around its middle. */
  #explore(at, most) {
    const one = { x: at.x, z: at.z, half: HALF, done: null }, run = this.#run;
    this.#opening.add(one);
    this.#moving = one.done = this.#scout(at, most, run).then((got) => got && this.#inLine(() => this.#settle(at, got, run), 0)).catch((err) => { console.warn('A place could not be opened:', err.message, typeof DEV === 'undefined' ? '' : err.stack); }).finally(() => { this.#opening.delete(one); this.#moving = [...this.#opening].at(-1)?.done ?? null; });
    return one.done;
  }
  /** Where the middle of one more place is best: the spot is in it, with so much room around it. Next to others it goes on with their pattern, so that a dozen of them cover a whole part of town, and there are no gaps in between that need places of their own. */
  #site(to, room) {
    const others = [...this.#grounds, ...this.#opening], next = others.reduce((a, g) => (!a || Math.hypot(g.x - to.x, g.z - to.z) < Math.hypot(a.x - to.x, a.z - to.z) ? g : a), null), step = 2 * (HALF - 25);
    if (next && Math.hypot(next.x - to.x, next.z - to.z) < 3 * step) {
      const x = next.x + step * Math.round((to.x - next.x) / step), z = next.z + step * Math.round((to.z - next.z) / step);
      if (Math.max(Math.abs(x - to.x), Math.abs(z - to.z)) + room <= HALF && !others.some((g) => Math.abs(g.x - x) < 1 && Math.abs(g.z - z) < 1)) return new Vector3(x, to.y, z);
    }
    const far = Math.max(0, HALF - room - 6) / 2, twice = (x, z) => others.reduce((s, g) => s + Math.max(0, 2 * HALF - Math.abs(x - g.x)) * Math.max(0, 2 * HALF - Math.abs(z - g.z)), 0);
    let best = to, low = Infinity;
    for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) { const x = to.x + i * far, z = to.z + j * far, cost = twice(x, z) + 900 * (Math.abs(i) + Math.abs(j)); if (cost < low) { low = cost; best = { x, z }; } }
    return new Vector3(Math.round(2 * best.x) / 2, to.y, Math.round(2 * best.z) / 2); // all of them lie on the same squares, see #level
  }
  /** Finds out how high everything is there. */
  async #scout(at, most, run) {
    const gone = () => !this.on || !this.#runs(run) || frame !== this.#frames, frame = this.#frames;
    await Promise.race([Promise.all([this.#load(at), this.#listed(at, 45)]), new Promise((ok) => { setTimeout(ok, most); })]);
    if (gone()) return null;
    const seen = this.light.version, land = await this.#measure(at);
    return gone() ? null : { land, seen, frame };
  }
  /** And from now on the physics knows it. In the line with everything else that changes a place. */
  async #settle(at, { land, seen, frame }, run) {
    const gone = () => !this.on || !this.#runs(run) || frame !== this.#frames;
    if (gone()) return;
    const me = this.#in(this.#eye), out = this.#mid ? Math.hypot(at.x - this.#mid.x, at.z - this.#mid.z) : 0;
    if (out > MIDDLE && (out > 3 * MIDDLE || Math.hypot(at.x - me.x, at.z - me.z) < 0.5 * MIDDLE) && !await this.#part()) return; // whoever flies there takes it along: so far out its numbers would get too coarse, and it begins anew. A bomb that went wide and comes down two kilometers away does not, or the whole town would have to be learned again for that
    while (this.#grounds.length >= this.#most) { const old = this.#least(at); if (!old || !await this.#abandon(old) || gone()) return; } // cleared away in the meantime: whatever stands there now has nothing to do with it. Or all of them are needed, and whoever wanted to go there asks again
    const now = performance.now(), g = { which: Array.from({ length: SIZES.places }, (_, i) => i).find((i) => !this.#grounds.some((o) => o.which === i)), x: at.x, y: at.y, z: at.z, half: HALF, land, seen, used: now, stirred: 0, soil: null, meadow: null, look: null };
    this.#grounds.push(g);
    this.#arena = g;
    if (!await this.#worn(land, this.#run)) return;
    this.#tellGround(g);
    this.#return(g);
    this.#digs2(g);
  }
  /** So many places it can know at once. */
  get #most() { return this.fine ? SIZES.places : 3; }
  /** Did anybody break or build something there? */
  #touched(g) { return this.built.some((b) => (b.car || (b.home ? b.seen : !b.trees || b.trees.some((t) => t.down))) && this.#on(b.at[0], b.at[2]) === g) || performance.now() - g.stirred < STILL; }
  /** Is there room for one more place without giving up one that somebody still needs? */
  #spare3() { const now = performance.now(); return this.#grounds.length < this.#most || this.#grounds.some((g) => now - g.used > 4000 && !this.#touched(g)); }

  /** One after the other, whatever changes which places the physics knows, and what is in them. rank: 0 is what something is about to hit, and goes first, 1 what stands around it, 2 trees, cars and streets, which nobody waits for. */
  #inLine(f, rank = 1, mild = false) { // mild: it only opens one house, and gets along with others that do the same
    return new Promise((ok) => {
      const at = this.#jobs.findIndex((j) => j.rank > rank);
      this.#jobs.splice(at < 0 ? this.#jobs.length : at, 0, { f, rank, ok, mild });
      if (!this.#works2) this.#work(); else this.#bell?.();
    });
  }
  /** Does something in the line at a spot the physics has to know for that. Nobody in that line waits for maps, tiles or a measurement, or everybody behind them waits as well: the place gets opened before that, and if it is gone again when it is their turn, once more. home: whose ground has to be known, too. */
  async #placed(p, to, rank, work, home = null, mild = false) {
    const run = this.#run, off = () => !this.on || !this.#runs(run);
    for (let k = 0; k < 4; k++) {
      if (!this.#known(p, 2)) await this.#go(this.#known(to, 14) ? new Vector3(p.x, to.y, p.z) : to.clone(), rank ? 2600 : 600, 2);
      if (!off() && !k && home && !this.#lots.has(home.id) && this.#known(p, 2) && this.#around(home) === null) { await this.#load(to); const g = this.#on(p.x, p.z); if (g) await this.#survey(g); }
      if (off()) return null;
      const got = await this.#inLine(() => (off() ? null : this.#known(p, 2) ? work() : AWAY), rank, mild);
      if (got !== AWAY) return got;
    }
    return null;
  }
  #bell = null; // somebody new is in the line
  async #work() {
    this.#works2 = true;
    const side = new Set(), go = async (j) => { let got = null; try { got = await j.f(); } catch (err) { if (!err.quiet) console.warn('Something in the line went wrong:', err.message, typeof DEV === 'undefined' ? '' : err.stack); } j.ok(got); }; // side: who is at it side by side
    while (this.#jobs.length || side.size) {
      if (!this.#jobs.length || (this.#jobs[0].mild && side.size >= 6)) { await Promise.race([...side, new Promise((ok) => { this.#bell = side.size < 6 ? ok : null; })]); continue; }
      if (!this.#jobs[0].mild && side.size) { await Promise.all(side); continue; } // who is first in line may be somebody else by then
      const j = this.#jobs.shift();
      if (!j.mild) { await go(j); continue; }
      const p = go(j).finally(() => side.delete(p));
      side.add(p);
    }
    this.#bell = null;
    this.#works2 = false;
  }
  /** What lies aside around a spot goes back into the physics, so whatever comes down there breaks it. */
  async #ready(p, reach) {
    const run = this.#run, list = this.aside.near(p.x, p.z, reach);
    for (const { item: { at } } of list) if (!this.#known({ x: at[0], z: at[2] }, 2)) await this.#go(new Vector3(...at), 250, 2);
    if (list.length) await this.#inLine(() => (this.on && this.#runs(run) ? this.#fetch(list) : null), 0);
  }
  /** A drone that goes through walls gets everything ready that it is about to fly into. */
  #clearing(drone) {
    const { pos, vel, kind } = drone, now = performance.now(), wide = kind.hole ?? 0.5, v = Math.hypot(vel.x, vel.z);
    if (now < this.#nextComing) return;
    this.#nextComing = now + 110;
    this.#anchor(pos);
    const p = this.#in(pos), way = _w.copy(vel).applyQuaternion(_q.setFromRotationMatrix(_inv)).clone(), far = Math.min(130, 25 + 3 * v);
    this.#around2(this.world.toEarth(_v.copy(pos).addScaledVector(vel, 2)));
    if (!this.#moving && !this.#known(p, 5)) { this.#go(p.clone().addScaledVector(way, Math.min(1.5, 70 / (v + 1))), 1200); return; } // it was just put there
    if (v < 3) return;
    if (!this.#moving && !this.#known(_v.copy(p).addScaledVector(way, 2.2), 8)) {
      let rim = 0;
      while (rim < 250 && this.#known(_v.copy(p).addScaledVector(way, rim / v), 6)) rim += 4;
      this.#go(p.clone().addScaledVector(way, (rim + Math.min(95, 2 * v)) / v), 1500);
    }
    for (const b of this.built) { // where it goes in, Google's picture opens at once
      if (!b.home || b.first === undefined || b.wave || !b.atOnce || b.enter) continue;
      for (const s of [0, 0.4, 0.8]) { const x = p.x + way.x * 0.05 * s + way.x / v * 0.6 * s, z = p.z + way.z * 0.05 * s + way.z / v * 0.6 * s; if (within(b.home.out, x, z) && p.y > b.at[1] - 1 && p.y - wide < (this.#rawAt(x, z) ?? -1e9)) { b.enter = [x, z]; this.tape.enter(b, b.enter); break; } }
    }
    const left = this.built.find((b) => b.home && b.first !== undefined && this.own.length > HOMES - 5 && (p.x - b.at[0]) * way.x + (p.z - b.at[2]) * way.z > v * (b.size + (b.seen ? 45 : 8))); // what lies behind it makes room
    if (left && !left.leaves) { if (left.seen) this.#shelve([left]).catch(() => {}); else this.#drop(left); }
    if (this.#waking.size > 1) return;
    for (let s = 1; s < far; s += 4) {
      const x = p.x + way.x * s / v, y = p.y + way.y * s / v, z = p.z + way.z * s / v;
      if (!this.#known(_v.set(x, y, z), 14)) return;
      for (const { home } of this.town.near(x, z, wide + 0.2).slice(0, 2)) {
        const part = this.town.part(home, x, z), name = `${home.id}/${part}`;
        if (this.#there(name)) continue;
        const top = this.#lowest(home.x, home.z, 0.1);
        if (top !== null && top < y - wide - 1) continue; // it passes over it
        this.#wake({ home, part, name }, new Vector3(x, y, z));
        return; // one after the other
      }
    }
  }

  /** Is this spot of the scene in the walls or the rooms of a house that stands ready behind Google's picture, or in the leaves of a tree? Neither stops a drone that goes through walls. */
  inside = (spot) => {
    if (!this.on) return false;
    const q = this.#in(spot, _in2);
    return this.#leafy(q) || this.built.some((b) => b.home && b.first !== undefined && q.y > b.at[1] - 0.6 && q.y < b.at[1] + b.tall + 3 && Math.hypot(q.x - b.at[0], q.z - b.at[2]) < b.size + 2 && (within(b.home.out, q.x, q.z) || beside(b.home.out, q.x, q.z) < 1.8));
  };

  /** How high our own ground is at a spot of the scene where Google's is gone, else null: nobody falls into the earth there. */
  deep = (spot) => {
    if (!this.on || !this.gap.used) return null;
    const q = this.#in(spot, _in2).clone(), pit = this.pits.findLast((p) => p.on && p.far(q.x, q.z) < p.out);
    if (pit) return this.#out(q.setY(pit.at(q.x, q.z))).y;
    const h = this.#landAt(q.x, q.z), top = h === null ? null : this.#rawAt(q.x, q.z), up = (y) => this.#out(q.setY(y)).y;
    if (top !== null) return this.gap.at(this.#out(_v.set(q.x, top - 0.3, q.z))) ? up(h) : null;
    for (const lot of this.#lots.values()) if (lot.dirt.visible && within(lot.home.out, q.x, q.z)) return up(lot.top);
    return null;
  };

  /** About how far the closest thing of ours is from a spot of the scene, 40 at most: walls that were built, and the sides of a crater. */
  close(spot) {
    if (!this.on) return 40;
    const { x, y, z } = this.#in(spot, _in2), pit = this.pits.findLast((p) => p.on && p.far(x, z) < p.out);
    let far = 40;
    for (const b of this.built) if (!b.trees && b.first !== undefined) far = Math.min(far, Math.max(0, Math.hypot(x - b.at[0], z - b.at[2]) - b.size, y - b.at[1] - b.tall));
    if (pit) { far = Math.min(far, Math.max(0, y - pit.at(x, z))); for (let k = 0; k < 8; k++) for (let s = 0.4; s < far; s *= 1.7) if ((pit.at(x + s * Math.cos(k * Math.PI / 4), z + s * Math.sin(k * Math.PI / 4)) ?? -Infinity) > y - 0.2) { far = s; break; } }
    return far;
  }

  /** How high the bare ground is at a spot of the scene, also under trees, where Google's picture often has none. Null where nobody knows. */
  bare = (spot) => { const q = this.#in(spot, _in2), h = this.on ? this.#landAt(q.x, q.z) : null; return h === null ? null : this.#out(q.setY(h)).y; };

  /** The top of what Google's picture has at a spot of the frame. */
  #rawAt(x, z) { const l = this.#on(x, z)?.land ?? NONE, n = SIZES.grid, i = Math.floor((x - l.x + l.half) / (2 * l.half) * n), j = Math.floor((z - l.z + l.half) / (2 * l.half) * n), h = i < 0 || j < 0 || i >= n || j >= n ? 0 : l.raw[(n - 1 - j) * n + i]; return h > 0 ? h - 5000 : null; }

  /** Is something at a spot of the frame that is not solid: see #leaves. */
  #leafy(q) {
    const l = this.#on(q.x, q.z)?.land, n = SIZES.grid;
    if (!l) return false;
    const i = Math.floor((q.x - l.x + l.half) / (2 * l.half) * n), j = Math.floor((q.z - l.z + l.half) / (2 * l.half) * n);
    if (i < 1 || j < 1 || i >= n - 1 || j >= n - 1) return false;
    const o = (n - 1 - j) * n + i, bare = l.px[o], high = Math.max(l.raw[o], l.raw[o - 1], l.raw[o + 1], l.raw[o - n], l.raw[o + n]); // its side stands between two of the spots
    return bare > 0 && high - bare > 1.5 && q.y > bare - 5000 + 0.35 && q.y < high - 5000 + 1;
  }

  /** Leaves fly where the drone brushes through a tree. True if it does. */
  brush({ pos, vel }, dt, many = 1) {
    if (!this.on || !this.#grounds.length) return false;
    const p = this.#in(pos, _in2), v = vel.length();
    if (v < 2 || !this.#leafy(p) || this.built.some((b) => b.home && within(b.home.out, p.x, p.z))) return false;
    this.#rustle += many * v * dt * 9;
    const n = Math.min(120, Math.floor(this.#rustle)), d = _w.copy(vel).applyQuaternion(_q.setFromRotationMatrix(_inv));
    if (n < 1) return true;
    this.#rustle -= n;
    this.bits.burst(n, [p.x, p.y, p.z], [0.7, 0.6, 0.7], null, [d.x * 0.42, d.y * 0.42 + 0.6, d.z * 0.42], 1.5 + 0.12 * v, 0.065, 0.2, LEAF, this.#floor(p.x, p.z, p.y), this.#t1);
    return true;
  }

  /** Does something stand on a piece of a building there, or on a car or a tree? pos: its middle in the scene, near: so far from it the piece may be. */
  bears(pos, near) {
    if (!this.on || !this.built.length) return false;
    const p = this.#in(pos, _in2), size = this.blocks.look.image.data, P = this.newer;
    for (const b of this.built) {
      if (Math.hypot(b.at[0] - p.x, b.at[2] - p.z) > (b.size ?? 60) * 1.5 + 4) continue;
      for (let i = b.first; i < b.first + b.n; i++) {
        const o = 8 * i, x = p.x - P[o], y = p.y - P[o + 1], z = p.z - P[o + 2];
        if (x * x + z * z > 12 || y < -0.3 || y > 4) continue;
        _q.set(-P[o + 4], -P[o + 5], -P[o + 6], P[o + 7]); // how far it is from this box
        const v = _w.set(x, y, z).applyQuaternion(_q), s = 16 * i;
        if (Math.hypot(...[v.x, v.y, v.z].map((a, k) => Math.max(0, Math.abs(a) - size[s + k] / 2))) < near) return true;
      }
    }
    return false;
  }

  /** Faster than sound and low over the roofs: along its way the windows of the houses burst. */
  #rattle({ pos, vel }) {
    const now = performance.now();
    if (now < this.#nextRattle || vel.length() < SOUND) return;
    this.#nextRattle = now + 45;
    this.#anchor(pos);
    const p = this.#in(pos);
    this.#around2(this.world.toEarth(_v.copy(pos).addScaledVector(vel, 1.2)));
    if (this.built.length) this.worker.postMessage({ do: 'shock', p: p.toArray(), reach: 60 });
    let n = 5;
    for (const { home } of this.town.near(p.x, p.z, 60)) {
      if (this.#rattled.has(home.id) || this.built.some((b) => b.home === home)) continue;
      const at = this.#out(new Vector3(home.x, 0, home.z)), top = this.world.floorAt(at.x, at.z), shape = this.town.plan(home);
      if (top === null || !shape) continue;
      const roof = this.#in(at.setY(top)).y;
      if (p.y - roof > 130) continue;
      this.#rattled.add(home.id);
      if (this.#rattled.size > 400) this.#rattled.clear();
      for (let k = 0; k < 4; k++) {
        const i = Math.floor(Math.random() * home.out.length), [a, b] = home.out[i], [c, d] = home.out[(i + 1) % home.out.length], l = Math.hypot(c - a, d - b) || 1, s = 0.15 + 0.7 * Math.random(), u = -(d - b) / l, v = (c - a) / l, y = roof - (shape.rise ?? 1) - 0.9 - Math.random() * Math.max(0.5, (shape.floors - 1) * 2.8);
        this.bits.burst(34, [a + (c - a) * s + 0.15 * u, y, b + (d - b) * s + 0.15 * v], [0.5, 0.6, 0.5], null, [3.2 * u, 0.8, 3.2 * v], 2.6, 0.09, 0.1, MADE.glass, y - 2.4 - 2.8 * Math.floor((roof - y) / 9), this.#t1);
        if (!k) this.told.hit(0.5, MADE.glass, this.#out(_v.set(a, y, b)));
      }
      if (--n <= 0) return;
    }
  }

  /** What a fast drone is about to fly into gets ready before it is there. */
  #heading({ pos, vel, kind }) {
    const now = performance.now(), v = vel.length();
    if (now < this.#nextComing || v < 12 || !kind.ram) return;
    this.#nextComing = now + 90;
    const dir = vel.clone().divideScalar(v), at = this.world.hit(pos, dir, Math.min(1200, 3.2 * v + 20));
    if (!at) return;
    const spot = this.world.toEarth(at);
    this.#around2(spot);
    photo(Math.floor(spot.lat * 100), Math.floor(spot.lon * 100));
    this.#anchor(at);
    const p = this.#in(at);
    this.#needs(p, 3000);
    if (!this.#known(p, 14)) { if (!this.#moving) this.#go(p.clone(), 1200); return; }
    const near = this.#targets(p.clone().addScaledVector(dir.applyQuaternion(_q.setFromRotationMatrix(_inv)), 0.6), kind.ram), idle = this.built.filter((b) => b.home && b.first !== undefined && !b.seen && !(now < b.due) && !near.some((h) => h.name === b.kind));
    if (idle.length > 3) this.#drop(idle[0]); // it did not fly there after all
    const next = near.find((h) => !this.#there(h.name));
    if (next && this.#waking.size < 2) this.#wake(next, p);
  }

  /** A drone flew into something, and what stands there gets what it brought along. at, v: where and how fast, in the scene. what: see ram in fleet.js. */
  async ram(at, v, { mass, r, boom: own, name = 'YOUR DRONE', more = true }) { // more: it counts as one more that was thrown
    if (!this.on || this.failed) return;
    const boom = own ?? (this.hot ? shell(mass) : undefined);
    if (more) this.thrown++;
    this.#anchor(at);
    const p = this.#in(at), d = v.clone().normalize().applyQuaternion(_q.setFromRotationMatrix(_inv)), began = performance.now();
    if (boom) { // one sees and hears it at once, and what it breaks follows as soon as the physics is there
      this.#air(p, boom.reach ?? 10, 0, boom.tnt);
      this.#bang({ p: p.toArray(), ...boom, reach: boom.fire ?? boom.reach });
      this.#early.push({ p: p.toArray(), until: began + 8000 });
      this.#ghost(p.toArray(), d.toArray(), Math.min(140, v.length()), { mass, r, boom, name }); // what stands there already breaks right now, and whoever comes later gets it then, see #hurts
    }
    if (!await this.#inTurn(async () => {
      const round = this.#since0, room = this.#margin(boom), gone = () => round !== this.#since0 || !this.on, listed = this.#listed(p);
      if (listed) { await Promise.race([listed, new Promise((ok) => { setTimeout(ok, 1500); })]); if (gone()) return false; }
      const near = this.#targets(p.clone().addScaledVector(d, 0.6), { boom }), all = near.slice(0, 4).map((h, k) => this.#wake(h, p, true, 3000, k ? 1 : 0));
      for (const h of near) if (!this.built.some((b) => b.kind === h.name)) this.#sketch(h).catch(() => {});
      this.#needs(p, 6000);
      if (!this.#known(p, room)) { await this.#go(p.clone(), 250, room); if (gone()) return false; }
      await this.#ready(p, boom?.reach ?? 3);
      if (gone()) return false;
      if (all.length) await Promise.race([boom ? all[0] : Promise.all(all), new Promise((ok) => { setTimeout(ok, Math.max(0, (boom ? 700 : 2500) - (performance.now() - began))); })]); // whoever is late gets it a moment later, see #belated
      return !gone();
    }) || boom) return;
    if (this.#bashes(p, d.clone().multiplyScalar(Math.min(140, v.length())), mass)) return;
    this.#ghost(p.toArray(), d.toArray(), Math.min(140, v.length()), { mass, r, boom, name });
  }

  #early = []; // what blew up before the physics said so: { p, until }
  /** Has everybody seen this explosion already? */
  #seen3({ p }, near = 1) {
    if (this.film || !this.#early.length) return false;
    const now = performance.now();
    this.#early = this.#early.filter((e) => now < e.until);
    const k = this.#early.findIndex((e) => Math.hypot(...p.map((x, j) => x - e.p[j])) < near);
    if (k >= 0) this.#early.splice(k, 1);
    return k >= 0;
  }

  /** A blow of air: around a spot of the scene the windows of everything that was built burst. */
  shock(at, reach) { if (this.on && this.built.length) this.worker.postMessage({ do: 'shock', p: this.#in(at).toArray(), reach }); }

  /** The same for a spot of the scene, without anything that hits it. */
  open(spot) { this.#anchor(spot); const p = this.#in(spot), h = this.#homeAt(p); return h ? this.#wake(h, p) : Promise.resolve(null); }

  /** Is it still the same round? A move to another place counts as the same one. */
  #runs(run) { return run >= this.#since0; }

  async #enter({ home, part, name }, to, shape, cooked, room) {
    const again = this.built.find((b) => b.kind === name);
    if (again) return again;
    if (!this.#on(home.x, home.z) || (this.#ruins.has(name) && !this.#halfway(name))) return null;
    this.town.put(home);
    const run = this.#run, gone = () => !this.on || !this.#runs(run); // cleared away in the meantime
    if (!this.#lots.has(home.id)) await this.#align(home);
    if (gone()) return null;
    if (!this.#lots.has(home.id)) home.sink = shape.sink ?? 0;
    const top = this.#lots.get(home.id)?.top ?? this.#around(home) ?? await this.#footOf(home) ?? to.y - home.sink;
    if (gone()) return null;
    this.#hollow();
    if (shape.rows && !shape.open) { await this.#level({ home, top }, true); if (gone()) return null; for (const g of this.#spanning(home.x, home.z, home.r + 16)) if (g.look) g.look.land = null; } // what the picture shows there is no ground
    this.#colored(this.#on(home.x, home.z));
    if (!['house', 'shed', 'tank', 'bridge', 'canopy'].includes(shape.kind) && !this.#lots.get(home.id)?.level) home.peak = this.#peak(home); // before its ground gets level
    const size = Math.min(60, home.r), item = { kind: name, home, part, at: [home.x, top, home.z], low: top - 1, turn: shape.turn, size, tall: cooked.tall, roof: shape.rows ? shape.H + (shape.covered ? 3 : 11) : Math.max(cooked.tall + (home.b.h || home.b.floors || home.b.scan || !home.b.ring ? 14 : 160), Math.min((home.peak ?? -Infinity) - top + 2, 2.2 * cooked.tall + 30)), // when nobody knows how high it is, the picture may know better. And an office with a tower on one end is higher there than the lists say: what stands on a roof that is gone must not stay in the air
      shape, atOnce: shape.floors < 5, opens: cooked.opens, gone: new Uint8Array(cooked.n), lost: 0, last: null, unpin: this.world.pin(this.#out(new Vector3(home.x, top, home.z)), size + 8) };
    const has = () => !cooked.rough && this.#halfway(name) && !this.#missed(item).length; // in the meantime it came down without the physics, and got every blow there was
    if (has()) { item.unpin(); return null; }
    if (!shape.rows) { this.#paint(home, shape, top); this.#portray(home, shape, top, cooked.tall); }
    const lot = this.#lots.get(home.id) ?? await this.#ground(home, top, gone, shape);
    if (!lot || gone()) { item.unpin(); return null; }
    if (!lot.level) { // from now on things fall on what is in the house, not on Google's roof
      lot.level = true;
      await this.#level(lot, false, undefined, !lot.rim);
      if (gone()) { item.unpin(); return null; }
      this.#changed(home.x, home.z, home.r + 16);
    }
    if (cooked.rough) { if (!this.#crumbles(item, cooked)) item.unpin(); return null; } // it never gets into the physics
    while (this.built.filter((b) => b.home).length >= HOMES || this.#slot(item) === undefined) {
      const old = room ? this.#calmest((b) => b.home || this.#slot(item) === undefined) : null;
      if (!old) { if (this.#crumbles(item)) return null; item.unpin(); this.#full.set(name, performance.now() + 2500); return null; }
      await this.#putAway(old);
      if (gone()) { item.unpin(); return null; }
    }
    if (has()) { item.unpin(); return null; }
    this.built.push(item);
    const no = await this.#stand(item, room);
    if (!no) this.#replaced(name);
    if (!no) { this.#forest(home, this.#out(new Vector3(home.x, top, home.z))); return item; }
    this.built = this.built.filter((b) => b !== item);
    if (this.#crumbles(item)) return null;
    item.unpin();
    this.#full.set(name, performance.now() + 2500);
    return null;
  }

  /** The physics has it now, so what lay there for it goes. */
  #replaced(name) { const r = this.#halfway(name); if (!r) return; this.bill.undo(r.item.billed); this.aside.drop(r); this.#ruins.delete(name); this.#tally(); }

  /** There is no room for it in the physics, and something hit it: what comes of that is worked out in one go, see crumble.js, and from then on it lies there like all the other ruins. One of many pieces does so with fewer of them, see #rough. A bridge has only these, and is worth waiting for. */
  #crumbles(item, cooked = this.cooked.get(item.kind)) {
    const { kind, at, home, turn } = item, list = this.#missed(item), one = this.#owed.get(kind), now = performance.now();
    if (!cooked || !list.length || this.film || item.first !== undefined || (!cooked.rough && cooked.n > 5000 && (item.shape?.kind !== 'bridge' || now - (one?.t ?? list[0].t) < 2500))) return false;
    const had = this.#halfway(kind), blows = [...(had?.item.blows ?? []), ...list].slice(-24), { look, n } = cooked, base = stood(look, at, turn), seed = [...kind].reduce((s, c) => (s * 31 + c.charCodeAt(0)) % 9973, 7), falls = (more) => crumble({ look, base, blows: blows.map((q) => this.#bites(item, q)).map(({ p, reach, far, to }) => ({ p, reach: more * (far ?? reach), to })), floor: (x, z) => this.#floor(x, z, at[1]), seed });
    let all = falls(1);
    for (let more = 1.35; all.down < 4 && more < 2.6 && blows.some((q) => this.#sits(item, q)); more *= 1.35) all = falls(more); // what goes off right on it always takes a piece out of it
    const { pose, how, wait, tip, down, wide } = all;
    this.#felt.set(kind, now);
    this.#owed.delete(kind);
    if (down < 4) return false; // it only felt a breeze
    this.#replaced(kind);
    item.unpin();
    Object.assign(item, { n, flat: true, blows, seen: true, lost: down, slot: undefined, size: Math.max(item.size, Math.min(60, wide)), opens: cooked.opens, gone: had?.item.gone?.length === n ? had.item.gone : new Uint8Array(n), bare: had?.item.bare, unpin() {} });
    this.#bares(item, pose, base, down);
    const seen = look.slice();
    if (!item.bare) this.#behind(item, look, cooked.opens, seen, base, 0);
    const r = { id: 0, item, look: seen, pose, kin: null, site: [...at, turn], paint: this.hues.of(home.id), pad: null, down, stand: base, least: had?.down ?? 0, fall: { from: had?.look.length === look.length ? this.#onWay(had, how, wait) : base, how, wait, tip } };
    if (tip) this.#cloud(item);
    if (!this.#stows(r)) return false;
    this.#ruins.add(kind);
    if (this.#cooking.has(kind) && !this.cooked.has(kind)) this.cook.postMessage({ do: 'drop', kind }); // others wait for the workshop
    const lot = this.#lots.get(home.id);
    if (lot) { this.#shown(lot, true); this.#dig(lot, true); }
    item.thud = 0;
    item.billed = { ...item, first: 0 };
    if (had) this.bill.take({ built: [item.billed], now: had.pose, base, look }); // the rest while it falls
    this.#shaded = '';
    this.#tally();
    return true;
  }

  /** Where the pieces of one that lies aside are right now. If it still falls, whatever the new blow does not get goes on falling. */
  #onWay({ fall, pose }, how, wait) {
    if (!fall) return pose;
    for (let i = 0; i < how.length; i++) if (!how[i] && fall.how[i]) { how[i] = 2; wait[i] = 0; }
    return fall.now.slice();
  }
  /** A whole tower comes down: the air around all of it gets thick, and not only where something blew up. */
  #cloud({ at, size, tall }) { const box = [[...at], Math.min(125, 1.5 * size + 30), Math.min(230, 1.1 * tall + 12)]; if (this.smoke.on && this.smoke.box.half > 0.8 * box[1] && this.smoke.holds(at[0], at[1] + 0.8 * tall, at[2])) return; this.#box(...box); this.tape.note(this.clock, 'air', ...box); }
  #nextDust = 0;
  #nextBill = 0;
  /** Whatever comes down without the physics does so in its own dust: it is pressed out of the floors that just give way, runs along the street, and one hears it. What it costs is added up while it falls. */
  #dusts(dt) {
    const list = this.aside.falls;
    if (!list.length) return;
    this.#nextDust += dt;
    this.#nextBill += dt;
    const go = this.#nextDust > 0.045, sum = this.#nextBill > 0.2;
    if (go) this.#nextDust = 0;
    if (sum) this.#nextBill = 0;
    for (const r of list) {
      const { item, fall: { how, wait, now, t, tip }, least = 0 } = r, [x, y, z] = item.at, much = Math.min(1, r.item.n / 5000) * (tip ? 1 : 0.35), wide = Math.min(7, 1 + 0.14 * item.size) * (0.5 + 0.5 * much);
      if (go) for (let k = 0, all = tip ? 9 : 3; k < all; k++) {
        let i = -1;
        for (let e = 0; e < 8; e++) { const j = Math.floor(Math.random() * how.length); if (how[j] && t > wait[j] && t < wait[j] + (e < 5 ? 0.9 : 4)) { i = j; break; } } // those that have just begun to
        if (i < 0) continue;
        const o = 8 * i, px = now[o], py = now[o + 1], pz = now[o + 2], a = Math.atan2(pz - z, px - x) + 0.9 * (Math.random() - 0.5), low = tip && t > 1.2 && Math.random() < 0.45, out = low ? 9 + 13 * Math.random() : 3 + 7 * Math.random();
        if (py < -4000) continue;
        const far = low ? 0.55 * item.size + 0.25 * item.size * Math.random() : 0, u = low ? x + far * Math.cos(a) : px, w = low ? z + far * Math.sin(a) : pz;
        this.#puff(u, low ? this.#floor(u, w, y) + 1.5 : py, w, wide * (0.6 + 0.7 * Math.random()), { dust: 0.9, soot: 0.015, tone: 0.15, swell: 1.5, v: [out * Math.cos(a), low ? 1.5 : -4, out * Math.sin(a)] }, 0.8);
      }
      if (sum) {
        this.bill.take({ built: [item.billed], now, base: r.stand, look: r.look });
        let n = 0;
        for (let i = 0; i < how.length; i++) if (how[i] && t > wait[i] + 0.35) n++;
        r.down = Math.max(r.down, Math.min(item.lost, least + n));
        this.#tally();
      }
      item.thud -= dt;
      if (item.thud <= 0) { item.thud = 0.12 + 0.2 * Math.random(); this.told.hit(0.35 + 0.65 * much, MADE.concrete, this.#out(_v.set(x, y + 3, z)).clone()); this.loud = Math.max(this.loud ?? 0, 0.4 + 0.6 * much); }
    }
  }
  /** What lies around a house whose picture goes: the bare ground in the colors it has there, closed at the edges. Null when all was cleared away in the meantime. */
  async #ground(home, top, gone, shape) {
    this.#doorway(home, top, shape);
    const { dirt, rim } = await this.#dirt(home, top), had = this.#lots.get(home.id), lot = { home, top, dirt, rim, edge: null, steps: null, open: false, level: false };
    if (had || gone()) { this.things.remove(dirt); dirt.geometry.dispose(); return gone() ? null : had; }
    this.#lots.set(home.id, lot);
    if (home.stairs?.length) { lot.steps = this.#steps(home); this.things.add(lot.steps); }
    if (!shape.rows) this.#garden(lot).catch((err) => console.warn('No yard:', err.message)); // the photo shows a bridge, not what is under it
    this.#opens(lot);
    await this.#edged(lot);
    if (gone()) return null;
    for (const o of this.#lots.values()) if (o !== lot && Math.hypot(o.home.x - home.x, o.home.z - home.z) < o.home.r + home.r + 3) this.#frayed.add(o); // there is a hole behind their walls now, too
    this.#hems();
    this.#below(dirt.geometry, home.x, home.z, home.r + 12, dirt.userData.high);
    if (lot.steps) this.#below(lot.steps.geometry, home.x, home.z, home.r + 6);
    return lot;
  }

  async #edged(lot) { await this.#edges(lot); if (lot.edge) this.#below(lot.edge.geometry, lot.home.x, lot.home.z, lot.home.r + 6); }
  #frayed = new Set(); // whose edges do not fit anymore, because the house next door is open now as well
  #hemming = false;
  /** One after the other, while there is time. When a whole row comes down each of them would be done again for every one that follows, and the next hit would have to wait for all of that. */
  async #hems() {
    if (this.#hemming) return;
    this.#hemming = true;
    try {
      while (this.#frayed.size) {
        const r = rest(1);
        if (r) await r;
        const [lot] = this.#frayed;
        this.#frayed.delete(lot);
        if (lot && this.#lots.get(lot.home.id) === lot) await this.#edged(lot);
      }
    } catch (err) { console.warn('The edges:', err.message); } finally { this.#hemming = false; }
  }

  /** The driveway goes up or down to the garage, and steps lead up to the front door: where they are in the frame. ramps: what the ground does, built: the same with the steps, stairs: the steps. */
  #doorway(home, top, shape) {
    const { entry, garage } = shape.doors ?? {}, c = Math.cos(shape.turn), n = Math.sin(shape.turn), at = (u, v) => [home.x + u * c + v * n, home.z + v * c - u * n], way = ([u, v]) => [u * c + v * n, v * c - u * n];
    const ramp = (d, more) => { const [x, z] = at(d.x, d.z); return { x, z, out: way(d.out), half: d.wide / 2, high: top + d.high - 0.03, ...more }; };
    home.ramps = garage ? [ramp(garage, { half: garage.wide / 2 + 0.3, flat: 0.5, long: 4.6, soft: 0.9 })] : [];
    const low = entry && shape.land ? lies(shape.land)(entry.x + entry.out[0] * 1.2, entry.z + entry.out[1] * 1.2) : 0, list = entry ? steps(entry, low) : [];
    home.stairs = list.map((s) => { const [x, z] = at(s.x, s.z); return { ...s, x, z, turn: Math.atan2(-way(entry.out)[1], way(entry.out)[0]), low: top + low, high: top + s.high }; });
    home.built = [...home.ramps, ...(list.length ? [ramp(entry, { half: 0.85, flat: list[0].deep, long: list.reduce((s, q) => s + q.deep, 0) + 0.15, soft: 0.05 })] : [])];
  }

  /** The steps in front of a door: boxes of concrete that nothing breaks. */
  #steps({ stairs }) {
    const at = [], kind = [], g = new BufferGeometry();
    for (const { x, z, wide, deep, low, high, turn } of stairs) {
      const c = Math.cos(turn), s = Math.sin(turn), p = (a, y, b) => [x + a * c + b * s, y, z - a * s + b * c], X = deep / 2, Z = wide / 2, y0 = low - 0.5, side = (a, b, d, e) => { for (const q of [a, b, d, a, d, e]) { at.push(...q); kind.push(0.42); } }; // a: away from the house
      side(p(-X, high, -Z), p(-X, high, Z), p(X, high, Z), p(X, high, -Z));
      side(p(X, y0, -Z), p(X, high, -Z), p(X, high, Z), p(X, y0, Z));
      side(p(-X, y0, Z), p(X, y0, Z), p(X, high, Z), p(-X, high, Z));
      side(p(X, y0, -Z), p(-X, y0, -Z), p(-X, high, -Z), p(X, high, -Z));
    }
    for (const [name, k, list] of [['position', 3, at], ['kind', 1, kind], ['yard', 3, null], ['cover', 2, null]]) g.setAttribute(name, new BufferAttribute(new Float32Array(list ?? at.length / 3 * k), k));
    g.computeVertexNormals();
    const m = new Mesh(g, this.#soilAt(stairs[0].x, stairs[0].z));
    m.visible = false;
    m.receiveShadow = true;
    return m;
  }

  /** The ground of a house is in the picture, or not. */
  #shown(lot, on) { for (const m of [lot.dirt, lot.edge, lot.steps]) if (m) m.visible = on; }

  /** Nobody needs it anymore. */
  #unlot(id) { const lot = this.#lots.get(id); if (!lot) return; for (const m of [lot.dirt, lot.edge, lot.steps]) if (m) { this.things.remove(m); m.geometry.dispose(); } this.#lots.delete(id); }

  /** As long as a house stands the ground goes up to its walls. Once it breaks, it is as deep there as the floor, like it is for what falls. */
  #dig(lot, open) {
    const h = lot?.dirt.userData.high;
    if (!h || lot.open === open) return;
    lot.open = open;
    const { position } = lot.dirt.geometry.attributes, y = h[open ? 1 : 0];
    for (let i = 0; i < y.length; i++) position.array[3 * i + 1] = y[i];
    position.needsUpdate = true;
  }

  /** From what height on Google's picture may go there. */
  #opens({ home, top }) {
    const others = this.#next2(home);
    this.gap.keep(home.out, home.plan?.floor ? (x, z) => this.#sill(x, z, 0, top, home) : this.#deep(top), 4.2, (x, z, d) => (d > 0.6 && others.some((o) => within(o.out, x, z)) ? Infinity : this.#sill(x, z, d, top, home)));
  }

  /** The color of its walls, from Google's picture. It has to be whole there for that. */
  #paint(home, shape, top) {
    const { poly, turn, floors, H } = shape, known = this.world.open && floors > 4 && wallColor(shape); // that one is painted like ours, see looks() in facade.js, and most of its wall is windows
    if (known) return this.hues.set(home.id, known);
    if (this.world.open && floors > 4) return -1;
    const X = poly.map((p) => p[0]), Z = poly.map((p) => p[1]);
    return this.hues.take(home.id, this.group.matrixWorld, { x: home.x, y: top, z: home.z, turn, lo: [Math.min(...X), Math.min(...Z)], hi: [Math.max(...X), Math.max(...Z)], high: floors * H }, (target, cam) => this.terrain.plain(target, cam, this.light));
  }

  /** And all that the picture shows of it, for its pieces to wear. The walls of a house only get their color: from close by its boards, doors and windows look better than the picture. tall: how high it is with all that is on it. */
  #portray(home, shape, top, tall) {
    if (this.world.open) return; // that map and its pieces are painted alike anyway
    const { poly, turn } = shape, X = poly.map((p) => p[0]), Z = poly.map((p) => p[1]), lo = [Math.min(...X), Math.min(...Z)], hi = [Math.max(...X), Math.max(...Z)], walls = !['house', 'shed', 'tank', 'canopy', 'egg'].includes(shape.kind), needs = (id) => this.built.some((b) => b.home?.id === id) || this.aside.list.some((r) => r.item.home?.id === id) || this.#fronts.has(id);
    this.portraits.take(this.hues.of(home.id), home.id, this.group.matrixWorld, { x: home.x, y: top, z: home.z, turn, lo, hi, high: tall, times: walls ? slices(poly, lo, hi) : 1 }, (target, cam) => this.terrain.plain(target, cam, this.light, 4), walls, needs, async () => { const r = rest(); if (r) await r; }).catch((err) => console.warn('A portrait:', err.message));
  }

  // ------------------------------------------------ the street around it

  /** Ours take the place of Google's all around the house one aims at, the closest first, one after the other and beside everything else. Only plain houses the laser has measured, and none that stand wall to wall: there Google's are better than what we know. */
  async #line2(center) {
    const run = this.#run, { town } = this, gone = () => !this.on || !this.#runs(run) || this.film || this.#still || this.#row.home !== center, most = this.fine ? SITES : 8;
    await this.#planting;
    if (gone() || !(await this.#reach(new Vector3(town.put(center).x, this.#arena?.y ?? this.#in(this.#eye, _w).y, center.z), 20, gone))) return false;
    for (const { home } of town.near(center.x, center.z, this.fine ? ROW : 0.6 * ROW)) {
      for (let i = 0; i < 15 && this.moving && !gone(); i++) await new Promise((ok) => { setTimeout(ok, 100); }); // whatever falls comes first
      if (gone()) return false;
      if (this.#fronts.size >= most) { const old = [...this.#fronts].map(([id, f]) => [Math.hypot(f.home.x - center.x, f.home.z - center.z), id]).sort((a, b) => b[0] - a[0])[0]; if (old[0] > 1.6 * ROW) this.#google(old[1]); } // those of another place make room
      const plan = this.#fronts.size < most && !this.#fronts.has(home.id) && home.b.scan && town.plan(home);
      if (!plan || (plan.kind !== 'house' && plan.kind !== 'shed') || plan.parts.length > 1 || plan.floors > 4 || !this.#known(home, home.r + 5) || town.near(home.x, home.z, home.r + 2).some((o) => o.home !== home && home.out.some(([x, z]) => beside(o.home.out, x, z) < 0.6))) continue;
      await this.#way(plan);
      const cooked = await this.#ask({ do: 'front', real: { plan, part: 0 } }, this.cook);
      if (gone()) return false;
      await this.#inLine(() => (gone() ? null : this.#face(home, cooked, gone)), 2);
    }
    return !gone();
  }

  /** Puts one of them there. */
  async #face(home, { look, shape, tall }, gone) {
    if (!this.#on(home.x, home.z) || this.built.some((b) => b.home === home && b.seen)) return;
    this.town.put(home);
    if (!this.#lots.has(home.id)) await this.#align(home);
    if (!this.#lots.has(home.id)) home.sink = shape.sink ?? 0;
    const top = this.#lots.get(home.id)?.top ?? this.#around(home);
    if (top === null || gone()) return;
    this.#hollow();
    const paint = this.#paint(home, shape, top);
    this.#portray(home, shape, top, tall);
    const lot = this.#lots.get(home.id) ?? await this.#ground(home, top, gone, shape);
    if (!lot || gone() || !this.street.put(home.id, look, [home.x, top, home.z], shape.turn, paint)) return;
    this.street.show(home.id, false);
    this.#fronts.set(home.id, { home, top, size: Math.min(60, home.r), tall, at: [home.x, top, home.z], columns: this.#shell(home, top, 0), fade: 0, open: 0, on: false, since: this.#blast ? this.clock : Infinity });
  }

  /** Google's picture goes there, as far as most says. */
  #open2(f, most = 255) { this.gap.column(f.columns, f.top - 4, f.top + f.tall + 14, most); }

  /** What of the holes in Google's picture is filled with something of ours: nothing flies through there. */
  #firm() { this.gap.firm([...this.#fronts.values()].filter((f) => f.on).map((f) => f.columns), this.built.flatMap((b) => (b.trees ? [b.columns] : []))); }

  /** One of them goes when the whole house behind it breaks, and comes back when that is whole again. */
  #fronted() {
    let any = false;
    for (const [id, f] of this.#fronts) {
      const mine = this.built.filter((b) => b.home?.id === id), there = this.film ? this.clock >= f.since : f.since < Infinity, on = there && !mine.some((b) => b.seen) && (mine.length > 0 || !this.#ruins.has(`${id}/0`));
      if (on === f.on) continue;
      any = true;
      if (on) this.#shown(this.#lots.get(id), true);
      f.on = on;
      this.street.show(id, on);
      this.#dig(this.#lots.get(id), !on);
    }
    if (any) { this.#firm(); this.#shaded = ''; }
  }

  /** Google's are back. stay: only those that nobody has seen yet. */
  #unfront(stay = false) {
    for (const [id, f] of [...this.#fronts]) if (!stay || !f.on) this.#google(id);
    if (!stay) this.street.clear();
    this.#blast = null;
    this.#row = { home: null, done: true, at: 0 };
  }

  /** One of them is Google's again. */
  #google(id) {
    const f = this.#fronts.get(id);
    this.#fronts.delete(id);
    this.street.drop(id);
    if (!this.#kin(id)) this.#unlot(id);
    if (f.since < Infinity) this.#shut(f.columns);
  }

  /** Has a house stand where Google's stands (see town.js). */
  #align(home) { if (this.town.plan(home)?.own || home.plan?.fit || home.plan?.kind === 'bridge' || fitting(home)) return null; // a large one stands where the laser had it, and its walls go to the picture one by one
    const { raw, x, z, half } = this.#on(home.x, home.z)?.land ?? NONE, n = SIZES.grid; return this.town.align(home, (u, v) => { const i = Math.floor((u - x + half) / (2 * half) * n), j = Math.floor((v - z + half) / (2 * half) * n), h = i < 0 || j < 0 || i >= n || j >= n ? 0 : raw[(n - 1 - j) * n + i]; return h > 0 ? h : null; }, raw); }

  /** How high the ground is around a house. There are trees, cars and neighbors, so what counts is the lower part of what one finds. */
  #around(home, land) { // land: the ground at one of the places, or whichever counts there
    if (home.plan?.rows) return this.#in(this.world.toWorld(home.lat, home.lon, home.plan.sea)).y; // it was measured to the centimeter
    const { out } = home, all = [], own = this.town.plan(home)?.own, known = !own && this.town.rise(home, home.x, home.z) !== null; // a landmark stands on what is around most of it: a deck, not the street far below it
    let none = 0;
    out.forEach(([a, b], i) => { const [c, d] = out[(i + 1) % out.length], l = Math.hypot(c - a, d - b) || 1, u = (c - a) / l, v = (d - b) / l; for (let t = 1; t < l; t += 1.5) for (const far of [2.5, 4, 6, 9]) { const x = a + u * t - v * far, z = b + v * t + u * far, h = this.#landAt(x, z, land); if (h !== null) all.push(known ? h - this.town.rise(home, x, z) : h); else none++; } });
    return all.length <= none ? null : known ? foot(all) : all.sort((a, b) => a - b)[Math.floor(all.length * (own ? 0.5 : 0.13))]; // in a row of houses only the front and the back are open
  }

  /** The same out of the picture itself, for a large building the physics knows the ground around only here and there. Where it was hit is no floor: that may be its roof. */
  async #footOf(home) {
    const { out } = home, all = [], known = this.town.rise(home, home.x, home.z) !== null, sides = out.map(([a, b], i) => { const [c, d] = out[(i + 1) % out.length], l = Math.hypot(c - a, d - b) || 1; return [a, b, (c - a) / l, (d - b) / l, l]; }), step = Math.max(3, sides.reduce((s, q) => s + q[4], 0) / 20);
    let t = step / 2;
    for (const [a, b, u, v, l] of sides) {
      for (; t < l; t += step) for (const far of [4, 9]) {
        const r = rest();
        if (r) await r;
        const x = a + u * t - v * far, z = b + v * t + u * far, at = this.#out(new Vector3(x, 0, z)), h = this.world.floorAt(at.x, at.z), up = known ? this.town.rise(home, x, z) : 0;
        if (Number.isFinite(h) && up !== null) all.push(this.#in(at.setY(h)).y - up);
      }
      t -= l;
    }
    return all.length < 6 ? null : known ? foot(all) : all.sort((a, b) => a - b)[Math.floor(all.length * 0.13)];
  }

  /** A blast breaks the windows around, also those that are only in Google's picture: the glass rains out of the walls that look at it, floor by floor, as soon as the blow is there. How many of them break: half where it still breaks other things, ten times that far one out of two, and then soon none at all. */
  #glazier([x, y, z], reach) {
    if (reach < 7 || !this.#grounds.length) return;
    const eye = this.#in(this.#eye), half = 9 * reach, walls = [], own = new Set([...this.#lots.keys(), ...this.built.map((b) => b.home?.id), ...this.aside.list.map((s) => s.item.home?.id)]);
    let all = 0, worth = 0;
    for (const { home } of this.town.near(x, z, 2 * half)) {
      const { kind } = home.b, { out } = home;
      if (own.has(home.id) || home.none || home.plan?.kind === 'tank' || ['bridge', 'shed', 'parking', 'canopy'].includes(kind)) continue; // panes of ours are pieces of their own
      const top = this.#landAt(home.x, home.z), { land } = this.#on(home.x, home.z) ?? {}, low = (home.foot?.land === land && home.foot ? home.foot : (home.foot = { land, low: this.#around(home) })).low; // at every bang, and it takes a while to find out
      if (top === null || low === null || !(top - low > 2.6)) continue;
      const floors = Math.max(1, Math.round((top - low) / 3.3)), glass = kind === 'works' ? 0.3 : kind === 'church' ? 0.4 : 1;
      out.forEach(([a, b], i) => {
        const [c, d] = out[(i + 1) % out.length], l = Math.hypot(c - a, d - b), u = -(d - b) / l, v = (c - a) / l, dx = x - (a + c) / 2, dz = z - (b + d) / 2, far = Math.hypot(dx, dz), sees = (dx * u + dz * v) / far;
        if (l < 1.6 || !(sees > 0.05)) return;
        const n = glass * Math.sqrt(sees) / (1 + (far / half) ** 4) * floors * l / 2.7, w = n / (25 + Math.hypot(eye.x - a, eye.z - b)); // one from here to there every nine feet
        all += n; worth += w;
        walls.push({ a, b, c, d, u, v, l, low, floors, each: (top - low) / floors, far, n, w });
      });
    }
    const most = Math.min(all, 400);
    walls.sort((p, q) => q.w - p.w).forEach((p, k) => { // so many are shown, more of them where somebody looks from up close
      const { a, b, c, d, u, v, low, floors, each, far } = p, many = Math.min(p.n, most * p.w / worth), list = [], late = Math.hypot(far, low - y) / 343;
      for (let q = Math.floor(many + Math.random()); q > 0; q--) {
        const s = 0.04 + 0.92 * Math.random(), floor = Math.floor(floors * Math.random()), h = low + (floor + 0.55) * each, px = a + (c - a) * s + 0.12 * u, pz = b + (d - b) * s + 0.12 * v, ground = this.#floor(px + 1.5 * u, pz + 1.5 * v, low + 1);
        for (let j = 0; j < 14; j++) { const out0 = 1 + 4 * Math.random(), side = 2.4 * (Math.random() - 0.5); list.push({ p: [px + v * 0.6 * (Math.random() * 2 - 1), h + 0.7 * (Math.random() * 2 - 1), pz - u * 0.6 * (Math.random() * 2 - 1)], v: [u * out0 - v * side, 0.6 * Math.random(), v * out0 + u * side], big: 0.07 + 0.38 * Math.random() ** 2.5, flat: 0.1, made: h - ground > 5 ? RAIN : MADE.glass, floor: ground }); }
      }
      if (list.length) this.bits.send(list, this.#t1 + late);
      if (k < 5 && many > 2) this.#rings.push({ at: this.#t1 + rested.s + late + 0.25 * k, p: [(a + c) / 2, low + 0.5 * floors * each, (b + d) / 2], loud: Math.min(0.9, 0.35 + 0.02 * many) });
    });
    if (!this.film && all >= 1) this.bill.windows(Math.round(all));
  }
  #rings = []; // glass that will be heard: { at: when, p: where, loud }

  /** Is there nothing to see of a house in Google's picture? Then it was a shadow, a pool, a trailer that is somewhere else today, or it is gone. */
  #flat(home, land) {
    const low = this.#around(home, land), { out } = home, X = out.map((p) => p[0]), Z = out.map((p) => p[1]), step = Math.max(1, home.r / 9);
    if (low === null) return false;
    let n = 0, high = 0;
    for (let z = Math.min(...Z) + step / 2; z < Math.max(...Z); z += step) for (let x = Math.min(...X) + step / 2; x < Math.max(...X); x += step) { const h = within(out, x, z) ? this.#landAt(x, z, land) : null; if (h === null) continue; n++; if (h > low + 1.5) high++; }
    return n > 5 && high < 0.25 * n;
  }

  /** The bare ground of an open house: level inside, and just under Google's ground all around, also under trees, where Google has none. So nobody looks into nothing. Worked out in the background, see bare.js. Gives the mesh, and how high it is along the walls for #level(). */
  async #dirt(home, top) {
    const shape = this.town.plan(home), { out, corner, sink = 0, ramps = [], built = [] } = home, X = out.map((p) => p[0]), Z = out.map((p) => p[1]), room = WIDE + 9, off = (g) => Math.max(Math.abs(g.x - home.x), Math.abs(g.z - home.z));
    if (shape.floor) return { dirt: await this.#under2(home, top), rim: null };
    const lands = this.#spanning(home.x, home.z, home.r + room).sort((a, b) => off(b) - off(a)).map((g) => g.land), seen = crop(lands, 2 * HALF / SIZES.grid, [Math.min(...X) - room, Math.min(...Z) - room, Math.max(...X) + room, Math.max(...Z) + room]);
    const { at, index, normal, cover, deep, stand, rim } = await this.world.work({ job: 'plot', out, others: this.#next2(home).map((o) => o.out), corner, sink, g: shape.own ? null : home.b.scan?.g ?? null, top, own: Boolean(shape.own), deep: Boolean(shape.land), close: Boolean(this.world.open), ramps, built, seen }, [seen.px.buffer]);
    const g = new BufferGeometry(), n = at.length / 3;
    for (const [name, a, k] of [['position', at, 3], ['normal', normal, 3], ['kind', new Float32Array(n), 1], ['yard', new Float32Array(3 * n), 3], ['cover', cover, 2]]) g.setAttribute(name, new BufferAttribute(a, k)); // garden() knows more about the last two
    for (let i = 0; i < n; i++) g.attributes.yard.setXYZ(i, ...LAWN);
    g.setIndex(new BufferAttribute(index, 1));
    return { dirt: this.#soiled(g, home, deep && [stand, deep]), rim };
  }
  /** Such a mesh in the scene, where nobody sees it yet. high: how high its corners are as long as the house stands, and once it is open. */
  #soiled(g, { x, z }, high) {
    const m = new Mesh(g, this.#soilAt(x, z));
    if (high) m.userData.high = high;
    m.visible = false;
    m.receiveShadow = true;
    this.things.add(m);
    return m;
  }
  /** The same under a bridge: the slope just goes on there, and only where Google's ground begins it stays below that. */
  async #under2(home, top) {
    const { out } = home, others = this.#next2(home), { floor, open } = this.town.plan(home), xs = spread2(out.map((p) => p[0])), zs = spread2(out.map((p) => p[1])), nx = xs.length, n = nx * zs.length, at = new Float32Array(3 * n), yard = new Float32Array(3 * n), cover = new Float32Array(2 * n), kind = new Float32Array(n);
    for (const [j, z] of zs.entries()) for (const [i, x] of xs.entries()) {
      if (i % 24 === 0) { const r = rest(); if (r) await r; }
      const k = j * nx + i, is = within(out, x, z), d = is ? 0 : beside(out, x, z), [h, wet, seen, low] = below(floor, x - home.x, z - home.z), y = top + (h - low > 2.2 ? low : h), off = Math.max(0, Math.min(1, (d - 0.8) / 0.9)), house = !is && this.#earth(x, z, d, top, home) > top + 0.4 && others.some((o) => within(o.out, x, z));
      at.set([x, y - (seen || (d > 0 && open) ? 0.4 : 0.05) - off * (Math.max(0, y - (this.#lowest(x, z, 0.6) ?? y)) + 0.08 + 0.02 * d) - (is || house ? 0 : 0.1 + 0.02 * d), z], 3 * k); // under a landmark that hangs over the picture's ground that is seen as long as it is there
      kind[k] = wet ? 0.05 : 0;
      yard.set(wet ? [0.035, 0.05, 0.05] : [0.13, 0.12, 0.1], 3 * k);
      cover[2 * k] = 1; // there is no ground of its own under a bridge, only what goes on under it
    }
    const g = new BufferGeometry();
    for (const [name, a, k] of [['position', at, 3], ['kind', kind, 1], ['yard', yard, 3], ['cover', cover, 2]]) g.setAttribute(name, new BufferAttribute(a, k));
    g.setIndex(new BufferAttribute(net(nx, zs.length), 1));
    { const r = rest(); if (r) await r; }
    g.computeVertexNormals();
    return this.#soiled(g, home, null);
  }

  /** Lawn, driveway, walks: the ground around an open house gets the colors it has in the aerial photo. */
  async #garden({ home, dirt }) {
    const photo = await piece(home, 16);
    if (!photo || !dirt.parent) return;
    const { out, corner } = home, { position, yard, cover } = dirt.geometry.attributes, { s, x, z, nx, nz, p } = home.b.scan ?? {};
    const got = await this.world.work({ job: 'yard', position: position.array.slice(), out, corner, lean: Math.min(3, 0.9 + 0.06 * (this.town.plan(home).tall || 6)), scan: p ? { s, x, z, nx, nz, p } : null, photo }, [photo.data.buffer]);
    if (!dirt.parent) return;
    yard.array.set(got.yard);
    cover.array.set(got.cover);
    yard.needsUpdate = cover.needsUpdate = true;
  }

  /** Where the ground, or a house next door, goes on higher up right behind the wall of an open house, Google's shell has nothing: there comes a wall of earth and stone, or the brick wall between two houses. */
  async #edges(lot) {
    const { home, top } = lot, land = this.#on(home.x, home.z)?.land;
    if (!land) return;
    const { out } = home, { raw, x, z, half } = land, n = SIZES.grid, at = [], kind = [], index = [], rows = home.plan?.rows, tone = (home.plan?.face ?? [0.27, 0.26, 0.24]).map((v) => 0.7 * v);
    const high = (u, v) => { const i = Math.floor((u - x + half) / (2 * half) * n), j = Math.floor((v - z + half) / (2 * half) * n), h = i < 0 || j < 0 || i >= n || j >= n ? 0 : raw[(n - 1 - j) * n + i]; return h > 0 ? h - 5000 : top; };
    for (const [q, [a, b]] of out.entries()) {
      const [c, d] = out[(q + 1) % out.length], l = Math.hypot(c - a, d - b), u = (c - a) / l, v = (d - b) / l, m = Math.max(1, Math.round(l / 0.8));
      for (let k = 0; k < m; k++) {
        const r = rest();
        if (r) await r;
        const s = (k + 0.5) / m * l, p = (far) => [a + u * s - v * far, b + v * s + u * far], next = this.town.near(...p(0.9), 0.35).find((o) => o.home !== home)?.home; // out of the wall is [-v, u]
        let to = top, what = 0, from = top - 0.4;
        if (rows) { // a bridge: behind its end the road goes on over earth, or it is the next piece of the deck, and Google's is hollow
          const [x1, z1] = p(0), y = top + rows.reduce((q, r) => { const d = Math.hypot(home.x + r.x - x1, home.z + r.z - z1); return d < q[0] ? [d, r.y] : q; }, [Infinity, 0])[1], g = this.#earth(x1, z1, 0, top, home), h = [0.9, 1.6, 2.4].map((far) => high(...p(far))).sort((c1, c2) => c1 - c2)[1], over = this.#earth(...p(3), 0, top, home) > y - 2.2;
          if (next?.b.kind === 'bridge' && !over) { if (this.built.some((o) => o.home === next && o.seen) || this.#ruins.has(`${next.id}/0`) || h < y - 1.3 || (h > y + 1.2 && q !== rows.length - 1 && q !== out.length - 1)) continue; from = y - 1.65; to = Math.min(h, y) - 0.05; what = 0.34; } else if (q !== rows.length - 1 && q !== out.length - 1) continue; else { from = g - 0.4; to = Math.min(h, over ? y : g + 2.6) - 0.12; }
          if (to < from + 0.5) continue;
        } else if (next) { if (this.#lots.has(next.id)) continue; const shape = this.town.plan(next); to = Math.min(high(...p(1)), high(...p(1.8)), top + (shape.tall || 0) - (shape.rise || 0) + 1) - 0.25; what = 1; } else { const l = [1.2, 2.2, 3.5, 5, 7, 10].map((far) => high(...p(far))).sort((g, h) => g - h); to = Math.min(top + 2.6 + (home.sink ?? 0), l[4] - l[1] < 1.5 ? l[0] : Math.min(l[0], top + 1 + (home.sink ?? 0))) - 0.12; const up = this.town.rise(home, ...p(1.6)); if (up !== null) to = Math.min(to, top + up); } // trees are rough, ground is not, and nobody builds right under a cliff
        if (!rows && to < top + 0.7) continue;
        const o = at.length / 3, e = 0.03, [s0, s1] = [k / m * l, (k + 1) / m * l], x0 = a + u * s0 - v * e, z0 = b + v * s0 + u * e, x1 = a + u * s1 - v * e, z1 = b + v * s1 + u * e;
        at.push(x0, from, z0, x1, from, z1, x1, to, z1, x0, to, z0);
        for (let i = 0; i < 4; i++) kind.push(0.25 + what * 0.5);
        index.push(o, o + 1, o + 2, o, o + 2, o + 3, o, o + 2, o + 1, o, o + 3, o + 2);
      }
    }
    if (!lot.dirt.parent) return; // cleared away in the meantime
    if (lot.edge) { this.things.remove(lot.edge); lot.edge.geometry.dispose(); lot.edge = null; }
    if (!index.length) return;
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(new Float32Array(at), 3));
    g.setAttribute('kind', new BufferAttribute(new Float32Array(kind), 1));
    for (const [name, k] of [['yard', 3], ['cover', 2]]) g.setAttribute(name, new BufferAttribute(new Float32Array(kind.length * k), k));
    if (rows) for (let i = 0; i < kind.length; i++) g.attributes.yard.setXYZ(i, ...tone); // the concrete of that bridge
    g.setIndex(index);
    const flat = g.toNonIndexed();
    flat.computeVertexNormals();
    g.dispose();
    lot.edge = new Mesh(flat, this.#soilAt(home.x, home.z));
    lot.edge.visible = lot.dirt.visible;
    lot.edge.receiveShadow = true;
    this.things.add(lot.edge);
  }

  /** Something broke. What stands next to it may get that on its head, so it is made ready, and one watches out for it. */
  #neighbors() {
    const cells = new Map(), list = [], add = (all) => { for (const x of all) if (!list.some((y) => y.name === x.name)) { const old = this.#next?.list.find((y) => y.name === x.name); list.push({ ...x, load: old?.load ?? 0, high: old?.high ?? (this.#lots.get(x.home.id)?.top ?? this.#around(x.home) ?? Infinity) + x.shape.tall + 2 }); } };
    for (const b of this.built) if (b.trees) { for (const t of b.trees) if (t.down) add(this.#beside(null, t.x, t.z, 0.9 * t.h)); } else if (b.seen) add(this.#beside(b.home, b.at[0], b.at[2], 5 + 0.35 * b.tall, b.size));
    list.sort((x, y) => x.far - y.far).splice(24);
    list.forEach(({ home, box, shape }, k) => {
      const c = Math.cos(shape.turn), s = Math.sin(shape.turn), all = box ? [[0, 1], [2, 1], [2, 3], [0, 3]].map(([i, j]) => [home.x + box[i] * c + box[j] * s, home.z - box[i] * s + box[j] * c]) : home.out, X = all.map((p) => p[0]), Z = all.map((p) => p[1]), col = (v) => Math.floor(v / 2);
      cover(home.out, 2.5, [1, 1, 2, 2], [col(Math.min(...X) - 3), col(Math.min(...Z) - 3), col(Math.max(...X) + 3), col(Math.max(...Z) + 3)], (i, j, x, z) => {
        const u = (x - home.x) * c - (z - home.z) * s, v = (x - home.x) * s + (z - home.z) * c, key = square(i, j);
        if (!cells.has(key) && (!box || (u > box[0] - 2 && u < box[2] + 2 && v > box[1] - 2 && v < box[3] + 2))) cells.set(key, list[k]);
      });
    });
    this.#next = list.length ? { cells, list } : null;
    for (const h of list.slice(0, 4)) if (h.far < 14) this.#cook(h.name, { plan: this.town.plan(h.home), part: h.part }).catch(() => {});
  }

  /** Does anything fall on a house that is still whole? */
  #falling(pose) {
    const g = this.#next, B = this.#base, L = this.blocks.look.image.data, step = 6, dt = Math.max(1 / 240, this.#t1 - this.#t0), old = this.older;
    if (!g) return;
    const look = (x, y, z, i, kg) => { const h = g.cells.get(square(Math.floor(x / 2), Math.floor(z / 2))); if (!h || h.up || y > h.high) return; h.load += kg * ((x - old[8 * i]) ** 2 + (y - old[8 * i + 1]) ** 2 + (z - old[8 * i + 2]) ** 2) / (dt * dt) / 2; if (h.load < 9e4) return; h.up = true; this.#wake(h, new Vector3(x, y, z), false).then((b) => { if (b) this.#neighbors(); }); };
    this.#offset = (this.#offset + 1) % step;
    for (const b of this.built) if (b.first !== undefined) for (let i = b.first + this.#offset; i < b.first + b.n; i += step) { const o = 8 * i; if (pose[o + 3] < 0.75 && Math.abs(pose[o] - B[o]) + Math.abs(pose[o + 1] - B[o + 1]) + Math.abs(pose[o + 2] - B[o + 2]) > 1.2) look(pose[o], pose[o + 1], pose[o + 2], i, L[16 * i] * L[16 * i + 1] * L[16 * i + 2] * HEAVY[L[16 * i + 3]]); }
    for (const [id, i] of this.#single) if (id > 0) look(pose[8 * i], pose[8 * i + 1], pose[8 * i + 2], i, this.#balls.get(id)?.arm.mass ?? 0);
  }
  /** One building is cleared away. */
  #drop(b, stays = false) { // stays: but not out of the picture
    this.built = this.built.filter((x) => x !== b);
    if (stays) b.unpin(); else this.#free(b);
    if (b.seen) this.#ruins.add(b.kind);
    if (b.first === undefined) return;
    this.worker.postMessage({ do: 'drop', first: b.first });
    this.tape.drop(b);
    for (let i = b.first; i < b.first + b.n; i++) this.#base.set([0, -5000, 0, 1, 0, 0, 0, 1], 8 * i);
    for (const t of [this.older, this.newer]) t.set(this.#base.subarray(8 * b.first, 8 * (b.first + b.n)), 8 * b.first);
    this.blocks.drop(b.first, b.n);
    this.#fires = this.#fires.filter((f) => f.i < b.first || f.i >= b.first + b.n);
    this.#pools = this.#pools.filter((f) => f.i < b.first || f.i >= b.first + b.n);
    this.#leaking.delete(b.kind);
    this.blaze.forget(b.first, b.n); // the next one there is fresh wood
    for (let i = b.first; i < b.first + b.n; i++) { this.#charred.delete(i); this.#ashes.delete(i); }
    this.#tally();
  }

  /** For when one looks into the sky: a bit ahead of the drone. */
  #ahead(dir, drone) {
    const flat = new Vector3(dir.x, 0, dir.z);
    if (flat.lengthSq() < 1e-3) flat.set(Math.sin(drone.yaw), 0, -Math.cos(drone.yaw));
    const x = drone.pos.x + flat.normalize().x * 60, z = drone.pos.z + flat.z * 60, y = this.world.floorAt(x, z);
    return y === null ? null : new Vector3(x, y, z);
  }

  /** Builds it where one looks, facing the drone. first: in the open, ahead of the drone. Resolves to a line that says why not, or to nothing. */
  async build(ray, drone, first = false) {
    if (this.failed) return `The physics does not run: ${this.failed}`;
    if (this.kind === 'cable') { this.picking = false; return this.hang(drone); }
    if (this.#building) return '';
    this.#building = true;
    this.picking = !first; // the see-through one stays until the real one stands
    const round = this.#since0, off = () => round !== this.#since0 || !this.on; // cleared away in the meantime
    try {
      const { world, kind } = this, plan = PLANS[kind], half = Math.max(...plan.pad) / 2, t0 = performance.now(), ready = this.#cook(kind);
      if (first) { this.fixed = this.site = await this.#open(ray, drone); this.picking = true; }
      while (this.site?.kind !== kind || this.#taking) { if (performance.now() - t0 > 1500) break; this.#look(ray, drone); await new Promise(requestAnimationFrame); }
      let site = this.site;
      if (site?.kind !== kind) return 'No level ground there';
      this.fixed = site;
      const spot = this.#out(new Vector3(...site.at)), unpin = world.pin(spot, half + 10), at = _w.fromArray(site.at).clone();
      await Promise.all([world.fineAt(spot, half, 3000), ready]); // now Google's finest ground is there, so look once more how high it is
      if (off()) return unpin() ?? '';
      const g = await this.terrain.take(this.group.matrixWorld, site.at, half + 16, 2 * Math.ceil(half + 16) * 3);
      if (off()) return unpin() ?? '';
      const l = g.level(site.at[0], site.at[2], ...plan.pad, site.turn);
      if (l && l.high - l.low < 4) site = { ...site, at: [site.at[0], l.high + 0.12, site.at[2]], low: l.low };
      const item = { kind, at: site.at, low: site.low ?? site.at[1] - 1, turn: site.turn, size: half, tall: this.cooked.get(kind).tall, unpin };
      if (this.own.filter((b) => !b.home).length >= PADS) await this.#putAway(this.#calmest((b) => !b.home && !b.trees && !b.car) ?? this.own.find((b) => !b.home));
      if (off()) return unpin() ?? '';
      if (this.#known(at, half + 4)) await this.#inLine(() => (off() ? null : this.#survey(this.#on(at.x, at.z)))); else await this.#go(at.clone(), 2600, half + 4);
      if (off()) return unpin() ?? '';
      if (!this.#known(at, half + 2)) return unpin() ?? 'No level ground there';
      this.#needs(at, 6000);
      this.built.push(item);
      const no = await this.#stand(item);
      if (off()) return '';
      if (no) { unpin(); this.built = this.built.filter((b) => b !== item); } else for (const g of this.#spanning(at.x, at.z, 2 * half)) this.#tellGround(g); // its concrete counts
      return no;
    } catch (err) { return `The physics does not run: ${err.message}`; } finally { this.#building = false; this.fixed = null; this.picking = false; this.site = null; this.#lastKey = ''; }
  }

  get building() { return this.#building; }

  /** Seconds since the last block fell out of its place. */
  get calm() { return this.clock - this.#fell; }

  /** on: a headset is on. Its pictures must not wait for the workshop, so from now on that only works when go() says so. */
  byHand(on) { this.#hand = on; this.cook?.postMessage({ do: 'hand', on }); }

  /** Right after a picture for the headset: the graphics card has a moment for the workshop. A step takes 2 milliseconds, and the physics comes first, unless somebody waits for a house. */
  go() {
    this.#beats++;
    const rests = !this.#awake || this.#dozes, n = this.#waking.size ? (rests ? 4 : this.#pace.had < 2 ? 3 : 2) : rests ? 2 : this.#pace.had < 2 && this.#beats % 3 === 0 ? 1 : 0;
    if (n) this.cook?.postMessage({ do: 'go', n });
  }

  /** Is a house hit that the physics does not have yet, or is something on its way to one? */
  get owes() { return this.on && !this.film && (this.#owed.size > 0 || this.#held > 0 || this.#waking.size > 0 || this.#jobs.some((j) => j.rank < 2)); }

  /** Is something on its way, or falling right now? */
  get tense() { return this.on && !this.film && (performance.now() < this.#tense || (this.#awake && this.calm < 1.5)); }

  /** Has it put up. When there is no room, something that has been at rest for a long time stays where it is, but only in the picture. */
  async #stand(item, room = true) {
    let no = await this.#raise(item);
    for (let k = 0; no && room && k < 4 && await this.#roomFor({ kind: item.kind }, (b) => b !== item); k++) no = await this.#raise(item);
    return no;
  }
  /** Has it put up, and shows it. */
  async #raise(item) {
    const run = this.#run;
    if (item.raised === run) return ''; // it is on its way already
    item.raised = run;
    const { built } = await this.#ask({ do: 'build', kind: item.kind, made: this.cooked.get(item.kind)?.made, at: item.at, turn: item.turn, run });
    if (run !== this.#run || !built) return '';
    if (built.no) { item.raised = undefined; return 'That is all it can hold'; }
    Object.assign(item, { first: built.first, n: built.n, stamp: built.stamp, mass: built.mass, bonds: built.bonds, slot: this.#slot(item), came: performance.now() });
    this.#show(item);
    this.#shaded = ''; // it throws a shadow from now on
    this.#keep(item);
    this.#belated(item);
    if (!item.trees && !this.smoke.on && !this.#awaits) this.#air({ x: item.at[0], y: item.at[1] + 1, z: item.at[2] }); // never away from something that comes down right now
    return '';
  }

  #blows = []; // what blew up lately: { p, reach, out, far, tear, t: when }
  #felt = new Map(); // houses and parts of them: until when they have felt all of it
  /** What blew up beside a house or a grove, and it does not know that yet. at: where it stands, size: how wide the trees are. */
  #missed({ kind, home, trees, at, size, tall }) {
    const past = this.#felt.get(kind) ?? -Infinity;
    return this.film || (!home && !trees) ? [] : this.#blows.filter((q) => q.t > past && along(q).some(([x, y, z]) => (y < at[1] + tall + q.reach || (q.sat && this.#touches(home, [x, y, z]))) && (home ? (within(home.out, x, z) ? 0 : beside(home.out, x, z)) : Math.hypot(x - at[0], z - at[2]) - size) < q.reach));
  }
  /** Did it go off on or in what the picture shows there? That may be some floors higher than what we build: an office has a tower on one end, and we only know how high it is on average. */
  #seated([x, y, z]) {
    if ([[0, 0], [2, 0], [-2, 0], [0, 2], [0, -2]].some(([a, b]) => y < (this.#landAt(x + a, z + b) ?? -Infinity) + 3.5)) return true;
    const home = this.town.near(x, z, 3)[0]?.home, l = home ? Math.hypot(home.x - x, home.z - z) || 1 : 1; // the physics may know that one already, and then the picture's is no ground anymore. But it still stands there until ours breaks
    return Boolean(home) && [0, 2.5].some((k) => { const at = this.#out(new Vector3(x + k * (home.x - x) / l, y, z + k * (home.z - z) / l)), high = this.world.floorAt(at.x, at.z); return high !== null && high !== undefined && at.y < high + 3.5; });
  }
  /** Is that in the house, or at its wall? */
  #touches(home, [x, , z]) { return Boolean(home?.out) && (within(home.out, x, z) || beside(home.out, x, z) < 3); }
  /** What blew up on the skin of a house, or right beside it, does so in its wall or its roof: the picture and the house we build are not on the inch the same, and a blow that comes late cannot find that out by itself. */
  #bites({ home, at, tall }, q) {
    if (q.to) return q; // a line goes through the wall anyway
    const { p: [x, y, z], reach } = q, near = 0.5 * reach, top = at[1] + tall - 0.8, inside = Boolean(home?.out) && within(home.out, x, z); // on a steep street the roof in the picture may be yards higher than ours
    if (!home?.out || (y > top + 0.8 + (inside ? Math.max(6, 1.1 * reach) : near) && !(q.sat && this.#touches(home, q.p))) || y < at[1] - 3) return q;
    if (!inside && beside(home.out, x, z) > near) return q;
    const [u, w] = inside ? [x, z] : onto(home.out, x, z);
    return { ...q, p: [u, Math.min(y, top), w] };
  }
  /** It was not there yet when something blew up beside it. Now it gets its share of that, and nobody had to wait for it. */
  #belated(item) {
    const list = [...(this.#halfway(item.kind)?.item.blows ?? []), ...this.#missed(item)];
    this.#felt.set(item.kind, performance.now());
    this.#owed.delete(item.kind);
    if (list.length) { item.struck = performance.now(); item.waits = (item.waits ?? 0) + Math.min(8, list.length); }
    if (list.length) this.worker.postMessage({ do: 'strike', first: item.first, list: list.slice(-8).map((q) => this.#bites(item, q)).map(({ p, reach, out, far, tear, lift, to, whirl, pull }) => ({ p, reach, out, far, tear, lift, to, whirl, pull })) });
  }
  #owed = new Map(); // houses something hit while there was no room for them in the physics: name -> { h, to, t, near: how close it was, tries }
  /** Is it one of those that lie aside, and still something that can fall? */
  #lies(name) { return this.aside.list.find((r) => r.item.kind === name && r.item.home && !r.item.flat && r.lost < 0.75 * r.item.n) ?? null; }
  /** Is it one that came down without the physics, and still stands? The next blow gets all of it. */
  #halfway(name) { return this.aside.list.find((r) => r.item.flat && !r.item.ruin && r.item.kind === name && r.lost < 0.5 * r.item.n) ?? null; }
  /** Is it one of those that never get back into the physics? Whatever hits them breaks more of what is left right away. */
  #ruined(name) { return this.aside.list.find((r) => r.item.flat && r.item.home && r.item.kind === name && (r.item.ruin || r.lost >= 0.5 * r.item.n)) ?? null; }
  /** One that lies aside, and there is no room for it: what the blows do to what is left of it. */
  #breaks(r, blows) {
    const { item, look, site } = r, { kind, at, turn } = item, now = performance.now(), seed = [...kind].reduce((s, c) => (s * 31 + c.charCodeAt(0)) % 9973, 7), { pose, how, wait, tip, down } = crumble({ look, base: r.pose, blows: blows.map((q) => this.#bites(item, q)).map(({ p, reach, far, to }) => ({ p, reach: far ?? reach, to })), floor: (x, z) => this.#floor(x, z, at[1]), seed });
    this.#felt.set(kind, now);
    this.#owed.delete(kind);
    if (down < 4) return;
    const stand = stood(look, at, turn);
    let gone = 0;
    for (let o = 0; o < pose.length; o += 8) if (Math.abs(pose[o] - stand[o]) + Math.abs(pose[o + 1] - stand[o + 1]) + Math.abs(pose[o + 2] - stand[o + 2]) > 0.5) gone++;
    if (r.id) this.worker.postMessage({ do: 'lose', ids: [r.id] });
    this.bill.undo(item.billed ?? item);
    this.aside.drop(r);
    Object.assign(item, { flat: true, ruin: true, lost: gone, thud: 0 });
    this.#bares(item, pose, stand, gone);
    item.billed = { ...item, first: 0, n: look.length / 16 };
    this.bill.take({ built: [item.billed], now: r.pose, base: stand, look });
    const one = { ...r, id: 0, by: null, pose, kin: null, site: [...at, turn, ...site.slice(4)], down: gone, few: false, stand, least: r.down, fall: { from: this.#onWay(r, how, wait), how, wait, tip } };
    if (tip) this.#cloud(item);
    this.#stows(one);
    this.#ruins.add(kind);
    this.#shaded = '';
    this.#tally();
  }
  /** Whoever stands within reach of something that blew up, and is not in the physics by then, gets its share as soon as there is room. seen: what the physics knew when it happened. had: these got it already. */
  #hurts(bang, seen = Infinity, had = null) {
    const { reach } = bang, met = new Map();
    for (const [x, y, z] of along(bang)) for (const q of this.#targets({ x, y, z }, { boom: { reach: reach / 1.1 }, all: bang.reach > 20, most: 16 })) if (!(met.get(q.name)?.far <= q.far)) met.set(q.name, { ...q, x, y, z });
    for (const { home, part, name, far, x, y, z } of met.values()) {
      if (had?.has(home)) continue;
      const up = this.built.find((b) => b.kind === name && b.first !== undefined); // one that is still looking for room may not find any
      if (up) up.struck = performance.now(); // it may take a while until one sees that
      const over = up && bang.sat && y > up.at[1] + up.tall + 0.5 * reach && this.#touches(home, bang.p); // it hit the picture's roof, and ours is below that
      if (up && (up.stamp > seen || over)) { const { p, reach: big, out, far: all, tear, lift, to, whirl, pull } = this.#bites(up, bang); this.#felt.set(name, performance.now()); up.waits = (up.waits ?? 0) + 1; this.worker.postMessage({ do: 'strike', first: up.first, list: [{ p, reach: big, out, far: all, tear, lift, to, whirl, pull }] }); } // it came a moment after that, or is lower than it looks
      const ruin = !up && this.#ruined(name);
      if (ruin) { const q = { p: bang.p, reach, far: bang.far, to: bang.to }, more = this.#sore.get(name); if (more) more.blows.push(q); else this.#sore.set(name, { blows: [q], t: performance.now() }); continue; }
      if (up || this.#owed.has(name) || (this.#ruins.has(name) && !this.#lies(name) && !this.#halfway(name))) continue;
      const top = this.#lots.get(home.id)?.top ?? this.#around(home);
      if (top === null || y < top + this.town.plan(home).tall + reach || (bang.sat && this.#touches(home, bang.p))) this.#owed.set(name, { h: { home, part, name }, to: new Vector3(x, y, z), t: performance.now(), near: far / reach, tries: 0 });
    }
  }
  #sore = new Map(); // ruins that got something again: name -> { blows, t }
  /** What lies in ruins already takes the next blows a moment later, all of them in one go, and one ruin per picture: each takes a millisecond or two, and under a carpet of bombs all of them would be due at once. */
  #worse() {
    if (this.film) return;
    const now = performance.now();
    for (const [name, { blows, t }] of this.#sore) {
      if (now - t < 50) return; // the oldest comes first
      this.#sore.delete(name);
      const ruin = this.#ruined(name);
      if (ruin) { this.#breaks(ruin, blows); return; }
    }
  }
  #missing = []; // { bang, had: who was known there, t }
  /** Something blew up where nobody knows yet who stands there: everybody who turns up on the list gets the blow after all. */
  #unheard(bang) {
    const [x, y, z] = bang.p, now = performance.now();
    if (!this.#dark2({ x, z }, Math.min(60, bang.reach + 4))) return;
    this.#missing.push({ bang, had: new Set(this.town.near(x, z, bang.reach + 30).map(({ home }) => home)), t: now });
    if (this.#missing.length > 300) this.#missing.shift();
    this.#listed({ x, y, z }, 60);
  }
  #hears() {
    if (!this.#missing.length || this.film) return;
    const now = performance.now(), heard = [];
    this.#missing = this.#missing.filter((q) => { const [x, , z] = q.bang.p; if (this.town.knows(x, z, Math.min(60, q.bang.reach + 4))) { heard.push(q); return false; } return now - q.t < 60000; });
    for (const { bang, had } of heard) this.#hurts(bang, Infinity, had);
    const q = this.#missing[0];
    if (q) this.#listed({ x: q.bang.p[0], y: q.bang.p[1], z: q.bang.p[2] }, 60);
  }
  /** One of those that lie aside goes back into the physics and gets what it missed. r: see aside.js. Resolves to null when there is no room. */
  #return2(r, to, rank) {
    const run = this.#run, { kind, at } = r.item;
    return this.#placed({ x: at[0], z: at[2] }, to, rank, async () => {
      if (!this.aside.list.includes(r)) return this.built.find((x) => x.kind === kind && x.first !== undefined) ?? null; // it went back with its place
      await this.#fetch([r]);
      if (!this.on || !this.#runs(run)) return null;
      const b = this.built.find((x) => x.kind === kind && x.first !== undefined) ?? null;
      if (b) this.#belated(b);
      return b;
    });
  }
  /** So much comes down at once that this one would stand there for half a minute after it was hit: it falls without the physics. */
  async #rough(h, to) {
    const rough = await this.#sketch(h);
    return rough && this.#placed(h.home, to, 0, () => this.#enter(h, to, rough.shape, rough, true), h.home, true);
  }
  #sketches = new Map(); // houses as plain pieces: name -> { plan, done, made: when it is there }. The one somebody asked for last is the last one
  #mason = 0;
  /** Only its pieces, where they stand, without the joints between them: that is all it takes to come down without the physics. Asked for as soon as something flies there, or there would be nothing to break when it arrives. */
  #sketch({ home, part, name }) {
    const plan = this.town.plan(home), had = this.#sketches.get(name), one = had?.plan === plan ? had : { plan, done: null, made: null };
    if (!plan || plan.kind === 'bridge') return Promise.resolve(null);
    one.done ??= Promise.race([this.#way(plan), new Promise((ok) => { setTimeout(ok, 200); })]).then(() => this.#ask({ do: 'rough', real: { plan, part, least: 1.5, most: 5000 } }, this.masons[this.#mason++ % this.masons.length])).then(({ rough }) => (one.made = rough));
    if (one !== had) one.done.catch(() => { if (this.#sketches.get(name) === one) this.#sketches.delete(name); });
    this.#sketches.delete(name);
    this.#sketches.set(name, one);
    while (this.#sketches.size > (this.fine ? 90 : 20)) this.#sketches.delete(this.#sketches.keys().next().value);
    return one.done;
  }
  /** Did it go off right on this part of a house: on its roof, or in it? */
  #sits({ home, part, at, tall }, { p: [x, y, z], reach, to, sat }) {
    if (to || !home?.out || y < at[1] - 2 || (!sat && y > at[1] + tall + 0.9 * reach) || !within(home.out, x, z)) return false;
    const plan = this.town.plan(home), b = plan?.parts?.[part], c = Math.cos(plan?.turn ?? 0), d = Math.sin(plan?.turn ?? 0), u = (x - home.x) * c - (z - home.z) * d, v = (x - home.x) * d + (z - home.z) * c;
    return !b || (u > b[0] && u < b[2] && v > b[1] && v < b[3]);
  }
  /** Is anything of it close enough to a blow to break? If not, nobody has to open it. */
  #feels({ home, part, name }, { look, tall, shape }) {
    const top = this.#lots.get(home.id)?.top ?? this.#around(home);
    if (top === null) return true;
    const at = [home.x, top, home.z], item = { kind: name, home, part, at, tall }, all = this.#missed(item), blows = all.map((q) => this.#bites(item, q));
    return all.some((q) => this.#sits(item, q)) || breaks({ look, base: stood(look, at, shape.turn), blows: blows.map(({ p, reach, far, to }) => ({ p, reach: far ?? reach, to })) });
  }
  /** Whoever pulled the trigger wants to see what that did. What the physics can have in a moment breaks there, and everything else right away without it: it gets better pieces with the next blow, when the physics had time for them. */
  #pay() {
    if (!this.#owed.size || this.film) return;
    const now = performance.now(), calm = this.#owed.size < 4 && this.#waking.size < 4, hit = (q) => q.near < 0.15;
    let some = 0;
    for (const [name, one] of [...this.#owed].sort(([, a], [, b]) => a.near - b.near || a.t - b.t)) { // what was hit itself comes first
      const { h, to, t } = one, long = now - t, plan = this.town.plan(h.home), lies = this.#lies(name);
      if (!plan || long > 120000 || (this.#ruins.has(name) && !lies && !this.#halfway(name)) || this.built.some((b) => b.kind === name && b.first !== undefined)) { this.#owed.delete(name); continue; }
      if (one.rough) continue;
      const bridge = plan.kind === 'bridge', known = this.cooked.has(name) || this.#waking.has(name), breeze = () => { const q = this.#sketches.get(name); if (lies || bridge || q?.plan !== plan || !q.made || this.#feels(h, q.made)) return false; this.#felt.set(name, now); this.#owed.delete(name); return true; }; // nothing of it is close enough to break
      if (!lies && !bridge) one.asked ??= this.#sketch(h).catch(() => null);
      if (!one.felt && this.#sketches.get(name)?.made) { one.felt = true; if (breeze()) continue; }
      if (!one.comes && now > (one.again ?? 0) && (lies || bridge || known || this.#waking.size < 3)) {
        one.tries++;
        one.comes = true;
        (lies ? this.#return2(lies, to, hit(one) ? 0 : 1) : this.#wake(h, to, true, 1500, hit(one) ? 0 : 1)).catch(() => null).then((b) => {
          one.comes = false;
          one.again = performance.now() + 250;
          if (!b && !lies && (!this.town.plan(h.home) || (bridge && this.#never.has(name)))) this.#owed.delete(name); // there is no such house, or nobody knows how to build it. Everybody else gets what they are owed, however long that takes
        });
      }
      if (bridge || some > 1 || (one.comes && long < (calm ? (hit(one) ? 700 : 1200) : hit(one) ? 250 : 400))) continue;
      some++;
      if (lies) { this.#breaks(lies, this.#missed(lies.item)); continue; }
      if (breeze()) continue;
      if ((one.goes = (one.goes ?? 0) + 1) > 8) { this.#owed.delete(name); continue; } // whatever keeps it from that, it will not go away
      one.rough = true;
      this.#rough(h, to).catch((err) => { if (!err.quiet) console.warn('It could not fall:', err.message); }).finally(() => { setTimeout(() => { one.rough = false; }, 300 * one.goes); }); // if it still stands then, once more
    }
  }
  #undug = []; // where something blew up while the physics did not know the ground there: the hole comes with the place
  #nextDig = 0;
  /** g: a place it knows now, or null: has it look for one of them. */
  #digs2(g = null) {
    const now = performance.now();
    if (g) {
      if (g.land.blind && !this.town.lost) return; // it may be a roof
      const here = this.#undug.filter((q) => this.#on(q.x, q.z) === g && this.#known(q, this.#margin(q)));
      this.#undug = this.#undug.filter((q) => !here.includes(q));
      for (const { x, y, z, reach } of here) this.#crater(x, z, blown(Math.min(24, reach), y - this.#floor(x, z, y) - 0.13 * reach));
      return;
    }
    if (!this.#undug.length || now < this.#nextDig || this.#moving || this.film) return;
    this.#nextDig = now + 500;
    for (const o of this.#grounds) if (this.#undug.some((q) => this.#on(q.x, q.z) === o && this.#known(q, this.#margin(q)))) this.#digs2(o);
    this.#undug = this.#undug.filter((q) => now - q.t < 60000);
    const q = this.#undug.find((u) => !this.#known(u, this.#margin(u)));
    if (q) { this.#undug = [...this.#undug.filter((u) => u !== q), q]; this.#go(new Vector3(q.x, q.y, q.z), 1500, this.#margin(q)).catch(() => {}); }
  }

  /** Which place among the sites is free for it: the first ones have concrete under them. Whoever drives in right now has one, too. */
  #slot(item) { if (item.car) { const one = this.built.find((b) => b.car) ?? this.#coming2[0]?.item; if (one) return one.slot; } const taken = new Set([...this.built, ...this.#coming2.map((e) => e.item)].filter((b) => b !== item).map((b) => b.slot)); return Array.from({ length: SITES }, (_, i) => (item.home || item.trees || item.car ? SITES - 1 - i : i)).find((i) => !taken.has(i)); }

  /** Puts the looks of a building, and where its blocks stand, into the pictures. */
  /** What stands close behind the picture is told so, and which way it looks out: how what it opens reaches farther than itself. L: where the looks of all its pieces are, B: the same for where they stand, both from piece `first` on. */
  #behind({ at, turn }, look, opens, L, B, first) {
    const { raw, x, z, half } = this.#on(at[0], at[2])?.land ?? NONE, m = SIZES.grid, c = Math.cos(turn), s = Math.sin(turn);
    for (let i = 0; i < opens.length / 7; i++) if (opens[7 * i + 6]) {
      const o = 16 * (first + i), p = 8 * (first + i), a = Math.floor((B[p] - x + half) / (2 * half) * m), b = Math.floor((B[p + 2] - z + half) / (2 * half) * m), h = a < 0 || b < 0 || a >= m || b >= m ? 0 : raw[(m - 1 - b) * m + a];
      const u = opens[7 * i] - look[16 * i + 4], v = opens[7 * i + 1] - look[16 * i + 5], w = opens[7 * i + 2] - look[16 * i + 6], e = u * c + w * s, g = w * c - u * s;
      L[o + 7] += 512 + 1024 * (Math.hypot(e, g) > 0.3 && v < 1.4 ? Math.round(Math.atan2(g, e) / (Math.PI / 8) + 16) % 16 : 17);
      if (h > 0 && B[p + 1] + opens[7 * i + 4] * 0.5 > h - 5000 + 0.6) L[o + 12] += 16; // it would stick out of it
    }
  }
  /** One that breaks without the physics: of a tall one the picture stays as long as most of it stands, and only opens where a piece is gone. Of all others all of it goes. pose: where its pieces will lie, stand: where they stood, down: so many of them lie somewhere else. */
  #bares(item, pose, stand, down) {
    const { at, turn, opens, home, part } = item, c = Math.cos(turn), s = Math.sin(turn);
    item.columns ??= this.#shell(home, at[1], part);
    if (item.bare || item.atOnce || !opens?.length || down > 0.3 * item.n) { item.bare = true; this.gap.column(item.columns, at[1] - 4, at[1] + item.roof); } else for (let i = 0; i < opens.length / 7; i++) {
      const o = 8 * i, e = 7 * i, x = opens[e], z = opens[e + 2];
      if (item.gone[i] === 4 || Math.abs(pose[o] - stand[o]) + Math.abs(pose[o + 1] - stand[o + 1]) + Math.abs(pose[o + 2] - stand[o + 2]) < 0.5) continue;
      item.gone[i] = 4;
      const [y, high] = this.#skyward(item, opens[e + 1], opens[e + 4]);
      this.gap.open(at[0] + x * c + z * s, at[1] + y, at[2] - x * s + z * c, opens[e + 3], high, opens[e + 5], c, s, 255);
    }
    if (this.gap.flush()) { this.light.setHoles(true); this.light.opened(); }
  }
  #show(item) {
    const { look, kin } = this.cooked.get(item.kind), place = slot(item.slot), { first, n, at, turn: a } = item, { blocks } = this, L = blocks.look.image.data, B = this.#base;
    L.set(look, 16 * first);
    B.set(stood(look, at, a), 8 * first);
    blocks.join(first, n, kin);
    for (let i = 0; i < n; i++) L[16 * (first + i) + 12] = look[16 * i + 12] + place;
    blocks.uniforms.veiled.value[item.slot] = item.home ? 1 : 0;
    blocks.uniforms.paints.value[item.slot] = item.home ? this.hues.of(item.home.id) : -1;
    blocks.uniforms.sites.value[item.slot].set(...at, a);
    blocks.look.needsUpdate = true;
    if (item.trees) {
      this.dyes.give(L, first, n, at);
      blocks.uniforms.births.value[item.slot].set(-99, 0);
      for (const t of [this.older, this.newer]) t.set(B.subarray(8 * first, 8 * (first + n)), 8 * first);
      blocks.older.needsUpdate = blocks.newer.needsUpdate = true;
      this.#count = Math.max(this.#count, first + n);
      blocks.add(first, n);
      return;
    }
    if (item.home) { // it stands behind Google's picture, and nobody sees it until something breaks
      item.gone.fill(0);
      item.seen = false;
      this.#behind(item, look, item.opens, L, B, first);
      blocks.uniforms.births.value[item.slot].set(-99, 0);
      for (const t of [this.older, this.newer]) t.set(B.subarray(8 * first, 8 * (first + n)), 8 * first);
      blocks.older.needsUpdate = blocks.newer.needsUpdate = true;
      this.#count = Math.max(this.#count, first + n);
      const half = this.#halfway(item.kind)?.item; // the picture is open there already
      if (half) { item.seen = true; if (half.bare) { item.bare = true; item.wave = { list: [], far: [], done: 0, t: 0 }; blocks.uniforms.veiled.value[item.slot] = 0; } else half.gone?.forEach((v, i) => { item.gone[i] = v; }); blocks.add(first, n); }
      this.#tally();
      return;
    }
    const k = PAD0 + item.slot, pad = this.#concrete(item);
    L.set(pad.look, 16 * k);
    L[16 * k + 12] = place;
    B.set(pad.pose, 8 * k);
    blocks.uniforms.births.value[item.slot].set(performance.now() / 1000, Math.min(0.042, 1.3 / item.tall)); // from when, and how many seconds later one meter higher
    this.#rising = performance.now() + 2500;
    blocks.look.needsUpdate = true;
    for (const t of [this.older, this.newer]) { t.set(B.subarray(8 * first, 8 * (first + n)), 8 * first); t.set(B.subarray(8 * k, 8 * k + 8), 8 * k); }
    blocks.older.needsUpdate = blocks.newer.needsUpdate = true;
    this.#count = Math.max(this.#count, first + n);
    this.#tally();
    blocks.add(first, n);
    this.#pads();
  }

  /** The concrete under something that somebody built. */
  #concrete({ kind, at, low, turn }) { const { pad } = PLANS[kind], deep = at[1] - low + 0.4, look = Float32Array.from([pad[0], deep, pad[1], MADE.concrete, 0, -deep / 2, 0, 63 + 6 * 64, 0, 0, 0, 1, 0, SKIN.raw, 0, 0]); return { look, pose: stood(look, at, turn) }; }

  /** Throws the ball where one looks. If one hangs on the cable, it cuts that loose. */
  async throw(ray, drone) {
    if (this.failed) return this.told.failed?.(this.failed, this.#works);
    this.#still = false;
    this.#tense = performance.now() + 3000;
    this.thrown++;
    if (this.cut()) return;
    const { arm } = this, boom = this.#boom(arm);
    if (arm.quake) return this.quake(ray, drone);
    if (arm.laser) return this.#shines(arm, drone);
    if (arm.twister) return this.#spins(arm, ray, drone);
    this.#anchor(drone.pos);
    const from = { pos: drone.pos.clone() }, look = { eye: ray.eye.clone(), dir: ray.dir.clone() }, aim = this.#aim(look.eye, look.dir) ?? (arm.row ? this.#in(this.#ahead(look.dir, drone) ?? drone.pos).clone() : null), plane = arm.row || arm.flare ? null : this.birds?.(look) ?? null, bird = hidden(plane, aim && aim.distanceTo(this.#in(look.eye))) ? null : plane, prey = !arm.row && aim && !bird ? this.prey?.(look) : null;
    const shot = arm.row ? null : arm.rocket ? this.#launches(look, from, arm, boom, bird, aim) : bird ? this.#leads(look, from, arm, boom, bird) : this.#release(look, from, arm, boom, aim, prey);
    if (bird || (arm.rocket && !aim)) return; // nothing on the ground has to get ready for that
    const end = shot && (!aim || bird) ? this.#ends(shot) : aim; // nothing there one could aim at: it falls until there is ground, however high up that was
    if (shot) shot.busy = true; // whatever goes off before the physics is there still does its damage, however long that takes
    try {
      if (shot && end && !prey) {
        this.#needs(end, 1000 * Math.min(60, shot.left) + 3000);
        if (shot.left > 2 * LAST) { // a long way down: its place gets ready right now, and the houses there a moment before it hits
          await this.#inTurn(() => this.#hurl(look, from, arm, boom, end, prey, shot, true));
          await this.#until(shot, LAST + 0.7);
        }
        if (!this.#loose.has(shot.id)) return; // everything was cleared away in the meantime
      }
      await this.#inTurn(() => this.#hurl(look, from, arm, boom, end, prey, shot));
    } finally { if (shot) shot.busy = false; }
  }
  /** Until so many seconds are left before it hits. */
  async #until(shot, left) { while (this.#loose.has(shot.id) && shot.left > left) await new Promise((ok) => { setTimeout(ok, Math.min(200, Math.max(8, 1000 * (shot.left - left)))); }); }

  /** Something is on its way there: the workshop leaves everything else for these. */
  #soon(list) {
    for (const [k, h] of list.entries()) {
      const plan = this.town.plan(h.home);
      if (!plan || this.built.some((b) => b.kind === h.name) || (this.#ruins.has(h.name) && !this.#halfway(h.name))) continue;
      this.#sketch(h).catch(() => {}); // for when that does not get done in time
      if (k > 3 || this.cooked.has(h.name) || this.#ruins.has(h.name)) continue;
      this.cook.postMessage({ do: 'hurry', kind: h.name });
      this.#cook(h.name, { plan, part: h.part }).catch(() => {});
    }
  }

  /** Where something comes down that was only thrown away, in the frame of the smashing, or null when there is no ground. From then on it is known when that will be. */
  #ends(shot) {
    let t = 3, spot = null;
    for (let k = 0; k < 10; k++) {
      const p = this.#out(_v.fromArray(shot.at(t))), floor = this.world.floorAt(p.x, p.z);
      if (floor === null || floor === undefined) break;
      const low = this.#in(p.setY(floor)), was = t;
      spot = low;
      t = Math.max(0.05, drops(shot.p[1] - low.y, shot.v[1]));
      if (Math.abs(t - was) < 0.02) break;
    }
    if (spot) { shot.hit = t; const [x, y, z] = shot.at(t); spot.set(x, y, z); }
    return spot;
  }

  /** Whatever is thrown gets its place ready, all of them side by side: nobody waits for what somebody else has thrown somewhere else. Meanwhile everything is counted from the same spot of the Earth. */
  async #inTurn(work) { this.#held++; try { return await work(); } finally { this.#held--; } }
  /** Is something in the air that was thrown? one: only this one counts. */
  #flying(one = null) {
    for (const s of this.#loose.values()) if (s.sent && (one === null || s.id === one)) return true;
    const A = this.older, B = this.newer, dt = Math.max(1 / 240, this.#t1 - this.#t0);
    for (const [id, i] of this.#single) { if (one !== null && id !== one) continue; const o = 8 * i, b = id > 0 && id !== this.#hung ? this.#balls.get(id) : null; if (b?.r && !b.arm.flare && B[o + 1] > -4000 && Math.hypot(B[o] - A[o], B[o + 1] - A[o + 1], B[o + 2] - A[o + 2]) / dt > (b.boom ? 2 : 12)) return true; }
    return false;
  }
  /** Over the edge of the ground the physics knows, everything would fall through the world, and never hit anything. So whoever flies out there leaves the physics, and flies on by itself as it did when it was thrown, until something is in its way. */
  #strays() {
    if (!this.#grounds.length) return;
    const B = this.newer, dt = Math.max(1 / 240, this.#t1 - this.#t0);
    for (const [id, i] of this.#single) {
      const b = id > 0 && id !== this.#hung && this.#before.has(id) ? this.#balls.get(id) : null, o = 8 * i;
      if (b?.r && B[o + 1] > -4000 && !this.#known({ x: B[o], z: B[o + 2] }, 1)) this.#fliesOn(id, i, dt);
    }
  }
  /** One of them leaves the physics, and flies on by itself. */
  #fliesOn(id, i, dt) {
    const A = this.older, B = this.newer, b = this.#balls.get(id), o = 8 * i, sure = this.#before.has(id), shot = new Thrown({ id: ++this.#ball, since: performance.now(), p: [...B.subarray(o, o + 3)], v: [0, 1, 2].map((k) => (sure ? (B[o + k] - A[o + k]) / dt : 0)), r: b.r, arm: b.arm, boom: b.boom, stray: true, torch: id }); // torch: its fire still goes by the old number
    this.#balls.delete(id);
    this.worker.postMessage({ do: 'gone', ids: [id] });
    shot.ready = true;
    if (b.arm.flare) return;
    if (this.#meets(shot)) { this.#loose.set(shot.id, shot); return; }
    const p = this.#out(_v.fromArray(shot.p)), low = b.boom ? this.world.floorAt(p.x, p.z) : null;
    if (low !== null && low !== undefined && p.y < low + 2) { shot.hit = 0; this.#arrives(shot); } // it lies in a crater already, under the ground of the picture
  }
  /** Finds out when something that flies by itself meets a wall or the ground in the picture. False if there is nothing. */
  #meets(shot, step = 0.12) {
    const a = this.#out(_v.fromArray(shot.p));
    for (let t = step; t < 15; t += step) {
      const b = this.#out(_v.fromArray(shot.at(t))), far = b.distanceTo(a), h = this.world.hit(a, b.clone().sub(a).normalize(), far);
      if (h) { shot.hit = t - step + step * Math.min(1, h.distanceTo(a) / far); return true; }
      a.copy(b);
    }
    return false;
  }
  /** Now it is there, somewhere the physics does not know yet. A bomb goes off, whatever is still fast breaks what is in its way, and a ball that only rolled stays lying. */
  #arrives(shot) {
    const { id, hit, arm, r, boom } = shot, p = new Vector3(...shot.at(hit)), v = shot.way(hit);
    this.#loose.delete(id);
    this.tape.flew(this.clock, shot);
    if (!boom) { this.#lying.push({ p: [p.x, p.y + r, p.z], q: [0, 0, 0, 1], r, arm }); this.#lying.splice(0, Math.max(0, this.#lying.length - LYING)); }
    if (!boom && Math.hypot(...v) < 9) return;
    if (boom) this.#beyond = p.toArray();
    this.ram(this.#out(p).clone(), this.#out(new Vector3(...v)).clone().sub(this.#out(new Vector3())), { mass: arm.mass, r, boom, name: arm.name, more: false });
  }
  /** Something that blows up is there before the physics is. Nobody waits for that: it goes off, and right then everything around it that the physics knows gets the blow. Houses that come later get their share, see #hurts(), and the crater waits for its ground. */
  #goesOff(shot) {
    const p = shot.at(shot.hit), now = performance.now(), { boom } = shot;
    shot.off = { p, v: shot.way(shot.hit), at: now };
    this.tape.flew(this.clock, shot);
    if (shot.arm.hole) { this.#yawns(p, shot.arm); return; }
    if (shot.arm.rod && !shot.small) { this.#bores(shot, p); return; }
    if (shot.arm.drill && !shot.small) { this.#digs3(shot, p); return; }
    this.#air(new Vector3(...p), boom.reach, 0, boom.tnt);
    this.#bang({ p, ...boom });
    if (shot.top > p[1] + 6) this.#vents([p[0], shot.top, p[2]], boom.reach);
    this.#early.push({ p, until: now + 2600 });
    this.#after(shot);
  }
  /** What it hit gets the blow. */
  #after({ off: { p, v }, arm: { mass, name, tons }, r, boom }) { const l = Math.hypot(...v) || 1; this.#ghost(p, v.map((x) => x / l), Math.min(140, l), { mass, r, boom, name: name ?? `${tons} TONS` }); }
  /** A blow with a look of its own: along a line, or one nobody sees. */
  #sends(bang) { const q = { ...bang, quiet: true }; this.#posted.push({ ...q, t: performance.now() }); this.worker.postMessage({ do: 'blast', ...q }); }
  /** A cluster bomb opens on its way down. Every one that was in it falls by itself and goes off by itself, from one end of the strip to the other. */
  #splits(s) {
    const p = s.at(), v = s.way(), { split } = s.arm, long = Math.max(0.5 + split.roll, s.left), any = Math.random;
    const mid = s.hit < Infinity ? s.at(s.hit) : [p[0] + v[0] * long, this.#floor(p[0], p[2], p[1]), p[2] + v[2] * long], half = split.long + 15, b = this.smoke.box; // the air for all of them: each by itself would get a corner that only holds one cloud
    this.#loose.delete(s.id);
    this.tape.flew(this.clock, s);
    for (const { x, z, late } of strip([mid[0], mid[2]], s.a ?? Math.atan2(v[2], v[0]), split)) { const id = ++this.#ball; this.#loose.set(id, new Thrown({ id, since: performance.now(), p, v: toward(p, [x, mid[1], z], long + late), r: 0.1, arm: { ...s.arm, r: 0.1 }, boom: s.boom, small: true })); }
    this.#aloft = Math.max(this.#aloft, this.clock + rested.s + long + 2);
    if (!(this.smoke.on && b && b.half > 0.8 * half && this.smoke.holds(...mid))) this.#box(mid, half, 1.25 * half);
    for (let k = 0; k < 14; k++) this.dust.send(...p, 9 * (any() - 0.5) + 0.6 * v[0], 6 * (any() - 0.5) + 0.6 * v[1], 9 * (any() - 0.5) + 0.6 * v[2], 1.1, 0.6, this.#t1, 0.9);
    this.bits.burst(24, p, [0.3, 0.3, 0.3], null, v.map((x) => 0.7 * x), 12, 0.13, 0.25, MADE.sheet, this.#lands(p[0], p[2], p[1]), this.#t1);
    this.told.pops?.(this.#out(_v.fromArray(p)).clone());
  }
  /** The rod is through all of it, from the roof into the ground, before anybody hears it. Then the ground under it goes up. */
  #bores(shot, p) {
    const { boom, arm } = shot, low = this.#undercroft(p[0], p[2], p[1]), v = shot.way(shot.hit), l = Math.hypot(...v), to = [p[0], low, p[2]], id = ++this.#ball, sky = p.map((x, k) => x - v[k] / l * 2400);
    this.sums.start({ name: arm.name, kg: arm.mass, v: l, id }, this.#t1);
    this.#air(_v.fromArray(to), boom.reach, Math.max(24, 0.5 * (p[1] - low)), boom.tnt);
    this.#cellars(to);
    this.#stories(p, low, { fast: 1400, reach: 9, out: 30, tear: 0.9, lift: [0, 3, 0] });
    for (const [wide, color, long] of [[2.2, [1, 0.72, 0.42], 0.9], [0.4, [0.75, 0.55, 1], 3.2]]) { this.fire.beams.put(sky, to, { wide, color, long, clock: this.clock }); this.tape.note(this.clock, 'beam', sky, to, { wide, color, long }); }
    this.fire.on = true;
    this.flashes({ p, r: 16, light: 90, long: 0.2 });
    this.#loose.set(id, new Thrown({ id, since: performance.now(), p: [to[0], low + 0.9, to[2]], v: toward([to[0], low + 0.9, to[2]], [to[0], low + 0.9, to[2]], 0.12), hit: 0.12, r: 0.15, arm, boom: p[1] > low + 6 ? { ...boom, tnt: 0.4 * boom.tnt } : boom, small: true, top: p[1] }));
  }
  #drills = []; // bunker busters that are on their way down through a building: { x, z, y: how far they are, low, top, from, fast, had }
  /** It goes through the roof and through every floor under it, and only goes off in the cellar. For half a second one sees nothing but dust that shoots out of one story after the other. */
  #digs3(shot, [x, y, z]) {
    const { boom, arm, arm: { drill: { fast, late } } } = shot, low = this.#undercroft(x, z, y), long = Math.max(0, y - low) / fast, id = ++this.#ball, any = (a, b) => a + (b - a) * Math.random(), at = this.#t1;
    this.sums.start({ name: arm.name, kg: arm.mass, v: Math.hypot(...shot.way(shot.hit)), id }, at);
    this.#air(_v.set(x, low, z), boom.reach, Math.max(24, 0.5 * (y - low)), boom.tnt);
    this.#cellars([x, low, z]);
    for (let k = 0; k < 16; k++) { const a = 2 * Math.PI * (k + Math.random()) / 16, s = any(18, 42); for (let j = 0; j < 3; j++) this.#puff(x + (1.5 + 1.6 * j) * Math.cos(a), y + 0.6 + 0.8 * j, z + (1.5 + 1.6 * j) * Math.sin(a), 1.7 - 0.3 * j, { dust: 0.8, tone: y - low > 4 ? 0.06 : 0.42, free: true, v: [s * (0.7 + 0.3 * j) * Math.cos(a), any(0.3, 0.8) * s, s * (0.7 + 0.3 * j) * Math.sin(a)] }); } // a star of dust where it went in
    if (y - low < 4 && !this.#hard(x, z)) for (let k = 0; k < 14; k++) { const a = any(0, 2 * Math.PI), up = any(0.45, 0.9), flat = Math.sqrt(1 - up * up), s = any(40, 85); this.fire.trails.add([x, low + 0.1, z], [s * flat * Math.cos(a), s * up, s * flat * Math.sin(a)], any(0.3, 0.7), 0.9, -1e4, at, true); }
    this.#says.hit(1, MADE.concrete, this.#out(_v.set(x, y, z)).clone());
    const lies = [x, low + 0.9, z];
    this.#loose.set(id, new Thrown({ id, since: performance.now(), p: lies, v: toward(lies, lies, long + late), hit: long + late, r: 0.15, arm, boom: y > low + 6 ? { ...boom, tnt: 0.25 * boom.tnt } : boom, small: true, top: y })); // between walls it does not get as far. It has to be down there when it goes off: whatever is thrown falls, and through forty stories that took it twelve meters under the house
    this.#stories([x, y, z], low, { fast, reach: 3.6, out: 17, tear: 1, lift: [0, -5, 0] });
  }
  /** What goes off in a cellar has to find its way out, and the smoke takes a building that nobody has touched yet for a hill. */
  #cellars([x, y, z]) { this.smoke.under((u, w) => { const f = this.#floor(u, w, y); return f > y + 3 && Math.hypot(u - x, w - z) < 45 ? y : f; }); }
  /** Something goes down through all of it: every story gets its blow, and its dust shoots out of the windows on every side. fast: how fast it goes down, the rest: the blow, see smash.js. */
  #stories([x, y, z], low, { fast, ...blow }) {
    if (y < low + 4) return;
    const any = (a, b) => a + (b - a) * Math.random(), wall = (a, high) => { const u = Math.cos(a), w = Math.sin(a); for (let far = 2; far < 60; far += 1.5) if (!this.#homeAt({ x: x + far * u, y: high, z: z + far * w }, 0)) return far; return 8; };
    this.#drills.push({ x, z, y, low, top: y, from: this.clock + rested.s, fast, blow, jets: Array.from({ length: 14 }, (_, k) => { const a = 2 * Math.PI * (k + any(0.2, 0.8)) / 14; return { u: Math.cos(a), w: Math.sin(a), far: wall(a, low + 0.4 * (y - low)) }; }) });
  }
  /** One story after the other. */
  #drill() {
    const now = this.clock + rested.s, STORY = 7;
    this.#drills = this.#drills.filter((d) => {
      const down = Math.max(d.low, d.top - d.fast * (now - d.from));
      while (d.y > down + STORY || (down <= d.low && d.y > d.low)) {
        const y = d.y, next = Math.max(d.low, y - STORY), mid = (y + next) / 2;
        this.#sends({ p: [d.x, y, d.z], to: [d.x, next - 0.5, d.z], ...d.blow });
        this.#glazier([d.x, mid, d.z], 9);
        for (const { u, w, far } of d.jets) { const s = 14 + 20 * Math.random(); for (let j = 0; j < 3; j++) { const out = far + 0.8 + 1.7 * j; this.#puff(d.x + out * u, mid + 1.5 * (Math.random() - 0.5), d.z + out * w, 1.7 - 0.3 * j, { dust: 1.1, tone: 0.06, free: true, swell: 3, v: [s * (0.7 + 0.3 * j) * u, 1, s * (0.7 + 0.3 * j) * w] }); } } // out of the windows, on every side
        d.y = next;
      }
      return d.y > d.low;
    });
  }
  /** What goes off down there finds its way out: straight up through the hole in the roof. */
  #vents([x, y, z], reach) {
    for (let k = 0; k < 9; k++) { const s = 52 - 3.5 * k, out = 2.5 * Math.random(), a = 2 * Math.PI * Math.random(); this.smoke.add([x + out * Math.cos(a), y + 0.24 * k * reach / 3, z + out * Math.sin(a)], 0.14 * reach, { heat: 1.9 - 0.16 * k, soot: 1.6, dust: 0.5, tone: 0.06, swell: 6, free: true, v: [out * Math.cos(a), s, out * Math.sin(a)] }); }
  }

  /** The black hole that is there right now: { p, from, long, reach }, or null. */
  void = null;
  #yawns(p, { name, mass, hole: { reach, long } }) {
    const at = [p[0], Math.max(p[1] + 5, this.#cellar(p[0], p[2], p[1]) + 15), p[2]], id = ++this.#ball;
    this.sums.start({ name, kg: mass, v: 0, id }, this.#t1);
    this.void = { p: at, from: this.clock, long, reach };
    this.#air(_v.fromArray(at), 7, 0.9 * reach);
    this.#needs({ x: p[0], z: p[2] }, 1000 * long + 4000);
    this.tape.note(this.clock, 'hole', at, long, reach);
    this.worker.postMessage({ do: 'hole', p: at, long, reach, eats: 3.4 });
    const bang = { p, reach: 0.62 * reach, out: 2, tear: 0.3, quiet: true };
    this.#blows.push({ ...bang, t: performance.now() });
    this.#hurts(bang); // everybody around gets into the physics, as far as there is room, and then it pulls at them as well
    this.told.hole?.(this.#out(_v.fromArray(at)).clone(), long);
  }
  /** What falls into it: dust in circles, faster and faster, and the light of its disk lies on everything around. */
  #feeds() {
    const h = this.void, t = this.clock - h.from, [x, y, z] = h.p, any = Math.random;
    if (t > h.long + 0.5) { this.void = null; return; }
    if (this.clock < (h.next ?? 0) || t > h.long) return;
    h.next = this.clock + 0.05;
    const k = Math.min(1, t / 2), far = h.reach * (0.25 + 0.6 * k);
    this.flashes({ p: [x, y - 2, z], r: 16, light: 15 * k, long: 0.13 });
    for (let i = 0; i < 6; i++) {
      const a = 2 * Math.PI * any(), r = far * (0.35 + 0.65 * any()), c = Math.cos(a), s = Math.sin(a), up = 0.5 * r * (any() - 0.6), v = 0.95 * r;
      if (this.smoke.holds(x + r * c, y + up, z + r * s)) this.smoke.add([x + r * c, y + up, z + r * s], 1 + 0.06 * far, { dust: 0.22 * k, tone: 0.3, v: [v * (-0.8 * c - 0.9 * s), -0.8 * up, v * (-0.8 * s + 0.9 * c)] });
    }
  }
  /** How the black hole looks right now: { at: where in the scene, r: how wide the part is no light comes back from, t: for how many seconds it has been there }, or null. */
  get dark() {
    const h = this.void, t = h ? this.clock - h.from : 0;
    if (!h || t < 0 || t > h.long + 0.1) return null;
    const grows = Math.min(1, t / 1.6), ends = Math.max(0, Math.min(1, (h.long - t) / 0.35));
    return { at: this.#out(_v.fromArray(h.p)).clone(), r: 3.1 * grows * (2 - grows) * ends, t };
  }
  /** Which way it pulls at a spot of the scene, in meters per second and second, into out. */
  pulls(pos, out) {
    const h = this.void, t = h ? this.clock - h.from : -1;
    out.set(0, 0, 0);
    if (!h || t < 0 || t > h.long) return out;
    const q = this.#in(_v.copy(pos)), d = [h.p[0] - q.x, h.p[1] - q.y, h.p[2] - q.z], far = Math.hypot(...d) || 1, k = Math.max(0, 1 - far / (1.5 * h.reach)) * Math.min(1, t / 2);
    return out.set(...d).transformDirection(this.group.matrixWorld).multiplyScalar(40 * k * k);
  }

  /** The tornado that is there right now: see gale() in twister.js, and since when, for how long. */
  twister = null;
  /** It touches down a little beside the spot one looks at, and goes where the cross goes. Once more, and another one takes its place. */
  #spins({ name, twister: { r, v, long, speed } }, ray, drone) {
    const me = this.#in(_w.copy(drone.pos)).clone(), d = ray.dir.clone().applyQuaternion(_q.setFromRotationMatrix(_inv)), flat = d.clone().setY(0).normalize(), aim = this.#aim(ray.eye, ray.dir) ?? me.clone().addScaledVector(flat, 180), side = Math.random() < 0.5 ? -1 : 1, x = aim.x + 30 * flat.x - 55 * side * flat.z, z = aim.z + 30 * flat.z + 55 * side * flat.x;
    this.sums.start({ name, kg: 0, v: 0, id: ++this.#ball }, this.#t1);
    this.twister = { x, z, r, v: 0, most: v, low: this.#cellar(x, z, aim.y + 30), high: 0, way: [0, 0], speed, from: this.clock, long, t: 0, there: 0 };
    this.twister.high = this.twister.low + 300;
    this.told.twister?.(long);
  }
  #gusts = [0, 0, 0];
  /** Once per picture, while it is there: where it goes, and what it gets hold of. ray: where one looks. */
  #twists(dt, ray, film) {
    const s = this.twister, t = s.t = this.clock - s.from, now = performance.now(), { smoke } = this;
    if (t > s.long || t < -0.5) { this.twister = null; this.fire.twister.show(null); if (!film) { this.worker.postMessage({ do: 'storm' }); this.tape.note(this.clock, 'calm'); this.told.twister?.(0); } return; }
    s.there = Math.min(1, t / 3.2, (s.long - t) / 3);
    s.v = s.most * Math.min(1, t / 3.5, (s.long - t) / 2.5) ** 0.7;
    this.fire.twister.show(s);
    this.fire.on = true;
    if (film) return;
    if (now > (s.looks ?? 0) && ray) { s.looks = now + 120; const at = this.#aim(ray.eye, ray.dir, false); if (at) s.to = [at.x, at.z]; }
    if (s.to) { // it has a mind of its own, but it likes the cross
      const a = s.to[0] - s.x, b = s.to[1] - s.z, far = Math.hypot(a, b) || 1, fast = s.speed * Math.min(1, 0.25 + far / 40), sway = 0.55 * Math.sin(0.9 * t) + 0.3 * Math.sin(2.3 * t + 1), u = (a - sway * b) / far * fast, w = (b + sway * a) / far * fast, k = 1 - Math.exp(-0.8 * dt);
      s.way = [s.way[0] + (u - s.way[0]) * k, s.way[1] + (w - s.way[1]) * k];
    }
    s.x += s.way[0] * dt;
    s.z += s.way[1] * dt;
    s.low += (this.#cellar(s.x, s.z, s.low + 12) - s.low) * (1 - Math.exp(-2 * dt));
    s.high = s.low + 300;
    if (now > (s.says ?? 0)) { s.says = now + 30; this.worker.postMessage({ do: 'storm', at: { x: s.x, z: s.z, r: s.r, v: s.v, low: s.low, high: s.high, way: s.way } }); }
    if (now > (s.noted ?? 0)) { s.noted = now + 90; this.tape.note(this.clock, 'twist', { x: s.x, z: s.z, r: s.r, low: s.low, there: s.there }); }
    if (now > (s.takes ?? 0) && s.v > 30) { // the houses it is about to get to come into the physics, and whoever finds no room there comes down without it
      s.takes = now + 260;
      const p = new Vector3(s.x + 1.6 * s.way[0], s.low + 4, s.z + 1.6 * s.way[1]), bang = { p: [s.x, s.low + 5, s.z], reach: 0.85 * s.r, out: 9, tear: 0.3, quiet: true };
      this.#needs(p, 4000);
      if (!this.#known(p, 40)) this.#go(p.clone(), 1200, 40).catch(() => {});
      for (const { home, far } of this.town.near(p.x, p.z, 1.7 * s.r).slice(0, 5)) { const part = this.town.part(home, p.x, p.z), name = `${home.id}/${part}`; if (this.town.plan(home) && !this.#there(name) && !this.#owed.has(name)) { this.#wake({ home, part, name }, p, far < s.r, 1500, 1); break; } }
      if (now > (s.hits ?? 0)) { s.hits = now + 900; this.#blows.push({ ...bang, t: now }); if (this.#blows.length > 200) this.#blows.shift(); this.#hurts(bang); this.told.tears?.(this.#out(_v.set(s.x, s.low + 1, s.z)).clone(), s.r); }
      this.#air(_v.set(s.x, s.low + 8, s.z), 0, 62);
    }
    if (now > (s.dusts ?? 0) && s.v > 20) {
      s.dusts = now + 45;
      for (let i = 0; i < 9; i++) {
        const a = 2 * Math.PI * Math.random(), r = s.r * (0.5 + 1.5 * Math.random()), p = [s.x + r * Math.cos(a), s.low + 1 + 14 * Math.random() ** 2, s.z + r * Math.sin(a)], v = gale(s, p, this.#gusts).map((q) => 0.5 * q);
        if (smoke.holds(...p)) smoke.add(p, 2.2 + 3 * Math.random(), { dust: 0.34, tone: 0.55, v });
      }
    }
  }
  /** How the wind blows at a spot of the scene, into out, or null: there is none. */
  wind2(pos, out) {
    const s = this.twister;
    if (!s || s.v < 5) return null;
    const q = this.#in(_v.copy(pos));
    if (Math.hypot(q.x - s.x, q.z - s.z) > 260 || q.y > s.high) return null;
    return out.set(...gale(s, [q.x, q.y, q.z], this.#gusts)).applyQuaternion(_q.setFromRotationMatrix(this.group.matrixWorld));
  }

  #ray = null; // the beam that cuts: { until, next, told, arm }
  /** A beam out of the drone that cuts whatever the cross is on, as long as it shines. Once more, and it shines longer. */
  #shines(arm) {
    this.#ray = { until: performance.now() + 1000 * arm.laser, next: 0, told: 0, arm, since: this.#ray?.since ?? performance.now() };
    this.sums.start({ name: arm.name, kg: 0, v: 0, id: ++this.#ball }, this.#t1);
    this.told.laser?.(arm.laser);
  }
  /** Once per picture. ray: where one looks. */
  #cuts(ray, drone) {
    const r = this.#ray, now = performance.now(), { beams } = this.fire;
    if (now > r.until || !ray || !this.on) { this.#ray = null; this.worker.postMessage({ do: 'ray' }); beams.off('laser', this.clock); this.tape.note(this.clock, 'dark'); return; }
    if (now < r.next) return;
    r.next = now + 15;
    const from = this.#in(_w.copy(drone.pos)).clone(), d = ray.dir.clone().applyQuaternion(_q.setFromRotationMatrix(_inv)), at = this.#aim(ray.eye, ray.dir), end = at?.clone() ?? this.#in(_v.copy(ray.eye)).clone().addScaledVector(d, 1800);
    if (ray.eye.distanceTo(drone.pos) > 0.8) from.addScaledVector(d, 0.35).addScaledVector(_up, -0.08); else from.addScaledVector(d, 0.1).addScaledVector(_up, -0.5); // who sees the drone sees it come out of its nose, who looks out of it sees it start below
    const a = from.toArray(), b = end.toArray(), way = end.clone().sub(from).normalize();
    beams.put(a, b, { wide: 0.1, color: [1, 0.2, 0.05], clock: this.clock, name: 'laser' });
    this.fire.on = true;
    if (!at) { this.worker.postMessage({ do: 'ray' }); return; }
    const deep = at.clone().addScaledVector(way, 120), low = this.#footing(b[0], b[2], b[1]);
    if (deep.y < low - 1) deep.copy(at).addScaledVector(way, Math.max(0.6, (at.y - low + 1) / Math.max(0.02, -way.y)));
    const p = at.clone().addScaledVector(way, -0.8).toArray(), to = deep.toArray();
    this.worker.postMessage({ do: 'ray', p, to, reach: 1.5, out: 1.8, eats: 0.42 });
    if (now > r.told) { // who is not in the physics yet gets there, and the sparks fly
      r.told = now + 110;
      const bang = { p, to, reach: 1.5, out: 1.8, tear: 0.95, quiet: true };
      this.#needs({ x: b[0], z: b[2] }, 2500);
      this.#blows.push({ ...bang, t: now });
      if (this.#blows.length > 200) this.#blows.shift();
      this.#hurts(bang);
      this.#air(_v.copy(at), 7);
      if (this.smoke.holds(...b)) this.smoke.add(b, 0.9, { heat: 1.1, soot: 0.5, dust: 0.1, v: [0, 3, 0], swell: 3 });
      this.fire.land(_v.copy(at));
      this.fire.embers.burst(34, b, 0.25, way.toArray().map((x) => -7 * x), 9, 0.4, 0.03, 1.5, this.#lands(b[0], b[2], b[1]), this.#t1, 1.3);
      this.flashes({ p: a.map((x, k) => b[k] - 0.5 * way.getComponent(k)), r: 5, light: 26, long: 0.14 });
      this.tape.note(this.clock, 'laser', a, b);
      this.told.burns?.(this.#out(_v.fromArray(b)).clone());
    }
  }
  #posted = []; // what was told to blow up, and the physics has not said yet that it did: { p, reach, ..., t }
  /** A ball nobody sees brings a blow to a spot. d: which way it comes. What blows up does so right there: whatever it hit may be gone by now, and then it would fly on. */
  #ghost(p, d, speed, { mass, r, boom, name }) {
    const id = ++this.#ball;
    if (boom) {
      const deep = boom.through ? 2.5 : 0.4, at = p.map((x, k) => x + deep * d[k]), low = this.#landAt(at[0], at[2]);
      if (low !== null && at[1] < low + 0.2) at[1] = Math.max(p[1], Math.min(low, p[1] + 1) + 0.2); // not under the ground. But where a house stands that the physics does not have yet, it takes the roof for the ground: that one goes off in the wall it hit
      this.sums.start({ name, kg: mass, v: speed, id }, this.#t1);
      this.#posted.push({ p: at, ...boom, t: performance.now() });
      this.worker.postMessage({ do: 'blast', p: at, ...boom });
      return;
    }
    this.#balls.set(id, { r: 0, arm: {} });
    this.#roomy();
    this.sums.start({ name, kg: mass, v: speed, id }, this.#t1);
    this.worker.postMessage({ do: 'ball', id, p: p.map((x, k) => x - d[k] * (r + 1.2)), v: d.map((x) => x * speed), r, mass });
    this.tape.balls.set(id, { r: 0, arm: {} });
    setTimeout(() => { this.#balls.delete(id); this.worker.postMessage({ do: 'gone', ids: [id] }); }, 1500);
  }
  /** A house that found no room in the physics, or a ruin that lies aside: a ball would fly right through it. It gets the blow all the same, as strong as the ball is heavy and fast. True if there was one. p, v: where it hits and how fast, in the frame. */
  #bashes(p, v, mass) {
    const one = this.#targets(p, {}).find((q) => q.far < 1), speed = v.length();
    if (!one || speed < 4 || this.built.some((b) => b.kind === one.name && b.first !== undefined)) return false;
    const reach = Math.max(1.4, Math.min(8, 1.35 * Math.cbrt(0.5 * mass * speed * speed / 1e6))), bang = { p: p.toArray(), reach, out: 0.35 * speed, tear: 0.8, lift: v.toArray().map((x) => 0.4 * x) };
    this.#blows.push({ ...bang, t: performance.now() });
    this.#hurts(bang);
    this.told.hit(1, MADE.concrete, this.#out(_v.copy(p)).clone());
    return true;
  }

  #beyond = null; // where the last one of them went off: that is how high the ground is there

  /** So far from the edge of what the physics knows something has to hit: a crater needs the ground around it. */
  #margin(boom) { return Math.max(16, 1.2 * (boom?.reach ?? 0) + 6); }

  /** Does the physics have to get to know one more place before that can hit there? */
  #far2(aim, arm, boom) { return !this.#known(aim, arm.row || arm.split ? 48 : this.#margin(boom)); }
  /** What has to be ready where it hits. shot: it is in the air already, see thrown.js, or null for a plane that brings the bombs. early: there is a lot of time until then, so nobody waits for anything here. */
  async #hurl(ray, drone, arm, boom, aim, prey, shot, early = false) {
    const left = () => (shot && shot.left < Infinity ? Math.max(0, 1000 * (shot.left - shot.stop)) : 0), most = (ms) => new Promise((ok) => { setTimeout(ok, ms); }), round = this.#since0; // it is in the air already, and until it arrives there is time for all the rest
    const gone = () => { if (round === this.#since0 && this.on) return false; if (shot) this.#loose.delete(shot.id); return true; };
    if (aim && !prey) { // the physics has to know the place where it will hit and who stands there, and what lies around there goes back into it
      const listed = this.#listed(aim);
      if (listed) { await Promise.race([listed, most(Math.max(400, left() - 700))]); if (gone()) return; }
      if (arm.split && shot) { // it opens into a strip along the row of houses it goes for
        const { a, spots } = this.#lane(aim, this.#in(drone.pos), STRIP);
        shot.a = a;
        this.#soon([...new Map(spots.flatMap(([x, z]) => this.#targets({ x, z }, arm)).sort((p, q) => p.far - q.far).map((h) => [h.name, h])).values()].slice(0, 9));
      } else if (!arm.row) this.#soon(this.#targets(aim, arm)); // while it flies
      if (this.#far2(aim, arm, boom)) { await this.#go(aim.clone(), early ? Math.min(2600, Math.max(250, left() - 1500)) : Math.max(250, left() - 900), arm.row || arm.split ? 48 : this.#margin(boom)); if (gone()) return; }
      await this.#ready(aim, arm.row || arm.split ? 44 : boom ? boom.reach : 3);
      if (gone() || early) return;
    }
    if (this.primed && !this.ready) { await Promise.race([this.primed, most(5000)]); if (gone()) return; }
    if (arm.row) { // a row of bombs. The plane needs a moment to get there, so what is not ready then still has a chance
      const lane0 = this.#lane(aim, this.#in(drone.pos)), hurt = [...new Map(lane0.spots.flatMap(([x, z]) => this.#targets({ x, z }, arm)).sort((a, b) => a.far - b.far).map((h) => [h.name, h])).values()].slice(0, HOMES);
      for (const h of hurt) this.#sketch(h).catch(() => {});
      await Promise.race([Promise.all([...hurt.slice(0, 8).map((h) => this.#wake(h, aim, true, 6000, 0)), this.#strip(aim, lane0.spots)]), most(250)]); // whoever does not get done in time comes down without the physics
      return gone() ? undefined : this.#strike(lane0, arm, boom, aim);
    }
    const near = aim ? this.#targets(aim, arm) : [], right = near.length > 0 && near[0].far < 1, waits = []; // right: is one of them hit itself?
    if (aim && !near.length) { // a tree: what is behind it gets the ball as well, and what is left of the tree
      const way = this.#in(_v.copy(drone.pos)).sub(aim).setY(0).negate().normalize(), far = (t) => Math.hypot(t.x - aim.x, t.z - aim.z), tree = this.built.flatMap((b) => b.trees ?? []).filter((t) => !t.down && far(t) < t.r + 1).sort((a, b) => far(a) - far(b))[0], h = tree && this.#under(tree, way.x, way.z), on = tree && this.#aim(ray.eye, ray.dir, false);
      if (on && on.distanceTo(aim) < 45) near.push(...this.#targets(on, arm));
      if (h && !near.some((x) => x.name === h.name)) near.push(h);
    }
    const all = near.map((h, k) => this.#wake(h, aim, true, left() + 2500, k || !right ? 1 : 0)); // real houses: what is behind their walls has to stand there first
    waits.push(...all);
    if (aim) {
      if (!right && !this.#planting) { // trees that are still Google's: ours have to stand there first
        const reach = boom ? boom.reach : 5, ours = this.built.flatMap((b) => b.trees ?? []);
        if (this.town.wood(aim.x, aim.z, reach + 4).some((t) => !ours.some((o) => Math.hypot(o.x - t.x, o.z - t.z) < 2))) this.#wooded(aim, this.#out(_v.copy(aim)).clone());
      }
      const lots = this.#lots3([[aim.x, aim.z]], aim.y, boom ? boom.reach + 4 : 7); // and so are parked cars
      if (this.#planting || this.#parking) waits.push(this.#planting, lots);
    }
    if (aim && !near.length) { // somebody who drives, far away from everything that was broken so far: the physics goes there
      const there = prey ? this.#in(prey(0.8)).clone() : boom && this.crowd?.(aim, boom.reach * 1.2) ? aim.clone() : null;
      if (there && !this.#known(there, 20)) waits.push(this.#go(there, 250, 20));
    }
    if (!this.#grounds.length) waits.push(this.#go((aim ?? this.#in(_v.copy(drone.pos))).clone(), 250));
    if (boom) await Promise.race([Promise.all(waits), most(Math.max(0, left() - 3000 * AHEAD))]); // it is never late. Whoever is gets the blow a moment later, see #belated
    else { // a steel ball has to hit something: it hangs in front of a house until that stands there. The first time, with Google's tiles still on their way, that can take a while
      if (all.length) await Promise.race([all[0], most(right ? (this.#jobs.length > 6 ? 1200 : 9000) + left() : left() + 800)]);
      await Promise.race([Promise.all(waits), most(right ? 0 : left() + 500)]);
    }
    if (gone()) return;
    if (right && !this.built.some((x) => x.kind === near[0].name && x.first !== undefined)) { // the physics does not have it: what blows up does so at the wall, and all the rest knocks there
      if (boom) return;
      if (shot && left() > 0) await most(left());
      if (gone()) return;
      const v = new Vector3(...shot.way(shot.hit)), way = v.clone().setY(0).normalize();
      if (this.#bashes(aim, v, arm.mass)) { this.#loose.delete(shot.id); const x = aim.x - way.x * (shot.r + 1), z = aim.z - way.z * (shot.r + 1); this.#lying.push({ p: [x, this.#floor(x, z, aim.y) + shot.r, z], q: [0, 0, 0, 1], r: shot.r, arm }); this.#lying.splice(0, Math.max(0, this.#lying.length - LYING)); return; }
    }
    const b = right && this.built.find((x) => x.kind === near[0].name); // the lists do not always know how high a house is: when ours is lower than the one in the picture, the ball goes for ours
    if (b) { const s = b.shape; aim.y = Math.min(aim.y, b.at[1] + s.floors * s.H + 0.3 * s.rise - 0.2); }
    this.#pass(shot, aim, prey);
  }

  /** It leaves the drone, right now, and flies: see thrown.js. to: where it will hit, in the frame of the smashing, or null. prey(s): where somebody who drives will be in s seconds. */
  #release({ dir }, drone, arm, boom, aim, prey) {
    const r = arm.r ?? radius(arm.mass), from = this.#in(_v.copy(drone.pos).addScaledVector(dir, r + 0.5).addScaledVector(_up, -0.35 * r)), to = aim?.clone() ?? null, soon = (far) => Math.max(0.3, far / (SPEED + 0.06 * Math.max(0, far - 60))); // harder over a long way
    const v = dir.clone().multiplyScalar(SPEED).applyQuaternion(_q.setFromRotationMatrix(_inv));
    let hit = Infinity;
    if (prey) for (let i = 0, t = 0.3; i < 4; i++) { to.copy(this.#in(prey(t))); t = arm.name === 'METEOR' ? 2.45 : soon(to.distanceTo(from)); } // it goes to where they will be
    if (to) { // thrown so high that it comes down right there
      hit = soon(to.distanceTo(from));
      v.fromArray(toward(from.toArray(), to.toArray(), hit));
    }
    if (arm.name === 'METEOR') { // out of the sky, toward the one who looks if nothing is in the way there, or else from behind and from the side
      const spot = to ?? from.clone().addScaledVector(v.clone().setY(0).normalize(), 60), way = v.clone().setY(0).normalize(), side = new Vector3(-way.z, 0, way.x), luck = Math.random() < 0.5 ? -1 : 1;
      const paths = [[-170, 110], [-170, -110], [-260, 40], [-60, 210], [-60, -210], [130, 190], [130, -190], [210, 90], [210, -90], [90, 110], [90, -110], [40, 60], [20, -30]].map(([back, across]) => new Vector3(0, 380, 0).addScaledVector(way, -back).addScaledVector(side, across * luck));
      const fall = (d) => 9.81 * d.length() / 155 / 2; // on the way it falls, too: it comes down steeper than it left
      const free = (d) => { const u = d.clone().multiplyScalar(155 / d.length()); u.y += fall(d); u.normalize(); return [[0, 0], [2.4, 0], [-2.4, 0], [0, 2.4]].every(([a, b]) => { const p = spot.clone().addScaledVector(u, 120).addScaledVector(side, a), q = this.#out(p.setY(p.y + b)).clone(), h = this.world.hit(q, this.#out(p.sub(u)).sub(q).normalize(), 120); return !h || h.distanceTo(q) > 106; }); }; // it would go off in the first tree; the roof in front of what one aims at is fine
      const path = paths.find(free) ?? paths.at(-1);
      from.copy(spot).add(path);
      hit = path.length() / 155;
      v.fromArray(toward(from.toArray(), spot.toArray(), hit));
    }
    if (arm.rod || arm.drill) { // a pole of tungsten from orbit: it comes straight down at two miles a second, through the roof over what one aims at. A bunker buster comes out of a bomber that nobody sees, about as fast as sound
      const way = dir.clone().applyQuaternion(_q.setFromRotationMatrix(_inv)).setY(0).normalize(), spot = (to ?? from.clone().addScaledVector(way, 60)).clone().addScaledVector(way, 2), up = this.world.floorAt(...((q) => [q.x, q.z])(this.#out(_v.copy(spot))));
      if (Number.isFinite(up)) spot.y = Math.max(spot.y, this.#in(this.#out(_v.copy(spot)).setY(up)).y);
      hit = arm.rod ? 0.5 : 2.6;
      if (arm.rod) from.copy(spot).add(_w.set(70, 1700, -45)); else from.copy(spot).addScaledVector(way, -170).add(_w.set(0, 760, 0));
      v.fromArray(toward(from.toArray(), spot.toArray(), hit));
    }
    const id = ++this.#ball, shot = new Thrown({ id, since: performance.now(), p: from.toArray(), v: v.toArray(), hit, r, arm, boom });
    this.#loose.set(id, shot);
    if (arm.name === 'METEOR') { this.fire.comet(id, from.toArray(), r, this.clock); this.told.falls?.(hit); }
    if (arm.rod || arm.drill) this.told.falls?.(hit);
    return shot;
  }

  /** The physics takes it over, wherever it is by now. aim: what it goes for. */
  #pass(shot, aim, prey) {
    if (shot.rocket || shot.arm.rod || shot.arm.drill || shot.arm.split || shot.arm.hole || shot.small) return; // it goes all the way by itself
    const { id, r, arm, boom, left } = shot, name = arm.name ?? `${arm.tons} TONS`;
    if (!this.#loose.has(id)) return; // it lies there already
    if (boom && !shot.off && left < shot.stop + 2 * AHEAD) this.#goesOff(shot); // too close: the physics would not catch it before it is in the ground
    if (shot.off) { this.#loose.delete(id); return; }
    if (aim && left < Infinity) { const to = prey ? this.#in(prey(Math.max(0.05, left))) : aim; if (to.distanceTo(_v.fromArray(shot.at(shot.hit))) > 0.25) shot.aim(to.toArray()); } // whoever drives went on, and the roof may be lower than it looked
    if (aim) { // a tank burns higher than the bomb that hit it, and the ones next to it may go along
      const h = this.hot && this.#homeAt(aim)?.home, big = h && h.plan?.oil ? oil(h.plan.r, h.plan.H)[0].fire : 0, all = big ? this.#farm(h) : null;
      this.#air(all ? { x: all.x, y: aim.y, z: all.z } : aim, big ? Math.max(boom?.reach ?? 0, big) : boom?.reach, all?.half, boom?.tnt);
    }
    shot.ready = true;
    shot.sent = performance.now();
    this.#balls.set(id, { r, arm, boom });
    this.tape.balls.set(id, { r, arm });
    this.tape.take(name, this.clock);
    const p = shot.at(shot.t + AHEAD), v = shot.way(shot.t + AHEAD), speed = Math.hypot(...v);
    if (arm.name === 'METEOR') { this.tape.note(this.clock, 'comet', id, p, r); this.tape.note(this.clock, 'falls', Math.max(0, shot.left)); }
    this.#roomy();
    this.sums.start({ name, kg: arm.mass, v: speed, id }, this.#t1);
    this.#aloft = Math.max(this.#aloft, this.clock + rested.s + 1 + 1.15 * (left < Infinity ? shot.left : 2));
    this.worker.postMessage({ do: 'ball', id, p, v, r, mass: arm.mass, boom });
  }

  /** Which way a row of bombs goes through a spot: where the most stands. */
  #lane(aim, eye, run = RUN) {
    const far = halfRow(run) + 16, homes = this.town.near(aim.x, aim.z, far).map(({ home }) => home), trees = this.town.wood(aim.x, aim.z, far), own = this.built.filter((b) => !b.home && !b.trees && b.first !== undefined);
    return lane([aim.x, aim.z], [eye.x, eye.z], (x, z) => [
      ...homes.filter((h) => within(h.out, x, z) || beside(h.out, x, z) < 4).map(({ id }) => ({ id, worth: 3 })),
      ...own.filter((b) => Math.hypot(b.at[0] - x, b.at[2] - z) < Math.max(3, 0.7 * b.size)).map((b) => ({ id: b, worth: 3 })),
      ...trees.flatMap((t, k) => (Math.hypot(t.x - x, t.z - z) < t.r + 2 ? [{ id: k, worth: 0.4 }] : [])),
    ], run);
  }

  raid = null; // the plane that drops them: { flight, from }
  #drops = []; // bombs that are still in the plane: { at, id, from, v, r, mass, boom }

  /** The plane comes in low and lets go of its bombs, one after the other. */
  #strike({ a, spots }, arm, boom, aim) {
    const now = this.clock + rested.s, ground = (x, z) => this.#rawAt(x, z) ?? this.#landAt(x, z) ?? aim.y, y = this.#landAt(aim.x, aim.z) ?? aim.y, top = y + RUN.high;
    this.#air({ x: aim.x, y, z: aim.z }, boom.reach, halfRow() + 26, boom.tnt);
    for (const k of [0, -1]) { const [x, z] = spots.at(k), end = new Vector3(x, ground(x, z), z); if (!this.#known(end, 20)) this.#go(end, 1500, 20).catch(() => {}); } // the ends may lie in the next place, and the plane needs a while
    const all = spots.map(([x, z], k) => drop([x, ground(x, z), z], k, top, a));
    for (const { from, v, at } of all) {
      const id = ++this.#ball;
      this.#balls.set(id, { r: arm.r, arm, boom });
      this.tape.balls.set(id, { r: arm.r, arm });
      this.#drops.push({ at: now + at, id, from, v, r: arm.r, mass: arm.mass, boom });
    }
    this.#drops.at(-all.length).flight = [[aim.x, aim.z], y, a];
    this.#aloft = now + 1 + Math.max(...all.map(({ hit }) => hit));
    this.#roomy();
    this.tape.take(arm.name, this.clock);
    this.sums.start({ name: arm.name, kg: arm.mass * all.length, v: Math.hypot(RUN.speed, RUN.push + 9.81 * (all[0].hit - all[0].at)), id: this.#ball - all.length + 1 }, this.#t1);
    this.raid = { flight: [[aim.x, aim.z], y, a], from: now };
    this.told.strike?.(this.raider());
  }

  /** Everything that was thrown and is in the air right now: [{ at: where, in the scene, r }]. */
  airborne() {
    const out = [], P = this.newer;
    for (const s of this.#loose.values()) if (!s.off) { const p = [...s.at()]; out.push({ id: s.id, p, at: this.#out(_v.fromArray(p)).clone(), r: s.r, reach: s.boom?.reach ?? 0 }); }
    for (const [id, i] of this.#single) { const b = id > 0 && this.#balls.get(id), p = b?.r && P[8 * i + 1] > -4000 && [P[8 * i], P[8 * i + 1], P[8 * i + 2]]; if (p) out.push({ id, p, at: this.#out(_v.fromArray(p)).clone(), r: b.r, reach: b.boom?.reach ?? 0 }); }
    return out;
  }

  /** Something in the air met a plane and goes off right there. id: which one, p: where, in the frame. */
  burst(id, p) {
    const s = this.#loose.get(id), b = this.#balls.get(id), boom = s ? s.boom : b?.boom;
    if (!boom || s?.off) return;
    if (s) s.off = { p, v: s.way(), at: performance.now() }; else { this.#balls.delete(id); this.worker.postMessage({ do: 'gone', ids: [id] }); }
    this.pops(p, boom);
  }
  /** A blast in the middle of the air, or wherever somebody wants one. p: in the frame, boom: { reach, out, tear, fire }: fire is how large it looks, when that is not the reach. */
  pops(p, boom) {
    const now = performance.now(), looks = boom.fire ?? boom.reach;
    this.#air(new Vector3(...p), looks, boom.gas && looks > 14 ? 2.4 * burns(looks) : 0, boom.tnt); // a tank of oil
    this.#bang({ p, ...boom, reach: looks });
    this.#early.push({ p, until: now + 2600 });
    this.#posted.push({ p, ...boom, t: now });
    this.worker.postMessage({ do: 'blast', p, ...boom });
  }
  flashes(f) { this.#flashes.push({ from: this.clock + rested.s, fire: 1, ...f }); }
  /** So many times everything has got other numbers, because the frame moved. */
  get frames() { return this.#frames; }
  /** From the scene into the frame: how something lies. */
  lies(q) { this.#in(_v.set(0, 0, 0)); return _q.setFromRotationMatrix(_inv).multiply(q).toArray(); }
  /** And the other way round: a way, or a speed. */
  along(v, out = new Vector3()) { return out.fromArray(v).applyQuaternion(this.turned); }
  /** How high the ground is under a spot of the frame, or the roof there, or null. */
  floorUnder(p) { const q = this.#out(_w.fromArray(p)).clone(), h = this.groundAt(q) ?? this.world.floorAt(q.x, q.z); return h === null || h === undefined ? null : this.#in(q.setY(h)).y; }

  /** Thrown at a plane: it goes to where that will be. If it misses, it comes down somewhere. bird: { id, prey(s): where it is in s seconds, in the scene }. */
  #leads(look, from, arm, boom, bird) {
    const shot = this.#release(look, from, arm, boom, this.#in(bird.prey(0)).clone(), bird.prey);
    if (arm.name !== 'METEOR') { // as soon as it can be there without being thrown much harder than it has to
      let best = Infinity, t = 1;
      for (let s = 0.4; s < 5; s += 0.1) { const hard = this.#in(bird.prey(s)).distanceTo(_w.fromArray(shot.p)) / s + 12 * s; if (hard < best) { best = hard; t = s; } }
      shot.hit = t;
    }
    shot.aim(this.#in(bird.prey(shot.hit)).toArray());
    shot.bird = bird.id;
    return shot;
  }
  /** A missile leaves: first it drops, then its engine lights. aim: what it goes for on the ground, when it is no plane. */
  #launches({ dir }, drone, arm, boom, bird, aim) {
    const from = this.#in(_v.copy(drone.pos)).clone(), d = dir.clone().applyQuaternion(_q.setFromRotationMatrix(_inv)), to = bird ? this.#in(bird.prey(0.5)).clone() : aim?.clone() ?? from.clone().addScaledVector(d, 3500);
    from.addScaledVector(d, 0.9).addScaledVector(_up, -0.35);
    const id = ++this.#ball, shot = new Rocket({ id, since: performance.now(), p: from.toArray(), v: d.multiplyScalar(16).toArray(), r: arm.r, arm, boom, to: to.toArray() });
    shot.bird = bird?.id ?? null;
    shot.trail = new Trail(this.fire.puffs, { gap: 1.7, every: 0.025 });
    this.#loose.set(id, shot);
    this.told.rocket?.(this.#out(_v.copy(from)).clone(), id);
    return shot;
  }
  /** What a missile leaves behind: white smoke from its engine, and a flame that lights up everything around. p: where it is, in the frame. */
  #jets(s, p, dt) {
    if (!s.burns) return;
    const v = s.way(), l = Math.hypot(...v) || 1, back = v.map((x) => -x / l), { puffs } = this.fire, j = () => Math.random() - 0.5;
    s.trail.go(p.map((x, k) => x + 1.1 * back[k]), dt, (q, ago) => puffs.add(q, v.map((x, k) => 0.04 * x + 9 * back[k] + j()), 0.2 + 0.1 * Math.min(1, 2 * s.t), 0.3 + 0.7 * Math.min(1, 1.2 * s.t), (0.7 + 4.5 * Math.min(1, 1.1 * s.t)) * (0.8 + 0.4 * Math.random()), ROCKET, this.clock, ago)); // whoever fired it wants to see where it goes: right in front of them it is gone at once
    for (let k = 0; k < 3; k++) puffs.add(p.map((x, e) => x + (1 + 0.5 * k) * back[e]), v.map((x, e) => 0.96 * x + 14 * back[e]), 0.34 - 0.06 * k, 0.2, 0.07, FLAME, this.clock);
    this.fire.on = true;
    if (performance.now() > (s.shines ?? 0)) { s.shines = performance.now() + 45; this.flashes({ p: p.map((x, k) => x + 1.4 * back[k]), r: 9, light: 16, long: 0.09 }); }
  }

  /** Where that plane is by now, in the scene, and which way it goes: { at, way, climb, gone: seconds since it was called, left: until it is right overhead }. Null when there is none. */
  raider() {
    if (!this.raid) return null;
    const { flight: [mid, y, a], from } = this.raid, t = this.clock + rested.s - from, p = plane(t, mid, y, a), q = plane(t + 0.1, mid, y, a), at = this.#out(_v.fromArray(p.at)).clone();
    if (t < -0.5 || t > p.over + 14) { this.raid = null; return null; }
    return { at, way: this.#out(_v.fromArray(q.at)).clone().sub(at).normalize(), climb: p.climb, gone: t, left: p.over - t };
  }

  /** The real houses something thrown at a spot can break: the one that is hit, and for what blows up all around it, the closest first. */
  #targets(p, arm) {
    const boom = this.#boom(arm), reach = boom ? boom.reach * 1.1 : 2.5, many = arm.all ? 60 : arm.most ?? (boom ? (boom.reach > 15 && this.fine ? 8 : 5) : 1), out = []; // a school or a capitol has a dozen parts: whoever really gets hurt must not go without because of them
    for (const { home, far: off } of this.town.near(p.x, p.z, reach)) {
      if (off < 1 && !boom && !this.#meant(home, p)) continue;
      const shape = this.town.plan(home), c = Math.cos(shape.turn), s = Math.sin(shape.turn), u = (p.x - home.x) * c - (p.z - home.z) * s, v = (p.x - home.x) * s + (p.z - home.z) * c;
      shape.parts.forEach((b, part) => { const far = b ? Math.hypot(Math.max(b[0] - u, 0, u - b[2]), Math.max(b[1] - v, 0, v - b[3])) : 0; if (far <= reach) out.push({ home, part, name: `${home.id}/${part}`, far }); });
      if (out.length >= many) break;
    }
    return out.sort((a, b) => a.far - b.far).slice(0, many);
  }

  /** What one looks at, in the frame of the smashing: a block, or else Google's world. trees: false looks through them. */
  #aim(eye, dir, trees = true) {
    const at = this.world.hit(eye, dir, dir.y < -0.2 ? 5 * SIGHT : SIGHT), o = this.#in(eye), d = dir.clone().applyQuaternion(_q.setFromRotationMatrix(_inv));
    let far = Math.min(at ? at.distanceTo(eye) : Infinity, this.#parks.length ? this.#ours(o, d) : Infinity);
    far = Math.min(far, this.posts?.(eye, dir, Math.min(far, SIGHT)) ?? Infinity);
    const P = this.newer, L = this.blocks.look.image.data;
    for (const b of this.built) if (trees || !b.trees) for (let i = b.first; i < b.first + b.n; i++) {
      const p = 8 * i, l = 16 * i, x = o.x - P[p], y = o.y - P[p + 1], z = o.z - P[p + 2], along = -(x * d.x + y * d.y + z * d.z), r = (L[l] + L[l + 1] + L[l + 2]) / 2;
      if (along < -r || along > far + r || x * x + y * y + z * z - along * along > r * r || P[p + 3] > 0.5) continue;
      _q.set(-P[p + 4], -P[p + 5], -P[p + 6], P[p + 7]);
      const e = _v.set(x, y, z).applyQuaternion(_q), f = _w.copy(d).applyQuaternion(_q);
      let near = 0, end = far;
      for (const [a, g, h] of [[e.x, f.x, L[l] / 2], [e.y, f.y, L[l + 1] / 2], [e.z, f.z, L[l + 2] / 2]]) { const u = (-h - a) / (g || 1e-9), v = (h - a) / (g || 1e-9); near = Math.max(near, Math.min(u, v)); end = Math.min(end, Math.max(u, v)); }
      if (near < end && near > 0) far = near;
    }
    const h = this.aside.size ? this.aside.hit(o.toArray(), d.toArray(), Math.min(far, SIGHT)) : null;
    if (h) far = h.far;
    return far < Infinity ? o.addScaledVector(d, far) : null;
  }

  /** A ball that hangs under the drone, or the end of it. */
  hang(drone) {
    if (this.cut()) return '';
    this.#anchor(drone.pos);
    const p = this.#in(drone.pos), id = this.#hung = ++this.#ball, arm = this.arm.tons ? this.arm : ARMS[2], r = radius(arm.mass);
    this.#balls.set(id, { r, arm });
    this.tape.balls.set(id, { r, arm });
    this.#roomy();
    if (!this.#known(p)) this.#go(p.clone(), 500);
    this.worker.postMessage({ do: 'hang', id, r, mass: arm.mass, p: p.toArray(), length: CABLE + r });
    return '';
  }

  /** Only so many balls at a time: the oldest one goes, but not the one on the cable. */
  #roomy() { for (const id of this.#balls.keys()) { if (this.#balls.size <= BALLS) return; if (id === this.#hung || this.#flying(id)) continue; this.#balls.delete(id); this.worker.postMessage({ do: 'gone', ids: [id] }); } }

  /** Shakes the ground. */
  async quake(ray, drone, hard = 16, long = 8) {
    this.#anchor(drone?.pos ?? ray.eye);
    const ahead = () => { const q = this.#ahead(ray.dir, drone); return q && this.#in(q).clone(); }, p = this.#aim(ray.eye, ray.dir) ?? ahead(), near = p ? this.town.near(p.x, p.z, 45).slice(0, 4).filter(({ home }) => this.town.plan(home)) : [];
    if (p) this.told.quake(long); // the rumble comes first, as with a real one
    if (p && (near.length || !this.built.length || this.aside.near(p.x, p.z, 8).length)) { // the real houses around there, as many as there is room for. Where there are none, what stands already gets shaken, no matter where one looks
      const round = this.#since0;
      if (!this.#known(p, 16)) await this.#go(p.clone(), 250, 16);
      await this.#ready(p, 8);
      if (round !== this.#since0 || !this.on) return;
      await Promise.race([Promise.all(near.map(({ home }) => { const part = this.town.part(home, p.x, p.z); return this.#wake({ home, part, name: `${home.id}/${part}` }, p); })), new Promise((ok) => { setTimeout(ok, 1200); })]); // whoever comes later is shaken for the rest of the time
      if (round !== this.#since0 || !this.on) return;
    }
    if (!this.built.length) return;
    this.sums.start({ name: 'EARTHQUAKE', quake: { hard, long } }, this.#t1);
    this.worker.postMessage({ do: 'quake', hard, long });
    if (!p) this.told.quake(long);
    this.tape.take('EARTHQUAKE', this.clock);
    this.tape.note(this.clock, 'quake', long);
  }

  /** Where a building is, in the scene, at this part of its height. */
  middle(b, part = 0.4) { return this.#out(_v.set(b.at[0], b.at[1] + b.tall * part, b.at[2])).clone(); }

  /** Everything that was built stands again, the rest is swept away. */
  async again() {
    this.thrown = 0;
    this.gush.clear();
    this.marks = []; // no dust on what is new
    const far = this.aside.list.filter((r) => !r.item.home && !r.item.trees && !r.item.car).map((r) => r.item), here = (b) => !b.home && !b.car && (!b.trees || this.cooked.has(b.kind)); // Google's buildings are whole again, and the cars drove on
    this.#sweep(true);
    const run = this.#run;
    for (const b of this.built) { if (!here(b)) this.#free(b); b.slot = b.old = undefined; b.blew = false; for (const t of b.trees ?? []) t.down = t.leans = t.lit = undefined; }
    this.built = this.built.filter(here);
    for (const item of far) { const { look } = this.cooked.get(item.kind); item.old = undefined; this.aside.put({ id: 0, item, look, pose: stood(look, item.at, item.turn), site: [...item.at, item.turn], pad: this.#concrete(item) }); }
    this.#tally();
    this.town.rest();
    for (const g of [...this.#grounds]) if (run === this.#run) { if (this.built.some((b) => this.#on(b.at[0], b.at[2]) === g)) await this.#survey(g); else this.#quit(g); } // Google's picture is whole again there
    for (const b of [...this.built]) { if (run !== this.#run) return; await this.#raise(b); if (b.trees && run === this.#run) { this.#hollow(); this.#unwax(b); } }
    if (run === this.#run) this.#firm();
  }

  /** Nothing is broken anymore, and nothing stands there. street: but the houses around it, those that are only looked at, stay. aside: the physics only goes somewhere else, and what it has let go of stays in the picture. */
  #sweep(street = false, aside = false) {
    this.#aloft = -Infinity;
    if (!aside) this.#loose.clear();
    this.leave();
    if (!street) this.#unfront(aside);
    if (!aside) {
      const ids = this.aside.list.filter((r) => r.id).map((r) => r.id);
      if (ids.length) this.worker.postMessage({ do: 'lose', ids });
      for (const { item } of this.aside.list) this.#free(item);
      this.aside.clear();
      this.#lying = [];
      this.#ruins.clear();
    }
    this.worker.postMessage({ do: 'clear', run: ++this.#run });
    this.#posted = aside ? this.#posted.filter((q) => performance.now() - q.t < 20000) : [];
    for (const { t: _, ...q } of this.#posted) this.worker.postMessage({ do: 'blast', ...q }); // what was about to blow up still does, wherever the physics is now
    this.#since0 = this.#run;
    for (const id of [...this.#lots.keys()]) if (!this.#fronts.has(id) && !(aside && this.#kin(id))) this.#unlot(id);
    for (const lot of this.#lots.values()) lot.old = aside && lot.dirt.visible; // it lies open already when the next tape begins
    if (!aside) {
      for (const p of [...this.pits]) this.#fill(p, true);
      for (const p of [...this.#parks]) this.#vacate(p);
      this.#passed.clear();
      this.#lost.clear();
      this.#unlit = null;
      this.#stumps.clear();
      if (this.gap.on) { this.gap.clear(); this.light.setHoles(false); this.light.opened(); }
    }
    this.#blast = null;
    if (this.#fronts.size && !aside) { // Google's are back, and ours wait for the next blow
      for (const [id, f] of this.#fronts) { const lot = this.#lots.get(id); lot.level = false; this.#dig(lot, false); this.#hollow(); this.#opens(lot); Object.assign(f, { on: false, fade: 0, open: 0, since: Infinity }); this.street.show(id, false); this.#shown(lot, false); }
      this.#firm();
    }
    this.#next = null;
    this.#later = 0;
    this.blocks.uniforms.veiled.value.fill(0);
    for (const r of this.#reports) this.#spare.push(r.pose);
    this.#reports = [];
    this.#single = new Map();
    this.#before = new Map();
    this.#balls.clear();
    this.#lively = [];
    this.void = this.#ray = this.twister = null;
    this.fire.twister.show(null);
    if (!aside) { this.#blows = []; this.#felt.clear(); this.#owed.clear(); this.#undug = []; this.#missing = []; this.#sore.clear(); }
    for (const mesh of this.#parts.values()) this.group.remove(mesh);
    this.#parts.clear();
    this.#count = 2;
    this.#coming2 = [];
    this.#flashes = [];
    this.#fires = [];
    this.#pools = [];
    this.#lit.clear();
    this.#leaking.clear();
    this.#blown.clear();
    this.#rattled.clear();
    if (!aside) this.#clean();
    this.#hung = this.core = this.loud = 0;
    this.#downs = 0;
    this.#tally();
    this.moving = this.#awake = this.#dozes = false;
    this.#cinders.length = 0;
    this.#time.rest();
    this.blocks.clear();
    this.tape.clear(null, this.marks);
    this.sums.clear();
    if (!aside) this.bill.clear();
    this.blaze.clear();
    this.#charred.clear();
    this.#ashes.clear();
    this.burnt = false;
    this.#billed = -1;
  }

  clear() {
    if (this.failed && this.#works) this.#revive();
    this.thrown = 0;
    this.picking = false;
    this.site = this.ground = this.fixed = null;
    this.#sweep();
    for (const b of this.built) this.#free(b);
    this.built = [];
    this.#tally();
    this.#tidy();
    this.anchored = false;
    for (const p of this.#tiles.splice(0)) p.off();
    this.#unground();
    this.smoke.box = null;
    this.#holder = null;
    this.dust.clear(); // it is counted from the same spot as everything else
    this.gush.clear();
    this.marks = [];
    this.fire.clear();
    this.wave = null;
    this.bits.clear();
    this.#tried.clear();
    this.hues.clear();
    this.portraits.clear();
  }

  /** Somebody goes to another place all at once, from a list. True if everything that is broken stays broken meanwhile: it does unless that place is too far away to be counted from the same spot. */
  travel(lat, lon) {
    if (!this.on || this.failed || !this.anchored || !this.#scars()) return false;
    const p = this.#in(this.world.toWorld(lat, lon, 0));
    if (Math.hypot(p.x, p.z) > WIDEST - HALF) return false;
    this.leave();
    this.picking = false;
    this.site = this.ground = this.fixed = null;
    return true;
  }

  // ------------------------------------------------ vehicles out of the traffic, see crash.js

  #coming2 = []; // { item, seen }: they are in the physics already, but no report has them yet

  /** Gets all kinds of them ready, one after the other, before anybody needs them. names: of the vehicles, or of what stands along the streets (props.js). */
  async garage(names = DRIVEN) { for (const name of names) { if (this.cooked.has(`ride:${name}`)) continue; await new Promise((ok) => { setTimeout(ok, PROPS[name] || mast(name) ? 30 : 900); }); if (this.failed) return; try { await this.#cook(`ride:${name}`); } catch (err) { console.warn(name, err.message); } } } // one by one, so that the houses do not wait for them

  /** How loud the water is that shoots up somewhere, 0 to 1, for somebody who is there, and how far away the closest of it is. */
  rush(eye) { let loud = 0, far = 999; for (const { at, hard } of this.gush.roar) { const d = this.#out(_v.set(...at)).distanceTo(eye); loud += hard * Math.min(1, 14 / (d + 10)); far = Math.min(far, d); } return [Math.min(1, loud), far]; }

  /** Is that one ready to be broken? */
  garaged(name) { return this.cooked.has(`ride:${name}`); }

  /** One of them drives into the physics: from now on it breaks like everything else. kind: see vehicles.js, at, q, v: where it is, how it lies there and how fast it is, in the scene, paint: its color, seen(): from now on it is on the picture. Resolves to false when that cannot be.
   *  prop: it does not drive, it stands along the street (props.js), and its foot is in the ground. feet: how much higher than that the ground is where each of its wires ends (masts.js). seen gets where it is and what it is from now on. */
  async ride({ kind: name, at, q, v, w, paint, prop = false, feet = null }, seen = () => {}) {
    const kind = `ride:${name}`, cooked = this.cooked.get(kind);
    if (!cooked || !this.on || this.failed || this.film || !this.#known(this.#in(at), 9)) return false;
    const here = this.#in(at), land = this.#landAt(here.x, here.z);
    if (this.#gives(here.x, here.y, here.z) === null && (land === null || land > here.y + 1.4 || land < here.y - 6)) return false; // under a bridge, or on one the physics does not know
    const like = (b) => b.car && Boolean(b.prop) === prop, rides = this.built.filter(like), run = this.#run, eye = this.#in(this.eye ?? this.#eye).toArray();
    if (prop && land !== null && land > here.y) at = at.clone().add(this.#out(_w.set(here.x, land, here.z)).sub(at)); // it stands on the ground the physics knows
    if (rides.length + this.#coming2.filter((e) => like(e.item)).length >= (prop ? (this.fine ? 60 : 16) : this.fine ? 34 : 12)) { // the one farthest away makes room
      const far = (b) => Math.hypot(b.at[0] - eye[0], b.at[2] - eye[2]), old = rides.sort((a, b) => far(b) - far(a))[0];
      if (!old) return false;
      await this.#shelve([old]);
      if (this.built.includes(old)) this.#drop(old);
      if (run !== this.#run) return false;
    }
    const item = { kind, car: true, prop, name, at: this.#in(at).toArray(), turn: 0, size: Math.max(prop ? 1 : 2.6, cooked.look.reduce((m, x, i) => (i % 16 === 6 || (prop && i % 16 === 4) ? Math.max(m, Math.abs(x)) : m), 0) + 0.5), tall: cooked.tall, paint, unpin() {} };
    if (prop) Object.assign(item, { foot: item.at.slice(), parts: PROPS[name] ? PROPS[name].parts ?? cooked.n : 0, way: new Euler().setFromQuaternion(_q.setFromRotationMatrix(_inv).multiply(q), 'YXZ').y });
    if (cooked.guys?.length) Object.assign(item, { guys: cooked.guys, cut: new Map(), feet });
    item.peak = cooked.peak;
    item.slot = this.#slot(item);
    if (item.slot === undefined) return false;
    _q.setFromRotationMatrix(_inv);
    const way = v.clone().applyQuaternion(_q), lies = _q.clone().multiply(q), entry = { item, seen };
    item.v = way.toArray();
    this.#coming2.push(entry);
    const { built } = await this.#ask({ do: 'build', kind, made: cooked.made, at: item.at, turn: 0, q: lies.toArray(), v: item.v, w, feet: item.feet, run });
    if (run !== this.#run || !built || built.no) { this.#coming2 = this.#coming2.filter((e) => e !== entry); return false; }
    Object.assign(item, { first: built.first, n: built.n, stamp: built.stamp, mass: built.mass, bonds: built.bonds, from: built.time });
    this.#awake = this.moving = true;
    if (this.hot && !prop) { // where its tank is: low, in the back
      const { look } = cooked, spot = (i) => Math.hypot(look[16 * i + 4], look[16 * i + 5] - 0.5, look[16 * i + 6] - 0.55 * (item.size - 0.5));
      let best = 0;
      for (let i = 1; i < built.n; i++) if (spot(i) < spot(best)) best = i;
      this.#fuse([{ i: built.first + best, ...tank(built.mass.reduce((a, b) => a + b, 0)) }]);
    }
    return true;
  }

  /** These wires of a mast are cut. list: which of its guys. */
  snip(item, list) {
    const now = list.filter((k) => !item.cut.has(k));
    if (!now.length || item.first === undefined || this.film) return;
    for (const k of now) item.cut.set(k, this.clock);
    this.worker.postMessage({ do: 'snip', first: item.first, list: now, run: this.#run });
    this.#awake = this.moving = true;
  }

  /** Where a spot on a piece of something is right now, in the scene, or null while it is not in the physics. i: which piece of it, la: the spot, counted from the middle of the piece. */
  joint(item, i, la, out) {
    if (item.first === undefined) return null;
    const a = this.older, b = this.newer, o = 8 * (item.first + i) + 4;
    if (!(b[o - 3] > -4000)) return null;
    this.#where(item.first + i, this.#between, out);
    return this.#out(out.add(_w.fromArray(la).applyQuaternion(_q.set(a[o], a[o + 1], a[o + 2], a[o + 3]).slerp(_inv2.set(b[o], b[o + 1], b[o + 2], b[o + 3]), this.#between))), out);
  }
  #between = 1; // how far the picture is from the last report but one to the last one

  /** The first report that has them came: now they can be seen. seen: what it has. */
  #arrive(stamp) {
    const { blocks } = this, L = blocks.look.image.data, B = this.#base, A = this.older, P = this.newer, u = blocks.uniforms, dt = Math.max(0, this.#t1 - this.#t0), rest = [];
    for (const e of this.#coming2) {
      const { item } = e, { first, n, slot: s, v, paint } = item;
      if (first === undefined || item.stamp > stamp) { rest.push(e); continue; }
      const { look } = this.cooked.get(item.kind), place = slot(s);
      L.set(look, 16 * first);
      for (let i = 0; i < n; i++) {
        const o = 16 * (first + i), p = 8 * (first + i);
        for (let k = 0; k < 8; k++) A[p + k] = B[p + k] = P[p + k];
        for (let k = 0; k < 3; k++) { L[o + 4 + k] = P[p + k]; A[p + k] -= v[k] * dt; } // all of them share one place, so they are told where they are in the frame itself
        for (let k = 0; k < 4; k++) L[o + 8 + k] = P[p + 4 + k];
        L[o + 12] = look[16 * i + 12] + place;
        if (paint !== undefined && L[o + 15] > 0) { if (L[o + 14] === L[o + 15]) L[o + 14] = paint; L[o + 15] = paint; }
      }
      u.veiled.value[s] = 0;
      u.paints.value[s] = -1;
      u.sites.value[s].set(0, 0, 0, 0);
      u.births.value[s].set(-99, 0);
      this.#count = Math.max(this.#count, first + n);
      this.built.push(item);
      blocks.add(first, n);
      this.#keep(item);
      const late = this.clock - item.from;
      e.seen(this.#out(_v.fromArray(item.at).add(_w.fromArray(v).multiplyScalar(late))).clone(), item);
    }
    if (rest.length < this.#coming2.length) { blocks.look.needsUpdate = blocks.older.needsUpdate = blocks.newer.needsUpdate = true; this.#shaded = ''; }
    this.#coming2 = rest;
  }

  /** How high the ground the physics knows is at a spot of the scene, in the scene, or null. */
  groundAt(pos) { const p = this.#in(pos), y = this.#known(p, 3) ? this.#landAt(p.x, p.z) : null; return y === null ? null : this.#out(_w.set(p.x, y, p.z)).y; }

  /** Where something that falls comes down within so many seconds, in the frame of the smashing, or null. b: { p, v }. */
  lands({ p: [x, y, z], v: [a, b, c] }, soon) {
    for (let t = 0; t <= soon; t += 0.03) { const u = x + a * t, w = z + c * t, v = y + b * t - 4.905 * t * t, h = this.#landAt(u, w); if (h !== null && v < h + 0.5) return [u, h, w]; }
    return null;
  }

  /** What flies around and could hit somebody in the next moment, in the frame of the smashing. balls: [{ p, v, r }], bits: x, y, z and the speeds of fast pieces, six numbers each, at most so many. */
  threats(most = 700) {
    const same = this.#threat;
    if (same && same.clock === this.clock && same.t1 === this.#t1) return { balls: [...same.balls], bits: same.bits }; // two may ask in the same picture
    const A = this.older, P = this.newer, dt = this.#t1 - this.#t0, balls = [], bits = [];
    if (!this.moving || !(dt > 0)) return { balls, bits };
    const v = (i, k) => (P[8 * i + k] - A[8 * i + k]) / dt;
    for (const [id, i] of this.#single) if (id > 0 && this.#before.has(id)) balls.push({ p: [P[8 * i], P[8 * i + 1], P[8 * i + 2]], v: [v(i, 0), v(i, 1), v(i, 2)], r: this.#balls.get(id)?.r ?? 1, id, boom: this.#balls.get(id)?.arm?.boom?.reach ?? 0 });
    let n = 0;
    for (const b of this.built) if (!b.trees && b.first !== undefined) n += b.n;
    const step = Math.max(1, Math.ceil(n / 9000));
    for (const b of this.built) {
      if (b.trees || b.first === undefined) continue;
      for (let i = b.first + (this.#offset2++ % step); i < b.first + b.n && bits.length < 6 * most; i += step) {
        const x = v(i, 0), y = v(i, 1), z = v(i, 2);
        if (x * x + y * y + z * z > 14 && P[8 * i + 3] < 0.9 && P[8 * i + 1] > -4000) bits.push(P[8 * i], P[8 * i + 1], P[8 * i + 2], x, y, z);
      }
    }
    this.#threat = { clock: this.clock, t1: this.#t1, balls, bits };
    return { balls: [...balls], bits };
  }
  #threat = null;
  #offset2 = 0;

  #swept = -1;
  /** Where something lies on the ground that a driver has to stop for, at one of the places the physics knows, each time the next one: { of: the place, lies: { box, cell, n, on, what } or null }. All of them at once would take longer than a picture has. what: the kinds of things that lie on a road. */
  litter() { const all = this.#grounds, g = all[this.#swept = (this.#swept + 1) % Math.max(1, all.length)]; return g ? { of: g, lies: this.built.length ? this.#litter(g, 1) : null } : null; }
  /** Is this still one of those places? */
  keeps(g) { return this.#grounds.includes(g); }
  /** A crater is a hole in the road wherever it is, also long after the physics has forgotten that place. One like those of litter() for each, the same one as long as it is there. */
  holes() {
    return this.pits.map((p) => {
      if (!p.lies) {
        const size = Math.ceil(1.3 * p.r) + 1, n = 2 * size, x0 = Math.floor(p.x) - size, z0 = Math.floor(p.z) - size, on = new Uint8Array(n * n);
        for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) if (p.far(x0 + i + 0.5, z0 + j + 0.5) <= 1.1) on[j * n + i] = 1;
        p.lies = { box: [x0, z0, x0 + n, z0 + n], cell: 1, n, on, what: null };
      }
      const l = p.lies;
      if (l.what === null && this.#on(p.x, p.z)?.land.road) l.what = [0, 1, 2, 3, 4, 5, 6, 7, 8].some((k) => this.#road(p.x + (k % 3 - 1) * 0.7 * p.r, p.z + (Math.floor(k / 3) - 1) * 0.7 * p.r)) ? 'crater' : '';
      return l;
    });
  }
  #litter(a, cell) {
    const P = this.newer, B = this.#base, n = Math.round(2 * HALF / cell), reaches = ([x, , z], r) => Math.max(Math.abs(x - a.x), Math.abs(z - a.z)) < HALF + r;
    const on = new Uint8Array(n * n), x0 = a.x - HALF, z0 = a.z - HALF, what = new Set();
    let some = 0;
    for (const b of this.built) {
      if (b.first === undefined || !reaches(b.at, b.size + 60)) continue;
      const stood = b.home || b.trees; // it was there before the road was drawn. What somebody put up on the road is in the way while it stands, too
      if (b.shape?.rows && b.seen) for (let i = b.first, end = b.first + (b.deck ??= decked(b.shape)).many; i < end; i++) { // where a piece of its deck is missing nobody gets across
        const o = 8 * i;
        if (P[o + 3] < 0.75 && P[o + 1] > B[o + 1] - 0.3 && Math.hypot(P[o] - B[o], P[o + 2] - B[o + 2]) < 0.8) continue;
        for (const [p, q] of [[0.4, 0.4], [-0.4, 0.4], [0.4, -0.4], [-0.4, -0.4]]) { const u = Math.floor((B[o] + p - x0) / cell), v = Math.floor((B[o + 2] + q - z0) / cell); if (u >= 0 && v >= 0 && u < n && v < n && !on[v * n + u]) { on[v * n + u] = 1; some++; } }
        what.add('bridge');
      }
      for (let i = b.first; i < b.first + b.n; i++) {
        const o = 8 * i, y = P[o + 1];
        if (y < -4000 || P[o + 3] > 0.95 || (stood && Math.abs(P[o] - B[o]) + Math.abs(y - B[o + 1]) + Math.abs(P[o + 2] - B[o + 2]) < 0.6)) continue;
        const u = Math.floor((P[o] - x0) / cell), v = Math.floor((P[o + 2] - z0) / cell);
        if (u < 0 || v < 0 || u >= n || v >= n || on[v * n + u]) continue;
        const h = this.#landAt(P[o], P[o + 2]);
        if (h !== null && (y < h + 0.12 || y > h + 4.2)) continue;
        on[v * n + u] = 1;
        some++;
        if (this.#paved3(P[o], P[o + 2], y)) what.add(b.prop ? 'prop' : b.car ? 'car' : b.trees ? 'tree' : b.shape?.rows ? 'bridge' : b.home ? (b.tall > 11 || b.size > 17 ? 'building' : 'house') : b.kind);
      }
    }
    return some ? { box: [x0, z0, x0 + 2 * HALF, z0 + 2 * HALF], cell, n, on, what } : null;
  }

  /** Does a bridge of ours give way there? 0: it holds, 1: that piece of its deck is gone or on its way down, null: there is none, or they drive under it. at: a spot of the frame. */
  #gives(x, y, z) {
    const P = this.newer, B = this.#base;
    for (const b of this.built) {
      if (!b.shape?.rows || b.first === undefined || Math.hypot(x - b.at[0], z - b.at[2]) > b.size + 1) continue;
      const at = (b.deck ??= decked(b.shape))(x - b.at[0], z - b.at[2]);
      if (!at || Math.abs(y - b.at[1] - at.y) > 2.2) continue;
      const o = 8 * (b.first + at.piece);
      return P[o + 3] > 0.75 || P[o + 1] < B[o + 1] - 0.3 || Math.hypot(P[o] - B[o], P[o + 2] - B[o + 2]) > 0.8 ? 1 : 0;
    }
    return null;
  }

  /** Is the deck gone under somebody who drives? p: where they are, in the frame, h: which way they look. */
  sinks([x, y, z], h) { return [0, 1.5].some((s) => this.#gives(x + s * Math.sin(h), y, z - s * Math.cos(h)) === 1); }
  /** Is any bridge broken here? */
  get gapes() { return this.built.some((b) => b.shape?.rows && b.seen); }

  /** What lies on the shelf still lies on the road: { box, cell, n, on, what } for each, like litter(). */
  left() {
    return this.aside.list.flatMap((r) => {
      if (r.lies !== undefined) return r.lies ? [r.lies] : [];
      const { item, pose, look } = r, { at, turn, shape } = item, base = look && stood(look, at, turn), many = shape?.rows ? decked(shape).many : 0, size = Math.ceil(item.size + 14), n = 2 * size, on = new Uint8Array(n * n), x0 = Math.floor(at[0]) - size, z0 = Math.floor(at[2]) - size, put = (x, z) => { const i = Math.floor(x - x0), j = Math.floor(z - z0); if (i >= 0 && j >= 0 && i < n && j < n) on[j * n + i] = 1; };
      let some = false;
      for (let i = 0; i < pose.length / 8; i++) {
        const o = 8 * i, there = pose[o + 1] > -4000 && pose[o + 3] < 0.95, off = item.car || !base ? 1 : Math.abs(pose[o] - base[o]) + Math.abs(pose[o + 1] - base[o + 1]) + Math.abs(pose[o + 2] - base[o + 2]);
        if (there && off > 0.6) { put(pose[o], pose[o + 2]); some = true; }
        if (i < many && (!there || off > 0.6)) { for (const [u, v] of [[0.4, 0.4], [-0.4, 0.4], [0.4, -0.4], [-0.4, -0.4]]) put(base[o] + u, base[o + 2] + v); some = true; }
      }
      r.lies = some ? { box: [x0, z0, x0 + n, z0 + n], cell: 1, n, on, what: item.prop ? 'prop' : item.car ? 'car' : item.trees ? 'tree' : shape?.rows ? 'bridge' : item.home ? 'building' : item.kind } : null;
      return r.lies ? [r.lies] : [];
    });
  }

  /** The places where the physics knows the ground: [{ x, z, half }], in the frame of the smashing. */
  get known() { return this.#grounds.map(({ x, z, half }) => ({ x, z, half })); }
  /** A spot, or a direction, of the scene in the frame of the smashing. */
  into(v) { return this.#in(v).toArray(); }
  toward(v) { this.#in(v); return _v.copy(v).applyQuaternion(_q.setFromRotationMatrix(_inv)).toArray(); }
  /** How that frame stands in the scene. */
  get turned() { return _q.setFromRotationMatrix(this.group.matrixWorld); }

  /** Is this spot (in the scene) on the ground the physics knows? */
  covers(at, room = 9) { return this.#known(this.#in(at), room); }

  // ------------------------------------------------ the drone in pieces

  /** Lets parts of the drone fly off. parts: [{ mesh, p, q, s, drag }] in the scene. v: how fast the drone was, wild: how far they fly. core: the first one is what is left of it.
   *  hit: how fast it ran into something, which then breaks, too. */
  apart(parts, v, wild, pos, core = false, hit = 0) {
    if (this.failed) return false;
    this.#anchor(pos);
    const y = this.world.floorAt(pos.x, pos.z) ?? pos.y - 2000, floor = this.#in(_v.set(pos.x, y, pos.z));
    if (!this.#known(floor)) this.#go(floor.clone(), 250); // where all of it will come down
    const mid = this.#in(pos), turn = _q.setFromRotationMatrix(_inv).clone(), speed = v.clone().applyQuaternion(turn), r = () => (Math.random() - 0.5) * 2;
    const list = parts.map(({ mesh, p, q, s, drag }, n) => {
      const at = this.#in(p), to = q.clone().premultiply(turn), out = at.clone().sub(mid).normalize().multiplyScalar(wild), id = --this.#tag;
      if (core && !n) this.core = id;
      mesh.position.copy(at);
      mesh.quaternion.copy(to);
      this.#parts.set(id, mesh);
      this.tape.parts.set(id, mesh);
      this.group.add(mesh);
      return { id, p: at.toArray(), q: to.toArray(), s, drag, v: [speed.x + out.x + r() * wild * 0.5, speed.y + out.y + Math.random() * wild * 0.7, speed.z + out.z + r() * wild * 0.5], w: [r() * wild * 6, r() * wild * 6, r() * wild * 6] };
    });
    if (core) this.tape.take('CRASH', this.clock);
    if (hit) this.worker.postMessage({ do: 'burst', p: mid.toArray(), v: speed.clone().multiplyScalar(0.8).toArray(), reach: 1.4 + 0.11 * hit, out: 0.45 * hit });
    this.worker.postMessage({ do: 'parts', list });
    return true;
  }

  /** Where what is left of the drone is, in the scene, or null. */
  coreAt(out) { const m = this.#parts.get(this.core); return m ? this.#out(m.position, out) : null; }

  get partCount() { return this.#parts.size; }

  /** Sweeps up the parts of the drone. */
  whole() {
    if (!this.#parts.size) return;
    this.core = 0;
    for (const mesh of this.#parts.values()) this.group.remove(mesh);
    this.#parts.clear();
    this.worker.postMessage({ do: 'sweep', parts: true });
  }

  // ------------------------------------------------ once more, from the tape

  /** Keeps what the tape has to know of a building that was just put up. */
  #keep(item) {
    const { home, slot, first, n } = item, { look, uniforms: u } = this.blocks, L = look.image.data, B = this.#base, k = PAD0 + slot;
    this.tape.put(item, first, n, L.slice(16 * first, 16 * (first + n)), B.slice(8 * first, 8 * (first + n)), { slot, old: item.old, site: u.sites.value[slot].toArray(), pad: home || item.trees || item.car ? null : { looks: L.slice(16 * k, 16 * k + 16), base: B.slice(8 * k, 8 * k + 8) } });
  }

  /** Where the drone and the camera are, for the tape. eye: the camera. */
  track(drone, eye, whole, shown = 1, kind = 0) { // shown: does one see the drone, kind: which one it is
    if (!this.anchored || this.film) return;
    const w = this.was2 ??= { yaw: 0, q: new Quaternion(), clock: 0, x: [] }, p = this.#in(drone.pos, _v), q = _q.copy(eye.quaternion), { lean, vel } = drone;
    w.yaw += Math.atan2(Math.sin(drone.yaw - w.yaw), Math.cos(drone.yaw - w.yaw)); // it does not jump from one side of north to the other
    if (q.dot(w.q) < 0) q.set(-q.x, -q.y, -q.z, -q.w);
    w.q.copy(q);
    const x = [p.x, p.y, p.z, w.yaw, lean.pitch, lean.roll, drone.gimbal, whole ? 1 : 0, drone.engines && !drone.landed ? 1 : 0], c = this.#in(eye.position, _v);
    x.push(c.x, c.y, c.z, q.x, q.y, q.z, q.w, eye.fov, drone.falling ? 1 : 0, vel.x, vel.y, vel.z, shown, kind);
    this.tape.track(this.clock, performance.now() / 1000, x, this.clock !== w.clock || this.#awake);
    w.clock = this.clock;
  }

  /** A spot of the tape in the scene, and the other way around. */
  spot(p, out = new Vector3()) { return this.#out(out.fromArray(p), out); }
  onTape(p, out = new Vector3()) { return this.#in(p, out); }

  /** Is there something to watch again? */
  get taped() { return this.tape.length > 5; }

  /** Stops what happens and gets the tape out. From then on film.want says which moment is shown. False if there is none. */
  async watch() {
    if (this.film) return true;
    if (!this.taped) return false;
    this.#still = true;
    this.cook.postMessage({ do: 'hurry', all: 8000 });
    for (const t0 = performance.now(); this.#still && (this.#waking.size || this.#building || this.#moving || this.#planting || this.#rowing) && performance.now() - t0 < 8000;) await new Promise(requestAnimationFrame); // what is being put up right now has to stand first
    this.#still = false;
    if (this.film) return true;
    if (this.#waking.size || this.#building || this.#moving || this.#planting || this.#rowing || !this.taped) return false;
    const { blocks, gap, tape } = this, u = blocks.uniforms, L = blocks.look.image.data;
    const live = { built: this.built, marks: this.marks, wave: this.wave, all: this.all, down: this.down, downs: this.#downs, moving: this.moving, core: this.core, fires: this.#fires, leaking: this.#leaking, flashes: this.#flashes, blown: this.#blown, single: this.#single, before: this.#before, balls: this.#balls, parts: this.#parts, t0: this.#t0, t1: this.#t1, count: this.#count, fell: this.#fell, hung: this.#hung, drops: this.#drops, raid: this.raid, rested: rested.s,
      base: this.#base.slice(), older: this.older.slice(), newer: this.newer.slice(), looks: L.slice(), sites: u.sites.value.map((v) => v.clone()), births: u.births.value.map((v) => v.clone()), veiled: [...u.veiled.value], paints: [...u.paints.value], lots: [...this.#lots.values()].map((l) => [l, l.dirt.visible, l.edge?.visible]), holes: gap.copy(), box: this.smoke.box && { ...this.smoke.box } };
    this.film = { live, pose: new Float32Array(tape.start.length), k: -1, note: 0, next: Infinity, fresh: true, quiet: false, want: tape.from, hook: null };
    this.#balls = tape.balls;
    this.#parts = tape.parts;
    for (const mesh of tape.parts.values()) this.group.add(mesh);
    this.behind = false;
    this.load = 0.1;
    return true;
  }

  /** Back to what is going on now. Everything is as it was. */
  leave() {
    if (!this.film) return;
    const { film: { live }, blocks, gap, light } = this, u = blocks.uniforms, L = blocks.look.image.data;
    for (const [id, mesh] of this.#parts) { mesh.visible = true; if (!live.parts.has(id)) this.group.remove(mesh); }
    this.film = null;
    for (const p of this.pits) if (!p.on) { p.dig(true); this.#pit(p, true); }
    for (const k of ['built', 'marks', 'wave', 'all', 'down', 'moving', 'core']) this[k] = live[k];
    this.#fires = live.fires;
    this.#leaking = live.leaking;
    this.#flashes = live.flashes;
    this.#blown = live.blown;
    this.#single = live.single;
    this.#before = live.before;
    this.#balls = live.balls;
    this.#parts = live.parts;
    this.#t0 = live.t0;
    this.#t1 = live.t1;
    this.#count = live.count;
    this.#fell = live.fell;
    this.#hung = live.hung;
    this.#downs = live.downs;
    this.#base.set(live.base);
    L.set(live.looks);
    blocks.look.needsUpdate = true;
    live.sites.forEach((v, i) => u.sites.value[i].copy(v));
    live.births.forEach((v, i) => u.births.value[i].copy(v));
    live.veiled.forEach((v, i) => { u.veiled.value[i] = v; });
    live.paints.forEach((v, i) => { u.paints.value[i] = v; });
    for (const [lot, on] of live.lots) this.#shown(lot, on);
    const open = gap.fill(live.holes);
    light.setHoles(open);
    light.opened();
    blocks.clear();
    blocks.still(live.newer);
    this.older.set(live.older);
    for (const b of this.built) if (b.first !== undefined && (!b.home || b.seen)) blocks.add(b.first, b.n);
    this.#pads();
    this.smoke.clear();
    if (live.box) this.#box([live.box.x, live.box.y, live.box.z], live.box.half, live.box.high);
    this.clock = this.#breath = this.#time.clock;
    this.#drops = live.drops; // a plane that was on its way goes on
    this.raid = live.raid;
    rested.s = live.rested;
    this.#time.rest();
    this.loud = 0;
    this.#shaded = '';
  }

  /** How much concrete lies under it all. */
  #pads() { this.blocks.pads = this.built.reduce((m, b) => (b.home || b.trees || b.car ? m : Math.max(m, (b.slot ?? -1) + 1)), 0); }

  /** The moment film.want of the tape. */
  #show2() {
    const { film } = this;
    if (film.fresh || film.want < this.clock - 1e-6 || film.want > this.clock + 1) this.#rewind(film.want);
    this.clock = film.want;
    while (this.clock >= this.#t1 && this.#onward());
    this.#unveil();
    const { notes } = this.tape;
    for (; film.note < notes.length && notes[film.note].t <= this.clock; film.note++) this.#noted(notes[film.note]);
  }

  /** What is written down beside the physics. */
  #noted({ t, what, with: w }) {
    if (what === 'strike') { this.raid = { flight: w[0], from: t - RUN.first }; this.#says.strike?.(this.raider()); return; }
    if (what === 'burn') { if (t + w[1] > this.clock) this.#fires.push({ i: w[0], from: t, until: t + w[1], r: w[2], oil: w[3], up: w[4], off: w[5] }); else this.#char(w[0]); } else if (what === 'air') this.#box(...w);
    else if (what === 'twist') { this.twister = { ...this.twister, from: t - (this.twister?.t ?? 0), long: 1e9, most: 0, way: [0, 0], ...w[0] }; this.twister.t = this.clock - (this.twister.born ??= t); this.fire.twister.show(this.twister); this.fire.on = true; } else if (what === 'calm') { this.twister = null; this.fire.twister.show(null); }
    else if (what === 'beam') { this.fire.beams.put(w[0], w[1], { ...w[2], clock: t }); this.fire.on = true; } else if (what === 'laser') { this.fire.beams.put(w[0], w[1], { wide: 0.1, color: [1, 0.2, 0.05], clock: t, name: 'laser' }); this.fire.on = true; } else if (what === 'dark') this.fire.beams.off('laser', t); else if (what === 'hole') this.void = { p: w[0], from: t, long: w[1], reach: w[2] }; else if (what === 'comet') this.fire.comet(...w, t); else this.#says[what]?.(...w);
  }

  /** Goes to another moment: from the beginning, and quickly through all that happened until then. The dust of the last second or two is really blown up, so the air is not clean there. */
  #rewind(t) {
    const { tape, film, blocks, gap, light } = this, B = this.#base, to = tape.at(t), dusty = tape.at(t - 1.6), hide = [0, -5000, 0, 1, 0, 0, 0, 1];
    Object.assign(film, { fresh: false, quiet: true, k: -1, note: 0 });
    const open = gap.fill(tape.holes); // what was open before that
    for (const p of this.#parks) this.#clear2(p); // the cars on the lots are ours there, too
    for (const s of this.#stumps.values()) this.#cut(s); // and the towers
    light.setHoles(gap.flush() || open);
    light.opened();
    this.#clean();
    this.marks = tape.marks.map((m) => ({ ...m }));
    this.#leaking = new Map();
    this.#fires = [];
    this.#charred.clear();
    this.#flashes = [];
    this.wave = null;
    this.#blown = new Set();
    this.#single = new Map();
    this.#before = new Map();
    this.loud = this.#hung = this.#downs = 0;
    this.down = this.#away;
    for (const [id, lot] of this.#lots) this.#shown(lot, lot.old || (this.#fronts.get(id)?.since ?? Infinity) <= t);
    for (const f of this.#fronts.values()) f.open = 0;
    for (const p of [...this.pits].reverse()) if (p.from > -Infinity && p.on) { this.#pit(p, false); p.dig(false); }
    blocks.clear();
    film.pose.set(tape.start);
    for (let i = 0; i < PADS; i++) B.set(hide, 8 * (PAD0 + i));
    this.built = [];
    this.#t0 = this.#t1 = this.clock = this.#breath = Math.min(t, tape.from);
    this.#stage(0);
    const air = tape.notes.findLast((n) => n.what === 'air' && n.t <= t) ?? tape.notes.find((n) => n.what === 'air'); // the last one counts: a new one clears the air
    if (air) this.#noted(air);
    while (film.k < to) this.#onward(film.k < dusty, to);
    for (let i = 0; i < 12 && to >= 0; i++) this.#holes(film.pose, 4);
    for (; film.note < tape.notes.length && tape.notes[film.note].t < t; film.note++) { const n = tape.notes[film.note]; if (n.what === 'burn') { if (t - n.t > 2.2) this.#char(n.with[0]); if (n.t + n.with[1] > t) this.#fires.push({ i: n.with[0], from: n.t, until: n.t + n.with[1], r: n.with[2], oil: n.with[3], up: n.with[4] }); } else if (n.what === 'strike') this.raid = { flight: n.with[0], from: n.t - RUN.first }; else if (n.what === 'comet' && t - n.t < 6) this.fire.comet(...n.with, n.t); } // one that is on its way down right then still burns
    film.quiet = false;
    blocks.still(this.#padded(film.pose));
    this.#t0 = this.#t1 = Math.min(t, tape.frames[to + 1]?.time ?? t);
    this.#shaded = '';
  }

  #padded(pose) { pose.set(this.#base.subarray(8 * PAD0), 8 * PAD0); return pose; }

  /** Who stands there from the kth frame on. They are doubles, and all of them whole: what the real ones know of their holes stays with them. */
  #stage(k) {
    const { tape, film, blocks } = this, list = tape.stage(k), s = tape.gone + k, u = blocks.uniforms, L = blocks.look.image.data, B = this.#base, had = new Map(this.built.map((b) => [b.cast, b])), hide = [0, -5000, 0, 1, 0, 0, 0, 1];
    for (const b of this.built) if (!list.includes(b.cast)) { blocks.drop(b.first, b.n); for (let i = b.first; i < b.first + b.n; i++) { B.set(hide, 8 * i); film.pose.set(hide, 8 * i); } }
    this.built = list.map((c) => {
      if (had.has(c)) return had.get(c);
      const { item, first, n, slot, pad, old } = c, b = { ...item, cast: c, first, n, slot, stamp: 0, gone: item.home ? old?.gone.slice() ?? new Uint8Array(n) : undefined, lost: old?.lost ?? 0, hurt: 0, off: 0, last: null, seen: Boolean(old), wave: old ? { list: [], far: [], done: 0, t: 0 } : undefined, enter: undefined, stain: undefined }; // old: it was broken already when the tape began
      L.set(c.looks, 16 * first);
      B.set(c.base, 8 * first);
      if (c.from > s) film.pose.set(c.base, 8 * first);
      u.sites.value[slot].fromArray(c.site);
      u.births.value[slot].set(-99, 0);
      u.veiled.value[slot] = item.home ? 1 : 0;
      u.paints.value[slot] = item.home ? this.hues.of(item.home.id) : -1;
      if (pad) { L.set(pad.looks, 16 * (PAD0 + slot)); B.set(pad.base, 8 * (PAD0 + slot)); blocks.add(first, n); } else if (item.trees) { blocks.add(first, n); this.#unwax(b); } else if (item.car || old) blocks.add(first, n);
      return b;
    });
    blocks.look.needsUpdate = true;
    this.#pads();
    this.#count = this.built.reduce((m, b) => Math.max(m, b.first + b.n), 2);
    this.#tally();
    film.next = Math.min(Infinity, ...tape.cast.flatMap((c) => [c.from, c.to]).filter((x) => x > s));
  }

  /** The next step of the tape. quick: only what it leaves behind, nobody sees it. to: several in one, at most up to this one. False at the end. */
  #onward(quick = false, to = 0) {
    const { tape, film } = this;
    let k = film.k + 1, f = tape.frames[k], s = tape.gone + k;
    if (!f) return false;
    film.k = k;
    if (s >= film.next) this.#stage(k);
    tape.apply(film.pose, k);
    this.#hung = f.hung;
    for (const b of this.built) if (!b.enter && b.cast.enter && s >= b.cast.enter.from) b.enter = b.cast.enter.at;
    if (quick) {
      this.#t0 = this.#t1;
      this.#t1 = this.clock = f.time;
      this.#single = new Map(f.single);
      this.#downs = f.down;
      this.down = f.down + this.#away;
      for (const q of f.bangs) this.#scorch(q.p, q.reach);
      if (k % 6 === 0 || f.bangs.length) this.#holes(film.pose, 6);
      return true;
    }
    if (k < to && !f.bangs.length) { // the dust of the last moment before the cut, blown up in strides
      const all = [f.hits];
      for (const t = f.time + 0.045; k < to && s + 1 < film.next && tape.frames[k + 1].time < t && !tape.frames[k + 1].bangs.length; k++, s++) { f = tape.frames[k + 1]; tape.apply(film.pose, k + 1); all.push(f.hits); }
      film.k = k;
      if (all.length > 1) { const hits = new Float32Array(all.reduce((n, h) => n + h.length, 0)); let n = 0; for (const h of all) { hits.set(h, n); n += h.length; } f = { ...f, hits }; }
    }
    const pose = this.#spare.pop() ?? new Float32Array(film.pose.length);
    pose.set(film.pose);
    this.#turn({ ...f, pose, seen: Infinity });
    if (film.quiet) { this.clock = f.time; this.smoke.tick(Math.max(0, f.time - this.#breath), f.time, this.group.matrixWorld); this.#breath = f.time; }
    return true;
  }

  /** Asks the physics for the next steps. wall: seconds since the last picture, dt: how much of that goes by down there. p, v, wide: where the drone is, how fast, and how large a hole it makes. */
  #more({ wall, dt, p, v, wide }) {
    const n = this.#pace.want({ wall, dt, busy: this.#waiting, hand: this.#hand, idle: this.idle });
    if (!n || this.#waiting >= ASKS || this.failed) return; // one question is worked on and one lies ready, so the physics never waits for the next picture
    const back = this.#spare.pop();
    this.worker.postMessage({ do: 'tick', n, p, v, wide, back, single: this.single ?? this.#hand }, back ? [back.buffer] : []);
    this.#waiting++;
    this.#time.ask(n);
    this.#pace.took(n);
  }

  /** For a headset: its picture was just handed over, and now the physics gets its turn, before anything else. A moment earlier the picture would have to wait for it: Chrome asks the card once more whether it is really finished. */
  push() { const asks = this.#asks; this.#asks = null; if (asks && !this.film) this.#more(asks); }

  // ------------------------------------------------ every picture

  /** dt: seconds since the last picture. there: whether the drone is in one piece and can hit something. sun: toward it. ray: where one aims. */
  tick(dt, drone, there, sun, ray) {
    const { group, light, blocks } = this, busy = this.on || this.#parts.size > 0;
    this.#eye.copy(drone.pos);
    this.#preview(dt, drone, ray);
    if (this.on && this.anchored && !this.failed && !this.film) { const me = this.#in(this.#eye); this.town.ahead(me.x, me.z, 420, 0.8); } // before there is a spot everything is counted from, nobody knows where a house stands
    if (this.on && this.armed && !this.failed && !this.film) this.#eyeing(ray);
    if (this.#parks.length && !this.film && !this.valet?.open) for (const p of [...this.#parks]) this.#vacate(p); // no traffic, no parked cars of ours
    if (this.gap.on) this.gap.moved(group.matrixWorld);
    const wet = this.on ? this.#grounds.filter((g) => g.land.wet) : [], me = wet.length > 1 ? this.#in(drone.pos) : null, lake = me ? wet.reduce((a, g) => (Math.hypot(g.x - me.x, g.z - me.z) < Math.hypot(a.x - me.x, a.z - me.z) ? g : a)) : wet[0]; // the closest water
    light.lake(lake ? group.matrixWorld : null, lake?.land.sea);
    if (this.gap.on && !this.film) this.#dissolve(dt);
    this.things.visible = this.on;
    this.dust.visible = busy;
    if (!this.anchored || !busy) { this.load = 0; this.#shaded = ''; light.blocks.draw(null, _v, 0, sun); return; }
    const now = performance.now(), { film } = this, hand = this.on && there && !film ? drone : null;
    this.loud *= Math.exp(-dt / 0.35);
    const wall = Math.max(dt, 1e-4);
    if (!film) {
    dt = wall * (this.slow ? SLOW : this.pace * (1 - (1 - SLOW) * this.hold));
    this.#survey();
    this.#coming();
    this.#sees();
    this.#hears();
    this.#pay();
    this.#worse();
    this.#digs2();
    this.#relieve();
    let seeks = 7; // so many of a whole swarm look for their ground in one picture
    for (const s of this.#loose.values()) {
      if (s.off) { if (!s.busy) this.#loose.delete(s.id); continue; } // everybody has seen it. What it broke is still to come
      if (now - s.since > 1000 * (Math.min(s.hit, 60) + 25) && !s.sent && !s.busy) { this.#loose.delete(s.id); continue; }
      if (s.bird && s.left > 0.06 && now > (s.next ?? 0)) { s.next = now + 90; const to = this.birdAt?.(s.bird, s.left); if (to) s.aim(to); else { s.bird = null; if (!s.rocket) { s.hit = Infinity; this.#ends(s); } } } // it flies after a plane, and when that is gone it comes down somewhere
      if (s.bird && !s.rocket && !s.boom && s.left <= 0.06) { s.bird = null; s.hit = Infinity; s.past = now + 300; } // a plain ball goes through it, and falls
      if (s.past && now > s.past) { s.past = 0; this.#ends(s); }
      s.step(dt);
      if (s.rocket) this.#jets(s, s.at(), dt);
      if (s.arm.split && !s.small && !s.off && (s.left < 0.25 || (s.hit < Infinity && s.at()[1] - s.at(s.hit)[1] < s.arm.split.high && s.t > 0.35))) { this.#splits(s); continue; }
      if (s.small && s.hit === Infinity && seeks-- > 0) this.#ends(s);
      if (s.waits) s.stuck ??= now;
      if (s.stray ? s.left <= 0 : s.waits && now - s.stuck > 5000) this.#arrives(s); else if (s.due) this.#goesOff(s);
    }
    if (hand?.kind.tough) this.#clearing(hand); else if (hand) { this.#heading(hand); this.#rattle(hand); }
    if (hand) this.#close(hand);
    if (this.#ray) this.#cuts(ray, drone);
    if (this.void) this.#feeds();
    if (this.#drills.length) this.#drill();
    if (this.twister) this.#twists(dt, ray, film);
    this.#share(dt);
    this.load = this.#awake && !this.#dozes ? dt / wall * (0.12 * (1.9 + this.#here / 18000) + 0.1) : 0;
    const asks = { wall, dt, p: hand && this.#in(hand.pos).toArray(), v: hand && _v.copy(hand.vel).applyQuaternion(_q.setFromRotationMatrix(_inv)).toArray(), wide: hand?.kind.hole ?? 0.24 };
    while (this.#drops.length && this.clock + rested.s >= this.#drops[0].at) { const { at: _, from, flight, ...b } = this.#drops.shift(); if (flight) this.tape.note(this.clock, 'strike', flight); this.worker.postMessage({ do: 'ball', p: from, ...b }); }
    if (this.#hand) this.#asks = asks; else this.#more(asks);
    this.#hedge();
    if (this.#later && now > this.#later) { this.#later = 0; this.#neighbors(); } // not in the same picture in which it breaks
    this.#ticked = performance.now();
    const was = this.clock;
    this.#time.tick(wall, dt / wall, this.#awake);
    this.clock = this.#time.clock;
    if (!this.#awake && this.clock === was) rested.s += dt;
    }
    this.#in(this.eye ?? drone.pos, blocks.uniforms.eyeAt.value).toArray(blocks.eye);
    blocks.dot = this.soils.dot = this.dot;
    if (film) this.#show2(); else while (this.#reports.length && this.clock >= this.#t1) { this.#turn(this.#reports.shift()); this.#strays(); }
    const k = this.#t1 > this.#t0 ? Math.max(0, Math.min(1, (this.clock - this.#t0) / (this.#t1 - this.#t0))) : 1, u = blocks.uniforms;
    u.between.value = k;
    u.clock.value = now / 1000;
    this.street.tick(u.eyeAt.value, now / 1000);
    this.aside.tick(u.eyeAt.value, now / 1000, this.dot, this.view && { camera: this.view, frame: group.matrixWorld }, film ? 0 : dt);
    if (!film) this.#dusts(dt);
    if (now - this.#sorted > 90) { this.#sorted = now; if (blocks.goods.look(blocks.newer.image.data, blocks.eye, this.dot)) blocks.sorted(); }
    this.#fronted();
    if (this.on && this.armed && !film && !this.#rowing && !this.#still && !this.#row.done && now > this.#row.at) { // some more of the street
      const { home } = this.#row;
      this.#row.at = now + 1200;
      this.#rowing = this.#line2(home).then((all) => { if (all && this.#row.home === home) this.#row.done = true; }).catch((err) => { console.warn('No street:', err.message); }).finally(() => { this.#rowing = null; });
    }
    const air = this.clock + rested.s;
    this.dust.material.uniforms.clock.value = this.bits.clock.value = air;
    this.bits.rest(air);
    while (this.#rings.length && this.#rings.some((q) => q.at <= air)) { const i = this.#rings.findIndex((q) => q.at <= air), [q] = this.#rings.splice(i, 1); if (air - q.at < 1) this.told.hit(q.loud, MADE.glass, this.#out(_v.fromArray(q.p))); }
    if (this.#spouts.length) this.#spout();
    if (this.#sheds.length) this.#shed();
    if (!film) this.#broken(air);
    const tall = this.dust.material.uniforms.tall.value = this.bits.dots.value = (this.tall ?? this.renderer.domElement.height) * 0.5;
    if (this.gush.jets.length) this.gush.tick(Math.max(0, Math.min(0.1, air - this.#breath)), air, this.clock, Boolean(film));
    this.water.show(this.gush.spray(air), air, tall);
    this.fire.tick(air);
    this.#between = k;
    this.#singles(k);
    this.#glare();
    this.#stains(Math.max(0, air - this.#breath));
    this.smoke.blows(this.wind);
    this.#blow(Math.max(0, air - this.#breath));
    const gone = Math.max(0, air - this.#breath), card = (work) => { if (this.later) this.later.push(work); else work(); };
    card(() => this.smoke.tick(gone, air, group.matrixWorld));
    this.#breath = air;
    if (!this.on) { this.#shaded = ''; light.blocks.draw(null, _v, 0, sun); return; }
    const ball = this.#single.get(this.#hung), hook = film ? film.hook : hand?.pos;
    this.rope.visible = Boolean(ball && hook);
    if (this.rope.visible) {
      const from = this.#in(hook, _v), to = this.#where(ball, this.#before.has(this.#hung) ? k : 1, _w), far = from.distanceTo(to);
      this.rope.position.copy(from).add(to).multiplyScalar(0.5);
      this.rope.scale.set(1, far, 1);
      this.rope.quaternion.setFromUnitVectors(_up, to.sub(from).divideScalar(far || 1));
    }
    card(() => this.#shadows(drone, sun));
  }

  #where(i, k, out) { const a = this.older, b = this.newer, o = 8 * i; return out.set(a[o] + (b[o] - a[o]) * k, a[o + 1] + (b[o + 1] - a[o + 1]) * k, a[o + 2] + (b[o + 2] - a[o + 2]) * k); }

  /** What a bomb looks like. Until that is here, and when it cannot be had, it is a long ball. */
  async #bomb(light) {
    const [parts, map] = await Promise.all([shapes('goods/bomb.glb'), picture('goods/bomb.avif')]), geometry = parts.get('bomb');
    const m = new MeshStandardMaterial({ map, color: 0xbcbcbc, roughness: 0.62, metalness: 0.1, side: DoubleSide });
    light.dress(m);
    const [bombs, shade] = [m, light.caster].map((x) => Object.assign(new InstancedMesh(geometry, x, BALLS + 2), { count: 0, frustumCulled: false }));
    shade.instanceMatrix = bombs.instanceMatrix;
    bombs.instanceMatrix.setUsage(DynamicDrawUsage);
    this.things.add(bombs);
    this.shade.add(shade);
    this.bombs = [bombs, shade];
  }
  bombs = null;

  /** Balls and parts of the drone, one by one. */
  #singles(k) {
    const a = this.older, b = this.newer, { bombs } = this, long = (at, q, r) => { if (bombs && many < BALLS + 2) bombs[0].setMatrixAt(many++, _m.compose(at, q, _w.set(r, r, r))); else if (!bombs) this.balls.setMatrixAt(n++, _m.compose(at, q, _w.set(r, r, 3.1 * r))); };
    let n = 0, many = 0;
    const alone = ({ r, arm, torch, id }, p, way) => {
      const at = _v.fromArray(p), bomb = arm.boom && arm.name !== 'METEOR';
      if (arm.name === 'METEOR') this.fire.fly(torch ?? id, at, this.clock);
      if (n >= BALLS + 2) return;
      this.balls.setColorAt(n, arm.color ? _c.set(arm.color) : this.gray);
      _q.setFromUnitVectors(_ahead, _w.fromArray(way).normalize());
      if (bomb) long(at, _q, r); else this.balls.setMatrixAt(n++, _m.compose(at, _q, _w.set(r, r, r)));
    };
    for (const [id, i] of this.#single) {
      const o = 8 * i + 4, j = this.#before.has(id) ? k : 1, at = this.#where(i, j, _v), q = _q.set(a[o], a[o + 1], a[o + 2], a[o + 3]).slerp(_inv2.set(b[o], b[o + 1], b[o + 2], b[o + 3]), j);
      if (id > 0) {
        const { r, arm } = this.#balls.get(id) ?? {};
        if (!r || n >= BALLS + 2) continue;
        this.balls.setColorAt(n, arm.color ? _c.set(arm.color) : this.gray);
        const bomb = arm.boom && arm.name !== 'METEOR', s = 8 * i;
        if (bomb && _w.set(b[s] - a[s], b[s + 1] - a[s + 1], b[s + 2] - a[s + 2]).lengthSq() > 1e-4) q.setFromUnitVectors(_ahead, _w.normalize()); // its nose goes first
        if (bomb) long(at, q, r); else this.balls.setMatrixAt(n++, _m.compose(at, q, _w.set(r, r, r)));
        if (arm.name === 'METEOR') this.fire.fly(id, at, this.clock);
      } else { const m = this.#parts.get(id); if (m) { m.position.copy(at); m.quaternion.copy(q); } }
    }
    if (!this.film) for (const s of this.#loose.values()) { // on their way, and the physics does not know them yet
      if (this.#single.has(s.id) || (s.sent && performance.now() - s.sent > 400)) { this.#loose.delete(s.id); if (!s.off) this.tape.flew(this.clock, s); continue; }
      if (!s.off) alone(s, s.at(), s.way());
    } else for (const f of this.tape.flights) { const t = this.clock - f.from; if (t >= 0 && this.clock < f.to) alone(f, flown(f.p, f.v, t), headed(f.v, t)); } // and in a replay they fly the same way once more
    if (this.film) for (const [id, m] of this.#parts) m.visible = this.#single.has(id);
    this.#rolls = n + many;
    for (const { p, q, r, arm } of this.#lying) { this.balls.setColorAt(n, arm.color ? _c.set(arm.color) : this.gray); this.balls.setMatrixAt(n++, _m.compose(_v.fromArray(p), _q.fromArray(q), _w.set(r, r, r))); } // those that came to rest somewhere else
    if (n || this.balls.count) this.balls.instanceMatrix.needsUpdate = this.balls.instanceColor.needsUpdate = true;
    this.balls.count = this.round.count = n;
    if (bombs) { if (many || bombs[0].count) bombs[0].instanceMatrix.needsUpdate = true; for (const m of bombs) m.count = many; }
  }

  /** The see-through one, gliding to where it would stand. */
  #preview(dt, drone, ray) {
    const { ghost } = this, was = ghost.visible;
    if (!this.on || !this.picking || !PLANS[this.kind]) { ghost.visible = false; return; }
    if (!this.fixed) this.#look(ray, drone);
    const site = this.fixed ?? (this.site?.kind === this.kind ? this.site : null);
    ghost.visible = Boolean(site) && !this.light.uniforms.heatOn.value;
    if (!site) return;
    ghost.take(site.kind, this.cooked.get(site.kind)?.look ?? this.#sketched.get(site.kind));
    const k = was ? 1 - Math.exp(-dt / 0.05) : 1;
    ghost.position.lerp(_v.set(site.at[0], site.at[1] + 0.12, site.at[2]), k);
    ghost.quaternion.slerp(_q.setFromAxisAngle(_up, site.turn), k);
    ghost.uniforms.t.value = performance.now() / 1000;
  }

  /** One ball around what is built: the closest one, and then as many of the others as fit into it. With only the closest one in it, the shadows of the others came and went. */
  #near(eye, list = this.built, most = 170) {
    const all = list.map((b) => { const at = this.#out(_v.fromArray(b.at)).clone(); return { at, r: b.size, tall: b.tall, far: at.distanceTo(eye) - b.size }; }).sort((a, b) => a.far - b.far);
    if (!all.length) return null;
    const [{ at, r, tall }] = all, ball = { at, r, tall, base: at.y };
    for (const b of all.slice(1)) {
      const d = Math.hypot(b.at.x - ball.at.x, b.at.z - ball.at.z), wide = Math.max(ball.r, (d + ball.r + b.r) / 2);
      if (wide > most) continue;
      if (d + b.r > ball.r) { const k = (wide - ball.r) / d; ball.at.x += (b.at.x - ball.at.x) * k; ball.at.z += (b.at.z - ball.at.z) * k; ball.r = wide; }
      ball.tall = Math.max(ball.tall, b.at.y + b.tall - ball.at.y);
      ball.base = Math.min(ball.base, b.at.y);
    }
    return ball;
  }

  /** The shadows of all this. */
  #shadows(drone, sun) {
    if (!this.built.length && !this.balls.count && !this.#fronts.size && !this.aside.size && !this.pits.length) { this.#shaded = ''; this.light.blocks.draw(null, _v, 0, sun); return; }
    this.shade.matrix.copy(this.group.matrixWorld);
    this.resting.matrix.copy(this.group.matrixWorld);
    const cars = this.built.filter((b) => b.car), stands = [...this.built.filter((b) => !b.car), ...this.#fronts.values(), ...this.aside.list.map((r) => r.item).filter((b) => !b.car), ...this.pits.map((p) => ({ at: [p.x, p.top - 3.5, p.z], size: 1.5 * p.r, tall: 2 }))], here = this.#in(drone.pos, _w).clone(), close = cars.filter((b) => Math.hypot(b.at[0] - here.x, b.at[2] - here.z) < 70), ball = this.#near(drone.pos, stands.length ? [...stands, ...close] : close.length ? close : cars), // cars slide far, and one shadow for all of them would be a coarse one
      mid = ball?.at ?? drone.pos, half = ball ? Math.max(30, ball.r + 20, ball.tall * 0.55 + 20) : 30, base = ball?.base ?? mid.y - 60;
    if (ball) mid.y += ball.tall * 0.35;
    const calm = ((this.#dozes && !this.film) || (!this.moving && this.clock >= this.#t1)) && !this.bits.flying(this.clock + rested.s) && performance.now() > this.#rising && !this.#rolls, key = calm ? [mid.x.toFixed(2), mid.y.toFixed(2), mid.z.toFixed(2), half, sun.x, sun.y, sun.z, this.built.reduce((n, b) => n + (b.n ?? 0), 0), this.street.pieces, this.aside.pieces, this.balls.count, this.#digs, this.#run].join() : '';
    if (calm && key === this.#shaded) return; // nothing moved: the old ones still fit
    this.#shaded = key;
    const quiet = this.street.pieces || this.aside.size || this.pits.length, m = this.group.matrixWorld.elements, what = quiet ? [mid.x, mid.y, mid.z, half, base, sun.x, sun.y, sun.z, this.street.pieces, this.aside.version, this.#digs, m[12], m[13], m[14]].join() : '';
    if (quiet && what !== this.#rested) { this.#rested = what; this.aside.whole(); }
    this.light.blocks.draw(this.stage, mid, half, sun, base, quiet ? this.rest : null, what);
  }

  /** Where rubble lies close together, for the last steps of the picture. */
  get zone() {
    const all = this.on ? [...this.own, ...this.aside.list.map((r) => r.item).filter((b) => !b.trees && !b.car)] : [], ball = all.length ? this.#near(this.eye ?? _v.set(0, 0, 0), all) : null;
    return ball && { at: ball.at, r: ball.r + Math.max(14, 0.75 * ball.tall) };
  }

  /** The see-through one in the color of the theme. */
  colors(css) { this.ghost.uniforms.color.value.set(css('--info')); }

  /** Has everything translated on the side that the first hit needs, or the picture would stand still for seconds right then. */
  prime(scene, camera, finish) {
    return this.primed ??= (async () => {
      const { renderer, light, soil, things } = this, bare = Soils.sample(new SphereGeometry(1, 4, 3), soil), lines2 = new Mesh(bare.geometry, this.white), hedge2 = new Mesh(bare.geometry, this.leaves), seen = (object) => finish.prepare(() => renderer.compileAsync(object, camera, scene)), go = (object, target) => { const was = renderer.getRenderTarget(); renderer.setRenderTarget(target); const done = renderer.compileAsync(object, camera, scene); renderer.setRenderTarget(was); return done; };
      things.add(bare, lines2, hedge2);
      await seen(scene); // the same things as ever, but with the last steps of the picture after it
      things.remove(bare, lines2, hedge2);
      const mesh = this.world.batch?.mesh, had = mesh?.material;
      if (!mesh) { this.primed = null; return; }
      mesh.material = [light.stack, light.stackSoft, light.stackLeaf].filter(Boolean);
      const tiles = seen(mesh);
      mesh.material = light.holes;
      const shade = go(mesh, light.blocks.target);
      mesh.material = this.terrain.height;
      const ground = go(mesh, light.blocks.target);
      mesh.material = light.bare({ level: new Vector4(), size: 512 });
      const naked = go(mesh, light.blocks.target); // for the colors of the trees
      mesh.material = had;
      await Promise.all([tiles, shade, ground, naked]);
      for (const p of [...renderer.info.programs]) { p.getUniforms?.(); await new Promise(requestAnimationFrame); } // the first question to each one takes a while, too
      this.ready = true;
    })().catch(() => {});
  }

  /** Has the graphics card translate everything now instead of when the first tower comes. */
  warm(scene, camera, finish) {
    const { renderer, blocks } = this;
    this.balls.count = this.round.count = 1;
    blocks.sample();
    this.rope.visible = this.ghost.visible = true;
    const spot = new BufferGeometry().setAttribute('position', new BufferAttribute(new Float32Array(9), 3)).setAttribute('normal', new BufferAttribute(new Float32Array(9), 3)), first = [Soils.sample(spot, this.soil), new Mesh(spot, this.leaves)].map((x) => { x.receiveShadow = true; this.group.add(x); return x; }); // nothing has these yet
    finish.prepare(() => renderer.compile(this.group, camera, scene));
    this.group.remove(...first);
    const lone = new Mesh(spot, null); // a crater, a wall of leaves: something there is one of, and for the card that is another shader than a thousand blocks at once
    lone.frustumCulled = false;
    this.resting.add(lone);
    this.hues.warm();
    this.dyes.warm();
    renderer.setRenderTarget(this.light.blocks.target);
    for (const [what, plain] of [['shade', this.light.blocks.caster], ['high', this.light.blocks.height]]) for (const [group, stage] of [[this.shade, this.stage], [this.resting, this.rest]]) { for (const x of group.children) x.material = x.userData[what] ?? plain; renderer.compile(stage, camera); }
    renderer.setRenderTarget(null);
    this.balls.count = this.round.count = 0;
    blocks.clear();
    blocks.goods.warm(renderer, async () => { // they come a bit later
      const both = (f) => { const was = renderer.getRenderTarget(); renderer.setRenderTarget(this.light.blocks.target); for (const what of ['shade', 'high']) for (const [group, stage] of [[this.shade, this.stage], [this.resting, this.rest]]) { for (const x of group.children) x.material = x.userData[what] ?? this.light.blocks[what === 'shade' ? 'caster' : 'height']; f(stage); } renderer.setRenderTarget(was); };
      both((stage) => renderer.compile(stage, camera));
      await finish.prepare(() => renderer.compileAsync(this.things, camera, scene));
      const clears = renderer.autoClear; // and once for real, where nobody sees it: their corners are packed so tightly that Direct3D builds the last bit of these shaders when it first draws them, and that takes a third of a second
      renderer.autoClear = false;
      both((stage) => renderer.render(stage, camera));
      renderer.autoClear = clears;
      this.resting.remove(lone);
      spot.dispose();
      for (let i = 0; i < 3; i++) await new Promise(requestAnimationFrame);
    }).then(() => { for (const b of this.aside.shelves) b.goods.ready = true; }).catch((err) => console.warn(`furniture stays plain: ${err.message}`));
    this.smoke.warm();
    this.rope.visible = this.ghost.visible = false;
  }
}
