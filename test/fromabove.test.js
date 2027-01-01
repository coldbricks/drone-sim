// The aerial photo of a square: one picture, or four that the server has put behind each other.
import assert from 'node:assert/strict';
import test from 'node:test';

const drawn = [];
globalThis.createImageBitmap = async (blob) => { const t = new TextDecoder().decode(await blob.arrayBuffer()), [name, w, h] = t.split(' '); return { name, width: Number(w), height: Number(h), close() { this.closed = true; this.width = this.height = 0; } }; };
globalThis.OffscreenCanvas = class { constructor(w, h) { Object.assign(this, { width: w, height: h }); } getContext() { return { canvas: this, drawImage: (p, x, y) => drawn.push([p.name, x, y, Boolean(p.closed)]) }; } transferToImageBitmap() { return { width: this.width, height: this.height }; } };
const { whole } = await import('../src/fromabove.js');

test('four parts become one picture, each in its corner', async () => {
  const parts = ['nw 30 40', 'ne 31 40', 'sw 30 42', 'se 31 42'].map((t) => new TextEncoder().encode(t)), head = new ArrayBuffer(20), d = new DataView(head);
  d.setUint32(0, 0x344a5047); parts.forEach((p, k) => d.setUint32(4 + 4 * k, p.length, true));
  const got = await whole(new Blob([head, ...parts]));
  assert.deepEqual([got.width, got.height], [61, 82]);
  assert.deepEqual(drawn, [['nw', 0, 0, false], ['ne', 30, 0, false], ['sw', 0, 40, false], ['se', 30, 40, false]]);
});

test('one that is kept from before is taken as it is', async () => {
  assert.equal((await whole(new Blob(['old 2700 3660, and the rest of it']))).name, 'old');
  assert.equal((await whole(new Blob(['tiny 1 1']))).name, 'tiny');
});
