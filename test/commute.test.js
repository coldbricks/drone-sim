// What the traffic worker does with the messages of the page: it fetches what it needs, keeps everybody going when the drone moves on, and hands over where they are.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Commute, STEP, above, around, bare } from '../src/commute.js';
import { NUMBERS } from '../src/drivers.js';
import { HERE, crossing, map } from './roadmap.js';

const near = (a, b, e, what = '') => assert.ok(Math.abs(a - b) < e, `${what} ${a} is not about ${b}`), wait = (ms) => new Promise((ok) => setTimeout(ok, ms));
const [LAT, LON] = HERE, SIDE = 256, flat = (h) => new Float32Array(SIDE * SIDE).fill(h);

test('the squares around a spot, the closest first', () => {
  const list = around(42.71, -73.79, 1500);
  assert.deepEqual(list[0].slice(0, 2), [2135, -3690]);
  for (const [r, c] of [[42.71 + 1500 / 111132, -73.79], [42.71, -73.79 - 1500 / 81800]].map(([a, b]) => [Math.floor(a * STEP), Math.floor(b * STEP)])) assert.ok(list.some((x) => x[0] === r && x[1] === c));
  assert.ok(list.every((x, i) => !i || x[2] >= list[i - 1][2]) && list.length <= 9);
});

test('the bare ground: smooth between the numbers, as at the edge just outside, unknown far away', () => {
  const row = Math.floor(LAT * STEP), col = Math.floor(LON * STEP), y = new Float32Array(SIDE * SIDE);
  for (let j = 0; j < SIDE; j++) for (let i = 0; i < SIDE; i++) y[j * SIDE + i] = 100 + 20 * (1 - (j + 0.5) / SIDE); // higher toward the north
  const at = bare([{ row, col, y }], LAT, LON), high = (z) => 100 + 20 * ((LAT - z / 111080) * STEP - row);
  for (const z of [-200, -500, -900.3]) near(at(300, z), high(z), 0.12, `${-z} m north:`);
  near(at(300, 400), 100, 0.2, 'south of the last number');
  assert.equal(at(300, 9000), null);
  assert.equal(bare([{ row, col, y: flat(0) }], LAT, LON)(0, 0), null, 'all zeros: nobody knows');
});

test('heights from above', () => {
  const n = 10, px = new Float32Array(n * n).map((_, i) => 5000 + i), at = above({ px, n, x: 100, z: 0, half: 50 });
  near(at(51, 49), 0, 1e-3); near(at(149, 49), 9, 1e-3); near(at(51, -49), 90, 1e-3);
  assert.equal(at(0, 0), null);
  near(above({ px, n, x: 100, z: 0, half: 50 }, true)(-900, 49), 0, 1e-3);
});

/** A worker with invented squares: streets in every one of them, on ground 90 meters high. */
function worker(more = {}) {
  const asked = [], told = [], c = new Commute(async (what, row, col) => {
    asked.push(`${what} ${row} ${col}`);
    if (more.down?.(what, row, col)) throw new Error(`${what} 502`);
    await wait(more.slow?.(what, row, col) ?? 3);
    if (what === 'ground') return flat(90);
    const at = [(row + 0.5) / STEP, (col + 0.5) / STEP];
    return map({ n: [0, 1100], s: [0, -1100], w: [-800, 0], e: [800, 0], m: [0, 0] }, [{ on: 's m n', count: [16000, 300, 40, 0.1, 0.5, 0] }, { on: 'w m e', count: [9000, 300, 40, 0.1, 0.5, 0] }], {}, at, 1000 * ((row % 50) * 60 + (((col % 50) + 50) % 50)));
  });
  c.told = (m) => told.push(m);
  c.log = told;
  return { c, asked, told };
}

/** Until the roads around are all there, and nothing new has come for a while. On a busy computer that takes longer than usual. */
async function built({ log }) {
  const start = Date.now();
  for (let calm = start, n = -1; Date.now() - start < 15000 && Date.now() - calm < 500;) {
    await wait(20);
    const last = log.findLast((m) => m.roads)?.roads;
    if (!last || last.squares !== last.of || log.length !== n) calm = Date.now();
    n = log.length;
  }
}

test('somebody who flies far away and comes back finds everybody driving again, without asking for the roads once more', async () => {
  const { c, asked, told } = worker(), drive = () => { const r = c.do({ do: 'step', dt: 0.1, out: new Float32Array(4096 * NUMBERS), at: 1 }).reply; return r.none ? 0 : r.cars; };
  await c.around({ lat: LAT, lon: LON, half: 1500 });
  await built(c);
  assert.ok(drive() > 40);
  await c.around({ lat: LAT + 0.2, lon: LON, half: 1500 });
  await built(c);
  assert.ok(drive() > 40 && Math.abs(told.filter((m) => m.roads).at(-1).roads.lat - LAT - 0.2) < 1e-9);
  const before = asked.length;
  await c.around({ lat: LAT, lon: LON, half: 1500 });
  assert.equal(asked.length, before);
  assert.ok(Math.abs(told.filter((m) => m.roads).at(-1).roads.lat - LAT) < 1e-9 && drive() > 40, 'at once: the roads are still there');
});

test('it fetches what is missing, builds the roads and lets them drive', async () => {
  const { c, asked, told } = worker();
  c.do({ do: 'set', hour: 'rush' });
  const none = c.do({ do: 'step', dt: 0.1, out: new Float32Array(4096 * NUMBERS), at: 1 }).reply;
  assert.ok(none.none, 'nobody is there yet');
  await c.around({ lat: LAT, lon: LON, sea: -30, half: 1500 });
  await built(c);
  const { roads } = told.filter((m) => m.roads).at(-1);
  assert.equal(roads.squares, roads.of);
  assert.ok(roads.cars > 60 && roads.counted && asked.length === 2 * roads.of);
  const out = new Float32Array(4096 * NUMBERS), first = c.do({ do: 'step', dt: 0.1, out, at: 2 }).reply;
  assert.equal(first.cars, c.drivers.cars.length);
  assert.equal(first.paint.length / 2, c.drivers.cars.reduce((n, x) => n + (x.tow >= 0 ? 2 : 1), 0), 'the colors of everybody');
  const { id } = c.drivers.cars[0];
  near(out[id * NUMBERS + 1], 60, 0.5, 'on the ground, counted from the ellipsoid:');
  assert.ok(c.do({ do: 'step', dt: 0.1, out, at: 3 }).reply.paint.length < 12, 'later only those of who is new');
  await c.around({ lat: LAT, lon: LON, sea: -30, half: 1500 });
  assert.equal(asked.length, 2 * roads.of, 'nothing is asked for twice');
});

test('roads that come in two parts before anybody has looked: every car has its color', async () => {
  const { c, told } = worker({ slow: (what, row, col) => ((row + col) % 2 ? 160 : 3) });
  c.do({ do: 'set', hour: 'rush' });
  await c.around({ lat: LAT, lon: LON, sea: -30, half: 1500 });
  await built(c);
  assert.ok(told.filter((m) => m.roads).length > 1, 'they were built twice');
  const { paint } = c.do({ do: 'step', dt: 0.1, out: new Float32Array(4096 * NUMBERS), at: 1 }).reply;
  assert.equal(paint.length / 2, c.drivers.cars.reduce((n, x) => n + (x.tow >= 0 ? 2 : 1), 0));
});

test('the drone moves on: the same frame, the same cars, new roads ahead', async () => {
  const { c } = worker(), out = new Float32Array(4096 * NUMBERS), snap = () => { c.drivers.poses(out); return new Map(c.drivers.cars.map((x) => [x.born, [...out.subarray(x.id * NUMBERS, x.id * NUMBERS + 3)]])); };
  c.do({ do: 'set', hour: 'rush' });
  await c.around({ lat: LAT, lon: LON, half: 1500 });
  await built(c);
  for (let i = 0; i < 300; i++) c.do({ do: 'step', dt: 0.1, out, at: i });
  const was = snap(), { net } = c;
  await c.around({ lat: LAT, lon: LON + 0.011, half: 1500 });
  await built(c);
  assert.notEqual(c.net, net);
  assert.deepEqual([c.net.lat, c.net.lon], [LAT, LON]);
  let kept = 0;
  for (const [k, p] of snap()) { const q = was.get(k); if (!q) continue; kept++; assert.ok(Math.hypot(...p.map((v, i) => v - q[i])) < 0.05, `moved from ${q} to ${p}`); }
  assert.ok(kept > was.size * 0.4, `${kept} of ${was.size}`);
  await c.around({ lat: LAT + 0.2, lon: LON, half: 1500 });
  assert.equal(c.drivers, null, 'far away everything starts anew');
});

test('Google\'s picture says how high the road is: everybody moves there softly', async () => {
  const { c } = worker(), out = new Float32Array(4096 * NUMBERS);
  c.do({ do: 'set', hour: 'rush' });
  await c.around({ lat: LAT, lon: LON, sea: -30, half: 1500 });
  await built(c);
  const x = c.drivers.cars.find((o) => o.t.edge && Math.abs(o.t.x[0]) < 700 && Math.abs(o.t.z[0]) < 700 && o.s > 100) ?? c.drivers.cars[0], y = () => { c.drivers.poses(out); return out[x.id * NUMBERS + 1]; }, before = y();
  c.do({ do: 'top', px: new Float32Array(400 * 400).fill(5000 + 57.5), n: 400, x: 0, z: 0, half: 1500 });
  near(c.off, -32.5, 0.25, 'the difference between the two');
  near(y(), before, 0.45, 'no jump');
  for (let i = 0; i < 40; i++) y();
  near(y(), 57.5 - 0, 0.4, 'and then');
});

test('when a service is down it says so and asks again later, not at once', async () => {
  const { c, asked, told } = worker({ down: (what) => what === 'roads' });
  await c.around({ lat: LAT, lon: LON, half: 900 });
  await wait(120);
  const n = asked.length;
  assert.ok(told.some((m) => /502/.test(m.trouble)));
  await c.around({ lat: LAT, lon: LON, half: 900 });
  await wait(60);
  assert.equal(asked.length, n);
});

test('an operator looks at the most important road close by', async () => {
  const { c } = worker(), out = new Float32Array(4096 * NUMBERS);
  c.do({ do: 'set', hour: 'rush' });
  await c.around({ lat: LAT, lon: LON, half: 1500 });
  await built(c);
  const t = c.drivers.cars[0].t, { watch } = c.do({ do: 'watch', x: t.edge ? t.x[0] : 0, z: t.edge ? t.z[0] : 0 }).reply;
  assert.ok(watch.lanes >= 1 && watch.long > 500 && watch.at >= 0 && watch.at <= watch.long && watch.counted);
  let speeds = 0, counts = 0;
  for (let i = 0; i < 620; i++) { const { look } = c.do({ do: 'step', dt: 0.1, out, at: i }).reply; if (look) { speeds++; if (look.count) { counts++; assert.ok(look.count.flow >= 0 && 'ABCDEF'.includes(look.count.grade)); } } }
  assert.ok(speeds >= 60 && speeds <= 63 && counts === 2, `${speeds} ${counts}`);
  assert.equal(c.do({ do: 'watch' }).reply.watch, null);
});

/** All roads there, and a lane that runs straight north or south with a spot in its middle. */
async function driven() {
  const { c } = worker();
  await c.around({ lat: LAT, lon: LON, sea: -30, half: 1500 });
  await built(c);
  const lane = c.net.tracks.find((t) => t.edge && t.n > 60 && Math.abs(t.x[0] - t.x[t.n - 1]) < 3 && t.edge.lanes[0] === t), i = lane.n >> 1;
  return { c, lane, x: lane.x[i] * c.net.flip, y: lane.y[i], z: lane.z[i] };
}

test('the roads seen from above: as high as the lanes, as wide as the road, and nothing beside it', async () => {
  const { c, x, y, z } = await driven(), n = 256, half = 32, { reply } = c.pave({ x, z, half, n, id: 7 }), at = (a, b) => reply.paved[Math.floor((b - z + half) / (2 * half) * n) * n + Math.floor((a - x + half) / (2 * half) * n)];
  assert.equal(reply.id, 7);
  near(at(x, z), y, 0.05, 'in the middle of a lane:');
  assert.ok(Number.isNaN(at(x + 25, z)) && Number.isNaN(at(x - 25, z)), 'beside the road');
  const row = reply.paved.subarray(n * n / 2, n * n / 2 + n), wide = row.reduce((s, v) => s + (v === v), 0) * 2 * half / n;
  assert.ok(wide > 4 && wide < 20, `it was ${wide} m wide`);
});

test('what lies on the road stops everybody, and when it is gone they go on', async () => {
  const { c, lane, x, z } = await driven(), n = 64, on = new Uint8Array(n * n);
  for (let j = 30; j < 34; j++) on.fill(1, j * n, j * n + n); // straight across
  const { reply } = c.walls({ grids: [{ box: [x - 32, z - 32, x + 32, z + 32], cell: 1, n, on }] });
  assert.ok(reply.walled >= 1 && lane.walls?.length, `${reply.walled} lanes`);
  const { link } = lane.edge, all = c.net.edges.filter((e) => e.link === link).reduce((m, e) => m + e.n, 0);
  assert.equal(reply.closed, all, 'nobody gets through, in both directions');
  on.fill(0);
  for (let j = 30; j < 34; j++) on[j * n + 32] = 1; // only one lane
  const one = c.walls({ grids: [{ box: [x - 32, z - 32, x + 32, z + 32], cell: 1, n, on }] }).reply;
  assert.ok(one.walled >= 1 && one.closed < all, `${one.closed} of ${all}`);
  assert.equal(c.walls({ grids: null }).reply.walled, 0);
  assert.ok(c.net.tracks.every((t) => !t.walls));
});

test('craters and ruins are only told once, each by itself, and stay there until somebody says that they are gone', async () => {
  const { c, lane, x, z } = await driven(), pit = (id, at, r = 4) => { const n = 12, on = new Uint8Array(n * n).fill(1); return { id, box: [at[0] - 6, at[1] - 6, at[0] + 6, at[1] + 6], cell: 1, n, on, r }; };
  const first = c.walls({ put: [pit(1, [x, z])], drop: [] }).reply;
  assert.ok(first.walled >= 1 && lane.walls?.length, 'a hole in the road');
  const k = lane.walls.length, far = c.net.tracks.find((t) => t.edge && lane.x.every((u, q) => Math.hypot(t.x[2] - u, t.z[2] - lane.z[q]) > 60));
  c.walls({ put: [pit(2, [far.x[2] * c.net.flip, far.z[2]])] });
  assert.ok(far.walls?.length, 'one more somewhere else');
  assert.equal(lane.walls?.length, k, 'and the first one is still there');
  c.walls({ put: [], drop: [1] });
  assert.ok(far.walls?.length && !lane.walls);
  c.set({ fill: true }); // everybody begins anew, on new lanes
  assert.ok(c.net.tracks.some((t) => t.walls), 'and the hole is still there');
  assert.equal(c.walls({ drop: [2] }).reply.walled, 0);
});
