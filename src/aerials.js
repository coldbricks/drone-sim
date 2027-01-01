// Radio masts, cell towers and tall poles, as the FAA lists them for airplanes (towers.py): where they are, how high, and which lights they carry. At night one sees those for fifteen miles, just as from a cockpit.
// They are only drawn (lattice.js) until something is about to hit one of them. Then the physics gets it, wires and all: a slim mast stands on a point, and without the wires on one side it comes down.
import { Matrix4, Quaternion, Vector3 } from 'three';
import { Lattice } from './lattice.js';
import { face, guess, guys, lights, mast, named, shines, wide } from './masts.js';

const REACH = 24_000, FAR = 9000, CLOSE = 2600; // so far around the drone one sees the lights; so far away the frame begins somewhere else; and closer than this the ground under them counts, in meters
const SOON = 0.6, G = 9.81, FT = 0.3048;
const BUILT = new Set(['TOWER', 'POLE', 'MET', 'ANTENNA', 'STACK']); // of wind turbines there are only the lights
const RED = [1, 0.045, 0.02], CLEAR = [1, 0.97, 0.92];
const _v = new Vector3(), _w = new Vector3(), _u = new Vector3(), _m = new Matrix4(), _q = new Quaternion(), UP = new Vector3(0, 1, 0), DOWN = new Vector3(0, -1, 0), STILL = new Vector3();
const luck = (n, k = 0) => { const v = Math.sin((n % 100003) * 12.9898 + k * 78.233) * 43758.5453; return v - Math.floor(v); };

/** One line of the FAA's list as a tower: { key, type, lat, lon, tall, base, vague, name, spec, guys, lamps, phase }. vague: by how many meters the place may be wrong, name: what is built there, or null when there are only lights. */
export function tower([id, type, lat, lon, tall, base, light, paint, , vague]) {
  const n = Math.round(Math.abs(lat * 1e5) + Math.abs(lon * 1e5)), steel = BUILT.has(type), name = steel ? named(type === 'MET' && tall >= 40 ? 'guyed' : guess(type, tall), tall, 'PM'.includes(paint) && tall > 60) : null, spec = name && mast(name);
  return { key: id || `${lat},${lon}`, n, type, lat, lon, tall, base, vague, name, spec, high: spec?.high ?? tall, guys: spec ? guys(spec) : [], lamps: lights(light, spec?.high ?? tall), phase: luck(n), turn: 2 * Math.PI * luck(n, 1), y: 0, feet: null };
}

/** The same tower built another way: the FAA only says how high it is, and where one can see how wide it is it gets the legs that belong to that. */
export function rebuilt(t, kind) { const name = named(kind, t.tall, t.spec.banded), spec = mast(name); return Object.assign(t, { name, spec, high: spec.high, guys: guys(spec), lamps: t.lamps.map((l) => ({ ...l, y: l.y * spec.high / t.high })) }); }

/** What of a picture belongs to a tower: hits: [x, y, z] of looks straight down, counted from the foot the list gives, all of them far above the trees. Gives { x, z, r, n }: where its middle is, how far it reaches and how many looks hit it, or null when that is a building, or nothing. */
export function shape(hits, tall, gap = 2.3) {
  const high = hits.toSorted((a, b) => b[1] - a[1])[0];
  if (!high || high[1] < 0.5 * tall) return null;
  const upper = hits.filter((h) => h[1] > high[1] - 0.35 * tall), group = [high], left = new Set(upper.filter((h) => h !== high)); // what hangs together with its top: a tree right beside it does not
  for (let k = 0; k < group.length; k++) for (const h of [...left]) if (Math.hypot(h[0] - group[k][0], h[2] - group[k][2]) < gap) { left.delete(h); group.push(h); }
  const x = group.reduce((s, h) => s + h[0], 0) / group.length, z = group.reduce((s, h) => s + h[2], 0) / group.length, r = Math.max(...group.map((h) => Math.hypot(h[0] - x, h[2] - z)));
  return r > 9 ? null : { x, z, r, n: group.length };
}

/** The two ends of one of its wires, counted from its foot: [x, y, z] each, turned like the tower. g: one of t.guys, k: which. */
export function ends(t, k) {
  const g = t.guys[k], r = face(t.spec.high) / Math.sqrt(3), a = g.a + t.turn, s = Math.sin(a), c = Math.cos(a);
  return [[r * s, g.y, r * c], [g.out * s, 0.1 + (t.feet?.[k] ?? 0), g.out * c]];
}

/** How close two moving things come: the shortest way between the piece of a line from p to q and the one from a to b. */
export function between(p, q, a, b) {
  const d = q.map((v, i) => v - p[i]), e = b.map((v, i) => v - a[i]), r = p.map((v, i) => v - a[i]), dot = (u, v) => u[0] * v[0] + u[1] * v[1] + u[2] * v[2], A = dot(d, d), E = dot(e, e), f = dot(e, r), c = dot(d, r), B = dot(d, e), den = A * E - B * B, clamp = (v) => Math.max(0, Math.min(1, v));
  let s = A > 1e-9 && den > 1e-9 ? clamp((B * f - c * E) / den) : 0, t = E > 1e-9 ? clamp((B * s + f) / E) : 0;
  if (A > 1e-9) s = clamp((B * t - c) / A);
  t = E > 1e-9 ? clamp((B * s + f) / E) : 0;
  return Math.hypot(...r.map((v, i) => v + d[i] * s - e[i] * t));
}

/** Is a spot in a tower, or on one of its wires? p: counted from its foot, r: how big it is. Gives { wire: null, or which }, or null. */
export function touches(t, p, r) {
  if (!t.spec || p[1] < -1 || p[1] > t.high + 4 + r) return null;
  const far = Math.hypot(p[0], p[2]);
  if (far < wide(t.spec, Math.max(0, p[1])) + 0.5 * r) return { wire: null };
  if (t.guys.length && far < 0.7 * t.high + r) for (let k = 0; k < t.guys.length; k++) { const [a, b] = ends(t, k); if (between(p, p, a, b) < r) return { wire: k }; }
  return null;
}

/** When something that flies meets it, in seconds from now, or null if that is not soon. ball: { p: counted from its foot, v, r }. */
export function meets(t, { p, v, r }, soon = SOON) {
  const fast = Math.hypot(...v), n = Math.min(40, Math.max(1, Math.ceil(fast * soon / Math.max(0.4, 0.7 * r)))), high = p[1] - t.high;
  if (!t.spec || high > r + 4 || Math.hypot(p[0], p[2]) > 0.7 * t.high + 3 + r + fast * soon) return null;
  let was = p;
  for (let i = 1; i <= n; i++) {
    const s = soon * i / n, now = [p[0] + v[0] * s, p[1] + v[1] * s - G * s * s / 2, p[2] + v[2] * s];
    if (now[1] < t.high + 4 + r && Math.hypot(now[0], now[2]) < wide(t.spec, Math.max(0, now[1])) + r + 0.4) return s;
    if (r > 0.25) for (let k = 0; k < t.guys.length; k++) { const [a, b] = ends(t, k); if (between(was, now, a, b) < r + 0.1) return s; }
    was = now;
  }
  return null;
}

export class Aerials {
  on = true;
  far = 1; // from how many times as far away as usual one can see them
  towers = []; // see tower()
  stands = 0; // how many are in the picture
  trouble = null;
  #squares = new Map(); // 'row,col' -> towers
  #asked = new Map();
  #busy = false;
  #frame = null; // { lat, lon }
  #off = new Map(); // key -> { off, item, lost }: which of them the physics got, and when
  #near = [];
  #due = 0;
  #looked = 0;
  #turn = 0;
  #check = 0;
  #ordered = new Set();
  #ahead = new Map(); // what flies: where it was a picture ago

  /** ask(row, col): the FAA's list for a square of half a degree. told: { fell(t, at): one of them comes down }. */
  constructor({ world, light, wreck, ask, told = {} }) { Object.assign(this, { world, wreck, ask, told }); this.draw = new Lattice(light); this.group = this.draw.group; world.geo.add(this.group); }

  /** Everything stands again. */
  clear() { this.#off.clear(); for (const t of this.towers) t.off = t.item = t.lost = t.fell = undefined; this.#due = 0; }

  /** Somewhere else: nothing is shown until all of them are put where they belong there. */
  leave() { this.#frame = null; this.#near = []; this.#due = this.#looked = 0; }

  #into(v) { return _v.copy(v).applyMatrix4(_m.copy(this.group.matrixWorld).invert()); }

  #put(t) {
    this.world.toWorld(t.lat, t.lon, t.base + this.sea, _w);
    this.#into(_w);
    Object.assign(t, { x: _v.x, z: _v.z, level: _v.y, y: _v.y, ok: false, feet: null, twin: undefined, bare: false, scan: null, looks: 0, sure: false, ...(this.#off.get(t.key) ?? {}) });
    this.#join(t);
    return t;
  }

  #around(at) {
    const f = this.#frame, { world, group } = this, narrow = Math.cos(at.lat * Math.PI / 180);
    if (!f || Math.hypot(at.lat - f.lat, (at.lon - f.lon) * narrow) * 111_000 > FAR || Math.abs(this.sea - f.sea) > 0.3) {
      this.#frame = { lat: at.lat, lon: at.lon, sea: this.sea };
      world.frame(at.lat, at.lon, 0, 0, group.matrix);
      group.updateWorldMatrix(true, false);
      for (const t of this.towers) this.#put(t);
    }
    const up = REACH / 111_000, side = up / narrow, want = [];
    for (let r = Math.floor(2 * (at.lat - up)); r <= Math.floor(2 * (at.lat + up)); r++) for (let c = Math.floor(2 * (at.lon - side)); c <= Math.floor(2 * (at.lon + side)); c++) want.push([`${r},${c}`, r, c]);
    for (const [k] of this.#squares) if (!want.some(([w]) => w === k)) { this.#squares.delete(k); this.#all(); }
    const now = performance.now(), here = `${Math.floor(2 * at.lat)},${Math.floor(2 * at.lon)}`, next = want.sort((a, b) => (b[0] === here) - (a[0] === here)).find(([k]) => !this.#squares.has(k) && !(this.#asked.get(k) > now));
    if (!next || this.#busy) return;
    this.#busy = true;
    this.#asked.set(next[0], now + 60_000);
    this.ask(next[1], next[2]).then(({ list }) => { this.#squares.set(next[0], list.map((l) => this.#put(tower(l)))); this.trouble = null; this.#all(); }).catch((e) => { this.trouble = String(e.message ?? e); }).finally(() => { this.#busy = false; this.#due = 0; });
  }
  #all() { this.towers = [...this.#squares.values()].flat(); this.#looked = 0; }

  /** How high the ground is where it stands and where its wires end. The USGS knows the bare ground, also in the woods (under.js), and the picture lies a bit higher or lower than that: where both see the ground they are compared. */
  #ground(t, now) {
    const { world, wreck, group } = this, { under } = wreck, spot = (x, y, z) => _v.set(x, y, z).applyMatrix4(group.matrixWorld), seen = (x, z, room = 40) => { const h = world.hit(spot(t.x + x, t.level + room, t.z + z).clone(), DOWN, 2 * room); return h ? this.#into(h).y : null; };
    const wideness = Math.max(12, ...t.guys.map((g) => g.out)), kx = 111_320 * Math.cos(t.lat * Math.PI / 180), bare = (x, z) => { const h = under?.at(t.lat - z / 110_950, t.lon + x / kx) ?? null; return h === null ? null : t.level + h - t.base; };
    under?.near(t.lat, t.lon, wideness + 40);
    if (bare(0, 0) === null && under && now < (t.patience ??= now + 5000)) return; // it is on its way
    const far = Math.max(9, (t.twin?.r ?? 0) + 5), around = [0, 1, 2, 3, 4, 5].map((i) => [far * Math.cos(i * 1.047), far * Math.sin(i * 1.047)]).map(([x, z]) => ({ y: seen(x, z), low: bare(x, z) })).filter(({ y }) => y !== null);
    if (around.length < 3) return;
    const mid = (list) => list.sort((a, b) => a - b)[(list.length - 1) >> 1], foot = bare(0, 0), ys = around.map(({ y }) => y), off = around.filter(({ y, low }) => low !== null && Math.abs(y - low) < 2.5).map(({ y, low }) => y - low);
    if (off.length > 1) { this.#lift.push(mid(off)); if (this.#lift.length > 40) this.#lift.shift(); }
    const lift = off.length > 1 ? mid(off) : this.#lift.length ? mid([...this.#lift]) : 0, known = wreck.on && !t.twin ? wreck.groundAt(spot(t.x, t.y, t.z)) : null;
    t.roof = !(t.spec.kind === 'stack' && (t.twin || world.open)) /* a smokestack goes right through the roof */ && Math.max(...ys) - Math.min(...ys) < 0.9 && Math.min(...ys) - (foot ?? t.level) > 5; // everything around it is level and far too high for the ground: it stands on a building
    t.y = known !== null ? this.#into(_w.copy(spot(t.x, t.y, t.z)).setY(known)).y : foot !== null ? foot + lift : mid([...ys]);
    if (t.guys.length) { const spots = new Map(); t.feet = t.guys.map(({ a, out }) => { const x = out * Math.sin(a + t.turn), z = out * Math.cos(a + t.turn), key = `${a.toFixed(2)},${out.toFixed(1)}`; if (!spots.has(key)) { const low = bare(x, z), e = low === null ? seen(x, z) : low + lift; spots.set(key, e === null ? 0 : Math.max(-0.5 * out, Math.min(0.5 * out, e - t.y))); } return spots.get(key); }); }
    t.ok = true;
  }
  #lift = []; // by how much the picture lies higher than the maps say, lately

  /** Google shows the stout ones, as if they were made of wax, and a few yards away from where the FAA has them. So the picture is looked at from above around the spot, a few looks at a time, only while the program runs, and nothing of it is kept. Then ours goes exactly there. */
  #search(t, now, looks) {
    const s = t.scan ??= { n: 0, hits: [] }, { world, group } = this, room = Math.min(80, Math.max(9, t.vague + 4)), cell = room < 12 ? 1 : room < 40 ? 1.5 : 3, /* some places are only known to 250 feet */ wide1 = Math.ceil(room / cell), all = (2 * wide1 + 1) ** 2, from = Math.max(16, 0.42 * t.tall);
    for (let k = 0; k < looks && s.n < all; k++, s.n++) {
      const x = (s.n % (2 * wide1 + 1) - wide1) * cell, z = (Math.floor(s.n / (2 * wide1 + 1)) - wide1) * cell;
      if (Math.hypot(x, z) > room) { k--; continue; }
      const h = world.hit(_v.set(t.x + x, t.y + t.tall + 14, t.z + z).applyMatrix4(group.matrixWorld).clone(), DOWN, t.tall + 14 - from);
      if (h) s.hits.push([x, this.#into(h).y - t.y, z]);
    }
    if (s.n < all) return;
    t.scan = this.#seeks = null;
    t.looks = (t.looks ?? 0) + (t.d < 300 ? 1 : 0); // from far away the picture is rough, and close by the finer one may still be on its way: whoever is not there gets another look, and one more
    t.sure = t.looks > 2;
    t.next = now + 2200;
    const free = s.hits.filter(([x, , z]) => !this.towers.some((o) => o !== t && o.twin && Math.hypot(t.x + x - o.x, t.z + z - o.z) < o.twin.r + 2.5)); // where three stand in a row, every one of ours gets its own
    const seen = shape(free, t.tall, 1.6 * Math.max(1.4, cell));
    if (!seen || (seen.n < 3 && !t.sure)) { t.twin = false; return; } // a single hit may be a crane, or a picture that is not all there yet
    this.#twins.set(t.key, { ...seen, kind: t.spec.kind === 'pole' && seen.r > 2.4 && t.tall > 24 ? 'lattice' : t.spec.kind });
    this.#join(t);
    t.ok = false;
  }
  #seeks = null; // whom it is looking for right now
  #twins = new Map(); // key -> what shape() said, as long as the program runs
  #join(t) { const s = this.#twins.get(t.key); if (!s) return; if (t.spec.kind !== s.kind) rebuilt(t, s.kind); t.x += s.x; t.z += s.z; t.twin = { r: s.r }; }

  /** Once per picture. pos: where the drone is, camera: what one looks through, pixel, wide, dark: see tick() in cars.js, sea: how high sea level is over the ellipsoid. film: what the clock of the smashing says in a replay, else null. */
  tick(now, dt, { pos, camera, pixel, wide: open, dark, sea }, film = null) {
    const { group, draw, world } = this;
    group.visible = this.on && Boolean(this.#frame);
    if (!this.on) return;
    if (now > this.#due) { this.#due = now + 900; this.sea = sea; this.#around(world.toEarth(pos)); }
    if (!this.towers.length) return;
    group.updateWorldMatrix(true, false);
    const eye = this.#into(_w.setFromMatrixPosition(camera.matrixWorld)).clone(), ahead = _w.set(0, 0, -1).transformDirection(camera.matrixWorld).transformDirection(_m).clone(), clock = film ?? this.wreck.clock;
    if (now > this.#looked) { this.#looked = now + 500; for (const t of this.towers) t.d = Math.hypot(t.x - eye.x, t.z - eye.z); this.#near = this.towers.filter((t) => t.d < REACH).sort((a, b) => a.d - b.d); }
    if (this.#seeks) { if (this.towers.includes(this.#seeks)) this.#search(this.#seeks, now, 12); else this.#seeks = null; }
    if (now > this.#check) { // a few looks at the ground now and then: finer pictures may have come
      this.#check = now + 90;
      const close = this.#near.filter((t) => t.spec && t.d < CLOSE && t.off === undefined), t = close.find((o) => !o.ok && !(o.wait > now)) ?? close[this.#turn++ % Math.max(1, close.length)];
      if (t) { this.#ground(t, now); if (!t.ok) t.wait = now + 700; }
      if (!world.open) this.#seeks ??= close.find((o) => o.ok && (!o.roof || o.vague > 35) && o.spec.kind !== 'guyed' && (o.twin === undefined ? o.d < 450 : o.twin === false && !o.sure && o.d < 280 && now > o.next)) ?? null;
    }
    draw.begin(pixel);
    let made = 0;
    for (const t of this.#near) {
      const mid = 0.5 * t.high, x = t.x - eye.x, y = t.y + mid - eye.y, z = t.z - eye.z, d = Math.sqrt(x * x + y * y + z * z) || 1, gone = t.off !== undefined && t.off <= clock, sight = Math.min(16_000, 75 * t.high) * this.far, behind = d > 60 && (x * ahead.x + y * ahead.y + z * ahead.z) / d < open - (12 + 1.3 * t.high) / d;
      if (t.spec && !t.roof && d < sight && (!behind || t.guys.length) && this.#ours(t)) {
        if (!gone) {
          if (!behind && (draw.has(t.name) || made++ < 1)) draw.put(t.name, [t.x, t.y, t.z], t.turn, d, Math.min(1, (sight - d) / (0.12 * sight))); // a new kind takes a few milliseconds: one per picture
          if (d < 2200) t.guys.forEach((g, k) => { const [a, b] = ends(t, k).map((p) => [p[0] + t.x, p[1] + t.y, p[2] + t.z]); draw.wire(a, b, 0.008 * Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]), 0.016 + 0.00006 * t.high); });
        } else if (t.item?.guys) this.#hangs(t, clock);
      }
      if (!behind && !gone) this.#shows(t, now, dark, d);
    }
    draw.end();
    this.stands = draw.seen;
  }

  /** Is it ours that one sees there? Of the slim ones Google shows nothing. A stout one is Google's until it is cut out of the picture. And when the list only knows roughly where one is, and the picture does not show it, nobody puts one up: then there are only its lights. */
  #ours(t) { return this.world.open || t.spec.kind === 'guyed' || (t.twin === false && t.sure && t.vague < 35) || Boolean(t.bare && this.wreck.on) || t.off !== undefined; }

  /** Its lights: red at night, and the white flashes of some by day. */
  #shows(t, now, dark, d) {
    for (const l of t.lamps) {
      const night = dark > 0.35, what = night || l.what !== 'red' ? l.what : l.day;
      if (!what || (what === 'steady' && (!night || d > 9000))) continue;
      const k = shines(what, now, t.phase); if (k < 0.02) continue;
      const white = what === 'white' || what === 'strong', r = what === 'steady' ? 0.6 * (t.spec ? wide(t.spec, l.y) : 1) : 0;
      this.draw.shine([t.x + r * Math.sin(l.a), t.y + l.y + (l.y > t.high - 1 ? 1 : 0), t.z + r * Math.cos(l.a)], white ? CLEAR : RED, k * (white ? (night ? 2.2 : what === 'strong' ? 7 : 4) : 1.7 * Math.min(1, (dark - 0.25) * 2.5)), white ? 0.7 : 0.45);
    }
  }

  /** The wires of one that is in the physics: tight while it stands, loose when it falls. One that is cut drops to the ground from its anchor on. */
  #hangs(t, clock) {
    const { wreck, draw } = this, m = _m.copy(this.group.matrixWorld).invert().clone(), foot = [t.x, t.y, t.z], thick = 0.016 + 0.00006 * t.high;
    t.item.guys.forEach((g, k) => {
      const b = ends(t, k)[1].map((v, i) => v + foot[i]), at = t.item.cut.get(k), seen = wreck.joint(t.item, g.i, g.la, _u);
      if (seen) { seen.applyMatrix4(m); if (at === undefined || at > clock) t.lost[k] = seen.toArray(); } // where its end was before it was cut
      const a = t.lost[k];
      if (!a) return;
      const far = Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
      if (at === undefined || at > clock) {
        const slack = Math.max(0, g.long - far), room = Math.max(0.02, (a[1] + b[1]) / 2 - Math.min(b[1], foot[1]) - 0.1);
        draw.wire(a, b, slack > 0.02 * g.long || far < 0.97 * g.long ? Math.min(room, Math.sqrt(0.375 * far * slack)) : 0.008 * far, thick);
        return;
      }
      const age = clock - at, whip = Math.min(1, age / 0.9), end = [0, 1, 2].map((i) => a[i] + (b[i] - a[i]) * 0.3 * whip * (2 - whip)), y = Math.max(b[1] + 0.05, end[1] - 4.9 * age * age);
      draw.wire([end[0], y, end[2]], b, y > b[1] + 0.1 ? -0.05 * far * (1 - whip) : 0, thick);
    });
  }

  /** How far away the first of them is that somebody points at, or Infinity. eye, dir: in the scene. */
  aim(eye, dir, far = 900) {
    if (!this.on) return Infinity;
    const m = _m.copy(this.group.matrixWorld).invert(), o = eye.clone().applyMatrix4(m), d = dir.clone().transformDirection(m);
    let best = far;
    for (const t of this.#near) {
      if (t.d > far + 50) break;
      if (!t.spec || t.off !== undefined || t.roof || !this.#ours(t)) continue;
      const x = o.x - t.x, z = o.z - t.z, flat = d.x * d.x + d.z * d.z; // the closest the line comes to its axis, seen from above
      if (flat < 1e-6) continue;
      const s = -(x * d.x + z * d.z) / flat, y = o.y + d.y * s - t.y;
      if (s > 0 && s < best && y > -1 && y < t.high + 2 && Math.hypot(x + d.x * s, z + d.z * s) < Math.max(0.4, wide(t.spec, Math.max(0, y))) + 0.1 + 0.004 * s) best = s;
    }
    return best < far ? best : Infinity;
  }

  /** Is a spot of the scene in one of them, or on a wire? Gives { t, wire }, or null. */
  hit(pos, r = 0) {
    if (!this.on || !this.#near.length) return null;
    const p = this.#into(pos).clone();
    for (const t of this.#near) {
      if (t.d > 1600) break;
      if (t.off !== undefined || !t.ok || t.roof || !this.#ours(t)) continue;
      const got = touches(t, [p.x - t.x, p.y - t.y, p.z - t.z], r);
      if (got) return { t, ...got };
    }
    return null;
  }

  /** Something blew up. at: a spot in the scene. Wires close to it are gone, and so are all that end where it tore up the ground. */
  boom(at, reach) {
    if (!this.on || !this.wreck.on || !this.#frame) return;
    const p = this.#into(at).toArray();
    for (const t of this.#near) {
      if (t.d > 2500) break;
      if (!t.spec || t.roof || !t.ok) continue;
      const q = [p[0] - t.x, p[1] - t.y, p[2] - t.z], cut = t.guys.flatMap((_, k) => { const [a, b] = ends(t, k); return Math.hypot(b[0] - q[0], b[1] - q[1], b[2] - q[2]) < 0.5 * reach || between(q, q, a, b) < 0.22 * reach ? [k] : []; });
      if (cut.length) { t.cuts = [...new Set([...(t.cuts ?? []), ...cut])]; if (t.off === undefined) this.#take(t, performance.now()); }
      else if (t.off === undefined && q[1] < t.high && Math.hypot(q[0], q[2]) < wide(t.spec, Math.max(0, q[1])) + 0.9 * reach) this.#take(t, performance.now());
    }
  }

  /** Once per picture, after the physics: whoever is about to be hit goes over to it, and wires that something flew through are cut. drone: a tough one goes through anything. */
  meet(now, drone) {
    const { wreck } = this, s = wreck.known;
    if (!this.on || !this.#frame || !wreck.on || wreck.failed || !s.length) return;
    const m = _m.copy(this.group.matrixWorld).invert().multiply(wreck.group.matrixWorld).clone(), turned = _q.setFromRotationMatrix(m).clone(), near = this.#near.filter((t) => t.spec && !t.roof && t.ok && t.d < 1800);
    for (const t of near) if (t.twin && t.d < 700) { const at = _v.set(t.x, t.y, t.z).applyMatrix4(this.group.matrixWorld).clone(); if (wreck.unveil(t.key, at, Math.max(t.twin.r + 1.6, wide(t.spec, 1) + 1.2), t.tall, Boolean(t.bare))) t.bare = true; } else if (t.bare && t.d > 1500 && t.off === undefined) { wreck.veil(t.key); t.bare = false; }
    const need = near.find((t) => t.d < 900 && t.off === undefined && !wreck.garaged(t.name) && !this.#ordered.has(t.name)); // what is around gets ready before anybody needs it, the closest first
    if (need) { this.#ordered.add(need.name); wreck.garage([need.name]).finally(() => this.#ordered.delete(need.name)); }
    if (!near.length) return;
    const { balls, bits } = wreck.threats(), was = this.#ahead, is = new Map();
    if (drone.kind.tough && !drone.crashed) balls.push({ id: 'drone', p: wreck.into(drone.pos), v: wreck.toward(drone.vel), r: drone.kind.r });
    balls.forEach((b, i) => {
      const id = b.id ?? i, p = _v.fromArray(b.p).applyMatrix4(m).toArray(), v = _v.fromArray(b.v).applyQuaternion(turned).toArray(), old = was.get(id);
      is.set(id, p);
      for (const t of near) {
        const from = [p[0] - t.x, p[1] - t.y, p[2] - t.z];
        if (t.off === undefined) { if (!(t.asked > now) && (meets(t, { p: from, v, r: b.r }) !== null || (b.boom && this.#lands(b, t, m)))) this.#take(t, now); continue; }
        if (!t.item?.cut || b.r < 0.25 || Math.hypot(from[0], from[2]) > 0.75 * t.high + 10) continue;
        const then = old && Math.hypot(old[0] - p[0], old[1] - p[1], old[2] - p[2]) < 30 ? [old[0] - t.x, old[1] - t.y, old[2] - t.z] : from;
        const cut = t.guys.flatMap((_, k) => { if (t.item.cut.has(k) || !t.lost[k]) return []; const a = t.lost[k].map((x, j) => x - [t.x, t.y, t.z][j]); return between(then, from, a, ends(t, k)[1]) < b.r + 0.05 ? [k] : []; });
        if (cut.length) wreck.snip(t.item, cut);
      }
    });
    this.#ahead = is;
    for (const t of near) {
      if (t.off === undefined && !(t.asked > now)) for (let i = 0; i < bits.length; i += 6) { // pieces of something else
        const p = _v.set(bits[i], bits[i + 1], bits[i + 2]).applyMatrix4(m), x = p.x - t.x, y = p.y - t.y, z = p.z - t.z;
        if (y < t.high && Math.hypot(x, z) < wide(t.spec, Math.max(0, y)) + 6 && meets(t, { p: [x, y, z], v: _u.set(bits[i + 3], bits[i + 4], bits[i + 5]).applyQuaternion(turned).toArray(), r: 0.2 }, 0.4) !== null) { this.#take(t, now); break; }
      }
      if (t.item && t.cuts) { wreck.snip(t.item, t.cuts); t.cuts = null; }
      if (t.item && !t.fell) { const top = this.#top(t); if (top !== null && top < 0.8 * t.high) { t.fell = true; this.told.fell?.(t, _v.set(t.x, t.y, t.z).applyMatrix4(this.group.matrixWorld).clone()); } }
    }
  }

  /** Does a bomb come down close enough that every piece of it should feel the blow? */
  #lands(b, t, m) { const p = this.wreck.lands(b, SOON + 0.1); if (!p) return false; _v.fromArray(p).applyMatrix4(m); return _v.y - t.y < t.high && Math.hypot(_v.x - t.x, _v.z - t.z) < wide(t.spec, Math.max(0, _v.y - t.y)) + 1.1 * b.boom + 2; }

  /** How high its top is by now, over its foot. */
  #top(t) { const { item } = t; if (item.first === undefined) return null; const p = this.wreck.joint(item, item.peak ?? 0, [0, 0, 0], _u); return p === null ? 0 : this.#into(p).y - t.y; }

  /** It goes over to the physics. */
  #take(t, now) {
    const { wreck, group } = this;
    if (t.asked > now) return;
    t.asked = now + 1200;
    if (!wreck.garaged(t.name)) return;
    const at = new Vector3(t.x, t.y, t.z).applyMatrix4(group.matrixWorld), q = new Quaternion().setFromRotationMatrix(group.matrixWorld).multiply(_q.setFromAxisAngle(UP, t.turn));
    wreck.ride({ kind: t.name, prop: true, at, q, v: STILL, feet: t.feet }, (_, item) => {
      const foot = [t.x, t.y, t.z];
      Object.assign(t, { off: wreck.clock, item, lost: t.guys.map((g, k) => ends(t, k)[0].map((v, i) => v + foot[i])) });
      this.#off.set(t.key, { off: t.off, item, lost: t.lost });
    }).catch((err) => console.warn('That tower stays where it is:', err.message));
  }
}

/** How high it is, for people: '690 FEET'. */
export const feet = (t) => `${Math.round(t.tall / FT / 10) * 10} FEET`;
