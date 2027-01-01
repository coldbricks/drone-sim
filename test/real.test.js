// Real buildings: outlines from public lists, and what gets built of them.
import test from 'node:test';
import assert from 'node:assert/strict';
import { glueUp } from '../src/glue.js';
import { MADE, SKIN, hold } from '../src/kit.js';
import { apart, areaOf, beside, cover, measured, onto, openings, outer, plainer, raise, survey, within } from '../src/real.js';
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
  { const r = survey({ id: 'w7', kind: 'flats', floors: 3 }, [[0, 0], [12, 0], [12, 11], [0, 11]]), n = [0, 1.5, 2].map((least) => raise(r, 0, least).length); assert.ok(n[0] > 1.5 * n[1] && n[0] > 2 * n[2] && n[2] > 300, `${n}: far away fewer pieces do`); }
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

test('what is old is made of stone or old brick, not of glass', () => {
  const box = [[0, 0], [40, 0], [40, 30], [0, 30]], walls = (b) => { const r = survey(b, box), n = new Map(); for (const p of raise(r)) if (p.out === 4 && Math.min(...p.s) > 0.1) n.set(p.skin, (n.get(p.skin) ?? 0) + 1); return [...n].sort((x, y) => y[1] - x[1])[0][0]; };
  for (let i = 0; i < 6; i++) { // whatever the dice say
    assert.equal(walls({ id: 'old' + i, kind: 'office', h: 16, old: true }), SKIN.ashlar);
    assert.equal(walls({ id: 'mill' + i, kind: 'flats', h: 14, old: true }), SKIN.oldbrick);
    assert.ok(raise(survey({ id: 'tall' + i, kind: 'office', h: 60, old: true }, box)).every((p) => p.skin !== SKIN.front || (p.style === 2 && p.m === 6)), 'cut stone up to the top');
    assert.notEqual(walls({ id: 'new' + i, kind: 'office', h: 16 }), SKIN.ashlar);
  }
});

test('around a courtyard there are wings, and in the courtyard there is nothing', () => {
  const [W, D, u, v] = [60, 44, 18, 13], west = [[0, 0], [W / 2, 0], [W / 2, v], [u, v], [u, D - v], [W / 2, D - v], [W / 2, D], [0, D]], east = west.map(([x, z]) => [W - x, z]).reverse(), wings = [west, east].map((q) => ({ ring: turned(q, 0.4), from: 0, to: null }));
  for (const [kind, h] of [['school', 7.5], ['office', 40], ['parking', 13]]) {
    const r = survey({ id: 'yard' + kind, kind, h, floors: null, open: (W - 2 * u) * (D - 2 * v) }, turned([[0, 0], [W, 0], [W, D], [0, D]], 0.4), wings);
    assert.equal(r.layers?.length, 2, kind);
    assert.ok(r.layers.every((q) => Math.abs(q.y1 - r.floors * r.H) < 0.01 && q.y0 === 0), 'as high as the house');
    assert.ok(Math.abs(r.floors * r.H - h) < 1, `${kind}: ${r.floors * r.H} m`);
    const blocks = r.parts.flatMap((_, n) => raise(r, n)), c = Math.cos(r.turn), s = Math.sin(r.turn), turn = ([x, z]) => { const a = x * Math.cos(0.4) - z * Math.sin(0.4), b = x * Math.sin(0.4) + z * Math.cos(0.4); return [a * c - b * s, a * s + b * c]; };
    const inYard = blocks.filter((b) => { const [x, z] = turn([b.p[0], b.p[2]]).map(Math.abs); return x < W / 2 - u - 1.5 && z < D / 2 - v - 1.5; }), wing = (f) => blocks.filter((b) => f(...turn([b.p[0], b.p[2]]))).length;
    assert.ok(blocks.length > 400);
    assert.equal(inYard.length, 0, `${kind}: ${inYard.length} of ${blocks.length} in the courtyard`);
    for (const f of [(x) => x < -W / 2 + u - 1, (x) => x > W / 2 - u + 1, (x, z) => z < -D / 2 + v - 1, (x, z) => z > D / 2 - v + 1]) assert.ok(wing(f) > 0.1 * blocks.length, `${kind}: every wing stands`);
  }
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

test('the outside of a large building gets the color it has in the picture, and nothing else does', () => {
  const box = (w, d) => [[0, 0], [w, 0], [w, d], [0, d]];
  for (const [kind, h, w, d, more] of [['office', 14, 30, 18, { made: 'brick' }], ['office', 60, 30, 30, { made: 'concrete' }], ['office', 24, 40, 20, { old: true }], ['flats', 12, 30, 14, { made: 'brick' }], ['works', 9, 40, 24, {}], ['church', 14, 30, 14, {}]]) {
    const r = survey({ id: `x${kind}${h}`, kind, h, ...more }, box(w, d)), blocks = raise(r), face = blocks.filter((b) => outer(b, false)), size = (b) => b.s[0] * b.s[1];
    const X = r.poly.map((p) => p[0]), Z = r.poly.map((p) => p[1]), lo = [Math.min(...X), Math.min(...Z)], hi = [Math.max(...X), Math.max(...Z)];
    assert.ok(face.length > 20, `${kind} ${h}: ${face.length}`);
    for (const b of face) assert.ok(Math.min(b.p[0] - lo[0], hi[0] - b.p[0], b.p[2] - lo[1], hi[1] - b.p[2]) < 0.8, `${kind} ${h}: something at ${b.p} is not outside`);
    const wall = 2 * (hi[0] - lo[0] + hi[1] - lo[1]) * r.floors * r.H; // windows do not count
    assert.ok(face.reduce((s, b) => s + size(b), 0) > 0.3 * wall, `${kind} ${h}: ${(100 * face.reduce((s, b) => s + size(b), 0) / wall).toFixed(0)} % of the walls`);
  }
  const glass = raise(survey({ id: 'x1', kind: 'office', h: 60, made: 'glass' }, box(30, 30)));
  assert.ok(glass.every((b) => !outer(b, false) || b.m !== MADE.sheet), 'a front of glass stays glass');
});

test('cells under an outline: along the walls one finds the same as asking every cell', () => {
  let s = 7, seen = 0;
  const dice = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
  for (let t = 0; t < 70; t++) {
    const n = 3 + Math.floor(dice() * 110), R = 6 + 60 * dice(), whole = t % 3 === 0; // some with corners right on the lines of the grid
    const p = Array.from({ length: n }, (_, i) => { const a = 2 * Math.PI * i / n, r = R * (0.35 + 0.65 * dice()), at = [r * Math.cos(a), r * Math.sin(a)]; return whole ? at.map(Math.round) : at; });
    const rim = [0.4, 2.5, 3.4, 6.4][t % 4], step = 1 + t % 2, x0 = -70 + (whole ? 0 : dice()), z0 = -70 + (whole ? 0 : dice()), N = 140 / step, box = t % 7 ? [0, 0, N - 1, N - 1] : [20, 31, N - 23, N - 12], slow = [], quick = [];
    for (let k = box[1]; k <= box[3]; k++) for (let i = box[0]; i <= box[2]; i++) { const x = x0 + i * step, z = z0 + k * step, far = within(p, x, z) ? 0 : beside(p, x, z); if (far < rim) slow.push([i, k, x, z, far]); }
    cover(p, rim, [x0, z0, step, step], box, (...x) => quick.push(x));
    assert.deepEqual(quick, slow);
    seen += slow.length;
  }
  assert.ok(seen > 50000);
  cover([[0, 0], [1, 0], [0, 1]], 1, [0, 0, 1, 1], [5, 5, 4, 9], () => assert.fail('there is no such cell'));
});

test('how far apart two outlines are does not depend on which one asks', () => {
  const long = [[-200, 0], [200, 0], [200, 20], [-200, 20]], hut = [[-3, 26], [3, 26], [3, 32], [-3, 32]];
  assert.equal(apart(long, hut), 6);
  assert.equal(apart(hut, long), 6);
});

test('the closest spot on an outline is on the outline, as far away as beside() says', () => {
  const ring = [[0, 0], [20, 0], [20, 8], [9, 8], [9, 15], [0, 15]];
  for (const [x, z] of [[-3, 4], [25, 9], [10, 12], [4, 7], [9, 15], [30, -10], [12, 7.5]]) { const [u, v] = onto(ring, x, z); assert.ok(beside(ring, u, v) < 1e-9); assert.ok(Math.abs(Math.hypot(u - x, v - z) - beside(ring, x, z)) < 1e-9); }
  assert.deepEqual(onto(ring, 5, -2), [5, 0]);
});

test('a tower keeps its real corners, and loses the bay windows', () => {
  const bays = []; // a tower of 40 by 30 meters with a bay window every four meters
  for (const [a, b] of [[[0, 0], [40, 0]], [[40, 0], [40, 30]], [[40, 30], [0, 30]], [[0, 30], [0, 0]]]) {
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]), u = [(b[0] - a[0]) / l, (b[1] - a[1]) / l], out = [u[1], -u[0]], at = (t, d) => [a[0] + t * u[0] + d * out[0], a[1] + t * u[1] + d * out[1]];
    bays.push(at(0, 0));
    for (let t = 2; t + 2 < l; t += 4) bays.push(at(t, 0), at(t, 0.8), at(t + 2, 0.8), at(t + 2, 0));
  }
  assert.ok(bays.length > 120);
  const p = plainer(bays, 26);
  assert.ok(p.length <= 26 && p.length >= 4, `${p.length} corners`);
  assert.ok(Math.abs(Math.abs(areaOf(p)) / 1200 - 1) < 0.08, `${Math.abs(areaOf(p))} square meters`);
  for (const [x, z] of p) assert.ok(x > -1.2 && x < 41.2 && z > -1.2 && z < 31.2);
  const box = [[0, 0], [40, 0], [40, 30], [0, 30]];
  assert.deepEqual(plainer(box, 26), box, 'whoever has few keeps them');
  const s = survey({ id: 'w5', kind: 'office', h: 180, floors: 47, ring: bays }, bays), n = raise(measured(s)).length;
  assert.ok(n < 14000, `${n} pieces`);
});
