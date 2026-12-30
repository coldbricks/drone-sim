// node tools/cars.mjs model.glb pickup [quarter turns] : makes a vehicle ready for traffic, where there are hundreds at once (src/cars.js). It goes to web/cars as one file with four shapes: `near` with all there is, `less` for a bit farther
// away, both with the pictures goods.mjs made of the same model, and `far` and `dot` without any: every triangle has one color of its own, taken out of the picture. Its wheels know which axle they are on, so they can turn.
import { mkdirSync } from 'node:fs';
import { MeshoptSimplifier as Simple } from 'meshoptimizer';
import { boxesOf, fit } from './cut.js';
import { open, write } from './model.mjs';

const [file, what, turn = '0'] = process.argv.slice(2), boxes = boxesOf(what), m = await open(file, +turn, true), f = fit(m, boxes), size = 512, { color, rough } = m.pictures(size), linear = (v) => (v / 255) ** 2.2;
await Simple.ready;
if (what === 'trailer') { // its front wall is missing in the model
  const w = f.position.length / 3, z = 7.27, uv = f.uv, side = f.position.findIndex((v, i) => i % 3 === 0 && Math.abs(v) > 1.2 && f.position[i + 1] > 2 && f.position[i + 1] < 3.4) / 3 | 0;
  f.position = [...f.position, -1.28, 1.15, z, 1.28, 1.15, z, 1.28, 4.08, z, -1.28, 4.08, z]; f.normal = [...f.normal, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1]; f.uv = [...uv, ...Array(4).fill([uv[2 * side], uv[2 * side + 1]]).flat()]; f.index = [...f.index, w, w + 1, w + 2, w, w + 2, w + 3];
  f.shell = [...f.shell, -1, -1];
}
// the axles, from the front to the back, and which corner belongs to which
const round = boxes.map((b, i) => [b, i]).filter(([b]) => b.round && b.s[0] > 0.6 && b.p[1] < 1), axles = [...new Set(round.map(([b]) => b.p[2]))].sort((a, b) => b - a).map((z) => { const [b] = round.find(([q]) => q.p[2] === z); return { z, y: b.p[1], r: b.s[0] / 2 }; }), count = f.position.length / 3, wheel = new Float32Array(count);
f.shell.forEach((s, t) => { const i = f.wheels.get(s); if (i === undefined || !round.some(([, k]) => k === i)) return; for (let j = 0; j < 3; j++) wheel[f.index[3 * t + j]] = 1 + axles.findIndex((a) => a.z === boxes[i].p[2]); });

const position = Float32Array.from(f.position), index = Uint32Array.from(f.index), shape = (ix) => { // only the corners it still needs
  const known = new Map(), o = { position: [], normal: [], uv: [], wheel: [], index: [] };
  for (const v of ix) { if (!known.has(v)) { known.set(v, o.wheel.length); for (let k = 0; k < 3; k++) { o.position.push(position[3 * v + k]); o.normal.push(f.normal[3 * v + k]); } o.uv.push(f.uv[2 * v], f.uv[2 * v + 1]); o.wheel.push(wheel[v]); } o.index.push(known.get(v)); }
  return o;
};
const traits = new Float32Array(count * 6); // what has to stay the way it is as far as it can: which way it faces, its place in the picture, and what is a wheel
for (let i = 0; i < count; i++) traits.set([f.normal[3 * i], f.normal[3 * i + 1], f.normal[3 * i + 2], f.uv[2 * i] * 3, f.uv[2 * i + 1] * 3, wheel[i] ? 4 : 0], 6 * i);
const simple = (triangles, error, flags) => Simple.simplifyWithAttributes(index, position, 3, traits, 6, [0.4, 0.4, 0.4, 0.6, 0.6, 1], null, triangles * 3, error, flags)[0];

/** The same without a picture: what color, and how much of a dye it takes, is written into every triangle. */
function plain(ix) {
  const o = { position: [], normal: [], color: [], wheel: [] }, dot = (u, v) => { const x = Math.min(size - 1, Math.floor((u - Math.floor(u)) * size)), y = Math.min(size - 1, Math.floor((v - Math.floor(v)) * size)); return 3 * (y * size + x); };
  // the colors come from the fine model: from the spot on it that is closest to a spot on the simple one
  for (let t = 0; t < ix.length; t += 3) {
    const v = [ix[t], ix[t + 1], ix[t + 2]], sum = [0, 0, 0, 0];
    let n = 0;
    for (const [a, b, c] of [[1, 1, 1], [4, 1, 1], [1, 4, 1], [1, 1, 4], [2, 2, 1], [2, 1, 2], [1, 2, 2]]) {
      const w = [a, b, c].map((x) => x / (a + b + c)), p = [0, 1, 2].map((k) => w.reduce((s, x, i) => s + x * position[3 * v[i] + k], 0)), near = closest(p, [0, 1, 2].map((k) => w.reduce((s, x, i) => s + x * f.normal[3 * v[i] + k], 0)));
      const d = dot(...near), q = [linear(color[d]), linear(color[d + 1]), linear(color[d + 2])], y = rough[d] / 255;
      for (let k = 0; k < 3; k++) sum[k] += q[k]; sum[3] += y; n++;
    }
    const c = sum.map((x, k) => Math.round(255 * Math.min(1, k < 3 ? (x / n) ** (1 / 2.2) : x / n)));
    for (const i of v) { for (let k = 0; k < 3; k++) { o.position.push(position[3 * i + k]); o.normal.push(f.normal[3 * i + k]); } o.color.push(...c); o.wheel.push(wheel[i]); }
  }
  return o;
}
const cells = new Map(), cell = (p) => p.map((v) => Math.floor(v / 0.25)).join();
for (let t = 0; t < index.length; t += 3) for (const [a, b, c] of [[1, 1, 1], [4, 1, 1], [1, 4, 1], [1, 1, 4], [3, 3, 1], [3, 1, 3], [1, 3, 3]]) { const s = a + b + c, v = [index[t], index[t + 1], index[t + 2]], w = [a / s, b / s, c / s], mix = (A, n, k) => w.reduce((q, x, i) => q + x * A[n * v[i] + k], 0), p = [0, 1, 2].map((k) => mix(position, 3, k)), key = cell(p); (cells.get(key) ?? cells.set(key, []).get(key)).push([p, [0, 1, 2].map((k) => mix(f.normal, 3, k)), [mix(f.uv, 2, 0), mix(f.uv, 2, 1)]]); }
function closest(p, n) {
  let best = [0, 0], low = Infinity;
  const [x, y, z] = p.map((v) => Math.floor(v / 0.25));
  for (let r = 1; r < 4 && low === Infinity; r++) for (let i = -r; i <= r; i++) for (let j = -r; j <= r; j++) for (let k = -r; k <= r; k++) for (const [q, m1, uv] of cells.get(`${x + i},${y + j},${z + k}`) ?? []) { const d = (q[0] - p[0]) ** 2 + (q[1] - p[1]) ** 2 + (q[2] - p[2]) ** 2 + 0.03 * (1 - m1[0] * n[0] - m1[1] * n[1] - m1[2] * n[2]); if (d < low) { low = d; best = uv; } }
  return best;
}
// where its rear lamps are: what is red in the picture at its very end. [half the distance between them, how high, how far back]
const lamp = [0, 0, 0, 0], end = Math.min(...f.position.filter((_, i) => i % 3 === 2));
for (let t = 0; t < index.length; t += 3) {
  const v = [index[t], index[t + 1], index[t + 2]], p = v.map((i) => [0, 1, 2].map((k) => position[3 * i + k])), n = [0, 1, 2].map((k) => (p[1][(k + 1) % 3] - p[0][(k + 1) % 3]) * (p[2][(k + 2) % 3] - p[0][(k + 2) % 3]) - (p[1][(k + 2) % 3] - p[0][(k + 2) % 3]) * (p[2][(k + 1) % 3] - p[0][(k + 1) % 3])), area = Math.hypot(...n) / 2 * Math.max(0, -n[2] / (Math.hypot(...n) || 1));
  for (const [a, b, c] of [[4, 1, 1], [1, 4, 1], [1, 1, 4], [1, 1, 1], [3, 3, 1], [3, 1, 3], [1, 3, 3]]) { const s = a + b + c, mix = (g) => (g(0) * a + g(1) * b + g(2) * c) / s, q = [0, 1, 2].map((k) => mix((i) => p[i][k])), x = Math.min(size - 1, Math.floor(mix((i) => f.uv[2 * v[i]]) * size)), y = Math.min(size - 1, Math.floor(mix((i) => f.uv[2 * v[i] + 1]) * size)), d = 3 * (y * size + x), red = linear(color[d]) - 3 * Math.max(linear(color[d + 1]), linear(color[d + 2])); if (red > 0.04 && q[2] < end + 0.5 && Math.abs(q[0]) > 0.3) { lamp[0] += Math.abs(q[0]) * area; lamp[1] += q[1] * area; lamp[2] += q[2] * area; lamp[3] += area; } }
}
const back = lamp[3] ? lamp.slice(0, 3).map((v) => +(v / lamp[3]).toFixed(2)) : null;
const near = shape(index), less = shape(simple(2600, 0.02, ['Prune', 'Permissive'])), far = plain(simple(620, 0.06, ['Prune', 'Permissive'])), dots = plain(Simple.simplifySloppy(index, position, 3, null, 130 * 3, 0.2)[0]);
mkdirSync('web/cars', { recursive: true });
const kb = write(`web/cars/${what}.glb`, { near, less, far, dot: dots }, { gray: m.gray, axles, back });
console.log(`web/cars/${what}.glb: ${[near, less].map((o) => o.index.length / 3)}, ${[far, dots].map((o) => o.wheel.length / 3)} triangles, ${kb} KB, rear lamps ${back} (${(lamp[3] / 7).toFixed(3)} m2), axles ${axles.map((a) => `${a.z.toFixed(2)} (${a.r.toFixed(2)})`)}`);
