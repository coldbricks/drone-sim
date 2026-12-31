import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import { FURNITURE } from '../src/house.js';
import { GOODS, Kit, PIECES, SKIN } from '../src/kit.js';
import { PROPS } from '../src/props.js';
import { VEHICLES } from '../src/vehicles.js';
import { boxesOf } from '../tools/cut.js';

/** The numbers in one of our own files: tools/goods.mjs writes them without any packing. */
function model(what) {
  const b = readFileSync(new URL(`../web/goods/${what}.glb`, import.meta.url)), long = b.readUInt32LE(12), j = JSON.parse(b.subarray(20, 20 + long)), bin = b.subarray(28 + long), get = (i, K) => { const v = j.bufferViews[j.accessors[i].bufferView]; return new K(new Uint8Array(bin.subarray(v.byteOffset, v.byteOffset + v.byteLength)).buffer); };
  return { position: get(0, Float32Array), part: get(3, Float32Array), index: get(4, Uint16Array).subarray(0, j.accessors[4].count) };
}

for (const what of GOODS) test(`${what}: every box gets its piece of the model, right where the box is`, () => {
  const boxes = boxesOf(what), o = model(what), low = boxes.map(() => [9, 9, 9]), high = boxes.map(() => [-9, -9, -9]), sides = new Map();
  assert.ok(boxes.length <= PIECES && o.index.length / 3 < (VEHICLES[what] || PROPS[what] ? 25000 : 13000));
  assert.ok(o.index.every((i) => i < o.part.length) && o.position.every(Number.isFinite));
  o.part.forEach((q, i) => { const p = q % PIECES; for (let k = 0; k < 3; k++) { low[p][k] = Math.min(low[p][k], o.position[3 * i + k]); high[p][k] = Math.max(high[p][k], o.position[3 * i + k]); } });
  const far = VEHICLES[what] ? 0.9 : what === 'shelter' ? 1.25 : 0.26; // mirrors, mud flaps and springs stick out, and the rails between the posts of a bus shelter, but only they: see below
  boxes.forEach(({ s }, p) => { for (let k = 0; k < 3; k++) assert.ok(Math.abs(high[p][k] - s[k] / 2) < far && Math.abs(low[p][k] + s[k] / 2) < far, `piece ${p} along ${'xyz'[k]}: ${low[p][k].toFixed(2)} to ${high[p][k].toFixed(2)}, the box ${(s[k] / 2).toFixed(2)}`); });
  const all = boxes.map(() => 0), out = boxes.map(() => 0);
  for (let t = 0; t < o.index.length; t += 3) {
    const [a, b, c] = [0, 1, 2].map((j) => [0, 1, 2].map((k) => o.position[3 * o.index[t + j] + k])), u = b.map((x, k) => x - a[k]), w = c.map((x, k) => x - a[k]), area = Math.hypot(u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]) / 2, p = o.part[o.index[t]] % PIECES;
    all[p] += area;
    if (a.some((x, k) => Math.abs(x + b[k] + c[k]) / 3 > boxes[p].s[k] / 2 + 0.26)) out[p] += area;
  }
  out.forEach((x, p) => assert.ok(x < 0.2 * all[p], `${(100 * x / all[p]).toFixed(0)} % of piece ${p} are not where its box is`));
  assert.ok(out.reduce((x, y) => x + y, 0) < 0.06 * all.reduce((x, y) => x + y, 0));
  const spot = (i) => `${o.part[i] % PIECES}:${[0, 1, 2].map((k) => Math.round(o.position[3 * i + k] * 2e3)).join()}`; // closed: every edge goes both ways
  for (let t = 0; t < o.index.length; t += 3) for (let j = 0; j < 3; j++) { const a = spot(o.index[t + j]), b = spot(o.index[t + (j + 1) % 3]); if (a !== b) { const k = a < b ? `${a}|${b}` : `${b}|${a}`; sides.set(k, (sides.get(k) ?? 0) + (a < b ? 1 : -1)); } }
  const open = [...sides.values()].filter(Boolean).length;
  if (boxes.every((b) => b.skin === SKIN.carpet)) assert.ok(open < 0.03 * sides.size, `${open} of ${sides.size} edges are open`);
});

test('the pieces of one sofa come one after the other, and say which they are', () => {
  const k = new Kit();
  FURNITURE(k, 'chair', [0, 0, 0], 0, () => 0.5);
  FURNITURE(k, 'sofa', [3, 0, 0], 1, () => 0.5);
  const n = GOODS.indexOf('sofa') + 1, sofa = k.list.filter((b) => Math.floor(b.style / PIECES) === n);
  assert.deepEqual(sofa.map((b) => b.style), Array.from({ length: boxesOf('sofa').length }, (_, i) => PIECES * n + i));
});
