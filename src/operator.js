// The page of whoever watches the road: the message sign, how many cars there are, how dense and how fast, the letter for that, and a picture of the speed along the road over the last minutes, where one sees jams roll backward.

export const WIDE = 440, HIGH = 424;
const FONT = '"Cascadia Mono",Consolas,monospace', KEEP = 600, MPH = 2.236936, MILE = 1609.344, COLUMN = 25; // seconds in the picture; meters per cell, as commute.js counts
// The letters of a message sign: five dots wide, seven high, every number is a column from the left, its lowest bit is the dot on top.
const DOTS = Object.fromEntries('0:3E5149453E 1:00427F4000 2:4261514946 3:2141454B31 4:1814127F10 5:2745454539 6:3C4A494930 7:0171090503 8:3649494936 9:064949291E A:7E1111117E B:7F49494936 C:3E41414122 D:7F4141221C E:7F49494941 F:7F09090901 G:3E4149497A H:7F0808087F I:00417F4100 J:2040413F01 K:7F08142241 L:7F40404040 M:7F020C027F N:7F0408107F O:3E4141413E P:7F09090906 Q:3E4151215E R:7F09192946 S:4649494931 T:01017F0101 U:3F4040403F V:1F2040201F W:3F4038403F X:6314081463 Y:0708700807 Z:6151494543 -:0808080808 .:0060600000 /:2010080402 &:3649552250'.split(' ').map((g) => [g[0], g.slice(2).match(/../g).map((h) => parseInt(h, 16))]));
export const LINES = 3, LETTERS = 18;

/** The dots of a message: [column, row] each, on a sign of LETTERS x LINES. Every line stands in the middle. */
export function dots(lines) {
  const out = [];
  lines.slice(0, LINES).forEach((text, j) => {
    const t = [...text.toUpperCase().slice(0, LETTERS)], x0 = Math.floor((LETTERS * 6 - 1 - (t.length * 6 - 1)) / 2);
    t.forEach((g, i) => (DOTS[g] ?? []).forEach((bits, x) => { for (let y = 0; y < 7; y++) if (bits >> y & 1) out.push([x0 + i * 6 + x, j * 9 + y + 1]); }));
  });
  return out;
}

const miles = (m) => { const v = m / MILE; return v < 0.75 ? '1/2 MILE' : v < 1.25 ? '1 MILE' : `${Math.round(v)} MILES`; };
/** What a sign over this road says. blocked: what lies on it ('HOUSE'), or null. speed: along the road, -1 where nobody is, limit, at: which cell one stands at. */
export function message({ blocked, speed, limit, at = 0, crash = 0 }) {
  if (blocked) return [...(blocked.length + 11 > LETTERS ? [blocked, 'ON ROADWAY'] : [`${blocked} ${blocked === 'CRATER' ? 'IN' : 'ON'} ROADWAY`]), 'EXPECT DELAYS'].map((l) => l.slice(0, LETTERS));
  if (crash) return ['CRASH AHEAD', crash > 2 ? 'ROAD CLOSED' : 'KEEP LEFT', 'EXPECT DELAYS'];
  if (!speed?.length) return ['STAY ALERT', 'EYES ON THE ROAD'];
  let slow = 0, time = 0, far = 0;
  for (let i = at; i < speed.length; i++) { const v = speed[i] < 0 ? limit : Math.max(1, speed[i]); if (v < 0.45 * limit) slow += COLUMN; time += COLUMN / v; far += COLUMN; }
  if (slow > 250) return ['SLOW TRAFFIC', `NEXT ${miles(slow)}`, 'EXPECT DELAYS'];
  return far > 400 ? ['TRAVEL TIME', `${miles(far)} AHEAD`, `${Math.max(1, Math.round(time / 60))} MIN`] : ['STAY ALERT', 'EYES ON THE ROAD'];
}

/** How fast a pattern moves along the road, in meters per second, or null when there is none. rows: speeds along the road, one per second, the newest last. A jam rolls backward: below 0. */
export function wave(rows, limit, gap = 15) {
  if (rows.length < 150) return null;
  const n = rows[0].length, late = [], steps = gap / 5;
  for (let k = Math.max(0, rows.length - 240); k < rows.length; k += 5) { const r = Float32Array.from(rows[k]); let last = limit; for (let i = 0; i < n; i++) if (r[i] < 0) r[i] = last; else last = r[i]; late.push(r); }
  let all = 0; // what always is the same at a place, like the end of a jam at a ramp, says nothing about how it moves
  for (let i = 0; i < n; i++) { let mean = 0; for (const r of late) mean += r[i] / late.length; for (const r of late) { r[i] -= mean; all += r[i] ** 2; } }
  if (Math.sqrt(all / late.length / n) < 0.07 * limit) return null; // equally fast all the time: nothing to see
  let best = null, most = 0;
  for (let d = -5; d <= 5; d += 0.25) { // in cells
    let sum = 0, a2 = 0, b2 = 0;
    for (let k = 0; k + steps < late.length; k++) { const a = late[k], b = late[k + steps]; for (let i = 6; i < n - 7; i++) { const j = Math.floor(i + d), u = i + d - j, v = b[j] * (1 - u) + b[j + 1] * u; sum += a[i] * v; a2 += a[i] ** 2; b2 += v * v; } }
    const fits = sum / Math.sqrt(a2 * b2 || 1);
    if (fits > most) { most = fits; best = d; }
  }
  return most > 0.35 ? best * COLUMN / gap : null;
}

/** How long the longest line of standing cars is, in meters. row: speeds along the road, -1 where nobody is. */
export function queue(row, limit) {
  let best = 0, from = -1, empty = 0;
  row?.forEach((v, i) => {
    if (v >= 0 && v < 0.25 * limit) { if (from < 0) from = i; empty = 0; best = Math.max(best, i - from + 1); } else if (from >= 0 && (v >= 0 || ++empty > 2)) { from = -1; empty = 0; }
  });
  return best * COLUMN;
}

export class Operator {
  rows = []; // the speeds along the road, one row per second
  points = []; // [cars per hour and lane, cars per mile and lane] every half minute
  count = null;
  #road = null;
  #wave = null;
  #due = 0;

  /** look(): the colors, units(): see hud.js, way: see roadway.js, blocked(): what lies on the road, crash(): how many lanes are closed by cars. */
  constructor({ look, units, way, blocked = () => null, crash = () => 0 }) { Object.assign(this, { look, units, way, blocked, crash }); }

  /** What the worker counted. */
  hear({ speed, limit, count }) {
    const w = this.way.watched, key = w && `${w.name} ${w.way} ${w.long}`;
    if (key !== this.#road) { this.#road = key; this.rows = []; this.points = []; this.count = null; this.#wave = null; }
    this.limit = limit;
    this.rows.push(speed);
    if (this.rows.length > KEEP) this.rows.shift();
    if (count) { this.count = count; if (count.flow !== undefined) this.points.push([count.flow / count.lanes, count.density]); if (this.points.length > 60) this.points.shift(); }
    if (++this.#due % 10 === 0) this.#wave = wave(this.rows, limit);
  }

  /** What the sign says right now. */
  get says() { const w = this.way.watched; return message({ blocked: this.blocked(), crash: this.crash(), speed: this.rows.at(-1), limit: this.limit, at: w ? Math.floor(w.at / COLUMN) : 0 }); }

  #say({ c, face }, text, x, y, color, { size = 12, at = 'left', bold = false, wide = 0 } = {}) {
    c.textAlign = at;
    c.fillStyle = color;
    c.font = `${bold ? 700 : 400} ${size}px ${face}`;
    if (wide) { const l = c.measureText(text).width; if (l > wide) c.font = `${bold ? 700 : 400} ${size * wide / l}px ${face}`; }
    c.fillText(text, x, y);
  }

  /** The sign: a black field with amber dots. */
  sign(c, x, y, w, lines, { lit = '#fe930d', off = 'rgba(254,147,13,.07)' } = {}) {
    const k = w / (LETTERS * 6 + 3), h = k * (LINES * 9 + 2), r = k * 0.4, on = new Set(dots(lines).map(([i, j]) => j * 200 + i));
    c.fillStyle = '#050505';
    c.fillRect(x, y, w, h);
    for (let j = 0; j < LINES * 9; j++) for (let i = 0; i < LETTERS * 6 - 1; i++) { const is = on.has(j * 200 + i); c.fillStyle = is ? lit : off; c.beginPath(); c.arc(x + (i + 2) * k, y + (j + 1.5) * k, is ? r * 1.12 : r, 0, 7); c.fill(); }
    return h;
  }

  draw(c, w) {
    const k = w / WIDE, look = this.look(), pen = { c, look, face: globalThis.document?.documentElement.dataset.faa ? `"Flightdeck Oceanic S",${FONT}` : FONT }, { way } = this, road = way.watched, { count, limit } = this, unit = this.units(), metric = unit.height[1] === 'M', say = (...a) => this.#say(pen, ...a);
    c.setTransform(k, 0, 0, k, 0, 0);
    c.fillStyle = look.field;
    c.fillRect(0, 0, WIDE, HIGH);
    c.textBaseline = 'middle';
    const high = this.sign(c, 60, 8, 320, way.mode === 'off' ? ['TRAFFIC IS OFF'] : road ? this.says : ['STAY ALERT', 'EYES ON THE ROAD']), y0 = 8 + high + 16;
    if (way.mode === 'off' || !road) { say(way.mode === 'off' ? 'SWITCHED OFF' : way.trouble && !way.about ? `NO ANSWER: ${way.trouble}` : way.about ? 'NO ROAD CLOSE BY' : 'ASKING FOR THE ROADS...', WIDE / 2, y0 + 30, look.dim, { at: 'center', size: 13, wide: 400 }); return; }

    // which road, and what the counts say about it
    const name = [road.ref, road.name].filter(Boolean).join('  ').toUpperCase() || 'ROAD', speed = (v) => Math.round(v * (metric ? 3.6 : MPH)), per = metric ? 0.621371 : 1;
    say(`${name}, ${road.way}BOUND`, 14, y0, look.name, { size: 13, bold: true, wide: 300 });
    say(`${road.lanes} LANE${road.lanes > 1 ? 'S' : ''} · LIMIT ${speed(road.limit)}`, 426, y0, look.dim, { size: 11, at: 'right' });
    say(road.counted ? `REALLY ${Math.round(road.day / 100) * 100 >= 1000 ? (Math.round(road.day / 100) * 100).toLocaleString('en-US') : road.day} VEHICLES A DAY${road.both ? ', BOTH WAYS' : ''}` : 'NOBODY COUNTED HERE: A GUESS', 14, y0 + 16, look.dim, { size: 10 });

    // four numbers
    const y1 = y0 + 30, g = count?.grade, bad = g === 'F' ? look.bad : 'DE'.includes(g ?? '-') ? look.near : look.ok, boxes = [['FLOW', count ? Math.round(count.flow).toLocaleString('en-US') : '---', 'VEH/H'], ['SPEED', count?.speed ? speed(count.speed) : '---', metric ? 'KM/H' : 'MPH'], ['DENSITY', count ? (count.density * per).toFixed(0) : '---', metric ? 'VEH/KM/LANE' : 'VEH/MI/LANE']];
    boxes.forEach(([what, value, u], i) => { const x = 14 + i * 104; say(what, x, y1 + 6, look.dim, { size: 10 }); say(String(value), x, y1 + 27, look.name, { size: 24, bold: true, wide: 98 }); say(u, x, y1 + 45, look.dim, { size: 9 }); });
    say('LEVEL OF SERVICE', 426, y1 + 6, look.dim, { size: 10, at: 'right' });
    if (g === 'F') { c.fillStyle = look.bad; c.fillRect(388, y1 + 14, 38, 36); }
    say(g ?? '-', 407, y1 + 33, g === 'F' ? '#ffffff' : g ? bad : look.dim, { size: 30, bold: true, at: 'center' });

    // speed along the road, over time
    const y2 = y1 + 64, W = 288, H = HIGH - y2 - 34, n = this.rows[0]?.length ?? 0, X = 14;
    say(`SPEED ALONG ${miles(road.long).replace('1 MILE', 'A MILE')} OF IT, LAST 10 MINUTES`, X, y2, look.dim, { size: 9.5, wide: W });
    if (n) {
      this.pic ??= Object.assign(document.createElement('canvas'), { width: KEEP / 2 });
      const { pic } = this, p = pic.getContext('2d');
      if (pic.height !== n) pic.height = n;
      const d = p.createImageData(KEEP / 2, n), parts = [look.bad, look.near, look.ok].map((h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)));
      const from = KEEP - this.rows.length;
      for (let t = 0; t < KEEP / 2; t++) {
        const a = this.rows[2 * t - from], b = this.rows[2 * t + 1 - from];
        if (!a && !b) continue;
        for (let i = 0; i < n; i++) {
          const u = a?.[i] ?? -1, v = b?.[i] ?? -1, s = u < 0 ? v : v < 0 ? u : (u + v) / 2, o = 4 * ((n - 1 - i) * (KEEP / 2) + t);
          if (s < 0) continue;
          const q = Math.max(0, Math.min(1.999, (s / limit - 0.12) / 0.38)), j = Math.floor(q), f = q - j;
          for (let m = 0; m < 3; m++) d.data[o + m] = parts[j][m] + (parts[j + 1][m] - parts[j][m]) * f;
          d.data[o + 3] = 255;
        }
      }
      p.putImageData(d, 0, 0);
      c.imageSmoothingEnabled = false;
      c.drawImage(pic, X, y2 + 10, W, H);
      const at = y2 + 10 + H * (1 - road.at / road.long);
      c.strokeStyle = look.name; c.lineWidth = 1; c.beginPath(); c.moveTo(X + W, at); c.lineTo(X + W + 8, at); c.stroke();
      say('YOU', X + W + 11, at, look.name, { size: 10 });
    }
    c.strokeStyle = look.line ?? look.dim; c.lineWidth = 1; c.strokeRect(X + 0.5, y2 + 10.5, W, H);
    const rolls = this.#wave !== null && this.#wave < -0.8, stands = queue(this.rows.at(-1), road?.limit ?? 25), long = metric ? (stands < 1000 ? `${stands} M` : `${(stands / 1000).toFixed(1)} KM`) : stands < 400 ? `${Math.round(stands * 3.28084 / 50) * 50} FT` : `${(stands / MILE).toFixed(1)} MI`;
    say(rolls ? `JAMS ROLL BACK AT ${speed(-this.#wave)} ${metric ? 'KM/H' : 'MPH'}` : stands > 90 ? `QUEUE OF ${long}` : 'NO JAM', X, HIGH - 12, rolls || stands > 90 ? look.near : look.dim, { size: 11 });
    say(`${way.drove.toLocaleString('en-US')} ON THE ROAD`, 426, HIGH - 12, look.dim, { size: 11, at: 'right' });

    // flow against density, a point every half minute
    const x3 = 338, w3 = 88, h3 = 78, y3 = HIGH - 34 - h3, most = 2400, dense = 130;
    say('FLOW / DENSITY', x3 + w3, y3 - 9, look.dim, { size: 9.5, at: 'right' });
    c.strokeRect(x3 + 0.5, y3 + 0.5, w3, h3);
    this.points.forEach(([q, d], i) => { c.globalAlpha = 0.25 + 0.75 * (i + 1) / this.points.length; c.fillStyle = i === this.points.length - 1 ? look.name : look.dim; const r = i === this.points.length - 1 ? 3 : 1.8; c.beginPath(); c.arc(x3 + 3 + (w3 - 6) * Math.min(1, d / dense), y3 + h3 - 3 - (h3 - 6) * Math.min(1, q / most), r, 0, 7); c.fill(); });
    c.globalAlpha = 1;
  }
}
