// The air a drone flies through, where it does not stand still: over a fire it shoots up and is as hot as an oven, and a blast shoves whatever hangs in it. Formulas only, no screen and no map in here.
// x east, y up, z south, meters, seconds and kilowatts.
import { G, RHO, bodyOf, rotors } from './newton.js';

/** So many kilowatts burn on every square meter: furniture and lumber, and a tank full of oil. */
export const WOOD = 450, OIL = 1700;
const CELL = 7, SOUND = 343, AIR = 101.325; // meters: what burns closer together than that goes up as one; m/s; the pressure of the air in kPa
export const SOFT = 130, STEEL = 420; // so many degrees hotter than the day: propellers of plastic get soft, and what is built of metal gives up

/** The fountain of hot air over a fire of so many kilowatts, so many meters over it, in its middle. v: how fast it rises, hot: how many degrees hotter it is than the air around, wide: how far out it reaches. r: how wide the fire is.
 *  After B. J. McCaffrey, Purely Buoyant Diffusion Flames (1979): the flame that is always there, the part of it that flickers, and the smoke above. */
export function plume(kw, high, r = 0) {
  if (!(kw > 0) || !(high > 0)) return { v: 0, hot: 0, wide: r + 0.4 };
  const s = kw ** 0.2, z = high / (s * s), [v, hot] = z < 0.08 ? [6.8 * Math.sqrt(high), 832] : z < 0.2 ? [1.9 * s, 66.6 / z] : [1.1 * s / Math.cbrt(z), 22.8 * z ** (-5 / 3)];
  return { v, hot, wide: 0.6 * r + 0.4 + 0.15 * high };
}

/** All that burns right now, as a few large fires: what burns side by side goes up together. fires: [{ x, y, z, r, oil, k }], k: how much of it burns yet, 0 to 1. */
export function hearths(fires) {
  const cells = new Map();
  for (const { x, y, z, r, oil, k = 1 } of fires) {
    const area = Math.PI * r * r, kw = k * area * (oil ? OIL : WOOD), n = `${Math.floor(x / CELL)},${Math.floor(z / CELL)}`, c = cells.get(n) ?? { kw: 0, area: 0, x: 0, y: 0, z: 0 };
    if (!(kw > 0)) continue;
    c.kw += kw; c.area += area; c.x += kw * x; c.y += kw * y; c.z += kw * z;
    cells.set(n, c);
  }
  return [...cells.values()].map((c) => { const fits = Math.min(1, CELL * CELL / c.area); return { kw: c.kw * fits, x: c.x / c.kw, y: c.y / c.kw, z: c.z / c.kw, r: Math.sqrt(c.area * fits / Math.PI) }; }); // no more burns on a floor than has room on it
}

/** What the air does at a spot over all of these: { up: how fast it rises, hot: how many degrees hotter, rough: how much it shakes, in m/s }, or null where nothing is to be felt. wind: [x, z]: the fountain leans with it. */
export function above(list, x, y, z, wind = [0, 0]) {
  let v3 = 0, heat = 0, edge = 0;
  for (const f of list) {
    const high = y - f.y;
    if (high < 0.2 || high > 400) continue;
    const { v, hot, wide } = plume(f.kw, high, f.r), late = 0.75 * high / Math.max(1, v), d = ((x - f.x - wind[0] * late) ** 2 + (z - f.z - wind[1] * late) ** 2) / (wide * wide);
    if (d > 6) continue;
    const g = Math.exp(-d);
    v3 += (v * g) ** 3; // heat adds up, and the speed goes with its cube root
    heat += (hot * g) ** 1.5;
    edge = Math.max(edge, v * g * (1 - g));
  }
  const up = Math.cbrt(v3);
  return up < 0.15 ? null : { up, hot: Math.min(900, heat ** (2 / 3)), rough: 0.22 * up + 0.7 * edge };
}

/** What a blast is like so many meters away. reach: as in charges.js: 10 is a bomb of 2,000 pounds. p: how much the pressure jumps, in kPa, q: the pressure of the wind behind it, ms: how long that blows, late: after how many seconds it is there.
 *  After G. F. Kinney and K. J. Graham, Explosive Shocks in Air (1985). gas: a tank that goes up burns, and hardly has a blast. */
export function blast(reach, far, gas = false) {
  const s = Math.cbrt(430 * (gas ? 0.06 : 1)) * reach / 10, z = Math.max(0.35, far / s);
  const p = AIR * 808 * (1 + (z / 4.5) ** 2) / Math.sqrt((1 + (z / 0.048) ** 2) * (1 + (z / 0.32) ** 2) * (1 + (z / 1.35) ** 2));
  const ms = s * 980 * (1 + (z / 0.54) ** 10) / ((1 + (z / 0.02) ** 3) * (1 + (z / 0.74) ** 6) * Math.sqrt(1 + (z / 6.9) ** 2));
  return { p, q: 2.5 * p * p / (7 * AIR + p), ms, late: far / SOUND };
}
export const TORN = 110; // kPa: nothing that light stays in one piece

/** How fast that makes a drone, in m/s: first the pressure jumps on one side of it and is not on the other yet, then the wind behind it drags it along. */
export function shoved(id, { p, q, ms }) {
  const b = bodyOf(id), area = 1.5 * b.area, long = 0.32 * Math.cbrt(b.kg); // how long it is, more or less
  return Math.min(22, 1000 * area * (p * long / 340 + 0.4 * q * ms / 1000) / b.kg);
}

/** How a drone takes moving air. takes: how much of the wind it has after a second if it does nothing, holds: how fast a wind it can fight, up or down, warms: how many seconds until most of the heat is in it, melts: how many degrees it stands. */
export function feels(id) {
  const b = bodyOf(id), slow = 14 * Math.cbrt(b.kg / 0.958);
  if (!b.prop) return { takes: b.wings ? 1.6 : 0.12, holds: b.wings ? 30 : 60, warms: slow, melts: STEEL };
  const { hover } = rotors(b, b.kg * G, RHO); // small propellers with little to carry ride on every gust, a heavy one hardly notices
  return { takes: G / (2 * hover), holds: 1.6 * hover + 2, warms: slow, melts: b.kg > 10 ? STEEL : SOFT };
}

/** How the air shakes around someone, between -1 and 1 for each direction. t: in seconds, seed: another one shakes in another way. */
export function shake(t, seed = 0, out = [0, 0, 0]) {
  for (let k = 0; k < 3; k++) { const a = seed + 2.4 * k; out[k] = 0.5 * Math.sin(3.1 * t + a) + 0.33 * Math.sin(7.3 * t + 2.1 * a + 1) + 0.17 * Math.sin(17.9 * t + 3.7 * a + 2); }
  return out;
}
