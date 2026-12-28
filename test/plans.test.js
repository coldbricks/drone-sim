// Every building: does it fit where it is put, does every piece hold on to the ground, and does the picture get what it needs?
import test from 'node:test';
import assert from 'node:assert/strict';
import { glueUp } from '../src/glue.js';
import { GRIP, HEAVY, Kit, MADE, SIGNS, SKIN, form, hold, weight } from '../src/kit.js';
import { PLANS } from '../src/plans.js';
import { SIZES } from '../src/smash.wgsl.js';

const turn = ([a, b, c, d] = [0, 0, 0, 1], [x, y, z]) => { const t = [2 * (b * z - c * y), 2 * (c * x - a * z), 2 * (a * y - b * x)]; return [x + d * t[0] + b * t[2] - c * t[1], y + d * t[1] + c * t[0] - a * t[2], z + d * t[2] + a * t[1] - b * t[0]]; };
const corners = (b) => [0, 1, 2, 3, 4, 5, 6, 7].map((k) => turn(b.q, [k & 1 ? b.s[0] / 2 : -b.s[0] / 2, k & 2 ? b.s[1] / 2 : -b.s[1] / 2, k & 4 ? b.s[2] / 2 : -b.s[2] / 2]).map((v, i) => v + b.p[i]));

for (const [kind, plan] of Object.entries(PLANS)) test(`${plan.name}: everything holds, fits and can be drawn`, () => {
  const blocks = plan.blocks(), bonds = glueUp(blocks, plan.loose ? () => null : hold, blocks.links, Boolean(plan.sound));
  assert.ok(blocks.length > 50 && blocks.length < SIZES.things / 2, `${blocks.length} blocks`);
  assert.ok(bonds.length < SIZES.bonds);
  for (const b of blocks) {
    assert.ok(b.s.every((v) => v > 0.01) && [...b.p, ...b.s].every(Number.isFinite), JSON.stringify(b));
    assert.ok(Math.max(...b.s) <= 5.6, `too long for the cells the physics looks into: ${b.s}`);
    assert.ok(weight(b) > 0 && b.m in HEAVY && b.m in GRIP);
    assert.ok(Object.values(SKIN).includes(b.skin ?? 0) && Object.values(SKIN).includes(b.inner ?? 0));
    if (b.skin === SKIN.sign) assert.ok(SIGNS[b.tint], 'a sign that says something');
    const at = corners(b);
    assert.ok(Math.min(...at.map((c) => c[1])) > -0.12, `under the ground: ${b.p}`);
    if (b.p[1] < 3) assert.ok(at.every((c) => Math.abs(c[0]) <= plan.pad[0] / 2 + 0.01 && Math.abs(c[2]) <= plan.pad[1] / 2 + 0.01), `next to its concrete: ${b.p}`);
  }
  if (plan.loose) return assert.equal(bonds.length, 0);
  const up = new Set(), next = blocks.map(() => []); // everything reaches the ground through joints
  for (const g of bonds) if (g.b < 0) up.add(g.a); else { next[g.a].push(g.b); next[g.b].push(g.a); }
  const line = [...up];
  while (line.length) for (const j of next[line.pop()]) if (!up.has(j)) { up.add(j); line.push(j); }
  const lost = blocks.filter((b, i) => !up.has(i) && !b.item && (b.firm ?? 1) > 0); // furniture only stands there
  assert.equal(lost.length, 0, `hangs on nothing: ${lost.slice(0, 3).map((b) => b.p)}`);
  assert.ok(next.filter((n) => n.length > SIZES.near).length < 5, 'more than a few of these would be slower');
});

test('what the picture makes of a block fits into one number, and comes out the same', () => {
  const back = (n) => ({ what: (n >> 5) & 3, a: (n >> 7) & 255, b: (n >> 15) & 255 });
  assert.equal(form({ s: [1, 1, 1] }), 0);
  assert.deepEqual(back(form({ s: [1, 1, 1], round: true })), { what: 1, a: 128, b: 0 });
  assert.deepEqual(back(form({ s: [1, 1, 1], round: true, taper: 2 })), { what: 1, a: 254, b: 0 });
  assert.deepEqual(back(form({ s: [1, 1, 1], bend: 24, lean: Math.PI / 2 })), { what: 2, a: 24, b: 255 });
  assert.deepEqual(back(form({ s: [2, 1, 1], slant: [2, -0.5] })), { what: 3, a: 191, b: 112 });
  for (const plan of Object.values(PLANS)) for (const b of plan.blocks()) { const n = form(b); assert.ok(Number.isInteger(n) && n >= 0 && n + 15 < 2 ** 24); assert.ok(!b.slant || b.slant.every((x) => Math.abs(x) <= 2 * b.s[0])); }
});

test('round walls close, and lie where they should', () => {
  const k = new Kit().round([3, -2], [5, 0], [4, 2], 16, 0.4, 2), n = k.list.length;
  assert.equal(n, 32);
  for (const b of k.list) { // the middle of the outside of every piece lies on the line from [5, 0] to [4, 2]
    const o = turn(b.q, [0, 0, b.s[2] / 2]).map((v, i) => v + b.p[i]), r = Math.hypot(o[0] - 3, o[2] + 2);
    assert.ok(Math.abs(r - (5 - o[1] / 2)) < 0.01, `${r} at ${o[1]}`);
  }
  const flat = new Kit().round([0, 0], [3, 1], [2, 1], 12, 0.2, 1).list; // and flat it is a ring whose upper side is at 1
  for (const b of flat) assert.ok(Math.abs(b.p[1] - 0.9) < 1e-6 && Math.abs(Math.hypot(b.p[0], b.p[2]) - 2.5) < 1e-6);
  const plate = new Kit().faceted([0, 0], [4, 1], [0, 1], 8, 2, 0.2, 4).list, area = plate.reduce((s, b) => s + b.s[0] * b.s[1], 0);
  assert.ok(Math.abs(area - 8 * Math.tan(Math.PI / 8) * 16) < 1e-6, 'an eight-sided plate without a hole');
});

test('the weaker one decides how well two hold together', () => {
  assert.deepEqual(hold({ m: MADE.steel }, { m: MADE.glass }), hold({ m: MADE.glass }, { m: MADE.steel }));
  assert.ok(hold({ m: MADE.brick }, null)[0] < hold({ m: MADE.concrete }, null)[0]);
  assert.deepEqual(hold({ m: MADE.brick, firm: 2 }, { m: MADE.brick }), hold({ m: MADE.brick }, { m: MADE.brick }).map((x) => 2 * x));
});
