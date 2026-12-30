// What is written next to a plane, like on the scope of a controller or in plain words, and where: so that no two of them lie on top of each other, and none of them jumps around. Knows nothing of the screen.
import { FOOT, away } from './sky.js';
import { called } from './traffic.js';

const KNOT = 0.514444, MILE = 1852, HIGH = 18000;
export const STYLES = ['radar', 'plain', 'off'];
const TROUBLE = { 7500: 'HIJACK', 7600: 'NO RADIO', 7700: 'EMERGENCY' };

/** How high a plane is in feet over sea level, or by the standard pressure from 18,000 feet on, as everybody up there counts. */
export const feet = (p, sea = 0) => { const by = p.baro === null || p.baro === undefined ? null : p.baro / FOOT; return by !== null && by >= HIGH ? by : p.at?.h == null ? null : (p.at.h - sea) / FOOT; };
const arrow = (rate) => (rate > 1.5 ? '↑' : rate < -1.5 ? '↓' : ' ');

/** The lines next to a plane, the first one on top. style: radar: callsign, then hundreds of feet, up or down, tens of knots and the type, as on a STARS scope. plain: the same for everybody else. */
export function lines(p, { style = 'radar', sea = 0, far = null } = {}) {
  const h = feet(p, sea), name = p.call ?? (p.squawk && p.squawk !== '1200' ? p.squawk : p.type) ?? 'VFR', kt = p.speed / KNOT, out = [];
  if (p.trouble) out.push({ text: TROUBLE[p.squawk] ?? 'EMERGENCY', bad: true });
  out.push({ text: name });
  if (style === 'radar') out.push({ text: `${p.down ? 'GND' : h === null ? '---' : String(Math.max(0, Math.round(h / 100))).padStart(3, '0')}${arrow(p.rate)}${String(Math.round(kt / 10)).padStart(2, '0')}${p.type ? ` ${p.type}` : ''}` });
  else {
    out.push({ text: p.down ? `ON THE GROUND${kt > 3 ? ` · ${Math.round(kt)} KT` : ''}` : `${h === null ? '' : `${h >= HIGH && p.baro ? `FL${Math.round(h / 100)}` : `${(Math.round(h / 100) * 100).toLocaleString('en-US')} FT`}${arrow(p.rate).trim()} · `}${Math.round(kt)} KT` });
    out.push({ text: `${called(p)}${far === null ? '' : ` · ${(far / MILE).toFixed(far < 18520 ? 1 : 0)} NM`}` });
  }
  return out;
}

const WAYS = [[1, 1], [1, 0], [1, -1], [-1, 1], [-1, 0], [-1, -1], [0, 1], [0, -1]].map(([x, y]) => { const l = Math.hypot(x, y); return [x / l, y / l]; });

/** Puts every block next to its plane. */
export class Places {
  #was = new Map(); // which way each of them points

  /** list: [{ id, x, y: where the plane is, w, h: how large the block is }], all in the same unit, y upward, the most important first. reach: how long the line to it is. Gives each { x0, y0: its lower left corner, way: [x, y] }. */
  put(list, reach) {
    const boxes = [], kept = new Map();
    for (const t of list) {
      const was = this.#was.get(t.id);
      let best = null, least = Infinity;
      for (let i = 0; i < WAYS.length; i++) {
        const [a, b] = WAYS[i], ex = t.x + a * reach, ey = t.y + b * reach, x0 = a > 0.1 ? ex : a < -0.1 ? ex - t.w : ex - t.w / 2, y0 = b > 0.1 ? ey - (Math.abs(a) > 0.1 ? t.h / 2 : 0) : b < -0.1 ? ey - (Math.abs(a) > 0.1 ? t.h / 2 : t.h) : ey - t.h / 2;
        let bad = (was === undefined ? i * 0.02 : i === was ? 0 : 0.35);
        for (const q of boxes) { const x = Math.min(x0 + t.w, q.x1) - Math.max(x0, q.x0), y = Math.min(y0 + t.h, q.y1) - Math.max(y0, q.y0); if (x > 0 && y > 0) bad += 1 + 3 * x * y / (t.w * t.h); }
        for (const o of list) if (o !== t && o.x > x0 && o.x < x0 + t.w && o.y > y0 && o.y < y0 + t.h) bad += 0.6;
        if (bad < least) { least = bad; best = { x0, y0, way: WAYS[i], i }; }
      }
      boxes.push({ x0: best.x0, y0: best.y0, x1: best.x0 + t.w, y1: best.y0 + t.h });
      kept.set(t.id, best.i);
      Object.assign(t, best);
    }
    this.#was = kept;
    return list;
  }
}
