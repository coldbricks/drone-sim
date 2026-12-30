// What one reads in the headset: a screen on top of the two hands, like the phone on a remote. The numbers that matter in the view. What the buttons do right now, right next to them. And a menu to point at.
import { Matrix4, Quaternion, Vector3 } from 'three';
import { Board, box, write } from './board.js';
import { heading } from './seat.js';

const _x = new Vector3(), _y = new Vector3(), _z = new Vector3(), _p = new Vector3(), _q = new Quaternion(), _m = new Matrix4(), UP = new Vector3(0, 1, 0);
const COLORS = ['bg', 'panel', 'recess', 'card', 'border', 'borderHi', 'text', 'muted', 'dim', 'brand', 'bright', 'second', 'ok', 'caution', 'alarm', 'info'], LEVELS = { good: 'ok', warn: 'caution' };
const RAD = Math.PI / 180;
/** So far under the middle of the view is the line with who made the world: right at the lower edge of what one sees. lens: how an eye looks into the world, as WebXR gives it. */
export const lowest = (lens) => (lens ? Math.max(36 * RAD, Math.min(47 * RAD, Math.atan((1 - lens[9]) / lens[5]) - 5 * RAD)) : 42 * RAD);
const SIDE = 34, ACROSS = 4, DOWN = 5, W = 1400, H = 960, TOP = 120, GAP = 18; // the menu, in pixels
/** Where every tile of a page goes, in pixels: { x, y, w, h }. across: so many columns. A tile may be several of them wide. Five rows, or more when there is more on it: nothing may fall off its end. */
export function tiles(items, across = ACROSS) {
  const one = (W - GAP * (across + 1)) / across, at = [];
  let col = 0, row = 0;
  for (const it of items) {
    const n = Math.min(across, it?.wide ?? 1);
    if (col + n > across) { col = 0; row++; }
    at.push([col, row, n]);
    col += n;
  }
  const down = Math.max(DOWN, row + 1), h = (H - TOP - GAP * (down + 1)) / down;
  return at.map(([x, y, n]) => ({ x: GAP + x * (one + GAP), y: TOP + GAP + y * (h + GAP), w: n * one + (n - 1) * GAP, h }));
}

/** What is too long for one line, in two of about the same length. */
export function inTwo(text, most = 52) {
  if (text.length <= most) return [text];
  const gaps = [...text].flatMap((c, i) => (c === ' ' ? [i] : [])), at = gaps.reduce((a, b) => (Math.abs(b - text.length / 2) < Math.abs(a - text.length / 2) ? b : a), gaps[0] ?? text.length);
  return [text.slice(0, at), text.slice(at + 1)].filter(Boolean);
}

/** Text in lines of at most so many letters, broken where a new part begins if that is possible. */
export function wrap(text, most = 96) {
  const out = [''];
  for (const word of text.split(' ')) { const l = out.at(-1), more = l ? `${l} ${word}` : word; if (more.length <= most) out[out.length - 1] = more; else out.push(word); }
  return out.map((l) => l.replace(/^· | ·$/g, '')).filter(Boolean);
}

export class Cabin {
  page = null; // which page of the menu is open, or null
  ink = {};
  looked = 0; // 0 to 1: does one look at the screen in the hands?
  live = null; // what the drone's own camera sees: then that is on it
  along = 0; // how far along the tile the hand points, 0 to 1: for knobs one drags
  knob = null; // the one that is held right now
  wants = { screen: 1, labels: 1 }; // see wishes.js
  #screen = new Board(1024, 600, 0.25, 10);
  #glass = new Board(1400, 300, 1.15, 8);
  #menu = new Board(W, H, 0.68, 12);
  #tag = new Board(420, 120, 0.42, 7); // hangs over the drone when it is far away
  #radar = new Board(640, 640, 0.6, 9); // a scope to the left of the seat, when one wants it, and Newton's page to the right
  #newton = new Board(660, 636, 0.6, 9);
  #needles = new Board(800, 800, 1.1, 9); // of an instrument approach, in the middle of the view
  #aim = new Board(192, 192, 0.06, 13); // the crosshair, where the hand points on the menu
  #tapped = 0;
  #credit = new Board(1600, 40, 0.8, 8); // who made the world: Google wants that to be seen, and nobody wants it in front of them. One small line at the lower edge of what one sees
  #low = new Quaternion(); // where that is: it follows the head, a bit late
  #keys = { left: new Board(480, 330, 0.115, 11), right: new Board(480, 330, 0.115, 11) };
  #tiles = [];
  #over = -1;
  #far = 0;
  #skin = 0;
  #turn = 0;

  constructor(vr) { this.vr = vr; vr.room.add(this.#screen, this.#glass, this.#credit, this.#menu, this.#aim, this.#tag, this.#radar, this.#newton, this.#needles, this.#keys.left, this.#keys.right); }

  colors(css) { for (const c of COLORS) this.ink[c] = css(`--${c}`); this.#skin++; }

  /** Opens a page in front of the eyes, or closes the menu with null. */
  open(page) {
    const { vr: { head } } = this, m = this.#menu;
    if (page && !this.page) {
      const a = heading(head.q);
      m.position.set(-Math.sin(a) * 0.78, -0.12, -Math.cos(a) * 0.78).add(head.p);
      this.#toward(m, head.p);
    }
    this.page = page;
    this.#over = -1;
    m.visible = Boolean(page);
  }

  /** The tile the hand points at. */
  get chosen() { return this.#tiles[this.#over] ?? null; }

  /** What is on the menu right now. */
  get names() { return this.#tiles.map((t) => t?.name ?? ''); }

  /** Where the middle of a button is, in the room, or null when it is not on this page. */
  find(name) {
    const t = this.#tiles.find((x) => x?.name === name), m = this.#menu;
    return t ? new Vector3(((t.x + t.w / 2) / W - 0.5) * m.wide, (0.5 - (t.y + t.h / 2) / H) * m.high, 0).applyQuaternion(m.quaternion).add(m.position) : null;
  }

  /** Is there a crosshair on the menu right now? */
  get aimed() { return this.#aim.visible; }

  /** Somebody took what the hand points at. */
  tap() { this.#tapped = performance.now(); }

  /** How far away the menu is where the hand points at it, or 0. */
  get touched() { return this.#far; }

  /** Turns a board to the eyes. along: which way its lower edge runs, if that is not level. */
  #toward(b, eye, along = null) {
    _z.copy(eye).sub(b.position).normalize();
    _x.copy(along ?? _y.crossVectors(UP, _z));
    _x.addScaledVector(_z, -_x.dot(_z)).normalize();
    b.quaternion.setFromRotationMatrix(_m.makeBasis(_x, _y.crossVectors(_z, _x), _z));
  }

  /** Once per picture. seat: where one sits, now: what there is to read, pages: what is in the menu. glass: numbers in the view, too? */
  tick(seat, now, pages, glass) {
    const { vr: { hands: { left, right }, head } } = this, side = _p.set(1, 0, 0).applyQuaternion(head.q).setY(0).normalize().clone();
    // the screen sits on top of the hands, however they are held. With one hand it sits on that one
    const s = this.#screen, both = left.there && right.there && left.p.distanceTo(right.p) < 0.6;
    let seen = 0;
    s.visible = (left.there || right.there) && (this.wants.screen || Boolean(this.live)); // without it one could not see at all where the drone looks
    if (s.visible) {
      s.position.copy(both ? left.p : left.there ? left.p : right.p);
      if (both) s.position.add(right.p).multiplyScalar(0.5);
      s.position.y += s.high / 2 + 0.06;
      s.position.addScaledVector(_y.crossVectors(UP, side), 0.06); // a little ahead of the thumbs
      this.#toward(s, head.p, both ? _y.copy(right.p).sub(left.p) : side);
      const off = _y.copy(s.position).sub(head.p).angleTo(_z.set(0, 0, -1).applyQuaternion(head.q)); // it is there when one looks at it. Otherwise it would hang in front of the world
      seen = Math.min(1, Math.max(0, (0.52 - off) / 0.12));
      s.fade = seen;
      s.under(this.live, 32, 16, 960, 540);
    }
    for (const [name, h, to] of [['left', left, -1], ['right', right, 1]]) {
      const b = this.#keys[name];
      b.visible = h.there && now.keys[name].length > 0 && this.wants.labels > 0;
      if (!b.visible) continue;
      b.position.copy(h.p).addScaledVector(side, 0.105 * to).addScaledVector(UP, 0.015);
      this.#toward(b, head.p, side);
      const off = _y.copy(b.position).sub(head.p).angleTo(_z.set(0, 0, -1).applyQuaternion(head.q));
      b.fade = this.wants.labels > 1 || this.page ? 1 : Math.min(1, Math.max(0, (0.56 - off) / 0.12)); // as with the screen: there when one looks at the hand, and gone when not
    }
    this.looked = seen;
    const g = this.#glass, a = this.#tag;
    for (const [r, x, side] of [[this.#radar, now.radar, -38], [this.#newton, now.newton, 38]]) {
      r.visible = Boolean(x) && !now.load;
      if (r.visible) { seat.ahead(1.15, 14, side, r.position); this.#toward(r, seat.ahead(0, 0, 0, _p)); r.show(x.key, (pen, w, h) => { x.draw(pen, w); pen.setTransform(1, 0, 0, 1, 0, 0); pen.setLineDash([]); pen.strokeStyle = this.ink.borderHi; pen.lineWidth = 4; pen.strokeRect(2, 2, w - 4, h - 4); }); }
    }
    a.visible = Boolean(now.tag);
    if (a.visible) { a.position.copy(now.tag.way).multiplyScalar(3.2).add(head.p).addScaledVector(UP, 0.24); this.#toward(a, head.p); a.show(JSON.stringify([this.#skin, now.tag.text]), (p, w) => { box(p, 60, 8, w - 120, 66, 20, `${this.ink.bg}a8`); write(p, now.tag.text, w / 2, 42, 40, this.ink.bright, { at: 'center', wide: w - 150 }); write(p, '▼', w / 2, 96, 34, this.ink.bright, { at: 'center' }); }); }
    const i = this.#needles;
    i.visible = Boolean(now.needles) && !now.load && !this.page;
    if (i.visible) { seat.ahead(2.2, -3, 0, i.position); this.#toward(i, seat.ahead(0, 0, 0, _p)); i.show(now.needles.key, now.needles.draw); }
    g.visible = glass || Boolean(now.load);
    if (g.visible) { seat.ahead(1.9, now.load ? 4 : 27, 0, g.position); this.#toward(g, seat.ahead(0, 0, 0, _p)); g.fade = now.load ? 1 : 1 - seen; } // the same numbers once are enough
    const w = this.#credit;
    w.visible = !now.load && Boolean(now.credit);
    if (w.visible) { this.#low.slerp(head.q, this.#low.angleTo(head.q) > 1.2 ? 1 : 1 - Math.exp(-(now.dt ?? 0.011) / 0.09)); const low = lowest(this.vr.lens); w.position.set(0, -Math.sin(low), -Math.cos(low)).applyQuaternion(this.#low).multiplyScalar(1.5).add(head.p); w.quaternion.copy(this.#low).multiply(_q.setFromAxisAngle(_x.set(1, 0, 0), -low)); }
    this.#point(right, pages);
    // one of them is written per picture, so none comes late
    const n = this.#turn = (this.#turn + 1) % 5;
    if (n === 0 && g.visible) this.#writeGlass(now); else if (n === 4 && w.visible) this.#writeCredit(now.google); else if (n < 3 && s.visible) this.#writeScreen(now); else for (const k of ['left', 'right']) if (this.#keys[k].visible) this.#writeKeys(this.#keys[k], now.keys[k]);
  }

  #point(hand, pages) {
    const m = this.#menu;
    this.#far = 0;
    this.#aim.visible = false;
    if (!this.page) return;
    const { title, items, across } = pages[this.page](), at = hand.there ? m.hit(hand.from, hand.way) : null, where = tiles(items, across);
    this.#tiles = items.map((it, i) => it && { ...it, ...where[i] });
    if (at) this.#far = at.far;
    const over = at ? this.#tiles.findIndex((t) => t && !t.off && at.x > t.x - GAP / 2 && at.x < t.x + t.w + GAP / 2 && at.y > t.y - GAP / 2 && at.y < t.y + t.h + GAP / 2) : -1;
    if (over !== this.#over && over >= 0) this.vr.rumble(12, 0.25, 'right');
    this.#over = over;
    if (over >= 0) this.along = Math.max(0, Math.min(1, (at.x - this.#tiles[over].x - SIDE) / (this.#tiles[over].w - 2 * SIDE)));
    if (at) { // thin, open in the middle, and a bit over the menu
      const c = this.#aim, hit = Math.max(0, 1 - (performance.now() - this.#tapped) / 160);
      c.visible = true;
      c.position.copy(hand.way).multiplyScalar(at.far - 0.004).add(hand.from);
      c.quaternion.copy(m.quaternion);
      c.scale.setScalar((over >= 0 ? 0.86 : 1) * (1 - 0.3 * hit));
      c.show(`${this.#skin} ${over >= 0} ${hit > 0}`, (p, s) => this.#cross(p, s / 2, over >= 0, hit > 0));
    }
    m.show(JSON.stringify([this.#skin, title, over, this.#tiles.map((t) => t && [t.name, t.value, t.on, t.off, t.w, t.level])]), (c) => {
      const { ink } = this;
      box(c, 3, 3, W - 6, H - 6, 34, `${ink.panel}f4`, ink.borderHi, 4);
      write(c, title, 40, 66, 48, ink.brand);
      write(c, this.page === 'main' ? 'Y CLOSES' : 'B GOES BACK', W - 40, 66, 30, ink.muted, { at: 'right' });
      this.#tiles.forEach((t, i) => {
        if (!t) return;
        const hot = i === over, { w, h } = t;
        if (t.field && t.small) return wrap(t.name, 98).forEach((l, k, all) => write(c, l, t.x + w / 2, t.y + h / 2 + (k - (all.length - 1) / 2) * 27, 21, ink.muted, { at: 'center', bold: false, wide: w - 20 })); // who made all of this
        if (t.field) { box(c, t.x, t.y, w, h, 18, ink.bg, ink.borderHi, 3); return write(c, t.name, t.x + 28, t.y + h / 2, 46, t.empty ? ink.muted : ink.bright, { wide: w - 56 }); } // what was typed
        box(c, t.x, t.y, w, h, 18, hot ? ink.card : ink.recess, hot ? ink.bright : t.on ? ink.info : ink.border, hot ? 6 : 3);
        const two = t.value !== undefined && t.value !== '', color = t.off ? ink.dim : t.on ? ink.info : ink.text;
        if (t.level !== undefined) { // a knob one drags
          const x = t.x + SIDE, wide = w - 2 * SIDE, y = t.y + 0.7 * h;
          write(c, t.name, x, t.y + 0.33 * h, 34, color, { wide: 0.7 * wide });
          write(c, t.value, x + wide, t.y + 0.33 * h, 34, t.off ? ink.dim : ink.bright, { at: 'right' });
          box(c, x, y - 9, wide, 18, 9, ink.bg, ink.border, 2);
          box(c, x, y - 9, Math.max(18, wide * t.level), 18, 9, t.off ? ink.dim : ink.info);
          box(c, x + wide * t.level - 9, y - 20, 18, 40, 7, t.off ? ink.muted : ink.bright);
          return;
        }
        write(c, t.name, t.x + w / 2, t.y + h * (two ? 0.34 : 0.5), two ? 30 : 38, two ? ink.muted : color, { at: 'center', wide: w - 30 });
        if (two) write(c, t.value, t.x + w / 2, t.y + h * 0.68, 38, color, { at: 'center', wide: w - 30 });
      });
    });
  }

  /** The crosshair: a ring with a soft light around it, four short lines and a dot. on: there is something to take, hit: it was just taken. */
  #cross(p, r, on, hit) {
    const { ink } = this, light = hit ? ink.ok : on ? ink.info : ink.muted, g = p.createRadialGradient(r, r, 0.3 * r, r, r, 0.98 * r);
    g.addColorStop(0, `${light}00`); g.addColorStop(0.42, `${light}${on ? 'a0' : '50'}`); g.addColorStop(1, `${light}00`);
    p.fillStyle = g; p.fillRect(0, 0, 2 * r, 2 * r);
    const ring = (at, wide, color) => { p.beginPath(); p.arc(r, r, at * r, 0, 2 * Math.PI); p.strokeStyle = color; p.lineWidth = wide; p.stroke(); }, lines = (wide, color) => { p.beginPath(); for (const [x, y] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { p.moveTo(r + 0.22 * r * x, r + 0.22 * r * y); p.lineTo(r + 0.88 * r * x, r + 0.88 * r * y); } p.strokeStyle = color; p.lineWidth = wide; p.stroke(); };
    p.lineCap = 'round';
    ring(0.58, 11, `${ink.bg}b0`); lines(9, `${ink.bg}b0`); // dark under it, so that it can be seen on everything
    ring(0.58, 5, ink.bright); lines(3.5, ink.bright);
    p.beginPath(); p.arc(r, r, 0.085 * r, 0, 2 * Math.PI); p.fillStyle = hit ? ink.ok : ink.bright; p.fill();
  }

  #writeCredit(text) {
    this.#credit.show(`${this.#skin} ${text}`, (c, w, h) => {
      const { ink } = this;
      for (const [x, y] of [[-1.5, 0], [1.5, 0], [0, -1.5], [0, 1.5]]) write(c, text, w / 2 + x, h / 2 + y, 22, `${ink.bg}90`, { at: 'center', wide: w - 20 }); // a thin dark rim, so that it can be read on everything
      write(c, text, w / 2, h / 2, 22, `${ink.muted}d0`, { at: 'center', wide: w - 20 });
    });
  }

  #writeScreen(now) {
    this.#screen.show(JSON.stringify([this.#skin, Boolean(this.live), now.name, now.mode, now.speed, now.height, now.up, now.home, now.time, now.say, now.tip, now.credit, now.load]), (c, w, h) => {
      const { ink } = this;
      if (this.live) { // like the app of the real one: the picture, and the numbers at its edges
        const pill = (text, x, y, size, color, at, wide = 460) => { c.font = `700 ${size}px "Cascadia Mono",Consolas,monospace`; const l = Math.min(wide, c.measureText(text).width) + 32; box(c, at === 'right' ? x - l + 16 : at === 'center' ? x - l / 2 : x - 16, y - size * 0.75, l, size * 1.5, 12, `${ink.bg}a0`); write(c, text, x, y, size, color, { at, wide }); };
        box(c, 24, 8, 976, 556, 22, null, ink.borderHi, 16);
        box(c, 160, 572, w - 320, 26, 10, `${ink.bg}c8`);
        pill(now.name, 66, 56, 32, ink.brand, 'left');
        pill(now.mode, w - 66, 56, 32, ink.text, 'right');
        pill(`H ${now.height[0]} ${now.height[1]}`, 66, 512, 44, ink.bright, 'left');
        pill(`${now.speed[0]} ${now.speed[1]}`, w - 66, 512, 44, ink.bright, 'right');
        const [text, color] = now.say.text ? [now.say.text, ink[LEVELS[now.say.level]] ?? (now.say.level === 'bad' ? ink.alarm : ink.bright)] : [now.tip, ink.text];
        if (text) pill(text, w / 2, 442, 30, color, 'center', w - 170);
        c.strokeStyle = ink.bright; c.lineWidth = 3; c.beginPath(); for (const [x, y] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { c.moveTo(w / 2 + 10 * x, 286 + 10 * y); c.lineTo(w / 2 + 30 * x, 286 + 30 * y); } c.stroke();
        return write(c, now.credit, w / 2, 586, 18, ink.text, { at: 'center', bold: false, wide: w - 350 });
      }
      box(c, 3, 3, w - 6, h - 6, 40, `${ink.panel}ee`, ink.borderHi, 5);
      write(c, now.name, 44, 58, 44, ink.brand, { wide: 520 });
      write(c, now.mode, w - 44, 58, 40, ink.text, { at: 'right', wide: 380 });
      c.fillStyle = ink.border;
      c.fillRect(30, 100, w - 60, 3);
      write(c, now.speed[0], 44, 200, 140, ink.bright, { wide: 400 });
      write(c, now.speed[1], 44, 292, 34, ink.muted);
      write(c, now.height[0], w - 44, 200, 140, ink.bright, { at: 'right', wide: 470 });
      write(c, `${now.up}  ${now.height[1]}`, w - 44, 292, 34, ink.muted, { at: 'right' });
      write(c, `HOME ${now.home}`, 44, 366, 38, ink.text);
      write(c, now.time, w - 44, 366, 38, ink.text, { at: 'right' });
      const bad = !now.load && now.say.text && now.say.level === 'bad', [text, color] = now.load ? [now.load, ink.info] : bad ? [now.say.text, '#ffffff'] : now.say.text ? [now.say.text, ink[LEVELS[now.say.level]] ?? ink.bright] : [now.tip, ink.muted];
      box(c, 30, 412, w - 60, 100, 18, bad ? ink.alarm : ink.recess, ink.border, 2);
      write(c, text, w / 2, 463, 38, color, { at: 'center', wide: w - 100 });
      write(c, now.credit, w / 2, 552, 20, ink.muted, { at: 'center', bold: false, wide: w - 80 });
    });
  }

  #writeGlass(now) {
    this.#glass.show(JSON.stringify([this.#skin, now.speed, now.height, now.say, now.load, now.score]), (c, w, h) => {
      const { ink } = this, pill = (text, x, y, size, color, wide, back = `${ink.bg}b8`) => {
        write(c, text, -9999, -9999, size, color, { at: 'center', wide });
        const l = Math.min(wide, c.measureText(text).width) + 56;
        box(c, x - l / 2, y - size * 0.8, l, size * 1.6, 20, back);
        write(c, text, x, y, size, color, { at: 'center', wide });
      };
      if (now.load) return pill(now.load, w / 2, h / 2, 64, ink.bright, w - 80);
      pill(`${now.speed[0]} ${now.speed[1]}`, 190, 66, 58, ink.bright, 330);
      pill(`${now.height[0]} ${now.height[1]}`, w - 190, 66, 58, ink.bright, 330);
      if (now.score) pill(now.score, w / 2, 66, 44, ink.text, 560);
      if (now.say.text) inTwo(now.say.text).forEach((text, i, all) => { const y = 176 + 56 * (i - (all.length - 1) * 0.35); if (now.say.level === 'bad') pill(text, w / 2, y, all.length > 1 ? 40 : 48, '#ffffff', w - 80, ink.alarm); else pill(text, w / 2, y, all.length > 1 ? 40 : 48, ink[LEVELS[now.say.level]] ?? ink.bright, w - 80); });
    });
  }

  #writeKeys(b, list) {
    b.show(JSON.stringify([this.#skin, list]), (c, w, h) => {
      const { ink } = this, step = Math.min(66, h / list.length);
      list.forEach(([key, what], i) => {
        const y = (i + 0.5) * step + (h - step * list.length) / 2;
        box(c, 4, y - step * 0.42, w - 8, step * 0.84, 14, `${ink.bg}c8`);
        write(c, key, 20, y, 30, ink.info, { wide: 130 });
        write(c, what, 168, y, 32, ink.text, { wide: w - 190 });
      });
    });
  }
}
