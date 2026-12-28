// Rings to fly through, in order, against the clock. They stand at real places on Earth and are saved with the area.
import { Color, CylinderGeometry, DoubleSide, Group, Matrix4, Mesh, MeshBasicMaterial, TorusGeometry, Vector3 } from 'three';

const SIZE = 2.2, HOOP = new TorusGeometry(SIZE, 0.11, 12, 56), BEAM = new CylinderGeometry(0.05, 0.05, 80, 6, 1, true).translate(0, 40 + SIZE, 0);
const _c = new Vector3(), _n = new Vector3(), _a = new Vector3(), _b = new Vector3();

export class Course {
  group = new Group();
  rings = [];
  next = 0;
  start = null; // when ring 1 was passed
  best = null;
  on = false; // switched off they are neither seen nor counted

  constructor(world, told) {
    this.world = world;
    this.told = told;
    this.group.visible = false;
    world.geo.add(this.group);
  }

  colors(css) { this.look = { next: new Color(css('--kit-assigned') || css('--second')), wait: new Color(css('--text')), done: new Color(css('--ok')) }; this.#paint(); }

  set(rings, best = null) {
    this.group.clear();
    this.rings = [];
    this.best = best;
    for (const r of rings) this.add(r);
    this.rewind();
  }

  add(r) {
    const o = new Group();
    o.matrixAutoUpdate = false;
    this.world.frame(r.lat, r.lon, r.h, r.heading ?? 0, o.matrix);
    o.add(new Mesh(HOOP, new MeshBasicMaterial({ side: DoubleSide })), new Mesh(BEAM, new MeshBasicMaterial({ transparent: true, opacity: 0.55, depthWrite: false })));
    this.group.add(o);
    o.updateMatrixWorld(true);
    this.rings.push({ ...r, o });
    this.#paint();
  }

  removeLast() {
    const r = this.rings.pop();
    if (r) this.group.remove(r.o);
    this.rewind();
    return Boolean(r);
  }

  show(on) { this.on = this.group.visible = on; this.rewind(); }

  rewind() { this.next = 0; this.start = null; this.#paint(); }

  get list() { return this.rings.map(({ o, ...r }) => r); }

  /** Center of the ring that is due, or null. */
  target(out = _c) { const r = this.on && this.rings[this.next]; return r ? out.setFromMatrixPosition(r.o.matrixWorld) : null; }

  time(now) { return this.start === null ? null : (now - this.start) / 1000; }

  /** Did the drone just go through the ring that is due? Both directions count. */
  check(from, to, now) {
    const r = this.on && this.rings[this.next];
    if (!r) return;
    _c.setFromMatrixPosition(r.o.matrixWorld);
    _n.setFromMatrixColumn(r.o.matrixWorld, 2).normalize();
    const a = _a.copy(from).sub(_c).dot(_n), b = _b.copy(to).sub(_c).dot(_n);
    if (a === b || a * b > 0) return;
    if (_a.copy(from).lerp(to, a / (a - b)).distanceTo(_c) > SIZE) return;
    if (this.next === 0) this.start = now;
    this.next++;
    const n = this.rings.length, t = this.time(now);
    if (this.next < n) this.told({ ring: this.next, of: n, t });
    else {
      const record = n > 1 && (this.best === null || t < this.best);
      if (record) this.best = t;
      this.told({ ring: n, of: n, t, done: true, record });
      this.next = 0;
      this.start = null;
    }
    this.#paint();
  }

  #paint() {
    if (!this.look) return;
    this.rings.forEach((r, i) => {
      const due = i === this.next, [hoop, beam] = r.o.children;
      hoop.material.color.copy(due ? this.look.next : this.start !== null && i < this.next ? this.look.done : this.look.wait);
      beam.material.color.copy(this.look.next);
      beam.visible = due;
    });
  }
}
export { Matrix4 };
