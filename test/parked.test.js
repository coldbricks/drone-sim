// Cars on parking lots are drawn together with everybody on the road, but nobody drives them: they stay when the traffic moves on, can be hit, and are gone when somebody has.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Matrix4, Vector3 } from 'three';
import { Cars, MOST, PARKED } from '../src/cars.js';
import { CARS, NUMBERS } from '../src/drivers.js';
import { Glow } from '../src/glow.js';

const light = { uniforms: new Proxy({}, { get: () => ({ value: null }) }), glow: new Glow({}) }, boxes = CARS.map(() => ({ wide: 0.95, tall: 1.6, back: -2.3, front: 2.3 })), still = new Matrix4();
/** Its numbers: where it stands, which way it looks, and which kind it is. */
const one = (x, z, h, kind = 0, born = 7) => [x, 2, z, 0, h, 0, 0, 0, -2, 0, born, kind + 1, 0, 0, 0, 0];

test('a parked car stays where it is while the traffic moves on', () => {
  const cars = new Cars(light), id = MOST + 5;
  cars.stand(id, one(40, 10, 1));
  for (let k = 0; k < 3; k++) { // the worker only knows those that drive
    const d = new Float32Array(MOST * NUMBERS);
    d.set(one(5 * k, 0, 0, 1, 3));
    cars.take(d);
    const all = cars.around(still, 0, 0, 100);
    assert.deepEqual(all.map((c) => c.id), [0, id]);
    assert.ok(Math.abs(all[1].p[0] - 40) < 1e-6 && all[1].v.every((v) => Math.abs(v) < 1e-9));
  }
  assert.equal(cars.around(still, 0, 0, 20).length, 1);
});

test('one can fly into a parked car, and not anymore once it is gone', () => {
  const cars = new Cars(light), id = MOST + PARKED - 1;
  cars.stand(id, one(40, 10, Math.PI / 2, 2));
  assert.equal(cars.at(still, new Vector3(41.8, 3, 10.2), boxes)?.id, id); // it looks east, so it is long that way
  assert.equal(cars.at(still, new Vector3(40, 3, 12.2), boxes), null);
  cars.stand(id, null);
  assert.equal(cars.at(still, new Vector3(41.8, 3, 10.2), boxes), null);
  assert.equal(cars.around(still, 40, 10, 50).length, 0);
});

test('the replay shows a parked car where it stood, and afterward everything is as it was', () => {
  const cars = new Cars(light), id = MOST + 1, d = Float32Array.from(one(40, 10, 1));
  cars.stand(id, one(40, 10, 1));
  cars.take(new Float32Array(MOST * NUMBERS));
  const was = cars.both();
  cars.stand(id, null); // somebody hit it
  cars.pair({ ids: [id], d }, { ids: [id], d });
  assert.deepEqual(cars.around(still, 40, 10, 5).map((c) => [c.id, c.born]), [[id, 7]]);
  cars.both(was);
  assert.equal(cars.around(still, 40, 10, 5).length, 1);
  cars.stand(id, null);
  assert.equal(cars.around(still, 40, 10, 5).length, 0);
});
