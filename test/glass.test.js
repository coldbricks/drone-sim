// The lines on the glass lie where the world says they do.
import test from 'node:test';
import assert from 'node:assert/strict';
globalThis.localStorage ??= { getItem: () => null, setItem() {} };
const { figures, rungs, toward } = await import('../src/glass.js');

const RAD = Math.PI / 180, near = (a, b, e, what = '') => assert.ok(Math.abs(a - b) < e, `${what} ${a} is not about ${b}`), high = (d) => Math.asin(d[1]) / RAD, way = (d) => (Math.atan2(d[0], -d[2]) / RAD + 360) % 360, unit = (d) => near(Math.hypot(...d), 1, 1e-9);
const LOOK = { way: 40 * RAD, up: -12 * RAD }, IT = { way: 40 * RAD, nose: -8 * RAD, bank: 0, vel: [0, 0, 0], look: LOOK, sees: 50, wide: 78 };

test('six to ten rungs in every zoom', () => { for (const sees of [4, 9, 17, 30, 50, 75]) { const n = sees / rungs(sees); assert.ok(n >= 3.5 && n <= 10, `${sees}: ${n}`); } });

test('only the +: four short lines around the middle of the picture', () => {
  const { lines, words } = figures({ ...IT, only: true });
  assert.equal(lines.length, 4);
  assert.equal(words.length, 0);
  const mid = lines.flatMap(([a, b]) => [a, b]).reduce((s, p) => s.map((v, i) => v + p[i] / 8), [0, 0, 0]);
  near(high(mid.map((v) => v / Math.hypot(...mid))), -12, 0.01); near(way(mid), 40, 0.01);
});

test('every direction is one, the horizon is level, the rungs are where they say', () => {
  const { lines, words } = figures(IT);
  for (const [a, b] of lines) { unit(a); unit(b); }
  assert.ok(lines.filter(([a, b]) => Math.abs(high(a)) < 1e-9 && Math.abs(high(b)) < 1e-9).length > 18, 'a long horizon');
  const rung = words.filter(([, , , t]) => t === '10'), up = rung.map(([d]) => high(d));
  assert.ok(up.some((h) => Math.abs(h - 10) < 0.6) && up.some((h) => Math.abs(h + 10) < 0.6), String(up));
  for (const [d] of rung) near(((way(d) - 40 + 540) % 360) - 180, 0, 13);
});

test('the headings are magnetic, like in every cockpit', () => {
  const at = (turn) => Object.fromEntries(figures({ ...IT, look: { way: 20 * RAD, up: 0 }, way: 60 * RAD, turn }).words.filter(([d]) => Math.abs(high(d)) < 1e-6).map(([d, , , t]) => [t, way(d)]));
  near((at(0).N + 1) % 360, 1, 0.01);
  near(at(-13).N, 347, 0.01, 'around Albany a compass points 13 degrees to the west:');
  near(at(-13)['03'], 17, 0.01);
});

test('the circle is where it flies to, the nose where it points, and it banks with the drone', () => {
  const circle = ({ lines }) => { const l = lines.filter(([, , t]) => t === 1.35).slice(6, 18).map(([a]) => a); return l.reduce((s, p) => s.map((v, i) => v + p[i] / l.length), [0, 0, 0]); };
  const v = [20 * Math.sin(50 * RAD), -3, -20 * Math.cos(50 * RAD)], c = circle(figures({ ...IT, vel: v })), l = Math.hypot(...c);
  near(way(c), 50, 0.05); near(high(c.map((x) => x / l)), Math.atan2(-3, 20) / RAD, 0.05);
  const nose = (bank) => figures({ ...IT, bank }).lines.filter(([, , t]) => t === 1.35).slice(0, 6), [level, right] = [nose(0), nose(30 * RAD)];
  near(high(level[0][0]), high(level[5][1]), 0.02);
  near(high(level[2][1]), -8, 0.01);
  assert.ok(high(right[5][1]) < high(right[0][0]) - 2, 'banked to the right the right wing is lower');
});

test('what points out of the picture stays at its edge, faintly', () => {
  const { lines } = figures({ ...IT, vel: [-20, 0, 20], nose: -80 * RAD }), all = lines.filter(([, , t]) => t === 1.35);
  assert.ok(all.length > 12 && all.every(([, , , faint]) => faint < 0.6));
  const mid = toward(LOOK.way, LOOK.up);
  for (const [a] of all) assert.ok(Math.acos(a[0] * mid[0] + a[1] * mid[1] + a[2] * mid[2]) / RAD < 25);
});

test('looking straight down, straight up, and in every zoom nothing breaks', () => {
  for (const up of [-90, -89, 0, 60]) for (const sees of [4, 30, 90]) for (const vel of [[0, 0, 0], [0, -9, 0], [3, 1, 2]]) {
    const { lines, words } = figures({ ...IT, look: { way: 1, up: up * RAD }, sees, wide: sees * 1.6, vel, gain: 40, slope: true });
    assert.ok(lines.length < 400 && lines.flat(2).every(Number.isFinite) && words.every(([d]) => d.every(Number.isFinite)), `${up} ${sees} ${lines.length}`);
  }
});
