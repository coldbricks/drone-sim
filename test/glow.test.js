// The map of light at night: when it is drawn, what it lies around, and that it leaves the graphics card as it was.
import test from 'node:test';
import assert from 'node:assert/strict';
import { InstancedBufferGeometry, Mesh, Object3D, Vector3 } from 'three';
import { Glow, SIDE, SPAN } from '../src/glow.js';

/** A graphics card that only writes down what it is told. */
function card() {
  const state = { target: 'screen', color: [9, 0.5], log: [] };
  return { state, xr: { enabled: true }, autoClear: false, getRenderTarget: () => state.target, setRenderTarget: (t) => { state.target = t; }, getClearAlpha: () => state.color[1], getClearColor: (c) => c.set(state.color[0]), setClearColor: (c, a) => { state.color = [c?.getHex?.() ?? c, a]; }, render(scene) { state.log.push([state.target, this.xr.enabled, scene.children.filter((m) => m.visible).length]); } };
}
const shape = (n) => { const g = new InstancedBufferGeometry(); g.instanceCount = n; return new Mesh(g); };

test('by day, or when no lamp is on, nobody draws it and nobody looks it up', () => {
  const r = card(), glow = new Glow(r), box = glow.uniforms.glowBox.value;
  glow.add(shape(3), new Object3D());
  glow.draw(new Vector3(), 0); assert.equal(box.w, 0); assert.equal(r.state.log.length, 0);
  const none = new Glow(r); none.add(shape(0), new Object3D()); none.draw(new Vector3(), 1); assert.equal(none.uniforms.glowBox.value.w, 0);
});

test('at night it lies around the eye in whole dots, and everything is as before afterward', () => {
  const r = card(), glow = new Glow(r), group = new Object3D(), m = shape(3), box = glow.uniforms.glowBox.value, dot = 2 * SPAN / SIDE;
  group.matrixWorld.makeTranslation(7, 8, 9); glow.add(m, group);
  glow.draw(new Vector3(100.1, 31.4, -50.3), 1);
  assert.deepEqual(r.state.log, [[glow.target, false, 1]]);
  assert.equal(box.w, SPAN); assert.equal(box.y, 31);
  assert.ok(Math.abs(box.x / dot - Math.round(box.x / dot)) < 1e-6 && Math.abs(box.x - 100.1) <= dot);
  assert.equal(m.matrixWorld.elements[12], 7);
  assert.equal(r.state.target, 'screen'); assert.equal(r.xr.enabled, true); assert.equal(r.autoClear, false); assert.equal(r.state.color[1], 0.5);
  group.visible = false; glow.draw(new Vector3(), 1); assert.equal(box.w, 0, 'its lamps are switched off');
});
