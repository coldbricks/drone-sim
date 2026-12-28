// What one sees of the smashing: buildings, steel balls, dust, and the parts of a drone that came apart. The physics runs on the graphics card, told
// what to do by a worker (wreck-worker.js) that sends back where everything went; the picture runs two steps behind it, so there is always a next
// place to move toward, at any speed of time. Everything hangs in a frame of its own that stands at one spot on Earth.
import { BoxGeometry, Color, CylinderGeometry, DynamicDrawUsage, Group, InstancedMesh, Matrix4, Mesh, MeshStandardMaterial, Quaternion, Scene, ShaderMaterial, SphereGeometry, Vector3 } from 'three';
import { Blocks, PAD0, PADS } from './blocks.js';
import { Bits, Dust } from './dust.js';
import { MADE, SKIN } from './kit.js';
import { PLANS } from './plans.js';
import { SIZES } from './smash.wgsl.js';

export const KINDS = [...Object.keys(PLANS), 'cable'];
export const nameOf = (kind) => PLANS[kind]?.name ?? 'BALL ON A CABLE';
/** What one can throw. */
export const ARMS = [...[2, 12, 36, 100].map((tons) => ({ tons, mass: Math.round(tons * 907.18474) })), { name: 'BOMB', mass: 1400, r: 0.42, color: 0x2c3327, boom: { reach: 10, out: 25 } }, { name: 'METEOR', mass: 260000, r: 2.5, color: 0x2a1c14, boom: { reach: 19, out: 36 } }, { name: 'EARTHQUAKE', quake: true }];
const BALLS = 20, LARGEST = 16000, STEEL = 7800, SPEED = 34, SLOW = 0.14, LAG = 2.4 / 120, HALF = 128, CABLE = 7;
const _v = new Vector3(), _w = new Vector3(), _q = new Quaternion(), _inv2 = new Quaternion(), _c = new Color(), _m = new Matrix4(), _inv = new Matrix4(), _up = new Vector3(0, 1, 0);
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
  site = null; // where it would stand, or null where there is no level ground
  thrown = 0; // balls since everything stood
  hold = 0; // how far the trigger for slow motion is pulled
  arm = ARMS[2]; // what gets thrown
  loud = 0; // how much is coming down right now, 0 to 1
  slow = false; // slow motion
  pace = 1; // how fast time passes otherwise
  on = false;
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
  #newest = 0;
  #reports = []; // later than #t1
  #spare = []; // memory the worker can use again
  #single = new Map(); // balls (from 1) and parts of the drone (from -1): where they are among the things
  #before = new Map(); // the same one step ago
  #balls = new Map(); // number -> { r, arm }
  #trail = 0;
  #shaded = ''; // what the last shadows were made for
  #rising = 0; // until when a building is being put up
  #parts = new Map(); // number -> mesh
  #ball = 0;
  #tag = 0;
  #hung = 0; // the ball on the cable
  #asked = new Map();
  #n = 0;
  #waiting = false;
  #owed = 0;
  #late = 0;
  #run = 0;
  #fell = 0;
  #building = false;
  #arena = null; // the ground the physics knows: { x, z, half }
  #nextArena = 0;
  #arenaSeen = -1;
  #reading = null;
  #taking = null; // a picture of the ground for the see-through one that is on its way
  #nextTake = 0;
  #nextLook = 0;
  #seen = -1;
  #lastKey = '';
  #lastGround = null;

  /** told: crash(speed) when the drone ran into something, hit(strength, material, place) for the ears. */
  constructor({ world, light, renderer, terrain, told }) {
    Object.assign(this, { world, light, renderer, terrain, told });
    const { group } = this, steel = new MeshStandardMaterial({ roughness: 0.32, metalness: 0.95 }), rope = new MeshStandardMaterial({ color: 0x2b2d30, roughness: 0.7 });
    for (const m of [steel, rope]) light.dress(m);
    group.matrixAutoUpdate = false;
    world.geo.add(group);
    const things = this.things = new Group();
    this.gray = new Color(0x8d9299);
    this.blocks = new Blocks(light);
    this.balls = new InstancedMesh(new SphereGeometry(1, 48, 28), steel, BALLS + 2);
    this.balls.instanceMatrix.setUsage(DynamicDrawUsage);
    for (let i = 0; i < BALLS + 2; i++) this.balls.setColorAt(i, this.gray);
    this.balls.frustumCulled = false;
    this.balls.count = 0;
    this.dust = new Dust(light);
    this.bits = new Bits(light);
    this.rope = new Mesh(new CylinderGeometry(0.02, 0.02, 1, 6), rope);
    this.rope.visible = this.rope.frustumCulled = false;
    things.add(...this.blocks.meshes, this.balls, this.rope, this.bits);
    this.ghost = new Ghost();
    group.add(things, this.dust, this.ghost);
    // the same things once more, for their shadows only
    this.stage = new Scene();
    this.shade = new Group();
    this.shade.matrixAutoUpdate = false;
    const round = this.round = new InstancedMesh(this.balls.geometry, light.caster, 1);
    round.instanceMatrix = this.balls.instanceMatrix;
    round.frustumCulled = false;
    this.shade.add(...this.blocks.shades, round);
    this.stage.add(this.shade);
    this.worker = new Worker('wreck-worker.js', { type: 'module' });
    this.worker.onmessage = ({ data }) => this.#news(data);
    this.worker.onerror = (e) => { this.failed = e.message || 'it did not load'; };
    this.#cook(this.kind).catch(() => {});
  }

  /** The spot on Earth everything is counted from. It stays for as long as something is there. */
  #anchor(pos) {
    if (this.anchored) return;
    const e = this.world.toEarth(pos);
    this.world.frame(e.lat, e.lon, e.h, 0, this.group.matrix);
    this.group.updateMatrixWorld(true);
    this.anchored = true;
    this.#arena = null;
  }

  #ask(message) { return new Promise((ok, no) => { this.#asked.set(++this.#n, { ok, no }); this.worker.postMessage({ ...message, ask: this.#n }); }); }

  /** From the scene into the frame of the smashing, and back. */
  #in(v, out = new Vector3()) { return out.copy(v).applyMatrix4(_inv.copy(this.group.matrixWorld).invert()); }
  #out(v, out = new Vector3()) { return out.copy(v).applyMatrix4(this.group.matrixWorld); }

  /** Has a building glued and settled. That takes up to a second, once per kind. */
  #cook(kind) {
    if (!PLANS[kind]) return Promise.resolve(null);
    if (!this.#cooking.has(kind)) {
      this.#ask({ do: 'sketch', kind }).then((d) => this.#sketched.set(kind, d.look), () => {});
      this.#cooking.set(kind, this.#ask({ do: 'cook', kind }).then(({ cooked }) => { this.cooked.set(kind, cooked); return cooked; }));
    }
    return this.#cooking.get(kind);
  }

  // ------------------------------------------------ what the worker says

  #news(d) {
    const p = this.#asked.get(d.ask);
    this.#asked.delete(d.ask);
    if (d.tick) this.#waiting = false;
    if (d.error) { this.failed = d.error; p?.no(new Error(d.error)); return; }
    if (d.pose) {
      if (d.run === this.#run) { this.#reports.push(d); this.#newest = d.time; if (d.crash > 0) this.told.crash(d.crash); } else this.#spare.push(d.pose);
    }
    p?.ok(d);
  }

  /** One report later: what was new is old now. */
  #turn({ pose, n, hits, time, down, single, awake, bang }) {
    if (n < this.#count) pose.set(this.#base.subarray(8 * n, 8 * this.#count), 8 * n); // it was made before the newest building came
    pose.set(this.#base.subarray(8 * PAD0), 8 * PAD0);
    this.#spare.push(this.blocks.turn(pose));
    this.#before = this.#single;
    this.#single = new Map(single);
    this.#t0 = this.#t1;
    this.#t1 = time;
    if (down !== this.down) this.#fell = time;
    this.down = down;
    this.moving = awake;
    this.#knocks(hits);
    if (bang) this.#bang(bang);
  }

  get newer() { return this.blocks.newer.image.data; }
  get older() { return this.blocks.older.image.data; }

  /** Dust, splinters and noise for the hardest knocks of a step. */
  #knocks(hits) {
    const loud = [], { look } = this.blocks, at = this.#t1;
    let sum = 0;
    for (let i = 3; i < hits.length; i += 7) sum += Math.min(hits[i], 4e5);
    this.loud = Math.min(1, this.loud + sum / 3e7 + hits.length / 7 * 0.0006);
    for (let i = 0; i < hits.length; i += 7) {
      const x = hits[i], y = hits[i + 1], z = hits[i + 2], energy = hits[i + 3], what = hits[i + 4], speed = hits[i + 5], m = what & 0xff, o = 16 * hits[i + 6], s = look.image.data;
      if (what & 0x200) { // the whole thing went to pieces
        const p = 8 * hits[i + 6], b = this.newer, a = this.older, dt = Math.max(1 / 240, at - this.#t0), size = [s[o], s[o + 1], s[o + 2]], v = [0, 1, 2].map((k) => Math.max(-40, Math.min(40, (b[p + k] - a[p + k]) / dt))), q = _q.set(b[p + 4], b[p + 5], b[p + 6], b[p + 7]), bulk = size[0] * size[1] * size[2], half = size.map((k) => k / 2);
        if (m === MADE.glass) this.bits.burst(Math.round(10 + 22 * Math.min(3, size[0] * size[1])), [x, y, z], half, q, v.map((k) => 0.6 * k), 1 + 0.2 * speed, 0.085, 0.1, m, this.#floor(x, z, y), at);
        else {
          this.bits.burst(Math.round(Math.min(46, 9 + 130 * bulk)), [x, y, z], half, q, v.map((k) => 0.75 * k), 1 + 0.12 * speed, m === MADE.wood ? 0.42 : 0.1 + 0.16 * Math.cbrt(bulk), m === MADE.wood ? 0.14 : 0.8, m, this.#floor(x, z, y), at);
          for (let k = 0; k < (m === MADE.wood ? 1 : 3); k++) this.dust.puff(x, y, z, 1.1 + 2.2 * Math.cbrt(bulk), m === MADE.brick ? 0.85 : m === MADE.wood ? 0.35 : 0.05, at, 0.8 + 0.05 * speed);
        }
        loud.push([m === MADE.glass ? 0.42 + 0.1 * Math.min(3, size[0] * size[1]) : 0.5, i, m]);
        continue;
      }
      const joint = what & 0x100, hard = joint ? 0.25 : Math.max(0, Math.min(1, Math.log10(1 + energy / 30) / 4.6)), dusty = m === MADE.brick || m === MADE.concrete || m === MADE.stone || m === MADE.plaster;
      if (m !== MADE.plastic && energy > 400 && Math.random() < 0.55) {
        const big = Math.min(5, 0.35 + 0.055 * Math.cbrt(energy));
        if (dusty || Math.random() < 0.25) this.dust.puff(x, y, z, big, m === MADE.brick ? 0.85 : m === MADE.wood ? 0.35 : 0.06, at, 0.6 + 0.08 * speed);
        if (m !== MADE.steel) this.bits.burst(Math.round(Math.min(14, 1 + energy / 5000)), [x, y, z], [0.3, 0.2, 0.3], null, [0, 0.6, 0], 1 + 0.35 * speed, m === MADE.wood ? 0.16 : 0.07, m === MADE.wood ? 0.16 : 0.7, m, this.#floor(x, z, y), at);
      }
      if (hard > 0.12) loud.push([hard, i, m]);
    }
    loud.sort((p, q) => q[0] - p[0]);
    for (const [hard, i, m] of loud.slice(0, 12)) this.told.hit(hard, m, this.#out(_v.set(hits[i], hits[i + 1], hits[i + 2])));
  }

  /** Fire, smoke and flying bits. */
  #bang({ p: [x, y, z], reach, out }) {
    const at = this.#t1, { dust } = this, r = () => (Math.random() - 0.5) * 2, floor = this.#floor(x, z, y);
    for (let k = 0; k < 26; k++) { const a = Math.random() * 2 * Math.PI, up = Math.random(), s = reach * (0.5 + 0.9 * Math.random()); dust.send(x + r(), y + r() * 0.6, z + r(), s * Math.cos(a) * Math.sqrt(1 - up * up), s * (0.25 + up), s * Math.sin(a) * Math.sqrt(1 - up * up), reach * (0.22 + 0.2 * Math.random()), 2, at, 0.7 + 0.8 * Math.random()); }
    for (let k = 0; k < 18; k++) dust.send(x + 2 * r(), y + r(), z + 2 * r(), reach * 0.35 * r(), reach * (0.35 + 0.5 * Math.random()), reach * 0.35 * r(), reach * (0.25 + 0.2 * Math.random()), 1.5, at + 0.08, 3 + 3 * Math.random());
    for (let k = 0; k < 28; k++) { const a = 2 * Math.PI * k / 28, s = reach * (1.4 + 0.5 * Math.random()); dust.send(x + Math.cos(a), floor + 0.6, z + Math.sin(a), s * Math.cos(a), 0.6, s * Math.sin(a), reach * 0.2, 0.2, at, 2.4 + 1.5 * Math.random()); }
    this.bits.burst(240, [x, y, z], [0.1 * reach, 0.05 * reach, 0.1 * reach], null, [0, 0.35 * out, 0], 0.8 * out, 0.14, 0.7, MADE.concrete, floor, at);
    this.loud = 1;
    this.told.boom(this.#out(_v.set(x, y, z)).clone(), reach);
  }

  /** How high the ground is at a spot, for what falls there. */
  #floor(x, z, y) {
    for (const b of this.built) { const c = Math.cos(b.turn), s = Math.sin(b.turn), u = x - b.at[0], v = z - b.at[2], w = PLANS[b.kind].pad; if (Math.abs(u * c - v * s) < w[0] / 2 && Math.abs(u * s + v * c) < w[1] / 2) return b.at[1]; }
    const h = this.ground?.at(x, z) ?? -1e6;
    return h > -1e5 ? h : y - 30;
  }

  // ------------------------------------------------ Google's ground

  /** Takes a picture of the ground for the physics, if it needs one: around a spot (in the frame of the smashing), or again because more of Google's detail is there. */
  async #survey(at = null, now = false) {
    const t = performance.now();
    if (this.#reading) { if (!now) return; await this.#reading; }
    if (!at && (!this.#arena || t < this.#nextArena || this.light.version === this.#arenaSeen || !this.moving)) return;
    const c = at ?? this.#arena, run = this.#run;
    this.#nextArena = t + 1500;
    this.#arenaSeen = this.light.version;
    this.#arena = { x: c.x, y: c.y, z: c.z, half: HALF };
    this.#reading = this.terrain.raw(this.group.matrixWorld, [c.x, c.y, c.z], HALF, SIZES.grid).then((px) => {
      if (run === this.#run) this.worker.postMessage({ do: 'ground', px, x: c.x, z: c.z, half: HALF, which: 0, pads: this.built.map((b) => ({ x: b.at[0], z: b.at[2], w: PLANS[b.kind].pad[0], d: PLANS[b.kind].pad[1], turn: b.turn, top: b.at[1] })) }, [px.buffer]);
    }, () => {}).finally(() => { this.#reading = null; });
    await this.#reading;
  }

  /** Does a spot (in the frame of the smashing) lie on the ground the physics knows? */
  #known(p, room = 12) { const a = this.#arena; return Boolean(a) && Math.abs(p.x - a.x) < a.half - room && Math.abs(p.z - a.z) < a.half - room; }

  // ------------------------------------------------ what one can do

  /** The next thing to build. It is shown where one looks. */
  pick(step = 1) { if (this.picking || step === 0) this.kind = KINDS[(KINDS.indexOf(this.kind) + step + KINDS.length) % KINDS.length]; this.picking = true; this.#cook(this.kind).then(() => this.#cook(KINDS[(KINDS.indexOf(this.kind) + step + KINDS.length) % KINDS.length])).catch(() => {}); return this.kind; }

  /** Never mind. */
  drop() { const was = this.picking; this.picking = false; return was; }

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
    this.site = g.spot(plan.pad, at, this.#in(drone.pos).toArray(), this.built.map((b) => ({ x: b.at[0], z: b.at[2], half: b.size })));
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
    const run = this.#run;
    try {
      const { world, kind } = this, plan = PLANS[kind], half = Math.max(...plan.pad) / 2, t0 = performance.now(), ready = this.#cook(kind);
      if (first) { this.fixed = this.site = await this.#open(ray, drone); this.picking = true; }
      while (this.site?.kind !== kind || this.#taking) { if (performance.now() - t0 > 1500) break; this.#look(ray, drone); await new Promise(requestAnimationFrame); }
      let site = this.site;
      if (site?.kind !== kind) return 'No level ground there';
      this.fixed = site;
      const spot = this.#out(new Vector3(...site.at)), unpin = world.pin(spot, half + 10), at = _w.fromArray(site.at).clone();
      await Promise.all([world.fineAt(spot, half, 3000), ready]); // now Google's finest ground is there, so look once more how high it is
      if (run !== this.#run) return unpin() ?? '';
      const g = await this.terrain.take(this.group.matrixWorld, site.at, half + 16, 2 * Math.ceil(half + 16) * 3);
      if (run !== this.#run) return unpin() ?? '';
      const l = g.level(site.at[0], site.at[2], ...plan.pad, site.turn);
      if (l && l.high - l.low < 4) site = { ...site, at: [site.at[0], l.high + 0.12, site.at[2]], low: l.low };
      const item = { kind, at: site.at, low: site.low ?? site.at[1] - 1, turn: site.turn, size: half, tall: this.cooked.get(kind).tall, unpin };
      const far = this.built.length && !this.#known(at, half + 4); // too far away from the others: the physics only knows one place at a time
      if (far || this.built.length === PADS || this.#count + this.cooked.get(kind).n > PAD0 - 80) { this.#sweep(); for (const b of far ? this.built.splice(0) : this.built.splice(0, 1)) b.unpin(); await this.again(); }
      if (this.#run !== run && !this.built.length) this.#arena = null;
      this.built.push(item);
      await this.#survey(this.#known(at, half + 4) ? { ...this.#arena } : at, true);
      const no = await this.#raise(item);
      if (no) { unpin(); this.built = this.built.filter((b) => b !== item); }
      return no;
    } catch (err) { return `The physics does not run: ${err.message}`; } finally { this.#building = false; this.fixed = null; this.picking = false; this.site = null; this.#lastKey = ''; }
  }

  get building() { return this.#building; }

  /** Seconds since the last block fell out of its place. */
  get calm() { return this.clock - this.#fell; }

  /** Has it put up, and shows it. */
  async #raise(item) {
    const run = this.#run, { built } = await this.#ask({ do: 'build', kind: item.kind, at: item.at, turn: item.turn, run });
    if (run !== this.#run || !built) return '';
    if (built.no) return 'That is all it can hold';
    Object.assign(item, { first: built.first, n: built.n, slot: this.built.indexOf(item) });
    this.#show(item);
    return '';
  }

  /** Puts the looks of a building, and where its blocks stand, into the pictures. */
  #show(item) {
    const { look } = this.cooked.get(item.kind), { first, n, slot, at, turn: a, kind } = item, { blocks } = this, L = blocks.look.image.data, B = this.#base, c = Math.cos(a), s = Math.sin(a), qy = Math.sin(a / 2), qw = Math.cos(a / 2), { pad } = PLANS[kind];
    L.set(look, 16 * first);
    for (let i = 0; i < n; i++) {
      const o = 16 * i, p = 8 * (first + i), x = look[o + 4], z = look[o + 6], [u, v, w, t] = [look[o + 8], look[o + 9], look[o + 10], look[o + 11]];
      L[16 * (first + i) + 12] = look[o + 12] + slot;
      B[p] = at[0] + x * c + z * s; B[p + 1] = at[1] + look[o + 5]; B[p + 2] = at[2] - x * s + z * c; B[p + 3] = 0;
      B[p + 4] = qw * u + qy * w; B[p + 5] = qw * v + qy * t; B[p + 6] = qw * w - qy * u; B[p + 7] = qw * t - qy * v; // turned around the upright axis
    }
    const deep = at[1] - item.low + 0.4, k = PAD0 + slot; // the concrete under it
    L.set([pad[0], deep, pad[1], MADE.concrete, 0, -deep / 2, 0, 63 + 6 * 64, 0, 0, 0, 1, slot, SKIN.raw, 0, 0], 16 * k);
    B.set([at[0], at[1] - deep / 2, at[2], 0, 0, qy, 0, qw], 8 * k);
    blocks.uniforms.sites.value[slot].set(...at, a);
    blocks.uniforms.births.value[slot].set(performance.now() / 1000, Math.min(0.042, 1.3 / item.tall)); // from when, and how many seconds later one meter higher
    this.#rising = performance.now() + 2500;
    blocks.look.needsUpdate = true;
    for (const t of [this.older, this.newer]) { t.set(B.subarray(8 * first, 8 * (first + n)), 8 * first); t.set(B.subarray(8 * k, 8 * k + 8), 8 * k); }
    blocks.older.needsUpdate = blocks.newer.needsUpdate = true;
    this.#count = Math.max(this.#count, first + n);
    this.all = this.built.reduce((sum, b) => sum + (b.n ?? 0), 0);
    blocks.add(first, n);
    blocks.pads = this.built.reduce((m, b) => Math.max(m, (b.slot ?? -1) + 1), 0);
  }

  /** Throws the ball where one looks. If one hangs on the cable, it cuts that loose. */
  async throw(ray, drone) {
    if (this.failed) return;
    this.thrown++;
    if (this.#hung) { this.worker.postMessage({ do: 'hang' }); this.#hung = 0; return; }
    const { arm } = this;
    if (arm.quake) return this.quake();
    this.#anchor(drone.pos);
    const { dir } = ray, r = arm.r ?? radius(arm.mass), from = this.#in(_v.copy(drone.pos).addScaledVector(dir, r + 0.5).addScaledVector(_up, -0.35 * r)), to = this.#aim(ray.eye, dir);
    const v = dir.clone().multiplyScalar(SPEED).applyQuaternion(_q.setFromRotationMatrix(_inv));
    if (to) { // thrown so high that it comes down right there
      const far = to.distanceTo(from), t = Math.max(0.3, far / (SPEED + 0.06 * Math.max(0, far - 60))); // harder over a long way
      v.copy(to).sub(from).divideScalar(t).y += 9.81 * t / 2;
    }
    if (arm.name === 'METEOR') { // out of the sky, from behind and from the side
      const spot = to ?? from.clone().addScaledVector(v.clone().setY(0).normalize(), 60), way = v.clone().setY(0).normalize(), side = new Vector3(-way.z, 0, way.x);
      from.copy(spot).addScaledVector(way, -130).addScaledVector(side, 190 * (Math.random() < 0.5 ? -1 : 1)).setY(spot.y + 380);
      v.copy(spot).sub(from).normalize().multiplyScalar(155);
    }
    const id = ++this.#ball;
    this.#balls.set(id, { r, arm });
    if (this.#balls.size > BALLS) { const old = this.#balls.keys().next().value; this.#balls.delete(old); this.worker.postMessage({ do: 'gone', ids: [old] }); }
    if (!this.#known(to ?? from) && !this.built.length) await this.#survey((to ?? from).clone(), true);
    this.worker.postMessage({ do: 'ball', id, p: from.toArray(), v: v.toArray(), r, mass: arm.mass, boom: arm.boom });
  }

  /** What one looks at, in the frame of the smashing: a block, or else Google's world. */
  #aim(eye, dir) {
    const at = this.world.hit(eye, dir, 900), o = this.#in(eye), d = dir.clone().applyQuaternion(_q.setFromRotationMatrix(_inv));
    let far = at ? at.distanceTo(eye) : Infinity;
    const P = this.newer, L = this.blocks.look.image.data;
    for (const b of this.built) for (let i = b.first; i < b.first + b.n; i++) {
      const p = 8 * i, l = 16 * i, x = o.x - P[p], y = o.y - P[p + 1], z = o.z - P[p + 2], along = -(x * d.x + y * d.y + z * d.z), r = (L[l] + L[l + 1] + L[l + 2]) / 2;
      if (along < -r || along > far + r || x * x + y * y + z * z - along * along > r * r || P[p + 3] > 0.5) continue;
      _q.set(-P[p + 4], -P[p + 5], -P[p + 6], P[p + 7]);
      const e = _v.set(x, y, z).applyQuaternion(_q), f = _w.copy(d).applyQuaternion(_q);
      let near = 0, end = far;
      for (const [a, g, h] of [[e.x, f.x, L[l] / 2], [e.y, f.y, L[l + 1] / 2], [e.z, f.z, L[l + 2] / 2]]) { const u = (-h - a) / (g || 1e-9), v = (h - a) / (g || 1e-9); near = Math.max(near, Math.min(u, v)); end = Math.min(end, Math.max(u, v)); }
      if (near < end && near > 0) far = near;
    }
    return far < Infinity ? o.addScaledVector(d, far) : null;
  }

  /** A ball that hangs under the drone, or the end of it. */
  hang(drone) {
    if (this.#hung) { this.worker.postMessage({ do: 'hang' }); this.#hung = 0; return ''; }
    this.#anchor(drone.pos);
    const p = this.#in(drone.pos), id = this.#hung = ++this.#ball, arm = this.arm.tons ? this.arm : ARMS[2], r = radius(arm.mass);
    this.#balls.set(id, { r, arm });
    if (!this.#known(p) && !this.built.length) this.#survey(p.clone(), true);
    this.worker.postMessage({ do: 'hang', id, r, mass: arm.mass, p: p.toArray(), length: CABLE + r });
    return '';
  }

  /** Shakes the ground. */
  quake(hard = 16, long = 8) { if (!this.built.length) return; this.worker.postMessage({ do: 'quake', hard, long }); this.told.quake(long); }

  /** Where a building is, in the scene, at this part of its height. */
  middle(b, part = 0.4) { return this.#out(_v.set(b.at[0], b.at[1] + b.tall * part, b.at[2])).clone(); }

  /** Everything that was built stands again, the rest is swept away. */
  async again() {
    this.thrown = 0;
    this.#sweep();
    const run = this.#run;
    this.built.forEach((b, i) => { b.slot = i; });
    await this.#survey(this.#arena && { ...this.#arena }, true);
    for (const b of this.built) { if (run !== this.#run) return; await this.#raise(b); }
  }

  #sweep() {
    this.worker.postMessage({ do: 'clear', run: ++this.#run });
    for (const r of this.#reports) this.#spare.push(r.pose);
    this.#reports = [];
    this.#single = new Map();
    this.#before = new Map();
    this.#balls.clear();
    for (const mesh of this.#parts.values()) this.group.remove(mesh);
    this.#parts.clear();
    this.#count = 2;
    this.#hung = this.core = this.#trail = this.loud = 0;
    this.all = this.down = 0;
    this.moving = false;
    this.blocks.clear();
  }

  clear() {
    this.thrown = 0;
    this.picking = false;
    this.site = this.ground = this.fixed = null;
    this.#sweep();
    for (const b of this.built) b.unpin();
    this.built = [];
    this.anchored = false;
    this.#arena = null;
    this.dust.clear(); // it is counted from the same spot as everything else
    this.bits.clear();
  }

  // ------------------------------------------------ the drone in pieces

  /** Lets parts of the drone fly off. parts: [{ mesh, p, q, s, drag }] in the scene. v: how fast the drone was, wild: how far they fly. core: the first one is what is left of it.
   *  hit: how fast it ran into something, which then breaks, too. */
  apart(parts, v, wild, pos, core = false, hit = 0) {
    if (this.failed) return false;
    this.#anchor(pos);
    const y = this.world.floorAt(pos.x, pos.z) ?? pos.y - 2000, floor = this.#in(_v.set(pos.x, y, pos.z));
    if (!this.#known(floor) && !this.built.length) this.#survey(floor.clone(), true); // where all of it will come down
    const mid = this.#in(pos), turn = _q.setFromRotationMatrix(_inv).clone(), speed = v.clone().applyQuaternion(turn), r = () => (Math.random() - 0.5) * 2;
    const list = parts.map(({ mesh, p, q, s, drag }, n) => {
      const at = this.#in(p), to = q.clone().premultiply(turn), out = at.clone().sub(mid).normalize().multiplyScalar(wild), id = --this.#tag;
      if (core && !n) this.core = id;
      mesh.position.copy(at);
      mesh.quaternion.copy(to);
      this.#parts.set(id, mesh);
      this.group.add(mesh);
      return { id, p: at.toArray(), q: to.toArray(), s, drag, v: [speed.x + out.x + r() * wild * 0.5, speed.y + out.y + Math.random() * wild * 0.7, speed.z + out.z + r() * wild * 0.5], w: [r() * wild * 6, r() * wild * 6, r() * wild * 6] };
    });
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

  // ------------------------------------------------ every picture

  /** dt: seconds since the last picture. there: whether the drone is in one piece and can hit something. sun: toward it. ray: where one aims. */
  tick(dt, drone, there, sun, ray) {
    const { group, light, blocks } = this, busy = this.on || this.#parts.size > 0;
    this.#preview(dt, drone, ray);
    this.things.visible = this.on;
    this.dust.visible = busy;
    if (!this.anchored || !busy) { this.#shaded = ''; light.blocks.draw(null, _v, 0, sun); return; }
    const now = performance.now(), hand = this.on && there ? drone : null;
    this.loud *= Math.exp(-dt / 0.35);
    dt *= this.slow ? SLOW : this.pace * (1 - (1 - SLOW) * this.hold);
    this.#survey();
    this.#owed = Math.min(0.05, this.#owed + dt);
    if (!this.#waiting && !this.failed) { // one question at a time: if the graphics card is behind, time runs slower instead of piling up
      const p = hand && this.#in(hand.pos).toArray(), v = hand && _v.copy(hand.vel).applyQuaternion(_q.setFromRotationMatrix(_inv)).toArray(), back = this.#spare.pop();
      this.worker.postMessage({ do: 'tick', dt: this.#owed, p, v, back }, back ? [back.buffer] : []);
      this.#waiting = true;
      this.#owed = 0;
    }
    // a little faster or slower, so that the picture stays the same way behind
    const late = this.#newest - this.clock - LAG, l = this.#late += (late - this.#late) * 0.08;
    this.clock = late > 0.15 ? this.#newest - LAG : Math.min(this.#newest, this.clock + dt * Math.max(0.2, Math.min(2, 1 + (l < 0 ? 45 : 12) * l)));
    while (this.#reports.length && this.clock >= this.#t1) this.#turn(this.#reports.shift());
    const k = this.#t1 > this.#t0 ? Math.max(0, Math.min(1, (this.clock - this.#t0) / (this.#t1 - this.#t0))) : 1, u = blocks.uniforms;
    u.between.value = k;
    u.clock.value = now / 1000;
    this.dust.material.uniforms.clock.value = this.bits.clock.value = this.clock;
    this.bits.rest(this.clock);
    this.dust.material.uniforms.tall.value = this.renderer.domElement.height * 0.5;
    this.#singles(k);
    if (!this.on) { this.#shaded = ''; light.blocks.draw(null, _v, 0, sun); return; }
    const ball = this.#single.get(this.#hung);
    this.rope.visible = Boolean(ball && hand);
    if (this.rope.visible) {
      const from = this.#in(hand.pos, _v), to = this.#where(ball, this.#before.has(this.#hung) ? k : 1, _w), far = from.distanceTo(to);
      this.rope.position.copy(from).add(to).multiplyScalar(0.5);
      this.rope.scale.set(1, far, 1);
      this.rope.quaternion.setFromUnitVectors(_up, to.sub(from).divideScalar(far || 1));
    }
    this.#shadows(drone, sun);
  }

  #where(i, k, out) { const a = this.older, b = this.newer, o = 8 * i; return out.set(a[o] + (b[o] - a[o]) * k, a[o + 1] + (b[o + 1] - a[o + 1]) * k, a[o + 2] + (b[o + 2] - a[o + 2]) * k); }

  /** Balls and parts of the drone, one by one. */
  #singles(k) {
    const a = this.older, b = this.newer;
    let n = 0;
    for (const [id, i] of this.#single) {
      const o = 8 * i + 4, j = this.#before.has(id) ? k : 1, at = this.#where(i, j, _v), q = _q.set(a[o], a[o + 1], a[o + 2], a[o + 3]).slerp(_inv2.set(b[o], b[o + 1], b[o + 2], b[o + 3]), j);
      if (id > 0) {
        const { r, arm } = this.#balls.get(id) ?? {};
        if (!r || n >= BALLS + 2) continue;
        this.balls.setColorAt(n, arm.color ? _c.set(arm.color) : this.gray);
        this.balls.setMatrixAt(n++, _m.compose(at, q, _w.set(r, r, r)));
        if (arm.name === 'METEOR' && this.clock - this.#trail > 0.011) { // it burns
          this.#trail = this.clock;
          const s = () => (Math.random() - 0.5) * 2;
          for (let k = 0; k < 3; k++) this.dust.send(at.x + s() * r * 0.7, at.y + s() * r * 0.7, at.z + s() * r * 0.7, 4 * s(), 4 * s(), 4 * s(), r * (1.1 + Math.random()), 2, this.clock, 0.35 + 0.5 * Math.random());
          this.dust.send(at.x + s(), at.y + s(), at.z + s(), 2 * s(), 3, 2 * s(), r * 1.7, 1.5, this.clock, 3 + 2 * Math.random());
        }
      } else { const m = this.#parts.get(id); if (m) { m.position.copy(at); m.quaternion.copy(q); } }
    }
    if (n || this.balls.count) this.balls.instanceMatrix.needsUpdate = this.balls.instanceColor.needsUpdate = true;
    this.balls.count = this.round.count = n;
  }

  /** The see-through one, gliding to where it would stand. */
  #preview(dt, drone, ray) {
    const { ghost } = this, was = ghost.visible;
    if (!this.on || !this.picking || !PLANS[this.kind]) { ghost.visible = false; return; }
    if (!this.fixed) this.#look(ray, drone);
    const site = this.fixed ?? (this.site?.kind === this.kind ? this.site : null);
    ghost.visible = Boolean(site);
    if (!site) return;
    ghost.take(site.kind, this.cooked.get(site.kind)?.look ?? this.#sketched.get(site.kind));
    const k = was ? 1 - Math.exp(-dt / 0.05) : 1;
    ghost.position.lerp(_v.set(site.at[0], site.at[1] + 0.12, site.at[2]), k);
    ghost.quaternion.slerp(_q.setFromAxisAngle(_up, site.turn), k);
    ghost.uniforms.t.value = performance.now() / 1000;
  }

  /** The shadows of all this, around the building that is closest. */
  #shadows(drone, sun) {
    if (!this.built.length && !this.balls.count) { this.#shaded = ''; this.light.blocks.draw(null, _v, 0, sun); return; }
    this.shade.matrix.copy(this.group.matrixWorld);
    const eye = drone.pos;
    let mid = null, half = 30, best = Infinity, base = eye.y - 60;
    for (const b of this.built) {
      const c = this.#out(_v.fromArray(b.at)).clone(), d = c.distanceTo(eye);
      if (d < best) { best = d; mid = c; base = c.y; half = Math.max(30, b.size + 20, b.tall * 0.55 + 20); mid.y += b.tall * 0.35; }
    }
    mid ??= eye;
    const calm = !this.moving && this.clock >= this.#t1 && performance.now() > this.#rising && !this.balls.count, key = calm ? [mid.x.toFixed(2), mid.y.toFixed(2), mid.z.toFixed(2), half, sun.x, sun.y, sun.z, this.built.length, this.#run].join() : '';
    if (calm && key === this.#shaded) return; // nothing moved: the old ones still fit
    this.#shaded = key;
    this.light.blocks.draw(this.stage, mid, half, sun, base);
  }

  /** The see-through one in the color of the theme. */
  colors(css) { this.ghost.uniforms.color.value.set(css('--info')); }

  /** Has the graphics card translate everything now instead of when the first tower comes. */
  warm(scene, camera) {
    const { renderer, blocks } = this;
    this.balls.count = this.round.count = 1;
    blocks.sample();
    this.rope.visible = this.ghost.visible = true;
    renderer.compile(this.group, camera, scene);
    renderer.setRenderTarget(this.light.blocks.target);
    for (const what of ['shade', 'high']) { for (const x of blocks.shades) x.material = x.userData[what]; renderer.compile(this.stage, camera); }
    renderer.setRenderTarget(null);
    this.balls.count = this.round.count = 0;
    blocks.clear();
    this.rope.visible = this.ghost.visible = false;
  }
}
