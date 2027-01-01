// What hangs in here stays where it is, and after a while there are more than a thousand of them: craters, yards, ruins. Where each one is in the scene is only worked out when it comes in and when the whole frame moves, not at every picture.
import { Group, Matrix4 } from 'three';

export class Still extends Group {
  matrixAutoUpdate = false;
  #moving = new Set();
  #was = new Matrix4(); // where all of it was the last time

  /** This one does move by itself. To be said before it comes in. */
  moves(o) { this.#moving.add(o); return o; }

  add(...list) {
    super.add(...list);
    for (const o of list) {
      if (this.#moving.has(o) || o.parent !== this) continue;
      o.traverse((x) => { x.updateMatrix(); x.matrixAutoUpdate = false; });
      o.updateMatrixWorld(true);
    }
    return this;
  }

  updateMatrixWorld(force) {
    if (force || this.matrixWorldNeedsUpdate) { if (this.parent) this.matrixWorld.multiplyMatrices(this.parent.matrixWorld, this.matrix); else this.matrixWorld.copy(this.matrix); this.matrixWorldNeedsUpdate = false; } // the scene says so every time
    if (this.matrixWorld.equals(this.#was)) { for (const o of this.#moving) if (o.parent === this) o.updateMatrixWorld(true); return; }
    this.#was.copy(this.matrixWorld);
    for (const o of this.children) o.updateMatrixWorld(true);
  }
}
