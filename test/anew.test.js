// The map without Google, once a laser scan was read: the pieces that show that square are made once more, with its trees, and nothing else is.
import assert from 'node:assert/strict';
import test from 'node:test';
import { tileOf } from '../src/plot.js';

const posts = [];
globalThis.Worker = class {
  postMessage(m) {
    posts.push(m);
    if (!m.id) return;
    const part = { matrix: new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]), position: new Float32Array(9), index: new Uint32Array([0, 1, 2]), ball: [0, 0, 0, 1], packed: {}, photo: { close() { part.closed = true; } } };
    setTimeout(() => this.onmessage({ data: { id: m.id, parts: [part], low: 0, top: 10, waits: false } }), 2);
  }
};
const { OpenMap } = await import('../src/open.js');
const nap = (ms) => new Promise((o) => { setTimeout(o, ms); }), LAT = 41.7551, LON = -89.8551, ROW = 4175, COL = -8986;

async function made() {
  const on = {}, map = new OpenMap(() => null), taken = [];
  map.init({ manager: { addHandler() {} }, addEventListener: (what, fn) => { on[what] = fn; }, _upRotationMatrix: { elements: [] } });
  map.take = (tile, meshes) => taken.push([tile.name, meshes.length]);
  const tiles = [];
  for (const [name, z, lat, lon] of [['coarse', 15, LAT, LON], ['middle', 16, LAT, LON], ['fine', 18, LAT, LON], ['fine beside', 18, LAT + 0.002, LON], ['another square', 18, LAT + 0.03, LON]]) {
    const [x, y] = tileOf(lat, lon, z), tile = { name, piece: [z, x, y], geometricError: 1, children: [], lat, lon }, url = `http://here/open/${z}/${x}/${y}.glb`;
    map.preprocessURL(url, tile);
    assert.ok((await map.fetchData(url, { signal: null })).got.parts, name);
    tiles.push(tile);
  }
  posts.length = 0;
  return { map, on, taken, tiles };
}

test('the pieces of that square, the finest first, and every worker forgets its old list', async () => {
  const { map, taken } = await made();
  map.anew(ROW, COL);
  await nap(60);
  assert.deepEqual(taken.map(([name]) => name).sort(), ['fine', 'fine beside', 'middle']);
  assert.equal(taken.at(-1)[0], 'middle');
  assert.ok(taken.every(([, n]) => n === 1));
  assert.deepEqual(posts.filter((m) => m.forget).map((m) => m.forget), Array(4).fill(`${ROW},${COL}`));
  assert.ok(posts.findIndex((m) => m.id) > posts.findLastIndex((m) => m.forget), 'first they forget, then they make it');
});

test('a piece made once more knows its tile, or one would bump into it where nobody sees it anymore', async () => {
  const { map, tiles } = await made(), seen = [];
  map.take = (tile, meshes) => { for (const m of meshes) m.traverse((c) => seen.push(c.userData.tile === tile && tiles.includes(tile))); };
  map.anew(ROW, COL);
  await nap(60);
  assert.equal(seen.length, 3);
  assert.ok(seen.every(Boolean));
});

test('where something lies in ruins the picture stays, and what is gone is not made', async () => {
  const { map, on, taken, tiles } = await made();
  map.free = (lat) => lat < LAT + 0.001;
  on['dispose-model']({ tile: tiles[1], scene: null });
  map.anew(ROW, COL);
  await nap(60);
  assert.deepEqual(taken.map(([name]) => name), ['fine']);
});

test('a second scan while the first one is still being worked in', async () => {
  const { map, taken } = await made();
  map.anew(ROW, COL);
  map.anew(ROW + 3, COL);
  for (let k = 0; k < 200 && new Set(taken.map(([name]) => name)).size < 4; k++) await nap(15);
  assert.deepEqual([...new Set(taken.map(([name]) => name))].sort(), ['another square', 'fine', 'fine beside', 'middle']);
});
