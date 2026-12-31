// The page with Newton on it, drawn onto any canvas like the radar: what pushes and pulls the drone right now, to scale, what that costs, and what happens if the engines quit. While something gets smashed: how hard that was.
import { FOOTPOUND, G, POUND, bodyOf, curve } from './newton.js';
import { LONG, feels } from './sums.js';

export const WIDE = 440, HIGH = 424;
const FONT = '"Cascadia Mono",Consolas,monospace', RAD = Math.PI / 180;

const comma = (x) => x.toLocaleString('en-US');
/** Three digits that matter, as people write them: 0.249, 5.83, 41.2, 1,240. */
export const three = (x) => { const a = Math.abs(x); return a >= 1000 ? comma(Number(x.toPrecision(3))) : a >= 100 ? String(Math.round(x)) : a >= 10 ? x.toFixed(1) : a >= 1 ? x.toFixed(2) : a === 0 ? '0' : x.toFixed(3); };
const BIG = [[1e12, 'T'], [1e9, 'G'], [1e6, 'M'], [1e3, 'K'], [1, '']];
/** 6290000 J is 6.29 MJ. */
export const large = (x, unit) => { const [k, p] = BIG.find(([k]) => Math.abs(x) >= k) ?? [1, '']; return `${three(x / k)} ${p}${unit}`; };
/** A weight or a force in pounds or tons, or in what the metric world says. */
export const heavy = (kg, metric = false) => (metric ? (kg >= 1000 ? `${three(kg / 1000)} T` : kg >= 1 ? `${three(kg)} KG` : `${Math.round(kg * 1000)} G`) : kg >= 907.2 ? `${three(kg / 907.18474)} TONS` : kg >= 0.4536 ? `${three(kg / POUND)} LB` : `${three(kg / POUND * 16)} OZ`);

export class Numbers {
  page = null; // 'flight', 'hit', or whatever goes on
  caution = null; // what is worth a look, as text
  #curve = null;
  #scale = null;
  #said = null;
  #due = 0;

  /** look(): the colors, flight(): see newton.js, sums: see sums.js, units(): see hud.js, smashing(): is something being smashed? */
  constructor({ look, flight, sums, units, smashing, lean }) { Object.assign(this, { look, flight, sums, units, smashing, lean }); }

  get showing() { return this.page ?? (this.smashing() && this.sums().hit ? 'hit' : 'flight'); }

  /** w pixels wide, and as high as HIGH goes with that. now: in seconds. */
  draw(c, w, now = performance.now() / 1000) {
    const k = w / WIDE, look = this.look();
    c.setTransform(k, 0, 0, k, 0, 0);
    c.fillStyle = look.field;
    c.fillRect(0, 0, WIDE, HIGH);
    c.textBaseline = 'middle';
    const pen = { c, look, face: globalThis.document?.documentElement.dataset.faa ? `"Flightdeck Oceanic S",${FONT}` : FONT };
    if (this.showing === 'hit') this.#hit(pen); else this.#flight(pen, now);
  }

  #say({ c, face }, text, x, y, color, { size = 12, at = 'left', bold = false, wide = 0 } = {}) {
    c.textAlign = at;
    c.fillStyle = color;
    c.font = `${bold ? 700 : 400} ${size}px ${face}`;
    if (wide) { const l = c.measureText(text).width; if (l > wide) c.font = `${bold ? 700 : 400} ${size * wide / l}px ${face}`; }
    c.fillText(text, x, y);
  }

  /** Two columns of what it is and how much of it. */
  #rows(pen, y, rows) {
    rows.forEach(([name, value, color], i) => {
      const x = 14 + (i % 2) * 212, v = y + Math.floor(i / 2) * 18;
      this.#say(pen, name, x, v, pen.look.dim, { size: 11 });
      this.#say(pen, value, x + 198, v, color ?? pen.look.text, { at: 'right', bold: true, wide: 116 });
    });
  }

  #arrow({ c }, x, y, dx, dy, color) {
    const l = Math.hypot(dx, dy);
    if (l < 2) return;
    const u = dx / l, v = dy / l, h = Math.min(8, l * 0.6);
    c.strokeStyle = c.fillStyle = color;
    c.lineWidth = 2.4;
    c.beginPath(); c.moveTo(x, y); c.lineTo(x + dx - u * h, y + dy - v * h); c.stroke();
    c.beginPath(); c.moveTo(x + dx, y + dy); c.lineTo(x + dx - u * h - v * h * 0.5, y + dy - v * h + u * h * 0.5); c.lineTo(x + dx - u * h + v * h * 0.5, y + dy - v * h - u * h * 0.5); c.fill();
  }

  /** The drone from one side, with everything that pulls at it, as long as it is strong. of([x, y, z]) -> how far to the right on the picture. */
  #forces(pen, x, title, f, of, tilt) {
    const { c, look } = pen, y = 86, mid = x + 103, up = (v) => [of(v) * this.#scale, -v[1] * this.#scale], ahead = f.body.wings ? -(f.push[0] * f.drag[0] + f.push[1] * f.drag[1] + f.push[2] * f.drag[2]) / Math.max(1e-6, Math.hypot(...f.drag)) : 0, main = f.body.wings ? f.drag.map((v) => -v / Math.max(1e-6, Math.hypot(...f.drag)) * ahead) : f.push;
    const push = up(main), lift = f.body.wings ? up(f.push.map((v, i) => v - main[i])) : null, pull = up([0, -f.weight, 0]), drag = up(f.drag), sure = f.body.prop && Math.hypot(...push) > 6; // wings carry it, and its engine only pushes it along
    c.strokeStyle = look.line;
    c.lineWidth = 1;
    c.strokeRect(x + 0.5, 6.5, 206, 158);
    this.#say(pen, title, x + 8, 18, look.dim, { size: 10 });
    c.save();
    c.translate(mid, y);
    c.lineJoin = 'round';
    c.rotate(sure ? Math.atan2(push[0], -push[1]) : tilt);
    c.strokeStyle = look.name;
    c.lineWidth = 3;
    if (f.body.prop) { c.beginPath(); c.moveTo(-25, 0); c.lineTo(25, 0); c.stroke(); c.lineWidth = 1.5; for (const s of [-25, 25]) { c.beginPath(); c.moveTo(s, 0); c.lineTo(s, -5); c.moveTo(s - 13, -5); c.lineTo(s + 13, -5); c.stroke(); } } else if (f.body.wings && title === 'SIDE VIEW') { c.lineWidth = 2; c.beginPath(); c.moveTo(34, 0); c.lineTo(-22, -5); c.lineTo(-30, -14); c.lineTo(-28, 4); c.closePath(); c.stroke(); } else if (f.body.wings) { c.lineWidth = 2; c.beginPath(); c.moveTo(-32, 2); c.lineTo(-5, 0); c.lineTo(0, -12); c.lineTo(5, 0); c.lineTo(32, 2); c.stroke(); c.beginPath(); c.arc(0, 0, 5, 0, 7); c.stroke(); } else { c.beginPath(); c.moveTo(-25, 0); c.lineTo(25, 0); c.stroke(); c.lineWidth = 1.5; for (const s of [-19, 19]) { c.beginPath(); c.moveTo(s - 5, 0); c.lineTo(s - 3, 9); c.lineTo(s + 3, 9); c.lineTo(s + 5, 0); c.stroke(); } }
    c.restore();
    this.#arrow(pen, mid, y, ...pull, look.dim);
    this.#arrow(pen, mid, y, ...drag, look.near);
    this.#arrow(pen, mid, y, ...push, look.ok);
    if (lift) this.#arrow(pen, mid, y, ...lift, look.name);
    const tip = ([a, b], text, color) => { const l = Math.hypot(a, b); if (l < 24) return; const s = Math.abs(a) > Math.abs(b) * 0.6 ? Math.sign(a) : 0; this.#say(pen, text, Math.max(x + 26, Math.min(x + 180, mid + a + a / l * 9 + s * 18)), y + b + b / l * 9, color, { size: 10, at: 'center' }); };
    if (lift) tip(lift, 'LIFT', look.name);
    tip(push, 'THRUST', look.ok); tip(pull, 'WEIGHT', look.dim); tip(drag, 'DRAG', look.near);
  }

  #flight(pen, now) {
    const { c, look } = pen, f = this.flight(), unit = this.units(), metric = unit.height[1] === 'M', speed = (v) => `${comma(Math.round(v * unit.speed[0]))} ${unit.speed[1]}`, high = (m) => `${comma(Math.round(m * unit.height[0]))} ${unit.height[1]}`;
    const most = Math.max(Math.hypot(...f.push), f.weight, Math.hypot(...f.drag)), want = 56 / most;
    this.#scale = this.#scale && Math.abs(Math.log(this.#scale / want)) < 3 ? this.#scale + (want - this.#scale) * 0.25 : want;
    const s = Math.sin(f.yaw), o = Math.cos(f.yaw);
    this.#forces(pen, 8, 'SIDE VIEW', f, ([x, , z]) => x * s - z * o, f.pitch);
    this.#forces(pen, 226, 'REAR VIEW', f, ([x, , z]) => x * o + z * s, f.roll);

    // what it costs to fly that fast
    const Y = 176, H = 70, r = f.rotors, top = Math.max(f.kind.modes.S.h, 1);
    c.strokeStyle = look.line;
    c.lineWidth = 1;
    c.strokeRect(8.5, Y + 0.5, 424, H);
    if (r) {
      const key = `${f.kind.id} ${f.air.rho.toFixed(2)}`;
      if (this.#curve?.key !== key) this.#curve = { key, ...curve(f.body, f.air.rho, top) };
      const q = this.#curve, high1 = Math.max(...q.list) * 1.08, X = (v) => 14 + 412 * Math.min(1, v / top), P = (p) => Y + H - 5 - (H - 22) * Math.min(1.12, p / high1);
      c.strokeStyle = look.text;
      c.lineWidth = 1.6;
      c.beginPath(); q.list.forEach((p, i) => (i ? c.lineTo(X(top * i / 60), P(p)) : c.moveTo(X(0), P(p)))); c.stroke();
      c.lineWidth = 1;
      c.strokeStyle = look.dim;
      const marks = [[q.longest, 'STAYS UP LONGEST'], [q.farthest, 'GOES FARTHEST']];
      for (const [v] of marks) { c.setLineDash([2, 3]); c.beginPath(); c.moveTo(X(v), Y + 17); c.lineTo(X(v), Y + H - 2); c.stroke(); c.setLineDash([]); }
      const room = X(q.farthest) - X(q.longest) > 130 || X(q.longest) < 150;
      this.#say(pen, `${marks[0][1]} ${Math.round(q.longest * unit.speed[0])}`, X(q.longest) + (room ? 4 : -4), Y + 24, look.dim, { size: 9.5, at: room ? 'left' : 'right' });
      this.#say(pen, `${marks[1][1]} ${Math.round(q.farthest * unit.speed[0])}`, X(q.farthest) + (X(q.farthest) > 320 ? -4 : 4), Y + (room ? 36 : 24), look.dim, { size: 9.5, at: X(q.farthest) > 320 ? 'right' : 'left' });
      c.fillStyle = look.ok;
      c.beginPath(); c.arc(X(f.fast), P(r.power), 4.2, 0, 7); c.fill();
      this.#say(pen, 'POWER TO STAY UP, BY SPEED', 14, Y + 9, look.dim, { size: 10 });
    } else { // jets: how close to the sound
      const X = (m) => 14 + 412 * Math.min(1, m / Math.max(1.2, 1.1 * top / f.air.sound)), end = Math.max(1.2, 1.1 * top / f.air.sound);
      this.#say(pen, 'MACH', 14, Y + 9, look.dim, { size: 10 });
      c.strokeStyle = look.dim;
      for (let m = 0; m <= end; m += end > 1.6 ? 0.5 : 0.2) { c.beginPath(); c.moveTo(X(m), Y + 40); c.lineTo(X(m), Y + 46); c.stroke(); this.#say(pen, m.toFixed(1), X(m), Y + 56, look.dim, { size: 10, at: !m ? 'left' : X(m) > 414 ? 'right' : 'center' }); }
      c.fillStyle = look.line; c.fillRect(X(0), Y + 28, 412, 10);
      c.fillStyle = f.mach > 1 ? look.near : look.ok; c.fillRect(X(0), Y + 28, X(f.mach) - X(0), 10);
      c.strokeStyle = look.name; c.lineWidth = 2; c.beginPath(); c.moveTo(X(1), Y + 23); c.lineTo(X(1), Y + 43); c.stroke(); c.lineWidth = 1;
    }

    if (now >= this.#due || !this.#said) { // numbers one can read stand still for a moment
      this.#due = now + 0.25;
      const warm = (t) => (metric ? `${Math.round(t)}°C` : `${Math.round(t * 1.8 + 32)}°F`), kn = (v) => Math.round(v * 1.94384), t = f.tail, e = f.fall.energy / FOOTPOUND, w = f.report, blows = w?.wind ? `${w.from === null ? 'VRB' : String(w.from).padStart(3, '0')}/${String(kn(w.wind)).padStart(2, '0')}` : 'CALM';
      this.caution = f.soft > 0.4 ? 'HOT AIR: IT IS GETTING SOFT' : r?.ring && !f.landed && f.power === 1 ? 'VORTEX RING: IT SINKS IN ITS OWN DOWNWASH' : f.fast > f.air.sound ? 'SUPERSONIC' : null;
      const load = (x) => (metric ? `${three(x / G)} KG/M²` : `${three(x / G / POUND * 0.09290304)} LB/FT²`);
      this.#said = [
        ['THRUST', heavy(Math.hypot(...f.push) / G, metric)], ['WEIGHT', heavy(f.body.kg, metric)],
        ['THRUST / WEIGHT', f.ratio.toFixed(2)], ['LOAD', `${f.g.toFixed(2)} G`],
        ...(r ? [['POWER', r.power > 2000 ? `${three(r.power / 745.7)} HP` : `${three(r.power)} W`], ['ROTORS', `${comma(Math.round(r.rpm / 10) * 10)} RPM`], ['BLADE TIPS', `MACH ${(r.fastest / f.air.sound).toFixed(2)}`], ['DISK LOADING', load(r.load)], ['DOWNWASH', speed(2 * r.down)]]
          : [['PUSH ON THE NOSE', load(f.q)], ['NOSE', warm(f.nose)], ['SHOCK CONE', f.cone ? `${f.cone.toFixed(0)}°` : 'NONE'], ['MACH', f.mach.toFixed(2)], ['SOUND', speed(f.air.sound)]]),
        ['AIRSPEED', speed(f.fast)],
        f.fire?.up > 0.8 ? ['THE AIR RISES', `${speed(f.fire.up)}, ${warm(f.air.temp - 273.15 + f.fire.hot)}`, look.near] : [`WIND ${blows}`, Math.abs(t) < 0.5 ? 'NO HELP' : `${t > 0 ? 'TAIL' : 'HEAD'} ${speed(Math.abs(t))}`], ['DENSITY ALT', high(f.air.thin)],
        ['TURN', Math.abs(f.turn) < 0.5 ? 'NONE' : `${Math.abs(f.turn).toFixed(1)}°/S ${f.turn > 0 ? 'R' : 'L'}`], ['RADIUS', f.radius && f.radius < 5000 && Math.abs(f.turn) >= 0.5 ? high(f.radius) : 'STRAIGHT'],
      ];
      this.quits = f.landed ? 'ON THE GROUND' : f.deep === null ? 'NO GROUND IN SIGHT' : `${f.fall.t.toFixed(1)} S, HITS AT ${speed(f.fall.v)}, ${metric ? large(f.fall.energy, 'J') : `${three(e)} FT-LB`}`;
      this.over = f.landed || f.deep === null || f.fall.energy < 11 * FOOTPOUND ? null : f.fall.energy < 25 * FOOTPOUND ? 'OVER THE FAA\'S 11 FT-LB FOR CATEGORY 2 OVER PEOPLE' : 'OVER THE FAA\'S 25 FT-LB FOR CATEGORY 3 OVER PEOPLE';
    }
    this.#rows(pen, 262, this.#said);
    const y = 262 + Math.ceil(this.#said.length / 2) * 18 + 4;
    this.#say(pen, 'ENGINES QUIT NOW', 14, y, look.dim, { size: 11 });
    this.#say(pen, this.quits, 424, y, look.name, { at: 'right', bold: true, wide: 280 });
    if (this.caution) this.#say(pen, this.caution, 14, y + 18, look.near, { bold: true, size: 11 }); else if (this.over) this.#say(pen, this.over, 14, y + 18, look.dim, { size: 10.5 });
  }

  /** The last seconds as a line, the newest on the right. list: a ring, end: where its newest is, both: does it swing to both sides? */
  #strip({ c, look }, y, h, list, end, most, both, color) {
    const n = list.length, X = (i) => 9 + 423 * i / (n - 1), base = both ? y + h / 2 : y + h - 2, up = (both ? h / 2 - 3 : h - 6) / most, step = Math.max(1, Math.floor(n / 846));
    c.strokeStyle = look.line;
    c.lineWidth = 1;
    c.strokeRect(8.5, y + 0.5, 424, h);
    for (let s = 2; s < LONG; s += 2) { const x = Math.round(432 - 424 * s / LONG) + 0.5; c.beginPath(); c.moveTo(x, y + h - 4); c.lineTo(x, y + h); c.stroke(); }
    c.strokeStyle = color;
    c.lineWidth = 1.3;
    c.beginPath();
    for (let i = 0; i < n; i += step) { let v = 0; for (let j = i; j < Math.min(n, i + step); j++) { const x = list[(end + 1 + j) % n]; if (Math.abs(x) > Math.abs(v)) v = x; } const p = base - v * up; if (i) c.lineTo(X(i), p); else c.moveTo(X(0), p); }
    c.stroke();
  }

  #hit(pen) {
    const { look } = pen, s = this.sums(), { hit } = s, unit = this.units(), metric = unit.height[1] === 'M', high = (m) => `${comma(Math.round(m * unit.height[0]))} ${unit.height[1]}`, speed = (v) => `${comma(Math.round(v * unit.speed[0]))} ${unit.speed[1]}`;
    if (!hit) { this.#say(pen, 'NOTHING WAS HIT YET', WIDE / 2, HIGH / 2, look.dim, { at: 'center' }); return; }
    const all = Math.max(hit.energy, s.peak), f = feels(s.needle.most), z = s.size, thrown = hit.kg > 0;
    this.#say(pen, thrown ? `${hit.name} AT ${speed(hit.v)}` : hit.name, 14, 20, look.name, { size: 16, bold: true, wide: 300 });
    if (thrown) this.#say(pen, hit.struck ? `${three(Math.round(hit.g))} G` : 'ON THE WAY', 426, 20, hit.struck ? look.text : look.dim, { size: 14, bold: true, at: 'right' });
    const big = (x, value, name) => { this.#say(pen, value, x, 48, look.text, { size: 17, bold: true, wide: 128 }); this.#say(pen, name, x, 66, look.dim, { size: 10 }); };
    big(14, large(all, 'J'), 'ENERGY');
    big(158, heavy(all / 4.184e6, metric), 'OF TNT HAVE AS MUCH');
    big(302, Number.isFinite(z) ? (Math.abs(z) < 0.05 ? '0.0' : z.toFixed(1).replace('-', '−')) : 'NONE', 'EARTHQUAKE MAGNITUDE');

    this.#say(pen, `IN MOTION: ${s.now.pieces ? `${comma(s.now.pieces)} PIECES, ${heavy(s.now.tons, metric)}, ${large(s.now.moving, 'J')}` : 'NOTHING'}`, 14, 88, look.dim, { size: 11 });
    this.#strip(pen, 98, 84, s.strip, s.end, Math.max(s.peak, 1000) * 1.02, false, look.ok);
    this.#say(pen, `GROUND UNDER YOU: ${three(s.needle.most)} MM/S AT MOST${hit.far ? `, ${high(hit.far)} AWAY` : ''}`, 14, 199, look.dim, { size: 11, wide: 412 });
    this.#strip(pen, 209, 94, s.needle.list, s.needle.end, Math.max(s.needle.most, 0.5) * 1.05, true, look.name);
    this.#say(pen, `INTENSITY ${f.level}: ${f.word}`, 14, 321, f.n >= 6 ? look.near : look.text, { bold: true });

    const part = s.bonds ? Math.min(1, s.broken / s.bonds) : 0, { c } = pen;
    this.#say(pen, 'JOINTS BROKEN', 14, 343, look.dim, { size: 11 });
    c.fillStyle = look.line; c.fillRect(120, 338, 150, 10);
    c.fillStyle = look.text; c.fillRect(120, 338, 150 * part, 10);
    this.#say(pen, `${comma(s.broken)} OF ${comma(s.bonds)}`, 426, 343, look.text, { at: 'right', bold: true, wide: 146 });
    this.#rows(pen, 366, [
      ['OUT OF PLACE', heavy(s.moved, metric)], ['MOMENTUM', thrown ? (metric ? large(hit.momentum, 'N·S') : `${three(hit.momentum / 4.4482216)} LB-S`) : 'NONE'],
      ['FASTEST PIECE', s.fastest ? speed(s.fastest.v) : 'NONE'], ['WHICH IS', s.fastest?.name ?? '-'],
      ['FARTHEST PIECE', s.farthest ? high(s.farthest.far) : 'NONE'], ['WHICH IS', s.farthest?.name ?? '-'],
    ]);
  }
}
