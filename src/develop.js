/** How the picture is developed: bright things run softly into white instead of being cut off. */
export const DEVELOP = /* glsl */`
  uniform float raw; // 1: not yet, that happens at the end, in finish.js
  vec3 develop(vec3 c) {
    if (raw > .5) return c;
    float m = max(max(c.r, c.g), max(c.b, 1e-5)), s = m < .7 ? m : .7 + .3 * (1. - exp(-(m - .7) / .3));
    return mix(c * s / m, vec3(s), smoothstep(1., 6., m) * .7);
  }`;
