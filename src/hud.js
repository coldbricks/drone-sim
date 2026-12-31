// The instruments. Everything moves with the display (240 Hz) and is only written when it changed.
import { PALETTES, degrees, paint } from './heat.js';
const $ = (id) => document.getElementById(id);
export const UNITS = {
  US: { speed: [2.23694, 'MPH'], height: [3.28084, 'FT'], far: [1 / 1609.344, 'MI', 0.5] },
  ATC: { speed: [1.94384, 'KT'], height: [3.28084, 'FT'], far: [1 / 1852, 'NM', 0.5] },
  METRIC: { speed: [3.6, 'KM/H'], height: [1, 'M'], far: [1 / 1000, 'KM', 1] },
};
const DEG = 180 / Math.PI;
const old = new Map();
const put = (id, text) => { if (old.get(id) !== text) { old.set(id, text); $(id).textContent = text; } };
const move = (id, value) => { if (old.get(id + '@') !== value) { old.set(id + '@', value); $(id).setAttribute('transform', value); } };
const kind = (id, name) => { if (old.get(id + '#') !== name) { old.set(id + '#', name); $(id).setAttribute('class', name); } };

export const far = (m, u) => (m * u.far[0] >= u.far[2] ? `${(m * u.far[0]).toFixed(2)} ${u.far[1]}` : `${Math.round(m * u.height[0])} ${u.height[1]}`);
/** How fast it goes up or down, without a sign. v: m/s, name: of the units. Meters per second to a tenth, feet per minute to ten. */
export const climbs = (v, name) => (name === 'METRIC' ? Math.abs(v).toFixed(1) : (Math.round(Math.abs(v) * 196.85 / 10) * 10).toLocaleString('en-US'));
export const clock = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
export const lap = (s) => `${Math.floor(s / 60)}:${(s % 60).toFixed(1).padStart(4, '0')}`;

export class Hud {
  most = 16; // m/s

  constructor() {
    this.name = localStorage.getItem('drone_units') in UNITS ? localStorage.getItem('drone_units') : 'US';
    this.#tapes();
    $('hdgTape').innerHTML = Array.from({ length: 73 }, (_, i) => i * 10 - 180).map((d) => {
      const n = ((d % 360) + 360) % 360, x = d * 5;
      return `<path d="M${x} 34v${n % 30 ? -6 : -10}"/>` + (n % 30 ? '' : `<text x="${x}" y="18">${{ 0: 'N', 90: 'E', 180: 'S', 270: 'W' }[n] ?? String(n / 10).padStart(2, '0')}</text>`);
    }).join('');
  }

  turn = 0; // how far a compass points to the east of north here: headings are magnetic, like in every cockpit
  get u() { return UNITS[this.name]; }

  /** The fastest it will have to show, in m/s. */
  reach(most) { this.most = most; this.#tapes(); }

  #heatDue = 0;

  /** What the heat camera measures, over its picture. marker: whether it points at the hottest spot. */
  thermal(heat, marker) {
    const { on } = heat, now = performance.now(), us = this.name === 'US' || this.name === 'ATC';
    if ($('heat').hidden === on) $('heat').hidden = !on;
    if (!on || now < this.#heatDue) return;
    this.#heatDue = now + 110;
    const { span: { x: lo, y: hi }, hottest: h, middle, palette } = heat, near = h && Math.hypot((h.x - 0.5) * innerWidth, (h.y - 0.5) * innerHeight) < 80, show = Boolean(marker && h && !near); // right at the cross one number is enough
    put('midT', middle === null ? '' : degrees(near ? h.t : middle, us));
    put('heatTop', degrees(hi, us));
    put('heatLow', degrees(lo, us));
    put('palette', PALETTES[palette]);
    if ($('hottest').hidden === show) $('hottest').hidden = !show;
    if (show) { put('hotT', degrees(h.t, us)); $('hottest').style.translate = `${(h.x * innerWidth).toFixed(0)}px ${(h.y * innerHeight).toFixed(0)}px`; }
    if (old.get('ramp') === `${palette} ${Math.round(8 * (heat.hotFrom - lo) / (hi - lo))}`) return;
    old.set('ramp', `${palette} ${Math.round(8 * (heat.hotFrom - lo) / (hi - lo))}`);
    const c = $('ramp').getContext('2d'), n = $('ramp').height;
    for (let i = 0; i < n; i++) { const v = 1 - i / (n - 1); c.fillStyle = `rgb(${paint(palette, v, lo + v * (hi - lo) - heat.hotFrom).map((x) => Math.round(255 * x))})`; c.fillRect(0, i, 1, 1); }
  }

  nextUnits() {
    const names = Object.keys(UNITS);
    this.name = names[(names.indexOf(this.name) + 1) % names.length];
    localStorage.setItem('drone_units', this.name);
    this.#tapes();
    return this.name;
  }

  #tapes() {
    const metric = this.name === 'METRIC';
    const most = this.most * this.u.speed[0], [px, step, every] = most < 110 ? [5, 5, 10] : most < 500 ? [1.6, 10, 50] : [0.3, 100, 200]; // pixels per unit of speed: a fast drone has a longer tape
    this.sp = px;
    this.hp = metric ? 3 : 1; // and per unit of height
    const line = (n, step, every, px, side) => Array.from({ length: n }, (_, i) => i * step).map((v) => `<path d="M${side} ${-v * px}h${(side ? -1 : 1) * (v % every ? 7 : 13)}"/>` + (v % every ? '' : `<text x="${side ? side - 18 : 18}" y="${-v * px + 5}" text-anchor="${side ? 'end' : 'start'}">${v}</text>`)).join('');
    $('spdTape').innerHTML = line(Math.ceil(Math.max(160, most * 1.15) / step) + 1, step, every, px, 90);
    this.page = null; // the tape of heights is drawn piece by piece, it can get long
    put('spdUnit', this.u.speed[1]);
    put('altUnit', this.u.height[1]);
  }

  /** The piece of the tape of heights around this one. */
  #paper(alt) {
    const metric = this.name === 'METRIC', [step, every, long] = metric ? [5, 20, 400] : [20, 100, 1200], page = Math.floor(alt / long);
    if (page === this.page) return;
    this.page = page;
    $('altTape').innerHTML = Array.from({ length: 2 * long / step + 1 }, (_, i) => (page - 0.5) * long + i * step).map((v) => `<path d="M0 ${-v * this.hp}h${v % every ? 7 : 13}"/>` + (v % every ? '' : `<text x="18" y="${-v * this.hp + 5}">${v}</text>`)).join('');
  }

  /** d: drone, more: { above, home, ring, sticks, found, place } */
  draw(d, { above, home, ring, sticks, found, earth, light }) {
    const { speed, height } = this.u, v = Math.hypot(d.vel.x, d.vel.z) * speed[0], alt = (d.pos.y - d.home.y) * height[0];
    move('spdTape', `translate(0 ${(150 + v * this.sp).toFixed(1)})`);
    put('spdNow', String(Math.round(v)));
    this.#paper(alt);
    move('altTape', `translate(0 ${(150 + alt * this.hp).toFixed(1)})`);
    put('altNow', String(Math.round(alt)));
    const ground = above === Infinity ? null : above * height[0], limit = 400 * 0.3048 * height[0];
    // the ground on the tape, and the FAA's 400 feet above it
    move('altGround', `translate(0 ${ground === null ? 900 : Math.min(900, 150 + ground * this.hp).toFixed(1)})`);
    move('altLimit', `translate(0 ${ground === null ? -900 : Math.max(-900, 150 + (ground - limit) * this.hp).toFixed(1)})`);
    kind('altNow', ground !== null && ground > limit ? 'now over' : 'now');
    put('vs', Math.abs(d.vel.y) < 0.05 ? 'LEVEL' : `${d.vel.y > 0 ? '▲' : '▼'} ${climbs(d.vel.y, this.name).replace(',', '')}`);

    const hdg = ((d.yaw * DEG - this.turn) % 360 + 360) % 360, px = (b) => { const o = ((b - this.turn - hdg + 900) % 360) - 180; return Math.max(-248, Math.min(248, o * 5)); };
    move('hdgTape', `translate(${(260 - hdg * 5).toFixed(1)} 0)`);
    put('hdgNow', String(Math.round(hdg) % 360 || 360).padStart(3, '0'));
    move('hdgHome', `translate(${(260 + px(home.bearing)).toFixed(1)} 0)`);
    kind('hdgHome', home.dist > 3 ? 'homebug' : 'homebug gone');
    kind('hdgRing', ring ? 'ringbug' : 'ringbug gone');
    if (ring) move('hdgRing', `translate(${(260 + px(ring.bearing)).toFixed(1)} 0)`);

    put('home', far(home.dist, this.u));
    put('agl', above === Infinity ? '---' : `${Math.round(above * height[0])} ${height[1]}`);
    put('cam', `${d.gimbal > 0 ? '+' : ''}${Math.round(d.gimbal)}°`);
    const lens = d.kind.lenses?.findLast(([x]) => d.zoom >= x - 0.01);
    put('zoomOf', lens ? `ZOOM ${lens[1].split(' ', 2).join(' ')}` : 'ZOOM');
    put('zoom', `${d.zoom.toFixed(1)}×`);
    put('time', clock(d.time));
    put('lightNow', light);
    put('pos', `${earth.lat.toFixed(5)} ${earth.lon.toFixed(5)}`);
    for (const [id, x, y] of [['stickL', sticks.yaw, sticks.throttle], ['stickR', sticks.roll, sticks.pitch]]) move(id, `translate(${(36 + x * 28).toFixed(1)} ${(36 - y * 28).toFixed(1)})`);

    for (const side of ['front', 'back', 'left', 'right', 'up']) {
      const s = found?.[side], close = s && s.dist < 8;
      kind('n_' + side, !close ? 'arc gone' : s.dist < 3 ? 'arc bad' : s.dist < 5 ? 'arc warn' : 'arc');
      if (close) put('t_' + side, `${side === 'up' ? 'ABOVE ' : ''}${Math.round(s.dist * height[0])} ${height[1]}`);
    }
  }
}

/** One line in the middle: what just happened, or what to do. */
let timer = 0;
export function say(text, level = '', seconds = 4) {
  const s = $('say');
  clearTimeout(timer);
  s.textContent = text;
  s.className = level;
  s.hidden = !text;
  if (seconds) timer = setTimeout(() => { s.hidden = true; }, seconds * 1000);
}
