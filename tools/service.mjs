// node tools/service.mjs pack.glb folder [name…] : takes the vehicles of a city's services out of "Generic civil service vehicles pack" (see web/goods/CREDITS.txt), one by one: garbage truck, fire engine, ambulance, city bus, police car, road service, tow
// truck, taxi and mail van. Each one is turned until its front looks toward +z and it stands on the ground at 0, loses what nobody sees from outside, and gets one picture for all of it: its paint, below that its lettering, its lamps and its windows.
// Writes folder/name.glb the way Tripo Studio does, for goods.mjs and cars.mjs. Needs ffmpeg.
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { box, ff, load, look, pictures } from './mesh.js';

const [file, folder, ...only] = process.argv.slice(2);
// its paint, and whether its front lies at the far end of the long axis as it comes out of the file
const ALL = { garbage: ['garbagetruck_tex', 1], firetruck: ['firetruck', -1], ambulance: ['ambulance', 1], citybus: ['citybus', -1], police: ['police_sedan', -1], service: ['cervicetruck_tex', -1], towtruck: ['towtruck', -1], taxi: ['taxi', 1], mail: ['postvan', 1] };
const SIZE = 2048, PAINT = 0.75, WORDS = [0, PAINT, 0.5, 0.25], LAMPS = [0.5, PAINT, 0.25, 0.25], GLASS = [0.8, 0.8, 0.15, 0.15], EDGE = 0.002; // where things are in the picture: x, y, how wide, how high
const g = pictures(load(file), 2048), raw = readFileSync(file), long = raw.readUInt32LE(12), j = JSON.parse(raw.subarray(20, 20 + long)), bin = raw.subarray(28 + long);
const image = (t) => { const v = j.bufferViews[j.images[j.textures[t.index].source].bufferView]; return bin.subarray(v.byteOffset ?? 0, (v.byteOffset ?? 0) + v.byteLength); };
const unit = (v) => { const l = Math.hypot(...v) || 1; return v.map((x) => x / l); }, cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], sub = (a, b) => a.map((v, i) => v - b[i]);

/** Triangles that stand close to each other belong to the same vehicle. */
function apart(cell = 0.6) {
  const n = g.m.length, up = Int32Array.from({ length: n }, (_, i) => i), top = (i) => { while (up[i] !== i) { up[i] = up[up[i]]; i = up[i]; } return i; }, cells = new Map(), out = new Map();
  for (let t = 0; t < n; t++) { const [x, z] = [0, 2].map((k) => Math.floor((g.p[9 * t + k] + g.p[9 * t + 3 + k] + g.p[9 * t + 6 + k]) / 3 / cell)), key = `${x},${z}`; (cells.get(key) ?? cells.set(key, []).get(key)).push(t); }
  for (const [key, list] of cells) { const [x, z] = key.split(',').map(Number); for (const t of list) up[top(t)] = top(list[0]); for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) { const o = cells.get(`${x + a},${z + b}`); if (o) up[top(o[0])] = top(list[0]); } }
  for (let t = 0; t < n; t++) { const k = top(t); (out.get(k) ?? out.set(k, []).get(k)).push(t); }
  return [...out.values()];
}
const kind = (name) => (/decal/i.test(name) ? 'words' : /optics/i.test(name) ? 'lamps' : /glass/i.test(name) ? 'glass' : 'paint');

function make(name, ts) {
  const [paint, ahead] = ALL[name], n = ts.length, p = new Float64Array(9 * n), uv = new Float64Array(6 * n), what = ts.map((t) => kind(g.materials[g.m[t]].name));
  ts.forEach((t, i) => { p.set(g.p.subarray(9 * t, 9 * t + 9), 9 * i); uv.set(g.uv.subarray(6 * t, 6 * t + 6), 6 * i); });
  let mx = 0, mz = 0, a = 0, b = 0, d = 0;
  for (let i = 0; i < p.length; i += 3) { mx += 3 * p[i] / p.length; mz += 3 * p[i + 2] / p.length; }
  for (let i = 0; i < p.length; i += 3) { const x = p[i] - mx, z = p[i + 2] - mz; a += x * x; b += x * z; d += z * z; }
  let way = Math.atan2(2 * b, a - d) / 2; // about; its sides tell exactly
  let sum = 0, turn = 0;
  for (let t = 0; t < n; t++) { const o = 9 * t, f = cross([0, 1, 2].map((k) => p[o + 3 + k] - p[o + k]), [0, 1, 2].map((k) => p[o + 6 + k] - p[o + k])), l = Math.hypot(...f), off = Math.atan2(f[2], f[0]) - way - Math.PI / 2, near = off - Math.PI * Math.round(off / Math.PI); if (l > 0.02 && Math.abs(f[1]) < 0.1 * l && Math.abs(near) < 0.1) { sum += l * near; turn += l; } }
  way += sum / (turn || 1);
  const c = Math.cos(way) * ahead, s = Math.sin(way) * ahead;
  for (let i = 0; i < p.length; i += 3) { const x = p[i] - mx, z = p[i + 2] - mz, u = x * c + z * s, v = -x * s + z * c; p[i] = -v; p[i + 2] = u; }
  const { lo, hi } = box(p), mid = [(lo[0] + hi[0]) / 2, lo[1], (lo[2] + hi[2]) / 2];
  for (let i = 0; i < p.length; i++) p[i] -= mid[i % 3];
  // what one sees from outside, from all around and a little from below
  const seen = new Uint8Array(n), shape = { p, uv, m: new Uint16Array(n), materials: [{ color: [1, 1, 1] }], twin: null };
  for (const up of [-0.35, 0.05, 0.5, 1.2]) for (let k = 0; k < 16; k++) { const eye = unit([Math.cos(k * Math.PI / 8 + up), up, Math.sin(k * Math.PI / 8 + up)]), right = unit(cross([0, 1, 0], eye)), l = look(shape, right, cross(eye, right), eye, 1100); for (const t of l.who) if (t >= 0) seen[t] = 1; }
  const keep = [...seen.keys()].filter((t) => seen[t]), corner = (t, k) => [p[9 * t + 3 * k], p[9 * t + 3 * k + 1], p[9 * t + 3 * k + 2]];
  // the picture: every color in its place
  const W = SIZE, out = { color: Buffer.alloc(3 * W * W, 40), lean: Buffer.alloc(3 * W * W, Buffer.from([128, 128, 255])), rough: Buffer.alloc(3 * W * W, Buffer.from([0, 120, 0])) }, H = Math.round(PAINT * W), m = j.materials.find((x) => x.name === paint), r = m.pbrMetallicRoughness;
  const lay = (to, src, [x, y, w, h], change = null) => { const X = Math.round(x * W), Y = Math.round(y * W), w1 = Math.round(w * W), h1 = Math.round(h * W), dots = ff(['-i', '-', '-vf', `scale=${w1}:${h1}:flags=area`, '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], src); if (change) change(dots); for (let q = 0; q < h1; q++) dots.copy(to, 3 * ((Y + q) * W + X), 3 * q * w1, 3 * (q + 1) * w1); };
  lay(out.color, image(r.baseColorTexture), [0, 0, 1, PAINT]);
  if (m.normalTexture) lay(out.lean, image(m.normalTexture), [0, 0, 1, PAINT]);
  if (r.metallicRoughnessTexture) lay(out.rough, image(r.metallicRoughnessTexture), [0, 0, 1, PAINT], (dots) => { for (let i = 0; i < dots.length; i += 3) { dots[i] = 0; dots[i + 1] = Math.max(60, dots[i + 1]); dots[i + 2] = Math.min(70, dots[i + 2]); } });
  const lamps = ts.map((t) => g.materials[g.m[t]]).find((x) => /optics/i.test(x.name)), words = ts.map((t) => g.materials[g.m[t]]).find((x) => /decal/i.test(x.name)), dotted = (pic, [x, y, w, h]) => { const X = Math.round(x * W), Y = Math.round(y * W), w1 = Math.round(w * W), h1 = Math.round(h * W); for (let v = 0; v < h1; v++) for (let u = 0; u < w1; u++) { const o = 4 * (Math.floor(v / h1 * pic.h) * pic.w + Math.floor(u / w1 * pic.w)), q = 3 * ((Y + v) * W + X + u); for (let i = 0; i < 3; i++) out.color[q + i] = pic.d[o + i]; } };
  if (lamps?.pic) dotted(lamps.pic, LAMPS);
  { const [x, y, w, h] = GLASS.map((v) => Math.round(v * W)); for (let v = 0; v < h; v++) for (let u = 0; u < w; u++) { const q = 3 * ((y + v) * W + x + u); out.color.set([17, 21, 25], q); out.rough.set([0, 14, 60], q); } }
  // the lettering, and under it the paint it is glued to
  if (words?.pic) {
    const [x0, y0, w0, h0] = WORDS.map((v) => Math.round(v * W)), { pic } = words, body = keep.filter((t) => what[t] === 'paint'), src = g.materials.find((x) => x.name === paint).pic, done = new Uint8Array(w0 * h0);
    for (const t of keep) if (what[t] === 'words') {
      const P = [0, 1, 2].map((k) => corner(t, k)), T = [0, 1, 2].map((k) => [uv[6 * t + 2 * k] * w0, uv[6 * t + 2 * k + 1] * h0]), N = unit(cross(sub(P[1], P[0]), sub(P[2], P[0]))), lo1 = [0, 1, 2].map((i) => Math.min(...P.map((q) => q[i])) - 0.06), hi1 = [0, 1, 2].map((i) => Math.max(...P.map((q) => q[i])) + 0.06);
      const near = body.filter((q) => [0, 1, 2].every((i) => { const l = [0, 1, 2].map((k) => p[9 * q + 3 * k + i]); return Math.min(...l) < hi1[i] && Math.max(...l) > lo1[i]; })).map((q) => { const [A, B, C] = [0, 1, 2].map((k) => corner(q, k)), e = sub(B, A), f = sub(C, A), h = cross(N, f), det = dot(e, h); return { q, A, e, f, h, det }; }).filter((q) => Math.abs(q.det) > 1e-9);
      const D = (T[1][0] - T[0][0]) * (T[2][1] - T[0][1]) - (T[2][0] - T[0][0]) * (T[1][1] - T[0][1]);
      if (Math.abs(D) < 1e-6) continue;
      for (let v = Math.max(0, Math.floor(Math.min(...T.map((q) => q[1])) - 1)); v <= Math.min(h0 - 1, Math.max(...T.map((q) => q[1])) + 1); v++) for (let u = Math.max(0, Math.floor(Math.min(...T.map((q) => q[0])) - 1)); u <= Math.min(w0 - 1, Math.max(...T.map((q) => q[0])) + 1); u++) {
        const X = u + 0.5 - T[0][0], Y = v + 0.5 - T[0][1], s1 = (X * (T[2][1] - T[0][1]) - (T[2][0] - T[0][0]) * Y) / D, t1 = ((T[1][0] - T[0][0]) * Y - X * (T[1][1] - T[0][1])) / D;
        if (s1 < -0.05 || t1 < -0.05 || s1 + t1 > 1.05 || done[v * w0 + u]) continue;
        const at = P[0].map((x, i) => x + s1 * (P[1][i] - x) + t1 * (P[2][i] - x));
        let best = 0.06, c1 = null;
        for (const { q, A, e, f, h, det } of near) { const w = sub(at, A), a1 = dot(w, h) / det; if (a1 < -0.001 || a1 > 1.001) continue; const k1 = cross(w, e), b1 = dot(N, k1) / det; if (b1 < -0.001 || a1 + b1 > 1.001) continue; const far = Math.abs(dot(f, k1) / det); if (far < best) { best = far; const tu = uv[6 * q] + a1 * (uv[6 * q + 2] - uv[6 * q]) + b1 * (uv[6 * q + 4] - uv[6 * q]), tv = uv[6 * q + 1] + a1 * (uv[6 * q + 3] - uv[6 * q + 1]) + b1 * (uv[6 * q + 5] - uv[6 * q + 1]), o = 4 * (Math.min(src.h - 1, Math.floor((tv - Math.floor(tv)) * src.h)) * src.w + Math.min(src.w - 1, Math.floor((tu - Math.floor(tu)) * src.w))); c1 = [src.d[o], src.d[o + 1], src.d[o + 2]]; } }
        const o = 4 * (Math.min(pic.h - 1, Math.floor((v + 0.5) / h0 * pic.h)) * pic.w + Math.min(pic.w - 1, Math.floor((u + 0.5) / w0 * pic.w))), k = pic.d[o + 3] / 255, q = 3 * ((y0 + v) * W + x0 + u);
        for (let i = 0; i < 3; i++) out.color[q + i] = Math.round(k * pic.d[o + i] + (1 - k) * (c1?.[i] ?? 128));
        done[v * w0 + u] = 1;
      }
    }
  }
  // corners: round where it is round
  const P = [], N = [], UV = [], index = [], known = new Map(), at = new Map(), key = (q) => q.map((v) => Math.round(v * 2e4)).join(), faces = new Map();
  for (const t of keep) { const q = [0, 1, 2].map((k) => corner(t, k)), f = cross(sub(q[1], q[0]), sub(q[2], q[0])); faces.set(t, f); if (what[t] !== 'words') for (const v of q) { const k = key(v); (at.get(k) ?? at.set(k, []).get(k)).push(f); } }
  for (const t of keep) {
    const f = faces.get(t), own = unit(f), [x, y, w, h] = what[t] === 'words' ? WORDS : what[t] === 'lamps' ? LAMPS : what[t] === 'glass' ? GLASS : [0, 0, 1, PAINT];
    if (!Math.hypot(...f)) continue;
    for (let k = 0; k < 3; k++) {
      const v = corner(t, k), q = key(v), normal = what[t] === 'words' ? own : unit((at.get(q) ?? [f]).filter((e) => dot(unit(e), own) > 0.75).reduce((sum1, e) => sum1.map((l, i) => l + e[i]), [0, 0, 0])), [tu, tv] = [0, 1].map((i) => { const l = uv[6 * t + 2 * k + i]; return Math.max(EDGE, Math.min(1 - EDGE, l < -0.01 || l > 1.01 ? l - Math.floor(l) : l)); }), to = what[t] === 'glass' ? [x + 0.5 * w, y + 0.5 * h] : [x + tu * w, y + tv * h], place = what[t] === 'words' ? v.map((l, i) => l + 0.004 * own[i]) : v, id = `${key(place)}|${key(normal)}|${key([...to, 0])}`;
      if (!known.has(id)) { known.set(id, P.length / 3); P.push(...place); N.push(...normal); UV.push(...to); }
      index.push(known.get(id));
    }
  }
  const png = (d) => ff(['-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', `${W}x${W}`, '-i', '-', '-frames:v', '1', '-c:v', 'png', '-f', 'image2pipe', '-'], d), bufs = [Float32Array.from(P), Float32Array.from(N), Float32Array.from(UV), Uint32Array.from(index)].map((q) => Buffer.from(q.buffer)).concat([out.color, out.lean, out.rough].map(png));
  let from = 0;
  const views = bufs.map((q) => { const v = { buffer: 0, byteOffset: from, byteLength: q.length }; from += q.length + (4 - q.length % 4) % 4; return v; }), b1 = box(P), json = { asset: { version: '2.0' }, scene: 0, scenes: [{ nodes: [0] }], nodes: [{ mesh: 0 }], meshes: [{ primitives: [{ attributes: { POSITION: 0, NORMAL: 1, TEXCOORD_0: 2 }, indices: 3, material: 0 }] }], accessors: [['VEC3', P.length / 3, 5126], ['VEC3', N.length / 3, 5126], ['VEC2', UV.length / 2, 5126], ['SCALAR', index.length, 5125]].map(([type, count, componentType], i) => ({ bufferView: i, type, count, componentType, ...(i ? {} : { min: b1.lo, max: b1.hi }) })), materials: [{ pbrMetallicRoughness: { baseColorTexture: { index: 0 }, metallicRoughnessTexture: { index: 2 } }, normalTexture: { index: 1 } }], textures: [0, 1, 2].map((source) => ({ source })), images: [4, 5, 6].map((bufferView) => ({ bufferView, mimeType: 'image/png' })), bufferViews: views, buffers: [{ byteLength: from }] };
  let text = JSON.stringify(json); text += ' '.repeat((4 - Buffer.byteLength(text) % 4) % 4);
  const head = (...v) => { const h = Buffer.alloc(4 * v.length); v.forEach((x, i) => h.writeUInt32LE(x, 4 * i)); return h; }, l = Buffer.byteLength(text);
  writeFileSync(join(folder, `${name}.glb`), Buffer.concat([head(0x46546c67, 2, 28 + l + from, l, 0x4e4f534a), Buffer.from(text), head(from, 0x004e4942), ...bufs.flatMap((q) => [q, Buffer.alloc((4 - q.length % 4) % 4)])]));
  return `${name}: ${n} triangles, ${keep.length} of them outside, ${hi.map((v, i) => (v - lo[i]).toFixed(2)).join(' x ')} m`;
}

const groups = apart().filter((l) => l.length > 300), names = groups.map((l) => new Set(l.map((t) => g.materials[g.m[t]].name)));
for (const name of only.length ? only : Object.keys(ALL)) console.log(make(name, groups[names.findIndex((s) => s.has(ALL[name][0]))]));
