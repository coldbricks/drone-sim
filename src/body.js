// The drone itself, and what it is made of for when it comes apart: a Mini 4 Pro built from simple shapes, or a design of one's own from a .glb file.
import { BoxGeometry, BufferAttribute, BufferGeometry, CylinderGeometry, DataTexture, DoubleSide, Group, LinearFilter, LinearMipmapLinearFilter, Matrix4, Mesh, MeshBasicMaterial, MeshStandardMaterial, PlaneGeometry, Quaternion, Raycaster,
  RingGeometry, Sphere, SphereGeometry, Vector3 } from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { LEGS } from './drone.js';

const TURNS = 47; // how fast the propellers seem to turn, in radians per second. Really it is ten times that, which nobody could see.

/** A Mini 4 Pro in its real size (298 x 373 x 101 mm with propellers). */
function mini(light) {
  const root = new Group(), pieces = [], props = [];
  const make = (color, roughness, more = {}) => { const m = new MeshStandardMaterial({ color, roughness, ...more }); light.dress(m); return m; };
  const gray = make(0x9da2a8, 0.5), pale = make(0x868b92, 0.55), dark = make(0x23272c, 0.4), glass = make(0x07090c, 0.06), green = make(0x1f6b3a, 0.5), metal = make(0x4a4e54, 0.35, { metalness: 0.8 });
  const blur = new MeshBasicMaterial({ color: 0x9aa3ad, transparent: true, opacity: 0.28, side: 2, depthWrite: false });
  const put = (geometry, material, [x, y, z], turn, on = root) => { const m = new Mesh(geometry, material); m.position.set(x, y, z); if (turn) m.rotation.set(...turn); on.add(m); return m; };
  const soft = (x, y, z, r) => new RoundedBoxGeometry(x, y, z, 4, r), rod = (r, h, low = r) => new CylinderGeometry(r, low, h, 16);
  const piece = (mesh, s, drag, loose = false) => { pieces.push({ mesh, s, drag, loose }); return mesh; };
  const hull = piece(put(soft(0.066, 0.042, 0.142, 0.018), gray, [0, 0, 0]), [0.066, 0.042, 0.142], 0.3); // all of it falls about equally fast, so that one sees it come down together
  for (const x of [-0.02, 0.02]) { put(rod(0.0075, 0.004), glass, [x, 0.007, -0.0695], [1.35, 0, 0], hull); put(rod(0.0065, 0.004), glass, [x * 0.8, 0.006, 0.0695], [1.8, 0, 0], hull); } // the eyes it sees obstacles with
  piece(put(soft(0.044, 0.026, 0.05, 0.005), dark, [0, 0.003, 0.05]), [0.044, 0.026, 0.05], 0.295); // the battery sticks out at the back
  piece(put(soft(0.05, 0.014, 0.106, 0.006), pale, [0, 0.021, -0.002]), [0.05, 0.014, 0.106], 0.32, true); // the cover on top
  const eye = piece(put(soft(0.032, 0.026, 0.026, 0.008), dark, [0, -0.013, -0.078]), [0.032, 0.026, 0.026], 0.3);
  put(rod(0.0085, 0.005), glass, [0, 0, -0.0135], [Math.PI / 2, 0, 0], eye);
  piece(put(new BoxGeometry(0.046, 0.003, 0.08), green, [0, 0, 0]), [0.046, 0.003, 0.08], 0.33); // the board inside: only seen once it is open
  for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    piece(put(soft(0.017, 0.013, 0.105, 0.005), gray, [x * 0.062, 0.004, z * 0.064], [0, x * z * 0.95, 0]), [0.017, 0.013, 0.105], 0.305);
    const motor = piece(put(rod(0.0135, 0.024), dark, [x * 0.105, 0.014, z * 0.09]), [0.027, 0.024, 0.027], 0.295);
    put(rod(0.0125, 0.007), metal, [0, 0.0145, 0], null, motor);
    piece(put(soft(0.011, 0.038, 0.014, 0.004), gray, [x * 0.105, -0.018, z * 0.09]), [0.011, 0.038, 0.014], 0.31, true);
    const p = put(new RingGeometry(0.012, 0.076, 28), blur, [x * 0.105, 0.036, z * 0.09], [-Math.PI / 2, 0, 0]);
    props.push(piece(put(new BoxGeometry(0.15, 0.012, 0.002), dark, [0, 0, 0], null, p), [0.15, 0.012, 0.002], 0.36)); // the propellers a little behind
  }
  const lamp = put(new SphereGeometry(0.005, 8, 6), new MeshBasicMaterial({ color: 0x4dff88 }), [0, 0.004, 0.0765]);
  return { root, pieces, eye, lamp, spin(angle, speed) { blur.opacity = 0.28 * speed; props.forEach((b, i) => { b.rotation.z = i % 3 ? angle : -angle; }); }, tilt(a) { eye.rotation.x = a; } };
}

/** What fast blades look like: a veil, as dense at every distance from the axis as they cover it. */
function veilOf(veil) {
  const n = 256, px = new Uint8Array(4 * n * n);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const x = (i + 0.5) / n * 2 - 1, y = (j + 0.5) / n * 2 - 1, r = Math.hypot(x, y) * veil.length, k = Math.min(veil.length - 1, Math.floor(r)), a = r < veil.length ? veil[k] + ((veil[k + 1] ?? 0) - veil[k]) * (r - k) : 0, flash = 1 + 0.45 * Math.cos(2 * Math.atan2(y, x));
    px.set([88, 91, 95, Math.min(225, 255 * 1.9 * a * flash)], 4 * (j * n + i));
  }
  const t = new DataTexture(px, n, n);
  Object.assign(t, { magFilter: LinearFilter, minFilter: LinearMipmapLinearFilter, generateMipmaps: true, colorSpace: 'srgb', needsUpdate: true });
  return t;
}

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
  return { root, pieces, eye: eyes, lamp, rotors: d.rotors.length,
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

  constructor(light) {
    super();
    this.light = light;
    this.lean = new Group();
    this.add(this.lean);
    this.wear();
  }

  /** Another drone: what own() made, or nothing for the Mini. */
  wear(made = null) {
    this.lean.clear();
    this.made = made ?? (this.mini ??= mini(this.light));
    this.lean.add(this.made.root);
    this.#off.clear();
  }

  get pieces() { return this.made.pieces; }

  /** strain: 0 to 1, how much it shakes. */
  follow(drone, t, strain = 0) {
    const { made, lean } = this, c = drone.crashed, dt = Math.max(0, Math.min(0.1, t - this.#t)), run = !drone.landed && !c;
    this.#t = t;
    this.position.copy(drone.pos);
    this.rotation.set(0, -drone.yaw, 0);
    if (c && !c.down) lean.rotation.set(c.t * 9, 0, c.t * 7);
    else lean.rotation.set(-drone.lean.pitch, 0, -drone.lean.roll);
    if (strain) { const s = 0.09 * strain; lean.rotation.x += s * (Math.sin(t * 71) + Math.sin(t * 113)); lean.rotation.z += s * (Math.sin(t * 83 + 2) + Math.sin(t * 127)); }
    made.tilt(drone.gimbal * Math.PI / 180);
    this.#speed += ((run ? 1 : 0) - this.#speed) * (1 - Math.exp(-dt / (run ? 0.35 : 0.9)));
    this.#angle += this.#speed * TURNS * dt;
    made.spin(this.#angle, this.#speed);
    for (const x of made.pieces) x.mesh.visible = !this.#off.has(x) && !(made.fast && x.mesh.name === 'blades') && !(x.inside && !this.#off.size);
    made.lamp.visible = t % 1 < 0.5;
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
