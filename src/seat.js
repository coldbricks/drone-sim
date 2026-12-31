// Where the one with the headset is in the scene. The headset tells where head and hands are in the room at home, in meters. Here that becomes a place behind the drone, in it, on the ground like its pilot,
// or over the city like a giant over a model railroad. The horizon always stays level, however the drone tumbles, and nothing ever shakes: a picture that moves by itself makes sick.
import { Quaternion, Vector3 } from 'three';

export const SEATS = ['BEHIND IT', 'IN IT', 'ON THE GROUND', 'AS A GIANT'], [BEHIND, INSIDE, GROUND, GIANT] = [0, 1, 2, 3];
const HUGE = 40, TALL = 1.7, UP = new Vector3(0, 1, 0), AHEAD = new Vector3(0, 0, -1), _v = new Vector3(), _w = new Vector3();

/** Which way something looks, seen from above, in radians around the y axis. */
export function heading(q) {
  const f = _v.copy(AHEAD).applyQuaternion(q), up = f.y > 0;
  if (Math.hypot(f.x, f.z) < 0.2) f.copy(UP).applyQuaternion(q).multiplyScalar(up ? -1 : 1); // straight up or down: then the top of the head says it
  return Math.atan2(-f.x, -f.z);
}

/** Which gear the two grips of the headset ask for: the left one slow and exact, the right one fast, and with both held it is slow. kept: the gear from before they were pressed, or null. */
export const grip = (slow, fast, mode, kept) => (slow || fast ? { mode: slow ? 'C' : 'S', kept: kept ?? mode } : { mode: kept ?? mode, kept: null });

export class Seat {
  view = BEHIND;
  big = 1; // so many meters of the scene are one meter in the room
  small = 1; // the same for everybody but the giant, when one likes the world as a model
  at = new Vector3(); // where the head is in the scene when one sits straight
  around = new Quaternion(); // how the room is turned in the scene
  #zero = new Vector3(0, 1.6, 0); // where the head is in the room then
  #ahead = 0; // and which way it looks
  #turn = 0;
  #room = Infinity; // how much room there is behind the drone
  #new = true;

  /** From now on this is how one sits straight. p, q: the head in the room. */
  straighten(p, q) { this.#zero.copy(p); this.#ahead = heading(q); this.#new = true; }

  /** Another seat. */
  sit(view) { this.view = view; this.big = view === GIANT ? HUGE : this.small; this.#new = true; }

  /** On the ground and as a giant one can go somewhere else. p: a spot on the ground. */
  stand(p) { this.at.copy(p); this.at.y += TALL * this.big * (this.big > 1 ? 0.7 : 1); }

  #face(turn) { this.#turn = turn - this.#ahead; this.around.setFromAxisAngle(UP, this.#turn); }

  /** Once per picture. far: how far behind it one likes to be, high: how far over it, as a part of the usual, ground: the height of the ground under a spot, or null. free(from, way, most): how far one can go before something is in the way. */
  follow(dt, drone, { far, high = 1, ground, free }) {
    const { at } = this, ahead = _w.set(Math.sin(drone.yaw), 0, -Math.cos(drone.yaw)), fresh = this.#new;
    this.#new = false;
    if (drone.crashed) { // one stays where one is and watches. Who was in it is a few steps away all of a sudden: a jump makes nobody sick, a ride does
      if (this.view !== INSIDE || drone.crashed.seen) return;
      const back = drone.crashed.back ? _w.copy(drone.crashed.back).setY(0).normalize() : ahead.negate();
      at.copy(drone.pos).addScaledVector(back, drone.crashed.far ?? 6);
      at.y = Math.max(at.y, ground(at) ?? -1e9) + 1.8;
      this.#face(Math.atan2(back.x, back.z));
      drone.crashed.seen = true;
    } else if (this.view === BEHIND) {
      const back = 0.75 * far, up = 0.2 * far * high, l = Math.hypot(back, up), room = free(drone.pos, _v.set(-ahead.x * back, up, -ahead.z * back).divideScalar(l), l + 0.3) - 0.3;
      this.#room = fresh ? room : room < this.#room ? this.#room + (room - this.#room) * (1 - Math.exp(-dt / 0.08)) : Math.min(room, this.#room + 0.8 * far * dt); // a wall behind it: closer at once, and slowly back
      at.copy(drone.pos).addScaledVector(_v, Math.max(0.35, Math.min(l, this.#room)));
      at.sub(_v.copy(drone.vel).multiplyScalar(0.03).clampLength(0, 0.3 * back)); // it is a little ahead when it is fast
      at.y = Math.max(at.y, (ground(at) ?? -1e9) + 0.3);
      this.#face(-drone.yaw);
    } else if (this.view === INSIDE) {
      at.copy(drone.pos).addScaledVector(ahead, 0.09);
      this.#face(-drone.yaw);
    } else if (this.view === GROUND) {
      if (!fresh) return;
      const all = [];
      for (const away of [9, 17, 30, 50, 75, 110]) for (const side of [0, 0.5, -0.5, 1, -1, 1.7, -1.7, 2.5, -2.5]) { // behind it, but rather in the street than on a roof
        const a = drone.yaw + Math.PI + side, p = new Vector3(drone.pos.x + Math.sin(a) * away, drone.pos.y, drone.pos.z - Math.cos(a) * away);
        p.y = ground(p) ?? drone.home.y;
        const up = Math.atan2(drone.pos.y - p.y - TALL, away) * 180 / Math.PI;
        all.push({ p, cost: p.y + 0.08 * away + 1.5 * Math.abs(side) + 0.5 * Math.max(0, up - 32) }); // nobody likes to look straight up
      }
      let best = all[0].p, least = Infinity;
      for (const { p, cost } of all.sort((a, b) => a.cost - b.cost).slice(0, 16)) { // and of these one that is open to all sides, and where one sees it
        const eye = _v.copy(p).setY(p.y + TALL), l = eye.distanceTo(drone.pos);
        let open = 0;
        for (let k = 0; k < 6; k++) open += Math.min(40, free(eye, _w.set(Math.sin(k * Math.PI / 3), 0.05, Math.cos(k * Math.PI / 3)).normalize(), 40)) / 6;
        const real = cost + 0.35 * (40 - open) + (free(eye, UP, 40) < 40 ? 12 : 0) + (free(eye, _w.copy(drone.pos).sub(eye).divideScalar(l), l) < l - 0.5 ? 12 : 0);
        if (real < least) [best, least] = [p, real];
      }
      this.stand(best);
      this.#face(-Math.atan2(drone.pos.x - best.x, best.z - drone.pos.z));
    } else {
      const want = _v.copy(drone.pos).addScaledVector(fresh ? ahead : _w.set(-Math.sin(this.#turn + this.#ahead), 0, -Math.cos(this.#turn + this.#ahead)), -1.05 * HUGE);
      want.y += 0.32 * HUGE;
      if (fresh || at.distanceTo(want) > 4 * HUGE) at.copy(want); else at.lerp(want, 1 - Math.exp(-dt / 0.3));
      if (fresh) this.#face(-drone.yaw);
    }
  }

  /** The middle of the scene was moved. m: how. */
  moved(m) { this.at.applyMatrix4(m); }

  /** From the room into the scene: a spot, a direction, how something is turned. */
  place(p, out = new Vector3()) { return out.copy(p).sub(this.#zero).multiplyScalar(this.big).applyQuaternion(this.around).add(this.at); }
  way(d, out = new Vector3()) { return out.copy(d).applyQuaternion(this.around); }
  turned(q, out = new Quaternion()) { return out.copy(this.around).multiply(q); }

  /** A spot straight ahead of where one sits, in the room: so far away, so many degrees down and to the right. */
  ahead(far, down = 0, right = 0, out = new Vector3()) {
    const a = this.#ahead - right * Math.PI / 180, d = down * Math.PI / 180;
    return out.set(-Math.sin(a) * Math.cos(d), -Math.sin(d), -Math.cos(a) * Math.cos(d)).multiplyScalar(far).add(this.#zero);
  }
}
