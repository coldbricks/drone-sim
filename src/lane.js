// The public map services can take half a minute to answer, and a browser keeps only six connections open to one server. So whatever has to wait for them shares a few lanes, the page and all its workers together, and the quick things (weather, planes, radio, ground) never stand in line behind it.
const LANES = { maps: 2, photos: 2 }; // lists of buildings and roads, and pictures from above
let turn = 0;

/** Does ask() as soon as a lane of that kind is free, and gives what it gives. */
export async function lane(kind, ask, locks = globalThis.navigator?.locks) {
  if (!locks) return ask();
  for (let i = 0; i < LANES[kind]; i++) {
    let mine = false;
    const got = await locks.request(`${kind} ${i}`, { ifAvailable: true }, (free) => { if (!free) return null; mine = true; return ask(); });
    if (mine) return got;
  }
  return locks.request(`${kind} ${turn++ % LANES[kind]}`, ask);
}
