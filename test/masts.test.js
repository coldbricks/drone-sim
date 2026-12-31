// Masts, towers and poles: that they are built right, whatever their height, and carry the lights they should.
import test from 'node:test';
import assert from 'node:assert/strict';
import { glueUp } from '../src/glue.js';
import { hold, weight } from '../src/kit.js';
import { face, guess, guys, half, lights, mast, named, price, shines, steel, wide } from '../src/masts.js';

const FT = 0.3048, ALL = ['mast.guyed.48.g', 'mast.guyed.90.b', 'mast.guyed.210.g', 'mast.guyed.330.b', 'mast.guyed.600.b', 'mast.lattice.25.g', 'mast.lattice.50.g', 'mast.lattice.80.b', 'mast.lattice.150.b', 'mast.lattice.330.b', 'mast.pole.15.g', 'mast.pole.30.g', 'mast.pole.60.g', 'mast.stack.15.g', 'mast.stack.75.g', 'mast.stack.105.b', 'mast.stack.330.b'];

test('a name says what it is, and the other way around', () => {
  assert.deepEqual(mast(named('guyed', 113.4, true)), { kind: 'guyed', high: 114, banded: true });
  assert.deepEqual(mast(`ride:${named('pole', 30.2)}`), { kind: 'pole', high: 30, banded: false });
  assert.equal(mast(named('pole', 3)).high, 15);
  assert.equal(mast(named('guyed', 9999)).high, 630);
  for (const no of ['hydrant', 'mast', 'ride:car', 'mast.guyed.x.b', 'mast.guyed.90.b.b']) { assert.equal(mast(no), null); assert.equal(steel(no), undefined); }
  assert.deepEqual([guess('POLE', 100), guess('TOWER', 211), guess('TOWER', 60), guess('TOWER', 30)], ['pole', 'guyed', 'lattice', 'pole']);
});

test('all of it hangs together and stands on the ground, and no piece is too long for the physics', () => {
  for (const name of ALL) {
    const b = steel(name).blocks(), up = b.map((_, i) => i), root = (i) => { while (up[i] !== i) i = up[i]; return i; }, feet = new Set();
    for (const j of glueUp(b, hold, b.links, false)) if (j.b < 0) feet.add(j.a); else up[root(j.a)] = root(j.b);
    const stands = new Set([...feet].map(root)), loose = b.findIndex((_, i) => !stands.has(root(i)));
    assert.equal(loose, -1, `${name}: ${JSON.stringify(b[loose])}`);
    assert.ok(Math.max(...b.flatMap((x) => x.s)) < 5.7, name);
    const { high } = mast(name), top = Math.max(...b.map((x) => x.p[1] + x.s[1] / 2));
    assert.ok(top > high - 0.1 && top < high + 4, `${name} is ${top} m high`);
    assert.ok(b.length < 1600 && b.reduce((s, x) => s + weight(x), 0) < 3e7, name);
  }
});

test('wires go to three sides, each to a leg at the right height, and hold ten times what they are tightened with', () => {
  for (const high of [48, 90, 210, 330, 600]) {
    const spec = { kind: 'guyed', high, banded: false }, b = steel(named('guyed', high)).blocks(), want = guys(spec);
    assert.equal(b.guys.length, want.length);
    assert.equal(want.length % 3, 0);
    b.guys.forEach((g, k) => {
      const leg = b[g.i], end = [leg.p[0], leg.p[1] + g.la[1], leg.p[2]], far = Math.hypot(...g.to.map((v, i) => v - end[i])), pulls = 130 * g.pull * (far - g.long) / g.long;
      assert.ok(Math.abs(end[1] - want[k].y) < 3.2, `${high} m, wire ${k}: at ${end[1]} instead of ${want[k].y}`);
      assert.ok(Math.abs(Math.hypot(g.to[0], g.to[2]) - want[k].out) < 1e-6);
      assert.ok(pulls > 0.012 * g.pull && pulls < 0.13 * g.pull, `${high} m, wire ${k} pulls ${pulls} of ${g.pull}`);
    });
  }
  assert.deepEqual(guys({ kind: 'lattice', high: 90 }), []);
});

test('it is as wide as it is built', () => {
  assert.ok(wide({ kind: 'guyed', high: 210 }, 100) < face(210));
  assert.ok(wide({ kind: 'lattice', high: 60 }, 0) > 2 * wide({ kind: 'lattice', high: 60 }, 55));
  assert.ok(half(60, 0) > 3 && half(60, 60) < 0.6);
  assert.equal(wide({ kind: 'pole', high: 30 }, 50), 0);
  assert.equal(wide({ kind: 'pole', high: 30 }, -1), 0);
  assert.ok(wide({ kind: 'pole', high: 30 }, 28.5) > 1.9, 'its antennas');
});

test('the lights are those the FAA wants', () => {
  const red = (code, ft) => lights(code, ft * FT).filter((l) => l.what === 'red').length, still = (code, ft) => lights(code, ft * FT).filter((l) => l.what === 'steady').length;
  assert.deepEqual([red('R', 190), red('R', 400), red('R', 800), red('R', 1200)], [1, 2, 3, 4]);
  assert.deepEqual([still('R', 190), still('R', 400), still('R', 120)], [2, 4, 0]);
  assert.equal(lights('N', 900 * FT).length, 0);
  assert.equal(lights('U', 150 * FT).length, 0, 'below 200 feet nobody has to');
  assert.equal(red('U', 220), 1);
  assert.ok(lights('D', 500 * FT).filter((l) => l.what === 'red').every((l) => l.day === 'white'));
  assert.ok(lights('S', 700 * FT).every((l) => l.what === 'strong'));
  assert.ok(lights('M', 300 * FT).every((l) => l.what === 'white'));
});

test('red ones flash thirty times a minute, white ones forty times and short', () => {
  const count = (what) => { let n = 0, was = 0; for (let ms = 0; ms < 60000; ms += 5) { const v = shines(what, ms); if (v > 0.5 && was <= 0.5) n++; was = v; } return n; }, on = (what) => { let n = 0; for (let ms = 0; ms < 60000; ms += 5) if (shines(what, ms) > 0.5) n++; return n / 12000; };
  assert.equal(count('red'), 30);
  assert.equal(count('white'), 40);
  assert.ok(on('red') > 0.3 && on('white') < 0.1);
  assert.equal(shines('steady', 123), shines('steady', 4567));
  assert.notEqual(shines('red', 300, 0), shines('red', 300, 0.5));
});

test('a new one costs more the higher it is', () => { for (const kind of ['guyed', 'lattice', 'pole', 'stack']) assert.ok(price({ kind, high: 60 }) > price({ kind, high: 30 }) && price({ kind, high: 30 }) > 50_000); });
