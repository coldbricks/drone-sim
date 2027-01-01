import assert from 'node:assert/strict';
import test from 'node:test';
import { looks } from '../src/facade.js';
import { dice } from '../src/house.js';
import { dressed } from '../src/real.js';

test('a tall building looks on the open map the way it does when it breaks', () => {
  const kinds = { fins: 'fins', bands: 'bands', glass: 'glass' };
  for (let seed = 1; seed < 400; seed += 7) for (const kind of ['office', 'flats', 'school', 'shop']) for (const floors of [5, 9, 40]) for (const made of ['', 'brick', 'glass', 'marble']) {
    const plan = { kind, floors, seed, made }, [style, tint] = dressed(plan, dice(seed)), one = looks(plan);
    assert.equal(one.kind, kinds[style] ?? 'holes');
    if (one.kind !== 'glass' && tint) assert.equal(one.color, `#${tint.toString(16).padStart(6, '0')}`);
  }
});

test('what the list says about the stone goes before luck, and brings its own color along', () => {
  for (let seed = 1; seed < 200; seed++) {
    assert.deepEqual(dressed({ kind: 'office', floors: 44, made: 'marble' }, dice(seed))[0], 'fins');
    assert.ok(dressed({ kind: 'office', floors: 44, made: 'marble' }, dice(seed))[1] > 0xc00000, 'marble is not black');
    assert.deepEqual(dressed({ kind: 'office', floors: 12, made: 'brick' }, dice(seed)), ['brick', 0]);
    assert.deepEqual(dressed({ kind: 'office', floors: 12, made: 'glass' }, dice(seed)), ['glass', 0x20282d]);
  }
});

test('small houses keep the walls of the map', () => {
  assert.equal(looks({ kind: 'house', floors: 2, seed: 3 }).kind, 'house');
  assert.equal(looks({ kind: 'office', floors: 3, seed: 3 }).kind, 'office');
  assert.equal(looks({ kind: 'parking', floors: 6, seed: 3 }).kind, 'parking');
});
