// The sky over a place as the FAA has it: airspace, how high a drone may go there, airports, fixes. And somebody who watches: whoever climbs into a Class C without asking hears about it, in the words real controllers use (FAA Order JO 7110.65, 2-1-27).
// Knows nothing of the screen and nothing of the 3D world, so it can be tested on its own. Heights are in meters, over sea level (msl) or over the ground (agl). sky.py gets the data.
export const FOOT = 0.3048, CEILING = 400; // feet: how high a drone may fly without asking anybody, where nobody controls the air
const PER = 120; // the squares of the grid for drones: so many per degree
const ORDER = { P: 0, R: 1, B: 2, C: 3, D: 4, E: 5 };

/** Does a spot lie inside of a shape: an outline and the holes in it, [lon, lat] each? */
export function covers(shape, lon, lat) {
  let is = false;
  for (const ring of shape) for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) { const [a, b] = ring[i], [c, d] = ring[j]; if ((b > lat) !== (d > lat) && lon < (c - a) * (lat - b) / (d - b) + a) is = !is; }
  return is;
}

/** Meters to the east and to the north from one spot to another. */
export function away(from, to) { return [(to.lon - from.lon) * 111320 * Math.cos((from.lat + to.lat) / 2 * Math.PI / 180), (to.lat - from.lat) * 110950]; }
export const bearing = (east, north) => (Math.atan2(east, north) * 180 / Math.PI + 360) % 360;

/** "ALBANY COUNTY AIRPORT CLASS C" is Albany to everybody who works there. */
export const town = (name) => (name ?? '').replace(/\b(CLASS [A-G]\d?|COUNTY|INTERNATIONAL|INTL|MUNICIPAL|MUNI|REGIONAL|RGNL|AIRPORT|AIRPARK|FIELD|FLD|EXECUTIVE|MEMORIAL|METROPOLITAN|METRO)\b.*$/i, '').trim().toUpperCase() || (name ?? '').toUpperCase();

export class Sky {
  spaces = []; // { class, id, name, low, high, ground, shapes, box }
  fields = [];
  navaids = [];
  fixes = [];
  sea = null; // how high sea level is over the ellipsoid of the GPS, in meters
  version = 0;
  #grid = new Map();
  #square = null;
  #asking = null;
  #again = 0;

  /** ask(lat, lon): what sky.py knows. */
  constructor(ask) { this.ask = ask; }

  /** Gets what belongs to a spot, if it is not there yet. */
  look({ lat, lon }, now = performance.now()) {
    const square = `${Math.floor(lat * 2)},${Math.floor(lon * 2)}`;
    if (square === this.#square || this.#asking || now < this.#again) return this.#asking;
    return this.#asking = this.ask(lat, lon).then((d) => { this.take(d); this.#square = square; this.lost = null; }, (err) => { this.lost = err.message; this.#again = now + 30000; }).finally(() => { this.#asking = null; });
  }

  take({ airspace = [], grid = [], fields = [], navaids = [], fixes = [], sea = null }) {
    this.spaces = airspace.map((a) => { const all = a.shapes.flatMap((s) => s[0]), X = all.map((p) => p[0]), Y = all.map((p) => p[1]); return { ...a, box: [Math.min(...X), Math.min(...Y), Math.max(...X), Math.max(...Y)] }; });
    this.#grid = new Map(grid.map(([lon, lat, feet]) => [`${Math.floor(lon * PER)},${Math.floor(lat * PER)}`, feet]));
    Object.assign(this, { fields, navaids, fixes, sea });
    this.version++;
  }

  /** How many feet over the ground a drone gets there without a phone call, or null where nobody drew a grid. */
  ceiling(lat, lon) { return this.#grid.get(`${Math.floor(lon * PER)},${Math.floor(lat * PER)}`) ?? null; }

  /** All squares of that grid: [lon, lat, feet], their middles. */
  *cells() { for (const [k, feet] of this.#grid) { const [i, j] = k.split(',').map(Number); yield [(i + 0.5) / PER, (j + 0.5) / PER, feet]; } }

  /** The airspace a spot lies in, the strictest first. */
  at(lat, lon, msl) {
    return this.spaces.filter(({ low, high, ground, box, shapes }) => lon >= box[0] && lon <= box[2] && lat >= box[1] && lat <= box[3] && (ground || msl >= low) && (high === null || msl <= high) && shapes.some((s) => covers(s, lon, lat))).sort((a, b) => ORDER[a.class] - ORDER[b.class]);
  }

  /** The next one up or down at a spot, for "how far to the shelf": { space, by: meters up (or down, below zero) }, or null. */
  next(lat, lon, msl) {
    let best = null;
    for (const s of this.spaces) {
      if (s.ground || lon < s.box[0] || lon > s.box[2] || lat < s.box[1] || lat > s.box[3] || msl >= s.low || !s.shapes.some((q) => covers(q, lon, lat))) continue;
      if (!best || s.low - msl < best.by) best = { space: s, by: s.low - msl };
    }
    return best;
  }

  /** Is a spot on a runway? */
  tarmac(lat, lon) {
    return this.fields.some((f) => f.runways.some(({ ends: [a, b], wide }) => {
      const [x, y] = away({ lat, lon }, { lat: a[1], lon: a[0] }), [u, v] = away({ lat, lon }, { lat: b[1], lon: b[0] }), dx = u - x, dy = v - y, t = Math.max(0, Math.min(1, -(x * dx + y * dy) / (dx * dx + dy * dy || 1)));
      return Math.hypot(x + t * dx, y + t * dy) < (wide || 30) / 2 + 2;
    }));
  }

  /** The closest airport with a runway, and how far it is in meters. */
  field(lat, lon) {
    let best = null, near = Infinity;
    for (const f of this.fields) if (f.runways.length && !f.private) { const d = Math.hypot(...away({ lat, lon }, { lat: f.at[1], lon: f.at[0] })); if (d < near) { near = d; best = f; } }
    return best && { field: best, far: near };
  }
}

/** Who you have to call. */
/** What they are called on the radio, by the name of the airport, from the FAA (web/towers.json): { ALB: [tower, approach control, frequency of the tower, of approach control, of the ground, of departure control, the Center that is responsible, its frequency,
 *  the ends of runways with an ILS: '01 19', the ones where the pattern goes to the right, and where one lands behind the beginning of the pavement: '28:363', in meters] }. */
export const RADIO = {};
export const tower = ({ id, name }) => RADIO[id]?.[0] ?? town(name);
function office({ class: kind, id, name }) { return kind === 'P' || kind === 'R' ? null : kind === 'B' || kind === 'C' ? `${RADIO[id]?.[1] || town(name)} APPROACH` : `${tower({ id, name })} TOWER`; }

const PHONES = [10, 13, 17, 21, 24, 28, 32, 35, 39, 42, 46, 49, 51, 54, 58, 60, 63, 67, 71, 75, 78, 82, 86, 93, 97]; // 555-0100 to 0199 belong to nobody

/** Watches one drone. */
export class Watch {
  on = true;
  deviations = 0;
  now = { space: null, may: CEILING, over: false }; // in which airspace, how many feet over the ground it may go, and does it fly higher than that
  #since = 0;
  #told = new Set(); // it hears it once, and again only after it was away for a while
  #left = new Map();

  constructor(sky) { this.sky = sky; }

  /** Once per picture. { lat, lon, msl, agl, flying }: agl null when nobody knows. Gives what there is to say, or null: { what: 'deviation', space, office, phone, times }. */
  step(dt, { lat, lon, msl, agl, flying }) {
    const inside = this.sky.at(lat, lon, msl), space = inside[0] ?? null, feet = agl === null ? null : agl / FOOT, closed = space && (space.class === 'P' || space.class === 'R');
    const may = !space ? CEILING : closed ? 0 : Math.min(CEILING, this.sky.ceiling(lat, lon) ?? 0), over = flying && feet !== null && feet > may + 12;
    this.now = { space, may, over, up: this.sky.next(lat, lon, msl) };
    for (const id of this.#told) { if (inside.some((s) => name(s) === id)) { this.#left.delete(id); continue; } const t = (this.#left.get(id) ?? 0) + dt; this.#left.set(id, t); if (t > 45) { this.#told.delete(id); this.#left.delete(id); } }
    this.#since = over && space ? this.#since + dt : 0;
    if (!this.on || this.#since < 2.5 || this.#told.has(name(space))) return null;
    this.#told.add(name(space));
    this.deviations++;
    return { what: 'deviation', space, office: office(space), phone: `555-01${PHONES[(this.deviations * 7) % PHONES.length]}`, times: this.deviations };
  }

  /** A new flight: whatever happened before is forgotten. */
  fresh() { this.#told.clear(); this.#left.clear(); this.#since = 0; }
}
const name = (s) => `${s.class}${s.id ?? s.name}`; // all shelves of one Class C are one airspace

/** The words. call: who is meant. {this|that}: see phrases.js. */
export function brasher({ space, office: who, phone }, call) {
  if (space.class === 'P' || space.class === 'R') return `${call}, YOU ARE IN {${space.name}|RESTRICTED AIRSPACE}. SOMEBODY IS ALREADY ON THE WAY.`;
  return `${call}, POSSIBLE PILOT DEVIATION. ADVISE YOU CONTACT {${who}|${/APPROACH$/.test(who) ? 'APPROACH' : 'THE TOWER'}} AT ${phone}.`;
}
