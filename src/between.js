// Where the screen in the hands sits: in the middle between them, or on the only one there is. When that changes, because they move apart or a controller is out of sight for a moment, it glides over
// instead of jumping by a foot. The hands themselves it follows at once.
import { Vector3 } from 'three';

const GLIDE = 0.08, NEAR = 0.58, FAR = 0.66; // seconds, and meters: closer than that they hold it together, and until they are that far apart
const _at = new Vector3(), _along = new Vector3();

export class Between {
  at = new Vector3();
  along = new Vector3(1, 0, 0); // which way its lower edge runs
  #by = '';
  #off = new Vector3(); // how far it is still away from where it belongs
  #bent = new Vector3();

  /** Once per picture. left, right: { there, p }, side: to the right, as the head sees it. Gives whether there is a hand at all. */
  tick(left, right, side, dt = 0.011) {
    const both = left.there && right.there && left.p.distanceTo(right.p) < (this.#by === 'both' ? FAR : NEAR), by = both ? 'both' : left.there ? 'left' : right.there ? 'right' : '';
    if (!by) { this.#by = by; return false; }
    if (both) { _at.addVectors(left.p, right.p).multiplyScalar(0.5); _along.subVectors(right.p, left.p).normalize(); } else { _at.copy(by === 'left' ? left.p : right.p); _along.copy(side); }
    if (by !== this.#by) { if (this.#by) { this.#off.subVectors(this.at, _at); this.#bent.subVectors(this.along, _along); } else { this.#off.set(0, 0, 0); this.#bent.set(0, 0, 0); } this.#by = by; }
    const k = Math.exp(-dt / GLIDE);
    this.at.copy(_at).add(this.#off.multiplyScalar(k));
    this.along.copy(_along).add(this.#bent.multiplyScalar(k)).normalize();
    return true;
  }
}
