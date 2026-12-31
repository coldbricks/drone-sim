// A building before anyone sees it: glued together, and at rest. It finds that rest on a stage of its own (smash.js), once, so it stands perfectly still
// from the moment it is put somewhere.
import { glueUp } from './glue.js';
import { GRIP, MADE, hold, weight } from './kit.js';
import { SIZES } from './smash.wgsl.js';

/** Everything is a box in there. One with slanted ends gets a shorter one, or its corners would stick into what lies next to the slant. */
export const core = ({ s, slant }) => (slant ? [Math.max(0.3 * s[0], s[0] - Math.max(0, ...slant)), s[1], s[2]] : s);

const SAFE = 2; // whoever plans a building makes every joint so many times as strong as what it has to carry

/** blocks: what it is built of. firm: how much stronger than usual its joints are, but those of a car that stands there are as strong as on the road. loose: nothing is glued. wheels: it only stands on the ground and nothing holds it there. sound: planned like a real one, so every joint carries its load and nothing hangs in the air.
 *  rest: how many steps it gets to find its rest, least: how many it gets in any case. breathe: asked between the bites, may take its time, and says how many steps the next one has. Gives back what Smash.add wants: the things, their bonds with the force each one carries, and the colors; and at: where everything ended up, still: how fast it was at the end, steps: how many it took. */
export async function settle(stage, blocks, { firm = 1, loose = false, wheels = false, sound = false, rest = sound ? 300 : 600, least = 60, breathe = null } = {}) {
  const bonds = glueUp(blocks, loose ? () => null : (a, b) => (wheels && !b ? null : hold(a, b)?.map((x) => x * (a.ride && b?.ride ? 1 : firm)) ?? null), blocks.links, sound), n = blocks.length;
  const list = blocks.map((b) => ({ p: b.p, s: core(b), q: b.q, mass: weight(b), made: b.boom ? MADE.plaster : b.m, boom: b.boom, grip: GRIP[b.m], group: 1, apart: b.apart, leafy: b.leafy, wild: b.wild, airy: b.airy, sways: b.sways }));
  stage.clear();
  stage.add(list, sound ? bonds.map((b) => ({ ...b, pull: 40 * b.pull, shear: 40 * b.shear })) : bonds, null, blocks.guys);
  stage.steps(1, { dry: true });
  let r = await stage.report(); // now it knows how many colors it needs
  let steps = 0;
  for (let bite = 3, since = 0; steps < rest && (steps < least || r.fast > (sound ? 0.03 : 0.01)); bite = await breathe?.() ?? 3) { // in small bites, the picture wants the graphics card, too
    stage.steps(bite, { settle: true });
    steps += bite;
    since += bite;
    if (since >= 30 || (steps >= least && since >= 12)) { r = await stage.report(); since = 0; } else await stage.done();
  }
  r = await stage.report();
  const at = r.pose.slice(16, 16 + 8 * n), colors = await stage.read('marks', (SIZES.things + 2) * 4, n * 4, Uint32Array);
  if (bonds.length) {
    const h = await stage.read('holds', 0, bonds.length * 304);
    bonds.forEach((b, k) => {
      b.force = [];
      for (let x = 0; x < b.la.length; x++) {
        const o = 76 * k + 12 + 16 * x;
        b.force.push(h[o + 8], h[o + 9], h[o + 10], h[o + 7], h[o + 11]);
        if (sound) { b.pull = Math.max(b.pull, -SAFE * h[o + 8]); b.shear = Math.max(b.shear, SAFE * Math.hypot(h[o + 9], h[o + 10])); }
      }
    });
  }
  const wires = blocks.guys?.length ? await stage.read('marks', 5 * SIZES.things * 4, blocks.guys.length * 4).then((load) => blocks.guys.map((q, k) => ({ ...q, force: load[k] }))) : []; // and what each wire carries by now
  return { n, list, bonds, wires, at, colors, still: r.fast, steps };
}
