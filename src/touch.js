// Feeling the world: the ground below, what the sensors see, and bumping into things. It works on any meshes with a search tree,
// so the tests fly over real bumpy ground with the same code as the simulator.
import { DoubleSide, Matrix4, Ray, Sphere, Vector3 } from 'three';
import { RANGE } from './drone.js';

export const REACH = Math.max(...Object.values(RANGE)), AHEAD = 48;
const LANES = [[0, 0], [-0.3, 0], [0.3, 0], [0, -0.3], [0, 0.3]]; // meters to the right and up
const UNDER = 0.5, OVER = 0.8, WIDTH = 1, BODY = 0.35, FLAT = 0.7; // what is this much lower, higher or further to the side is not in the way, and up to 45 degrees it is ground, not a wall
const _w = new Vector3(), _d = new Vector3(), _n = new Vector3(), _u = new Vector3(), _r = new Vector3(), _o = new Vector3(), _ray = new Ray(), _s = new Sphere(), _p = new Vector3(), _o2 = new Vector3();

export class Touch {
  gap = null; // holes in what is solid (gap.js)
  through = null; // (spot) => true where nothing stops the drone, although something is there: the walls of a house our own one stands behind, for a drone that goes through walls
  bare = null; // (spot) => how high the ground is there: under a tree one goes through there may be none in the picture
  near = []; // the solids around the drone: { mesh, tree, inverse, scale, sees }

  /** Remembers where a solid is, so points can be asked about in its own coordinates. */
  settle(s) { s.inverse = new Matrix4().copy(s.mesh.matrixWorld).invert(); s.scale = s.inverse.getMaxScaleOnAxis(); }

  /** The first solid on a line. seenOnly: what the sensors can see. among: which ones, and pass: does one go through what the drone goes through? */
  cast(from, dir, far, seenOnly = false, among = this.near, pass = true) {
    let best = null;
    for (const s of among) {
      if (seenOnly && !s.sees) continue;
      _ray.origin.copy(from).applyMatrix4(s.inverse);
      _ray.direction.copy(dir).transformDirection(s.inverse);
      for (let from0 = 0, n = 0; n < 8; n++) { // through holes it goes on behind them
        const h = s.tree.raycastFirst(_ray, DoubleSide, from0, (best ? best.distance : far) * s.scale);
        if (!h) break;
        if ((this.gap?.used && this.gap.at(_o2.copy(from).addScaledVector(dir, h.distance / s.scale))) || (pass && this.through?.(_o2.copy(from).addScaledVector(dir, h.distance / s.scale)))) { from0 = h.distance + 0.05 * s.scale; continue; }
        best = { distance: h.distance / s.scale, normal: h.face.normal.clone().transformDirection(s.mesh.matrixWorld) };
        break;
      }
    }
    if (best && best.normal.dot(dir) > 0) best.normal.negate();
    return best;
  }

  /** The closest point of a solid that has holes. at: in its own coordinates. */
  #closest(s, at, far) {
    let best = null;
    _s.set(at, far);
    s.tree.shapecast({ intersectsBounds: (box) => box.intersectsSphere(_s), intersectsTriangle: (t) => { t.closestPointToPoint(at, _p); const d = _p.distanceTo(at); if (d < _s.radius && !(this.gap?.used && this.gap.at(_o2.copy(_p).applyMatrix4(s.mesh.matrixWorld))) && !this.through?.(_o2.copy(_p).applyMatrix4(s.mesh.matrixWorld))) { best = { distance: d, point: _p.clone() }; _s.radius = d; } return false; } });
    return best;
  }

  /** What the drone needs to know for one step: ground, sensors, bumps. */
  sense(drone) {
    const { pos, vel, yaw } = drone;
    const down = this.cast(pos, _d.set(0, -1, 0), 3000);
    let ground = down ? pos.y - down.distance : null;
    const bare = this.bare?.(pos) ?? null;
    if (bare !== null && bare < pos.y + 1.5 && (ground === null || ground < bare)) { ground = bare; pos.y = Math.max(pos.y, bare + 0.3); }
    if (ground === null && !this.through) { // fell through while finer tiles came in: back on top
      const up = this.cast(pos, _d.set(0, 1, 0), 12);
      if (up) { ground = pos.y + up.distance; pos.y = ground + 0.3; }
    }
    this.floor = ground ?? this.floor;
    // nearest point in each of six directions
    const c = Math.cos(yaw), s = Math.sin(yaw), found = {};
    let under = Infinity; // the highest thing its body would come down on, also when the line straight down goes through a gap
    for (const o of this.near) {
      if (!o.sees) continue;
      _w.copy(pos).applyMatrix4(o.inverse);
      _s.set(_w, REACH * o.scale);
      _u.set(0, 1, 0).transformDirection(o.inverse);
      o.tree.shapecast({
        intersectsBounds: (box) => box.intersectsSphere(_s),
        intersectsTriangle: (t) => {
          t.closestPointToPoint(_w, _p);
          const far = _p.distanceTo(_w);
          if (far > _s.radius || far === 0) return false;
          _d.copy(_p).applyMatrix4(o.mesh.matrixWorld);
          if (this.gap?.used && this.gap.at(_d)) return false;
          _d.sub(pos);
          const dist = far / o.scale, front = _d.x * s - _d.z * c, right = _d.x * c + _d.z * s, a = Math.abs(front), b = Math.abs(right), u = Math.abs(_d.y);
          if (_d.y < 0 && Math.hypot(a, b) < Math.min(BODY, u)) under = Math.min(under, u);
          const side = u > a && u > b ? (_d.y > 0 ? 'up' : 'down') : a >= b ? (front > 0 ? 'front' : 'back') : right > 0 ? 'right' : 'left';
          if (side === 'up' ? Math.hypot(a, b) > WIDTH : side !== 'down' && (_d.y < -UNDER || _d.y > OVER || Math.abs(t.getNormal(_n).dot(_u)) > FLAT)) return false;
          if (dist <= RANGE[side] && dist < (found[side]?.dist ?? Infinity)) found[side] = { side, dist, dir: _d.clone().normalize() };
          return false;
        },
      });
    }
    const near = Object.values(found), speed = vel.length();
    if (speed > 0.5) { // the look-ahead along the flight path, as wide as the drone. The nearest wall and the nearest rising ground count.
      const dir = vel.clone().divideScalar(speed), right = _r.set(-dir.z, 0, dir.x).normalize(), first = {};
      for (const [r, u] of LANES) {
        const hit = this.cast(_o.copy(pos).addScaledVector(right, r).setY(pos.y + u), dir, AHEAD, true), kind = hit && (hit.normal.y > FLAT ? 'ground' : 'wall');
        if (hit && !(first[kind]?.distance <= hit.distance)) first[kind] = hit;
      }
      for (const hit of Object.values(first)) near.push({ side: 'ahead', dist: hit.distance, dir, normal: hit.normal });
    }
    return { ground, under, near, found, sweep: this.sweep };
  }

  /** Does a ball of this size bump into something between two points? */
  sweep = (from, to, r) => {
    const way = _d.copy(to).sub(from), len = way.length();
    if (len > 1e-6) {
      const dir = way.clone().divideScalar(len), hit = this.cast(from, dir, len + r);
      if (hit) return { normal: hit.normal, safe: from.clone().addScaledVector(dir, Math.max(0, hit.distance - r - 0.02)) };
    }
    let best = null;
    for (const s of this.near) {
      _w.copy(to).applyMatrix4(s.inverse);
      const h = this.gap?.used || this.through ? this.#closest(s, _w, (best ? best.dist : r) * s.scale) : s.tree.closestPointToPoint(_w, {}, 0, (best ? best.dist : r) * s.scale);
      if (h && h.distance / s.scale < (best ? best.dist : r)) best = { dist: h.distance / s.scale, point: h.point.clone().applyMatrix4(s.mesh.matrixWorld) };
    }
    if (!best || best.dist < 1e-5) return null;
    const normal = to.clone().sub(best.point).divideScalar(best.dist);
    return { normal, safe: best.point.clone().addScaledVector(normal, r + 0.01) };
  };
}
