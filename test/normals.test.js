import test from 'node:test';
import assert from 'node:assert/strict';
import { normals } from '../src/normals.js';

const at = (r, i) => [0, 1, 2].map((k) => r.normal[4 * i + k] / 127), dot = (a, b) => a.reduce((s, v, i) => s + v * b[i], 0);

test('a box keeps its edges: three directions at every corner, all pointing out', () => {
  const p = [], ix = [];
  for (const [axis, side] of [0, 1, 2].flatMap((a) => [[a, 1], [a, -1]])) { // every side has its own four corners, like a cut picture
    const b = p.length / 3, u = (axis + 1) % 3, v = (axis + 2) % 3;
    for (const [s, t] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const c = [0, 0, 0]; c[axis] = side; c[u] = s; c[v] = t; p.push(...c); }
    ix.push(...(side > 0 ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2]).map((i) => i + b));
  }
  const r = normals(new Float32Array(p), new Uint16Array(ix));
  assert.equal(r.from.length, 24);
  r.index.forEach((e, i) => { const o = [0, 1, 2].map((k) => p[3 * r.from[e] + k]), n = at(r, e), face = Math.floor(i / 6), axis = Math.floor(face / 2); assert.equal(r.from[e], ix[i]); assert.ok(n[axis] * o[axis] > 0.99, `side ${face}: ${n}`); });
});

test('a crumpled wall becomes flat, a hill stays round', () => {
  const n = 24, p = [], ix = [];
  let seed = 7;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647 - 0.5;
  for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) p.push(i, rnd() * 0.2, -j);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const a = j * (n + 1) + i; ix.push(a, a + 1, a + n + 2, a, a + n + 2, a + n + 1); }
  const flat = normals(new Float32Array(p), new Uint32Array(ix)), raw = normals(new Float32Array(p), new Uint32Array(ix), { rounds: 0, crease: 1 });
  const tilt = (r) => { let s = 0; for (let i = 0; i < r.from.length; i++) s += Math.acos(Math.min(1, at(r, i)[1])) * 57.3; return s / r.from.length; };
  const crumpled = (r) => { let s = 0; for (let i = 0; i < r.from.length; i++) s += r.normal[4 * i + 3] / 127; return s / r.from.length; };
  assert.ok(crumpled(flat) < 0.12, `a wall is not a tree: ${crumpled(flat).toFixed(2)}`);
  assert.ok(tilt(flat) < 2 && tilt(raw) > 4, `left over ${tilt(flat).toFixed(1)} of ${tilt(raw).toFixed(1)} degrees`);
  for (let i = 0; i < p.length; i += 3) p[i + 1] = Math.sqrt(900 - (p[i] - 12) ** 2 - (p[i + 2] + 12) ** 2);
  const hill = normals(new Float32Array(p), new Uint32Array(ix));
  for (let i = 0; i < hill.from.length; i++) { const o = hill.from[i] * 3; assert.ok(dot(at(hill, i), [(p[o] - 12) / 30, p[o + 1] / 30, (p[o + 2] + 12) / 30]) > 0.985); }
  assert.equal(hill.from.length, (n + 1) ** 2, 'no corner was split on a smooth hill');
});

test('a tree is one soft surface, and says that it is crumpled', () => {
  const p = [], ix = [], n = 18, m = 28; // a ball with deep dents, over flat ground
  let seed = 5;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647 - 0.5;
  for (let j = 0; j <= n; j++) for (let i = 0; i < m; i++) { const a = j / n * Math.PI * 0.75, b = i / m * 2 * Math.PI, r = 5 + 0.8 * rnd(); p.push(Math.sin(a) * Math.cos(b) * r, Math.cos(a) * r, Math.sin(a) * Math.sin(b) * r); }
  for (let j = 0; j < n; j++) for (let i = 0; i < m; i++) { const a = j * m + i, b = j * m + (i + 1) % m; ix.push(a, b, b + m, a, b + m, a + m); }
  const r = normals(new Float32Array(p), new Uint32Array(ix));
  let split = 0, off = 0, bumpy = 0;
  for (let i = 0; i < r.from.length; i++) { const o = r.from[i] * 3, l = Math.hypot(p[o], p[o + 1], p[o + 2]), d = dot(at(r, i), [p[o] / l, p[o + 1] / l, p[o + 2] / l]); off += Math.acos(Math.max(-1, Math.min(1, d))) * 57.3; bumpy += r.normal[4 * i + 3] / 127; }
  split = r.from.length / (p.length / 3);
  assert.ok(split < 1.1, `corners split ${split.toFixed(2)} times`);
  assert.ok(off / r.from.length < 12, `${(off / r.from.length).toFixed(1)} degrees off the round shape`);
  assert.ok(bumpy / r.from.length > 0.75, `crumpled ${(bumpy / r.from.length).toFixed(2)}`);
});

test('skirts at the edge of a tile look like the ground they hang from, a real wall stays a wall', () => {
  const n = 8, p = [], ix = [], quad = (a, b, c, d) => { const i = p.length / 3; p.push(...a, ...b, ...c, ...d); ix.push(i, i + 1, i + 2, i, i + 2, i + 3); };
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) quad([i, 0, -j], [i + 1, 0, -j], [i + 1, 0, -j - 1], [i, 0, -j - 1]);
  for (let i = 0; i < n; i++) { quad([i + 1, 0, 0], [i, 0, 0], [i, -0.4, 0], [i + 1, -0.4, 0]); quad([i + 1, -0.4, 0], [i, -0.4, 0], [i, -0.8, 0], [i + 1, -0.8, 0]); } // two rows deep
  for (let i = 0; i < n; i++) quad([i, 0, -n], [i + 1, 0, -n], [i + 1, 3 + 0.05 * i, -n - 0.1], [i, 3 + 0.05 * i, -n - 0.1]); // a wall like Google's: not quite upright
  const r = normals(new Float32Array(p), new Uint32Array(ix), { up: [0, 1, 0] });
  for (let i = 0; i < r.from.length; i++) { const [, y, z] = [0, 1, 2].map((k) => p[3 * r.from[i] + k]), d = at(r, i); if (z === 0) assert.ok(d[1] > 0.99, `skirt at ${y}: ${d}`); if (y > 1) assert.ok(d[2] > 0.99, `wall: ${d}`); }
  const m = p.length / 3;
  for (let i = 0; i < 4; i++) quad([20 + i, 0, 0], [21 + i, 0, 0], [21 + i, 12, 0], [20 + i, 12, 0]); // the side of a tower, exactly upright, with open edges
  const tower = normals(new Float32Array(p), new Uint32Array(ix), { up: [0, 1, 0], deep: 1 });
  for (let i = 0; i < tower.from.length; i++) if (tower.from[i] >= m) assert.ok(at(tower, i)[2] > 0.99, `tower: ${at(tower, i)}`);
  const plain = normals(new Float32Array(p), new Uint32Array(ix));
  assert.ok([...plain.from].some((f, i) => p[3 * f + 2] === 0 && Math.abs(at(plain, i)[2]) > 0.9), 'without up they would be walls');
});

test('a cable is lit like the ground, a loose tree is not', () => {
  const p = [], ix = [], quad = (a, b, c, d) => { const i = p.length / 3; p.push(...a, ...b, ...c, ...d); ix.push(i, i + 1, i + 2, i, i + 2, i + 3); };
  for (let i = 0; i < 12; i++) { const y = (k) => 9 + 0.02 * (k - 6) ** 2; quad([i, y(i), 0], [i + 1, y(i + 1), 0], [i + 1, y(i + 1) + 1.5, 0.3], [i, y(i) + 1.5, 0.3]); }
  const n = p.length / 3;
  for (let j = 0; j < 6; j++) for (let i = 0; i < 12; i++) { const at = (a, b) => [30 + 5 * Math.sin(a / 6 * Math.PI) * Math.cos(b / 6 * Math.PI), 12 + 5 * Math.cos(a / 6 * Math.PI), 5 * Math.sin(a / 6 * Math.PI) * Math.sin(b / 6 * Math.PI)]; quad(at(j, i), at(j, i + 1), at(j + 1, i + 1), at(j + 1, i)); }
  const r = normals(new Float32Array(p), new Uint32Array(ix), { up: [0, 1, 0] });
  for (let i = 0; i < r.from.length; i++) if (r.from[i] < n) { assert.ok(at(r, i)[1] > 0.99, `cable: ${at(r, i)}`); assert.equal(r.normal[4 * i + 3], -127); } else assert.ok(r.normal[4 * i + 3] >= 0);
});

test('a loose scrap counts as crumpled, but keeps its own direction', () => {
  const r = normals(new Float32Array([0, 0, 0, 1, 0, 0, 1, 0, -1, 0, 0, -1]), new Uint16Array([0, 1, 2, 0, 2, 3]));
  for (let i = 0; i < 4; i++) assert.ok(at(r, i)[1] > 0.99 && r.normal[4 * i + 3] > 100);
});

test('fast enough for a full tile', () => {
  const n = 42, p = new Float32Array((n + 1) ** 2 * 3), ix = [];
  for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) p.set([i, Math.sin(i * 1.7) * Math.cos(j * 2.3), -j], 3 * (j * (n + 1) + i));
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const a = j * (n + 1) + i; ix.push(a, a + 1, a + n + 2, a, a + n + 2, a + n + 1); }
  const index = new Uint32Array(ix);
  for (let i = 0; i < 5; i++) normals(p, index);
  let ms = Infinity; // the best of ten: the others also show what else the computer had to do
  for (let i = 0; i < 10; i++) { const t = performance.now(); normals(p, index); ms = Math.min(ms, performance.now() - t); }
  assert.ok(ms < 25, `${ms.toFixed(1)} ms for ${ix.length / 3} triangles`);
  console.log(`${ms.toFixed(2)} ms for ${ix.length / 3} triangles`);
});
