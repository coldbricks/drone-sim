// What a round costs, and the dares.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Bill, PRICE, dollars, price, prices } from '../src/bill.js';
import { DARES, Dares } from '../src/dares.js';
import { GOODS, MADE, PIECES, kit } from '../src/kit.js';
import { PROPS } from '../src/props.js';
import { areaOf, raise, survey } from '../src/real.js';

/** A thing of pieces for the bill: blocks -> what the physics and the picture say about it. */
function thing(blocks, more = {}) {
  const n = blocks.length, look = new Float32Array(16 * n), base = new Float32Array(8 * n);
  blocks.forEach((b, i) => { look.set([...b.s, b.m], 16 * i); look[16 * i + 13] = (b.style ?? 0) * 1024; base.set([...b.p, 0, 0, 0, 0, 1], 8 * i); });
  return { built: [{ first: 0, n, ...more }], look, base, now: base.slice() };
}
const house = (kind = 'house', floors = 2, k = 1) => { const r = survey({ id: `w1${kind}`, kind, floors }, [[0, 0], [12, 0], [12, 8.5], [0, 8.5]].map((p) => p.map((v) => v * k))); return { blocks: raise(r), area: Math.abs(areaOf(r.poly)) * floors }; };

test('a house costs what a house costs', () => {
  for (const [kind, floors, k, low, high] of [['house', 1, 1, 1700, 3400], ['house', 2, 1, 1700, 3400], ['office', 6, 3, 2300, 4600], ['parking', 4, 3, 600, 1700]]) {
    const { blocks, area } = house(kind, floors, k), t = thing(blocks, { home: { id: 1, b: { kind } }, kind: '1/0' }), bill = new Bill();
    t.now.forEach((_, i) => { if (i % 8 === 1) t.now[i] -= 3; }); // all of it falls
    bill.take(t);
    const per = bill.total / area;
    assert.ok(per > low && per < high, `${kind}: $${per.toFixed(0)} per square meter`);
    assert.ok(Math.abs(bill.total - bill.homes.get(1).worth) < 1);
  }
});

test('a piece is paid for once, however far it goes, and a new round starts at nothing', () => {
  const t = thing([{ s: [1, 2, 0.1], m: MADE.wood, p: [0, 1, 0] }, { s: [1, 2, 0.1], m: MADE.wood, p: [1, 1, 0] }]), bill = new Bill();
  bill.take(t);
  assert.equal(bill.total, 0);
  t.now[0] = 3;
  bill.take(t);
  const once = bill.total;
  assert.ok(once > 10);
  t.now[0] = 30;
  bill.take(t);
  assert.equal(bill.total, once);
  bill.clear();
  assert.equal(bill.total, 0);
});

test('a piece of furniture costs what it costs, all of its pieces together', () => {
  const sofa = PIECES * (GOODS.indexOf('sofa') + 1), bed = PIECES * (GOODS.indexOf('bed') + 1), s = [1, 1, 1], blocks = [0, 1, 2, 3].map((i) => ({ s, m: 2, p: [i, 0, 0], style: sofa + i })).concat([0, 1].map((i) => ({ s, m: 2, p: [i, 0, 0], style: sofa + i })), [{ s, m: 2, p: [0, 0, 0], style: bed }]), t = thing(blocks), p = prices(t.look, blocks.length);
  assert.ok(Math.abs(p.slice(0, 4).reduce((a, b) => a + b) - PRICE.sofa) < 0.1);
  assert.ok(Math.abs(p[4] + p[5] - PRICE.sofa) < 0.1, 'the second sofa');
  assert.ok(Math.abs(p[6] - PRICE.bed) < 0.1);
});

test('a car that only drives on is whole, one that comes apart is scrap', () => {
  const blocks = Array.from({ length: 10 }, (_, i) => ({ s: [1, 1, 1], m: 8, p: [i % 3, 0.5, i], style: PIECES * (GOODS.indexOf('suv') + 1) + i })), t = thing(blocks, { car: true, name: 'suv' }), bill = new Bill();
  for (let i = 0; i < 10; i++) t.now[8 * i + 2] += 40;
  bill.take(t);
  assert.equal(bill.total, 0);
  for (let i = 1; i < 3; i++) t.now[8 * i] += 2; // a door and a wheel
  bill.take(t);
  assert.ok(bill.total > 0.2 * PRICE.suv && bill.total < 0.6 * PRICE.suv, `${bill.total}`);
  assert.equal(bill.cars, 0);
  for (let i = 3; i < 10; i++) t.now[8 * i] -= 1 + i;
  bill.take(t);
  assert.ok(Math.abs(bill.total - PRICE.suv) < 1);
  assert.equal(bill.cars, 1);
});

test('what stands along the street has a price, and is counted by its name', () => {
  const blocks = kit((k) => PROPS.hydrant.build(k))(), t = thing(blocks, { car: true, prop: true, name: 'hydrant' }), bill = new Bill();
  bill.take(t);
  assert.equal(bill.total, 0);
  blocks.forEach((_, i) => { t.now[8 * i] += 3 + i; });
  bill.take(t);
  assert.ok(Math.abs(bill.total - PROPS.hydrant.price) < 0.05 * PROPS.hydrant.price, `${bill.total}`);
  assert.deepEqual([...bill.props], [['hydrant', 1]]);
  assert.equal(bill.cars, 0, 'it is no car');
  bill.clear();
  assert.equal(bill.props.size, 0);
});

test('how far the toilet flew', () => {
  const t = thing([{ s: [1, 1, 1], m: 6, p: [0, 1, 0], style: PIECES * (GOODS.indexOf('toilet') + 1) }]), bill = new Bill();
  bill.take(t);
  assert.equal(bill.far.toilet ?? 0, 0);
  t.now[0] = 31; t.now[2] = 4;
  bill.take(t);
  assert.ok(Math.abs(bill.far.toilet - Math.hypot(31, 4)) < 0.01);
});

test('glass costs more than drywall, and dollars look like dollars', () => {
  assert.ok(price([1, 1, 0.01], MADE.glass) > 5 * price([1, 1, 0.0125], MADE.plaster));
  assert.equal(dollars(412.4), '$412');
  assert.equal(dollars(184230), '$184,200');
  assert.equal(dollars(1234567), '$1.23 MILLION');
  assert.equal(dollars(32.4e6), '$32.4 MILLION');
  assert.equal(dollars(999.4e6), '$999.4 MILLION');
  assert.equal(dollars(999.6e6), '$1.00 BILLION');
  assert.equal(dollars(1035.6e6), '$1.04 BILLION');
});

const round = (more = {}) => ({ homes: new Map(), total: 0, cars: 0, thrown: 1, plain: true, light: false, far: {}, mover: null, lanes: 0, near: 4, ...more }), home = (more) => ({ all: 3000, down: 0, panes: 20, burst: 0, worth: 4e5, ...more });

test('the dares: what counts, and what does not', () => {
  const made = (s) => DARES.filter((d) => d.done(s)).map((d) => d.id);
  assert.deepEqual(made(round()), []);
  const flat = new Map([[1, home({ down: 2600 })], [2, home({ down: 2 })]]);
  assert.deepEqual(made(round({ homes: flat })), ['one', 'neighbors']);
  assert.deepEqual(made(round({ homes: flat, thrown: 2 })), ['neighbors']);
  assert.deepEqual(made(round({ homes: flat, plain: false })), ['neighbors']);
  assert.deepEqual(made(round({ homes: new Map([[1, home({ down: 2600 })], [2, home({ down: 90 })]]) })), ['one']);
  assert.deepEqual(made(round({ homes: new Map([[1, home({ down: 2600, worth: 9000 })]]) })), [], 'a shed');
  assert.deepEqual(made(round({ homes: new Map([[1, { ...home({ all: 378, down: 350, worth: 90000 }), kind: 'canopy' }]]) })), ['fuel']);
  assert.deepEqual(made(round({ homes: new Map([[1, { ...home({ all: 378, down: 350, worth: 90000 }), kind: 'canopy' }]]), thrown: 2 })), []);
  assert.deepEqual(made(round({ homes: new Map([[1, home({ down: 24, burst: 19 })]]) })), ['windows']);
  assert.deepEqual(made(round({ homes: new Map([[1, home({ down: 900, burst: 20 })]]) })), []);
  assert.deepEqual(made(round({ far: { toilet: 31 } })), ['toilet']);
  assert.deepEqual(made(round({ total: 1.2e5, light: true })), ['cheap']);
  assert.deepEqual(made(round({ total: 1.2e6 })), ['million']);
  assert.deepEqual(made(round({ mover: { far: 95, fast: 20 }, cars: 5, lanes: 4 })), ['mover', 'pile', 'closed']);
  const street = new Map([['letterbox', 5], ['pole', 1], ['pole2', 2], ['pole3', 3], ['bench', 9]]);
  assert.deepEqual(made(round({ props: street, jets: 3 })), ['mail', 'dark', 'wet']);
  assert.deepEqual(made(round({ props: street, jets: 2, plain: false })), ['dark']);
  assert.deepEqual(made(round({ props: new Map([['letterbox', 4], ['pole', 5]]) })), []);
});

test('a dare is told once, and is still there the next time', () => {
  const kept = {}, store = { getItem: (k) => kept[k] ?? null, setItem: (k, v) => { kept[k] = v; } }, told = [], d = new Dares({ store, told: (x) => told.push(x.id) });
  d.look(round({ total: 4e5 }));
  assert.equal(d.count, 0);
  assert.equal(d.rows().find((r) => r.id === 'million').best, '$400,000');
  d.look(round({ total: 2e6 }));
  d.look(round({ total: 2e6 }));
  assert.deepEqual(told, ['million']);
  const again = new Dares({ store });
  assert.equal(again.count, 1);
  assert.ok(again.rows().find((r) => r.id === 'million').done);
  assert.equal(again.rows().find((r) => r.id === 'neighbors').best, '');
});
