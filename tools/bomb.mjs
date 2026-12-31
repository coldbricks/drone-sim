// What a BOMB looks like while it falls: node tools/bomb.mjs folder, with low_poly_wwii_style_500lb_bomb.glb in it (see web/goods/CREDITS.txt). Writes web/goods/bomb.glb and bomb.avif.
// Its nose points along +z, and its body is one wide to each side of the middle, so it only has to be made as large as it is thick. Needs ffmpeg.
import { join } from 'node:path';
import { box, ff, load, pack, pictures } from './mesh.js';

const g = pictures(load(join(process.argv[2], 'low_poly_wwii_style_500lb_bomb.glb')), 1024), { lo, hi } = box(g.p), mid = lo.map((v, i) => (v + hi[i]) / 2), k = 2 / (hi[2] - lo[2]), n = g.m.length;
const P = [], N = [], UV = [], index = [], known = new Map(), faces = [], at = new Map();
const corner = (o) => [(g.p[o + 2] - mid[2]) * k, (g.p[o + 1] - mid[1]) * k, -(g.p[o] - mid[0]) * k], key = (p) => p.map((v) => Math.round(v * 1e4)).join();
for (let t = 0; t < n; t++) {
  const c = [0, 1, 2].map((i) => corner(9 * t + 3 * i)), [u, v] = [1, 2].map((i) => c[i].map((x, q) => x - c[0][q])), face = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]; // as long as it is large
  faces.push({ c, face });
  for (const p of c) { const q = key(p); at.set(q, [...at.get(q) ?? [], face]); }
}
const unit = (v) => { const l = Math.hypot(...v) || 1; return v.map((x) => x / l); };
faces.forEach(({ c, face }, t) => c.forEach((p, i) => {
  const own = unit(face), normal = unit(at.get(key(p)).filter((f) => unit(f).reduce((s, x, q) => s + x * own[q], 0) > 0.7).reduce((s, f) => s.map((x, q) => x + f[q]), [0, 0, 0])), uv = [0, 1].map((q) => { const x = g.uv[6 * t + 2 * i + q]; return x - Math.floor(x); }), id = `${key(p)}|${key(normal)}|${key([...uv, 0])}`; // the body is round, the fins are not
  if (!known.has(id)) { known.set(id, P.length / 3); P.push(...p); N.push(...normal); UV.push(...uv); }
  index.push(known.get(id));
}));
const size = pack('web/goods/bomb.glb', { bomb: { position: P, normal: N, uv: UV, index } }, {}), { pic } = g.materials.find((m) => m.pic);
ff(['-f', 'rawvideo', '-pix_fmt', 'rgba', '-s', `${pic.w}x${pic.h}`, '-i', '-', '-vf', 'scale=512:512:flags=area', '-c:v', 'libaom-av1', '-still-picture', '1', '-crf', '24', '-cpu-used', '5', '-pix_fmt', 'yuv444p', 'web/goods/bomb.avif'], pic.d);
console.log(`${n} triangles, ${P.length / 3} corners, ${Math.round(size / 1024)} KB, ${(k * (hi[0] - lo[0])).toFixed(2)} long`);
