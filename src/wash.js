// The air a drone pushes down to stay up. As much of it as the drone weighs, to the newton: whoever hovers over a burning house blows the smoke apart, and low over the rubble the dust gets up.
import { G, RHO, bodyOf } from './newton.js';
const INCH = 0.0254, NOZZLE = 0.06; // meters: half of what a jet blows out of
export const LIFTS = 3.4; // m/s along the ground: from there on fine dust does not stay where it is

/** d: the drone, as in drone.js. Gives { way: [x, y, z] where the air goes, push: newtons, jet: how fast it is once it came together under the propellers, in m/s, wide: how wide that is }, or null when nothing turns. */
export function wash({ kind, yaw = 0, lean = null, vel = null, acc = null, power = 1 }) {
  if (!(power > 0.05)) return null;
  const b = bodyOf(kind.id), s = Math.sin(yaw), c = Math.cos(yaw), p = lean?.pitch ?? 0, r = lean?.roll ?? 0, a = [acc?.x ?? 0, acc?.y ?? 0, acc?.z ?? 0];
  if (b.wings) { // an airplane blows it out behind
    const v = Math.hypot(vel?.x ?? 0, vel?.y ?? 0, vel?.z ?? 0), push = Math.max(0.1 * b.kg * G, 0.5 * RHO * b.area * v * v + b.kg * (a[0] * s - a[2] * c)) * power, A = b.jets * Math.PI * NOZZLE ** 2;
    return { way: [-s * Math.cos(p), Math.sin(p), c * Math.cos(p)], push, jet: Math.sqrt(push / (RHO * A)), wide: 2 * Math.sqrt(A / Math.PI) };
  }
  const up = [Math.sin(p) * s + Math.sin(r) * c, Math.cos(p) * Math.cos(r), -Math.sin(p) * c + Math.sin(r) * s], l = Math.hypot(...up), push = Math.max(0.15 * G, Math.hypot(a[0], a[1] + G, a[2])) * b.kg * power * power, A = b.jets ? b.jets * Math.PI * NOZZLE ** 2 : 4 * Math.PI * (b.prop * INCH / 2) ** 2;
  return { way: up.map((x) => -x / l), push, jet: b.jets ? Math.sqrt(push / (RHO * A)) : 2 * Math.sqrt(push / (2 * RHO * A)), wide: 2 * Math.sqrt((b.jets ? A : A / 2) / Math.PI) };
}

/** How fast the air still is so far away: a jet stays together for six times its width, and from there on it gets slower the wider it becomes. */
export const still = ({ jet, wide }, far) => jet * Math.min(1, 6.2 * wide / Math.max(0.01, far));

/** How much faster a soft ball of air of radius r gets when it is pushed that hard for so long. (Soft: like in smoke.js, exp(-2 (d / r)^2).) */
export const kick = (push, seconds, r) => push * seconds / (RHO * (Math.PI / 2) ** 1.5 * r ** 3);

/** How thickly dust gets up where the air goes over it at this speed, per second. */
export const stirs = (v) => 0.075 * Math.min(4, Math.max(0, (v / LIFTS) ** 2 - 1));
