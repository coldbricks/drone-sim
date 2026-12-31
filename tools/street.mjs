// node tools/street.mjs street_objects_pack_1_revamped.glb [names...] : makes everything that stands along a street (src/props.js) ready for the game. Without names: all of it.
// web/goods gets the pieces they break into, with their pictures, and web/curb gets each of them whole, for when nothing has happened yet: `near`, `less` for a bit farther away, and `far` without a picture (src/stands.js).
// Seventeen of them come from "Street Objects Pack 1 [Revamped]" by Paul Cheeseburger (CC BY 4.0, sketchfab.com). Emblems and advertisements of real companies in its pictures are painted over with our own.
// The others are typically American and in no pack: stop signs, traffic lights, street lamps, power poles, mailboxes. They are built here, piece by piece, and share one picture, street_*.avif. Needs ffmpeg.
import { existsSync, mkdirSync } from 'node:fs';
import { PIECES } from '../src/kit.js';
import { heads2 } from '../src/props.js';
import { boxesOf, cut, fit } from './cut.js';
import { parts, run, show, write } from './model.mjs';
import { simpler } from './simpler.js';

/** Which meshes of the pack each one is made of, and what is painted over: { over: [from x, y, to x, y], like: [x, y]: a spot that looks like what belongs there } and texts, in dots of a picture 1024 wide. */
const PACK = {
  hydrant: [[21]], bollard: [[6]], bin: [[35]], meter: [[50]], bench: [[62]], bench2: [[66]], lamp: [[74]], globes: [[75]], bar: [[77]], clock: [[73]], planter: [[79]], powerbox: [[80]], crossing: [[71]],
  mailbox: [[58], [{ over: [496, 100, 580, 184], like: [380, 100] }, { over: [736, 172, 856, 296], like: [640, 330] }, { over: [466, 516, 586, 640], like: [340, 516] }, { over: [744, 660, 872, 724], like: [600, 660] }], [['MAIL', 796, 234, 44, 'white'], ['MAIL', 526, 578, 44, 'white']]],
  dumpster: [[38, 39, 40, 41, 42, 43, 44, 45, 46, 47, 48], [{ over: [150, 670, 452, 842], flat: [226, 226, 220] }], [['TRASH DAY', 301, 792, 46, '0x1c5a2c'], ['IS THURSDAY', 301, 728, 38, '0x333333']]],
  cart: [[32], [{ over: [30, 256, 400, 460], like: [30, 40] }, { over: [400, 200, 720, 420], like: [440, 20] }, { over: [440, 670, 620, 830], like: [440, 520] }, { over: [420, 860, 640, 1020], like: [420, 520] }, { over: [740, 680, 960, 980], like: [760, 512], size: 160 }, { over: [40, 690, 180, 820], flat: [2, 4, 12] }], []],
  shelter: [[0, 1], [], []],
};

const NOISE = (() => { let s = 7; return () => (s = (s * 16807) % 2147483647) / 2147483647; })();
/** Writes on a picture. list: [text, x of its middle, y of its middle, size, color, font]. The pictures of the pack stand on their heads. */
function lettered(rgb, w, list, { flip = false, h = w } = {}) {
  if (!list.length) return rgb;
  const say = ([text, x, y, size, color, font = 'arialbd.ttf']) => `drawtext=fontfile='C\\:/Windows/Fonts/${font}':text='${text}':fontsize=${size}:fontcolor=${color}:x=${x}-text_w/2:y=${flip ? h - y : y}-text_h/2`;
  return run(['-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', `${w}x${h}`, '-i', '-', '-vf', [...(flip ? ['vflip'] : []), ...list.map(say), ...(flip ? ['vflip'] : []), 'format=rgb24'].join(','), '-frames:v', '1', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], rgb);
}
function painted(rgb, w, cover) {
  const o = Buffer.from(rgb);
  for (const { over: [x0, y0, x1, y1], like, flat, size = 96 } of cover) for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) for (let c = 0; c < 3; c++) {
    const dx = (x - x0) % (2 * size), dy = (y - y0) % (2 * size), u = dx < size ? dx : 2 * size - 1 - dx, v = dy < size ? dy : 2 * size - 1 - dy; // there and back again, so that there is no edge
    o[3 * (y * w + x) + c] = flat ? Math.max(0, Math.min(255, flat[c] + (NOISE() - 0.5) * 9)) : rgb[3 * ((like[1] + v) * w + like[0] + u) + c];
  }
  return o;
}
/** What hangs in the bus shelter instead of real advertisements. In dots of a picture of 1024 by 1024 that stands on its head like the others. */
function posters(rgb, w) {
  const o = Buffer.from(rgb), fill = (x0, y0, x1, y1, f) => { for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) { const c = f((x - x0) / (x1 - x0), (y - y0) / (y1 - y0)), q = 3 * ((w - 1 - y) * w + x); for (let k = 0; k < 3; k++) o[q + k] = c[k]; } }, mix = (a, b, t) => a.map((v, i) => Math.round(v + (b[i] - v) * t));
  const hills = (u, v) => (v > 0.62 + 0.07 * Math.sin(5 * u + 1) ? mix([38, 84, 52], [22, 52, 34], v) : v > 0.52 + 0.06 * Math.sin(8 * u) ? [84, 120, 132] : mix([26, 74, 128], [240, 178, 96], v / 0.6)), tower = (u, v) => (Math.abs(u - 0.36) < 0.045 && v > 0.24 && v < 0.62 ? [226, 224, 214] : (u - 0.66) ** 2 / 0.02 + (v - 0.55) ** 2 / 0.0025 < 1 ? [204, 200, 190] : null);
  fill(0, 512, 470, 1024, (u, v) => tower(u, v) ?? hills(u, v)); // upper left on the picture as it lies there
  fill(470, 512, 1024, 1024, (u, v) => mix([16, 18, 22], [40, 46, 54], v));
  fill(0, 0, 440, 512, (u, v) => (u < 0.04 || u > 0.93 ? [236, 236, 232] : v < 0.16 ? [28, 62, 120] : Math.floor(v * 26) % 2 && v > 0.24 && v < 0.88 ? [226, 230, 236] : [246, 246, 243]));
  fill(440, 0, 1024, 512, (u, v) => mix([226, 170, 30], [204, 140, 20], v));
  const at = (x, y) => [x, w - y];
  return lettered(o, w, [
    ['VISIT ALBANY', ...at(228, 556), 50, 'white'], ['WHILE IT LASTS', ...at(228, 964), 40, 'white'], ['COLDBRICKS', ...at(730, 700), 52, 'white'], ['WE DELIVER', ...at(730, 772), 36, '0x6fd6e8'],
    ['ROUTE 13', ...at(212, 42), 44, 'white'], ['6 05    6 35    7 05    7 35', ...at(212, 150), 22, '0x222222'], ['8 05    8 35    9 05    9 35', ...at(212, 230), 22, '0x222222'], ['LATER   MAYBE   NO', ...at(212, 310), 22, '0x222222'], ['SUBJECT TO FALLING BUILDINGS', ...at(212, 474), 20, '0xa02020'],
    ['HARD HAT AREA', ...at(740, 200), 60, '0x181818'], ['LOOK UP', ...at(740, 300), 60, '0x181818'],
  ], { flip: true });
}

/** One out of the pack. */
async function packed(file, name) {
  const [meshes, cover = [], text = []] = PACK[name], m = parts(file, meshes), size = name === 'shelter' ? 1024 : 512;
  return { ...m, pictures: () => {
    const p = m.pictures(1024, (rgb, w, k) => (name === 'shelter' ? (k === 1 ? posters(rgb, w) : rgb) : k ? rgb : lettered(painted(rgb, w, cover), w, text, { flip: true })));
    return { size, ...Object.fromEntries(Object.entries(p).map(([k, d]) => [k, smaller(d, 1024 * m.cells, size)])) };
  } };
}
const smaller = (d, from, to) => (from === to ? d : run(['-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', `${from}x${from}`, '-i', '-', '-vf', `scale=${to}:${to}:flags=area`, '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], d));

// ---- our own: one picture for all of them, 1024 dots wide
const W = 1024, FACE = { stop: [0, 0, 256, 256], yield: [256, 0, 256, 256], bus: [512, 0, 192, 256], flag: [704, 0, 320, 168], bill: [0, 256, 1024, 304] };
/** Colors: [red, green, blue, how rough, how much of a metal, does it take a dye]. Each has a square of 64 dots. */
const COLORS = {
  zinc: [150, 154, 156, 0.52, 0.75], dark: [44, 47, 50, 0.6, 0.4], black: [16, 17, 18, 0.7, 0.1], yellow: [214, 160, 22, 0.5, 0.1], red: [176, 26, 24, 0.45, 0.1], white: [232, 231, 226, 0.5, 0.05], wood: [104, 84, 64, 0.92, 0], end: [140, 116, 88, 0.95, 0], lens: [250, 240, 214, 0.3, 0], back: [168, 172, 174, 0.45, 0.85],
  gold: [196, 150, 52, 0.3, 0.9], can: [128, 134, 134, 0.6, 0.3], porcelain: [92, 58, 42, 0.25, 0], orange: [212, 92, 28, 0.5, 0.2], net: [222, 222, 216, 0.9, 0], coat: [84, 84, 84, 0.45, 0.35, 1], redLight: [70, 10, 10, 0.25, 0], yellowLight: [74, 52, 8, 0.25, 0], greenLight: [8, 58, 34, 0.25, 0], gravel: [120, 118, 112, 0.95, 0],
};
const NAMES = Object.keys(COLORS), cell = (name) => { const i = NAMES.indexOf(name); return [(i % 16) * 64, 880 + 64 * Math.floor(i / 16), 64, 64]; };
function ownPicture() {
  const color = Buffer.alloc(3 * W * W, 90), rough = Buffer.alloc(3 * W * W), lean = Buffer.alloc(3 * W * W, Buffer.from([128, 128, 255])), put = (x, y, c, r = 0.5, m = 0.05, dye = 0) => { const o = 3 * (y * W + x); for (let k = 0; k < 3; k++) color[o + k] = Math.max(0, Math.min(255, c[k])); rough[o] = 255 * dye; rough[o + 1] = 255 * r; rough[o + 2] = 255 * m; };
  const face = ([x0, y0, w, h], f, r, m) => { for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) put(x0 + x, y0 + y, f((x + 0.5) / w, (y + 0.5) / h), r, m); }, dirt = () => (NOISE() - 0.5) * 6;
  const eight = (u, v) => Math.max(Math.abs(u - 0.5), Math.abs(v - 0.5), (Math.abs(u - 0.5) + Math.abs(v - 0.5)) / Math.SQRT2), three = (u, v) => Math.min(v, (1 - v) / 2 - Math.abs(u - 0.5)); // how far inside of an eight-sided sign, or of a triangle that stands on its point
  face(FACE.stop, (u, v) => (eight(u, v) > 0.472 ? [236, 236, 232] : [186 + dirt(), 22, 28]), 0.42);
  face(FACE.yield, (u, v) => { const d = three(u, v); return d < 0.02 ? [236, 236, 232] : d < 0.15 ? [186 + dirt(), 22, 28] : [240, 240, 236]; }, 0.42);
  face(FACE.bus, (u, v) => (Math.min(u, v, 1 - u, 1 - v) < 0.03 ? [236, 236, 232] : [20, 62 + dirt(), 140]), 0.42);
  face(FACE.flag, (u, v) => { // fifty stars, thirteen stripes
    if (u < 0.4 && v < 7 / 13) { const x = u / 0.4 * 12, y = v * 13 / 7 * 10, i = Math.round(x), j = Math.round(y); return i > 0 && i < 12 && j > 0 && j < 10 && (i + j) % 2 === 0 && Math.hypot((x - i) * 0.9, y - j) < 0.36 ? [236, 236, 240] : [38, 42, 92]; }
    return Math.floor(v * 13) % 2 ? [236, 234, 230] : [178, 34, 48];
  }, 0.85, 0);
  face(FACE.bill, (u, v) => (Math.min(u * 3.4, v, (1 - u) * 3.4, 1 - v) < 0.035 ? [60, 62, 64] : v > 0.7 ? [232, 176, 30] : [24 + 22 * v, 30 + 40 * v, 44 + 60 * v]), 0.6);
  for (const name of NAMES) { const [x0, y0, w, h] = cell(name), [r, g, b, rough1, metal, dye = 0] = COLORS[name], wood = name === 'wood'; for (let x = 0; x < w; x++) { const vein = wood ? 0.72 + 0.5 * NOISE() : 1; for (let y = 0; y < h; y++) { const k = vein * (0.95 + 0.1 * NOISE()); put(x0 + x, y0 + y, [r * k, g * k, b * k], rough1, metal, dye); } } }
  return { size: W, rough, lean, color: lettered(color, W, [
    ['STOP', 128, 128, 88, 'white', 'ARIALNB.TTF'], ['YIELD', 384, 74, 40, '0xba161c', 'ARIALNB.TTF'], ['BUS', 608, 80, 84, 'white', 'ARIALNB.TTF'], ['STOP', 608, 168, 56, 'white', 'ARIALNB.TTF'],
    ['HONK IF YOU SEE A DRONE', 512, 366, 60, 'white', 'ariblk.ttf'], ['COLDBRICKS', 512, 512, 54, '0x181818', 'ariblk.ttf'],
  ]) };
}

/** Builds a shape out of closed pieces, each of them in one box of props.js, so nothing has to be cut. */
class Shape {
  position = []; normal = []; uv = []; index = [];
  corner(p, n, [u, v]) { this.position.push(...p); const l = Math.hypot(...n) || 1; this.normal.push(...n.map((x) => x / l)); this.uv.push(u / W, v / W); return this.uv.length / 2 - 1; }
  /** Where on the picture: a little inside of the square of a color. */
  spot(name, u, v) { const [x, y, w, h] = cell(name); return [x + 4 + (w - 8) * Math.max(0, Math.min(1, u)), y + 4 + (h - 8) * Math.max(0, Math.min(1, v))]; }
  /** A round bar from a to b, so thick at both ends, closed there. */
  bar(a, b, r0, r1, color, { sides = 10, ends = color } = {}) {
    const d = b.map((x, i) => x - a[i]), l = Math.hypot(...d), w = d.map((x) => x / l), e0 = Math.abs(w[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0], c0 = [e0[1] * w[2] - e0[2] * w[1], e0[2] * w[0] - e0[0] * w[2], e0[0] * w[1] - e0[1] * w[0]], m = Math.hypot(...c0), e = c0.map((x) => x / m), f = [w[1] * e[2] - w[2] * e[1], w[2] * e[0] - w[0] * e[2], w[0] * e[1] - w[1] * e[0]];
    const ring = (p, r, n, col, v) => Array.from({ length: sides + 1 }, (_, i) => { const t = 2 * Math.PI * i / sides, x = Math.cos(t), y = Math.sin(t), o = e.map((q, k) => q * x + f[k] * y); return this.corner(p.map((q, k) => q + r * o[k]), n ?? o, n ? this.spot(col, 0.5 + 0.45 * x, 0.5 + 0.45 * y) : this.spot(col, i / sides, v)); });
    const lo = ring(a, r0, null, color, 0), hi = ring(b, r1, null, color, 1), p = ring(a, r0, w.map((x) => -x), ends, 0), q = ring(b, r1, w, ends, 0);
    for (let i = 0; i < sides; i++) { this.index.push(lo[i], lo[i + 1], hi[i + 1], lo[i], hi[i + 1], hi[i]); if (i > 0 && i < sides - 1) { this.index.push(p[0], p[i + 1], p[i]); this.index.push(q[0], q[i], q[i + 1]); } }
    return this;
  }
  /** A box. front, back: a face of the picture there. */
  box([x0, x1], [y0, y1], [z0, z1], color, { front = null, back = null, part = [0, 0, 1, 1] } = {}) {
    const X = [x0, x1], Y = [y0, y1], Z = [z0, z1];
    for (let a = 0; a < 3; a++) for (const s of [0, 1]) {
      const n = [0, 0, 0]; n[a] = s ? 1 : -1; const b = (a + 1) % 3, c = (a + 2) % 3, print = a === 2 ? (s ? front : back) : null;
      const at = [[0, 0], [1, 0], [1, 1], [0, 1]].map(([i, j]) => { const k = [0, 0, 0]; k[a] = s; k[b] = i; k[c] = j; const p = [X[k[0]], Y[k[1]], Z[k[2]]]; if (!print) return this.corner(p, n, this.spot(color, i, j)); const [fx, fy, fw, fh] = print, u = s ? k[0] : 1 - k[0], v = 1 - k[1]; return this.corner(p, n, [fx + fw * (part[0] + part[2] * u), fy + fh * (part[1] + part[3] * v)]); });
      this.index.push(...(s ? [at[0], at[1], at[2], at[0], at[2], at[3]] : [at[0], at[2], at[1], at[0], at[3], at[2]]));
    }
    return this;
  }
  /** A flat sign with so many corners: a list of [x, y], counterclockwise as seen from the front. */
  sign(list, z0, z1, face, back = 'back') {
    const X = list.map((p) => p[0]), Y = list.map((p) => p[1]), [a, b, c, d] = [Math.min(...X), Math.max(...X), Math.min(...Y), Math.max(...Y)], [fx, fy, fw, fh] = face, fore = list.map(([x, y]) => this.corner([x, y, z1], [0, 0, 1], [fx + 2 + (fw - 4) * (x - a) / (b - a), fy + 2 + (fh - 4) * (1 - (y - c) / (d - c))])), rear = list.map(([x, y]) => this.corner([x, y, z0], [0, 0, -1], this.spot(back, (x - a) / (b - a), (y - c) / (d - c))));
    for (let i = 1; i + 1 < list.length; i++) { this.index.push(fore[0], fore[i], fore[i + 1]); this.index.push(rear[0], rear[i + 1], rear[i]); }
    list.forEach((p, i) => { const q = list[(i + 1) % list.length], n = [q[1] - p[1], p[0] - q[0], 0], k = [[p, z0], [q, z0], [q, z1], [p, z1]].map(([[x, y], z]) => this.corner([x, y, z], n, this.spot(back, 0.5, 0.5))); this.index.push(k[0], k[1], k[2], k[0], k[2], k[3]); });
    return this;
  }
  ball([x, y, z], r, color, n = 8) {
    const at = (i, j) => { const t = Math.PI * j / n, p = 2 * Math.PI * i / (2 * n), o = [Math.sin(t) * Math.cos(p), Math.cos(t), Math.sin(t) * Math.sin(p)]; return this.corner([x + r * o[0], y + r * o[1], z + r * o[2]], o, this.spot(color, i / (2 * n), j / n)); }, g = Array.from({ length: 2 * n + 1 }, (_, i) => Array.from({ length: n + 1 }, (_, j) => at(i, j)));
    for (let i = 0; i < 2 * n; i++) for (let j = 0; j < n; j++) this.index.push(g[i][j], g[i + 1][j + 1], g[i][j + 1], g[i][j], g[i + 1][j], g[i + 1][j + 1]);
    return this;
  }
}
const upright = (s) => s.box([-0.03, 0.03], [0, 1.2], [-0.06, -0.02], 'zinc'), around = (n, r, y, a0 = 0) => Array.from({ length: n }, (_, i) => [r * Math.cos(a0 + 2 * Math.PI * i / n), y + r * Math.sin(a0 + 2 * Math.PI * i / n)]);
/** The poles of a traffic light, its arm and its lights. */
function mast(long, heads) {
  const s = new Shape(), n = long > 8 ? 4 : 3, step = (long - 0.2) / n, up = (x) => 6.1 + 0.035 * x, thick = (x) => 0.1 - 0.05 * x / long;
  s.box([-0.2, 0.2], [0, 0.3], [-0.2, 0.2], 'zinc');
  for (const [a, b, p, q] of [[0.3, 2.5, 0.13, 0.12], [2.5, 4.6, 0.12, 0.11], [4.6, 6.9, 0.11, 0.095]]) s.bar([0, a, 0], [0, b, 0], p, q, 'zinc', { sides: 12 });
  for (let i = 0; i < n; i++) s.bar([-0.1 - i * step, up(i * step), 0], [-0.1 - (i + 1) * step, up((i + 1) * step), 0], thick(i * step) * 0.9, thick((i + 1) * step) * 0.9, 'zinc');
  for (const x of heads2(long, heads)) {
    const y = up(-x) - 0.76;
    s.box([x - 0.3, x + 0.3], [y - 0.66, y + 0.66], [0.1, 0.125], 'black').box([x - 0.18, x + 0.18], [y - 0.54, y + 0.54], [0.125, 0.3], 'yellow').box([x - 0.04, x + 0.04], [y + 0.5, y + 0.66], [0.09, 0.1], 'zinc');
    for (const [k, light] of ['redLight', 'yellowLight', 'greenLight'].entries()) { const h = y + 0.36 - 0.36 * k; s.bar([x, h, 0.29], [x, h, 0.31], 0.145, 0.145, light, { sides: 14 }); s.box([x - 0.16, x + 0.16], [h + 0.13, h + 0.15], [0.3, 0.42], 'black').box([x - 0.165, x - 0.15], [h - 0.02, h + 0.14], [0.3, 0.39], 'black').box([x + 0.15, x + 0.165], [h - 0.02, h + 0.14], [0.3, 0.39], 'black'); }
  }
  return s;
}
/** A wooden pole with a beam across that carries the wires. */
function logs() {
  const s = new Shape(), Y = [0, 2.9, 5.8, 8.7, 11.5], r = [0.17, 0.155, 0.14, 0.125, 0.11]; for (let i = 0; i < 4; i++) s.bar([0, Y[i], 0], [0, Y[i + 1], 0], r[i], r[i + 1], 'wood', { sides: 12, ends: 'end' });
  s.box([-1.2, 1.2], [10.68, 10.8], [0.125, 0.24], 'wood').box([-0.05, 0.05], [10.7, 10.78], [0.24, 0.25], 'zinc'); for (const x of [-1.12, 1.12]) s.bar([x, 10.8, 0.18], [x, 10.92, 0.18], 0.045, 0.045, 'porcelain', { sides: 8 }).bar([x, 10.92, 0.18], [x, 11.06, 0.18], 0.06, 0.035, 'porcelain', { sides: 8 });
  return s;
}
const OWN = {
  stop: () => upright(new Shape()).box([-0.03, 0.03], [1.2, 2.88], [-0.06, -0.02], 'zinc').sign(around(8, 0.38 / Math.cos(Math.PI / 8), 2.5, Math.PI / 8), -0.02, 0.01, FACE.stop),
  yield: () => upright(new Shape()).box([-0.03, 0.03], [1.2, 2.9], [-0.06, -0.02], 'zinc').sign([[0, 2.12], [0.45, 2.9], [-0.45, 2.9]], -0.02, 0.01, FACE.yield),
  busstop: () => upright(new Shape()).box([-0.03, 0.03], [1.3, 2.75], [-0.06, -0.02], 'zinc').box([-0.03, 0.03], [1.2, 1.3], [-0.06, -0.02], 'zinc').box([-0.23, 0.23], [2.1, 2.72], [-0.02, 0.01], 'back', { front: FACE.bus, back: FACE.bus }),
  signal: () => mast(6.6, 2), signal2: () => mast(11, 3),
  cobra: () => {
    const s = new Shape().box([-0.17, 0.17], [0, 0.35], [-0.17, 0.17], 'zinc'), R = [0.1, 0.088, 0.072, 0.058], Y = [0.35, 3.2, 6.1, 8.8]; for (let i = 0; i < 3; i++) s.bar([0, Y[i], 0], [0, Y[i + 1], 0], R[i], R[i + 1], 'zinc', { sides: 12 });
    const at = (t) => [0, 8.65 + 0.44 * Math.sin(t * Math.PI / 2), 0.08 + 1.86 * t]; for (let i = 0; i < 5; i++) s.bar(at(i / 5), at((i + 1) / 5), 0.032, 0.032, 'zinc', { sides: 8 });
    return s.box([-0.13, 0.13], [9.06, 9.2], [1.95, 2.45], 'can').box([-0.16, 0.16], [9.06, 9.16], [2.45, 2.7], 'can').box([-0.12, 0.12], [8.98, 9.06], [2.05, 2.62], 'lens');
  },
  pole: () => {
    return logs().bar([0.43, 8.55, 0], [0.43, 9.42, 0], 0.28, 0.28, 'can', { sides: 16 }).bar([0.43, 9.42, 0], [0.43, 9.5, 0], 0.28, 0.2, 'can', { sides: 16 }).bar([0.34, 9.46, 0.08], [0.34, 9.75, 0.08], 0.04, 0.03, 'porcelain', { sides: 8 }).bar([0.52, 9.46, -0.08], [0.52, 9.75, -0.08], 0.04, 0.03, 'porcelain', { sides: 8 }).box([0.15, 0.2], [8.8, 8.9], [-0.05, 0.05], 'zinc');
  },
  pole2: () => { // the lamp hangs over the road
    const s = logs(), at = (t) => [0.12 + 1.86 * t, 7.55 + 0.46 * Math.sin(t * Math.PI / 2), 0]; for (let i = 0; i < 5; i++) s.bar(at(i / 5), at((i + 1) / 5), 0.03, 0.03, 'zinc', { sides: 8 });
    return s.box([1.95, 2.45], [8.02, 8.16], [-0.13, 0.13], 'can').box([2.45, 2.7], [8.02, 8.12], [-0.16, 0.16], 'can').box([2.05, 2.62], [7.94, 8.02], [-0.12, 0.12], 'lens');
  },
  pole3: () => logs(),
  flagpole: () => {
    const s = new Shape(), Y = [0, 3, 6, 8.94], r = [0.062, 0.052, 0.042, 0.03]; for (let i = 0; i < 3; i++) s.bar([0, Y[i], 0], [0, Y[i + 1], 0], r[i], r[i + 1], 'white', { sides: 12 });
    s.ball([0, 9.01, 0], 0.09, 'gold');
    const n = 14, [fx, fy, fw, fh] = FACE.flag; for (const side of [1, -1]) for (let i = 0; i < n; i++) { const x = [0.09 + 2.26 * i / n, 0.09 + 2.26 * (i + 1) / n], k = [[0, 0], [1, 0], [1, 1], [0, 1]].map(([a, b]) => s.corner([x[a], 7.55 + 1.2 * b, 0.012 * side], [0, 0, side], [fx + 1 + (fw - 2) * (i + a) / n, fy + 1 + (fh - 2) * (1 - b)])); s.index.push(...(side > 0 ? [k[0], k[1], k[2], k[0], k[2], k[3]] : [k[0], k[2], k[1], k[0], k[3], k[2]])); }
    return s;
  },
  letterbox: () => {
    const s = new Shape().box([-0.05, 0.05], [0, 1.02], [-0.05, 0.05], 'wood'), n = 8, list = [[-0.1, 1.02], [0.1, 1.02], ...Array.from({ length: n + 1 }, (_, i) => [0.1 * Math.cos(Math.PI * i / n), 1.2 + 0.1 * Math.sin(Math.PI * i / n)])], front = list.map(([x, y]) => s.corner([x, y, 0.25], [0, 0, 1], s.spot('coat', 0.5 + 4 * x, y - 1))), back = list.map(([x, y]) => s.corner([x, y, -0.25], [0, 0, -1], s.spot('coat', 0.5 + 4 * x, y - 1)));
    for (let i = 1; i + 1 < list.length; i++) { s.index.push(front[0], front[i], front[i + 1]); s.index.push(back[0], back[i + 1], back[i]); }
    list.forEach((p, i) => { const q = list[(i + 1) % list.length], m = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2 - 1.2], o = i > 1 && i < list.length - 1, no = (a) => (o ? [a[0], a[1] - 1.2, 0] : i === 0 ? [0, -1, 0] : [m[0], 0, 0]), k = [[p, -0.25], [q, -0.25], [q, 0.25], [p, 0.25]].map(([a, z]) => s.corner([a[0], a[1], z], no(a), s.spot('coat', 0.5 + 2 * z, a[1] - 1))); s.index.push(k[0], k[1], k[2], k[0], k[2], k[3]); });
    return s.box([0.1, 0.115], [1.06, 1.32], [0.08, 0.1], 'red').box([0.115, 0.13], [1.24, 1.32], [0.04, 0.12], 'red').box([-0.13, -0.1], [1.1, 1.12], [0.1, 0.12], 'zinc').box([-0.02, 0.02], [1.19, 1.22], [0.249, 0.25], 'zinc');
  },
  hoop: () => {
    const s = new Shape().bar([0, 0, -1.1], [0, 1.7, -1.1], 0.06, 0.06, 'dark', { sides: 10 }).bar([0, 1.7, -1.1], [0, 3.35, -1.1], 0.06, 0.055, 'dark', { sides: 10 }).bar([0, 3.25, -1.1], [0, 3.25, -0.045], 0.035, 0.035, 'dark', { sides: 8 }).bar([0, 3.0, -1.1], [0, 3.1, -0.045], 0.03, 0.03, 'dark', { sides: 8 });
    s.box([-0.6, 0.6], [2.95, 3.75], [-0.04, 0.01], 'white'); for (const [a, b, c, d] of [[-0.6, 0.6, 2.95, 2.98], [-0.6, 0.6, 3.72, 3.75], [-0.6, -0.57, 2.98, 3.72], [0.57, 0.6, 2.98, 3.72], [-0.23, 0.23, 3.1, 3.13], [-0.23, 0.23, 3.42, 3.45], [-0.23, -0.2, 3.13, 3.42], [0.2, 0.23, 3.13, 3.42]]) s.box([a, b], [c, d], [0.01, 0.02], 'red');
    const n = 14, p = (i, r, y) => [r * Math.cos(2 * Math.PI * i / n), y, 0.31 + r * Math.sin(2 * Math.PI * i / n)]; for (let i = 0; i < n; i++) { s.bar(p(i, 0.225, 3.06), p(i + 1, 0.225, 3.06), 0.012, 0.012, 'orange', { sides: 5 }); s.bar(p(i, 0.222, 3.05), p(i + 1.6, 0.15, 2.63), 0.005, 0.005, 'net', { sides: 3 }); s.bar(p(i, 0.222, 3.05), p(i - 1.6, 0.15, 2.63), 0.005, 0.005, 'net', { sides: 3 }); }
    return s.box([-0.06, 0.06], [3.04, 3.08], [0.02, 0.09], 'orange');
  },
  billboard: () => {
    const s = new Shape(); for (const [a, b] of [[0, 2.8], [2.8, 5.6], [5.6, 8.3]]) s.bar([0, a, -0.5], [0, b, -0.5], 0.45, 0.45, 'zinc', { sides: 18 });
    for (let i = 0; i < 6; i++) for (let j = 0; j < 2; j++) { const x = [-7.3 + i * 14.6 / 6, -7.3 + (i + 1) * 14.6 / 6], y = [8.3 + 2.15 * j, 10.45 + 2.15 * j], m = (x[0] + x[1]) / 2; s.box(x, y, [-0.03, 0.05], 'back', { front: FACE.bill, part: [i / 6, (1 - j) / 2, 1 / 6, 0.5] }).box([m - 0.06, m + 0.06], y, [-0.33, -0.03], 'zinc').box(x, [y[0] + 1, y[0] + 1.14], [-0.5, -0.33], 'zinc'); }
    return s;
  },
};

/** Writes its pictures. One that is the same all over does not have to be large. */
function pictures(name, { size, ...p }) {
  const plain = (d) => d.every((v, i) => Math.abs(v - d[i % 3]) < 3), small = (d) => Buffer.alloc(3 * 64, d.subarray(0, 3));
  for (const [large, side] of [[true, size], [false, 8]]) { const some = Object.entries(p).filter(([, d]) => plain(d) !== large); if (some.length) show(name, Object.fromEntries(some.map(([k, d]) => [k, large ? d : small(d)])), side); }
}

const [file, ...names] = process.argv.slice(2), all = [...Object.keys(PACK), ...Object.keys(OWN)];
if (!file || !existsSync(file)) throw new Error('node tools/street.mjs street_objects_pack_1_revamped.glb [names...]');
let sum = 0;
const street = ownPicture();
mkdirSync('web/curb', { recursive: true });
for (const name of names.length ? names.filter((n) => n !== 'street') : all) {
  const m = PACK[name] ? await packed(file, name) : OWN[name]?.();
  if (!m) throw new Error(`What is a ${name}?`);
  const boxes = boxesOf(name), { position, normal, uv, part, index } = cut(m, boxes), gray = PACK[name] ? 0.33 : 0.09, own = PACK[name] ? m.pictures() : street;
  if (PACK[name]) pictures(`web/goods/${name}`, own);
  const f = fit(m, boxes), high = Math.max(...boxes.map((b) => b.p[1] + b.s[1] / 2)), low = await simpler(f, own, Math.max(0.03, high / 40)), many = f.index.length / 3, near = { position: f.position, normal: f.normal, uv: f.uv, index: f.index }, less = many > 700 ? low.fine(Math.max(420, Math.round(0.16 * many)), 0.02) : null, far = many > 120 && name !== 'billboard' ? low.plain(Math.min(150, Math.round(0.4 * many)), 0.08) : null; // a sign is its picture, also from far away
  const kb = [write(`web/goods/${name}.glb`, { all: { position, normal, uv, part, index } }, { gray }), write(`web/curb/${name}.glb`, { near, ...(less ? { less } : {}), ...(far ? { far } : {}) }, { gray })];
  sum += kb[0] + kb[1];
  console.log(`${name}: ${many} triangles became ${index.length / 3} in ${new Set(part.map((v) => v % PIECES)).size} pieces of ${boxes.length}, farther away ${less ? less.index.length / 3 : '-'} and ${far ? far.position.length / 9 : '-'}, ${kb.join(' and ')} KB`);
}
if (!names.length || names.includes('street')) show('web/goods/street', street, street.size);
console.log(`${sum} KB of shapes`);
