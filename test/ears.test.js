import assert from 'node:assert/strict';
import { readFileSync, statSync } from 'node:fs';
import { test } from 'node:test';
globalThis.localStorage ??= { getItem: () => null, setItem() {} };
const { CHIMES, OURS, another } = await import('../src/ears.js');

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

test('forty explosions in a row: no two alike close to each other, and all of them get their turn', () => {
  const all = OURS.filter((n) => /^blast-/.test(n)).slice(0, 11), heard = [];
  let seed = 5;
  const luck = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let k = 0; k < 400; k++) { const n = another(all, heard, luck); assert.ok(n && !heard.slice(-6).includes(n), `${n} again after ${heard.slice(-6)}`); heard.push(n); }
  assert.equal(new Set(heard.slice(0, 40)).size, 11);
  assert.equal(another(['one'], ['one', 'one'], () => 0.999), 'one'); // better the same one again than none
  assert.equal(another([], []), undefined);
});

test('every sound of ours is there, and all of them together are quick to load', () => {
  const size = OURS.map((n) => statSync(`web/noises/${n}.mp3`).size);
  assert.ok(OURS.length === 31 && size.every((s) => s > 5000) && size.reduce((a, b) => a + b) < 2.6e6, `${size.reduce((a, b) => a + b)} bytes`);
});
