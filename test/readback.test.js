// Pictures from the graphics card come back in strips: all of it, once, in the right place, and without a single question that makes everything wait.
import test from 'node:test';
import assert from 'node:assert/strict';
import { FloatType, HalfFloatType, RGBAFormat, RedFormat } from 'three';
import { asked, fetched, inHand, readback } from '../src/readback.js';

/** A graphics card on paper. late: how often it says "not yet" before a strip is there. */
function card({ late = 0, red = true, fail = false } = {}) {
  const log = { asked: 0, strips: [], open: 0, bound: [], most: 0 };
  let pack = null, bound = 'screen';
  const gl = {
    RED: 1, RGBA: 2, FLOAT: 3, HALF_FLOAT: 4, UNSIGNED_BYTE: 5, READ_FRAMEBUFFER: 6, PIXEL_PACK_BUFFER: 7, STREAM_READ: 8, SYNC_GPU_COMMANDS_COMPLETE: 9, SYNC_FLUSH_COMMANDS_BIT: 10, TIMEOUT_EXPIRED: 11, WAIT_FAILED: 12, IMPLEMENTATION_COLOR_READ_FORMAT: 13, IMPLEMENTATION_COLOR_READ_TYPE: 14,
    getParameter: (k) => { log.asked++; return k === 13 ? (red ? 1 : 2) : 3; },
    createBuffer: () => { log.open++; log.most = Math.max(log.most, log.open); return {}; }, deleteBuffer: () => { log.open--; }, bindBuffer: (_, b) => { pack = b; }, bufferData: (_, bytes) => { pack.bytes = bytes; },
    readPixels: (x, y, w, h, format) => { assert.equal(bound, 'its own'); const per = format === 1 ? 1 : 4; pack.data = Array.from({ length: w * h * per }, (_, i) => y * w * per + i); log.strips.push([y, h]); },
    fenceSync: () => ({ left: late }), deleteSync() {}, flush() {}, clientWaitSync: (s) => (fail ? 12 : s.left-- > 0 ? 11 : 0),
    getBufferSubData: (_, at, px, from, n) => { assert.equal(pack.data.length, n); px.set(pack.data, from); },
  };
  const renderer = { getContext: () => gl, properties: { get: () => ({ __webglFramebuffer: 'its own' }) }, state: { getBoundFramebuffer: () => bound, bindFramebuffer: (_, f) => { bound = f; log.bound.push(f); } }, readRenderTargetPixelsAsync: async () => 'the usual way' };
  return { renderer, log, now: () => bound };
}
const target = (width, height, format, type) => ({ width, height, texture: { format, type } });

test('a large map comes in strips, and every number is where it belongs', async () => {
  const c = card({ late: 2 }), n = 1500, px = await readback(c.renderer, target(n, n, RedFormat, FloatType), new Float32Array(n * n));
  assert.ok(c.log.strips.length >= 5, `${c.log.strips.length} strips`);
  assert.equal(c.log.strips.reduce((s, [, h]) => s + h, 0), n);
  for (const i of [0, 1, n, 777777, n * n - 1]) assert.equal(px[i], i);
  assert.ok(c.log.most <= 4 && c.log.open === 0, 'nothing is left behind');
  assert.equal(c.now(), 'screen', 'whatever was drawn to before is drawn to again');
});

test('with a headset on everything that was asked for before a picture is there after it, without one more question', async () => {
  const c = card({ late: 99 }), n = 1024, tick = () => new Promise(setImmediate);
  let px = null, other = null;
  inHand(true);
  readback(c.renderer, target(n, n, RedFormat, FloatType), new Float32Array(n * n)).then((all) => { px = all; });
  await tick();
  const first = asked();
  readback(c.renderer, target(8, 8, RedFormat, FloatType), new Float32Array(64)).then((all) => { other = all; }); // somebody else, while the card draws already
  await tick();
  fetched(first, 1000);
  await tick();
  assert.equal(px?.[n * n - 1], n * n - 1, 'all four strips at once');
  assert.equal(other, null, 'that one was asked for too late');
  assert.equal(c.log.strips.length, 5);
  fetched(asked(), 0);
  await tick();
  assert.equal(other?.[63], 63);
  assert.ok(c.log.open === 0 && c.now() === 'screen');
  inHand(false);
});

test('no time left: one strip in any case, and when the headset comes off the rest comes the other way', async () => {
  const c = card(), n = 1024;
  let px = null;
  inHand(true);
  const all = readback(c.renderer, target(n, n, RedFormat, FloatType), new Float32Array(n * n)).then((p) => { px = p; });
  await new Promise(setImmediate);
  fetched(asked(), -1);
  await new Promise(setImmediate);
  assert.equal(c.log.open, 3, 'one of four is there');
  assert.equal(px, null);
  inHand(false);
  await all;
  for (const i of [0, 262144, n * n - 1]) assert.equal(px[i], i);
  assert.equal(c.log.open, 0);
});

test('it asks the card only once what it can do', async () => {
  const c = card(), t = target(8, 8, RedFormat, FloatType);
  await readback(c.renderer, t, new Float32Array(64));
  await readback(c.renderer, t, new Float32Array(64));
  assert.equal(c.log.asked, 2);
  const px = await readback(c.renderer, target(8, 4, RGBAFormat, HalfFloatType), new Uint16Array(128));
  assert.equal(c.log.asked, 2, 'four numbers per dot are always there');
  assert.equal(px[127], 127);
});

test('a card without single numbers gets asked the usual way, and one that fails says so', async () => {
  assert.equal(await readback(card({ red: false }).renderer, target(8, 8, RedFormat, FloatType), new Float32Array(64)), 'the usual way');
  const c = card({ fail: true });
  await assert.rejects(readback(c.renderer, target(8, 8, RedFormat, FloatType), new Float32Array(64)), /nothing back/);
  assert.equal(c.log.open, 0);
});
