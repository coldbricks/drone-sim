// Real buildings: outlines from public lists, and what gets built of them.
import test from 'node:test';
import assert from 'node:assert/strict';
import { glueUp } from '../src/glue.js';
import { SKIN, hold } from '../src/kit.js';
import { areaOf, beside, measured, openings, raise, survey, within } from '../src/real.js';
import { over } from '../src/roof.js';
import { lookDown } from './above.js';

const L = [[0, 0], [14, 0], [14, 8], [6, 8], [6, 14], [0, 14]], turned = (p, a) => p.map(([x, z]) => [x * Math.cos(a) - z * Math.sin(a), x * Math.sin(a) + z * Math.cos(a)]);
/** The grid a house gets from the laser and the photo. high(x, z), color(x, z): in the measure of the outline. */
function grid(ring, high, color) {
  const X = ring.map((p) => p[0]), Z = ring.map((p) => p[1]), s = 0.6, x = Math.min(...X) - 0.5, z = Math.min(...Z) - 0.5, nx = Math.ceil((Math.max(...X) + 0.5 - x) / s), nz = Math.ceil((Math.max(...Z) + 0.5 - z) / s);
  let h = '', p = '';
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const u = x + (i + 0.5) * s, v = z + (j + 0.5) * s, on = within(ring, u, v); h += String.fromCharCode(on ? Math.round(high(u, v) / 0.1) : 255); p += String.fromCharCode(...(on ? color(u, v) : [70, 110, 60])); }
  return { x, z, s, nx, nz, u: 0.1, h: btoa(h), p: btoa(p) };
}
const longest = (l) => Math.max(...l.map((b) => Math.max(...b.s)));

for (const [kind, floors] of [['house', 2], ['shed', 1], ['flats', 4], ['office', 9], ['school', 2], ['shop', 1], ['church', 1], ['works', 1], ['parking', 4]]) test(`a ${kind} from nothing but its outline: whole, inside its walls, nothing too long`, () => {
  const big = kind === 'house' || kind === 'shed' ? (kind === 'shed' ? 0.45 : 1) : 2.2, r = survey({ id: `w1${kind}`, kind, floors }, turned(L.map((p) => p.map((v) => v * big)), 0.4));
  assert.ok(r && areaOf(r.poly) < 0, 'inside is to the right of the way');
  const blocks = raise(r);
  assert.ok(blocks.length > 100 && blocks.length < 9500, `${blocks.length} pieces`);
  assert.ok(longest(blocks) <= 5.51, `${longest(blocks)}`);
  for (const b of blocks) { assert.ok([...b.p, ...b.s].every(Number.isFinite) && b.s.every((v) => v > 0.01), JSON.stringify(b)); assert.ok(within(r.poly, b.p[0], b.p[2]) || beside(r.poly, b.p[0], b.p[2]) < 1.5, `stands outside: ${b.p}`); }
  assert.equal(openings(r, blocks).length, 7 * blocks.length);
});

test('the same house comes out the same every time', () => {
  const one = () => JSON.stringify(raise(survey({ id: 'w42', kind: 'house' }, L)).map((b) => [b.p, b.s, b.m, b.skin, b.tint]));
  assert.equal(one(), one());
});

test('a house gets the roof the laser saw, a chimney where one stands, and the colors of the photo', () => {
  const ring = turned(L, 0.3), back = (x, z) => turned([[x, z]], -0.3)[0], main = { kind: 'gable', way: 0, eave: 5.6, rise: 2.6 }, box = [0, 0, 14, 8];
  const high = (x, z) => { const [u, v] = back(x, z); return v < 8 ? over(main, box, u, v) + (Math.hypot(u - 3.1, v - 5.6) < 0.55 ? 1.5 : 0) : 3; };
  const color = (x, z) => { const [u, v] = back(x, z); return v > 8 ? [235, 235, 232] : u > 7.6 && v > 4.3 ? [45, 70, 125] : v > 4 ? [150, 100, 80] : [104, 70, 56]; }; // solar panels on the sunny side, the other side darker
  const r = measured(survey({ id: 'w7', kind: 'house', scan: grid(ring, high, color) }, ring));
  assert.equal(r.wings.length, 2);
  const [a, b] = [...r.wings].sort((x, y) => y.rise - x.rise);
  assert.ok(['gable', 'hip'].includes(a.kind) && b.kind === 'flat', `${a.kind} and ${b.kind}`);
  assert.ok(Math.abs(r.base + a.floors * r.H - 5.6) < 0.5 && Math.abs(a.rise - 2.6) < 0.5, `walls up to ${r.base + a.floors * r.H}, ${a.rise} more`);
  assert.equal(a.floors, 2);
  assert.equal(b.floors, 1);
  assert.ok(r.stacks.length === 1 && Math.abs(r.stacks[0].up - 1.5) < 0.5, 'one chimney');
  const blocks = raise(r), rgb = (t) => [t >> 16, (t >> 8) & 255, t & 255], roof = blocks.filter((x) => x.skin === SKIN.shingles && x.tint), flat = blocks.filter((x) => x.skin === SKIN.bitumen && x.tint);
  assert.ok(roof.length > 100 && flat.length > 5);
  const mean = (l) => l.map((x) => rgb(x.tint)).reduce((s, c) => s.map((v, i) => v + c[i] / l.length), [0, 0, 0]), m = mean(roof), w = mean(flat);
  assert.ok(m[0] > 1.25 * m[2], `brown shingles: ${m}`);
  assert.ok(Math.min(...w) > 170 && Math.max(...w) - Math.min(...w) < 25, `a white roof: ${w}`);
  const panels = blocks.filter((x) => x.s[0] === 1.02 && x.s[1] === 1.68);
  assert.ok(panels.length >= 6 && panels.length <= 20, `${panels.length} solar panels`);
  const bonds = glueUp(blocks, hold, blocks.links, true), up = new Set(bonds.flatMap((g) => (g.b < 0 ? [g.a] : []))), next = blocks.map(() => []);
  for (const g of bonds) if (g.b >= 0) { next[g.a].push(g.b); next[g.b].push(g.a); }
  for (const line = [...up]; line.length;) for (const j of next[line.pop()]) if (!up.has(j)) { up.add(j); line.push(j); }
  assert.deepEqual(blocks.filter((x, i) => !up.has(i) && !x.item).map((x) => x.p), [], 'hangs on nothing');
});

test('without a scan it builds what is usual, and a scan from before the house was there does not count', () => {
  assert.equal(measured(survey({ id: 'w8', kind: 'house' }, L)).wings, undefined);
  assert.equal(measured(survey({ id: 'w8', kind: 'house', scan: grid(L, () => 0.1, () => [90, 90, 90]) }, L)).wings, undefined);
});

test('a tall house in parts gets them, each carried by what is under it', () => {
  const box = (a, b, c, d) => [[a, b], [c, b], [c, d], [a, d]], r = survey({ id: 'w9', kind: 'office', h: 80 }, box(0, 0, 40, 40), [{ ring: box(0, 0, 40, 40), from: 0, to: 16 }, { ring: box(8, 8, 30, 30), from: 16, to: 80 }]);
  assert.equal(r.layers.length, 2);
  const [low, high] = r.layers;
  assert.equal(low.from, 0);
  assert.equal(high.from, low.to);
  assert.equal(high.to, r.floors);
});

test('every kind of roof is made of wood, shingles and siding, and closes', () => {
  for (const [kind, way] of [['gable', 0], ['gable', 1], ['hip', 0], ['lean', 0], ['lean', 1], ['lean', 2], ['lean', 3]]) for (const shut of [[], [false, true, false, false], [true, false, false, true]]) {
    const box = [-6, -4, 6, 4], poly = [[-6, -4], [6, -4], [6, 4], [-6, 4]].reverse(), blocks = raise({ kind: 'house', poly, floors: 1, H: 2.9, base: 0.4, rise: 2, seed: 5, made: 'wood', wings: [{ box, floors: 1, kind, way, rise: 2.2, shut }] });
    const roof = blocks.filter((b) => b.skin === SKIN.shingles && Math.min(...b.s) < 0.02), high = blocks.filter((b) => b.p[1] > 3.4);
    assert.ok(high.every((b) => b.m === high[0].m || b.skin === SKIN.wool), `${kind} ${way}: something up there is not of wood`);
    const flat = roof.reduce((n, b) => n + b.s[0] * b.s[1] * b.s[2] / Math.min(...b.s), 0), slope = kind === 'lean' ? Math.hypot(1, 2.2 / (way < 2 ? 12 : 8)) : Math.hypot(1, 2.2 / (kind === 'gable' && way ? 6 : 4)); // shingles there are, and shingles it takes
    assert.ok(flat > 0.9 * 96 * slope && flat < 1.35 * 96 * slope, `${kind} ${way} ${shut}: ${flat.toFixed(0)} m2 of shingles for ${(96 * slope).toFixed(0)}`);
    const see = lookDown(blocks);
    let open = 0, all = 0;
    for (let x = -5.97; x < 6; x += 0.06) for (let z = -3.97; z < 4; z += 0.06) { all++; if (see(x, z)?.skin !== SKIN.shingles) open++; }
    if (process.env.OPEN) console.log('OPEN', kind, way, String(shut), (100 * open / all).toFixed(2) + '%');
    else assert.ok(open < 0.004 * all, `${kind} ${way} ${shut}: ${(100 * open / all).toFixed(1)}% of the roof is open`);
  }
});
