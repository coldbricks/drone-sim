// Somebody's own voice for the radio: finds the lines in a recording, makes them sound like they come over an AM radio, and lets a very quiet control room be heard behind them. Only numbers here, no browser, so all of it can be tested.
export const RATE = 24000;
const dB = (v) => 10 ** (v / 20);

// ------------------------------------------------- filters (the well-known ones of Robert Bristow-Johnson)

function shape(kind, f, q, rate, db = 0) {
  const w = 2 * Math.PI * f / rate, c = Math.cos(w), al = Math.sin(w) / (2 * q), a = 10 ** (db / 40), a0 = kind === 'peak' ? 1 + al / a : 1 + al;
  const b = kind === 'peak' ? [1 + al * a, -2 * c, 1 - al * a] : kind === 'high' ? [(1 + c) / 2, -1 - c, (1 + c) / 2] : [(1 - c) / 2, 1 - c, (1 - c) / 2];
  return [...b.map((v) => v / a0), -2 * c / a0, (kind === 'peak' ? 1 - al / a : 1 - al) / a0];
}

/** Runs x through filters, in place. */
export function run(x, ...filters) {
  for (const [b0, b1, b2, a1, a2] of filters) {
    let p = 0, q = 0;
    for (let i = 0; i < x.length; i++) { const v = x[i], y = b0 * v + p; p = b1 * v - a1 * y + q; q = b2 * v - a2 * y; x[i] = y; }
  }
  return x;
}
const STEEP = [0.5412, 1.3066]; // two in a row: 24 dB per octave
export const high = (f, rate) => STEEP.map((q) => shape('high', f, q, rate)), low = (f, rate) => STEEP.map((q) => shape('low', f, q, rate)), peak = (f, db, rate, q = 0.9) => [shape('peak', f, q, rate, db)];

// ------------------------------------------------- the noise of the microphone

const FFT = 512, HOP = 128, WIN = Float32Array.from({ length: FFT }, (_, i) => Math.sqrt(0.5 - 0.5 * Math.cos(2 * Math.PI * i / FFT))), COS = Float64Array.from({ length: FFT / 2 }, (_, i) => Math.cos(2 * Math.PI * i / FFT)), SIN = Float64Array.from({ length: FFT / 2 }, (_, i) => Math.sin(2 * Math.PI * i / FFT));
/** In place, back: the other way around (without dividing). */
function fft(re, im, back = false) {
  for (let i = 1, j = 0; i < FFT; i++) { let bit = FFT >> 1; for (; j & bit; bit >>= 1) j ^= bit; j ^= bit; if (i < j) { [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]]; } }
  for (let n = 2; n <= FFT; n <<= 1) for (let i = 0, h = n >> 1, s = FFT / n; i < FFT; i += n) for (let k = 0; k < h; k++) { const c = COS[k * s], d = back ? SIN[k * s] : -SIN[k * s], a = i + k, b = a + h, x = re[b] * c - im[b] * d, y = re[b] * d + im[b] * c; re[b] = re[a] - x; im[b] = im[a] - y; re[a] += x; im[a] += y; }
}
const frame = (x, at, re, im) => { for (let i = 0; i < FFT; i++) re[i] = (x[at + i] ?? 0) * WIN[i]; im.fill(0); fft(re, im); };

/** How the noise sounds: how much of it there is at every frequency. x: a piece in which nobody speaks, or with part: any piece, and the quietest part of the time counts at every frequency. */
export function noiseOf(x, part = null) {
  const n = Math.max(1, Math.floor((x.length - FFT) / HOP) + 1), M = FFT / 2 + 1, all = new Float32Array(n * M), re = new Float64Array(FFT), im = new Float64Array(FFT), out = new Float32Array(M);
  for (let k = 0; k < n; k++) { frame(x, k * HOP, re, im); for (let i = 0; i < M; i++) all[k * M + i] = re[i] ** 2 + im[i] ** 2; }
  for (let i = 0; i < M; i++) { const l = Float32Array.from({ length: n }, (_, k) => all[k * M + i]); if (part === null) out[i] = l.reduce((s, v) => s + v, 0) / n; else { l.sort(); out[i] = l[Math.floor(n * part)] * 2.6; } }
  return out.map((_, i) => { let s = 0, m = 0; for (let k = Math.max(0, i - 2); k <= Math.min(M - 1, i + 2); k++) { s += out[k]; m++; } return s / m; });
}

/** Takes the noise out of a recording. A little of it stays, evenly, or what is left would chirp. */
export function clean(x, noise, { much = 2.2, left = 0.09 } = {}) {
  const M = FFT / 2 + 1, n = x.length, out = new Float32Array(n + FFT), re = new Float64Array(FFT), im = new Float64Array(FFT), was = new Float32Array(M).fill(left), g = new Float32Array(M), pad = new Float32Array(n + 2 * FFT), sum = new Float32Array(n + 2 * FFT);
  pad.set(x, FFT);
  const res = new Float32Array(n + 2 * FFT);
  for (let at = 0; at + FFT <= pad.length; at += HOP) {
    frame(pad, at, re, im);
    for (let i = 0; i < M; i++) { const p = re[i] ** 2 + im[i] ** 2, k = Math.max(0, 1 - much * noise[i] / (p + 1e-12)); g[i] = Math.max(left, k > was[i] ? 0.35 * was[i] + 0.65 * k : 0.72 * was[i] + 0.28 * k); }
    was.set(g);
    for (let i = 0; i < M; i++) { const a = (g[Math.max(0, i - 1)] + 2 * g[i] + g[Math.min(M - 1, i + 1)]) / 4; re[i] *= a; im[i] *= a; if (i && i < FFT / 2) { re[FFT - i] *= a; im[FFT - i] *= a; } }
    fft(re, im, true);
    for (let i = 0; i < FFT; i++) { res[at + i] += re[i] / FFT * WIN[i]; sum[at + i] += WIN[i] ** 2; }
  }
  for (let i = 0; i < n; i++) out[i] = res[FFT + i] / (sum[FFT + i] || 1);
  return out.slice(0, n);
}

/** How loud it is around every sample: the root of the mean square over so many samples. */
function around(x, n) {
  const out = new Float32Array(x.length), h = n >> 1;
  let sum = 0;
  for (let i = 0; i < Math.min(h, x.length); i++) sum += x[i] ** 2;
  for (let i = 0; i < x.length; i++) { if (i + h < x.length) sum += x[i + h] ** 2; if (i - h - 1 >= 0) sum -= x[i - h - 1] ** 2; out[i] = Math.sqrt(Math.max(0, sum) / n); }
  return out;
}
/** The value that so many of a hundred stay below, loudness only. Counted, not sorted: this runs while somebody flies. */
function top(x, part = 0.995) {
  let most = 0;
  for (let i = 0; i < x.length; i++) { const v = Math.abs(x[i]); if (v > most) most = v; }
  if (part >= 1 || !most) return most || 1;
  const n = 2048, many = new Uint32Array(n + 1), k = n / most;
  for (let i = 0; i < x.length; i++) many[Math.floor(Math.abs(x[i]) * k)]++;
  let left = x.length * part, i = 0;
  while (i < n && (left -= many[i]) > 0) i++;
  return (i + 1) / k || 1;
}

/** A voice as it comes out of an AM radio: consonants up, everything below 300 and above 3,200 Hz gone, squashed until quiet and loud are nearly the same, and a bit of a tube. Made by ear for a low voice, December 2026. */
export function radio(from, rate) {
  const x = run(Float32Array.from(from), ...peak(2100, 10, rate), ...high(300, rate), ...low(3200, rate)), m = 1 / top(x, 1);
  for (let i = 0; i < x.length; i++) x[i] *= m;
  const loud = around(x, Math.round(rate * 0.05)), voice = top(loud, 0.8);
  let open = 0;
  for (let i = 0; i < x.length; i++) { // between the words it closes, or the next step would pull up the noise that is there
    const want = Math.min(1, (loud[i] / (0.16 * voice)) ** 1.6);
    open += (want - open) * (want > open ? 0.02 : 0.0012);
    x[i] *= open / (loud[i] + 0.12 * voice) ** 0.7;
  }
  const g = 1.05 / top(x);
  for (let i = 0; i < x.length; i++) x[i] = Math.tanh(x[i] * g) * 0.66;
  return x;
}

/** Did this go through a radio already, in some other program? Then nothing is left of the chest. */
export function wet(x, rate) {
  const all = (y) => y.reduce((s, v) => s + v * v, 0), whole = all(run(Float32Array.from(x), ...high(60, rate))), chest = all(run(Float32Array.from(x), ...high(60, rate), ...low(230, rate))); // a voice has 13 to 40 percent of it down there, a radio leaves 1 to 4
  return chest / whole < 0.055;
}

// ------------------------------------------------- finding the lines in a recording

/** Where somebody speaks: [[from, to], ...] in samples. gap: so long it may be quiet inside of a line, least: shorter than that is a click, both in seconds. */
export function parts(from, rate, { gap = 0.3, least = 0.08 } = {}) {
  const x = run(Float32Array.from(from), ...high(110, rate)), hop = Math.round(rate / 100), n = Math.floor(x.length / hop), level = new Float32Array(n);
  for (let i = 0; i < n; i++) { let s = 0; for (let k = i * hop; k < (i + 1) * hop; k++) s += x[k] ** 2; level[i] = 10 * Math.log10(s / hop + 1e-12); }
  const sorted = Float32Array.from(level).sort(), floor = sorted[Math.floor(n * 0.12)] ?? -120, loud = sorted[Math.floor(n * 0.96)] ?? -120;
  if (!(loud - floor > 9)) return []; // nobody says anything
  const on = floor + Math.max(7, (loud - floor) * 0.42), off = floor + Math.max(4, (loud - floor) * 0.24), out = [];
  for (let i = 0; i < n; i++) {
    if (level[i] < on) continue;
    let a = i, b = i;
    while (a > 0 && level[a - 1] > off) a--;
    while (b + 1 < n && level[b + 1] > off) b++;
    const last = out.at(-1);
    if (last && (a - last[1]) / 100 < gap) last[1] = b + 1; else out.push([a, b + 1]);
    i = b;
  }
  const lead = Math.round(0.035 * rate), tail = Math.round(0.07 * rate); // soft beginnings and ends are quieter than the threshold
  return out.filter(([a, b]) => (b - a) / 100 >= least).map(([a, b]) => [Math.max(0, a * hop - lead), Math.min(x.length, b * hop + tail)]);
}

/** One line out of a recording, without what is before and after it, starting and ending softly. */
export function snip(x, rate, [a, b]) {
  const out = x.slice(a, b), n = Math.round(rate * 0.008), m = Math.round(rate * 0.025);
  for (let i = 0; i < Math.min(n, out.length); i++) out[i] *= i / n;
  for (let i = 0; i < Math.min(m, out.length); i++) out[out.length - 1 - i] *= i / m;
  return out;
}

/** Only the line itself: a breath before it and a click after it are left out. */
export function tight(x, rate) {
  const all = parts(x, rate, { gap: 0.16 });
  if (!all.length) return x;
  const strong = all.map(([a, b]) => { let s = 0; for (let i = a; i < b; i++) s += x[i] ** 2; return s; }), high1 = all.map(([a, b]) => top(x.subarray(a, b), 0.98)), main = strong.indexOf(Math.max(...strong)), near = (i, j) => (all[j][0] - all[i][1]) / rate < 0.32;
  let i = main, j = main;
  while (i > 0 && near(i - 1, i) && high1[i - 1] > 0.16 * high1[main]) i--;
  while (j + 1 < all.length && near(j, j + 1) && high1[j + 1] > 0.16 * high1[main]) j++;
  return snip(x, rate, [all[i][0], all[j][1]]);
}

const syllables = (text) => text.toUpperCase().replace(/[^A-Z' -]/g, ' ').split(/[\s-]+/).reduce((n, w) => n + (w ? Math.max(1, (w.replace(/([^L])E(D|S)?$/, '$1').match(/[AEIOUY]+/g) ?? []).length) : 0), 0);

const WORDS = { 1: 'one', 2: 'two', 3: 'three', 4: 'four', 5: 'five', 6: 'six', 7: 'seven', 8: 'eight', 9: 'nine', 0: 'zero', 10: 'ten', 11: 'eleven', 12: 'twelve', to: 'two', too: 'two', for: 'four', ate: 'eight', won: 'one', niner: 'nine', oh: 'zero' };
/** Words so that they can be compared, however somebody writes them: 5,000 or five thousand, 737 or seven thirty-seven. */
export function plainly(text) {
  return text.toLowerCase().replace(/(\d),(\d)/g, '$1$2').replace(/\b(\d)000\b/g, '$1 thousand').replace(/\b(\d)00\b/g, '$1 hundred').replace(/\br-?nav\b/g, 'are nav').replace(/thirty/g, '3').replace(/seventy/g, '7').replace(/twenty/g, '2')
    .replace(/[^a-z0-9 ]+/g, ' ').split(/\s+/).filter(Boolean).flatMap((w) => (WORDS[w] ? [WORDS[w]] : /^\d+$/.test(w) ? [...w].map((d) => WORDS[d]) : [w])).join('');
}
/** How much two words have in common, 0 to 1: one less for every letter that has to change. */
export function alike(a, b) {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) { const next = [i]; for (let j = 1; j <= b.length; j++) next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] !== b[j - 1])); row = next; }
  return 1 - row[b.length] / Math.max(a.length, b.length, 1);
}

/** One long recording of the whole list, read in order: which part of it is which line. found: from parts(), lines: [{ read }]. Somebody coughs, says a line twice, pauses inside of one or leaves one out, so the cheapest way through both lists is looked for.
 *  heard: what a listener (tools/hear.py) understood in every part, if there is one. Without it only the length of the lines counts.
 *  Gives for every line { from, to, sure }, or null if it was left out. sure: 1 is as expected, 0 is anybody's guess. */
export function match(found, lines, rate, heard = null) {
  const says = heard && lines.map((l) => (l.key === null ? null : plainly(l.read))), text = heard?.map(plainly), same = (i, j, k) => { const t = text.slice(j, k + 1).join(''); return says[i] === null ? Math.max(0.72, alike(plainly(lines[i].read), t)) : alike(says[i], t); }; // where one may say anything, anything is fine
  const again = (i, j, k) => (says[i] !== null && k + 1 < found.length && same(i, k + 1, k + 1) > same(i, j, k) - 0.1 ? 0.5 : 0); // whoever says it twice was not happy with the first one
  const N = lines.length, S = found.length, want = lines.map((l) => 0.17 * syllables(l.read) + 0.16 + 0.3 * (l.read.match(/[.?,!]+ /g) ?? []).length), long = (j, k) => (found[k][1] - found[j][0]) / rate - 0.1, gap = (j) => (found[j + 1][0] - found[j][1]) / rate + 0.1;
  const meant = heard && text.map((t) => says.reduce((m, s) => (s === null ? m : Math.max(m, alike(s, t))), 0)), other = (i, j, k) => (j === k && says[i] !== null ? 8 * Math.max(0, meant[j] - same(i, j, k) - 0.1) : 0); // it sounds much more like another line
  let tempo = 1, best = null;
  for (let round = 0; round < 3; round++) {
    // two layers: the last line was read, or it was left out. Leaving out the first one costs more than going on with it, or a file with half of the list would be spread over all of it
    const W = S + 1, cost = new Float64Array(2 * (N + 1) * W).fill(Infinity), from = new Array(2 * (N + 1) * W).fill(null), key = (g, i, j) => (g * (N + 1) + i) * W + j, put = (k, c, back) => { if (c < cost[k]) { cost[k] = c; from[k] = back; } };
    cost[0] = 0;
    for (let i = 0; i <= N; i++) for (let j = 0; j <= S; j++) for (const g of [1, 0]) {
      const c = cost[key(g, i, j)];
      if (c === Infinity) continue;
      if (j < S) put(key(g, i, j + 1), c + (heard ? 1.7 : 1.1) + Math.min(0.9, long(j, j) * 0.6), [g, i, j, false]); // that was not a line
      if (i < N) put(key(1, i + 1, j), c + (g ? 0.35 : 2.6) * (says && says[i] === null ? 0.4 : 1), [g, i, j, false]); // this one was left out
      if (i < N) for (let k = j, pause = 0; k < Math.min(S, j + 5); k++) {
        if (k > j) pause += 0.5 + 3 * Math.max(0, gap(k - 1) - 0.45); // a pause inside of a line
        put(key(0, i + 1, k + 1), c + (heard ? 0.5 : 2.2) * (says && says[i] === null ? 0.2 : 1) * Math.log(Math.max(0.05, long(j, k)) / (want[i] * tempo)) ** 2 + pause + (heard ? 7 * (1 - same(i, j, k)) + again(i, j, k) + other(i, j, k) : 0), [g, i, j, true]);
      }
    }
    best = new Array(N).fill(null);
    for (let i = N, j = S, g = cost[key(1, N, S)] < cost[key(0, N, S)] ? 1 : 0; i || j;) { const [h, a, b, is] = from[key(g, i, j)]; if (is) best[a] = { from: found[b][0], to: found[j - 1][1], sure: heard ? same(a, b, j - 1) : 1 / (1 + 3 * Math.log(Math.max(0.05, long(b, j - 1)) / (want[a] * tempo)) ** 2 + (j - 1 - b) * 0.25) }; g = h; i = a; j = b; }
    const ratio = best.flatMap((x, i) => (x ? [((x.to - x.from) / rate - 0.1) / want[i]] : [])).sort((a, b) => a - b);
    if (ratio.length) tempo = Math.max(0.5, Math.min(2.2, ratio[ratio.length >> 1])); // how fast this one talks
  }
  return best;
}

// ------------------------------------------------- the room behind the voice

/** Numbers that are always the same for the same seed. */
export function dice(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

/** Hiss as a receiver makes it. */
export function hiss(seconds, rate, seed = 7) { const r = dice(seed), x = new Float32Array(Math.round(seconds * rate)); for (let i = 0; i < x.length; i++) x[i] = r() + r() + r() - 1.5; run(x, ...high(500, rate), ...low(3800, rate)); const g = 1 / Math.sqrt(x.reduce((s, v) => s + v * v, 0) / x.length); for (let i = 0; i < x.length; i++) x[i] *= g; return x; }

/** What is behind a pilot: air that goes by, and something that turns. Loops, and is as loud as hiss(). */
export function cockpit(seconds, rate, seed = 23) {
  const x = hiss(seconds, rate, seed), y = hiss(seconds, rate, seed + 1), n = x.length, end = Math.round(rate * 0.05), turns = Math.round(87 * seconds) / seconds; // a whole number of turns, so that nobody hears where it begins again
  run(x, ...low(900, rate));
  const g = 1 / (Math.sqrt(x.reduce((s, v) => s + v * v, 0) / n) || 1);
  for (let i = 0; i < n; i++) { const w = 2 * Math.PI * turns * i / rate; x[i] = 0.75 * g * x[i] + 0.16 * y[i] + 0.3 * (Math.sin(4 * w) + 0.7 * Math.sin(5 * w + 1) + 0.5 * Math.sin(7 * w + 2)) * (1 + 0.25 * Math.sin(w / 29)); }
  for (let i = 0; i < end; i++) { const f = i / end; x[i] = x[i] * f + x[n - end + i] * (1 - f); }
  return x.slice(0, n - end);
}

/** A tower cab or a radar room, as it gets into the microphone while somebody presses the key: the air conditioning, others who talk to their own airplanes, keys, a strip printer, a line that rings once. The voices are lines somebody has read, lower and higher, dull, over one another and with the echo of the room, so that nobody understands a word. Loops. lines: [samples], loudness 1 = as loud as hiss(). */
export function cab(lines, seconds, rate, seed = 11) {
  const r = dice(seed), n = Math.round(seconds * rate), talk = new Float32Array(n), rest = new Float32Array(n), add = (to, at, v) => { to[((at % n) + n) % n] += v; };
  if (lines.length) for (const [speed, loud, busy] of [[0.86, 1, 0.55], [1.17, 0.7, 0.45], [0.95, 0.5, 0.6]]) for (let t = r() * n; t < n * 1.0;) {
    const x = lines[Math.floor(r() * lines.length)], long = Math.floor(x.length / speed), g = loud * (0.7 + 0.5 * r()) / (top(x, 0.97) || 1);
    for (let i = 0; i < long - 1; i++) { const p = i * speed, k = Math.floor(p), f = p - k; add(talk, Math.floor(t) + i, g * (x[k] * (1 - f) + (x[k + 1] ?? 0) * f)); }
    t += long + (r() < busy ? 0.08 : 1.2 + 2.4 * r()) * rate;
  }
  // the echo of the room, four walls that never agree
  const wet = new Float32Array(n);
  for (const [ms, back] of [[31.3, 0.72], [43.7, 0.69], [57.1, 0.66], [73.9, 0.62]]) { const d = Math.round(ms * rate / 1000), y = new Float32Array(n); for (let turn = 0; turn < 2; turn++) for (let i = 0; i < n; i++) y[i] = talk[i] + back * y[(i - d + n) % n]; for (let i = 0; i < n; i++) wet[i] += y[i] * 0.25; }
  run(wet, ...low(950, rate), ...high(260, rate));
  // keys: now and then somebody types
  for (let t = r() * rate; t < n; t += (1.4 + 3.5 * r()) * rate) for (let k = 0, at = t; k < 3 + r() * 8; k++, at += (0.07 + 0.11 * r()) * rate) { const loud = 0.5 + 0.6 * r(); for (let i = 0; i < 0.012 * rate; i++) add(rest, Math.floor(at) + i, loud * (r() * 2 - 1) * Math.exp(-i / (0.0022 * rate))); }
  { const at = Math.floor((0.55 + 0.1 * r()) * n); for (let i = 0; i < 0.9 * rate; i++) { const s = i / rate, line = s % 0.075; add(rest, at + i, 0.3 * (r() * 2 - 1) * (line < 0.045 ? 1 : 0.1) * Math.min(1, s * 20, (0.9 - s) * 20)); } } // a strip printer
  { const at = Math.floor(0.2 * n); for (let i = 0; i < 0.5 * rate; i++) { const s = i / rate; add(rest, at + i, 0.16 * Math.sin(2 * Math.PI * 620 * s) * (s % 0.25 < 0.12 ? 1 : 0) * Math.min(1, (s % 0.25) * 150)); } } // the line to the next room
  run(rest, ...low(2600, rate));
  const air = hiss(seconds, rate, seed + 1), norm = (x) => { const v = Math.sqrt(x.reduce((s, y) => s + y * y, 0) / n) || 1; return 1 / v; }, a = norm(wet), out = new Float32Array(n);
  run(air, ...low(700, rate));
  const c = norm(air), fan = Math.round(rate * 0.03);
  for (let i = 0; i < n; i++) out[i] = (lines.length ? 0.9 * a * wet[i] : 0) + rest[i] * 1.5 + 0.35 * c * air[i];
  for (let i = 0; i < fan; i++) { const f = i / fan; out[i] = out[i] * f + out[n - fan + i] * (1 - f); } // the end goes over into the beginning
  return out.slice(0, n - fan);
}

// ------------------------------------------------- files

/** A WAV file: one channel, 16 bits. */
export function wav(x, rate, through = false) { // through: it went through a radio already, somewhere else
  const b = new DataView(new ArrayBuffer(44 + x.length * 2 + (through ? 10 : 0))), say = (at, s) => [...s].forEach((c, i) => b.setUint8(at + i, c.charCodeAt(0)));
  say(0, 'RIFF'); b.setUint32(4, 36 + x.length * 2 + (through ? 10 : 0), true); say(8, 'WAVEfmt '); b.setUint32(16, 16, true); b.setUint16(20, 1, true); b.setUint16(22, 1, true); b.setUint32(24, rate, true); b.setUint32(28, rate * 2, true); b.setUint16(32, 2, true); b.setUint16(34, 16, true); say(36, 'data'); b.setUint32(40, x.length * 2, true);
  for (let i = 0; i < x.length; i++) b.setInt16(44 + i * 2, Math.round(Math.max(-1, Math.min(1, x[i])) * 32767), true);
  if (through) { const at = 44 + x.length * 2; say(at, 'radi'); b.setUint32(at + 4, 2, true); b.setUint16(at + 8, 1, true); } // a note at the end that every player skips
  return new Uint8Array(b.buffer);
}
/** And back: { x, rate, through }. Only the ones from wav(). */
export function unwav(bytes) {
  const b = new DataView(bytes.buffer ?? bytes, bytes.byteOffset ?? 0, bytes.byteLength), x = new Float32Array(Math.min(b.byteLength - 44, b.getUint32(40, true)) >> 1), end = 44 + x.length * 2;
  if (b.getUint32(0) !== 0x52494646 || b.getUint16(22, true) !== 1 || b.getUint16(34, true) !== 16) throw new Error('not a recording of ours');
  for (let i = 0; i < x.length; i++) x[i] = b.getInt16(44 + i * 2, true) / 32768;
  return { x, rate: b.getUint32(24, true), through: b.byteLength >= end + 8 && b.getUint32(end) === 0x72616469 };
}

/** Evenly loud, before it is kept: the loudest tenth of a second at the same level in every line, so that a line read closer to the microphone does not jump out. */
export function even(x, rate) { const loud = top(around(x, Math.round(rate * 0.05)), 0.9), peakAt = top(x, 1), g = Math.min(dB(-17) / loud, 0.89 / peakAt); return x.map((v) => v * g); }
