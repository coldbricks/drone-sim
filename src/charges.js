// Everything explodes: how hard, how soon and where. The physics only knows things with a fuse (wreck-worker.js), and what gets one is said here.
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

/** How far the black cloud of so many kilograms of TNT reaches from its middle, in meters, a second after it went off. After footage of 1,300 pounds of it on a field: 54 meters wide and 45 high by then. */
export const cloud = (kg) => 3.2 * Math.cbrt(kg);

/** Where the cellar of a house is: as high as the street around it. h: how high it is where something came down. That is the roof as long as nobody has opened the house, and the bare ground after that. tall: how high the house is, around: how high it is next to its walls, null where nobody knows. */
export function cellar(h, tall, around) {
  const low = Math.min(h, ...around.filter(Number.isFinite));
  return h - low > 0.6 * tall ? Math.max(low, h - tall - 1) : h;
}

/** A steel ball that is full of it: first it gets through the wall, and then it goes off behind it. kg: how heavy it is. tnt: what it looks like, see cloud(). */
export function shell(kg) { const reach = clamp(6 * (kg / 1814) ** 0.25, 3, 16.5); return { reach, out: 14 + 1.15 * reach, fuse: 0.12, tnt: Math.round((reach / 2) ** 3) }; }

/** The tank of a vehicle, a moment after it was hit: the driver of the next one still sees it coming. gas: it burns, and digs no hole in the road. */
export function tank(kg, luck = Math.random) { const reach = clamp(4.6 * Math.cbrt(kg / 1500), 3.6, 9.5); return { reach, out: 12 + reach, in: 0.3 + 1.2 * luck() ** 1.5, gas: true }; }

/** A tree that lost its hold bursts from inside, like one that was struck by lightning. h: how tall it is, r: how wide its crown is from the middle. */
export function sap({ h, r }, luck = Math.random) { const reach = clamp(Math.max(1.4 * r, 0.3 * h), 2.4, 7.5); return { reach, out: 11 + reach, in: 0.05 + 0.5 * luck() }; }

/** Which trees an explosion takes along: the closer the surer, and each one that goes takes fewer of its neighbors along than the one before, so a wood does not burn down for a single one. trees: { x, z, r, down }, away: how many explosions ago it began. Gives the numbers of those that go. */
export function kindle(trees, x, z, reach, away = 0, luck = Math.random) {
  const out = [];
  trees.forEach((t, i) => { const far = Math.max(0, Math.hypot(t.x - x, t.z - z) - 0.7 * t.r) / reach; if (!t.down && !t.lit && far < 1.35 && luck() < clamp(1.9 - 1.25 * far, 0, 1) * 0.45 ** away) out.push(i); });
  return out;
}

/** How many charges a building has, and how hard they are. size: from its middle to its corners, tall: how high it is. A house has gas in its kitchen, and nothing else. */
export function load(size, tall) { const n = clamp(Math.round(size * size * Math.max(4, tall) / 700), 1, 9), reach = clamp(0.5 * size + 3, 5.5, 10.5); return { n, reach, out: 11 + reach }; }

/** A gas station, a moment after its pumps were hit: the vapor in the tanks under the ground goes up through the fillers, one after the other, the largest first. */
export function station(luck = Math.random) { const at = 1 + 0.7 * luck(); return [{ reach: 13.5, out: 17, tear: 0.3, gas: true, in: at }, { reach: 9.5, out: 15, tear: 0.2, gas: true, in: at + 0.7 + 0.6 * luck() }, { reach: 7.5, out: 13, tear: 0.2, gas: true, in: at + 1.8 + 1.2 * luck() }]; }

/** A tank full of oil: the vapor under its roof goes off all at once, lifts the roof off and opens the shell where it is weak, and then the oil spits a few times. r: how wide it is from the middle, tall: how high, in meters.
 *  fire: how large that looks, up: how far above the spot one sees it, tear: within which part of its reach no joint holds, lift: how fast that goes up which is at least `over` higher. */
export function oil(r, tall, luck = Math.random) {
  const fire = clamp(5.5 + 0.8 * r, 7.5, 23), at = 0.25 + 0.35 * luck(), spit = (k) => ({ reach: 0.2 * fire, fire: 0.6 * fire, out: 4, lift: 7, tear: 0.2, gas: true, up: 1, in: 1.6 + 2.6 * k + 2 * luck() });
  return [{ reach: 4 * r + tall, fire, out: 0, lift: 25 + 0.2 * r, over: tall - 0.3, up: 0.8 * tall, tear: 0, gas: true, in: at }, { reach: 0.95 * r + 1.5, fire: 0.7 * fire, out: 26, lift: 0, tear: 0.1, gas: true, up: 0.2 * tall, in: at + 0.12 }, ...Array.from({ length: clamp(Math.round(r / 5), 1, 4) }, (_, k) => spit(k))];
}

/** How far the fire of a tank jumps, from wall to wall. r: how wide it is from the middle. In Buncefield, in 2005, more than twenty went up. */
export const jump = (r) => 1.4 * r + 12;

/** How likely it is that its fire takes the next tank along, and how many seconds later. gap: how far their walls are apart, r: how wide the first one is, away: how many went before it. */
export function next(gap, r, away = 0, luck = Math.random) { const p = clamp(1.35 - gap / jump(r), 0, 1) * 0.94 ** away; return luck() < p ? 0.9 + 2.4 * luck() + 0.05 * Math.max(0, gap) : null; }

/** Where they are: spots as far from each other as they can be, from the bottom to the top, a sixth of a second after each other. P: eight numbers for each piece, where it is now, first and n: its pieces, count: so many.
 *  Gives [{ i: a piece that is still there, in: seconds }]. */
export function spread(P, first, n, count, luck = Math.random) {
  const here = [];
  for (let i = first; i < first + n; i += Math.max(1, Math.floor(n / 1500))) if (P[8 * i + 3] <= 0.75 && P[8 * i + 1] > -4000) here.push(i);
  if (!here.length) return [];
  const mid = [0, 1, 2].map((k) => here.reduce((s, i) => s + P[8 * i + k], 0) / here.length), low = here.reduce((m, i) => Math.min(m, P[8 * i + 1]), Infinity);
  const far = (i, [x, y, z]) => Math.hypot(P[8 * i] - x, P[8 * i + 1] - y, P[8 * i + 2] - z), at = (i) => [P[8 * i], P[8 * i + 1], P[8 * i + 2]], away = new Float32Array(here.length).fill(Infinity);
  const picked = [here.reduce((a, b) => (far(b, [mid[0], low + 1.4, mid[2]]) < far(a, [mid[0], low + 1.4, mid[2]]) ? b : a))]; // the first one is where the stove is
  while (picked.length < count) {
    const p = at(picked.at(-1));
    let best = 0;
    here.forEach((i, k) => { away[k] = Math.min(away[k], far(i, p)); if (away[k] > away[best]) best = k; });
    if (!(away[best] > 1.5)) break;
    picked.push(here[best]);
  }
  picked.sort((a, b) => P[8 * a + 1] - P[8 * b + 1]);
  const wait = 0.35 + 1.1 * luck();
  return picked.map((i, k) => ({ i, in: wait + 0.16 * k + 0.05 * luck() }));
}

/** Has something that blows up arrived? A soft landing takes its speed little by little, and no single moment of that is a jolt: so they are added up. On the ground a little of that is enough, and what hardly moves anymore has arrived, however gently. b: { r, through, whole: how fast it was thrown } and what this keeps in there, q: where it is,
 *  u: how fast, jolt: by how much that changed since the last look, dt: how long ago that was, low: how high the ground is there, or null. */
export function arrived(b, { q, u, jolt, dt, low }) {
  const falls = 9.81 * dt;
  b.felt = (b.felt ?? 0) * Math.exp(-dt / 0.3) + Math.max(0, jolt - 2 * falls - 0.3);
  b.rests = Math.hypot(...u) < 1.5 && jolt < 0.6 * falls + 0.02 ? (b.rests ?? 0) + dt : 0;
  return b.felt > (b.through ? Math.max(7, 0.45 * b.whole) : 7) || (b.felt > 2.5 && low !== null && q[1] - b.r < low + 0.3) || b.rests > 0.25;
}
