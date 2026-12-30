// Flies like the physics on the graphics card does, step by step (predict and finish in smash.wgsl.js): 120 times a second the earth pulls, it goes on, and the air takes a little.
export function fly([x, y, z], [u, v, w], t, h = 1 / 120) {
  const slow = Math.exp(-0.02 * h);
  for (; t > 1e-9; t -= h) { const s = Math.min(1, t / h); v -= 9.81 * h; x += u * h * s; y += v * h * s; z += w * h * s; u *= slow; v *= slow; w *= slow; }
  return [x, y, z];
}
