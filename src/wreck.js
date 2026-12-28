// What one sees of the smashing: buildings of blocks, steel balls, dust, and the parts of a drone that came apart. The physics runs in a worker
// (rubble.js) and sends what moved; the picture runs a step and a half behind it, so there is always a next place to move toward, at any
// speed of time. Everything hangs in a frame of its own that stands at one spot on Earth, so it stays put when the middle of the scene moves.
import { BoxGeometry, BufferAttribute, BufferGeometry, CylinderGeometry, DynamicDrawUsage, Group, InstancedBufferAttribute, InstancedMesh, Matrix4, Mesh, MeshStandardMaterial, Points, Quaternion,
  Scene, ShaderMaterial, SphereGeometry, Vector3 } from 'three';
import { DEVELOP, OPEN } from './light.js';
import { MADE, PLANS } from './plans.js';
import { plain } from './world.js';

export const KINDS = [...Object.keys(PLANS), 'cable'];
export const nameOf = (kind) => PLANS[kind]?.name ?? 'BALL ON A CABLE';
const MOST = 2600, BALLS = 24, PADS = 32, PUFFS = 700, STEEL = 7800, SPEED = 34, SLOW = 0.14, LAG = 1.5 / 120;
const _v = new Vector3(), _w = new Vector3(), _q = new Quaternion(), _m = new Matrix4(), _inv = new Matrix4(), _up = new Vector3(0, 1, 0);
export const radius = (kg) => Math.cbrt(3 * kg / (4 * Math.PI * STEEL));

// Brick, concrete and wood come from formulas instead of pictures, so they stay sharp from any distance. The edges are worn a little and catch the light.
const PAINT = /* glsl */`
  varying vec3 inBlock, halfBlock, faceOf, axisX, axisY, axisZ; flat varying float made;
  float dice(vec3 p) { p = fract(p * .3183099 + .1); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
  float grain(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); vec2 o = vec2(0., 1.);
    return mix(mix(mix(dice(i), dice(i + o.yxx), f.x), mix(dice(i + o.xyx), dice(i + o.yyx), f.x), f.y), mix(mix(dice(i + o.xxy), dice(i + o.yxy), f.x), mix(dice(i + o.xyy), dice(i + o.yyy), f.x), f.y), f.z); }
  vec3 paint(float edge) {
    float m = floor(made), tone = fract(made), px = length(fwidth(inBlock)); vec3 p = inBlock + tone * 57.;
    float big = grain(p * 2.3), mid = mix(grain(p * 9.), .5, smoothstep(.04, .11, px)), small = mix(grain(p * 43.), .5, smoothstep(.008, .023, px));
    if (m < .5) { vec3 c = mix(vec3(.172, .063, .045), vec3(.29, .126, .086), tone) * (.62 + .45 * mid + .32 * small); return mix(c, vec3(.33, .29, .25), .28 * smoothstep(.55, .95, big) + .35 * edge); }
    if (m < 1.5) { vec3 c = vec3(.245, .24, .226) * mix(.86, 1.08, tone) * (.68 + .26 * big + .2 * mid + .18 * small); return c * (1. - .4 * smoothstep(.80, .88, grain(p * 61.)) * smoothstep(.016, .006, px)) * (1. + .25 * edge); }
    vec3 l = halfBlock, g = l.x >= l.y && l.x >= l.z ? p : l.y >= l.z ? p.yxz : p.zyx; // the grain runs along the longest side
    float line = mix(grain(vec3(g.x * 1.1, g.yz * 26.)), .5, smoothstep(.014, .038, px)), wave = grain(vec3(g.x * .5, g.yz * 5.));
    return mix(vec3(.225, .133, .068), vec3(.41, .28, .158), .25 + .5 * line + .3 * wave) * mix(.78, 1.12, tone) * (.85 + .2 * small) * (1. - .25 * edge);
  }`;

function blockMaterial(light) {
  const m = new MeshStandardMaterial({ roughness: 0.92, metalness: 0 });
  light.dress(m);
  const dressed = m.onBeforeCompile;
  m.onBeforeCompile = (s) => {
    dressed(s);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 what; varying vec3 inBlock, halfBlock, faceOf, axisX, axisY, axisZ; flat varying float made;')
      .replace('#include <project_vertex>', `#include <project_vertex>
        inBlock = position * what.xyz; halfBlock = what.xyz * .5; faceOf = normal; made = what.w;
        mat3 turned = mat3(viewMatrix) * mat3(modelMatrix) * mat3(instanceMatrix); axisX = normalize(turned[0]); axisY = normalize(turned[1]); axisZ = normalize(turned[2]);`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${PAINT}`)
      .replace('#include <color_fragment>', `vec3 rim = halfBlock - abs(inBlock) + abs(faceOf) * 9.; float bevel = clamp(.16 * min(halfBlock.x, min(halfBlock.y, halfBlock.z)), .004, .03);
        diffuseColor.rgb = paint(1. - smoothstep(0., bevel, min(rim.x, min(rim.y, rim.z))));`)
      .replace('#include <normal_fragment_maps>', `vec3 lean = clamp(1. - rim / bevel, 0., 1.) * sign(inBlock) * smoothstep(1.2, .4, length(fwidth(inBlock)) / bevel), bent = normalize(faceOf + .8 * lean);
        normal = normalize(axisX * bent.x + axisY * bent.y + axisZ * bent.z);`);
  };
  m.customProgramCacheKey = () => 'block';
  return m;
}

/** Clouds of dust. Each one is a point that only knows where and when it began; the graphics card does the rest. */
class Dust extends Points {
  next = 0;

  constructor(light) {
    const g = new BufferGeometry(), a = (n) => new BufferAttribute(new Float32Array(PUFFS * n), n).setUsage(DynamicDrawUsage);
    g.setAttribute('position', a(3));
    g.setAttribute('drift', a(3));
    g.setAttribute('birth', a(4).copyArray(Float32Array.from({ length: PUFFS * 4 }, (_, i) => (i % 4 ? 1 : -99)))); // when, for how long, how big, what color
    super(g, new ShaderMaterial({
      transparent: true, depthWrite: false, uniforms: { ...light.uniforms, clock: { value: 0 }, tall: { value: 1000 } },
      vertexShader: /* glsl */`
        precision highp sampler2DShadow; attribute vec3 drift; attribute vec4 birth; uniform float clock, tall; uniform mat4 sunBox[4]; uniform sampler2DShadow sunDepth; varying float age, tone, sunny; varying vec2 seed;
        ${OPEN}
        void main() {
          float t = clock - birth.x; age = t / birth.y; tone = birth.w; seed = position.xz * 3.7 + birth.x;
          vec4 w = modelMatrix * vec4(position + drift * (1. - exp(-2.2 * t)) / 2.2 + vec3(0., .25 * t, 0.), 1.), p = viewMatrix * w;
          sunny = open(sunDepth, sunBox, w.xyz, vec3(0.), 0., 1.5);
          gl_Position = age < 0. || age > 1. ? vec4(2., 2., 2., 1.) : projectionMatrix * p;
          gl_PointSize = min(900., birth.z * (.45 + 1.7 * sqrt(max(age, 0.))) * tall * projectionMatrix[1][1] / max(.1, -p.z));
        }`,
      fragmentShader: /* glsl */`
        varying float age, tone, sunny; varying vec2 seed; uniform vec3 sunLight, skyLight[9]; uniform float expose, lift; ${DEVELOP}
        float dice(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
        float cloud(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(dice(i), dice(i + vec2(1., 0.)), f.x), mix(dice(i + vec2(0., 1.)), dice(i + vec2(1.)), f.x), f.y); }
        void main() {
          vec2 q = gl_PointCoord * 2. - 1.; float d = length(q), n = .6 * cloud(q * 2.2 + seed) + .4 * cloud(q * 5.1 - seed);
          float a = smoothstep(1., .15, d + .55 * (n - .5)) * .42 * pow(1. - age, 1.4) * smoothstep(0., .05, age);
          if (a < .004) discard;
          vec3 sky = mix(skyLight[0], vec3(dot(skyLight[0], vec3(.2126, .7152, .0722))), .88) * lift;
          vec3 dust = mix(vec3(.40, .38, .35), vec3(.42, .27, .20), tone) * .32 * (sky + sunLight * sunny * (1. - .3 * q.y)) * expose;
          gl_FragColor = vec4(develop(dust), a);
          #include <colorspace_fragment>
        }`,
    }));
    this.frustumCulled = false;
    this.renderOrder = 5;
  }

  /** at: x, y, z. big: in meters. tone: 0 concrete, 1 brick. */
  puff(x, y, z, big, tone, clock, wild = 1) {
    const i = this.next = (this.next + 1) % PUFFS, { position, drift, birth } = this.geometry.attributes, r = () => (Math.random() - 0.5) * 2 * wild;
    position.setXYZ(i, x + r() * big * 0.3, y + r() * big * 0.2, z + r() * big * 0.3);
    drift.setXYZ(i, r() * 1.8, 0.3 + Math.random() * 1.2 * wild, r() * 1.8);
    birth.setXYZW(i, clock, 1.4 + Math.random() * 1.8 + big * 0.5, big, tone);
    position.needsUpdate = drift.needsUpdate = birth.needsUpdate = true;
  }
}

export class Wreck {
  kind = KINDS[0];
  mass = 32660; // of the ball, in kilograms
  slow = false; // slow motion
  pace = 1; // how fast time passes otherwise
  on = false;
  all = 0; // blocks that were built, and how many are not in their place anymore
  down = 0;
  hung = -1; // the ball on the cable
  built = []; // { kind, at, turn, size, tall } for building it all once more
  group = new Group();
  clock = 0;
  #older = new Float32Array(MOST * 7); // where things were at #t0, and where they are at #t1: place and turn
  #newer = new Float32Array(MOST * 7);
  #t0 = 0;
  #t1 = 0;
  #newest = 0;
  #reports = []; // later than #t1
  #moving = new Uint16Array(0);
  #rising = new Map(); // blocks on their way into a new building: index -> when they get there
  #size = new Float32Array(MOST * 3);
  #what = new Uint8Array(MOST); // 0 nothing, 1 block, 2 ball, 3 part of the drone
  #slot = new Uint32Array(MOST); // which ball, or which part
  #parts = new Map(); // tag -> { mesh, i }
  #tag = 0;
  #asked = new Map();
  #n = 0;
  #ground = new Map(); // mesh -> number, what the worker knows of Google's ground
  #aims = []; // where something will come down: { at, until }
  #waiting = false;
  #owed = 0;
  #late = 0;
  #next = 0;
  #run = 0;

  /** told: crash(speed) when the drone ran into something, hit(strength, material, place) for the ears. */
  constructor({ world, light, renderer, told }) {
    Object.assign(this, { world, light, renderer, told });
    const { group } = this, stone = blockMaterial(light), steel = new MeshStandardMaterial({ color: 0x8d9299, roughness: 0.32, metalness: 0.95 }), rope = new MeshStandardMaterial({ color: 0x2b2d30, roughness: 0.7 });
    for (const m of [steel, rope]) light.dress(m);
    group.matrixAutoUpdate = false;
    world.geo.add(group);
    const things = this.things = new Group(), many = (g, m, n) => { const x = new InstancedMesh(g, m, n); x.instanceMatrix.setUsage(DynamicDrawUsage); x.instanceMatrix.array.fill(0); x.frustumCulled = false; x.count = 0; things.add(x); return x; };
    const box = (n) => { const g = new BoxGeometry(1, 1, 1); g.setAttribute('what', new InstancedBufferAttribute(new Float32Array(n * 4), 4)); return g; };
    this.blocks = many(box(MOST), stone, MOST);
    this.pads = many(box(PADS), stone, PADS);
    this.balls = many(new SphereGeometry(0.5, 40, 24), steel, BALLS);
    this.dust = new Dust(light);
    this.rope = new Mesh(new CylinderGeometry(0.013, 0.013, 1, 6), rope);
    this.rope.visible = false;
    this.rope.frustumCulled = false;
    things.add(this.rope);
    group.add(things, this.dust);
    // the same things once more, for their shadows only
    this.stage = new Scene();
    this.shade = new Group();
    this.shade.matrixAutoUpdate = false;
    for (const x of [this.blocks, this.pads, this.balls]) { const s = new InstancedMesh(x.geometry, light.caster, 1); s.instanceMatrix = x.instanceMatrix; s.frustumCulled = false; s.twin = x; this.shade.add(s); }
    this.stage.add(this.shade);
    this.worker = new Worker('wreck-worker.js', { type: 'module' });
    this.worker.onmessage = ({ data }) => this.#news(data);
    this.worker.onerror = (e) => { this.failed = e.message || 'it did not load'; };
  }

  /** The spot on Earth everything is counted from. It stays for as long as something is there. */
  #anchor(pos) {
    if (this.anchored) return;
    for (const id of this.#ground.values()) this.worker.postMessage({ do: 'drop', id }); // counted from the old spot, it would lie somewhere else
    this.#ground.clear();
    const e = this.world.toEarth(pos);
    this.world.frame(e.lat, e.lon, e.h, 0, this.group.matrix);
    this.group.updateMatrixWorld(true);
    this.anchored = true;
  }

  #ask(message) { return new Promise((ok, no) => { this.#asked.set(++this.#n, { ok, no }); this.worker.postMessage({ ...message, ask: this.#n }); }); }

  /** From the scene into the frame of the smashing, and back. */
  #in(v, out = new Vector3()) { return out.copy(v).applyMatrix4(_inv.copy(this.group.matrixWorld).invert()); }
  #out(v, out = new Vector3()) { return out.copy(v).applyMatrix4(this.group.matrixWorld); }

  // ------------------------------------------------ what the worker says

  #news(d) {
    const p = this.#asked.get(d.ask);
    this.#asked.delete(d.ask);
    if (d.tick) this.#waiting = false;
    if (d.error) { this.failed = d.error; p?.no(new Error(d.error)); return; }
    if (d.time !== undefined) {
      this.#reports.push(d);
      this.#newest = d.time;
      if (d.crash > 0) this.told.crash(d.crash);
    }
    p?.ok(d);
  }

  /** One report later: what was new is old now. */
  #turn({ log, ids, xf, hits, time, all, down, hung, run }) {
    const a = this.#older, b = this.#newer;
    for (const i of this.#moving) { for (let k = 7 * i; k < 7 * i + 7; k++) a[k] = b[k]; this.#put(i, 1); }
    this.#t0 = this.#t1;
    this.#t1 = time;
    if (run !== this.#run) { this.#moving = new Uint16Array(0); return; } // from before everything was swept away
    for (const l of log) if (typeof l === 'number') this.#gone(l); else this.#new(...l);
    ids.forEach((i, n) => { for (let k = 0; k < 7; k++) b[7 * i + k] = xf[7 * n + k]; });
    this.#moving = ids;
    Object.assign(this, { all, down, hung });
    this.#knocks(hits);
  }

  #new(i, ball, m, size, tone, p, q, tag, built) {
    for (const s of [this.#older, this.#newer]) { s.set(p, 7 * i); s.set(q, 7 * i + 3); }
    this.#size.set(size, 3 * i);
    if (tag) {
      const part = this.#parts.get(tag);
      if (!part) return;
      part.i = i;
      this.#what[i] = 3;
      this.#slot[i] = tag;
    } else if (ball) {
      const taken = new Set();
      this.#what.forEach((w, k) => { if (w === 2) taken.add(this.#slot[k]); });
      let s = 0;
      while (taken.has(s) && s < BALLS - 1) s++;
      this.#what[i] = 2;
      this.#slot[i] = s;
      this.balls.count = Math.max(this.balls.count, s + 1);
    } else {
      this.#what[i] = 1;
      const w = this.blocks.geometry.attributes.what;
      w.setXYZW(i, ...size, m + 0.02 + 0.96 * tone);
      w.needsUpdate = true;
      this.blocks.count = Math.max(this.blocks.count, i + 1);
      if (built) { this.#rising.set(i, performance.now() + 120 + built * 60); this.#drop(i, 0); return; }
    }
    this.#put(i, 1);
  }

  #gone(i) {
    const w = this.#what[i], mesh = w === 1 ? this.blocks : w === 2 ? this.balls : null, at = w === 2 ? this.#slot[i] : i;
    if (mesh) { mesh.instanceMatrix.array.fill(0, 16 * at, 16 * at + 16); mesh.instanceMatrix.needsUpdate = true; }
    if (w === 3) { const x = this.#parts.get(this.#slot[i]); if (x) this.group.remove(x.mesh); this.#parts.delete(this.#slot[i]); }
    this.#what[i] = 0;
  }

  /** Where thing i is, k of the way from the older to the newer step. */
  #put(i, k) {
    const a = this.#older, b = this.#newer, o = 7 * i, w = this.#what[i];
    if (!w) return;
    const x = a[o] + (b[o] - a[o]) * k, y = a[o + 1] + (b[o + 1] - a[o + 1]) * k, z = a[o + 2] + (b[o + 2] - a[o + 2]) * k;
    const s = a[o + 3] * b[o + 3] + a[o + 4] * b[o + 4] + a[o + 5] * b[o + 5] + a[o + 6] * b[o + 6] < 0 ? -k : k, j = 1 - k;
    let qx = a[o + 3] * j + b[o + 3] * s, qy = a[o + 4] * j + b[o + 4] * s, qz = a[o + 5] * j + b[o + 5] * s, qw = a[o + 6] * j + b[o + 6] * s;
    const l = 1 / (Math.sqrt(qx * qx + qy * qy + qz * qz + qw * qw) || 1);
    qx *= l; qy *= l; qz *= l; qw *= l;
    if (w === 3) { const m = this.#parts.get(this.#slot[i])?.mesh; if (m) { m.position.set(x, y, z); m.quaternion.set(qx, qy, qz, qw); } return; }
    const mesh = w === 1 ? this.blocks : this.balls, e = mesh.instanceMatrix.array, n = 16 * (w === 1 ? i : this.#slot[i]), sx = this.#size[3 * i], sy = this.#size[3 * i + 1], sz = this.#size[3 * i + 2];
    e[n] = (1 - 2 * (qy * qy + qz * qz)) * sx; e[n + 1] = 2 * (qx * qy + qz * qw) * sx; e[n + 2] = 2 * (qx * qz - qy * qw) * sx; e[n + 3] = 0;
    e[n + 4] = 2 * (qx * qy - qz * qw) * sy; e[n + 5] = (1 - 2 * (qx * qx + qz * qz)) * sy; e[n + 6] = 2 * (qy * qz + qx * qw) * sy; e[n + 7] = 0;
    e[n + 8] = 2 * (qx * qz + qy * qw) * sz; e[n + 9] = 2 * (qy * qz - qx * qw) * sz; e[n + 10] = (1 - 2 * (qx * qx + qy * qy)) * sz; e[n + 11] = 0;
    e[n + 12] = x; e[n + 13] = y; e[n + 14] = z; e[n + 15] = 1;
    mesh.instanceMatrix.needsUpdate = true;
  }

  /** A block that is still on its way down into its place, only in the picture: k from 0 to 1. */
  #drop(i, k) {
    if (this.#what[i] !== 1) return;
    this.#put(i, 1);
    const e = this.blocks.instanceMatrix.array, n = 16 * i;
    if (k <= 0) e.fill(0, n, n + 12); else e[n + 13] += 2.5 * (1 - k) * (1 - k);
  }

  /** Dust and noise for the hardest knocks of a step. */
  #knocks(hits) {
    const all = [];
    for (let i = 0; i < hits.length; i += 5) all.push([hits[i + 3], i]);
    all.sort((p, q) => q[0] - p[0]);
    for (const [f, i] of all.slice(0, 10)) {
      const m = hits[i + 4], small = m === MADE.plastic, hard = Math.min(1, small ? f / 400 : Math.log10(Math.max(1, f / 1e4)) / 4);
      if (!small && f > 2.5e5 && m !== MADE.steel) this.dust.puff(hits[i], hits[i + 1], hits[i + 2], 0.4 + 3 * hard * hard, m === MADE.brick ? 0.8 : m === MADE.wood ? 0.35 : 0.05, this.#t1);
      if (small && hard > 0.6) this.dust.puff(hits[i], hits[i + 1], hits[i + 2], 0.35 * hard, 0.3, this.#t1, 0.3);
      this.told.hit(hard, m, this.#out(_v.set(hits[i], hits[i + 1], hits[i + 2])));
    }
  }

  // ------------------------------------------------ Google's ground

  /** Hands the worker the tiles around everything that can fall, and takes back the ones that were replaced. */
  sync() {
    const now = performance.now(), b = this.#newer, a = this.#older, ahead = this.#t1 > this.#t0 ? 0.6 / (this.#t1 - this.#t0) : 0, spots = this.built.map((x) => [this.#out(_v.fromArray(x.at)), x.size + 16]);
    this.#aims = this.#aims.filter((x) => x.until > now);
    for (const x of this.#aims) spots.push([this.#out(x.at), x.r ?? 16]);
    for (const i of this.#moving) { // balls take their ground along
      if (this.#what[i] !== 2) continue;
      _v.fromArray(b, 7 * i);
      spots.push([this.#out(_v), 12], [this.#out(_v.addScaledVector(_w.fromArray(a, 7 * i).sub(_v), -ahead)), 12]);
    }
    const want = new Set(spots.length ? this.world.around(spots) : []);
    for (const [mesh, id] of this.#ground) if (!want.has(mesh)) { this.worker.postMessage({ do: 'drop', id }); this.#ground.delete(mesh); }
    _inv.copy(this.group.matrixWorld).invert();
    for (const mesh of want) {
      if (this.#ground.has(mesh)) continue;
      const g = mesh.geometry, position = Float32Array.from(plain(g.attributes.position)), index = g.index ? Uint32Array.from(g.index.array) : Uint32Array.from({ length: position.length / 3 }, (_, i) => i), id = ++this.#n;
      this.#ground.set(mesh, id);
      this.worker.postMessage({ do: 'ground', id, position, index, matrix: _m.multiplyMatrices(_inv, mesh.matrixWorld).toArray() }, [position.buffer, index.buffer]);
    }
  }

  // ------------------------------------------------ what one can do

  pick(step = 1) { this.kind = KINDS[(KINDS.indexOf(this.kind) + step + KINDS.length) % KINDS.length]; return this.kind; }

  /** Builds something where the camera looks, facing the drone. Resolves to a line that says why not, or to nothing. */
  async build(kind, camera, drone) {
    if (this.failed) return `The physics does not run: ${this.failed}`;
    if (kind === 'cable') return this.hang(drone);
    const { world } = this, plan = PLANS[kind], half = Math.max(...plan.pad) / 2, dir = camera.getWorldDirection(new Vector3());
    let at = world.hit(camera.position, dir, 900);
    if (!at) { // into the sky: a bit ahead of the drone then
      const flat = new Vector3(dir.x, 0, dir.z);
      if (flat.lengthSq() < 1e-3) flat.set(Math.sin(drone.yaw), 0, -Math.cos(drone.yaw));
      const x = drone.pos.x + flat.normalize().x * 60, z = drone.pos.z + flat.z * 60, y = world.floorAt(x, z);
      if (y === null) return 'Look at the ground where it should stand';
      at = new Vector3(x, y, z);
    }
    this.#anchor(at);
    // level ground, there or on the way back to the drone; first in what is loaded now, then once more in full detail
    const run = this.#run, from = this.#in(drone.pos).toArray(), way = this.#in(at), away = Math.hypot(way.x - from[0], way.z - from[2]), back = Math.min(away, 160), n = Math.ceil(back / 15), soon = performance.now() + 2500;
    for (let i = 0; i <= n; i++) { const k = i / n * back / (away || 1); this.#aims.push({ at: new Vector3(way.x + (from[0] - way.x) * k, way.y, way.z + (from[2] - way.z) * k), until: soon, brief: true }); }
    this.#aims.push({ at: way, r: 52, until: soon, brief: true });
    this.sync();
    let { site } = await this.#ask({ do: 'find', kind, at: way.toArray(), from, far: back });
    if (!site) return 'No level ground there';
    const spot = this.#out(_v.fromArray(site.at)), unpin = world.pin(spot, half + 10);
    await world.fineAt(spot, half, 3000);
    if (run !== this.#run) return unpin();
    this.#aims = this.#aims.filter((x) => !x.brief).concat({ at: new Vector3(...site.at), until: soon, brief: true });
    this.sync();
    site = (await this.#ask({ do: 'find', kind, at: site.at, from, far: 9, wide: 8 })).site ?? site;
    const item = { kind, at: site.at, turn: site.turn, size: half, tall: Math.max(...plan.blocks().map((b) => b.p[1] + b.s[1] / 2)), unpin };
    this.built.push(item);
    const no = await this.#raise(item);
    if (no) { unpin(); this.built = this.built.filter((b) => b !== item); }
    return no;
  }

  async #raise(item) {
    this.sync();
    const run = this.#run, { built } = await this.#ask({ do: 'build', kind: item.kind, at: item.at, turn: item.turn });
    if (run !== this.#run) return '';
    if (built.no) return 'That is all it can hold';
    const { p, s, turn } = built.pad, i = this.pads.count++, w = this.pads.geometry.attributes.what;
    this.pads.setMatrixAt(i, _m.compose(_v.set(...p), _q.setFromAxisAngle(_up, turn), _w.set(...s)));
    this.pads.instanceMatrix.needsUpdate = true;
    w.setXYZW(i, ...s, MADE.concrete + 0.9);
    w.needsUpdate = true;
    return '';
  }

  /** Throws the ball where the camera looks. If one hangs on the cable, it cuts that loose. */
  throw(camera, drone) {
    if (this.failed) return;
    if (this.hung >= 0) { this.worker.postMessage({ do: 'hang', r: 0 }); return; }
    this.#anchor(drone.pos);
    const dir = camera.getWorldDirection(new Vector3()), r = radius(this.mass), from = this.#in(_v.copy(drone.pos).addScaledVector(dir, r + 0.5).addScaledVector(_up, -0.35 * r)), to = this.#aim(camera.position, dir);
    const v = dir.clone().multiplyScalar(SPEED).applyQuaternion(_q.setFromRotationMatrix(_inv));
    if (to) { // thrown so high that it comes down right there
      const far = to.distanceTo(from), t = Math.max(0.3, far / (SPEED + 0.06 * Math.max(0, far - 60))); // harder over a long way
      v.copy(to).sub(from).divideScalar(t).y += 9.81 * t / 2;
      this.#aims.push({ at: to, until: performance.now() + 12000 });
    }
    this.sync();
    this.worker.postMessage({ do: 'ball', p: from.toArray(), v: v.toArray(), r });
  }

  /** What one looks at, in the frame of the smashing: a building, or else Google's world. */
  #aim(eye, dir) {
    const at = this.world.hit(eye, dir, 900), o = this.#in(eye), d = dir.clone().applyQuaternion(_q.setFromRotationMatrix(_inv));
    let far = at ? at.distanceTo(eye) : Infinity;
    for (const b of this.built) {
      const c = Math.cos(b.turn), s = Math.sin(b.turn), x = o.x - b.at[0], z = o.z - b.at[2], w = PLANS[b.kind].pad; // a ray and a box that is turned
      let near = 0, end = far;
      for (const [p, q, lo, hi] of [[x * c - z * s, d.x * c - d.z * s, -w[0] / 2, w[0] / 2], [o.y - b.at[1], d.y, 0, b.tall], [x * s + z * c, d.x * s + d.z * c, -w[1] / 2, w[1] / 2]]) {
        const a = (lo - p) / (q || 1e-9), e = (hi - p) / (q || 1e-9);
        near = Math.max(near, Math.min(a, e));
        end = Math.min(end, Math.max(a, e));
      }
      if (near < end && near > 0) far = near;
    }
    return far < Infinity ? o.addScaledVector(d, far) : null;
  }

  /** A ball that hangs under the drone, or the end of it. */
  hang(drone) {
    if (this.hung >= 0) { this.worker.postMessage({ do: 'hang', r: 0 }); return ''; }
    this.#anchor(drone.pos);
    this.worker.postMessage({ do: 'hang', r: radius(this.mass), p: this.#in(drone.pos).toArray() });
    return '';
  }

  /** Where a building is, in the scene, at this part of its height. */
  middle(b, part = 0.4) { return this.#out(_v.set(b.at[0], b.at[1] + b.tall * part, b.at[2])); }

  /** Everything that was built stands again, the rest is swept away. */
  async again() {
    this.#sweep();
    const run = this.#run;
    for (const b of [...this.built]) { if (run !== this.#run) return; await this.#raise(b); }
  }

  #sweep() {
    this.worker.postMessage({ do: 'clear', run: ++this.#run });
    this.#moving = new Uint16Array(0);
    this.#rising.clear();
    for (let i = 0; i < MOST; i++) if (this.#what[i]) this.#gone(i);
    for (const { mesh } of this.#parts.values()) this.group.remove(mesh);
    this.#parts.clear();
    this.blocks.count = this.balls.count = this.pads.count = 0;
    this.all = this.down = 0;
    this.hung = -1;
    this.core = 0;
  }

  clear() {
    this.#sweep();
    for (const b of this.built) b.unpin();
    this.built = [];
    this.#aims = [];
    this.anchored = false;
  }

  // ------------------------------------------------ the drone in pieces

  /** Lets parts of the drone fly off. parts: [{ mesh, p, q, s, drag }] in the scene. v: how fast the drone was, wild: how far they fly. core: the first one is what is left of it. */
  apart(parts, v, wild, pos, core = false) {
    if (this.failed) return false;
    this.#anchor(pos);
    const y = this.world.floorAt(pos.x, pos.z) ?? pos.y - 2000, floor = this.#in(_v.set(pos.x, y, pos.z));
    this.#aims = this.#aims.filter((x) => !x.parts).concat({ at: floor, until: Infinity, parts: true }); // where all of it will come down
    this.sync();
    const mid = this.#in(pos), turn = _q.setFromRotationMatrix(_inv).clone(), speed = v.clone().applyQuaternion(turn), r = () => (Math.random() - 0.5) * 2;
    const list = parts.map(({ mesh, p, q, s, drag }, n) => {
      const at = this.#in(p), to = q.clone().premultiply(turn), out = at.clone().sub(mid).normalize().multiplyScalar(wild), tag = ++this.#tag;
      if (core && !n) this.core = tag;
      mesh.position.copy(at);
      mesh.quaternion.copy(to);
      this.#parts.set(tag, { mesh, i: -1 });
      this.group.add(mesh);
      return { p: at.toArray(), q: to.toArray(), s, m: MADE.plastic, drag, tag, v: [speed.x + out.x + r() * wild * 0.5, speed.y + out.y + Math.random() * wild * 0.7, speed.z + out.z + r() * wild * 0.5], w: [r() * wild * 6, r() * wild * 6, r() * wild * 6] };
    });
    this.worker.postMessage({ do: 'parts', list, deep: floor.y - 150 });
    return true;
  }

  /** Where what is left of the drone is, in the scene, or null. */
  coreAt(out) { const m = this.#parts.get(this.core)?.mesh; return m ? this.#out(m.position, out) : null; }

  get partCount() { return this.#parts.size; }

  /** Sweeps up the parts of the drone. */
  whole() {
    if (!this.#parts.size) return;
    this.core = 0;
    this.#aims = this.#aims.filter((x) => !x.parts);
    for (const { mesh } of this.#parts.values()) this.group.remove(mesh);
    this.#parts.clear();
    for (let i = 0; i < MOST; i++) if (this.#what[i] === 3) this.#what[i] = 0;
    this.worker.postMessage({ do: 'whole' });
  }

  // ------------------------------------------------ every picture

  /** dt: seconds since the last picture. there: whether the drone is in one piece and can hit something. sun: toward it. */
  tick(dt, drone, there, sun) {
    const { group, light } = this, busy = this.on || this.#parts.size > 0;
    this.things.visible = this.on;
    this.dust.visible = busy;
    if (!this.anchored || !busy) { light.blocks.draw(null, _v, 0, sun); return; }
    const now = performance.now(), hand = this.on && there ? drone : null;
    dt *= this.slow ? SLOW : this.pace;
    if (now > this.#next) { this.#next = now + 250; this.sync(); }
    this.#owed = Math.min(0.05, this.#owed + dt);
    if (!this.#waiting && !this.failed) { // one question at a time: if the worker is behind, time runs slower instead of piling up
      const p = hand && this.#in(hand.pos).toArray(), v = hand && _v.copy(hand.vel).applyQuaternion(_q.setFromRotationMatrix(_inv)).toArray();
      this.worker.postMessage({ do: 'tick', dt: this.#owed, p, v });
      this.#waiting = true;
      this.#owed = 0;
    }
    // a little faster or slower, so that the picture stays the same way behind
    const late = this.#newest - this.clock - LAG, l = this.#late += (late - this.#late) * 0.08;
    this.clock = late > 0.15 ? this.#newest - LAG : Math.min(this.#newest, this.clock + dt * Math.max(0.2, Math.min(2, 1 + (l < 0 ? 45 : 12) * l)));
    while (this.#reports.length && this.clock >= this.#t1) this.#turn(this.#reports.shift());
    const k = this.#t1 > this.#t0 ? Math.min(1, (this.clock - this.#t0) / (this.#t1 - this.#t0)) : 1;
    for (const i of this.#moving) this.#put(i, k);
    for (const [i, due] of this.#rising) { const p = 1 - (due - now) / 160; this.#drop(i, Math.min(1, p)); if (p >= 1) this.#rising.delete(i); }
    this.dust.material.uniforms.clock.value = this.clock;
    this.dust.material.uniforms.tall.value = this.renderer.domElement.height * 0.5;
    if (!this.on) { light.blocks.draw(null, _v, 0, sun); return; }

    this.rope.visible = this.hung >= 0 && Boolean(hand);
    if (this.rope.visible) {
      const o = 7 * this.hung, b = this.#newer, a = this.#older, from = this.#in(hand.pos, _v), to = _w.set(a[o] + (b[o] - a[o]) * k, a[o + 1] + (b[o + 1] - a[o + 1]) * k, a[o + 2] + (b[o + 2] - a[o + 2]) * k), l = from.distanceTo(to);
      this.rope.position.copy(from).add(to).multiplyScalar(0.5);
      this.rope.scale.set(1, l, 1);
      this.rope.quaternion.setFromUnitVectors(_up, to.sub(from).divideScalar(l || 1));
    }
    this.#shadows(drone, sun);
  }

  /** The shadows of all this, around the building that is closest. */
  #shadows(drone, sun) {
    if (!this.blocks.count && !this.balls.count) { this.light.blocks.draw(null, _v, 0, sun); return; }
    this.shade.matrix.copy(this.group.matrixWorld);
    for (const s of this.shade.children) s.count = s.twin.count;
    const eye = drone.pos;
    let mid = null, half = 30, best = Infinity, base = eye.y - 60;
    for (const b of this.built) {
      const c = this.#out(_v.fromArray(b.at)), d = c.distanceTo(eye);
      if (d < best) { best = d; mid = c; base = c.y; half = Math.max(26, b.size + 18, b.tall * 0.5 + 20); mid.y += b.tall * 0.35; }
    }
    this.light.blocks.draw(this.stage, mid ?? eye, half, sun, base);
  }

  /** Has the graphics card translate everything now instead of when the first tower comes. */
  warm(scene, camera) {
    const { renderer } = this, all = [this.blocks, this.pads, this.balls];
    for (const x of all) x.count = 1;
    this.rope.visible = true;
    renderer.compile(this.group, camera, scene);
    renderer.setRenderTarget(this.light.blocks.target);
    for (const s of this.shade.children) s.count = 1;
    renderer.compile(this.stage, camera);
    renderer.setRenderTarget(null);
    for (const x of all) x.count = 0;
    this.rope.visible = false;
  }
}
