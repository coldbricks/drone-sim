import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { EDGE, LOT, Pit, SLAB, SOIL, WET, blown, fallen, paved, profile } from '../src/pits.js';

const luck = (n = 7) => () => { n = (n * 16807) % 2147483647; return n / 2147483647; };
const flat = () => 50, slope = (x, z) => 50 + 0.2 * x - 0.1 * z;

test('a bowl with a rim that is higher than the ground, and it ends where the ground is as before', () => {
  assert.equal(profile(0), -1);
  assert.ok(Math.abs(profile(1 - 1e-9) - profile(1)) < 1e-6 && profile(1) > 0.15);
  assert.ok(profile(2.1) === 0 && profile(1.5) > 0 && profile(1.5) < profile(1.1));
  let was = -2;
  for (let s = 0; s <= 1; s += 0.05) { assert.ok(profile(s) > was); was = profile(s); }
});

test('a bomb digs less the higher it goes off, and a heavy ball digs deeper than a light one', () => {
  const low = blown(10), high = blown(10, 4);
  assert.ok(low.r > 5 && low.r < 6 && high.r < low.r && blown(10, 8.9) === null);
  assert.ok(blown(19).r < 11);
  assert.ok(fallen(2.67e7).r > 1.8 && fallen(2e8).r > fallen(2.67e7).r && fallen(1e4) === null && fallen(1e12).r === 7);
});

test('it knows how high the ground is in it, the same as in the picture', () => {
  const p = new Pit({ x: 10, z: -4, r: 5, deep: 2.2, ground: slope, luck: luck() }), y = p.position.array;
  assert.ok(Math.abs(p.at(10, -4) - (slope(10, -4) - 2.2)) < 0.01);
  for (let i = 1; i < 1 + p.n * (p.m - 1); i += 7) assert.ok(Math.abs(p.at(y[3 * i], y[3 * i + 2]) - y[3 * i + 1]) < 0.02, `corner ${i}`);
  assert.equal(p.at(10 + 5 * p.out * 1.2, -4), null);
  const rim = p.at(10 + 5 * p.wide(0), -4) - slope(10 + 5 * p.wide(0), -4);
  assert.ok(rim > 0.2 && rim < 0.8, `the rim is ${rim} m high`);
});

test('under the hole in the picture there is earth without gaps, also in a small one', () => {
  for (const r of [0.6, 1, 2.5, 10]) {
    const p = new Pit({ x: 0, z: 0, r, deep: 0.4 * r, ground: flat, luck: luck() }), y = p.position.array, c = p.geometry.attributes.cover.array;
    for (let i = 1; i < 1 + p.n * p.m; i++) if (p.far(y[3 * i], y[3 * i + 2]) * r < r + EDGE - 0.01) assert.equal(c[2 * i], 0, `${r}: corner ${i}`);
  }
});

test('at its edge it goes below the ground, so nobody sees where it ends', () => {
  const p = new Pit({ x: 0, z: 0, r: 2, deep: 1, ground: flat, luck: luck() }), y = p.position.array;
  for (let j = 0; j < p.n; j++) assert.ok(y[3 * (1 + (p.m - 1) * p.n + j) + 1] < 50 - 0.1);
});

test('its corners are numbers, its sides look up, and it is not larger than it has to be', () => {
  for (const r of [0.7, 2, 5.5, 10.5]) {
    const p = new Pit({ x: 0, z: 0, r, deep: 0.42 * r, ground: flat, luck: luck() }), g = p.geometry, n = g.attributes.normal.array;
    assert.ok(g.attributes.position.array.every(Number.isFinite) && g.index.array.every((i) => i < g.attributes.position.count));
    let up = 0;
    for (let i = 0; i < 1 + p.n * p.m; i++) up += n[3 * i + 1] > 0.3 ? 1 : 0;
    assert.ok(up > 0.97 * (1 + p.n * p.m), `${r}: ${up} of ${1 + p.n * p.m}`);
    assert.ok(g.attributes.position.count < 9000);
    assert.ok(g.attributes.cover.array.every((v) => v >= 0 && v <= 1));
  }
});

test('other ground in the hole goes below it, and comes back in the replay', () => {
  const p = new Pit({ x: 0, z: 0, r: 4, deep: 2, ground: flat, luck: luck() }), at = new Float32Array([0, 50, 0, 3, 50.02, 0, 30, 50, 0, 0, 40, 1]), high = new Float32Array([50, 50, 50, 50]);
  let told = 0;
  p.lower(at, () => { told++; });
  p.lower(at, () => {}, high);
  assert.ok(at[1] < 48 && at[4] < p.at(3, 0) && at[7] === 50 && at[10] === 40 && high[0] < 48 && high[2] === 50);
  p.dig(false);
  assert.ok(at[1] === 50 && Math.abs(at[4] - 50.02) < 1e-4 && high[0] === 50);
  p.dig(true);
  assert.ok(at[1] < 48 && told === 3);
});

test('they may be filled in any order, and then all the ground is back', () => {
  const at = Float32Array.from(Array.from({ length: 41 * 41 }, (_, i) => [(i % 41) / 2 - 10, 0, Math.floor(i / 41) / 2 - 10]).flat()), high = new Float32Array(41 * 41).fill(1), low = () => Math.min(...at.filter((_, i) => i % 3 === 1)), told = () => {};
  const dig = (x, z, r, deep) => { const p = new Pit({ x, z, r, deep, ground: (u, v) => at[3 * (Math.round((u + 10) * 2) + 41 * Math.round((v + 10) * 2)) + 1] ?? 0, luck: () => 0.5 }); p.lower(at, told); p.lower(at, told, high); return p; };
  for (const order of [[0, 1, 2], [2, 1, 0], [1, 0, 2], [1, 2, 0], [0, 2, 1], [2, 0, 1]]) {
    const all = [dig(0, 0, 3, 1.4), dig(1.5, 1, 4, 1.9), dig(-1, 2, 2.5, 1)], there = [...all];
    assert.ok(low() < -2);
    order.forEach((k, n) => {
      const p = all[k], left = there.slice(there.indexOf(p) + 1);
      there.splice(there.indexOf(p), 1);
      p.fill(left);
      if (n < 2) for (const q of there) assert.ok(at[3 * (Math.round((q.x + 10) * 2) + 41 * Math.round((q.z + 10) * 2)) + 1] < -0.5, 'the others are still open');
    });
    assert.ok(at.every((v, i) => i % 3 !== 1 || v === 0), `${order}: it stays down at ${low()}`);
    assert.ok(high.every((v) => v === 1));
  }
});

test('a second one in the first is deeper, and the first knows it', () => {
  const a = new Pit({ x: 0, z: 0, r: 4, deep: 2, ground: flat, luck: luck() }), b = new Pit({ x: 1, z: 0, r: 4, deep: 1, ground: (x, z) => a.at(x, z) ?? 50, luck: luck(9) });
  assert.ok(b.at(1, 0) < 47.2 && b.at(1, 0) < a.at(1, 0) - 0.6);
  b.lower(a.position.array, () => {});
  for (const [x, z] of [[1, 0], [2, 1], [0, -2], [3.5, 0]]) assert.ok(a.at(x, z) < b.at(x, z), `${x}, ${z}`);
});

test('a piece of the grid says the same as every single spot, and it is worked out only once', () => {
  const p = new Pit({ x: 3.1, z: -2.4, r: 2.3, deep: 1.1, ground: (x) => 50 + 0.05 * x, luck: () => 0.4 }), m = p.map(-32, -32, 0.25, 256);
  let some = 0;
  for (let b = 0; b < m.h; b++) for (let a = 0; a < m.w; a++) { const x = -32 + (m.i + a + 0.5) * 0.25, z = -32 + (m.j + b + 0.5) * 0.25, y = p.at(x, z), is = m.y[b * m.w + a]; assert.ok(y === null ? Number.isNaN(is) : Math.abs(is - y) < 1e-4); if (y !== null) some++; }
  assert.ok(some > 200);
  assert.equal(p.map(-32, -32, 0.25, 256), m);
  p.position.needsUpdate = true;
  assert.notEqual(p.map(-32, -32, 0.25, 256), m, 'its shape is another one now');
});

test('a road holds a lot back: the hole is smaller, slabs stand around it, and its edge is asphalt', () => {
  const size = paved(blown(10)), p = new Pit({ x: 3, z: -8, ...size, ground: slope, hard: true, luck: luck() }), { position, kind, yard } = p.geometry.attributes, soft = new Pit({ x: 3, z: -8, ...size, ground: slope, luck: luck() });
  assert.ok(size.r > 3 && size.r < 4 && size.deep > 1 && size.deep < 1.6 && paved(null) === null && paved({ r: 0.6, deep: 0.2 }) === null);
  assert.ok([...position.array, ...yard.array].every(Number.isFinite) && p.geometry.index.array.every((i) => i < position.count));
  assert.ok([...kind.array].filter((k) => Math.abs(k - SLAB) < 1e-6).length > 36 * 15 && ![...soft.geometry.attributes.kind.array].some((k) => k > 0.2));
  const from = 1 + p.n * p.m; // nothing hangs in the air, and nothing is thrown over the next street
  for (let i = from; i < position.count; i++) { const [x, y, z] = [0, 1, 2].map((k) => position.array[3 * i + k]), g = p.at(x, z) ?? slope(x, z); assert.ok(y > g - 1.2 && y < g + 1.7 && Math.hypot(x - 3, z + 8) < 4.2 * size.r, `corner ${i}: ${(y - g).toFixed(2)} m over the ground`); }
  let out = 0;
  for (let i = from; i < position.count; i += 3) { const v = [0, 1, 2].map((k) => [0, 1, 2].map((c) => position.array[3 * (i + k) + c])), [a, b] = [1, 2].map((k) => v[k].map((c, j) => c - v[0][j])), n = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; if (n[1] > 0) out++; } // as many of their sides look up as down
  assert.ok(Math.abs(out / ((position.count - from) / 3) - 0.5) < 0.12);
});

test('every kind of ground has a number of its own, and the material tells them apart', () => {
  const code = readFileSync(new URL('../src/wreck.js', import.meta.url), 'utf8'), is = (name) => { const [, a, b] = code.match(new RegExp(`${name} = what > (\\.\\d+) && what < (\\.\\d+)`)); return (v) => v > Number(a) && v < Number(b); }, pit = is('bool pit0'), slab = is('bool slab0'), all = [0, WET, SOIL, LOT, SLAB];
  assert.deepEqual(all.filter(pit), [SOIL]); // once the ground under parked cars had the number of the slabs, and there was a black hole under every one of them
  assert.deepEqual(all.filter(slab), [SLAB]);
});

test('only what is solid throws a shadow: the rim does, the crumbs farther out do not', () => {
  for (const hard of [false, true]) {
    const p = new Pit({ x: 0, z: 0, r: 5, deep: 2.2, ground: flat, hard, luck: luck() }), { index } = p.solid, y = p.position.array, cover = p.geometry.attributes.cover.array;
    assert.equal(p.solid.attributes.position, p.geometry.attributes.position); // both go down together when the next one is dug there
    let top = -9, far = 0;
    for (let k = 0; k < index.count; k++) { const i = index.array[k]; assert.ok(cover[2 * i] < 0.17); if (cover[2 * i + 1] === 0 || k < 3 * 82 * 34) { top = Math.max(top, y[3 * i + 1]); far = Math.max(far, Math.hypot(y[3 * i], y[3 * i + 2])); } }
    assert.ok(top > 0.25, `the rim is ${top} m high`);
    assert.ok(index.count > 0.3 * p.geometry.index.count && index.count < p.geometry.index.count);
  }
});
