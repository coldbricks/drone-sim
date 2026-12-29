// The drone itself, and what it is made of for when it comes apart: one of the fleet (frames.js), or a design of one's own from a .glb file.
import { BoxGeometry, BufferAttribute, BufferGeometry, DoubleSide, Group, Matrix4, Mesh, MeshBasicMaterial, MeshStandardMaterial, PlaneGeometry, Quaternion, Raycaster, Sphere, SphereGeometry, Vector3 } from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { LEGS } from './drone.js';
import { FRAMES, veilOf } from './frames.js';
import { SCANS, scan } from './scans.js';

const TURNS = 47; // how fast the propellers seem to turn, in radians per second. Really it is ten times that, which nobody could see.

/** A drone of one's own. scene: what was in the .glb. work: hands a job to a worker. size: how wide it is with its propellers, in meters. turn: which way it looks, in degrees (0: toward +z).
 *  eye: { lo, hi, at }, the box around its camera and where that turns, if one knows. Null when it has no propellers. */
export async function own(light, scene, work, { size = 0.5, turn = 0, eye = null } = {}) {
  scene.updateMatrixWorld(true);
  const skins = [];
  scene.traverse((m) => { if (m.isMesh && !m.isSkinnedMesh && m.geometry.attributes.position) skins.push(m); });
  let points = 0, corners = 0;
  for (const m of skins) { m.first = points; points += m.geometry.attributes.position.count; corners += m.geometry.index?.count ?? m.geometry.attributes.position.count; }
  if (!points) return null;
  const position = new Float32Array(3 * points), index = new Uint32Array(corners), v = new Vector3();
  let c = 0;
  for (const m of skins) {
    const a = m.geometry.attributes.position, x = m.geometry.index, n = x?.count ?? a.count;
    for (let i = 0; i < a.count; i++) v.fromBufferAttribute(a, i).applyMatrix4(m.matrixWorld).toArray(position, 3 * (m.first + i));
    for (let i = 0; i < n; i++) index[c++] = m.first + (x ? x.getX(i) : i);
  }
  const { design: d } = await work({ job: 'design', position, index, eye }, [position.buffer, index.buffer]);
  if (!d) return null;

  const scale = size / d.size, root = new Group(), pieces = [], props = [], discs = [], half = Math.PI + turn * Math.PI / 180, cx = (d.lo[0] + d.hi[0]) / 2, cz = (d.lo[2] + d.hi[2]) / 2;
  root.rotation.y = half; // here a drone looks toward -z
  for (const m of skins) for (const k of [m.material].flat()) {
    k.side = DoubleSide; // one sees inside when it breaks
    if (k.isMeshStandardMaterial && !k.metalnessMap && !k.roughnessMap && k.metalness === 0 && k.roughness > 0.8) { k.roughness = 0.5; k.metalness = 0.15; } // Tripo makes everything dull
    for (const t of [k.map, k.normalMap, k.roughnessMap, k.metalnessMap, k.emissiveMap]) if (t) t.anisotropy = 8;
    light.dress(k);
  }
  const spot = ([x, y, z], out = new Vector3()) => out.set((x - cx) * scale, (y - d.lo[1]) * scale - LEGS, (z - cz) * scale), join = (n, at) => { const g = new Group(); spot(at, g.position); g.scale.setScalar(scale); g.name = n; root.add(g); return g; };
  let core = null;
  for (const p of d.parts) {
    const f = d.rotors[p.rotor], middle = p.lo.map((x, i) => (x + p.hi[i]) / 2), at = p.name === 'blades' ? [f.x, middle[1], f.z] : p.name === 'eye' ? eye.at ?? middle : middle, g = join(p.name, at), back = new Matrix4().makeTranslation(-at[0], -at[1], -at[2]);
    const ball = new Sphere(new Vector3(...middle), Math.hypot(...p.lo.map((x, i) => p.hi[i] - x)) / 2);
    for (const m of skins) {
      const from = m.first, to = from + m.geometry.attributes.position.count, mine = skins.length === 1 ? p.index : p.index.filter((_, i) => { const k = p.index[i - (i % 3)]; return k >= from && k < to; });
      if (!mine.length) continue;
      const h = new BufferGeometry();
      for (const name in m.geometry.attributes) h.setAttribute(name, m.geometry.attributes[name]);
      h.setIndex(new BufferAttribute(from ? mine.map((k) => k - from) : mine, 1));
      const x = new Mesh(h, m.material);
      x.matrixAutoUpdate = false;
      x.matrix.multiplyMatrices(back, m.matrixWorld);
      h.boundingSphere = ball.clone().applyMatrix4(m.matrixWorld.clone().invert());
      g.add(x);
    }
    const item = { mesh: g, s: p.lo.map((x, i) => (p.hi[i] - x) * scale), drag: { body: 0.3, cover: 0.32, eye: 0.3, blades: 0.36, motor: 0.295, arm: 0.305 }[p.name], loose: p.name === 'cover' };
    if (p.name === 'body') { core = { g, p }; pieces.unshift(item); } else pieces.push(item);
    if (p.name === 'blades') {
      props.push(g);
      const m = new MeshStandardMaterial({ map: veilOf(f.veil), transparent: true, depthWrite: false, side: DoubleSide, roughness: 0.55 }), disc = new Mesh(new PlaneGeometry(2 * f.r * scale, 2 * f.r * scale), m);
      light.dress(m);
      spot([f.x, p.lo[1] + 0.6 * (p.hi[1] - p.lo[1]), f.z], disc.position);
      disc.rotation.x = -Math.PI / 2;
      disc.renderOrder = 3;
      root.add(disc);
      discs.push(disc);
    }
  }
  if (!core) return null;
  // what is inside, for when it opens: the battery and a circuit board
  const [w, h, l] = core.p.lo.map((x, i) => (core.p.hi[i] - x) * scale), inside = (geometry, color, [x, y, z], s, drag, more) => { const m = new Mesh(geometry, new MeshStandardMaterial({ color, roughness: 0.5, ...more })); light.dress(m.material); m.position.copy(core.g.position).add(v.set(x, y, z)); root.add(m); pieces.push({ mesh: m, s, drag, inside: true }); };
  inside(new RoundedBoxGeometry(0.42 * w, 0.34 * h, 0.4 * l, 3, 0.05 * h), 0x24272b, [0, 0.05 * h, -0.16 * l], [0.42 * w, 0.34 * h, 0.4 * l], 0.295);
  inside(new BoxGeometry(0.44 * w, 0.03 * h, 0.34 * l), 0x174a2b, [0, 0.12 * h, 0.2 * l], [0.44 * w, 0.03 * h, 0.34 * l], 0.33);
  // the light at its back sits right on the skin
  root.updateMatrixWorld(true);
  const lamp = new Mesh(new SphereGeometry(0.0055, 10, 8), new MeshBasicMaterial({ color: 0x4dff88 })), ray = new Raycaster(core.g.position.clone().add(v.set(0, 0.3 * h, -l)).applyMatrix4(root.matrixWorld), new Vector3(0, 0, 1).transformDirection(root.matrixWorld)), seen = ray.intersectObject(core.g, true)[0] ?? ray.intersectObject(root, true)[0];
  lamp.position.copy(core.g.position).add(v.set(0, 0.3 * h, seen ? seen.distance - l : -l / 2));
  root.add(lamp);
  const eyes = pieces.find((x) => x.mesh.name === 'eye')?.mesh;
  return { root, pieces, eye: eyes, lamp, own: true, glows: [], rotors: d.rotors.length, tick() {},
    spin(angle, speed) { // slow ones one can see, fast ones are a veil
      props.forEach((b, i) => { b.rotation.y = i % 3 ? angle : -angle; });
      discs.forEach((b, i) => { b.rotation.z = i % 3 ? angle * 0.31 : -angle * 0.31; b.material.opacity = Math.max(0, Math.min(1, (speed - 0.2) * 2)); b.visible = speed > 0.2 && props[i].userData.on !== false; });
      this.fast = speed > 0.55;
    },
    tilt(a) { if (eyes) eyes.rotation.x = -a; } };
}

export class Body extends Group {
  #t = 0;
  #speed = 0; // of the propellers, 0 to 1
  #angle = 0;
  #off = new Set(); // pieces that came off
  #frames = new Map(); // the ones of the fleet that were flown already
  heat = false; // seen by the heat camera

  constructor(light) {
    super();
    this.light = light;
    this.lean = new Group();
    this.add(this.lean);
    this.wear();
  }

  /** Gets one of the fleet that is not built from simple shapes; until then it would look like a Mini. And has the graphics card make ready all of it, also what burns only at full power, or the picture would stand still then. */
  async ready(id) {
    if (this.#frames.has(id)) return;
    const made = SCANS.includes(id) ? await scan(id, this.light) : FRAMES[id]?.(this.light);
    if (!made) return;
    await this.prepare?.(made.root);
    this.#frames.set(id, made);
  }

  /** Another drone: what own() made, or one of the fleet. */
  wear(made = 'mini') {
    this.lean.clear();
    if (typeof made === 'string') { const id = this.#frames.has(made) || FRAMES[made] ? made : 'mini'; if (!this.#frames.has(id)) this.#frames.set(id, FRAMES[id](this.light)); made = this.#frames.get(id); }
    this.made = made;
    this.lean.add(this.made.root);
    this.#off.clear();
  }

  get pieces() { return this.made.pieces; }

  /** strain: 0 to 1, how much it shakes. */
  follow(drone, t, strain = 0) {
    const { made, lean } = this, c = drone.crashed, dt = Math.max(0, Math.min(0.1, t - this.#t)), run = !drone.landed && !c && drone.engines !== false, wind = drone.falling ? Math.min(0.17, drone.vel.length() / 120) : 0; // without engines the air turns the propellers a little
    this.#t = t;
    this.position.copy(drone.pos);
    this.rotation.set(0, -drone.yaw, 0);
    if (c && !c.down) lean.rotation.set(c.t * 9, 0, c.t * 7);
    else lean.rotation.set(-drone.lean.pitch, 0, -drone.lean.roll);
    if (strain) { const s = 0.09 * strain; lean.rotation.x += s * (Math.sin(t * 71) + Math.sin(t * 113)); lean.rotation.z += s * (Math.sin(t * 83 + 2) + Math.sin(t * 127)); }
    made.tilt(drone.gimbal * Math.PI / 180 + (drone.falling || c ? 0 : drone.lean.pitch)); // it stays level however the drone leans, as long as the drone holds it
    this.#speed += ((run ? 1 : wind) - this.#speed) * (1 - Math.exp(-dt / (run ? 0.35 : wind ? 0.25 : 0.9)));
    this.#angle += this.#speed * TURNS * dt;
    made.spin(this.#angle, this.#speed);
    for (const x of made.pieces) x.mesh.visible = !this.#off.has(x) && !(made.fast && x.mesh.name === 'blades') && !(x.inside && !this.#off.size);
    made.lamp.visible = t % 1 < 0.5 && !this.heat;
    for (const g of made.glows) if (g !== made.lamp) g.visible = !this.heat; // light is not warm
    const v = drone.vel.length(), f = v / drone.kind.modes.S.h, s = Math.sin(drone.yaw), k = Math.cos(drone.yaw), ahead = drone.acc.x * s - drone.acc.z * k + 34 * f * f * Math.sign(drone.vel.x * s - drone.vel.z * k || 1); // what pushes against it grows with its speed
    made.tick({ t, dt, ahead, up: 9.81 + drone.acc.y, v, push: Math.min(1, drone.acc.length() / drone.gear.accel), full: Math.min(1.25, v / drone.kind.modes.S.h), heat: this.heat, run });
  }

  #take(x) {
    const m = x.mesh.clone();
    m.visible = true;
    return { mesh: m, p: x.mesh.getWorldPosition(new Vector3()), q: x.mesh.getWorldQuaternion(new Quaternion()), s: x.s, drag: x.drag };
  }

  /** Everything that is still on it, as things of their own at the same place. The middle comes first. */
  parts() { this.updateMatrixWorld(true); return this.pieces.filter((x) => !this.#off.has(x)).map((x) => this.#take(x)); }

  /** The next small part that comes off while it still flies, or null. */
  shed() {
    const x = this.pieces.filter((p) => p.loose && !this.#off.has(p)).at(-1);
    if (!x) return null;
    this.updateMatrixWorld(true);
    this.#off.add(x);
    x.mesh.visible = false;
    return this.#take(x);
  }

  whole() { this.#off.clear(); for (const x of this.pieces) x.mesh.visible = true; }
}
export { Vector3 };
