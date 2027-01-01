// The walls of the buildings on the map without Google, painted by the program: strips one floor high, with windows the way each kind of building has them. The houses that break
// have real ones (real.js); this is what one sees of all the others. Runs in a worker, on a canvas.

import { BANDS } from './fuel.js';
import { dice } from './house.js';
import { dressed } from './real.js';

/** What each kind of building looks like: [the color of the wall, what it is made of, how wide and how high its windows are (parts of a floor), what is around them]. gap: from one window to the next, in meters, the same as in shells.js. */
const LOOKS = {
  house: { gap: 3, wall: ['#d9d6cc', '#c9cfd2', '#bfb59c', '#a9b3a4', '#8fa2b0', '#d8c99a', '#9c5a48', '#e4e2dc', '#8b8478', '#b7a28a'], made: 'boards', w: 0.95, h: [0.3, 0.78], trim: '#ecebe6', stone: [6] },
  shed: { gap: 4, wall: ['#b9b3a4', '#8f8a7d', '#a8543f', '#c9c7bf'], made: 'boards', w: 0.7, h: [0.45, 0.75], trim: '#dcdad2', few: 0.5 },
  flats: { gap: 3.2, wall: ['#8d4b3b', '#a0614c', '#b98f6d', '#7a4236', '#c2b39a', '#94836f'], made: 'brick', w: 1.35, h: [0.28, 0.78], trim: '#d6d1c4', stone: [0, 1, 2, 3, 4, 5] },
  office: { gap: 3.2, wall: ['#b9b5aa', '#8f9396', '#c8bfae', '#6f7a80', '#a7583f', '#d3cfc4'], made: 'slabs', w: 2.6, h: [0.26, 0.86], trim: '#777b7d' },
  glass: { gap: 3.2, wall: ['#4c6069', '#3d4f5e', '#56666a'], made: 'glass', w: 2.95, h: [0.1, 0.95], trim: '#8a9499' },
  shop: { gap: 4, wall: ['#b5a78f', '#8d4b3b', '#c9c4b8', '#77706a'], made: 'brick', w: 2.7, h: [0.12, 0.74], trim: '#4a4d50' },
  school: { gap: 3.2, wall: ['#9b5744', '#a8745a', '#c0ae90'], made: 'brick', w: 2.3, h: [0.3, 0.84], trim: '#d9d6cd' },
  works: { gap: 8, wall: ['#b8bcbd', '#c9c5b8', '#8d99a3', '#a49c8b', '#d8d7d2'], made: 'sheet', w: 2.4, h: [0.72, 0.86], trim: '#6e7376', few: 0.6 },
  parking: { gap: 6, wall: ['#b3afa5', '#a19d94'], made: 'slabs', w: 5.5, h: [0.38, 0.82], trim: '#8b8880', dark: true },
  canopy: { gap: 12, wall: BANDS.map(([, [wide]]) => `#${wide.toString(16).padStart(6, '0')}`), made: 'plain', w: 1, h: [0.4, 0.6], trim: '#cccccc', few: 0 },
  fins: { gap: 1.5, wall: ['#d9d6cc'], made: 'stone', w: 0.75, h: [0.14, 0.92], run: '#25282a' }, // these three are for all with five floors or more, and look like the walls that break, see windows() in blocks.js
  bands: { gap: 1.5, wall: ['#b8b4aa'], made: 'plain', w: 1.44, h: [0.25, 0.7], trim: '#33383b' },
  holes: { gap: 2.8, wall: ['#8d4b3b'], made: 'brick', w: 1.3, h: [0.25, 0.7], trim: '#55534e' },
  church: { gap: 4, wall: ['#a39c8e', '#8a5444', '#c6c0b2', '#7d7a74'], made: 'stone', w: 1.1, h: [0.2, 0.85], trim: '#d2cec3', round: true },
};

const mix = (hex, k, add = 0) => { const n = parseInt(hex.slice(1), 16), f = (s) => Math.max(0, Math.min(255, Math.round(((n >> s) & 255) * k + add))); return `rgb(${f(16)},${f(8)},${f(0)})`; };

const BRICKS = { brick: '#8d4b3b', oldbrick: '#7a4236', palebrick: '#b98f6d' };

/** Which strip a building gets: { kind, color }. */
export function looks({ kind, seed = 0, made = '', floors = 1, band, old = false }) {
  if (kind === 'canopy') return { kind, color: band ?? 0, gap: LOOKS.canopy.gap };
  if (floors > 4 && ['flats', 'office', 'school', 'shop'].includes(kind)) { // the same as when it breaks
    const [style, tint] = dressed({ floors, kind, made, old }, dice(seed)), k = { fins: 'fins', bands: 'bands', glass: 'glass' }[style] ?? 'holes';
    return { kind: k, color: k === 'glass' ? seed % LOOKS.glass.wall.length : tint ? `#${tint.toString(16).padStart(6, '0')}` : BRICKS[style] ?? BRICKS.brick, gap: LOOKS[k].gap };
  }
  let k = LOOKS[kind] ? kind : 'office';
  if (/glass/.test(made) || (k === 'office' && floors > 7 && seed % 5 < 2)) k = 'glass';
  const { wall, stone } = LOOKS[k], brick = /brick/.test(made) && k === 'house' ? 6 : null;
  return { kind: k, color: brick ?? ((/stone|concrete/.test(made) && !stone ? 2 : seed >>> 3) % wall.length), gap: LOOKS[k].gap };
}

/** What paint on the map without Google is like in daylight, see `drawn` in light.js: a little less colorful, and no brighter than things are. A camera makes white out of whatever is white in the sun. */
export const PAINT = { keep: 0.82, tone: [0.16, 0.172, 0.199] };
/** The color the walls of a building have there, for the pieces that come out of them (hues.js): red, green and blue, linear. Nothing for one of glass. */
export function wallColor(plan) {
  const { kind, color } = looks(plan);
  if (kind === 'glass' || kind === 'canopy') return null;
  const { wall } = LOOKS[kind], n = parseInt((typeof color === 'string' ? color : wall[color % wall.length]).slice(1), 16), rgb = [16, 8, 0].map((s) => { const v = ((n >> s) & 255) / 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }), gray = 0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2];
  return rgb.map((v, i) => (gray + (v - gray) * PAINT.keep) * PAINT.tone[i] * Math.PI);
}

/** Panes: which dots of the picture are glass, and of which window: that is what shines at night (light.js). 0: none, otherwise FIRST + STEP times its number, 0 to 11. */
export const PANE = { FIRST: 100, STEP: 12, MOST: 12, LAMP: 250 }; // LAMP: shines all night, whoever is at home
/** In the same place stands what the rest of a wall is made of, in very small numbers: from close up the card draws its boards and bricks itself, a dot of the picture is two inches wide (light.js). */
export const COURSES = { boards: 3, brick: 6, stone: 9, sheet: 12 };
/** Fills them in: boxes [x, y, wide, high, value] in dots, later ones over earlier ones. */
export function panes(boxes, size) {
  const out = new Uint8Array(size * size);
  for (const [x, y, w, h, v] of boxes) for (let j = Math.max(0, Math.round(y)), y1 = Math.min(size, Math.round(y + h)); j < y1; j++) out.fill(v, j * size + Math.max(0, Math.round(x)), j * size + Math.min(size, Math.max(Math.round(x), Math.round(x + w))));
  return out;
}

/** Paints one floor of a building, `long` meters of it, into a box of the picture. glass: a list the panes are added to. */
function strip(g, x0, y0, w, h, { kind, color }, long, roll, glass, from = 0) {
  if (kind === 'canopy') { // no wall at all: plain fields one over the other, the wide band, the thin one, the pumps, their screens, and the ceiling with its lamps
    const all = [...BANDS[color][1], 0x24272a, 0xf4f3ee], n = all.length;
    all.forEach((c, k) => { g.fillStyle = `#${c.toString(16).padStart(6, '0')}`; g.fillRect(x0, y0 + h * (n - 1 - k) / n, w, h / n); });
    glass?.push([x0, y0, w, h / n - 1, PANE.LAMP]);
    return;
  }
  const { gap, wall, made, w: wide, h: [lo, hi], trim, few = 1, dark, round, run } = LOOKS[kind], m = w / long, base = typeof color === 'string' ? color : wall[color % wall.length], brick = (made === 'brick' && !(typeof color === 'string' && !Object.values(BRICKS).includes(color))) || (kind === 'house' && color === 6);
  g.save();
  g.beginPath(); g.rect(x0, y0, w, h); g.clip();
  g.fillStyle = base; g.fillRect(x0, y0, w, h);
  const courses = COURSES[brick ? 'brick' : made === 'brick' ? 'stone' : made];
  if (courses) glass?.push([x0, y0, w, h, courses]);
  if (made === 'boards' && !brick) for (let y = 0; y < h; y += Math.max(2, h / 22)) { g.fillStyle = `rgba(0,0,0,${0.05 + 0.05 * roll()})`; g.fillRect(x0, y0 + y, w, Math.max(0.6, h / 90)); }
  if (brick || made === 'stone') { const s = brick ? 2 : 5; for (let k = 0; k < w * h / (s * s * 5); k++) { g.fillStyle = roll() < 0.5 ? 'rgba(0,0,0,.09)' : 'rgba(255,235,215,.09)'; g.fillRect(x0 + Math.floor(roll() * w / s) * s, y0 + Math.floor(roll() * h / s) * s, s * (1 + roll()), s * 0.8); } }
  if (made === 'sheet') for (let x = 0; x < w; x += Math.max(2, 0.35 * m)) { g.fillStyle = 'rgba(0,0,0,.07)'; g.fillRect(x0 + x, y0, Math.max(0.7, 0.05 * m), h); }
  if (made === 'slabs' || made === 'glass') { g.fillStyle = 'rgba(0,0,0,.10)'; g.fillRect(x0, y0, w, Math.max(1, h * 0.03)); for (let x = 0; x < long; x += gap) g.fillRect(x0 + x * m, y0, Math.max(0.7, 0.05 * m), h); }
  g.fillStyle = 'rgba(0,0,0,.05)'; for (let k = 0; k < 5; k++) g.fillRect(x0 + roll() * w, y0, roll() * 0.6 * m, h); // where rain ran down
  for (let c = gap / 2, k = 0; c < long; c += gap, k++) {
    const seen = roll() < few, lit = roll();
    if (!seen) continue;
    const a = x0 + (c - wide / 2) * m, b = y0 + (1 - hi) * h, ww = wide * m, hh = (hi - lo) * h, t = Math.max(1, 0.09 * m);
    if (run) { g.fillStyle = run; g.fillRect(a, y0, ww, h); glass?.push([a, y0, ww, h, 0]); } else { g.fillStyle = trim; g.fillRect(a - t, b - t, ww + 2 * t, hh + 2.2 * t); glass?.push([a - t, b - t, ww + 2 * t, hh + 2.2 * t, 0]); }
    const sky = g.createLinearGradient(0, b, 0, b + hh), deep = dark ? 0.35 : 1;
    if (dark) { sky.addColorStop(0, '#15171a'); sky.addColorStop(1, '#2a2c2e'); } else if (made === 'glass') { sky.addColorStop(0, mix('#9db7c6', 0.72 + 0.3 * lit)); sky.addColorStop(1, mix('#3f535e', 0.8 + 0.3 * lit)); } else { sky.addColorStop(0, mix('#5e6f79', 0.55 + 0.5 * lit)); sky.addColorStop(0.55, mix('#2b343a', 0.8 + 0.3 * lit)); sky.addColorStop(1, '#1d2326'); }
    g.fillStyle = sky;
    if (round) { g.beginPath(); g.moveTo(a, b + hh); g.lineTo(a, b + ww / 2); g.arc(a + ww / 2, b + ww / 2, ww / 2, Math.PI, 0); g.lineTo(a + ww, b + hh); g.fill(); } else g.fillRect(a, b, ww, hh);
    if (!dark && glass && a + ww > x0 && a < x0 + w) glass.push([Math.max(x0, a), b, Math.min(a + ww, x0 + w) - Math.max(x0, a), hh, PANE.FIRST + PANE.STEP * ((k + from) % PANE.MOST)]);
    if (!dark && !run && made !== 'glass' && lit > 0.62) { g.fillStyle = `rgba(226,220,204,${0.35 + 0.4 * (lit - 0.62)})`; const d = (0.25 + 0.5 * roll()) * hh; g.fillRect(a, b, ww, d); } // a blind
    g.fillStyle = trim;
    if (deep > 0.5) { const n = Math.max(1, Math.round(wide / 1.1)); for (let i = 1; i < n; i++) { g.fillRect(a + ww * i / n - t / 3, b, Math.max(0.8, t * 0.66), hh); if (glass && m > 6) glass.push([a + ww * i / n - t / 3, b, Math.max(1, t * 0.66), hh, 0]); } if (kind === 'house' || kind === 'flats') g.fillRect(a, b + hh * 0.5 - t / 3, ww, Math.max(0.8, t * 0.66)); }
    if (kind === 'house' && color % 3 === 0) { g.fillStyle = mix(base, 0.45); for (const x of [a - t - 0.34 * m, a + ww + t + 0.04 * m]) { g.fillRect(x, b, 0.3 * m, hh); glass?.push([x, b, 0.3 * m, hh, 0]); } } // shutters
    g.fillStyle = 'rgba(0,0,0,.16)'; g.fillRect(a, b, ww, Math.max(1, hh * 0.05));
  }
  const foot = g.createLinearGradient(0, y0 + h * 0.86, 0, y0 + h); foot.addColorStop(0, 'rgba(0,0,0,0)'); foot.addColorStop(1, 'rgba(0,0,0,.10)'); g.fillStyle = foot; g.fillRect(x0, y0 + h * 0.86, w, h * 0.14);
  g.restore();
}

/** A picture full of strips: `rows` of them, one over the other, in the box [x, y, wide, high] of a canvas of `size`. For every building there is one like it, as long as there is room. */
export class Facades {
  #rows = []; // the look of each
  glass = []; // see panes()
  constructor(g, [x, y, w, h], { rows, long, size, floors = 1, roll }) { Object.assign(this, { g, x, y, w, h, rows, long, size, floors, roll }); }

  /** How the walls of a building are painted: see `style` in shells.js. */
  style(plan) {
    const want = looks(plan), same = (r) => r.kind === want.kind && r.color === want.color;
    let i = this.#rows.findIndex(same);
    if (i < 0 && this.#rows.length < this.rows) { i = this.#rows.push(want) - 1; const high = this.h / this.rows; for (let f = 0; f < this.floors; f++) strip(this.g, this.x, this.y + i * high + f * high / this.floors, this.w, high / this.floors, want, this.long, this.roll, this.glass, 5 * f); }
    if (i < 0) i = this.#rows.findIndex((r) => r.kind === want.kind);
    if (i < 0) i = plan.seed % this.rows;
    const { x, y, w, h, rows, long, size } = this, high = h / rows, { gap } = LOOKS[this.#rows[i].kind], inset = 0.5;
    return { long, gap, at: (row, m, v) => [(x + inset + (w - 2 * inset) * Math.min(1, m / long)) / size, (y + i * high + inset + (high - 2 * inset) * (1 - v)) / size] };
  }
}

/** Leaves, light ones and dark ones between them: one square of the picture. */
export function leaves(g, x, y, s, [r, k, b], roll) {
  g.save(); g.beginPath(); g.rect(x, y, s, s); g.clip();
  g.fillStyle = `rgb(${r * 0.6},${k * 0.6},${b * 0.6})`; g.fillRect(x, y, s, s);
  for (const [many, big, dark, light] of [[1, 0.12, 0.55, 0.95], [2.6, 0.055, 0.45, 1.3]]) for (let i = 0; i < many * s; i++) { const q = dark + (light - dark) * roll(), d = Math.max(0.6, s * big * (0.6 + 0.8 * roll())); g.fillStyle = `rgba(${r * q},${k * q},${b * q},.7)`; g.beginPath(); g.arc(x + roll() * s, y + roll() * s, d, 0, 6.3); g.fill(); }
  g.restore();
}
