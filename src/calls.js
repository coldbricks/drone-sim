// Who comes when something blows up: a patrol car first, then a fire engine and an ambulance, and the worse it gets, the more of them. When it has been quiet for a while they go home. This only counts and decides; drivers.js lets them drive there.
const APART = 260, QUIET = 240, MOST = 14; // meters from one place to the next one, seconds without another bang until they leave, and so many at once in the whole town
/** [how bad it has to be, who comes, so many seconds after it began]. Every bang counts 1, a large one 2. */
export const PLAN = [[1, 'police', 7], [2, 'fire', 13], [3, 'ambulance', 19], [6, 'police', 26], [8, 'fire', 32], [14, 'ambulance', 40], [18, 'police', 47], [24, 'fire', 54]];

export class Calls {
  sites = []; // { n, x, z, bad, began, last, sent: how much of the plan, away: who was there or on the way when the road was gone, look: when to try again }
  #n = 0;

  /** send(site, what, n, there): one of them has to come to place number n, or was there already. home(n): those from there can go. */
  constructor({ send, home }) { Object.assign(this, { send, home }); }

  /** Something blew up at p at that second. p: { x, z }, in meters, and whatever else send() wants to know about the place. */
  bang(p, now, reach = 10) {
    let s = null;
    for (const o of this.sites) if (Math.hypot(o.x - p.x, o.z - p.z) < APART && (!s || Math.hypot(o.x - p.x, o.z - p.z) < Math.hypot(s.x - p.x, s.z - p.z))) s = o;
    if (!s) { s = { ...p, n: ++this.#n, bad: 0, began: now, last: now, sent: 0, away: [], look: 0 }; this.sites.push(s); }
    s.bad += reach > 9 ? 2 : 1;
    s.last = now;
  }

  /** Now and then. here: how many are out there already. */
  tick(now, here = 0) {
    for (const s of [...this.sites]) {
      const next = PLAN[s.sent];
      if (next && s.bad >= next[0] && now - s.began >= next[2] && here < MOST) { s.sent++; here++; this.send(s, next[1], s.n); continue; } // one at a time
      if (s.away.length && now > s.look) { s.look = now + 4; this.send(s, s.away.shift(), s.n, true); }
      if (now - s.last > QUIET && now - s.began > QUIET) { this.sites.splice(this.sites.indexOf(s), 1); this.home(s.n); }
    }
  }

  /** Somebody flew so far away that there are no roads there anymore: who was at one of the places. When the roads are back, they stand there again. list: [what, n] each. */
  lost(list) { for (const [what, n] of list) this.sites.find((s) => s.n === n)?.away.push(what); }

  /** All of it is whole again, or somebody jumped somewhere else. */
  clear() { this.sites.length = 0; this.home(null); }
}
