// The public map services can take half a minute to answer, and a browser keeps only six connections open to one server. So whatever has to wait for them shares a few lanes, the page and all its workers together, and the quick things (weather, planes, radio, ground) never stand in line behind it.
// What is closest to the drone at that moment goes first, and not what was asked for first: it may have left that place a minute ago. And what somebody else is getting right now does not take up a second lane.
const LANES = { maps: 2, photos: 2, points: 1 }; // lists of buildings and roads, pictures from above, and laser scans
const waiting = {}; // kind -> { jobs, lookers }: what of ours still has to go, and how many look for a free lane for it
let turn = 0;

/** Does ask() as soon as a lane of that kind is free, and gives what it gives. name: what it is about, when others may ask for the same: our server keeps it, so the second one is quick. far(): how far away that is by now; without it, it is right here. */
export function lane(kind, ask, name = null, far = null, locks = globalThis.navigator?.locks) {
  if (!locks) return Promise.resolve().then(ask);
  const w = waiting[kind] ??= { jobs: [], lookers: 0 };
  return new Promise((ok, no) => { w.jobs.push({ ask, name, far, ok, no }); if (w.lookers < LANES[kind]) { w.lookers++; serve(kind, w, locks); } });
}

async function serve(kind, w, locks) {
  const go = async (j) => { w.jobs.splice(w.jobs.indexOf(j), 1); await Promise.resolve().then(j.ask).then(j.ok, j.no); };
  /** In a lane: does the closest one that nobody else is getting right now, of two in the same place the newer one. Gives the closest when somebody is getting all of them. */
  const next = async () => {
    const all = [...w.jobs].reverse().map((j) => [j, j.far?.() ?? 0]).sort((a, b) => a[1] - b[1]).map(([j]) => j);
    for (const j of all) {
      if (!w.jobs.includes(j)) continue; // our other looker has it
      if (!j.name) { await go(j); return null; }
      let mine = false;
      await locks.request(`${kind} ${j.name}`, { ifAvailable: true }, (free) => { if (!free || !w.jobs.includes(j)) return null; mine = true; return go(j); });
      if (mine) return null;
    }
    return all.find((j) => w.jobs.includes(j)) ?? null;
  };
  try {
  while (w.jobs.length) {
    let mine = false, busy = null;
    for (let i = 0; i < LANES[kind] && !mine; i++) await locks.request(`${kind} lane ${i}`, { ifAvailable: true }, async (free) => { if (free) { mine = true; busy = await next(); } });
    if (!mine) await locks.request(`${kind} lane ${turn++ % LANES[kind]}`, async () => { busy = await next(); });
    if (busy) await locks.request(`${kind} ${busy.name}`, () => null); // until they have it
  }
  } finally { w.lookers--; } // in the same breath as the look at what is left, or something that comes in between would never be served
}
