// node tools/planes.mjs FOLDER [name ...] : makes the planes one meets in the sky out of the models named below (web/planes/CREDITS.txt), which lie in that folder as Sketchfab hands them out.
// Of each only what one sees from outside stays. It gets few triangles, one picture of its paint, taken from six sides, and its nose points to -z. Its landing gear and its propellers are parts of their own, so that they can go.
// Needs ffmpeg, and once: npm i --no-save meshoptimizer
import { join } from 'node:path';
import { MeshoptSimplifier } from 'meshoptimizer';
import { box, colorAt, ff, load, look, pack, pictures, twins } from './mesh.js';

const legs = (n, x, y, z) => n === 'legs';
/** A leg with two wheels under each wing and one under the nose, as long as a 737 needs them. */
const TWINS = (wheel, leg) => {
  const low = -0.1605;
  for (const s of [-1, 1]) { for (const d of [-0.011, 0.011]) wheel(s * 0.0724 + d, low + 0.0143, -0.004, 0.0143, 0.0106); leg(s * 0.0724, low + 0.0143, -0.108, -0.004, 0.0035); wheel(s * 0.005, low + 0.0088, -0.4, 0.0088, 0.0052); }
  leg(0, low + 0.0088, -0.125, -0.4, 0.0028);
};
// file: where it is in the folder. nose: where it points in there. fine: at most so many triangles. gear, blades, off: which triangles are landing gear, propellers, and what does not belong into the sky. n: name of the surface, x, y, z: the
// middle, with the plane one unit long, its nose at z = -0.5 and up as y. wheels: a 737 in the air has none, so it gets some for the ground. shut: from there to its nose the left side is the right one, mirrored. glass: windows, as outlines from
// the side, [z, y] each. only: names of its parts, where other things stand around it. even: its fin is what is in the middle. dark: glass one could see through. warp: where every spot of it goes, or null, with clean cuts at some z. more: other paints, name -> color at a spot.
const PANES = [[[-0.3692, 0.0026], [-0.3823, 0.0026], [-0.3966, -0.0117], [-0.3962, -0.0123], [-0.3715, -0.0154], [-0.3692, -0.0142]], [[-0.3849, 0.0037], [-0.3962, 0.0051], [-0.4146, -0.008], [-0.4005, -0.0115], [-0.3977, -0.0103]],
  ...Array.from({ length: 17 }, (_, i) => { const z = -0.2792 + 0.0265 * i; return [[z, -0.0145], [z + 0.0008, -0.0154], [z + 0.0067, -0.0154], [z + 0.0075, -0.0145], [z + 0.0075, -0.0066], [z + 0.0067, -0.0057], [z + 0.0008, -0.0057], [z, -0.0066]]; })];
/** Paint without an airline, for all the others that fly this type: white, with windows, doors and lines as they are. fin: from which height on it is the tail. more: what this one needs besides, 'pane', 'white' or nothing. */
const plain = (fin, more = () => null) => (c, [x, y, z]) => {
  const hi = Math.max(...c), sat = (hi - Math.min(...c)) / Math.max(hi, 1), is = z > 0.2 && y > fin && Math.abs(x) < 0.02 ? 'white' : more(x, y, z, hi, sat, c);
  if (is === 'pane') return [30, 34, 42];
  if (is === 'tire') return [27, 27, 29];
  if (is === 'metal') return [150, 153, 157];
  if (is === 'line') return [176, 180, 184];
  if (is === 'white' || (hi > 46 && sat > 0.2)) return [228, 230, 232];
  return hi > 120 ? c.map((v) => 0.4 * v + 0.6 * 230) : c;
};
/** A plane of an air force: gray all over, without the signs of whose it is. How light it is stays: seams, windows and soot are still there. */
const gray = (c, [x, y, z]) => {
  const hi = Math.max(...c), lo = Math.min(...c), k = (0.3 * c[0] + 0.59 * c[1] + 0.11 * c[2]) / 100, fin = z > 0.1 && y > 0 && Math.abs(x) < 0.03;
  if (Math.abs(x) > 0.05 && z > -0.415 && z < -0.275 && y > -0.075 && y < 0) return [112, 118, 124]; // there it says whose it is
  if (!fin && (hi < 34 || (hi - lo < 14 && hi > 120))) return c; // glass and tires, and what is bare metal
  return [112, 118, 124].map((v) => v * (hi - lo > 40 ? 0.96 : Math.max(0.87, Math.min(1.08, k))));
};
/** An A320 whose owner's name is still under the white, on its side, at its tail and below its wing. */
const nameless = plain(0.05, (x, y, z, hi, sat, c) => { const X = Math.abs(x), side = X > 0.03 && X < 0.06; if (X > 0.19 && X < 0.42 && hi < 135) return 'line'; return side && ((y > -0.083 && y < -0.053 && ((z > -0.35 && z < -0.11) || (z > 0.2 && z < 0.29))) || (hi > 60 && c[0] > 1.04 * c[2])) ? 'white' : null; });
/** The colors everybody in America knows: blue, with stripes over the tail and a heart below. Its name is not on it. */
const southwest = (c, [x, y, z]) => {
  const hi = Math.max(...c), X = Math.abs(x), blue = [44, 70, 164], gold = [246, 184, 40], red = [206, 30, 50], silver = [196, 200, 206], wing = X > 0.056 && !(y < -0.086 && z > -0.17 && z < -0.02 && X < 0.158), fin = X < 0.02 && y > 0;
  if (hi < 60) return c; // windows, tires, the inside of the engines
  if (wing) return X > 0.385 ? mix(blue, gold, (y - 0.0) * 900) : c;
  const band = z - 0.62 * (y - 0.0) - 0.275; // how far back it is, leaning like the edge of its fin
  if (z > 0.17 || fin) for (const [at, how, what] of [[0.112, 0.006, silver], [0.062, 0.05, red], [0.056, 0.006, silver], [0.006, 0.05, gold], [0, 0.006, silver]]) if (band > at && band < at + how) return what.map((v) => v * Math.min(1, hi / 225));
  if (y < -0.1 && X < 0.05) { const u = x / 0.03, v = -(z - 0.09) / 0.03, h = (u * u + v * v - 1) ** 3 - u * u * v ** 3; if (h < 0) return u + 0.6 * v < -0.35 ? blue.map((q) => q * 1.5) : u + 0.6 * v < 0.35 ? red : gold; if ((u * u + v * v - 1.35) ** 3 - 1.1 * u * u * v ** 3 < 0) return silver; }
  return blue.map((v) => v * Math.max(0.6, Math.min(1.06, hi / 215)));
};
/** Letters out of strokes, one high and WIDE wide, leaning a bit. ink(text, u, v): how far inside the line it is there, in heights of a letter: more than 0 is ink. */
const LETTER = { S: [[1, 1, 0, 1], [0, 1, 0, 0.52], [0, 0.52, 1, 0.52], [1, 0.52, 1, 0], [1, 0, 0, 0]], K: [[0, 0, 0, 1], [1, 1, 0.08, 0.46], [0.36, 0.62, 1, 0]], Y: [[0, 1, 0.5, 0.5], [1, 1, 0.5, 0.5], [0.5, 0.5, 0.5, 0]], O: [[0, 0, 0, 1], [0, 1, 1, 1], [1, 1, 1, 0], [1, 0, 0, 0]], N: [[0, 0, 0, 1], [0, 1, 1, 0], [1, 0, 1, 1]], E: [[0, 0, 0, 1], [0, 1, 1, 1], [0, 0.52, 0.8, 0.52], [0, 0, 1, 0]], 1: [[0.5, 0, 0.5, 1], [0.5, 1, 0.12, 0.72]] }, SLIM = 0.62, STEP = 0.96;
const ink = (text, u, v, thick = 0.1) => { let best = -9; [...text].forEach((k, i) => { for (const [a, b, c, d] of LETTER[k] ?? []) { const x0 = i * STEP + a * SLIM + 0.16 * b, x1 = i * STEP + c * SLIM + 0.16 * d, dx = x1 - x0, dy = d - b, t = Math.max(0, Math.min(1, ((u - x0) * dx + (v - b) * dy) / (dx * dx + dy * dy))); best = Math.max(best, thick - Math.hypot(u - x0 - t * dx, v - b - t * dy)); } }); return best; };
const mix = (a, b, k) => a.map((v, i) => v + (b[i] - v) * Math.max(0, Math.min(1, k)));
/** The body of the Dauphin without its navy colors: how light it is there, 1 as painted, less in a gap, or null where it is something else: glass, a wheel, the rotor, the hole of an engine. */
const bare = (c, [x, y, z]) => {
  const hi = Math.max(...c), lo = Math.min(...c), X = Math.abs(x), wheel = y < -0.111 && ((Math.abs(z + 0.292) < 0.02 && X < 0.025) || (Math.abs(z + 0.015) < 0.022 && X > 0.045)), hub = z > -0.13 && z < -0.03 && y > 0.088, blade = X < 0.035 && z < 0.36 && Math.abs(y - 0.0985 - 0.0872 * (z + 0.082)) < 0.009;
  if (wheel || hub || blade || (X > 0.13 && y > 0.05)) return null;
  if (y < -0.095 && ((z > -0.31 && z < -0.21 && X < 0.018) || (z > -0.035 && z < 0.075 && X > 0.03))) return 0.9; // where the wheels go
  if (z > 0.06 && z < 0.27 && y > -0.066 && y < -0.026 && X > 0.004) return 1; // here was the name of a navy
  if (hi < 46) return null;
  if (hi > 150 || (hi - lo) / hi > 0.4) return 1;
  return Math.max(0.55, Math.min(1.04, (0.3 * c[0] + 0.59 * c[1] + 0.11 * c[2]) / 89)) ** 0.8;
};
/** The AS350: red as it comes, with a white line along its side. news: the colors of SKY ONE, or else plain white with a gray line. */
const star = (news) => (c, [x, y, z]) => {
  const hi = Math.max(...c), lo = Math.min(...c), X = Math.abs(x), stripe = lo > 158, red = c[0] > 1.12 * c[1];
  if (c[2] > 1.22 * c[0]) return [26, 33, 42]; // glass
  if (!stripe && !red) return c;
  if (y < -0.1 && X > 0.026) return [62, 64, 68]; // what it stands on
  if (!news) return stripe ? [166, 171, 178] : [224, 226, 229];
  const white = [205, 208, 212], blue = [22, 58, 124], flame = [240, 116, 30], dot = 1100, line = z < -0.2 ? -0.074 : z < -0.1 ? -0.074 + 0.56 * (z + 0.2) : z < -0.03 ? -0.018 : -0.018 - 0.9 * (z + 0.03), tail = z - 0.335 - 0.4 * (y - 0.01);
  let q = mix(white, flame, (line + 0.007 - y) * dot); q = mix(q, blue, (line - y) * dot); q = mix(q, flame, (tail + 0.011) * dot); q = mix(q, blue, tail * dot);
  if (X > 0.003 && X < 0.04 && z > 0.03 && z < 0.26) q = mix(q, blue, ink('SKY ONE', (x > 0 ? 0.236 - z : z - 0.05) / 0.027, (y - 0.066 * (z - 0.18) + 0.0265) / 0.027) * 0.027 * dot + 0.5);
  if (X > 0.03) { const u = (x > 0 ? -0.128 - z : z + 0.128), v = y - 0.018; q = mix(q, blue, (0.029 - Math.hypot(u, v)) * dot + 0.5); q = mix(q, white, ink('1', u / 0.03 + 0.36, v / 0.03 + 0.5, 0.13) * 0.03 * dot + 0.5); }
  return q;
};
/** A CRJ back to what it was made of, the Challenger, a business jet: the same fuselage, only longer in front of the wing and behind it. */
const slot = (z, a, b, by) => (z > b ? by : z > a ? by * (z - a) / (b - a) : 0);
const PLANES = {
  b737: { file: 'b737-800_model.glb', nose: '+z', fine: 12000, slim: 0.056, gear: (n, x, y, z) => (Math.abs(x) > 0.05 && Math.abs(x) < 0.095 && y < -0.095 && z > -0.045 && z < 0.005) || (Math.abs(x) < 0.012 && y < -0.1295 && z > -0.42 && z < -0.375), plain: plain(9), more: { swa: southwest } },
  a320: { file: 'airbus_a320__g-euyu.glb', nose: '+z', fine: 12000, slim: 0.06, gear: (n, x, y, z) => /^Palette/.test(n) && Math.abs(x) < 0.125 && y < -0.083 && ((z > -0.06 && z < 0) || (z > -0.385 && z < -0.34)), own: 'baw', plain: nameless },
  e145: { file: 'embraer-erj-145/source/erj145.obj', nose: '-x', fine: 7000, gear: (n, x, y, z) => y < -0.0695 && Math.abs(x) < 0.1 && (z < -0.38 || Math.abs(z - 0.055) < 0.04), off: (n, x, y, z) => z < -0.27 && Math.hypot(x, y + 0.0219) > 0.0455 && !(Math.abs(x) < 0.012 && y < 0), shut: -0.307, glass: PANES, plain: plain(0.026) }, // its door is open, with stairs, and its windows are white
  e170: { file: 'united_airlines_erj_170.glb', nose: '+z', fine: 8000, gear: (n, x, y, z) => y < -0.1195 && Math.abs(x) < 0.104 && (Math.abs(z) < 0.035 || z < -0.335), own: 'ual', plain: plain(-0.004, (x, y, z) => (z > -0.295 && z < 0.055 && y > -0.0385 && y < -0.0165 ? 'white' : null)) },
  crj9: { file: 'airplane_crj-900_cityjet.glb', nose: '+z', fine: 6000, gear: (n, x, y) => y < -0.0668 && Math.abs(x) < 0.095, plain: plain(0.028, (x, y, z, hi, sat, c) => (z > 0.3 && y > 0 && Math.abs(x) < 0.012 ? 'white' : z > -0.466 && z < -0.406 && y > -0.0125 && y < 0.0062 && (sat > 0.1 || hi < 150) ? 'pane' : Math.abs(x) < 0.015 ? null : y > 0.0004 && y < 0.0145 && z > -0.355 && z < -0.24 ? 'white' : y > -0.0165 && y < 0.0004 && z > -0.36 && z < 0.26 && c[2] >= c[0] && sat > 0.12 ? 'pane' : null)) },
  c172: { file: 'cessna_172_skyhawk.glb', nose: '+z', fine: 6500, blades: (n, x, y) => n === 'Propelli' && Math.hypot(x, y + 0.0115) > 0.012 },
  c130: { file: 'lockheed_c-130_hercules.glb', nose: '+z', fine: 12000, gear: (n, x, y) => /^Palette/.test(n) && y < -0.1335 && Math.abs(x) < 0.07, engines: [-0.2965, -0.1445, 0.1445, 0.2965], off: (n, x, y, z) => /^Palette/.test(n) && z < -0.42 && x > 0.015 && x < 0.021 && y > -0.032 && y < -0.026, blades: (n, x, y, z) => /^Palette/.test(n) && z > -0.171 && z < -0.152 && Math.min(...[0.1445, 0.2965].map((e) => Math.hypot(Math.abs(x) - e, y + 0.034))) > 0.0125 && Math.abs(x) > 0.08, own: 'raf', plain: gray },
  b767: { file: 'boeing_757_quantas_free_interior.glb', only: /^Compone375$/, nose: '+z', fine: 7500, slim: 0.05, shut: 1, gear: (n, x, y, z) => (Math.abs(x) > 0.04 && Math.abs(x) < 0.1 && y < -0.093 && Math.abs(z) < 0.04) || (Math.abs(x) < 0.014 && y < -0.1015 && z < -0.4), // the file says 757, but it is a 767-300. One half of it is without a flaw: that becomes both
    plain: plain(-0.02, (x, y, z, hi) => { const door = Math.abs(x) > 0.024 && y > -0.0755 && y < -0.0335 && [0.273, -0.3915].map((at) => Math.abs(z - at)).find((d) => d < 0.0105); if (door !== undefined && door !== false) return door > 0.0093 || y > -0.0347 || y < -0.0743 ? 'line' : 'white'; return y < -0.1195 && Math.abs(x) < 0.1 ? (hi > 120 ? 'tire' : 'metal') : hi < 130 && ((Math.abs(x) > 0.03 && y > -0.064 && y < -0.036) || (z < -0.44 && y > -0.054)) ? 'pane' : (y < -0.085 && Math.abs(x) < 0.046 && Math.abs(z) < 0.036) || (y < -0.085 && Math.abs(x) < 0.013 && z < -0.4 && y > -0.112) || hi > 120 ? 'white' : null; }) },
  b777: { file: 'boeing_777-300er_model.glb', nose: '-x', fine: 9000, slim: 0.05, even: true, gear: (n, x, y, z) => (Math.abs(x) > 0.047 && Math.abs(x) < 0.0955 && y < -0.0725 && z > -0.045 && z < 0.03) || (Math.abs(x) < 0.017 && y < -0.0862 && Math.abs(z + 0.42) < 0.022), plain: plain(-0.002) },
  a380: { file: 'airbus_a380-800_model_without_landing_gear.glb', nose: '+z', fine: 8500, slim: 0.056, even: true, gear: legs, plain: plain(-0.03), wheels: (wheel, leg) => { // two legs with four wheels under the wings, two with six under the belly
    const low = -0.1765, r = 0.0097, w = 0.0072;
    for (const s of [-1, 1]) for (const [x, z, axles, top] of [[0.0857, -0.0386, [-0.0117, 0.0117], -0.118], [0.0362, 0.0065, [-0.0234, 0, 0.0234], -0.135]]) { for (const d of axles) for (const e of [-0.0093, 0.0093]) wheel(s * x + e, low + r, z + d, r, w); leg(s * x, low + r, top, z, 0.0034); }
    for (const e of [-0.0062, 0.0062]) wheel(e, low + 0.0087, -0.4326, 0.0087, 0.006);
    leg(0, low + 0.0087, -0.13, -0.4326, 0.003);
  } },
  cl60: { file: 'airplane_crj-900_cityjet.glb', nose: '+z', fine: 6000, slim: 0.068, gear: (n, x, y) => y < -0.109 && Math.abs(x) < 0.15,
    plain: (c, [x, y, z]) => { const w = 0.613 * z + 0.0775, X = Math.abs(x); if (X > 0.064 && X < 0.22 && y > -0.1 && y < -0.045 && z > -0.16 && z < 0.16) return [229, 231, 233]; return PLANES.crj9.plain(c, [0.613 * x, 0.613 * y, w >= 0.084 ? w + 0.116 : w > 0.064 ? w + 0.076 : w > -0.069 ? 0.045 + (w - 0.045) / 0.76 : w > -0.079 ? w - 0.036 : w - 0.271]); }, // the paint of the long one, from where each spot was
    warp: ([x, y, z], m) => { // m: the middle of the triangle. Its wings get smaller around the wheels
      const X = Math.abs(m[0]), wing = X > 0.039 && m[1] < 0 && m[2] > -0.12 && m[2] < 0.15, legs = m[1] < -0.0668 && X < 0.095 && m[2] > 0;
      if (legs) return [x * 0.95, y, z];
      if (wing) return [Math.sign(x) * (Math.min(Math.abs(x), 0.039) + Math.max(0, Math.abs(x) - 0.039) * 0.88), y, 0.045 + (z - 0.045) * 0.76];
      if ((m[2] > -0.35 && m[2] < -0.115) || (m[2] > 0.07 && m[2] < 0.14) || (m[2] > 0.16 && m[2] < 0.2)) return null;
      return [m[1] > 0.055 && m[2] > 0.35 ? x * 0.82 : x, y, 0.045 + (z - 0.045) + slot(-z, -0.045, 0.105, 0.036) + slot(-z, 0.115, 0.35, 0.235) - slot(z, 0.045, 0.07, 0.006) - slot(z, 0.07, 0.14, 0.07) - slot(z, 0.16, 0.2, 0.04)];
    }, cuts: [-0.35, -0.115, 0.07, 0.14, 0.16, 0.2] },
  heli: { file: 'airbus-helicopter_s365_dauphin.glb', nose: '-x', fine: 9000, slim: 0.08, dark: /^transparent/, gear: (n, x, y) => /texture/.test(n) && y < -0.113, blades: (n) => /mainrotor/.test(n), spin: [[0, 0.0985, -0.082, 0.418, 'up', 0.0872]], plain: (c, at) => { const k = bare(c, at); return k === null ? c : [232, 234, 236].map((v) => v * k); } },
  as35: { file: 'as350_b2.glb', nose: '-z', fine: 5600, slim: 0.075, blades: (n, x, y, z) => y > 0.0925 && Math.hypot(x, z + 0.19) > 0.045 && z < 0.33, spin: [[0, 0.1365, -0.19, 0.485, 'up', 0]], plain: star(false), more: { sky: star(true) } },
  c17: { file: 'boeing_c-17_globemaster_iii__zz173.glb', nose: '+z', fine: 12000, gear: (n, x, y) => /^Palette/.test(n) && y < -0.127 && Math.abs(x) < 0.105, own: 'raf', plain: gray },
};
const TURN = { '+z': (x, y, z) => [-x, y, -z], '-z': (x, y, z) => [x, y, z], '-x': (x, y, z) => [-z, y, x], '+x': (x, y, z) => [z, y, -x] };
const [folder, ...only] = process.argv.slice(2), clock = () => `${(performance.now() / 1000).toFixed(1)} s`;
await MeshoptSimplifier.ready;

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], unit = (v) => { const l = Math.hypot(...v) || 1; return v.map((x) => x / l); }, dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
/** Only some of its triangles. */
const some = (g, keep) => { const n = keep.length, o = { ...g, p: new Float64Array(9 * n), uv: new Float64Array(6 * n), m: new Uint16Array(n), twin: g.twin && new Uint8Array(n) }; keep.forEach((t, i) => { o.p.set(g.p.subarray(9 * t, 9 * t + 9), 9 * i); o.uv.set(g.uv.subarray(6 * t, 6 * t + 6), 6 * i); o.m[i] = g.m[t]; if (o.twin) o.twin[i] = g.twin[t]; }); return o; };

/** One list of corners, each of them once: { at: [x, y, z ...], index, from: which triangle of g each one was }. Of two skins on one spot only one is left. */
export function weld(g, e = 1e-5) {
  const known = new Map(), at = [], index = [], from = [], had = new Set();
  for (let t = 0; t < g.m.length; t++) {
    const v = [0, 1, 2].map((c) => { const q = g.p.subarray(9 * t + 3 * c, 9 * t + 3 * c + 3), k = `${Math.round(q[0] / e)},${Math.round(q[1] / e)},${Math.round(q[2] / e)}`; let i = known.get(k); if (i === undefined) { known.set(k, i = at.length / 3); at.push(...q); } return i; });
    if (v[0] === v[1] || v[1] === v[2] || v[2] === v[0]) continue;
    const k = [...v].sort((a, b) => a - b).join();
    if (had.has(k)) continue;
    had.add(k); index.push(...v); from.push(t);
  }
  return { at: Float32Array.from(at), index: Uint32Array.from(index), from };
}
/** Which part of it each triangle belongs to: whatever hangs together. */
export function parts({ at, index }) {
  const up = Int32Array.from({ length: at.length / 3 }, (_, i) => i), top = (i) => { while (up[i] !== i) i = up[i] = up[up[i]]; return i; };
  for (let i = 0; i < index.length; i += 3) { up[top(index[i])] = top(index[i + 1]); up[top(index[i + 1])] = top(index[i + 2]); }
  return Int32Array.from({ length: index.length / 3 }, (_, t) => top(index[3 * t]));
}

const SIDES = Array.from({ length: 90 }, (_, i) => { const y = 1 - 2 * (i + 0.5) / 90, r = Math.sqrt(1 - y * y), a = i * 2.39996323, eye = [r * Math.cos(a), y, r * Math.sin(a)], right = unit(cross(Math.abs(y) > 0.9 ? [1, 0, 0] : [0, 1, 0], eye)); return [right, cross(eye, right), eye]; });
/** Everything that can be seen from outside, and what closes tiny gaps in that. */
function outside(g) {
  const seen = new Uint8Array(g.m.length);
  for (const [r, u, e] of SIDES) for (const t of look(g, r, u, e, 760).who) if (t >= 0) seen[t] = 1;
  const w = weld({ ...g, twin: null }), of = new Map(), edge = (a, b) => (a < b ? a * 1e7 + b : b * 1e7 + a);
  const sides = (i) => [[0, 1], [1, 2], [2, 0]].map(([a, b]) => edge(w.index[3 * i + a], w.index[3 * i + b]));
  for (let i = 0; i < w.from.length; i++) if (seen[w.from[i]]) for (const k of sides(i)) of.set(k, 1);
  for (let round = 0; round < 2; round++) for (let i = 0; i < w.from.length; i++) if (!seen[w.from[i]] && sides(i).filter((k) => of.get(k)).length >= 2) { seen[w.from[i]] = 1; for (const k of sides(i)) of.set(k, 1); }
  return some(g, [...seen.keys()].filter((t) => seen[t]));
}

/** The same, with every triangle that goes through the plane at z cut in two there. */
function cut(g, z) {
  const p = [], uv = [], m = [], put = (t, l) => { for (let i = 1; i < l.length - 1; i++) { for (const q of [l[0], l[i], l[i + 1]]) { p.push(q[0], q[1], q[2]); uv.push(q[3], q[4]); } m.push(g.m[t]); } };
  for (let t = 0; t < g.m.length; t++) {
    const c = [0, 1, 2].map((k) => [...g.p.subarray(9 * t + 3 * k, 9 * t + 3 * k + 3), g.uv[6 * t + 2 * k], g.uv[6 * t + 2 * k + 1]]), near = [], far = [];
    c.forEach((a, k) => { const b = c[(k + 1) % 3], u = a[2] - z, v = b[2] - z; (u < 0 ? near : far).push(a); if (u * v < 0) { const q = a.map((x, i) => x + (b[i] - x) * u / (u - v)); near.push(q); far.push(q); } });
    put(t, near); put(t, far);
  }
  return { ...g, p: Float64Array.from(p), uv: Float64Array.from(uv), m: Uint16Array.from(m), twin: null };
}
/** From z to the nose the left side becomes the right one, mirrored. */
function shut(g, z) {
  const c = cut(g, z), front = [], rest = [], mid = (t, i) => (c.p[9 * t + i] + c.p[9 * t + 3 + i] + c.p[9 * t + 6 + i]) / 3;
  for (let t = 0; t < c.m.length; t++) { if (mid(t, 2) > z || mid(t, 0) > 0) rest.push(t); if (mid(t, 2) < z && mid(t, 0) > 0) front.push(t); }
  const a = some(c, rest), b = some(c, front);
  for (let i = 0; i < b.p.length; i += 3) b.p[i] *= -1;
  for (let t = 0; t < b.m.length; t++) for (let i = 0; i < 3; i++) { const o = 9 * t + 3 + i; [b.p[o], b.p[o + 3]] = [b.p[o + 3], b.p[o]]; if (i < 2) { const q = 6 * t + 2 + i; [b.uv[q], b.uv[q + 2]] = [b.uv[q + 2], b.uv[q]]; } } // the other way around, or its skin would look inward
  return { ...a, p: Float64Array.from([...a.p, ...b.p]), uv: Float64Array.from([...a.uv, ...b.uv]), m: Uint16Array.from([...a.m, ...b.m]) };
}
/** Every corner goes to where warp(corner, middle of its triangle) says. What it gives null for is gone. */
function bend(g, warp, cuts) {
  for (const z of cuts) g = cut(g, z);
  const keep = [], out = Float64Array.from(g.p);
  for (let t = 0; t < g.m.length; t++) {
    const o = 9 * t, m = [0, 1, 2].map((i) => (g.p[o + i] + g.p[o + 3 + i] + g.p[o + 6 + i]) / 3), to = [0, 1, 2].map((c) => warp([...g.p.subarray(o + 3 * c, o + 3 * c + 3)], m));
    if (to.every(Boolean)) { keep.push(t); out.set(to.flat(), o); }
  }
  return twins(some({ ...g, p: out }, keep));
}
const within = (l, x, y) => { let is = false; for (let i = 0, j = l.length - 1; i < l.length; j = i++) if ((l[i][1] > y) !== (l[j][1] > y) && x < (l[j][0] - l[i][0]) * (y - l[i][1]) / (l[j][1] - l[i][1]) + l[i][0]) is = !is; return is; };

/** So many triangles at most, as close to the shape as that goes. */
function thin(w, most, off = 0.02) {
  if (w.index.length / 3 <= most) return w;
  const [index] = MeshoptSimplifier.simplify(w.index, w.at, 3, 3 * most, off, ['Prune']);
  return { at: w.at, index: index.length / 3 > 1.4 * most ? MeshoptSimplifier.simplifySloppy(w.index, w.at, 3, null, 3 * most, 0.05)[0] : index };
}

const VIEWS = [['left', [-1, 0, 0], [0, 1, 0], 1], ['right', [1, 0, 0], [0, 1, 0], 1], ['top', [0, 1, 0], [0, 0, -1], 0.62], ['bottom', [0, -1, 0], [0, 0, -1], 0.5], ['front', [0, 0, -1], [0, 1, 0], 0.62], ['back', [0, 0, 1], [0, 1, 0], 0.5]].map(([name, eye, up, much]) => ({ name, eye, up, right: cross(up, eye), much }));
const WIDE = 2048, EDGE = 10, CHIP = 8, CHIPS = 3; // the picture of the paint, room around every side of it, and three rows for plain colors

/** The paint from six sides in one picture. glass: see above. as: what becomes of a color at a spot. slim: its fuselage is not wider than that to each side. Then no wing stands in front of its windows, and what is farther out is there once more, smaller. */
function photo(g, glass = [], as = null, slim = 0) {
  const sides = slim ? [...VIEWS.map((v) => (v.name === 'left' || v.name === 'right' ? { ...v, slim } : v)), ...VIEWS.slice(0, 2).map((v) => ({ ...v, much: 0.42 }))] : VIEWS;
  const { lo, hi } = box(g.p), out = (v, w) => [0, 1, 2].reduce((s, i) => s + Math.abs(v[i]) * (w[i] ?? 0), 0), size = hi.map((v, i) => v - lo[i]), mid = lo.map((v, i) => (v + hi[i]) / 2);
  const place = (k) => { // shelves: the high ones first
    const list = sides.map((v) => ({ v, k: k * v.much, w: Math.ceil(out(v.right, size) * k * v.much) + 2 * EDGE, h: Math.ceil(out(v.up, size) * k * v.much) + 2 * EDGE })).sort((a, b) => b.h - a.h);
    let x = 0, y = 0, high = 0;
    for (const q of list) { if (x + q.w > WIDE) { x = 0; y += high; high = 0; } if (q.w > WIDE) return null; Object.assign(q, { x, y }); x += q.w; high = Math.max(high, q.h); }
    return y + high <= WIDE - CHIPS * CHIP ? list : null;
  };
  let k = 3000, list;
  while (!(list = place(k))) k *= 0.985;
  const rgb = Buffer.alloc(3 * WIDE * WIDE), full = new Uint8Array(WIDE * WIDE);
  for (const q of list) {
    const { v } = q, s = look(v.slim ? some(g, [...g.m.keys()].filter((t) => Math.abs(g.p[9 * t] + g.p[9 * t + 3] + g.p[9 * t + 6]) < 3 * slim)) : g, v.right, v.up, v.eye, 0, true, { wide: 2 * q.w, high: 2 * q.h, k: 2 * q.k, at: [dot(mid, v.right), dot(mid, v.up)], flat: true });
    q.near = new Float32Array(q.w * q.h).fill(-Infinity);
    for (let y = 0; y < q.h; y++) for (let x = 0; x < q.w; x++) {
      let n = 0; const c = [0, 0, 0];
      for (const [a, b] of [[0, 0], [1, 0], [0, 1], [1, 1]]) { const o = (2 * y + b) * 2 * q.w + 2 * x + a; if (s.who[o] < 0) continue; n++; for (let i = 0; i < 3; i++) c[i] += s.rgb[3 * o + i]; q.near[y * q.w + x] = Math.max(q.near[y * q.w + x], s.near[o]); }
      if (!n) continue;
      if (glass.length || as) { const a = (x - q.w / 2) / q.k + dot(mid, v.right), b = (q.h / 2 - y) / q.k + dot(mid, v.up), at = [0, 1, 2].map((i) => a * v.right[i] + b * v.up[i] + q.near[y * q.w + x] * v.eye[i]); if (glass.some((l) => within(l, at[2], at[1]))) c.forEach((_, i) => { c[i] = n * [26, 30, 37][i]; }); if (as) as(c.map((x) => x / n), at).forEach((x, i) => { c[i] = n * x; }); }
      const o = (q.y + y) * WIDE + q.x + x; full[o] = 1; for (let i = 0; i < 3; i++) rgb[3 * o + i] = c[i] / n;
    }
  }
  for (let round = 0; round < 4 * EDGE; round++) { // the color goes on beyond the edge, as far as there is room, or from far away its rim would be black
    const was = full.slice();
    for (let y = 1; y < WIDE - 1; y++) for (let x = 1; x < WIDE - 1; x++) { const o = y * WIDE + x; if (was[o]) continue; let n = 0; const c = [0, 0, 0]; for (const d of [-1, 1, -WIDE, WIDE]) if (was[o + d]) { n++; for (let i = 0; i < 3; i++) c[i] += rgb[3 * (o + d) + i]; } if (n) { full[o] = 1; for (let i = 0; i < 3; i++) rgb[3 * o + i] = c[i] / n; } }
  }
  return { list, rgb, mid, chips: new Map(), lost: 0 };
}

/** The color of the closest spot of the real one. */
function nearest(g, p) {
  let best = Infinity, col = [128, 128, 128];
  for (let t = 0; t < g.m.length; t++) {
    const o = 9 * t; let gap = 0;
    for (let i = 0; i < 3; i++) { const a = g.p[o + i], b = g.p[o + 3 + i], c = g.p[o + 6 + i], lo = Math.min(a, b, c), hi = Math.max(a, b, c), d = p[i] < lo ? lo - p[i] : p[i] > hi ? p[i] - hi : 0; gap += d * d; }
    if (gap >= best) continue;
    for (const [u, v] of [[1 / 3, 1 / 3], [0.05, 0.05], [0.9, 0.05], [0.05, 0.9], [0.48, 0.48], [0.48, 0.04], [0.04, 0.48]]) { const w = 1 - u - v, d = [0, 1, 2].reduce((s, i) => s + (w * g.p[o + i] + u * g.p[o + 3 + i] + v * g.p[o + 6 + i] - p[i]) ** 2, 0); if (d < best) { best = d; const q = 6 * t; col = colorAt(g.materials[g.m[t]], w * g.uv[q] + u * g.uv[q + 2] + v * g.uv[q + 4], w * g.uv[q + 1] + u * g.uv[q + 3] + v * g.uv[q + 5]); } }
  }
  return col;
}

/** Every triangle gets its paint from the side it is seen best from, and smooth light where the skin is smooth. */
function dress(w, shot, g, off = 0.0035, as = (c) => c, others = []) {
  const n = w.index.length / 3, P = (i) => w.at.subarray(3 * i, 3 * i + 3), face = Array.from({ length: n }, (_, t) => { const [a, b, c] = [0, 1, 2].map((k) => P(w.index[3 * t + k])); return cross(sub(b, a), sub(c, a)); }), flat = face.map(unit), around = new Map();
  for (let i = 0; i < w.index.length; i++) { const l = around.get(w.index[i]); if (l) l.push(Math.floor(i / 3)); else around.set(w.index[i], [Math.floor(i / 3)]); }
  const known = new Map(), position = [], normal = [], uv = [], index = [];
  for (let t = 0; t < n; t++) {
    const c = [0, 1, 2].map((k) => P(w.index[3 * t + k])), spots = [[1 / 3, 1 / 3], [0.12, 0.12], [0.76, 0.12], [0.12, 0.76], [0.44, 0.44], [0.44, 0.1], [0.1, 0.44]].map(([u, v]) => [0, 1, 2].map((i) => (1 - u - v) * c[0][i] + u * c[1][i] + v * c[2][i]));
    let best = null, most = 0.12;
    for (const q of shot.list) {
      const { v } = q, much = Math.abs(dot(flat[t], v.eye));
      if (much <= most) continue;
      let seen = 0;
      for (const p of spots) { const x = Math.floor((dot(p, v.right) - dot(shot.mid, v.right)) * q.k + q.w / 2), y = Math.floor(q.h / 2 - (dot(p, v.up) - dot(shot.mid, v.up)) * q.k); let d = -Infinity; for (const [a, b] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) d = Math.max(d, 0) || (x + a >= 0 && y + b >= 0 && x + a < q.w && y + b < q.h && Math.abs(q.near[(y + b) * q.w + x + a] - dot(p, v.eye)) < off + 0.004 * (1 - much)) ? 1 : -Infinity; if (d > 0) seen++; }
      if (seen >= (off > 0.01 ? 4 : 6)) { best = q; most = much; }
    }
    let chip = null;
    if (!best) { // hidden from all six sides: one plain color
      const raw = nearest(g, spots[0]).slice(0, 3), tone = (how) => how(raw, spots[0]).map((x) => Math.min(255, Math.round(x / 10) * 10)), col = tone(as), cols = others.map((o) => tone(o.how)), key = [col, ...cols].join();
      shot.lost++;
      chip = shot.chips.get(key);
      if (chip === undefined) { shot.chips.set(key, chip = Math.min(shot.chips.size, CHIPS * WIDE / CHIP - 1)); const x0 = chip % (WIDE / CHIP) * CHIP, y0 = WIDE - CHIPS * CHIP + Math.floor(chip / (WIDE / CHIP)) * CHIP; for (let y = 0; y < CHIP; y++) for (let x = 0; x < CHIP; x++) for (let i = 0; i < 3; i++) { const o = 3 * ((y0 + y) * WIDE + x0 + x) + i; shot.rgb[o] = col[i]; others.forEach((p, q) => { p.rgb[o] = cols[q][i]; }); } }
    }
    for (let k = 0; k < 3; k++) {
      const i = w.index[3 * t + k], p = c[k], near = around.get(i).reduce((s, o) => (dot(flat[o], flat[t]) > 0.72 ? s.map((x, j) => x + face[o][j]) : s), [0, 0, 0]), m = unit(near), at = best ? [best.x + (dot(p, best.v.right) - dot(shot.mid, best.v.right)) * best.k + best.w / 2, best.y + best.h / 2 - (dot(p, best.v.up) - dot(shot.mid, best.v.up)) * best.k].map((x) => x / WIDE) : [(chip % (WIDE / CHIP) + 0.5) * CHIP / WIDE, 1 - ((CHIPS - Math.floor(chip / (WIDE / CHIP))) * CHIP - CHIP / 2) / WIDE];
      const key = `${i},${m.map((x) => Math.round(x * 60))},${at.map((x) => Math.round(x * 30000))}`;
      let o = known.get(key);
      if (o === undefined) { known.set(key, o = position.length / 3); position.push(...p); normal.push(...m); uv.push(...at); }
      index.push(o);
    }
  }
  return { position, normal, uv, index };
}

/** Wheels for one that has none. make(wheel, leg) says where they are. */
function wheels(g, make) {
  const p = [], tire = g.materials.push({ name: 'legs', color: [0.1, 0.1, 0.11, 1], image: null }) - 1, metal = g.materials.push({ name: 'legs', color: [0.66, 0.67, 0.69, 1], image: null }) - 1, m = [], quad = (a, b, c, d, k) => { p.push(...a, ...b, ...c, ...a, ...c, ...d); m.push(k, k); }, N = 14;
  const wheel = (x, y, z, r, w) => { for (let i = 0; i < N; i++) { const at = (j, s, q = r) => [x + s * w / 2, y + q * Math.sin(j * 2 * Math.PI / N), z + q * Math.cos(j * 2 * Math.PI / N)]; quad(at(i, -1), at(i + 1, -1), at(i + 1, 1), at(i, 1), tire); for (const s of [-1, 1]) { quad(at(i, s, r * 0.55), at(i + 1, s, r * 0.55), at(i + 1, s), at(i, s), tire); quad([x + s * w * 0.42, y, z], [x + s * w * 0.42, y, z], at(i + 1, s, r * 0.55), at(i, s, r * 0.55), metal); } } };
  const leg = (x, y0, y1, z, r) => { for (let i = 0; i < 6; i++) { const at = (j, y) => [x + r * Math.cos(j * Math.PI / 3), y, z + r * Math.sin(j * Math.PI / 3)]; quad(at(i, y0), at(i + 1, y0), at(i + 1, y1), at(i, y1), metal); } };
  make(wheel, leg);
  const n = g.m.length;
  return { ...g, p: Float64Array.from([...g.p, ...p]), uv: Float64Array.from([...g.uv, ...new Array(6 * m.length).fill(0)]), m: Uint16Array.from([...g.m, ...m]), twin: Uint8Array.from([...g.twin, ...m.map(() => 0)]) };
}

const round = (v) => +v.toFixed(4), farthest = (at, way) => { let best = -Infinity, p = null; for (let i = 0; i < at.length; i += 3) { const d = at[i] * way[0] + at[i + 1] * way[1] + at[i + 2] * way[2]; if (d > best) { best = d; p = [at[i], at[i + 1], at[i + 2]].map(round); } } return p; };
for (const name of only.length ? only : Object.keys(PLANES)) {
  const { file, only: some1, nose, fine, gear = () => false, blades = () => false, off = () => false, wheels: rolls, shut: door, even, dark, warp, cuts = [], glass, slim, plain: as, own, more = {}, spin: rotor, engines = [-0.342, -0.171, 0.171, 0.342] } = PLANES[name], turn = TURN[nose];
  let g = twins(pictures(load(join(folder, file), some1), 4096));
  if (dark) for (const m of g.materials) if (dark.test(m.name)) Object.assign(m, { pic: null, color: [0.05, 0.06, 0.08, 1] });
  for (let i = 0; i < g.p.length; i += 3) g.p.set(turn(g.p[i], g.p[i + 1], g.p[i + 2]), i);
  const unit1 = () => { const { lo, hi } = box(g.p), k = 1 / (hi[2] - lo[2]), mid = lo.map((v, i) => (v + hi[i]) / 2); for (let i = 0; i < g.p.length; i++) g.p[i] = (g.p[i] - mid[i % 3]) * k; };
  unit1();
  if (even) { let top = -9, x = 0, n = 0; for (let i = 1; i < g.p.length; i += 3) top = Math.max(top, g.p[i]); for (let i = 1; i < g.p.length; i += 3) if (g.p[i] > top - 0.01) { x += g.p[i - 1]; n++; } for (let i = 0; i < g.p.length; i += 3) g.p[i] -= x / n; }
  if (warp) { g = bend(g, warp, cuts); unit1(); }
  if (rolls) g = wheels(g, rolls);
  if (door) g = shut(g, door);
  const middle = (g, t) => [0, 1, 2].map((i) => (g.p[9 * t + i] + g.p[9 * t + 3 + i] + g.p[9 * t + 6 + i]) / 3), kind = (g, t) => { const at = [g.materials[g.m[t]].name, ...middle(g, t)]; return off(...at) ? 'off' : blades(...at) ? 'blades' : gear(...at) ? 'gear' : 'body'; };
  g = some(g, [...g.m.keys()].filter((t) => kind(g, t) !== 'off'));
  const skin = outside(g), of = [...skin.m.keys()].map((t) => kind(skin, t)), only1 = (what) => some(skin, [...of.keys()].filter((t) => of[t] === what)), shot = photo(skin, glass, as, slim), others = Object.entries(more).map(([paint, how]) => ({ paint, how, rgb: photo(skin, glass, how, slim).rgb }));
  const body = weld(only1('body')), legs1 = weld(only1('gear')), props = weld(only1('blades')), low = { body: thin(body, fine), gear: thin(legs1, 900), blades: thin(props, 500), far: thin(thin(body, fine), 420, 0.05) };
  const parts = Object.fromEntries(Object.entries(low).map(([what, w]) => [what, dress(w, shot, skin, what === 'far' ? 0.03 : undefined, as, others)]));
  // where its propellers turn: [x, y, z, how long a blade is]
  const spin = []; for (const c of new Set(props.index.length ? [0, 1, 2, 3].map((q) => (name === 'c172' ? 0 : q)) : [])) { const X = name === 'c172' ? 0 : engines[c], own = [...Array(props.at.length / 3).keys()].map((i) => props.at.subarray(3 * i, 3 * i + 3)).filter((p) => name === 'c172' || Math.abs(p[0] - X) < 0.08), b = box(own.flatMap((p) => [...p])), at2 = [0, 1].map((i) => (b.lo[i] + b.hi[i]) / 2), r = Math.max(...own.map((p) => Math.hypot(p[0] - at2[0], p[1] - at2[1]))); if (own.length) spin.push([(b.lo[0] + b.hi[0]) / 2, (b.lo[1] + b.hi[1]) / 2, (b.lo[2] + b.hi[2]) / 2, r].map(round)); }
  const all = box([...body.at, ...legs1.at]), wide = box(body.at), extras = { ground: round(all.lo[1]), left: farthest(body.at, [-1, 0, 0]), right: farthest(body.at, [1, 0, 0]), tail: farthest(body.at, [0, 0, 1]), top: farthest(body.at, [0, 1, 0]), belly: round(wide.lo[1]), props: rotor ?? spin };
  const bytes = pack(`web/planes/${name}.glb`, parts, extras);
  const save = (file, rgb) => ff(['-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', `${WIDE}x${WIDE}`, '-i', '-', '-c:v', 'libaom-av1', '-still-picture', '1', '-crf', '26', '-cpu-used', '5', '-pix_fmt', 'yuv444p', `web/planes/${file}.avif`], rgb);
  save(name, shot.rgb);
  for (const { paint, rgb } of others) save(`${name}_${paint}`, rgb);
  if (own) { // and once more as it really is painted. The plain colors stay where they are
    const real = photo(skin, glass, null, slim), from = (WIDE - CHIPS * CHIP) * WIDE * 3;
    shot.rgb.copy(real.rgb, from, from);
    save(`${name}_${own}`, real.rgb);
  }
  console.log(`${name}: ${g.m.length} triangles became ${Object.entries(low).map(([what, w]) => `${w.index.length / 3} ${what}`).join(', ')}; ${Math.round(bytes / 1024)} KB, ${shot.list[0].k / shot.list[0].v.much | 0} dots for its length, ${shot.lost} hidden in ${shot.chips.size} plain colors, ${JSON.stringify(extras)}, ${clock()}`);
}
