// Bridges: cut into sections, measured on a picture, and built.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { glueUp } from '../src/glue.js';
import { hold, kit } from '../src/kit.js';
import { decked, ground, home, measure, sections, span, strips } from '../src/spans.js';

const LAT = 42.65, LON = -73.75, E = 111320 * Math.cos(LAT * Math.PI / 180), N = 110950, at = ([x, z]) => [LON + x / E, LAT - z / N];
const road = (id, pts, more = {}) => ({ id, kind: 'motorway', one: 1, lanes: 3, bridge: 1, layer: 1, pts: pts.map(at), ...more });
/** Where a spot of a section lies in the world of the test. */
const world = (s, [x, z]) => [(s.lon - LON) * E + x, -(s.lat - LAT) * N + z], far = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);

test('a long bridge falls into sections that meet at the same corners', () => {
  const list = sections([road(1, [[0, 0], [60, 0], [110, 20], [150, 60]])]);
  assert.equal(list.length, 5);
  assert.deepEqual(list.map((s) => s.ends), [[true, false], [false, false], [false, false], [false, false], [false, true]]);
  for (let i = 1; i < list.length; i++) {
    const [a, b] = [list[i - 1], list[i]];
    assert.ok(far(world(a, a.line.at(-1)), world(b, b.line[0])) < 0.01, 'one goes on where the other one ends');
    assert.ok(far(a.dirs.at(-1), b.dirs[0]) < 1e-6, 'and both know the same way');
  }
  assert.deepEqual(sections([road(1, [[0, 0], [90, 0]], { bridge: undefined })]), []);
  assert.deepEqual(sections([road(1, [[0, 0], [90, 0]], { tunnel: 1 })]), []);
});

test('what is told later changes no cut', () => {
  const a = road(5, [[0, 0], [100, 0]]), b = road(3, [[100, 0], [330, 4]]), little = road(9, [[-12, 0], [0, 0]]), alone = sections([a, little]).filter((s) => s.id.startsWith('b5.')), more = sections([b, a, little]).filter((s) => s.id.startsWith('b5.'));
  assert.equal(alone.length, 3);
  assert.deepEqual(more.map((s) => [s.id, s.line.length]), alone.map((s) => [s.id, s.line.length]));
  more.forEach((s, i) => s.line.forEach((p, j) => assert.ok(far(world(s, p), world(alone[i], alone[i].line[j])) < 0.05, `${s.id}, ${j}`)));
  assert.ok(Math.abs(world(alone[0], alone[0].line[0])[0] + 12) < 0.05, 'a short one goes along with the next one');
  assert.deepEqual([alone[2].ends[1], more[2].ends[1]], [true, false], 'but now it goes on');
  assert.equal(new Set(sections([b, a, little]).map((s) => s.id)).size, sections([b, a, little]).length);
});

test('two that lie side by side share the space between them, and one above the other does not count', () => {
  const [a] = sections([road(1, [[0, 0], [34, 0]]), road(2, [[34, 14], [0, 14]])]), [b] = sections([road(1, [[0, 0], [34, 0]]), road(2, [[0, 3], [34, 3]], { layer: 2 })]);
  assert.ok(a.room.every(([l, r]) => Math.abs(r - 7) < 0.1 && l > 10), 'to the right of it lies the other one');
  assert.ok(b.room.every(([l, r]) => l > 10 && r > 10));
  const c = sections([road(1, [[0, 0], [68, 0]]), road(2, [[0, 0], [68, 9]], { lanes: 1, link: 1 })]).filter((s) => s.id === 'b2.0');
  assert.ok(!c.length || c[0].room[0][0] + c[0].room[0][1] > 2.8, 'a ramp begins where there is room for it');
});

test('the lines lie where the lanes are', () => {
  const [a] = sections([road(1, [[0, 0], [34, 0]])]), [b] = sections([road(1, [[0, 0], [34, 0]], { one: undefined, lanes: 4, kind: 'primary' })]), [c] = sections([road(1, [[0, 0], [34, 0]], { one: -1 })]);
  assert.deepEqual(a.marks.map(([o, k]) => [+o.toFixed(2), k]), [[-5.47, 3], [-1.83, 2], [1.83, 2], [5.47, 1]].map(([o, k]) => [+(Math.sign(o) * (Math.abs(o) > 3 ? 5.475 : 1.825)).toFixed(2), k]));
  assert.deepEqual(b.marks.map(([o, k]) => [+o.toFixed(2), k]), [[-6.9, 1], [-3.45, 2], [0, 4], [3.45, 2], [6.9, 1]]);
  assert.ok(c.marks[0][0] > 0 && c.marks[0][1] === 3, 'the yellow one is to the left of whoever drives there');
  const { cuts, what } = strips(8, 9, a.marks);
  assert.equal(cuts.length, what.length + 1);
  assert.ok(cuts[0] === -8 && Math.abs(cuts.at(-1) - 9) < 1e-9 && cuts.every((v, i) => !i || v - cuts[i - 1] > 0.3), cuts.map((v) => v.toFixed(2)).join());
  for (const [o, k] of a.marks) assert.ok(what.some((w, i) => w === k && Math.abs((cuts[i] + cuts[i + 1]) / 2 - o) < 1e-9), 'each in the middle of a piece');
});

/** A picture of a bridge: a deck so high over the ground, so wide, along x, with cars on it. deep(x): how far down the ground is, hollow: one does not see it under the deck, piers: where some stand, over: the height of another deck that crosses above it, thick: how far under its top its underside is, if one sees that. */
const seen = ({ deck = () => 100, l = 7.5, r = 8.5, deep, hollow = false, piers = [], over = null, thick = 0 }) => ({
  high(x, z, below = Infinity) {
    const on = z >= -l && z <= r, all = [...(over && Math.abs(x) < 9 ? [over] : []), ...(on ? [deck(x) + (Math.abs(x % 13) < 2 && z > 0 && z < 2 ? 1.5 : 0), ...(thick ? [deck(x) - thick] : []), ...(piers.some((p) => Math.abs(p - x) < 0.8) ? [deck(x) - (thick || 3) - 0.1] : [])] : []), ...(on && hollow ? [] : [Math.min(deep(x), deck(x))])].map((h) => h + 0.05 * Math.sin(7 * x + 3 * z)).filter((h) => h < below);
    return all.length ? Math.max(...all) : null;
  },
  low: (x) => deep(x) - 33, wet: () => false,
  free: (a, b) => { for (const p of piers) if ((a[0] < p - 0.8) !== (b[0] < p - 0.8)) return (p - 0.8 - a[0]) / (b[0] - a[0]); return 1; },
});

test('its height, its width and the ground under it come out of the picture', async () => {
  const [s] = sections([road(1, [[0, 0], [36, 0]])]), x0 = world(s, [0, 0])[0], shift = (w) => ({ high: (x, z, below) => w.high(x + x0, z, below), low: (x, z) => w.low(x + x0, z), wet: w.wet, free: (a, b) => w.free([a[0] + x0], [b[0] + x0]) });
  const valley = (x) => (x < 4 ? 98.5 : x > 32 ? 98.4 : 94), got = await measure(home(s).plan, shift(seen({ deck: (x) => 100 + 0.02 * x, deep: valley })));
  assert.ok(got.rows.length > 12);
  for (const r of got.rows) assert.ok(Math.abs(r.y - (100 + 0.02 * (r.x + x0) - 94)) < 0.15, `${r.x} ${r.y}`);
  assert.ok(got.rows.every((r) => Math.abs(r.l - 7.5) < 0.6 && Math.abs(r.r - 8.5) < 0.6), JSON.stringify(got.rows[5]));
  assert.deepEqual(got.feet.map((f) => f.wall), [true, false, true], 'a wall at both ends and one row of columns');
  assert.ok(Math.abs(ground(got.floor, 0, 0)[0]) < 0.05 && ground(got.floor, 0, 0)[1] === false);
  assert.ok(got.open && ground(got.floor, 0, 0)[2], 'one sees the ground under it');
  const shut = await measure(home(s).plan, shift(seen({ deck: (x) => 100 + 0.02 * x, deep: valley, hollow: true })));
  assert.ok(!shut.open && Math.abs(shut.H - got.H) < 0.1 && Math.abs(ground(shut.floor, 0, 0)[0]) < 0.05, 'or the maps say where it is');
  assert.equal(await measure(home(s).plan, shift(seen({ deep: () => 98.2 }))), null, 'over a ditch it is a road');
  assert.equal(await measure(home(s).plan, shift(seen({ deck: () => 94, deep: () => 94 }))), null, 'the picture shows none');
  const [, mid] = sections([road(1, [[0, 0], [102, 0]])]), high = await measure(home(mid).plan, { ...seen({ deck: () => 110, deep: () => 94 }), wet: () => true });
  assert.deepEqual(high.feet.map((f) => f.wall), [false, false]);
  assert.ok(high.rows.every((r) => r.wet) && Math.abs(high.H - 16) < 0.1 && ground(high.floor, 3, 3)[1]);
});

test('its piers stand where they do in the picture, and what lies above another one is not that one', async () => {
  const [, mid] = sections([road(1, [[0, 0], [102, 0]])]), piers = [-11, 8], got = await measure(home(mid).plan, seen({ deck: () => 110, deep: () => 94, piers }));
  assert.deepEqual(got.feet.map((f) => Math.round(got.rows[f.i].x)).map((x, k) => Math.abs(x - piers[k]) < 1.8), [true, true], got.feet.map((f) => got.rows[f.i].x).join());
  assert.ok(Math.abs(ground(got.floor, -11, 0)[0]) < 0.2, 'a pier is no hill');
  const deep = await measure(home(mid).plan, seen({ deck: () => 110, deep: () => 94, piers, thick: 3.6 }));
  assert.ok(Math.abs(deep.H - 16) < 0.2 && deep.thick > 3.6 && deep.thick < 4.2 && deep.feet.length === 2, 'girders are no ground either, however deep they are');
  const one = await measure(home(mid).plan, seen({ deck: () => 110, deep: () => 94, piers: [-9] }));
  assert.ok(one.feet.length === 2 && one.rows[one.feet[1].i].x > 6, 'on one row alone it would not stand');
  const [low] = sections([road(1, [[-17, 0], [17, 0]]), road(2, [[0, -60], [0, 60]], { layer: 2 })]).filter((s) => s.id === 'b1.0');
  assert.ok(low.above[7] === 1 && low.above[0] === 0, low.above.join());
  const under = await measure(home(low).plan, seen({ deck: () => 100, deep: () => 94, over: 107 }));
  assert.ok(under.covered && under.rows.every((r) => Math.abs(r.y - 6) < 0.3), 'the one above is 13 meters high');
});

/** How far two boxes reach into each other, at least. */
function into(a, b) {
  const turn = (q, v) => { const t = [q[1] * v[2] - q[2] * v[1], q[2] * v[0] - q[0] * v[2], q[0] * v[1] - q[1] * v[0]].map((x) => 2 * x); return [v[0] + q[3] * t[0] + q[1] * t[2] - q[2] * t[1], v[1] + q[3] * t[1] + q[2] * t[0] - q[0] * t[2], v[2] + q[3] * t[2] + q[0] * t[1] - q[1] * t[0]]; }, axes = (q = [0, 0, 0, 1]) => [turn(q, [1, 0, 0]), turn(q, [0, 1, 0]), turn(q, [0, 0, 1])], dot = (u, v) => u[0] * v[0] + u[1] * v[1] + u[2] * v[2];
  const A = axes(a.q), B = axes(b.q), d = [0, 1, 2].map((i) => a.p[i] - b.p[i]);
  let least = Infinity;
  for (const x of [...A, ...B]) least = Math.min(least, A.reduce((s, v, i) => s + Math.abs(dot(v, x)) * a.s[i] / 2, 0) + B.reduce((s, v, i) => s + Math.abs(dot(v, x)) * b.s[i] / 2, 0) - Math.abs(dot(d, x)));
  return least;
}

for (const [name, way, deck] of [['straight', [[0, 0], [102, 0]], () => 103], ['uphill', [[0, 0], [102, 0]], (x) => 101 + 0.05 * x], ['in a curve', Array.from({ length: 12 }, (_, i) => [90 * Math.sin(i * 0.1), 90 - 90 * Math.cos(i * 0.1)]), () => 104]]) test(`a bridge that goes ${name} holds together and fits`, async () => {
  const list = sections([road(1, way)]);
  assert.ok(list.length >= 3);
  for (const s of list) {
    const p = home(s).plan, x0 = world(s, [0, 0])[0], inside = (x, z) => p.line.some(([a, b], i) => Math.abs((x - a) * p.dirs[i][0] + (z - b) * p.dirs[i][1]) < 1.5 && Math.abs((x - a) * -p.dirs[i][1] + (z - b) * p.dirs[i][0]) < 7.8);
    const plan = { ...p, ...await measure(p, { high: (x, z, below = Infinity) => (inside(x, z) && deck(x + x0) < below ? deck(x + x0) : 94 < below ? 94 : null), low: () => 61 }) }, blocks = kit((k) => span(k, plan))();
    assert.ok(blocks.length > 200 && blocks.length < 1200, `${blocks.length} pieces`);
    assert.ok(blocks.every((b) => [...b.p, ...b.s].every(Number.isFinite) && b.s.every((v) => v > 0.05)));
    let worst = 0;
    for (let i = 0; i < blocks.length; i++) for (let j = i + 1; j < blocks.length; j++) if (Math.hypot(...blocks[i].p.map((v, k) => v - blocks[j].p[k])) < 5) { const deep = into(blocks[i], blocks[j]); if (deep > worst) worst = deep; }
    assert.ok(worst < 0.05, `${s.id}: two of them stick ${worst.toFixed(3)} m into each other`);
    const bonds = glueUp(blocks, hold), next = blocks.map(() => []), held = new Set(), todo = [];
    for (const b of bonds) if (b.b < 0) todo.push(b.a); else { next[b.a].push(b.b); next[b.b].push(b.a); }
    while (todo.length) { const i = todo.pop(); if (held.has(i)) continue; held.add(i); todo.push(...next[i]); }
    assert.equal(held.size, blocks.length, `${s.id}: ${blocks.length - held.size} of ${blocks.length} hang in the air`);
    const under = decked(plan);
    assert.ok(under.many > 100 && blocks.slice(0, under.many).every((b) => b.style !== undefined) && blocks[under.many].style === undefined, 'the deck comes first');
    for (let i = 0; i < under.many; i++) { const [x, y, z] = blocks[i].p, on = under(x, z); assert.equal(on?.piece, i); assert.ok(Math.abs(on.y - y - 0.12) < 0.05); }
    assert.equal(under(plan.rows[5].x - plan.rows[5].u[1] * 14, plan.rows[5].z + plan.rows[5].u[0] * 14), null, 'nothing beside it');
  }
});
