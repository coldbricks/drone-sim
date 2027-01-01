// A reason to smash: dares. Each of them looks at one round, from the first throw until everything stands up again.
import { dollars } from './bill.js';

const FT = 3.28084, HOUSE = 120000; // a shed does not count as a house
const share = (a, b) => (b ? a / b : 0), whole = (s) => [...s.homes.values()].filter((h) => h.worth > HOUSE), fallen = (h) => share(h.down, h.all), percent = (x) => `${Math.round(100 * x)}%`;
const stations = (s) => [...s.homes.values()].reduce((m, h) => (h.kind === 'canopy' ? Math.max(m, fallen(h)) : m), 0);
const most = (list) => list.reduce((m, x) => Math.max(m, x), 0), poles = (s) => ['pole', 'pole2', 'pole3'].reduce((n, k) => n + (s.props?.get(k) ?? 0), 0);

/** done(s): did they make it, best(s): how close they came, as [a number that grows, how it is written]. s: { homes, total, cars: scrap, thrown, arms: what was thrown, far: { toilet: how far one flew }, mover: { far, fast } of the best hit on a moving car, lanes: closed ones, near: how many buildings stand close by, props: what along the street is broken, name -> how many, jets: how many fountains there are } */
export const DARES = [
  { id: 'one', name: 'ONE BALL', say: 'Bring a house down with a single steel ball. No bomb, no meteor, and EXPLOSIVE switched off.',
    done: (s) => s.thrown === 1 && s.plain && whole(s).some((h) => fallen(h) >= 0.8), best: (s) => (s.thrown === 1 && s.plain ? [most(whole(s).map(fallen)), (x) => `${percent(x)} DOWN`] : null) },
  { id: 'windows', name: 'OPEN HOUSE', say: 'Break every window of a house and leave the walls standing. Some drones are louder than others.',
    done: (s) => whole(s).some((h) => h.panes >= 6 && share(h.burst, h.panes) >= 0.9 && share(h.down - h.burst, h.all - h.panes) < 0.06),
    best: (s) => [most(whole(s).filter((h) => h.panes >= 6 && share(h.down - h.burst, h.all - h.panes) < 0.06).map((h) => share(h.burst, h.panes))), (x) => `${percent(x)} OF THE WINDOWS`] },
  { id: 'neighbors', name: 'GOOD NEIGHBOR', say: 'Flatten a house, and do not scratch the ones next to it.',
    done: (s) => { const flat = whole(s).filter((h) => fallen(h) >= 0.8); return flat.length === 1 && s.near >= 2 && [...s.homes.values()].every((h) => h === flat[0] || h.down <= 3); } },
  { id: 'toilet', name: 'THE THRONE', say: 'Make a toilet fly 100 feet.', done: (s) => (s.far.toilet ?? 0) * FT >= 100, best: (s) => [s.far.toilet ?? 0, (x) => `${Math.round(x * FT)} FEET`] },
  { id: 'cheap', name: 'SMALL BALL, BIG BILL', say: '$100,000 of damage, and nothing heavier than the 2-ton ball. EXPLOSIVE has to be off.', done: (s) => s.light && s.total >= 1e5, best: (s) => (s.light ? [s.total, dollars] : null) },
  { id: 'million', name: 'MILLION DOLLAR BABY', say: '$1,000,000 of damage in one round.', done: (s) => s.total >= 1e6, best: (s) => [s.total, dollars] },
  { id: 'mover', name: 'MOVING TARGET', say: 'Hit a car that drives, from 300 feet away.', done: (s) => (s.mover?.far ?? 0) * FT >= 300, best: (s) => [s.mover?.far ?? 0, (x) => `${Math.round(x * FT)} FEET`] },
  { id: 'pile', name: 'PILEUP', say: 'Five cars for the scrapyard in one round.', done: (s) => s.cars >= 5, best: (s) => [s.cars, (x) => `${x} CARS`] },
  { id: 'fuel', name: 'FILL IT UP', say: 'A gas station, with one throw: every pump, and nine tenths of the roof over them.', done: (s) => s.thrown === 1 && stations(s) >= 0.9, best: (s) => (s.thrown === 1 ? [stations(s), (x) => `${percent(x)} DOWN`] : null) },
  { id: 'closed', name: 'ROAD CLOSED', say: 'Close a road with four lanes or more. All of them. The traffic page will tell people why.', done: (s) => s.lanes >= 4, best: (s) => [s.lanes, (x) => `${x} LANES`] },
  { id: 'mail', name: 'MAILBOX BASEBALL', say: 'Five mailboxes in one round, with steel balls. EXPLOSIVE has to be off.', done: (s) => s.plain && (s.props?.get('letterbox') ?? 0) >= 5, best: (s) => (s.plain ? [s.props?.get('letterbox') ?? 0, (x) => `${x} OF 5`] : null) },
  { id: 'dark', name: 'LIGHTS OUT', say: 'Six power poles in one round. It looks best at night.', done: (s) => poles(s) >= 6, best: (s) => [poles(s), (x) => `${x} OF 6`] },
  { id: 'wet', name: 'WATER PARK', say: 'Three fountains at once. Hydrants count, and so do the water mains under the roads.', done: (s) => (s.jets ?? 0) >= 3, best: (s) => [s.jets ?? 0, (x) => `${x} OF 3`] },
  { id: 'ace', name: 'SPLASH ONE', say: 'Bring down a plane in flight. Everybody on board has a parachute.', done: (s) => (s.planes ?? 0) >= 1, best: (s) => [s.planes ?? 0, (x) => `${x} DOWN`] },
  { id: 'sweep', name: 'CLEAN SWEEP', say: 'Leave nothing of a big building: 95 % of more than 5,000 pieces.', done: (s) => [...s.homes.values()].some((h) => h.all >= 5000 && fallen(h) >= 0.95), best: (s) => [most([...s.homes.values()].filter((h) => h.all >= 5000).map(fallen)), (x) => `${percent(x)} DOWN`] },
];

export class Dares {
  done = {}; // id -> when, in ms
  best = {}; // id -> the number
  #store;

  /** store: something like localStorage, told(dare): one of them was just done. */
  constructor({ store = null, told = () => {} } = {}) {
    this.#store = store;
    this.told = told;
    try { const was = JSON.parse(store?.getItem('drone_dares') ?? '{}'); this.done = was.done ?? {}; this.best = was.best ?? {}; } catch { /* then from the start */ }
  }

  get count() { return DARES.filter((d) => this.done[d.id]).length; }

  /** A few times a second. s: see above. */
  look(s) {
    let new1 = false;
    for (const d of DARES) {
      const b = d.best?.(s);
      if (b && b[0] > (this.best[d.id] ?? 0)) { this.best[d.id] = b[0]; new1 = true; }
      if (this.done[d.id] || !d.done(s)) continue;
      this.done[d.id] = Date.now();
      new1 = true;
      this.told(d);
    }
    if (new1) this.#store?.setItem('drone_dares', JSON.stringify({ done: this.done, best: this.best }));
    return new1;
  }

  /** What the list says: [{ id, name, say, done, best }]. */
  rows() {
    return DARES.map((d) => { const how = d.best?.({ homes: new Map(), total: 0, cars: 0, thrown: 1, plain: true, light: true, far: {}, lanes: 0, near: 0 })?.[1], x = this.best[d.id]; return { id: d.id, name: d.name, say: d.say, done: Boolean(this.done[d.id]), best: how && x ? how(x) : '' }; });
  }
}
