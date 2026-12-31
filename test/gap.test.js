// The holes in Google's picture: only where something broke, and never where there is ground. They stay open wherever they are, however far apart.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Matrix4, Vector3 } from 'three';
import { Gap, REACH } from '../src/gap.js';

const SQUARE = [[-5, -5], [5, -5], [5, 5], [-5, 5]], put = (x, z) => SQUARE.map(([a, b]) => [a + x, b + z]), NY = 192;

/** A graphics card that only knows how to take pieces of one picture: what the real one has in its memory. */
function card(wide) {
  const size = [34 * wide, NY + 6, 34 * wide], have = new Uint8Array(size[0] * size[1] * size[2]), how = {}, names = ['ROW_LENGTH', 'IMAGE_HEIGHT', 'SKIP_PIXELS', 'SKIP_ROWS', 'SKIP_IMAGES', 'ALIGNMENT', 'FLIP_Y_WEBGL', 'PREMULTIPLY_ALPHA_WEBGL'], gl = Object.fromEntries(names.map((n) => [`UNPACK_${n}`, n]));
  let sent = 0;
  gl.texSubImage3D = (_, level, x, y, z, w, h, d, format, type, data) => {
    assert.ok(x >= 0 && y >= 0 && z >= 0 && x + w <= size[0] && y + h <= size[1] && z + d <= size[2] && how.ALIGNMENT === 1, 'inside of the picture');
    const row = how.ROW_LENGTH || w, high = how.IMAGE_HEIGHT || h;
    for (let c = 0; c < d; c++) for (let b = 0; b < h; b++) for (let a = 0; a < w; a++) { const o = a + how.SKIP_PIXELS + row * (b + how.SKIP_ROWS + high * (c + how.SKIP_IMAGES)); assert.ok(o < data.length); have[x + a + size[0] * (y + b + size[1] * (z + c))] = data[o]; }
    sent += w * h * d;
  };
  const texel = (x, y, z) => have[x + size[0] * (y + size[1] * z)], clamp = (v, n) => Math.max(0, Math.min(n - 1, v)), mix = (a, b, t) => a + (b - a) * t;
  const linear = (x, y, z) => { const [i, j, k] = [x, y, z].map((v) => Math.floor(v - 0.5)), [a, b, c] = [x - 0.5 - i, y - 0.5 - j, z - 0.5 - k], t = (p, q, r) => texel(clamp(i + p, size[0]), clamp(j + q, size[1]), clamp(k + r, size[2])); return mix(mix(mix(t(0, 0, 0), t(1, 0, 0), a), mix(t(0, 1, 0), t(1, 1, 0), a), b), mix(mix(t(0, 0, 1), t(1, 0, 1), a), mix(t(0, 1, 1), t(1, 1, 1), a), b), c); };
  return {
    renderer: { getContext: () => gl, initTexture() {}, properties: { get: () => ({ __webglTexture: 1 }) }, state: { activeTexture() {}, bindTexture() {}, pixelStorei: (k, v) => { how[k] = Number(v); } } },
    get sent() { return sent; },
    /** gapAt() in gap.js, line by line. */
    at(x, y, z) {
      const a = Math.floor(x / 32), b = Math.floor(z / 32), t = (l) => texel(a & 255, NY + l, b & 255);
      if (!t(0) || t(5) !== ((a >> 8) & 15) + 16 * ((b >> 8) & 15)) return 0;
      const up = (y - ((t(2) + 256 * t(3)) * 0.25 - 8000)) / (1 + t(4) / 16);
      if (up < 0 || up > NY) return 0;
      const s = t(0) - 1 + 255 * t(1), n = size[0] / 34;
      return linear(s % n * 34 + 1 + x - 32 * a, Math.max(0.5, Math.min(191.5, up)), Math.floor(s / n) * 34 + 1 + z - 32 * b);
    },
  };
}
const whole = (wide = 8) => { const c = card(wide), g = new Gap(c.renderer, null, wide); g.start(new Matrix4()); return Object.assign(g, { card: c }); };
const at = (g, x, y, z) => g.value(x, y, z);

test('opens a box, turned like the piece, and nothing next to it', () => {
  const g = whole();
  g.keep(SQUARE, 0.3, 3, () => 0.4);
  g.open(0, 5, 0, 3, 2, 0.6, Math.cos(0.5), Math.sin(0.5));
  assert.ok(g.used);
  assert.ok(at(g, 0.2, 5, 0.2) > 200);
  assert.equal(at(g, 0.2, 9, 0.2), 0);
  assert.equal(at(g, -4.5, 5, 4.5), 0);
});

test('what lies lower than the floor of a house stays, next to it what the ground says', () => {
  const g = whole();
  g.keep(SQUARE, 0.3, 3, (x) => (x > 5 ? 2.5 : 0.4));
  g.open(0, 0, 0, 9, 9, 9, 1, 0);
  assert.equal(at(g, 0.5, -1.5, 0.5), 0);
  assert.equal(at(g, 0.5, 1.5, 0.5), 255);
  assert.equal(at(g, 6.5, 1.2, 0.5), 0, 'the ground is higher there');
  assert.ok(at(g, 6.5, 4.5, 0.5) > 0);
  assert.equal(at(g, 12.5, 4.5, 0.5), 0, 'too far from the house');
});

test('whole columns open from where it was hit, the closest first', () => {
  const g = whole();
  g.keep(SQUARE, 0.3, 3, () => 0.4);
  const { list, far } = g.spread(g.columns(SQUARE, 3, 0.3, () => false, () => 0.4), 4, 4);
  assert.ok(far.every((d, i) => !i || d >= far[i - 1]) && list.length === 4 * far.length);
  const [x, z] = g.spot(list, 0);
  assert.ok(Math.hypot(x - 4, z - 4) < 1);
  g.column(list.slice(0, 4), 0, 12);
  assert.equal(at(g, x, 8, z), 255);
  assert.equal(at(g, -4.5, 8, -4.5), 0);
  g.clear();
  assert.equal(at(g, x, 8, z), 0);
  assert.equal(g.used, false);
});

test('the cells around round things: each once, with how far outside of the closest one it lies', () => {
  const g = whole(), cells = g.rounds([{ x: 3, z: 0, r: 2 }, { x: 6, z: 0, r: 2 }], 1.5), key = new Set(cells.map((c) => `${c.i},${c.k}`));
  assert.equal(key.size, cells.length);
  for (const c of cells) {
    const d = Math.min(...[3, 6].map((x) => Math.hypot(c.x - x, c.z)));
    assert.ok(Math.abs(c.far - Math.max(0, d - 2)) < 1e-9 && c.far < 1.5 && Math.abs(c.in - d / 2) < 1e-9);
    assert.deepEqual(g.spot([c.i, c.k, 0, 0], 0), [c.x, c.z]);
  }
  assert.ok(cells.some((c) => c.far > 0) && cells.length > 25);
});

test('a bush at the wall goes as a whole, one farther out stays, and what is ours stops a drone', () => {
  const g = whole(), bush = (x, z) => (Math.hypot(x - 7, z) < 1.8 || Math.hypot(x - 11, z - 4) < 1.2 ? 0.1 : null), list = g.columns(SQUARE, 3.4, 0.3, () => false, () => 0.8, () => true, bush);
  g.column(list, -4, 20);
  assert.ok(at(g, 8.4, 0.6, 0.5) === 255, 'also what reaches farther out than the rim');
  assert.equal(at(g, 11.4, 0.9, 4.5), 0, 'the other one');
  assert.equal(at(g, 7.5, 0.2, -4.5), 0, 'the lawn');
  assert.equal(at(g, 7.5, 5, -4.5), 255);
  const p = { x: 0.5, y: 5, z: 0.5 };
  assert.ok(g.at(p));
  g.firm([list], []);
  assert.ok(!g.at(p), 'our own house stands there');
  g.firm([list], [list]);
  assert.ok(g.at(p), 'but nothing where a tree was');
  g.clear();
  assert.ok(!g.used);
});

test('what broke miles away stays open, and nothing opens where it does not belong', () => {
  const g = whole(), spots = [[0, 0], [31.5, -0.5], [-900, 2200], [7000, -5000], [8192, 0], [-8192 * 1.5, 8192], [REACH - 200, 200 - REACH]];
  for (const [x, z] of spots) { g.keep(put(x, z), 0.3, 1, () => 0.4); g.open(x, 5, z, 2, 2, 2, 1, 0); }
  for (const [x, z] of spots) assert.ok(x === 8192 || g.at(new Vector3(x + 0.2, 5, z + 0.2)), `${x}, ${z}`);
  assert.ok(!g.at(new Vector3(8192.2, 5, 0.2)), 'exactly five miles from another one there is no place in the list');
  g.flush();
  for (const [x, z] of spots) if (x !== 8192) assert.equal(Math.round(g.card.at(x + 0.5, 5.2, z + 0.5)), 255, `on the card: ${x}, ${z}`);
  for (const [x, z] of [[8192.2, 0.2], [-8192.2, 0.2], [0.2, 8192.2], [16384.2, 0.2], [-900 + 8192, 2200], [400, 400]]) assert.equal(g.card.at(x, 5, z), 0, `whole: ${x}, ${z}`);
  assert.ok(g.holds(REACH - 100, 0, 90) && !g.holds(REACH, 0));
  const balls = g.balls(), inside = (x, y, z) => { for (let i = 0; i < balls.length; i += 4) if (Math.hypot(balls[i] - x, balls[i + 1] - y, balls[i + 2] - z) < balls[i + 3]) return true; return false; };
  assert.ok(balls.length <= 4 * 16, 'one for each place, or a few where it lies on the line');
  for (const [x, z] of spots) assert.equal(inside(x, 5, z), x !== 8192, `what is open there has to be looked at: ${x}, ${z}`);
  assert.ok(!inside(3000, 5, -3000) && !inside(-400, 5, 900), 'and nothing in between');
});

test('the card has just what is open: at the seams, after things closed again, and with a tower beside a shed', () => {
  const g = whole(), same = (label, box) => {
    g.flush();
    for (let n = 0; n < 6000; n++) { const [x, y, z] = [0, 1, 2].map((k) => box[k] + Math.random() * (box[k + 3] - box[k])), i = Math.floor(x) + 0.5, k = Math.floor(z) + 0.5, own = g.value(i, y, k); const p = g.page(i, k), v = p ? p.y0 + (Math.floor((y - p.y0) / p.step) + 0.5) * p.step : y; assert.equal(Math.round(g.card.at(i, v, k)), own, `${label}: ${i}, ${v}, ${k}`); }
  };
  const list = [];
  for (const [x, z, high] of [[30, 4, 9], [64, 64, 14], [95, 40, 310]]) { g.keep(put(x, z), 0.3, 3, () => 0.4); const l = g.columns(put(x, z), 3, 0.3, () => false, () => 0.4); list.push(l); g.column(l, -4, high); same(`${high} m`, [x - 12, -6, z - 12, x + 12, high + 6, z + 12]); }
  const before = g.card.sent;
  g.open(30, 5, 4, 0.5, 0.5, 0.5, 1, 0); g.flush();
  assert.equal(g.card.sent, before, 'what is open already is not sent again');
  g.shut(list[1]);
  same('closed', [50, -6, 50, 110, 30, 80]);
  assert.equal(g.card.at(64.5, 5, 64.5), 0);
  assert.ok(g.card.at(95.5, 250, 40.5) > 250 && g.card.at(30.5, 5, 4.5) > 250);
  for (let n = 0; n < 400; n++) { const z = Math.random() * 8, x = 31 + 2 * Math.random(); assert.ok(g.card.at(x, 5, z) > 250, `no seam between two pages: ${x}, ${z}`); }
  g.shut(list[0]); g.shut(list[2]); g.flush();
  assert.ok(!g.used && g.room === 64);
  for (let n = 0; n < 3000; n++) assert.equal(g.card.at(Math.random() * 128 - 16, Math.random() * 60, Math.random() * 128 - 16), 0);
});

test('a place that lies lower, or has taller houses, fits as well, and the holes keep their height', () => {
  const g = whole(), hole = (y0, y1, low = -1e5) => g.column(g.rounds([{ x: 10.5, z: 0.5, r: 1 }], 0.4).flatMap((c) => [c.i, c.k, 255, low]), y0, y1);
  hole(0, 12);
  assert.ok(g.page(10, 0).step === 1);
  hole(-70, -64);
  for (const [y, v] of [[6, 255], [14.5, 0], [-2.5, 0], [-67, 255], [-60, 0], [-73, 0]]) assert.equal(at(g, 10.5, y, 0.5), v, `${y}`);
  assert.equal(g.page(10, 0).step, 1, 'one meter fine as long as it fits');
  hole(280, 300);
  for (const [y, v] of [[6, 255], [16, 0], [-5, 0], [-67, 255], [290, 255], [270, 0]]) assert.equal(at(g, 10.5, y, 0.5), v, `${y}`);
  assert.ok(g.page(10, 0).step > 1.5);
});

test('all the holes, put away and back, are the same again', () => {
  const g = whole(), list = g.rounds([{ x: 3.5, z: -7.5, r: 2 }, { x: 5000, z: -40, r: 2 }], 0.4).flatMap((c) => [c.i, c.k, 255, -1]);
  assert.equal(g.copy(), null);
  g.column(list, -1, 6);
  const kept = g.copy(), here = () => [[3.5, 3, -7.5], [5000, 3, -40], [3.5, 8, -7.5]].map((p) => at(g, ...p));
  assert.deepEqual(here(), [255, 255, 0]);
  assert.ok(kept.length === 2 && kept.every((k) => k.data.length <= 34 * 34 * 9));
  g.close();
  assert.deepEqual(here(), [0, 0, 0]);
  g.flush();
  assert.equal(g.card.at(3.5, 3, -7.5), 0);
  assert.ok(g.fill(kept) && g.used);
  assert.deepEqual(here(), [255, 255, 0]);
  assert.equal(Math.round(g.card.at(5000, 3, -40)), 255);
  assert.ok(!g.fill(null) && !g.used);
});

test('without room for another page nothing breaks, and there is room again as soon as something closed', () => {
  const g = whole(), one = (n) => { const x = 32 * (n % 40) + 16, z = 32 * Math.floor(n / 40) + 16; return g.rounds([{ x, z, r: 1 }], 0.4).flatMap((c) => [c.i, c.k, 255, 0]); };
  for (let n = 0; n < 70; n++) g.column(one(n), 0, 8);
  assert.equal(g.room, 0);
  assert.ok(at(g, 16.5, 4, 16.5) === 255 && at(g, 32 * 25 + 16.5, 4, 48.5) === 0);
  g.shut(one(3));
  assert.equal(g.room, 1);
  g.column(one(65), 0, 8);
  g.flush();
  assert.equal(Math.round(g.card.at(32 * 25 + 16.5, 4, 48.5)), 255);
  assert.equal(g.card.at(32 * 3 + 16.5, 4, 16.5), 0);
});
