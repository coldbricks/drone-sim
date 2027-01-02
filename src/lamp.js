// Everything that burns and everything that goes off near each other lights up the world as one lamp.

/** lamps: { p: where, r: how large it is, k: how bright, cold: blue and not orange }. Gives the one that shines as far as all of them together: { p, r, k, tint }, or null where nothing burns.
 *  From far away only k times r squared counts, so a car that blows up does not take the light from a ball of fire next to it. */
export function together(lamps) {
  const all = lamps.reduce((a, l) => a + l.k * l.r * l.r, 0);
  if (!(all > 1e-3)) return null;
  const p = [0, 0, 0], tint = [0, 0, 0];
  let wide = 0;
  for (const l of lamps) { const w = l.k * l.r * l.r / all, c = l.cold ? [0.42, 0.72, 1] : [1, 0.52, 0.2]; for (let i = 0; i < 3; i++) { p[i] += w * l.p[i]; tint[i] += w * c[i]; } wide += w * l.r * l.r; } // an electric arc is blue
  return { p, r: Math.sqrt(wide), k: all / wide, tint };
}
