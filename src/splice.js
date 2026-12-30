// One call on the radio out of pieces of other sentences, so that nobody hears where they meet: two pieces in the middle of a phrase go over into each other where their waves fit, instead of both going quiet for a moment (that hole was a tick, and three of them
// in a row were a robot), all of them are as loud as each other, and nothing bangs at once when the key goes down. Only numbers here.
const EDGE = 0.03, OVER = 0.016, FIT = 0.007, SOFT = 0.02, OUT = 0.03; // seconds: so much around a piece is looked at, how long two pieces overlap, how far they may be moved for it, how the first word comes, how the last one goes
export { EDGE };
/** How long it is quiet after a piece, after a comma, and after a sentence. */
export const FLOW = [0, 0.11, 0.26];

const loud = (x, a, b) => { let s = 0; a = Math.max(0, a); b = Math.min(x.length, b); for (let i = a; i < b; i++) s += x[i] * x[i]; return Math.sqrt(s / Math.max(1, b - a)); };
const rise = (f) => 0.5 - 0.5 * Math.cos(Math.PI * Math.max(0, Math.min(1, f)));

/** How far the second one has to be moved so that its wave goes on where the first one is, in samples, and how well that fits (1 = the same). a, b: the middle of where they meet. */
export function fit(x, a, y, b, half, most) {
  let best = 0, at = 0;
  const e = loud(x, a - half, a + half);
  if (e < 1e-4) return [0, 0];
  for (let d = -most; d <= most; d++) {
    if (b + d - half < 0 || b + d + half > y.length) continue;
    let s = 0, m = 0;
    for (let i = -half; i < half; i++) { const v = y[b + d + i]; s += (x[a + i] ?? 0) * v; m += v * v; }
    const c = s / (2 * half * e * Math.sqrt(m / (2 * half)) + 1e-9);
    if (c > best) { best = c; at = d; }
  }
  return [at, best];
}

/** The whole call. parts: [{ x: samples, from, to: where the piece is in it, what lies around it may be used, stop: 0 in the middle of a phrase, 1 a comma, 2 the end }]. Gives { x, said: [[from, to], ...]: where somebody speaks, in seconds }. */
export function splice(parts, rate, flow = FLOW) {
  const n = (s) => Math.round(s * rate), half = n(OVER / 2), most = n(FIT), level = parts.map(({ x, from, to }) => loud(x, from, to)), usual = [...level].sort((a, b) => a - b)[level.length >> 1] || 1;
  const out = new Float32Array(parts.reduce((s, p) => s + p.x.length + n(flow[2]), n(0.1))), said = [], gains = level.map((l) => Math.max(0.67, Math.min(1.5, (usual / (l || usual)) ** 0.7))); // never all the way: somebody who speaks is not a machine
  let at = 0, end = 0, start = 0; // where the next one goes, and how far it is written
  parts.forEach(({ x, from, to, stop }, k) => {
    const g = gains[k], joined = k > 0 && parts[k - 1].stop === 0, meets = k + 1 < parts.length && stop === 0;
    let a = joined ? from - half : Math.max(0, from - n(SOFT)), b = meets ? Math.min(x.length, to + half) : Math.min(x.length, to + n(OUT));
    if (joined) { // find the place where it fits, then go over
      const before = parts[k - 1], [d, how] = fit(before.x, before.to, x, from, half, most);
      a = Math.max(0, a + d);
      const w = Math.min(2 * half, end - at + 2 * half, b - a), to0 = at - half;
      for (let i = 0; i < b - a; i++) {
        const f = i / w, up = f >= 1 ? 1 : how > 0.45 ? rise(f) : Math.sin(Math.PI / 2 * f), down = f >= 1 ? 0 : how > 0.45 ? 1 - rise(f) : Math.cos(Math.PI / 2 * f), j = to0 + i; // waves that fit add up, others only their power does
        if (j < 0) continue;
        out[j] = (j < end ? out[j] * down : 0) + x[a + i] * g * up;
      }
      at = to0 + (b - a) - (meets ? half : 0);
      end = to0 + (b - a);
    } else {
      const lead = from - a;
      if (k) at = Math.max(end, at + n(flow[parts[k - 1].stop]) - lead);
      start = at + lead;
      const ramp = Math.max(lead, n(0.006)); // even when there is nothing before the first word it never begins at once
      for (let i = 0; i < b - a; i++) out[at + i] += x[a + i] * g * rise((i + 1) / ramp);
      at += b - a - (meets ? half : 0);
      end = at + (meets ? half : 0);
    }
    if (!meets) { // it goes away softly
      const tail = b - Math.min(b, to), ramp = Math.max(tail, n(0.009));
      for (let i = 0; i < ramp; i++) out[end - 1 - i] *= rise((i + 1) / ramp);
      said.push([start / rate, (end - tail) / rate]);
      at = end - tail;
    }
  });
  return { x: hush(out.subarray(0, end), rate), said };
}

/** Takes the bang out of the first moment: a P or a T right after the key goes down is no louder than the voice that comes after it. In place. */
export function hush(x, rate, most = 1.2, long = 0.055) {
  const w = Math.max(1, Math.round(rate * 0.002)), n = Math.min(Math.floor(x.length / w), Math.round(0.4 / 0.002)), e = Array.from({ length: n }, (_, k) => loud(x, k * w, (k + 1) * w)), voice = loud(x, Math.round(0.06 * rate), Math.min(x.length, Math.round(0.4 * rate))), m = Math.round(long / 0.002);
  const begun = Math.max(0, e.findIndex((v) => v > 0.15 * voice)), g = e.map((v, k) => { const f = (k - begun) / m, top = voice * (most + (f > 0 ? 2.2 * f * f : 0)); return f < 1 && v > top ? top / v : 1; }), s = g.map((_, k) => Math.min(g[k], g[k - 1] ?? 1, g[k + 1] ?? 1));
  for (let i = 0; i < n * w; i++) { const p = (i + 0.5) / w - 0.5, k = Math.max(0, Math.floor(p)), f = Math.max(0, p - k); x[i] *= s[k] * (1 - f) + (s[k + 1] ?? 1) * f; }
  return x;
}
