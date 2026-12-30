// Churches: what gets built has to look like what the laser saw, and has to stand.
import test from 'node:test';
import assert from 'node:assert/strict';
import { glueUp } from '../src/glue.js';
import { MADE, SKIN, hold } from '../src/kit.js';
import { beside, measured, raise, survey, within } from '../src/real.js';
import { over, spots } from '../src/roof.js';
import { lookDown } from './above.js';

const turned = (p, a) => p.map(([x, z]) => [x * Math.cos(a) - z * Math.sin(a), x * Math.sin(a) + z * Math.cos(a)]);
/** A nave with a ridge along x, a transept across it, a tower at one end with a spire on it. */
const PLAN = [[-20, -6], [4, -6], [4, -12], [14, -12], [14, -6], [24, -6], [24, 6], [14, 6], [14, 12], [4, 12], [4, 6], [-20, 6]], NAVE = [-20, -6, 24, 6], ACROSS = [4, -12, 14, 12], TOWER = [-20, -2.6, -14.8, 2.6];
const has = ([a, b, c, d], x, z) => x > a && x < c && z > b && z < d;
function high(x, z) {
  if (has(TOWER, x, z)) return 25 + Math.max(0, 11 * (1 - Math.max(Math.abs(x + 17.4), Math.abs(z)) / 2.4));
  return Math.max(has(NAVE, x, z) ? over({ kind: 'gable', way: 0, eave: 8, rise: 7 }, NAVE, x, z) : 0, has(ACROSS, x, z) ? over({ kind: 'gable', way: 1, eave: 8, rise: 6 }, ACROSS, x, z) : 0);
}
function scan(ring, f, color = () => [90, 95, 110]) {
  const X = ring.map((p) => p[0]), Z = ring.map((p) => p[1]), s = 0.8, u = 0.25, x = Math.min(...X) - 0.5, z = Math.min(...Z) - 0.5, nx = Math.ceil((Math.max(...X) + 0.5 - x) / s), nz = Math.ceil((Math.max(...Z) + 0.5 - z) / s);
  let h = '', p = '';
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const a = x + (i + 0.5) * s, b = z + (j + 0.5) * s, y = within(ring, a, b) ? f(a, b) : null; h += String.fromCharCode(y === null ? 255 : Math.round(y / u)); p += String.fromCharCode(...color(a, b)); }
  return { x, z, s, nx, nz, u, h: btoa(h), p: btoa(p) };
}
const A = 0.35, ring = turned(PLAN, A), back = (x, z) => turned([[x, z]], -A)[0], list = { id: 'w77', kind: 'church', h: 36, scan: scan(ring, (x, z) => high(...back(x, z))) };

/** Which pieces nothing holds, and how far what one sees from above is from what the laser saw, sorted. */
function look(r, blocks) {
  const bonds = glueUp(blocks, (a, b) => hold(a, b), blocks.links, true), near = blocks.map(() => []), ok = new Uint8Array(blocks.length), todo = [];
  for (const { a, b } of bonds) if (b < 0) { if (!ok[a]) { ok[a] = 1; todo.push(a); } } else { near[a].push(b); near[b].push(a); }
  while (todo.length) for (const j of near[todo.pop()]) if (!ok[j]) { ok[j] = 1; todo.push(j); }
  const see = lookDown(blocks), c = Math.cos(-r.turn), s = Math.sin(-r.turn);
  return { loose: blocks.filter((_, i) => !ok[i]), off: spots(list.scan).map(([x, z, h]) => { const u = x - r.at[0], v = z - r.at[1], o = see(u * c + v * s, v * c - u * s); return Math.abs((o?.p[1] ?? 0) - h); }).sort((a, b) => a - b) };
}

test('a church gets the nave, the transept and the spire the laser saw, and all of it holds together', () => {
  const r = measured(survey(list, ring)), blocks = raise(r), { loose, off } = look(r, blocks);
  assert.equal(r.holy.towers.length, 1);
  assert.ok(Math.abs(r.holy.towers[0].top - 36) < 2.5, `the spire ends at ${r.holy.towers[0].top}`);
  assert.ok(r.holy.wings.length >= 2 && r.holy.wings.every((w) => w.eave + w.rise < 17), JSON.stringify(r.holy.wings));
  assert.ok(off[off.length >> 1] < 0.6 && off[Math.floor(off.length * 0.8)] < 1.6, `half of it is ${off[off.length >> 1].toFixed(2)} m off, most of it ${off[Math.floor(off.length * 0.8)].toFixed(2)}`);
  assert.equal(loose.length, 0, `nothing holds ${JSON.stringify(loose.slice(0, 3).map((b) => b.p))}`);
  assert.ok(blocks.length < 9500 && blocks.every((b) => [...b.p, ...b.s].every(Number.isFinite) && Math.min(...b.s) > 0.01 && Math.max(...b.s) <= 5.51));
  for (const b of blocks) if (b.p[1] < 3) assert.ok(within(r.poly, b.p[0], b.p[2]) || beside(r.poly, b.p[0], b.p[2]) < 0.5, `stands in the yard: ${b.p}`); // the ground is only level inside
  assert.equal(blocks.filter((b) => b.m === MADE.wood && b.skin === SKIN.planks && b.s[2] < 0.1 && b.p[1] < 3).length, 2, 'a door with two wings');
});

test('looking for its roofs takes long, so it is not done where the picture is drawn, and a spire does not make the walls high', () => {
  const r = survey(list, ring);
  assert.equal(r.holy, undefined);
  assert.ok(r.seen.length > 100 && r.step === 0.8);
  assert.ok(r.H > 5 && r.H < 15, `walls ${r.H}`);
  assert.ok(survey({ ...list, scan: null }, ring).H < 15, 'without the laser neither');
});

test('steep black slate throws nothing back but at its ridge: a steep roof all the same', () => {
  const some = scan(ring, (x, z) => { const [u, v] = back(x, z); return has(TOWER, u, v) || Math.abs(v) < 0.8 ? high(u, v) : null; }), r = measured(survey({ ...list, scan: some }, ring)), [nave] = r.holy.wings;
  assert.equal(nave.kind, 'gable');
  assert.ok(nave.rise > 4 && nave.eave + nave.rise > 13 && nave.eave + nave.rise < 17, JSON.stringify(nave));
  assert.equal(look(r, raise(r)).loose.length, 0);
});

test('blue slate is no solar panel', () => {
  const blocks = raise(measured(survey({ ...list, scan: scan(ring, (x, z) => high(...back(x, z)), (x, z) => (back(x, z)[1] > 2 ? [40, 62, 120] : [120, 90, 70])) }, ring)));
  assert.equal(blocks.filter((b) => b.m === MADE.glass && b.tie).length, 0);
});
