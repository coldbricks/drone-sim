// What really stands around here: outlines of houses from public lists (server.py asks OpenStreetMap and FEMA, a square kilometer at a time), in the
// measure of the smashing. For every house it knows how it would be built (real.js), so the wrecking ball can open it.
import { land } from './doors.js';
import { beside, survey, within } from './real.js';
import { rest } from './slices.js';
import { home as bridge } from './spans.js';
import { circle } from './tanks.js';
import { ground } from './yard.js';

const TILE = 60; // meters: a large parking lot is done piece by piece
const FAR = 110; // meters: once a spot is that far from all that was asked for, it is asked for as well
const REACH = 180, MOST = 40, ASKS = 4; // meters: so far a list goes from its spot, see buildings() in server.py. So many of them are kept, and so many are asked for at the same time
const REST = 15000, AGAIN = 2000, LONG = 45000; // milliseconds: where nobody answered it is asked for again after that, sooner when something is about to hit there. And longer than that nobody waits for an answer
const CELL = 64, square = (i, j) => (i + 32768) * 65536 + j + 32768; // meters: houses are looked up in squares that wide, and that is the number of one
const north = 110950, east = (lat) => 111320 * Math.cos(lat * Math.PI / 180);

export class Town {
  lots = []; // parking lots: { ring, aisles }, [lon, lat] each
  trees = []; // [lon, lat, how high, how wide, where the crown begins, which kind] each, from the laser scan
  homes = new Map(); // id -> { id, lat, lon, shape, x, z, out }: out is the outline as it lies in the frame
  #lists = []; // what is known so far, around several spots: { number, lat, lon, homes, trees, lots, box, squares, stale: it is asked for once more, blind: nobody knows yet who stands in a part of it, used }
  #asks = []; // what is being asked for right now: { lat, lon, done }
  #fails = []; // where nobody answered a moment ago: { lat, lon, t }. Everywhere else it goes on
  #bad = 0; // so many times in a row
  #count = 0;
  #frame = 0;

  #reading = null;
  #dull = new Map(); // squares whose scan said nothing new, or did not come, and until when nobody asks for it again

  /** ask(lat, lon): the list around a spot. read(row, col): has the laser scan of a square read (scan.js). changed(ids): what is known about these houses is better now. over(lat, lon): the bridges around it, see spans.js. */
  constructor(ask, { read = async () => false, changed = () => {}, over = async () => [] } = {}) { this.ask = ask; this.read = read; this.changed = changed; this.over = over; }

  /** Finds out what stands around a spot on Earth, unless that is known. What was found out about other spots stays: something may be on its way there. near: so close to it, in meters, an older list has to begin.
   *  sure: something is about to hit there, so no other question holds this one up. Or else, if there is a lot to ask, it leaves it at that. */
  look({ lat, lon }, near = FAR, sure = false) {
    const now = performance.now(), away = (s) => Math.hypot((lat - s.lat) * north, (lon - s.lon) * east(lat)), closest = (list) => list.reduce((a, s) => (away(s) < near && (!a || away(s) < away(a)) ? s : a), null), known = closest(this.#lists.filter((l) => !l.stale)), asked = known ? null : closest(this.#asks);
    if (known) { known.used = now; return null; }
    if (asked) return asked.done;
    this.#fails = this.#fails.filter((f) => now - f.t < REST);
    if (this.#fails.some((f) => away(f) < near && now - f.t < (sure ? AGAIN : REST)) || (!sure && now < this.again)) return null;
    if (this.#asks.length >= (sure ? 2 * ASKS : ASKS)) return sure ? Promise.race(this.#asks.map((a) => a.done)).then(() => this.look({ lat, lon }, near, sure)) : null;
    const over = this.over(lat, lon).catch(() => []), nap = (ms, say) => new Promise((ok) => { setTimeout(ok, ms, say); }), soon = Promise.race([over, nap(sure ? 250 : 1500, null)]), one = { lat, lon, done: null }; // the houses do not wait for the bridges
    one.done = Promise.all([Promise.race([this.ask(lat, lon), nap(LONG, null)]), soon]).then(([list, bridges]) => { if (!list) throw new Error('The lists of buildings do not answer'); this.#bad = 0; this.#learn(one, list, bridges, over); }).catch((err) => { this.lost = err.message; this.#fails.push({ lat, lon, t: performance.now() }); if (++this.#bad > 2) this.again = performance.now() + Math.min(REST, 1000 * this.#bad); }).finally(() => { this.#asks = this.#asks.filter((a) => a !== one); });
    this.#asks.push(one);
    return one.done;
  }
  again = 0; // nobody answers anywhere: until then only those are asked for that something is about to hit

  /** Does a list say who stands at a spot of the frame, and that far around it? One that is being renewed counts, too. */
  knows(x, z, reach = 0) { return this.#lists.some((l) => { const [a, b] = this.#spot(l); return !l.blind && Math.max(Math.abs(a - x), Math.abs(b - z)) < REACH - 4 - reach; }); } // the frame may lie a little turned there

  /** A list came. The newest one knows best what stands where it looked. */
  #learn({ lat, lon }, { buildings, trees = [], lots = [], new: squares = [], later = false, missing = [] }, bridges, over) {
    const dy = REACH / north, dx = REACH / east(lat), inside = ([x, y]) => Math.abs(y - lat) < dy && Math.abs(x - lon) < dx, better = [], homes = new Map();
    const broken = [...this.homes.values()].filter((h) => h.busy && h.b.kind !== 'bridge'), there = (b) => { if (!broken.length || this.homes.has(b.id)) return false; const n = b.ring.length, x = b.ring.reduce((s, p) => s + p[0], 0) / n, y = b.ring.reduce((s, p) => s + p[1], 0) / n; return broken.some((h) => Math.abs(h.b.ring[0][1] - y) < 0.004 && within(h.b.ring, x, y)); }; // the other list calls the same house something else, and it lies in ruins already
    for (const b of buildings) { if (there(b)) continue; const old = this.homes.get(b.id), now = old && !old.busy && ((b.scan && (!old.b.scan || (b.scan.g && !old.b.scan.g))) || (b.moved && !old.b.moved) || (b.kind === 'canopy' && old.b.kind !== 'canopy')); if (now) better.push(b.id); homes.set(b.id, old && !now ? old : this.#home(b)); } // what stands open already stays as it is
    for (const s of bridges ?? []) homes.set(s.id, this.homes.get(s.id) ?? bridge(s));
    for (const l of this.#lists) {
      for (const [id, h] of [...l.homes]) if (homes.has(id)) l.homes.set(id, homes.get(id)); else if (h.b.kind !== 'bridge' && !h.busy && h.b.ring.every(inside)) l.homes.delete(id);
      l.trees = l.trees.filter((t) => !inside(t));
      l.lots = l.lots.filter((o) => !inside(o.ring[0]));
    }
    const list = { number: ++this.#count, lat, lon, homes, trees, lots, box: trees.reduce((b, [x, y]) => [Math.min(b[0], x), Math.min(b[1], y), Math.max(b[2], x), Math.max(b[3], y)], [Infinity, Infinity, -Infinity, -Infinity]), squares, stale: false, blind: missing.length > 0, used: performance.now() };
    this.#lists = [...this.#lists.filter((l) => Math.hypot((l.lat - lat) * north, (l.lon - lon) * east(lat)) > 25 && (l.homes.size || l.trees.length || l.lots.length)), list];
    while (this.#lists.length > MOST) { const old = this.#lists.slice(0, -1).reduce((a, l) => (l.used < a.used ? l : a)); this.#lists = this.#lists.filter((l) => l !== old); }
    if (later) setTimeout(() => { list.stale = true; }, list.blind ? 3000 : 12000); // a better one is on its way, or about a part of it nobody knows anything yet
    if (!bridges) over.then((l) => { if (l.length) list.stale = true; }); // and are asked for again once they are there
    this.lost = null;
    this.#join();
    if (better.length) this.changed(better);
    const next = squares.find((s) => performance.now() > (this.#dull.get(`${s}`) ?? 0));
    if (next && !this.#reading) this.#reading = this.read(...next).catch((err) => { this.blind = err.message; }).then((known) => { if (known) this.scanned?.(...next); else this.#dull.set(`${next}`, performance.now() + 600000); for (const l of this.#lists) if ((known || l.squares.length > 1) && l.squares.some((s) => `${s}` === `${next}`)) l.stale = true; }).finally(() => { this.#reading = null; });
  }

  /** All that is known, in one. */
  #join() {
    const homes = new Map();
    for (const l of this.#lists) for (const [id, h] of l.homes) homes.set(id, h);
    for (const h of this.homes.values()) if (h.busy && !homes.has(h.id)) homes.set(h.id, h); // whatever is broken stays
    this.homes = homes;
    this.trees = this.#lists.flatMap((l) => l.trees);
    this.lots = this.#lists.flatMap((l) => l.lots);
    this.#farms();
  }

  /** What is known about a place of the frame: another word as soon as that is more. */
  known(x, z, reach) { return this.#lists.filter((l) => { const [a, b] = this.#spot(l); return Math.max(Math.abs(a - x), Math.abs(b - z)) < REACH + reach; }).map((l) => l.number).join(); }

  /** Where in the frame somebody is who knows where on Earth that is. */
  #spot(o) { if (o.spot?.frame !== this.#frame) { const [x, z] = this.place(o.lat, o.lon); o.spot = { frame: this.#frame, x, z }; } return [o.spot.x, o.spot.z]; }

  /** The houses by where they stand, so that nobody has to go through all of them. */
  #grid() {
    const { homes } = this;
    if (this.#cells?.homes === homes && this.#cells.frame === this.#frame) return this.#cells.map;
    const map = new Map();
    for (const h of homes.values()) {
      const [x, z] = this.#spot(h), r = h.wide ??= 14 + h.b.ring.reduce((m, [lon, lat]) => Math.max(m, Math.hypot((lon - h.lon) * east(h.lat), (lat - h.lat) * north)), 0); // it may stand a few meters beside that, see align()
      for (let i = Math.floor((x - r) / CELL); i <= (x + r) / CELL; i++) for (let j = Math.floor((z - r) / CELL); j <= (z + r) / CELL; j++) { const k = square(i, j), l = map.get(k); if (l) l.push(h); else map.set(k, [h]); }
    }
    this.#cells = { homes, frame: this.#frame, map };
    return map;
  }
  #cells = null;
  #round = 0;
  /** Round outlines close to each other are tanks, whatever else the lists call them. */
  #farms() {
    const round = [];
    for (const h of this.homes.values()) {
      if (h.disc === undefined) { const k = east(h.lat), c = h.b.ring?.length > 9 ? circle(h.b.ring.map(([lon, lat]) => [(lon - h.lon) * k, -(lat - h.lat) * north])) : null; h.disc = c && c.r > 2.2 && c.r < 60 ? [h.lon * k + c.x, c.z - h.lat * north] : null; }
      if (h.disc) round.push(h);
    }
    for (const h of round) if (h.b.farm === undefined || h.plan === undefined) h.b.farm = round.filter((o) => Math.hypot(o.disc[0] - h.disc[0], o.disc[1] - h.disc[1]) < 160).length;
  }

  /** Asks again next time. */
  forget() { this.homes = new Map(); this.trees = this.lots = this.#lists = []; }

  /** All of them are whole again, and may get better. */
  rest() { for (const h of this.homes.values()) h.busy = false; for (const l of this.#lists) l.stale = true; }

  #home(b) { const [lon, lat] = b.ring[0]; return { id: b.id, lat, lon, b, frame: -1 }; }

  /** How it is built, worked out when it is needed for the first time: where it stands and about how high it is. Its roof is only looked at closely when it gets built (measured() in real.js). */
  plan(h) {
    if (h.plan !== undefined) return h.plan;
    const flat = (ring) => ring.map(([lon, lat]) => [(lon - h.lon) * east(h.lat), -(lat - h.lat) * north]), s = h.plan = survey(h.b, flat(h.b.ring), h.b.parts?.map((p) => ({ ...p, ring: flat(p.ring) }))) ?? 0, g = s && (s.kind === 'house' || s.kind === 'shed') && this.lies(h);
    if (g) s.land = land(s, g); // so its doors and windows know where the ground is
    return s;
  }

  #soon = null;
  /** A bit in every picture, ahead of time: how the houses around a spot are built. A bomb wants to know that of dozens of them at once. ms: how long it may take. */
  ahead(x, z, reach, ms = 1) {
    const s = this.#soon, end = performance.now() + ms;
    if (!s || s.homes !== this.homes || s.frame !== this.#frame || Math.hypot(s.x - x, s.z - z) > 0.3 * reach) {
      const list = [];
      for (const h of this.homes.values()) if (h.plan === undefined && !h.disc) { const [u, v] = this.#spot(h), d = Math.hypot(u - x, v - z); if (d < reach) list.push([d, h]); } // tanks wait: what they are depends on how many of them there are
      this.#soon = { homes: this.homes, frame: this.#frame, x, z, list: list.sort((a, b) => b[0] - a[0]) };
      return;
    }
    while (s.list.length && performance.now() < end) this.plan(s.list.pop()[1]);
  }

  /** A place without a house, for the trees of a forest: it says of itself what a house would say. */
  clearing(lat, lon) {
    const [x, z] = this.place(lat, lon), a = 2 / north, b = 2 / east(lat), id = `wood:${Math.round(lat * 5000)},${Math.round(lon * 4000)}`;
    return { id, lat, lon, x, z, corner: [x, z], r: 0, out: [], plan: 0, frame: this.#frame, b: { id, ring: [[lon - b, lat - a], [lon + b, lat - a], [lon + b, lat + a], [lon - b, lat + a]] } };
  }

  /** The frame everything is counted in changed: place(lat, lon) gives x and z in it. */
  settle(place) { this.place = place; this.#frame++; }

  /** Where it stands, in the frame. */
  put(h) {
    if (h.frame === this.#frame) return h;
    const s = this.plan(h), [x0, z0] = this.place(h.lat, h.lon), x = x0 + (h.dx ?? 0), z = z0 + (h.dz ?? 0);
    h.frame = this.#frame;
    if (!s) return Object.assign(h, { x: Infinity, z: Infinity, out: [], r: 0 });
    const c = Math.cos(s.turn), n = Math.sin(s.turn);
    return Object.assign(h, { corner: [x, z], x: x + s.at[0], z: z + s.at[1], out: s.poly.map(([u, v]) => [x + s.at[0] + u * c + v * n, z + s.at[1] + v * c - u * n]), r: Math.max(...s.poly.map((p) => Math.hypot(...p))) });
  }

  /** The lists and Google's pictures lie a meter or two beside each other, in a whole neighborhood by about the same, and every kind of list by its own measure. This moves a house, as it is, by the small step with which its walls stand where the ground drops. high(x, z): how high it is there, or null. */
  async align(home, high, map) {
    this.put(home);
    const N = 7, W = 2 * N + 1, STEP = 0.5, of = (h) => (h.b.moved ? 2 : h.b.id[0] === 'f' ? 1 : 0), far = Math.max(55, home.r + 20), around = this.near(home.x, home.z, far).map((o) => o.home).filter((h) => h.b.kind !== 'bridge' && of(h) === of(home) && h.out.length && Math.hypot(h.x - home.x, h.z - home.z) < far).sort((a, b) => Math.hypot(a.x - home.x, a.z - home.z) - Math.hypot(b.x - home.x, b.z - home.z)).slice(0, 26);
    for (const h of around) {
      if (h.map === map) continue;
      const r = rest();
      if (r) await r;
      const fit = h.fit = new Float32Array(W * W), dx = h.dx ?? 0, dz = h.dz ?? 0, spots = [], step = Math.max(1.1, h.r / 12);
      h.out.forEach(([a, b], i) => { const [c, d] = h.out[(i + 1) % h.out.length], l = Math.hypot(c - a, d - b), u = (c - a) / l, v = (d - b) / l; for (let t = 0.7; t < l - 0.5; t += step) spots.push([a - dx + u * t, b - dz + v * t, v, -u]); }); // and the way in
      for (let j = 0; j < W; j++) for (let i = 0; i < W; i++) { const x = (i - N) * STEP, z = (j - N) * STEP; let sum = 0; for (const [p, q, u, v] of spots) { const a = high(p + x + 0.9 * u, q + z + 0.9 * v), b = high(p + x - 0.9 * u, q + z - 0.9 * v); if (a !== null && b !== null) sum += Math.max(-1, Math.min(5, a - b)); } fit[j * W + i] = sum / Math.max(1, spots.length); }
      h.map = map;
    }
    if (!around.length || !home.fit || around.some((h) => !h.fit)) return; // the lists changed in the meantime: it may not even be in them anymore
    const [own, stiff] = of(home) === 2 ? [0.15, 0.06] : [0.6, 0.025]; // the laser had it in the right place: then only all of them together lie a bit beside the picture
    let best = -Infinity, dx = 0, dz = 0;
    for (let j = 0; j < W; j++) for (let i = 0; i < W; i++) { const x = (i - N) * STEP, z = (j - N) * STEP, k = j * W + i, good = around.reduce((s, h) => s + h.fit[k], 0) / around.length + own * home.fit[k] - stiff * (x * x + z * z); if (good > best) { best = good; dx = x; dz = z; } }
    if (dx === (home.dx ?? 0) && dz === (home.dz ?? 0)) return;
    home.dx = dx;
    home.dz = dz;
    home.frame = -1;
    this.put(home);
  }

  /** How much higher the bare ground is at a spot than at the foot of a house, by the laser scan. Null without one. sink: so much deeper than the lowest ground around it does it stand, see partsOf() in real.js. */
  rise(h, x, z) { const g = this.lies(h); return g ? g(x - h.corner[0], z - h.corner[1]) + (h.sink ?? 0) : null; }

  /** The ground around it by the laser scan, see yard.js, or 0. */
  lies(h) { return h.lies ??= (h.plan?.own ? null : ground(h.b.scan?.g)) ?? 0; }

  /** The houses within reach of a spot, the closest first: { home, far }. far is 0 inside of one. */
  near(x, z, reach, all = false) { // all: also those where nothing stands in Google's picture, see none
    const out = [], map = this.#grid(), round = ++this.#round;
    if (!Number.isFinite(x + z)) return out;
    for (let i = Math.floor((x - reach) / CELL); i <= (x + reach) / CELL; i++) for (let j = Math.floor((z - reach) / CELL); j <= (z + reach) / CELL; j++) for (const h of map.get(square(i, j)) ?? []) {
      if (h.round === round || (h.none && !all)) continue;
      h.round = round;
      if (h.plan === undefined) { const [u, v] = this.#spot(h); if (Math.hypot(u - x, v - z) > h.wide + 6 + reach) continue; } // nobody has to know how one is built that is that far away
      const p = this.put(h);
      if (Math.hypot(p.x - x, p.z - z) > p.r + reach) continue;
      const far = within(p.out, x, z) ? 0 : beside(p.out, x, z);
      if (far <= reach) out.push({ home: h, far });
    }
    return out.sort((a, b) => a.far - b.far || a.home.r - b.home.r);
  }

  /** The trees within reach of a spot, in the frame. */
  wood(x, z, reach) {
    const out = [];
    for (const l of this.#lists) {
      const [cx, cz] = this.#spot(l), k = east(l.lat), far = reach + 4, [x0, y0, x1, y1] = l.box; // the frame lies a little turned there, but never by that much
      if (!l.trees.length || cx + (x0 - l.lon) * k > x + far || cx + (x1 - l.lon) * k < x - far || cz - (y1 - l.lat) * north > z + far || cz - (y0 - l.lat) * north < z - far) continue;
      for (const t of l.trees) {
        const [lon, lat, h, r, base, kind] = t;
        if (Math.abs(cx + (lon - l.lon) * k - x) > far || Math.abs(cz - (lat - l.lat) * north - z) > far) continue;
        const [a, b] = this.place(lat, lon);
        if (Math.hypot(a - x, b - z) < reach && !this.#bridged(lat, lon) && !this.#indoors(a, b)) out.push({ x: a, z: b, h, r, base, kind });
      }
    }
    return out;
  }
  /** Does the laser take something else for a house: a bridge, or a few vans on a parking lot? */
  mistaken(h) {
    if (h.b.id[0] !== 'l') return false;
    const { ring } = h.b, [X, Y] = [0, 1].map((k) => ring.map((p) => p[k])), [x0, x1, y0, y1] = [Math.min(...X), Math.max(...X), Math.min(...Y), Math.max(...Y)];
    let n = 0, on = 0;
    for (let i = 0; i < 12; i++) for (let j = 0; j < 12; j++) { const x = x0 + (i + 0.5) / 12 * (x1 - x0), y = y0 + (j + 0.5) / 12 * (y1 - y0); if (within(ring, x, y)) { n++; if (this.#bridged(y, x)) on++; } }
    if (on > 0.2 * n) return true;
    const x = (x0 + x1) / 2, y = (y0 + y1) / 2;
    return Math.max((x1 - x0) * east(y), (y1 - y0) * north) < 14 && this.lots.some((l) => within(l.ring, x, y));
  }

  /** Would a tree stand in a house there? The laser took what is on that roof for a treetop, because the house was on no list yet. */
  #indoors(x, z) { return (this.#grid().get(square(Math.floor(x / CELL), Math.floor(z / CELL))) ?? []).some((h) => h.b.kind !== 'bridge' && within(this.put(h).out, x, z)); }
  /** Is there a bridge at a spot on Earth? The laser takes its lamps, its signs and its piers for trees. */
  #bridged(lat, lon) {
    if (this.#spans?.of !== this.homes) { // every few meters a point of it, in boxes of 12 meters
      const { homes } = this, boxes = new Map(), [first] = homes.values(), wide = first ? east(first.lat) : 1;
      for (const h of homes.values()) if (h.b.kind === 'bridge' && h.plan) for (const [u, v] of h.plan.line) { const x = h.lon * wide + u, y = v - h.lat * north, key = Math.floor(x / 12) + ',' + Math.floor(y / 12); boxes.set(key, [...boxes.get(key) ?? [], [x, y, h.plan.half + 1.5]]); }
      this.#spans = { of: homes, boxes, wide };
    }
    const { boxes, wide } = this.#spans, x = lon * wide, y = -lat * north, i = Math.floor(x / 12), j = Math.floor(y / 12);
    if (boxes.size) for (let a = i - 1; a <= i + 1; a++) for (let b = j - 1; b <= j + 1; b++) for (const [u, v, r] of boxes.get(a + ',' + b) ?? []) if ((u - x) ** 2 + (v - y) ** 2 < r * r) return true;
    return false;
  }
  #spans = null;

  /** Is a spot of the frame on a parking lot? */
  parks(x, z) {
    for (const { ring } of this.lots) {
      const [a, b] = this.place(ring[0][1], ring[0][0]);
      if (Math.hypot(a - x, b - z) < 500 && within(ring.map(([lon, lat]) => this.place(lat, lon)), x, z)) return true;
    }
    return false;
  }

  /** Pieces of parking lots within reach of a spot, in the frame, the closest first: { id, ring and aisles of the whole lot, mid: the middle of the piece, box: its corners, mine(x, z): does a spot belong to it }. */
  yards(x, z, reach) {
    const out = [], had = new Set();
    for (const { ring: [first], ring: all, aisles = [] } of this.lots) {
      const [a, b] = this.place(first[1], first[0]), id = `${first[0]},${first[1]}`;
      if (had.has(id) || Math.hypot(a - x, b - z) > 500) continue;
      had.add(id); // a lot on the edge of two squares is in both lists
      const flat = (line) => line.map(([lon, lat]) => this.place(lat, lon)), ring = flat(all);
      if (!within(ring, x, z) && beside(ring, x, z) > reach) continue;
      const [x0, z0, x1, z1] = [0, 1, 2, 3].map((k) => (k < 2 ? Math.min : Math.max)(...ring.map((p) => p[k % 2]))), nx = Math.max(1, Math.round((x1 - x0) / TILE)), nz = Math.max(1, Math.round((z1 - z0) / TILE)), w = (x1 - x0) / nx, d = (z1 - z0) / nz;
      for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
        const u = x0 + i * w, v = z0 + j * d, far = Math.hypot(Math.max(0, u - x, x - u - w), Math.max(0, v - z, z - v - d));
        if (far > reach || !Array.from({ length: 49 }, (_, k) => [u + (k % 7 + 0.5) * w / 7, v + (Math.floor(k / 7) + 0.5) * d / 7]).some(([p, q]) => within(ring, p, q))) continue;
        out.push({ id: `${id}/${i},${j}`, ring, aisles: aisles.map(flat), mid: [u + w / 2, v + d / 2], box: [u, v, u + w, v + d], far, mine: (p, q) => (p >= u || !i) && (q >= v || !j) && (p < u + w || i === nx - 1) && (q < v + d || j === nz - 1) });
      }
    }
    return out.sort((p, q) => p.far - q.far);
  }

  /** Which part of a large one lies there. */
  part(h, x, z) {
    const s = this.plan(h), c = Math.cos(s.turn), n = Math.sin(s.turn), u = (x - h.x) * c - (z - h.z) * n, v = (x - h.x) * n + (z - h.z) * c;
    let best = 0, least = Infinity;
    for (let i = 0; i < s.parts.length; i++) { const b = s.parts[i]; if (!b) continue; const d = Math.max(b[0] - u, 0, u - b[2]) ** 2 + Math.max(b[1] - v, 0, v - b[3]) ** 2; if (d < least) { least = d; best = i; } }
    return best;
  }
}
