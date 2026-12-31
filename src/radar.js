// A radar scope like the ones in the dark rooms under a tower (STARS): north up, the drone in the middle. The antenna turns once in 4.8 seconds, and every plane moves on when it was just looked at, not before. Behind each the last five
// spots where it was, ahead of it where it will be in a minute. Under all that lies, if one likes, the sectional or the low altitude chart. Draws onto any canvas: the one on the page, and the one that hangs next to one's seat in a headset.
import { COLORS } from './walls.js';
import { away, bearing } from './sky.js';
import { Places, feet } from './tags.js';

export const RANGES = [3, 6, 12, 20, 40], TURN = 4.8, HISTORY = 5;
const KNOT = 0.514444, MILE = 1852, RINGS = { 3: 1, 6: 2, 12: 5, 20: 5, 40: 10 }, CHARTS = { vfr: [8, 12], ifr: [7, 11] }, FONT = '"Cascadia Mono",Consolas,monospace', RAD = Math.PI / 180;

/** Where a spot lies on the flat map all charts use, as part of the whole world from 0 to 1. */
export const flat = ({ lat, lon }) => [(lon + 180) / 360, (1 - Math.asinh(Math.tan(lat * RAD)) / Math.PI) / 2];
/** Which squares of a chart one needs, rather finer than the picture: the coarse ones of the FAA are grainy. { z, list: [[x, y]], n: how many there are around the world }. meters: from the middle to the edge, px: as many pixels as that. */
export function squares(here, meters, px, [low, high]) {
  const round = 40075016.7 * Math.cos(here.lat * RAD), z = Math.max(low, Math.min(high, Math.round(Math.log2(round * px / meters / 256) + 0.5))), n = 2 ** z, [u, v] = flat(here), r = meters / round, list = [];
  for (let y = Math.floor((v - r) * n); y <= Math.floor((v + r) * n); y++) for (let x = Math.floor((u - r) * n); x <= Math.floor((u + r) * n); x++) if (y >= 0 && y < n) list.push([(x + n) % n, y, x]);
  return { z, n, list };
}
/** Was something looked at while the antenna turned from one way to another? In degrees. */
export const swept = (from, to, at) => ((at - from) % 360 + 360) % 360 < ((to - from) % 360 + 360) % 360;
/** Hundreds of feet with three digits, tens of knots with two, as in every data block. */
export const block = (ft, kt, down) => `${down ? 'GND' : ft === null ? 'XXX' : String(Math.max(0, Math.round(ft / 100))).padStart(3, '0')} ${String(Math.round(kt / 10)).padStart(2, '0')}`;

export class Radar {
  range = 12; // nautical miles from the middle to the edge
  chart = null; // 'vfr', 'ifr' or none
  wx = true; // rain and storms
  ahead = true; // lines to where they are in a minute
  spots = []; // where the planes are on the picture, for a click: [{ hex, x, y }]
  #blips = new Map();
  #looked = ''; // for which picture the strongest level was looked up
  #most = null;
  #antenna = null;
  #tiles = new Map();
  #maps = new Map(); // per size: what does not move, drawn once
  #places = new Places();

  /** skies: who flies there and whose air it is, here(): { lat, lon, h }, own(): { ft, agl, kt, way } of the drone, square(kind, z, x, y): one square of a chart as a picture, storms: see storms.js. */
  constructor({ skies, here, own, square, storms = null, store = globalThis.localStorage }) {
    Object.assign(this, { skies, here, own, square, storms, store });
    try { const k = JSON.parse(store?.getItem('drone_scope') ?? '{}'); if (RANGES.includes(k.range)) this.range = k.range; if (k.chart in CHARTS) this.chart = k.chart; if (k.wx === false) this.wx = false; } catch { /* then as usual */ }
  }

  #keep() { this.store?.setItem('drone_scope', JSON.stringify({ range: this.range, chart: this.chart, wx: this.wx })); }
  zoom(by) { this.range = RANGES[Math.max(0, Math.min(RANGES.length - 1, RANGES.indexOf(this.range) + by))]; this.#keep(); }
  weather() { this.wx = !this.wx; this.#keep(); }
  under(kind) { this.chart = this.chart === kind ? null : kind; this.#keep(); }

  /** The antenna turns on. now: in seconds. */
  turn(now) {
    const to = now / TURN * 360 % 360, from = this.#antenna ?? to - 359.9, here = this.here(), sea = this.skies.sky.sea ?? 0, planes = new Map([...this.skies.traffic.planes, ...(this.skies.extra ?? []).filter((p) => p.call).map((p) => [p.hex, p])]);
    this.#antenna = to;
    for (const [hex, p] of planes) {
      if (!p.at) continue;
      const known = this.#blips.get(hex);
      if (known && !swept(from, to, bearing(...away(here, p.at)))) continue;
      const trail = known ? [[known.lat, known.lon], ...known.trail].slice(0, HISTORY) : [];
      this.#blips.set(hex, { hex, lat: p.at.lat, lon: p.at.lon, ft: feet(p, sea), kt: p.speed / KNOT, way: p.at.track ?? p.at.way, call: p.call, type: p.type, squawk: p.squawk, down: p.down, trouble: p.trouble, trail });
    }
    for (const hex of this.#blips.keys()) if (!planes.has(hex)) this.#blips.delete(hex);
  }

  /** What it knows of one of them. */
  known(hex) { return this.#blips.get(hex); }

  #tile(kind, z, x, y) {
    const key = `${kind} ${z} ${x} ${y}`, had = this.#tiles.get(key);
    if (had) return had.pic;
    const t = { pic: null };
    if (this.#tiles.size > 160) this.#tiles.clear();
    this.#tiles.set(key, t);
    this.square(kind, z, x, y).then((pic) => { t.pic = pic; this.fresh = (this.fresh ?? 0) + 1; }, () => { setTimeout(() => { this.#tiles.delete(key); this.fresh = (this.fresh ?? 0) + 1; }, 20000); }); // and then the whole map is drawn again, that is what asks for it
    return null;
  }

  /** Everything that stays where it is: chart, rings, airspace, runways, fixes. */
  #map(w, look) {
    const { range, chart, skies: { sky } } = this, here = this.here(), R = w / 2, k = R / (range * MILE), step = 1.2 / k / 111000, key = [w, range, chart, this.wx && this.storms?.version, sky.version, this.fresh, Math.round(this.skies.east ?? 0), look.field, look.text, Math.round(here.lat / step), Math.round(here.lon / step)].join();
    let m = this.#maps.get(w);
    if (m?.key === key) return m.canvas;
    if (!m) this.#maps.set(w, m = { canvas: Object.assign(document.createElement('canvas'), { width: w, height: w }) });
    m.key = key;
    const c = m.canvas.getContext('2d'), px = w / 440, at = (lon, lat) => { const [e, n] = away(here, { lat, lon }); return [R + e * k, R - n * k]; }, say = (text, x, y, color, size = 10) => { c.fillStyle = color; c.font = `${size * px}px ${FONT}`; c.fillText(text, x, y); };
    c.globalAlpha = 1;
    c.fillStyle = look.field;
    c.fillRect(0, 0, w, w);
    if (chart) {
      const { z, n, list } = squares(here, range * MILE, R, CHARTS[chart]), [u, v] = flat(here), one = 40075016.7 * Math.cos(here.lat * RAD) * k; // the whole world in pixels
      c.globalAlpha = 0.62;
      c.imageSmoothingQuality = 'high';
      const X = (i) => Math.round(R + (i / n - u) * one), Y = (i) => Math.round(R + (i / n - v) * one); // on whole pixels, or one sees where they meet
      for (const [x, y, x0] of list) { const pic = this.#tile(chart, z, x, y); if (pic) c.drawImage(pic, X(x0), Y(y), X(x0 + 1) - X(x0), Y(y + 1) - Y(y)); }
      c.globalAlpha = 1;
    }
    if (this.wx && this.storms) { c.globalAlpha = chart ? 0.62 : 1; this.storms.paint(c, at); c.globalAlpha = 1; }
    c.lineWidth = px;
    c.strokeStyle = look.line;
    for (let r = RINGS[range]; r <= range; r += RINGS[range]) { c.beginPath(); c.arc(R, R, r * MILE * k, 0, 7); c.stroke(); }
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    for (let a = 0; a < 360; a += 10) { // the compass around it, magnetic as on every chart
      const t = (a + (this.skies.east ?? 0)) * RAD, s = Math.sin(t), o = Math.cos(t), long = a % 30 ? 5 : 9;
      c.strokeStyle = look.dim;
      c.beginPath(); c.moveTo(R + s * (R - 2 * px), R - o * (R - 2 * px)); c.lineTo(R + s * (R - (2 + long) * px), R - o * (R - (2 + long) * px)); c.stroke();
      if (!(a % 30)) say(String(a || 360).padStart(3, '0'), R + s * (R - 20 * px), R - o * (R - 20 * px), look.dim, 9);
    }
    if (!chart) for (const s of sky.spaces) { // on a chart it is there already
      c.strokeStyle = `#${(COLORS[s.class] ?? 0x9aa3ab).toString(16).padStart(6, '0')}`;
      c.globalAlpha = 0.8;
      c.setLineDash(s.class === 'D' || s.class === 'E' ? [5 * px, 4 * px] : []);
      for (const shape of s.shapes) for (const ring of shape) { c.beginPath(); ring.forEach(([x, y], i) => { const p = at(x, y); if (i) c.lineTo(...p); else c.moveTo(...p); }); c.stroke(); }
      c.setLineDash([]);
      c.globalAlpha = 1;
    }
    const inside = ([x, y]) => x > -20 && y > -20 && x < w + 20 && y < w + 20;
    for (const f of sky.fields) {
      const p = at(...f.at);
      if (!inside(p) || f.pad || (f.private && range > 6) || (!f.runways.length && range > 6)) continue;
      const big = f.icao?.startsWith('K') && sky.spaces.some((s) => s.id === f.id && /[BCD]/.test(s.class));
      for (const { ends: [a, b] } of f.runways) {
        const [x0, y0] = at(...a), [x1, y1] = at(...b), l = Math.hypot(x1 - x0, y1 - y0) || 1, u = [(x1 - x0) / l, (y1 - y0) / l];
        c.strokeStyle = look.text;
        c.lineWidth = Math.max(1.6 * px, 45 * k);
        c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y1); c.stroke();
        c.lineWidth = px;
        if (!big || chart) continue;
        c.strokeStyle = look.dim; // the way to it: a mark every mile, as one lines them up
        c.globalAlpha = 0.75;
        for (const [x, y, s] of [[x0, y0, -1], [x1, y1, 1]]) for (let i = 1; i <= 10; i++) { const q = i * MILE * k, r = (i === 5 || i === 10 ? 5 : 2.5) * px, X = x + s * u[0] * q, Y = y + s * u[1] * q; c.beginPath(); c.moveTo(X - s * u[0] * MILE * k * 0.55, Y - s * u[1] * MILE * k * 0.55); c.lineTo(X, Y); c.moveTo(X - u[1] * r, Y + u[0] * r); c.lineTo(X + u[1] * r, Y - u[0] * r); c.stroke(); }
        c.globalAlpha = 1;
      }
      if (!chart && (big || range <= 12)) say(f.id, p[0], p[1] + 11 * px, look.dim);
    }
    if (!chart) for (const n of sky.navaids) { const p = at(...n.at); if (!inside(p)) continue; c.strokeStyle = look.dim; c.beginPath(); for (let i = 0; i < 6; i++) c.lineTo(p[0] + 4 * px * Math.cos(i * RAD * 60), p[1] + 4 * px * Math.sin(i * RAD * 60)); c.closePath(); c.stroke(); say(n.id, p[0], p[1] - 9 * px, look.dim); }
    if (!chart && range <= 20) for (const f of sky.fixes) { const p = at(...f.at); if (!inside(p)) continue; c.strokeStyle = look.line; c.beginPath(); c.moveTo(p[0], p[1] - 3 * px); c.lineTo(p[0] + 3 * px, p[1] + 2 * px); c.lineTo(p[0] - 3 * px, p[1] + 2 * px); c.closePath(); c.stroke(); if (range <= 12) say(f.id, p[0], p[1] + 9 * px, look.line, 8.5); }
    return m.canvas;
  }

  /** Draws all of it, w pixels wide and high. now: in seconds. */
  draw(c, w, now = performance.now() / 1000) {
    const { skies, range } = this, { look: ink, weather, danger, set } = skies, look = { ...ink, line: '#2f4552' }, here = this.here(), R = w / 2, k = R / (range * MILE), px = w / 440, size = 11 * px, own = this.own(), face = globalThis.document?.documentElement.dataset.faa ? `"Flightdeck Oceanic S",${FONT}` : FONT; // in the colors of the FAA with its lettering, too
    c.font = `${size}px ${face}`;
    const glyph = c.measureText('0').width;
    const at = (lat, lon) => { const [e, n] = away(here, { lat, lon }); return [R + e * k, R - n * k]; };
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.drawImage(this.#map(w, look), 0, 0);
    c.textBaseline = 'middle';
    c.textAlign = 'left';
    const say = (text, x, y, color, bold = false) => { c.font = `${bold ? 700 : 400} ${size}px ${face}`; if (this.chart) { c.lineWidth = 3 * px; c.strokeStyle = look.field; c.lineJoin = 'round'; c.strokeText(text, x, y); } c.fillStyle = color; c.fillText(text, x, y); };

    const list = [], blink = now % 0.8 < 0.45;
    this.spots = [];
    for (const b of this.#blips.values()) {
      const [x, y] = at(b.lat, b.lon);
      if (Math.hypot(x - R, y - R) > R - 4 * px || (b.down && range > 6)) continue;
      const alarm = b.hex === danger?.hex, text = [b.call ?? (b.squawk === '1200' || !b.squawk ? 'VFR' : b.squawk), block(b.ft, b.kt, b.down)], more = Math.floor(now / 2.5) % 2 && b.type ? `${text[1].slice(0, 3)} ${b.type}` : text[1]; // the second line takes turns, like the real one
      b.trail.forEach(([la, lo], i) => { const [u, v] = at(la, lo); c.globalAlpha = 0.75 - 0.13 * i; c.fillStyle = '#5e8df6'; c.beginPath(); c.arc(u, v, 1.7 * px, 0, 7); c.fill(); });
      c.globalAlpha = 1;
      this.spots.push({ hex: b.hex, x: x / w, y: y / w });
      list.push({ id: b.hex, b, alarm, x, y: -y, text: [text[0], more], w: Math.max(7, text[0].length, 8) * glyph, h: 2 * size * 1.08, far: Math.hypot(x - R, y - R) });
    }
    const mine = ['CBRICK1', block(own.ft, own.kt, false)];
    list.sort((a, b) => b.alarm - a.alarm || a.far - b.far);
    list.unshift({ id: 'own', x: R, y: -R, text: mine, w: 7 * glyph, h: 2 * size * 1.08, own: true, alarm: Boolean(danger) });
    this.#places.put(list, 15 * px);
    for (const t of list) {
      const { x, b, alarm, own: me } = t, y = -t.y, bad = alarm || b?.trouble, color = bad ? look.bad : me ? look.name : b.call ? look.text : look.dim, [a, o] = t.way;
      if (this.ahead && !me && !b.down && b.kt > 40) { const l = b.kt * MILE / 60 * k; c.strokeStyle = look.dim; c.lineWidth = px; c.beginPath(); c.moveTo(x, y); c.lineTo(x + Math.sin(b.way * RAD) * l, y - Math.cos(b.way * RAD) * l); c.stroke(); }
      c.strokeStyle = color;
      c.lineWidth = px;
      c.beginPath(); c.moveTo(x + a * 5 * px, y - o * 5 * px); c.lineTo(x + a * 14 * px, y - o * 14 * px); c.stroke();
      c.fillStyle = color;
      if (me) { c.beginPath(); c.arc(x, y, 3 * px, 0, 7); c.fill(); c.strokeStyle = look.dim; c.beginPath(); c.arc(x, y, Math.max(7 * px, 0.75 * MILE * k), 0, 7); c.setLineDash([2 * px, 3 * px]); c.stroke(); c.setLineDash([]); c.strokeStyle = look.name; c.beginPath(); c.moveTo(x, y); c.lineTo(x + Math.sin(own.way * RAD) * 12 * px, y - Math.cos(own.way * RAD) * 12 * px); c.stroke(); } else { // what the beacon answers is a short bar across the way to the antenna, with the letter of whoever works it on top
        const f = Math.atan2(y - R, x - R) + Math.PI / 2;
        c.save(); c.translate(x, y); c.rotate(f); c.fillStyle = look.ok; c.fillRect(-4.5 * px, -1.3 * px, 9 * px, 2.6 * px); c.restore();
        c.textAlign = 'center'; say(b.call && !/^N\d/.test(b.call) ? 'A' : 'V', x, y, color, true); c.textAlign = 'left';
      }
      const top = -(t.y0 + t.h) + size * 0.54;
      if (bad && blink) say(alarm ? 'CA' : { 7500: 'HJ', 7600: 'RF' }[b.squawk] ?? 'EM', t.x0, top - size * 1.08, look.bad, true);
      t.text.forEach((l, i) => say(l, t.x0, top + i * size * 1.08, color, i === 0));
    }

    const z = new Date(), two = (n) => String(n).padStart(2, '0'), inches = weather?.pressure ? (weather.pressure * 0.02953).toFixed(2) : '--.--', { space, over } = skies.watch.now; // what stands in the corner
    const corner = [`${two(z.getUTCHours())}${two(z.getUTCMinutes())}/${two(z.getUTCSeconds())} ${inches}`, weather ? `${weather.id?.slice(1) ?? ''} ${weather.from === null ? 'VRB' : String(weather.from).padStart(3, '0')}${two(Math.round(weather.wind / KNOT))}KT` : '', `RNG ${range} RR ${RINGS[range]}${this.by ? ` ${this.by}` : ''}`, !set.planes && !skies.wants ? 'NO PLANES' : skies.invents ? `SIMULATED${skies.made.name ? ` ${skies.made.name}` : ''}` : skies.lost ? 'NO DATA' : ''];
    if (this.wx && this.storms) { const step = `${this.storms.version} ${range} ${Math.round(here.lat * 60)} ${Math.round(here.lon * 45)}`; if (step !== this.#looked) { this.#looked = step; this.#most = this.storms.knows(here.lat, here.lon) ? this.storms.most(here.lat, here.lon, range) : null; } corner.splice(3, 0, this.#most === null ? '' : this.#most ? `WX ${['', 'LIGHT', 'MODERATE', 'HEAVY', 'HEAVY', 'EXTREME', 'EXTREME'][this.#most]} ${this.#most}` : 'WX CLEAR'); }
    corner.filter(Boolean).forEach((l, i) => say(l, 8 * px, (12 + 13 * i) * px, l.startsWith('NO ') ? look.near : l.startsWith('SIM') ? look.dim : look.ok));
    if (space && over && blink) say('DEVIATION', 8 * px, w - 14 * px, look.near, true);
  }

  /** Which plane is there? x, y: from 0 to 1. */
  hit(x, y) { let best = null, near = 0.035; for (const s of this.spots) { const d = Math.hypot(s.x - x, s.y - y); if (d < near) { near = d; best = s.hex; } } return best; }
}
