// The drone itself, and what it is made of for when it comes apart.
import { BoxGeometry, CylinderGeometry, Group, Mesh, MeshBasicMaterial, MeshStandardMaterial, Quaternion, RingGeometry, SphereGeometry,
  Vector3 } from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

/** A Mini 4 Pro in its real size (298 x 373 x 101 mm with propellers), seen from behind or from the ground. */
export class Body extends Group {
  props = [];
  pieces = []; // what it breaks into: { mesh, s: size, drag: how much the air slows it, loose: comes off first }

  constructor(light) {
    super();
    const make = (color, roughness, more = {}) => { const m = new MeshStandardMaterial({ color, roughness, ...more }); light.dress(m); return m; };
    const gray = make(0x9da2a8, 0.5), pale = make(0x868b92, 0.55), dark = make(0x23272c, 0.4), glass = make(0x07090c, 0.06), green = make(0x1f6b3a, 0.5), metal = make(0x4a4e54, 0.35, { metalness: 0.8 });
    const blur = new MeshBasicMaterial({ color: 0x9aa3ad, transparent: true, opacity: 0.28, side: 2, depthWrite: false }), tilt = this.tilt = new Group();
    const put = (geometry, material, [x, y, z], turn, on = tilt) => { const m = new Mesh(geometry, material); m.position.set(x, y, z); if (turn) m.rotation.set(...turn); on.add(m); return m; };
    const soft = (x, y, z, r) => new RoundedBoxGeometry(x, y, z, 4, r), rod = (r, h, low = r) => new CylinderGeometry(r, low, h, 16);
    const piece = (mesh, s, drag, loose = false) => { this.pieces.push({ mesh, s, drag, loose }); return mesh; };
    const hull = piece(put(soft(0.066, 0.042, 0.142, 0.018), gray, [0, 0, 0]), [0.066, 0.042, 0.142], 0.3); // all of it falls about equally fast, so that one sees it come down together
    for (const x of [-0.02, 0.02]) { put(rod(0.0075, 0.004), glass, [x, 0.007, -0.0695], [1.35, 0, 0], hull); put(rod(0.0065, 0.004), glass, [x * 0.8, 0.006, 0.0695], [1.8, 0, 0], hull); } // the eyes it sees obstacles with
    piece(put(soft(0.044, 0.026, 0.05, 0.005), dark, [0, 0.003, 0.05]), [0.044, 0.026, 0.05], 0.295); // the battery sticks out at the back
    piece(put(soft(0.05, 0.014, 0.106, 0.006), pale, [0, 0.021, -0.002]), [0.05, 0.014, 0.106], 0.32, true); // the cover on top
    this.eye = piece(put(soft(0.032, 0.026, 0.026, 0.008), dark, [0, -0.013, -0.078]), [0.032, 0.026, 0.026], 0.3);
    put(rod(0.0085, 0.005), glass, [0, 0, -0.0135], [Math.PI / 2, 0, 0], this.eye);
    piece(put(new BoxGeometry(0.046, 0.003, 0.08), green, [0, 0, 0]), [0.046, 0.003, 0.08], 0.33); // the board inside: only seen once it is open
    for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
      piece(put(soft(0.017, 0.013, 0.105, 0.005), gray, [x * 0.062, 0.004, z * 0.064], [0, x * z * 0.95, 0]), [0.017, 0.013, 0.105], 0.305);
      const motor = piece(put(rod(0.0135, 0.024), dark, [x * 0.105, 0.014, z * 0.09]), [0.027, 0.024, 0.027], 0.295);
      put(rod(0.0125, 0.007), metal, [0, 0.0145, 0], null, motor);
      piece(put(soft(0.011, 0.038, 0.014, 0.004), gray, [x * 0.105, -0.018, z * 0.09]), [0.011, 0.038, 0.014], 0.31, true);
      const p = put(new RingGeometry(0.012, 0.076, 28), blur, [x * 0.105, 0.036, z * 0.09], [-Math.PI / 2, 0, 0]);
      this.props.push(piece(put(new BoxGeometry(0.15, 0.012, 0.002), dark, [0, 0, 0], null, p), [0.15, 0.012, 0.002], 0.36)); // the propellers a little behind
    }
    this.lamp = put(new SphereGeometry(0.005, 8, 6), new MeshBasicMaterial({ color: 0x4dff88 }), [0, 0.004, 0.0765]);
    this.add(tilt);
  }

  /** strain: 0 to 1, how much it shakes. */
  follow(drone, t, strain = 0) {
    this.position.copy(drone.pos);
    this.rotation.set(0, -drone.yaw, 0);
    const c = drone.crashed;
    if (c && !c.down) this.tilt.rotation.set(c.t * 9, 0, c.t * 7);
    else this.tilt.rotation.set(-drone.lean.pitch, 0, -drone.lean.roll);
    if (strain) { const s = 0.09 * strain; this.tilt.rotation.x += s * (Math.sin(t * 71) + Math.sin(t * 113)); this.tilt.rotation.z += s * (Math.sin(t * 83 + 2) + Math.sin(t * 127)); }
    this.eye.rotation.x = drone.gimbal * Math.PI / 180;
    if (!drone.landed && !c) for (const [i, b] of this.props.entries()) b.rotation.z = t * (i % 3 ? 47 : -47);
    this.lamp.visible = t % 1 < 0.5;
  }

  #off({ mesh, s, drag }) {
    const m = mesh.clone();
    m.visible = true;
    return { mesh: m, p: mesh.getWorldPosition(new Vector3()), q: mesh.getWorldQuaternion(new Quaternion()), s, drag };
  }

  /** Everything that is still on it, as things of their own at the same place. The middle comes first. */
  parts() { this.updateMatrixWorld(true); return this.pieces.filter((x) => x.mesh.visible).map((x) => this.#off(x)); }

  /** The next small part that comes off while it still flies, or null. */
  shed() {
    const x = this.pieces.filter((p) => p.loose && p.mesh.visible).at(-1);
    if (!x) return null;
    this.updateMatrixWorld(true);
    x.mesh.visible = false;
    return this.#off(x);
  }

  whole() { for (const x of this.pieces) x.mesh.visible = true; }
}
export { Vector3 };
