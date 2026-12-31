// The sirens of police, ambulances and fire engines, worked out here: no recordings. Each one is a loop without a seam. Only numbers, ears.js plays them.
export const RATE = 24000;
const TOP = 7200; // Hz: above that a horn on a car roof gives nothing anymore

/** How high it sounds, turned into a loop. parts: [seconds, from Hz, to Hz, how it gets there: 1 evenly, more: fast at first]. The whole thing ends exactly where it began. rich: how loud its overtones are, [first, second, …]. */
function sweep(parts, rich) {
  const n = Math.round(parts.reduce((s, [t]) => s + t, 0) * RATE), high = new Float32Array(n);
  let i = 0, turns = 0;
  for (const [t, from, to, bend] of parts) for (let k = 0, m = Math.round(t * RATE); k < m && i < n; k++, i++) high[i] = from * (to / from) ** (1 - (1 - k / m) ** bend);
  for (; i < n; i++) high[i] = high[i - 1];
  for (let k = 0; k < n; k++) turns += high[k] / RATE;
  const fix = Math.round(turns) / turns, out = new Float32Array(n); // a whole number of waves, so nothing clicks where it starts over
  for (let k = 0, p = 0; k < n; k++) {
    const f = high[k] * fix;
    p += f / RATE;
    let v = 0;
    for (let h = 0; h < rich.length; h++) { const g = (h + 1) * f; if (g > TOP) break; v += rich[h] * Math.sin(2 * Math.PI * (h + 1) * p) * (0.35 + Math.exp(-(((g - 1500) / 1100) ** 2))); } // the horn likes some notes more than others
    out[k] = v;
  }
  return out;
}

/** The street answers: the same once more, a bit later and duller, from the houses on both sides. */
function street(d, ways = [[0.083, 0.34], [0.171, 0.24], [0.293, 0.17], [0.447, 0.1]]) {
  const n = d.length, out = Float32Array.from(d);
  for (const [t, loud] of ways) { let soft = 0; const late = Math.round(t * RATE); for (let i = -400; i < n; i++) { soft += (d[(((i - late) % n) + n) % n] - soft) * 0.32; if (i >= 0) out[i] += loud * soft; } }
  let most = 0;
  for (const v of out) most = Math.max(most, Math.abs(v));
  return out.map((v) => v / most);
}

const HORN = [1, 0.22, 0.42, 0.12, 0.22, 0.06, 0.12], up = (t) => [t, 640, 1480, 1.7], down = (t) => [t, 1480, 640, 1.35], quick = Array.from({ length: 9 }, () => [[0.15, 760, 1450, 1.2], [0.17, 1450, 760, 1.2]]).flat();
/** What each of them does: a patrol car howls and then hurries, an ambulance howls longer, and a fire engine has a wheel that winds up and coasts down, and a big horn. */
export const LOOPS = {
  police: () => street(sweep([up(1.5), down(2.4), up(1.5), down(2.4), ...quick], HORN)),
  ambulance: () => street(sweep([up(1.9), down(2.9), ...quick.slice(0, 10), up(1.9), down(2.9)], HORN)),
  fire: () => {
    const d = sweep([[3.4, 210, 860, 2.2], [1.1, 860, 880, 1], [5.2, 880, 210, 0.8]], [0.5, 1, 0.55, 0.4, 0.3, 0.2, 0.16, 0.1]), blow = (at, long) => { for (let i = 0, a = Math.round(at * RATE), m = Math.round(long * RATE); i < m; i++) { const t = i / RATE, on = Math.min(1, t / 0.05) * Math.min(1, (long - t) / 0.09); let v = 0; for (const f of [277, 349, 415]) for (let h = 1; h < 12; h++) v += Math.sin(2 * Math.PI * f * h * t + h * h) / h ** 0.8; d[a + i] += 0.2 * on * v; } };
    blow(5.6, 0.5); blow(6.25, 1.15);
    return street(d);
  },
};
