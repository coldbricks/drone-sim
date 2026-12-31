// How many tiles go into the big stack: what the graphics card says it can hold, and half of the usual when it has little memory.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as stack from '../src/onedraw.js';

const card = (layers, wide) => ({ MAX_ARRAY_TEXTURE_LAYERS: 1, MAX_TEXTURE_SIZE: 2, getParameter: (what) => (what === 1 ? layers : wide) });

test('no more than the card can hold, and less on a small one', () => {
  for (const [layers, wide, roomy, room] of [[2048, 16384, true, 1024], [2048, 16384, false, 512], [256, 4096, true, 256], [256, 4096, false, 256]]) { stack.fit(card(layers, wide), roomy); assert.equal(stack.ROOM, room); }
  stack.fit(card(2048, 16384));
  assert.equal(stack.ROOM, 1024, 'whoever imported it sees the new number');
});
