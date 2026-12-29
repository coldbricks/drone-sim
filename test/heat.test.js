// The heat camera chooses what is black and what is white from what it sees, and the sky must not spoil that.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { PerspectiveCamera } from 'three';
import { Heat, heatUniforms, horizon } from '../src/heat.js';

Object.defineProperty(globalThis, 'localStorage', { value: { getItem: () => null, setItem: () => {} }, configurable: true });
const CHIP = { x: 640, y: 360 };
/** A field in a winter night with a dog on it, seen with the camera tilted so many degrees up and leaning to the side. off: how far the middle of the picture lies beside its center, like for one eye in a headset. */
function look(heat, tilt, { lean = 0, off = 0, dog = true } = {}) {
  const eye = new PerspectiveCamera(60, 16 / 9), px = new Float32Array(4 * 64 * 36);
  eye.rotation.set(tilt * Math.PI / 180, 0.7, lean * Math.PI / 180, 'YXZ');
  eye.updateMatrixWorld();
  eye.projectionMatrix.elements[8] = off;
  const line = horizon(eye), [a, b, c] = line;
  for (let j = 0; j < 36; j++) for (let i = 0; i < 64; i++) {
    const up = a * ((i + 0.5) / 32 - 1) + b * ((j + 0.5) / 18 - 1) + c, ground = -8.5 + ((i * 7 + j * 13) % 10) / 10, t = up > 0 ? Math.max(-45, -7 - 90 * up) : ground;
    px.set([t, dog && i === 30 && j === 5 ? 24 : t, t, 5], 4 * (j * 64 + i));
  }
  heat.read(px, CHIP, line);
  heat.tick(60);
  return [heat.span.x, heat.span.y];
}
const make = () => { const h = new Heat({ uniforms: heatUniforms() }); h.air = -6; h.switch(true); return h; };
const near = (a, b, by = 0.6) => a.every((v, i) => Math.abs(v - b[i]) < by);

test('however much sky there is: the ground stays dark, and what is warm stands out', () => {
  const heat = make(), down = look(heat, -60), gray = (t, [lo, hi]) => (t - lo) / (hi - lo);
  assert.ok(gray(-8, down) < 0.2 && gray(0, down) > 0.6, `${down}`);
  for (const tilt of [-30, -20, -10, 0, 10, 20]) assert.ok(near(look(heat, tilt), down), `${tilt} degrees: ${heat.span.toArray()} instead of ${down}`);
  for (const how of [{ lean: 40 }, { lean: -40 }, { off: -0.25 }, { off: 0.25 }]) assert.ok(near(look(heat, 0, how), down), `${JSON.stringify(how)}: ${heat.span.toArray()}`);
});

test('nothing but sky: it stays as it was, unless it has just been switched on', () => {
  const heat = make(), before = look(heat, -20);
  assert.ok(near(look(heat, 80), before, 1e-6));
  const fresh = make(), up = look(fresh, 80, { dog: false });
  assert.ok(up[0] < -16 && up[1] < 0, `${up}`);
});

test('the hottest spot is found where it is, sky or not', () => {
  const heat = make();
  look(heat, 0);
  assert.equal(heat.hottest.t, 24);
  assert.ok(Math.abs(heat.hottest.x - 0.477) < 0.02 && Math.abs(heat.hottest.y - 0.85) < 0.04, JSON.stringify(heat.hottest));
});
