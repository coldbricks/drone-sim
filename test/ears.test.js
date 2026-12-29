import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
globalThis.localStorage ??= { getItem: () => null, setItem() {} };
const { CHIMES } = await import('../src/ears.js');

test('every tone that is asked for is there, short and calm, and all belong to one chord', () => {
  const asked = [...readFileSync('src/main.js', 'utf8').matchAll(/(?:chime|bell)\((.*?)\)/g)].flatMap(([, x]) => [...x.matchAll(/'(\w+)'/g)].map((k) => k[1]));
  assert.ok(asked.length > 8);
  for (const k of asked) assert.ok(CHIMES[k], k);
  for (const k of Object.keys(CHIMES)) assert.ok(asked.includes(k), `nobody rings ${k}`);
  const chord = [7, 10, 2, 5, 0]; // G, B flat, D, F, and C on top, in half tones over C
  for (const [k, notes] of Object.entries(CHIMES)) for (const [hz, at, loud] of notes) {
    const half = 12 * Math.log2(hz / 261.63), near = Math.round(half);
    assert.ok(Math.abs(half - near) < 0.02 && chord.includes((near + 120) % 12), `${k}: ${hz} Hz`);
    assert.ok(at <= 0.5 && loud <= 1 && hz < 800, k);
  }
});
