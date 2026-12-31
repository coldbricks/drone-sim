// Signs and traffic lights: they stand where drivers look for them, and show what the drivers go by.
import test from 'node:test';
import assert from 'node:assert/strict';
import { posts, shown } from '../src/posts.js';
import { Drivers } from '../src/drivers.js';
import { net } from '../src/roads.js';
import { HERE, LONDON, crossing, map } from './roadmap.js';

const make = (m, where = HERE) => net([m], ...where, { half: 2000 }), minor = () => map({ n: [0, 300], s: [0, -300], m: [0, 0], e: [300, 0] }, [{ on: 's m n', kind: 'secondary' }, { on: 'e m', kind: 'residential' }], { m: 'stop' });

test('a street that ends at a larger one has a stop sign: to the right of whoever comes, and looking at them', () => {
  const list = posts(make(minor())).filter(([k]) => k === 'stop' || k === 'yield');
  assert.ok(list.length >= 1);
  const [, x, , z, look] = list.find(([, x]) => x > 2);
  assert.ok(x > 3 && x < 25, `${x} m before the corner`);
  assert.ok(z < -2 && z > -9, 'they drive toward the west, so their right is in the north');
  assert.ok(Math.abs(look - 90) < 12, `it looks toward the east, ${look}`);
});

test('traffic lights stand beyond the crossing, one for every way in, with the light they belong to', () => {
  const n = make(crossing(undefined, {}, { m: 'traffic_signals' })), list = posts(n).filter(([k]) => k.startsWith('signal'));
  assert.equal(list.length, 4);
  for (const [, x, , z, look, , light, phase] of list) {
    const a = look * Math.PI / 180, to = [Math.sin(a), -Math.cos(a)]; // where it looks: to those it is meant for
    assert.ok(x * to[0] + z * to[1] < -4, 'it is on the far side for them');
    assert.ok(light >= 0 && light < n.lights.length && (phase === 0 || phase === 1));
  }
  assert.equal(new Set(list.map((p) => p[5])).size, 4, 'each has a name of its own');
  assert.deepEqual(posts(n).map((p) => p[5]), posts(make(crossing(undefined, {}, { m: 'traffic_signals' }))).map((p) => p[5]), 'which stays the same');
  assert.equal(posts(make(crossing(undefined, {}, { m: 'traffic_signals' }, LONDON), LONDON)).filter(([k]) => k.startsWith('signal')).length, 0, 'in London they look different');
});

test('what they show is what the drivers go by', () => {
  const n = make(crossing([16000, 300, 40, 0.1, 0.5, 0], {}, { m: 'traffic_signals' })), d = new Drivers(n, { hour: 12, seed: 3 }), saw = new Set();
  for (let i = 0; i < 2400; i++) {
    d.step(0.1);
    const s = shown(n);
    assert.equal(s.length, n.lights.length);
    n.lights.forEach((l, k) => { const a = s[k] & 3, b = (s[k] >> 2) & 3; saw.add(a); assert.ok(!(a >= 2 && b >= 2), 'never green for both'); if (a < 3) assert.equal(a, Drivers.shows(l, 0)); });
  }
  assert.ok(saw.has(0) && saw.has(1) && saw.has(2), [...saw].join());
});
