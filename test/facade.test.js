import assert from 'node:assert/strict';
import test from 'node:test';
import { COURSES, Facades, PANE, looks, panes } from '../src/facade.js';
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

test('what breaks out of a wall has the color of the wall on the map without Google', async () => {
  const { PAINT, looks, wallColor } = await import('../src/facade.js');
  for (let seed = 1; seed < 400; seed += 7) for (const kind of ['flats', 'office', 'school', 'shop']) {
    const plan = { kind, seed, floors: 7, made: '', old: false }, c = wallColor(plan);
    if (looks(plan).kind === 'glass') { assert.equal(c, null); continue; }
    assert.ok(c.every((v, i) => v > 0.01 && v <= PAINT.tone[i] * Math.PI + 1e-9), `${kind} ${seed}: ${c}`);
  }
  const brick = wallColor({ kind: 'flats', seed: 3, floors: 7, made: 'brick' });
  assert.ok(brick[0] > 1.8 * brick[1] && brick[1] > brick[2] * 0.9, `brick is red: ${brick}`);
});

test('every wall says what it is made of, so the card can draw boards and bricks, and never on a window or its frame', () => {
  const g = new Proxy({}, { get: (_, k) => (k === 'createLinearGradient' ? () => ({ addColorStop() {} }) : () => {}), set: () => true }); // a canvas that forgets everything
  const made = (plan) => {
    const f = new Facades(g, [0, 0, 512, 64], { rows: 1, long: 32, size: 512, roll: dice(5) });
    f.style({ seed: 8, floors: 2, made: '', ...plan });
    const all = panes(f.glass, 512).subarray(0, 64 * 512), count = new Map();
    for (const v of all) count.set(v, (count.get(v) ?? 0) + 1);
    return { all, count };
  };
  for (const [plan, want] of [[{ kind: 'house' }, 'boards'], [{ kind: 'house', made: 'brick' }, 'brick'], [{ kind: 'school' }, 'brick'], [{ kind: 'church' }, 'stone'], [{ kind: 'works' }, 'sheet']]) {
    const { all, count } = made(plan), marks = [...count.keys()].filter((v) => v > 0 && v < PANE.FIRST);
    assert.deepEqual(marks, [COURSES[want]], `${plan.kind} ${plan.made ?? ''}`);
    assert.ok(count.get(COURSES[want]) > 0.25 * all.length, 'most of the wall, and not a strip of it');
    assert.ok([...count.keys()].some((v) => v >= PANE.FIRST), 'the windows are still windows');
    for (let j = 1; j < 63; j++) for (let i = 1; i < 511; i++) { const o = j * 512 + i; if (all[o] >= PANE.FIRST) for (const q of [o - 1, o + 1, o - 512, o + 512]) assert.notEqual(all[q], COURSES[want], 'between the glass and the wall there is a frame'); }
  }
  assert.deepEqual([...made({ kind: 'parking' }).count.keys()].filter((v) => v > 0 && v < PANE.FIRST), [], 'concrete has no courses');
  assert.ok(Math.max(...Object.values(COURSES)) / 255 < 0.05, 'so little that at night no wall glows, see shining() in light.js');
});
