// The signs and the traffic lights that belong to the roads. Everybody in the traffic obeys them already (drivers.js); here is where they stand, so what one sees is what the drivers see.
// Numbers in, numbers out, in the frame of the net: x to the east, y up, z to the south.
import { Drivers } from './drivers.js';

const BESIDE = 1.5; // meters from the edge of the road to a post
const sound = (v) => Number.isFinite(v);

/** One list for all of them: [what it is (props.js), x, y, z, which way it looks in degrees from north, a name that stays the same when the net is made anew, the number of its light or -1, its phase]. */
export function posts(net) {
  const { flip, edges } = net, out = [], put = (kind, [x, y, z], [dx, dz], name, light = -1, phase = 0) => { if (sound(x) && sound(z)) out.push([kind, x * flip, sound(y) ? y : NaN, z, Math.round((Math.atan2(-dx * flip, dz) * 180 / Math.PI + 360) % 360), name, light, phase]); }; // it looks at those who come toward it
  /** A spot of a lane, so many meters to the right of it, and which way it runs there. */
  const beside = (t, i, off) => { const a = Math.max(0, Math.min(t.n - 2, i)), dx = t.x[a + 1] - t.x[a], dz = t.z[a + 1] - t.z[a], l = Math.hypot(dx, dz) || 1, k = Math.min(t.n - 1, i); return [[t.x[k] - dz / l * off, t.y?.[k], t.z[k] + dx / l * off], [dx / l, dz / l]]; };
  const poles = [];
  for (const e of edges) {
    if (e.round || !e.next.length || e.len < 9 || e.link.spans.some((s) => s.tunnel)) continue;
    const t = e.lanes.at(-1), { light, free } = e.to, off = e.wide / 2 + BESIDE, [spot, way] = beside(t, Math.max(1, Math.round(e.stop / t.step)), off);
    if (light) {
      if (flip < 0) continue; // where one drives on the left they look different
      // over the far side of the junction: beside the road that goes on there, or beyond its middle where none does
      const on = e.lanes.flatMap((q) => q.next).find((c) => c.turn === 0)?.to.edge, far = on && beside(on.lanes.at(-1), 1, on.wide / 2 + BESIDE + 0.3), ahead = ([x, , z]) => (x - spot[0]) * way[0] + (z - spot[2]) * way[1];
      let at = far && ahead(far[0]) > 7 && ahead(far[0]) < 48 ? far[0] : null;
      if (!at) { const c = Math.max(6, Math.min(20, (e.to.at[0] - spot[0]) * way[0] + (e.to.at[1] - spot[2]) * way[1])); at = [spot[0] + way[0] * 2 * c, spot[1], spot[2] + way[1] * 2 * c]; }
      while (poles.some((p) => Math.hypot(p[0] - at[0], p[2] - at[2]) < 1.3)) at = [at[0] - 1.5 * way[1], at[1], at[2] + 1.5 * way[0]]; // on some corners there are two, side by side
      poles.push(at);
      put(e.n > 2 ? 'signal2' : 'signal', at, way, `l:${e.key}`, light.id, e.phase);
    } else if (e.waits && !free) put(e.sign === 'give_way' || e.ramp || e.next.some((f) => f.round) ? 'yield' : 'stop', spot, way, `s:${e.key}`);
  }
  return out;
}

/** What all lights show right now, two bits for each phase: 0 red, 1 yellow, 2 green, 3 the arrow to the left. */
export const shown = (net) => Uint8Array.from(net.lights, (l) => [0, 1].reduce((n, p) => n | (l.on === p && l.state === 3 ? 3 : Drivers.shows(l, p)) << (2 * p), 0));
