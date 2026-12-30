// The houses around the one that gets smashed. From close by Google's look like photos that melted, so ours stand there, too: only what one sees of them (front.js), without rooms and without physics.
// As soon as something hits one, the whole house takes its place, and nobody sees the difference (wreck.js).
import { Blocks, PAD0, SITES, slot } from './blocks.js';

export class Street {
  #houses = new Map(); // id -> { first, n, slot, on }

  /** The same boxes and surfaces as for what breaks, but with numbers of their own, that never change. */
  constructor(light, skins, chances, gap) { this.blocks = new Blocks(light, skins, chances, gap); }

  get size() { return this.#houses.size; }
  /** How many pieces are drawn. */
  get pieces() { let n = 0; for (const h of this.#houses.values()) if (h.on) n += h.n; return n; }

  /** Where so many pieces find a place next to each other, or -1. The first two are left out, as with everything else. */
  #room(n) {
    let at = 2;
    for (const h of [...this.#houses.values()].sort((a, b) => a.first - b.first)) { if (h.first - at >= n) break; at = h.first + h.n; }
    return at + n <= PAD0 ? at : -1;
  }

  /** Puts one there. look: what cook-worker.js made of it, sixteen numbers per piece. [x, y, z]: where its floor is, turn: how it is turned, paint: see hues.js. False if there is no more room. */
  put(id, look, [x, y, z], turn, paint = -1) {
    const n = look.length / 16, first = this.#room(n), taken = new Set([...this.#houses.values()].map((h) => h.slot)), at = Array.from({ length: SITES }, (_, i) => i).find((i) => !taken.has(i));
    if (first < 0 || at === undefined) return false;
    const { blocks } = this, L = blocks.look.image.data, B = blocks.newer.image.data, u = blocks.uniforms, c = Math.cos(turn), s = Math.sin(turn), qy = Math.sin(turn / 2), qw = Math.cos(turn / 2);
    L.set(look, 16 * first);
    for (let i = 0; i < n; i++) {
      const o = 16 * i, p = 8 * (first + i), a = look[o + 4], b = look[o + 6], [e, f, g, h] = [look[o + 8], look[o + 9], look[o + 10], look[o + 11]];
      L[16 * (first + i) + 12] = look[o + 12] + slot(at);
      B[p] = x + a * c + b * s; B[p + 1] = y + look[o + 5]; B[p + 2] = z - a * s + b * c; B[p + 3] = 0;
      B[p + 4] = qw * e + qy * g; B[p + 5] = qw * f + qy * h; B[p + 6] = qw * g - qy * e; B[p + 7] = qw * h - qy * f; // turned around the upright axis
    }
    blocks.older.image.data.set(B.subarray(8 * first, 8 * (first + n)), 8 * first);
    u.sites.value[at].set(x, y, z, turn);
    u.births.value[at].set(-99, 0);
    u.paints.value[at] = paint;
    blocks.look.needsUpdate = blocks.older.needsUpdate = blocks.newer.needsUpdate = true;
    this.#houses.set(id, { first, n, slot: at, on: true });
    blocks.add(first, n);
    return true;
  }

  /** Is this one drawn? */
  show(id, on) { const h = this.#houses.get(id); if (!h || h.on === on) return; h.on = on; if (on) this.blocks.add(h.first, h.n); else this.blocks.drop(h.first, h.n); }

  drop(id) { const h = this.#houses.get(id); if (!h) return; if (h.on) this.blocks.drop(h.first, h.n); this.#houses.delete(id); }

  clear() { this.#houses.clear(); this.blocks.clear(); }

  /** eye: where one looks from, in the frame, clock: in seconds. */
  tick(eye, clock) { const u = this.blocks.uniforms; u.eyeAt.value.copy(eye); u.clock.value = clock; }
}
