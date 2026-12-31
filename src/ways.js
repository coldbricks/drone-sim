// The quickest way through the streets to a place where something happened, for those who have to get there. Only numbers, see net() in roads.js.
const bend = (a, b) => Math.abs(Math.atan2(Math.sin(b - a), Math.cos(b - a)));
const tunnel = (e) => e.link.spans.some((p) => p.tunnel);
/** Nobody gets through there: something lies on every lane. */
export const closed = (e) => e.lanes.every((t) => t.walls);

/** Where somebody stops who comes to a spot beside a road: { t: the lane, s: how far along it its front is }, or null when there is no road close by. want: so many meters from there, long: how long it is, taken: { t, s, long }, where others stop: whoever drives past them needs some room to pull in. */
export function stop(net, x, z, { want = 20, long = 8, taken = [], most = 320 } = {}) {
  let best = null, low = Infinity;
  for (const e of net.edges) {
    if (e.trap || e.round || tunnel(e)) continue;
    const t = e.lanes.at(-1), first = Math.min(long + 8, 0.6 * t.len), last = Math.min(e.stop, t.len) - 7, dear = (e.rank > 7.4 ? 70 : 0) + (e.ramp ? 40 : 0); // on a freeway only when there is nothing else
    for (let i = Math.ceil(first / t.step); i < t.n && i * t.step <= last; i++) {
      const s = i * t.step, d = Math.hypot(t.x[i] * net.flip - x, t.z[i] - z);
      if (t.walls?.some((w) => w < s + 6)) break; // it does not get any farther on that one
      if (d > most) continue;
      const bad = Math.abs(d - want) + dear;
      if (bad < low && !taken.some((o) => o.t === t && s - long < o.s + 12 && o.s - o.long < s + 4)) { low = bad; best = { t, s }; }
    }
  }
  return best;
}

/** How to get to a road from everywhere around: road -> { secs, far: in meters, next: which one comes after it, or null }. Worked out backwards from there. */
export function ways(goal, reach = 2600) {
  const all = new Map([[goal, { secs: 0, far: 0, next: null }]]), open = new Set([goal]);
  while (open.size) { // some hundred roads, so nothing clever
    let e = null;
    for (const o of open) if (!e || all.get(o).secs < all.get(e).secs) e = o;
    open.delete(e);
    const m = all.get(e);
    if (m.far > reach) continue;
    for (const p of e.prev) {
      if (p.trap || closed(p)) continue;
      const turn = bend(p.wayOut, e.wayIn), secs = m.secs + p.len / p.limit + (turn > 1.95 ? 45 : 5 * turn), had = all.get(p);
      if (had && had.secs <= secs) continue;
      all.set(p, { secs, far: m.far + p.len, next: e });
      open.add(p);
    }
  }
  return all;
}
