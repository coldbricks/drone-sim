// How something flies that was thrown or let go, through the same air the physics has. Only numbers: meters and seconds, y is up.
export const G = 9.81, AIR = 0.02; // so much of its speed everything loses in a second: the physics takes the number from here (smash.wgsl.js)

/** So many seconds' worth of its first speed does it get in t seconds. */
export const gets = (t) => (1 - Math.exp(-AIR * t)) / AIR;
/** So far does the earth pull it down in that time. */
export const sinks = (t) => G / AIR * (t - gets(t));

/** Where it is after t seconds. p, v: where it left, and how fast. */
export const at = ([x, y, z], [u, v, w], t) => { const e = gets(t); return [x + u * e, y + v * e - sinks(t), z + w * e]; };
/** Which way it goes then, and how fast. */
export const way = ([u, v, w], t) => { const f = Math.exp(-AIR * t); return [u * f, (v + G / AIR) * f - G / AIR, w * f]; };
/** How it has to leave to be there in t seconds. */
export const toward = (from, to, t) => { const e = gets(t); return to.map((c, k) => (c - from[k] + (k === 1 ? sinks(t) : 0)) / e); };

/** After how many seconds it is so many meters lower. up: how fast it goes up at first. 0 if it never gets there. */
export function drops(h, up = 0) {
  let t = (up + Math.sqrt(Math.max(0, up * up + 2 * G * h))) / G; // without the air
  for (let k = 0; k < 8 && t > 0; k++) t -= (h + up * gets(t) - sinks(t)) / way([0, up, 0], t)[1];
  return Math.max(0, t || 0);
}
