// Reads a model (glb or obj) into one list of triangles, and can look at it from any side without a graphics card. For tools/planes.mjs. Needs ffmpeg for the pictures.
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
const KINDS = { 5120: [1, 'readInt8', 127], 5121: [1, 'readUInt8', 255], 5122: [2, 'readInt16LE', 32767], 5123: [2, 'readUInt16LE', 65535], 5125: [4, 'readUInt32LE', 1], 5126: [4, 'readFloatLE', 1] }, SIZES = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 };
export const ff = (args, input) => { const f = spawnSync('ffmpeg', ['-loglevel', 'error', '-y', '-threads', '2', ...args], { input, windowsHide: true, maxBuffer: 1e9 }); if (f.status) throw new Error(String(f.stderr).slice(0, 400)); return f.stdout; };
const mul = (a, b) => { const o = new Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3]; return o; };
const matrix = ({ matrix: m, translation: t = [0, 0, 0], rotation: [x, y, z, w] = [0, 0, 0, 1], scale: s = [1, 1, 1] }) => m ?? [(1 - 2 * (y * y + z * z)) * s[0], 2 * (x * y + z * w) * s[0], 2 * (x * z - y * w) * s[0], 0, 2 * (x * y - z * w) * s[1], (1 - 2 * (x * x + z * z)) * s[1], 2 * (y * z + x * w) * s[1], 0, 2 * (x * z + y * w) * s[2], 2 * (y * z - x * w) * s[2], (1 - 2 * (x * x + y * y)) * s[2], 0, ...t, 1];
/** { p: Float64Array 9 per triangle, uv: 6 per triangle, m: material of each, materials: [{ color, image: Buffer or null, name }] }. only: names of parts, of a glb where other things stand around it. */
export function load(file, only = null) { return /\.obj$/i.test(file) ? obj(file) : glb(file, only); }
function glb(file, only) {
  const b = readFileSync(file), long = b.readUInt32LE(12), j = JSON.parse(b.subarray(20, 20 + long)), bin = b.subarray(28 + long), P = [], U = [], M = [];
  const read = (i) => { const a = j.accessors[i], v = j.bufferViews[a.bufferView], [size, get, full] = KINDS[a.componentType], n = SIZES[a.type], step = v.byteStride ?? n * size, from = (v.byteOffset ?? 0) + (a.byteOffset ?? 0), all = new Float64Array(a.count * n); for (let k = 0; k < a.count; k++) for (let c = 0; c < n; c++) all[k * n + c] = bin[get](from + k * step + c * size) / (a.normalized ? full : 1); return all; };
  const image = (t) => { const s = t && j.textures[t.index].source; if (s === undefined || s === null) return null; const v = j.bufferViews[j.images[s].bufferView]; return bin.subarray(v.byteOffset ?? 0, (v.byteOffset ?? 0) + v.byteLength); };
  const materials = (j.materials ?? [{}]).map((m) => { const r = m.pbrMetallicRoughness ?? {}, s = m.extensions?.KHR_materials_pbrSpecularGlossiness; return { name: m.name ?? '', color: r.baseColorFactor ?? s?.diffuseFactor ?? [1, 1, 1, 1], image: image(r.baseColorTexture ?? s?.diffuseTexture), clear: m.alphaMode === 'BLEND' }; });
  const walk = (i, up, on) => {
    const n = j.nodes[i], w = mul(up, matrix(n)), is = on || only.test(n.name ?? '');
    if (is && n.mesh !== undefined) for (const q of j.meshes[n.mesh].primitives) {
      if ((q.mode ?? 4) !== 4) continue;
      const p = read(q.attributes.POSITION), uv = q.attributes.TEXCOORD_0 === undefined ? null : read(q.attributes.TEXCOORD_0), at = q.indices === undefined ? Float64Array.from({ length: p.length / 3 }, (_, k) => k) : read(q.indices);
      for (let k = 0; k + 2 < at.length; k += 3) { for (let c = 0; c < 3; c++) { const o = at[k + c], x = p[3 * o], y = p[3 * o + 1], z = p[3 * o + 2]; P.push(w[0] * x + w[4] * y + w[8] * z + w[12], w[1] * x + w[5] * y + w[9] * z + w[13], w[2] * x + w[6] * y + w[10] * z + w[14]); U.push(uv ? uv[2 * o] : 0, uv ? uv[2 * o + 1] : 0); } M.push(q.material ?? 0); }
    }
    for (const c of n.children ?? []) walk(c, w, is);
  };
  for (const i of j.scenes[j.scene ?? 0].nodes) walk(i, [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1], !only);
  return { p: Float64Array.from(P), uv: Float64Array.from(U), m: Uint16Array.from(M), materials };
}
function obj(file) {
  const V = [], T = [], P = [], U = [], M = [], materials = [], byName = new Map(), dir = dirname(file); let now = 0;
  const lib = (name) => { let m = null; for (const l of readFileSync(join(dir, name), 'utf8').split(/\r?\n/)) { const [k, ...r] = l.trim().split(/\s+/); if (k === 'newmtl') { m = { name: r.join(' '), color: [1, 1, 1, 1], image: null, clear: false }; byName.set(m.name, materials.push(m) - 1); } else if (m && k === 'Kd') m.color = [...r.map(Number), m.color[3]]; else if (m && k === 'd') { m.color[3] = Number(r[0]); m.clear = Number(r[0]) < 0.9; } else if (m && k === 'map_Kd') { const f = join(dir, r.join(' ')); if (existsSync(f)) m.image = readFileSync(f); } } };
  for (const l of readFileSync(file, 'utf8').split(/\r?\n/)) {
    if (l.startsWith('v ')) V.push(l.split(/\s+/).slice(1, 4).map(Number)); else if (l.startsWith('vt ')) T.push(l.split(/\s+/).slice(1, 3).map(Number)); else if (l.startsWith('usemtl ')) now = byName.get(l.slice(7).trim()) ?? 0; else if (l.startsWith('mtllib ')) lib(l.slice(7).trim());
    else if (l.startsWith('f ')) { const c = l.trim().split(/\s+/).slice(1).map((s) => s.split('/').map((n) => (n ? Number(n) : 0))); for (let i = 2; i < c.length; i++) { for (const [v, t] of [c[0], c[i - 1], c[i]]) { P.push(...V[v < 0 ? V.length + v : v - 1]); const u = t ? T[t < 0 ? T.length + t : t - 1] : [0, 0]; U.push(u[0], 1 - u[1]); } M.push(now); } }
  }
  return { p: Float64Array.from(P), uv: Float64Array.from(U), m: Uint16Array.from(M), materials };
}
/** Decodes the pictures: each { w, h, d: RGBA }. */
export function pictures(mesh, most = 1024) {
  const known = new Map();
  for (const m of mesh.materials) {
    if (!m.image) continue;
    const key = m.image.length + ':' + m.image.subarray(0, 4096).toString('base64').slice(0, 400) + m.image.subarray(-200).toString('base64');
    if (!known.has(key)) { const size = spawnSync('ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=width,height', '-of', 'csv=p=0', '-'], { input: m.image, windowsHide: true }).stdout.toString().trim().split(',').map(Number), k = Math.min(1, most / Math.max(...size)), w = Math.max(1, Math.round(size[0] * k)), h = Math.max(1, Math.round(size[1] * k)); known.set(key, { w, h, d: ff(['-i', '-', '-vf', `scale=${w}:${h}:flags=area`, '-frames:v', '1', '-f', 'rawvideo', '-pix_fmt', 'rgba', '-'], m.image) }); }
    m.pic = known.get(key);
  }
  return mesh;
}
const wrap = (v) => v - Math.floor(v);
export function colorAt({ color, pic }, u, v) { if (!pic) return [color[0] * 255, color[1] * 255, color[2] * 255, (color[3] ?? 1) * 255]; const o = 4 * (Math.min(pic.h - 1, Math.floor(wrap(v) * pic.h)) * pic.w + Math.min(pic.w - 1, Math.floor(wrap(u) * pic.w))); return [pic.d[o] * color[0], pic.d[o + 1] * color[1], pic.d[o + 2] * color[2], pic.d[o + 3] * (color[3] ?? 1)]; }
/** Looks at it from one side: right, up, eye are the three directions. Gives which triangle is in every dot, and a picture. */
export function look(mesh, right, up, eye, size = 500, draw = false, { wide = size, high = size, k: fixed = null, at = null, flat = false } = {}) {
  const { p, uv, m, materials, twin } = mesh, n = m.length, dot = (o, v) => p[o] * v[0] + p[o + 1] * v[1] + p[o + 2] * v[2], who = new Int32Array(wide * high).fill(-1), near = new Float32Array(wide * high).fill(-Infinity), rgb = draw ? Buffer.alloc(3 * wide * high, 60) : null;
  let far = 0; const mid = mesh.mid ?? [0, 0, 0], M = [right, up, eye].map((v) => mid[0] * v[0] + mid[1] * v[1] + mid[2] * v[2]);
  if (at) { M[0] = at[0]; M[1] = at[1]; }
  if (!fixed) for (let i = 0; i < p.length; i += 3) far = Math.max(far, Math.abs(dot(i, right) - M[0]), Math.abs(dot(i, up) - M[1]));
  const k = fixed ?? size / 2 / (far * 1.02), S = new Float64Array(9);
  for (let t = 0; t < n; t++) {
    for (let c = 0; c < 3; c++) { const o = 9 * t + 3 * c; S[3 * c] = (dot(o, right) - M[0]) * k + wide / 2; S[3 * c + 1] = high / 2 - (dot(o, up) - M[1]) * k; S[3 * c + 2] = dot(o, eye); }
    const [ax, ay, az, bx, by, bz, cx, cy, cz] = S, d = (bx - ax) * (cy - ay) - (cx - ax) * (by - ay); if (Math.abs(d) < 1e-9 || (twin?.[t] && d > 0)) continue; // of two skins on the same spot only the one that faces us
    for (let y = Math.max(0, Math.ceil(Math.min(ay, by, cy) - 0.5)); y <= Math.min(high - 1, Math.max(ay, by, cy) - 0.5); y++) for (let x = Math.max(0, Math.ceil(Math.min(ax, bx, cx) - 0.5)); x <= Math.min(wide - 1, Math.max(ax, bx, cx) - 0.5); x++) {
      const X = x + 0.5, Y = y + 0.5, u = ((X - ax) * (cy - ay) - (cx - ax) * (Y - ay)) / d, v = ((bx - ax) * (Y - ay) - (X - ax) * (by - ay)) / d; if (u < 0 || v < 0 || u + v > 1) continue;
      const z = az + u * (bz - az) + v * (cz - az), o = y * wide + x; if (z <= near[o]) continue;
      near[o] = z; who[o] = t;
      if (draw) { const q = 6 * t, w = 1 - u - v, c = colorAt(materials[m[t]], w * uv[q] + u * uv[q + 2] + v * uv[q + 4], w * uv[q + 1] + u * uv[q + 3] + v * uv[q + 5]), e1 = [0, 1, 2].map((i) => p[9 * t + 3 + i] - p[9 * t + i]), e2 = [0, 1, 2].map((i) => p[9 * t + 6 + i] - p[9 * t + i]), N = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]], l = Math.hypot(...N) || 1, s = flat ? 1 : 0.45 + 0.55 * Math.abs((N[0] * (eye[0] + 0.5 * up[0]) + N[1] * (eye[1] + 0.5 * up[1]) + N[2] * (eye[2] + 0.5 * up[2])) / l / 1.12); for (let i = 0; i < 3; i++) rgb[3 * o + i] = Math.min(255, c[i] * s); }
    }
  }
  return { who, near, rgb, size, wide, high, k, M };
}
export const box = (p) => { const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity]; for (let i = 0; i < p.length; i++) { const k = i % 3; if (p[i] < lo[k]) lo[k] = p[i]; if (p[i] > hi[k]) hi[k] = p[i]; } return { lo, hi }; };
export const png = (file, rgb, w, h) => ff(['-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', `${w}x${h}`, '-i', '-', '-frames:v', '1', file], rgb);

/** Marks the triangles that lie on top of each other, as the two sides of one skin. */
export function twins(mesh) { const { p, m } = mesh, { lo, hi } = box(p); const by = new Map(), k = 1 / (1e-5 * Math.max(...hi.map((v, i) => v - lo[i]))); for (let t = 0; t < m.length; t++) { const v = [0, 1, 2].map((c) => [0, 1, 2].map((i) => Math.round(p[9 * t + 3 * c + i] * k)).join()).sort().join(';'), a = by.get(v); if (a) a.push(t); else by.set(v, [t]); } mesh.twin = new Uint8Array(m.length); for (const a of by.values()) if (a.length > 1) for (const t of a) mesh.twin[t] = 1; return mesh; }
/** parts: name -> { position, normal, uv, index }. One file, small numbers. */
export function pack(file, parts, extras) {
  const views = [], accessors = [], meshes = [], nodes = [], bufs = []; let at = 0;
  const put = (buf, type, kind, count, more = {}) => { const b = Buffer.concat([buf, Buffer.alloc((4 - buf.length % 4) % 4)]); views.push({ buffer: 0, byteOffset: at, byteLength: buf.length, ...(type === 'SCALAR' ? {} : { byteStride: buf.length / count }) }); at += b.length; bufs.push(b); accessors.push({ bufferView: views.length - 1, componentType: kind, count, type, ...more }); return accessors.length - 1; };
  for (const [name, { position, normal, uv, index }] of Object.entries(parts)) {
    const n = position.length / 3, { lo, hi } = box(position), f = (v) => v.map(Math.fround), N = new Int8Array(4 * n);
    if (!n) continue;
    if (n > 65535) throw new Error(`${name}: too many corners`);
    normal.forEach((v, i) => { N[4 * Math.floor(i / 3) + i % 3] = Math.round(127 * v); });
    const a = { POSITION: put(Buffer.from(Float32Array.from(position).buffer), 'VEC3', 5126, n, { min: f(lo), max: f(hi) }), NORMAL: put(Buffer.from(N.buffer), 'VEC3', 5120, n, { normalized: true }), TEXCOORD_0: put(Buffer.from(Uint16Array.from(uv, (v) => Math.round(65535 * Math.max(0, Math.min(1, v)))).buffer), 'VEC2', 5123, n, { normalized: true }) };
    meshes.push({ name, primitives: [{ attributes: a, indices: put(Buffer.from(Uint16Array.from(index).buffer), 'SCALAR', 5123, index.length) }] });
    nodes.push({ mesh: meshes.length - 1, name });
  }
  let text = JSON.stringify({ asset: { version: '2.0' }, extensionsUsed: ['KHR_mesh_quantization'], extensionsRequired: ['KHR_mesh_quantization'], scene: 0, scenes: [{ nodes: nodes.map((_, i) => i) }], nodes, meshes, accessors, bufferViews: views, buffers: [{ byteLength: at }], extras });
  text += ' '.repeat((4 - Buffer.byteLength(text) % 4) % 4);
  const long = Buffer.byteLength(text), head = (...v) => { const h = Buffer.alloc(4 * v.length); v.forEach((x, i) => h.writeUInt32LE(x, 4 * i)); return h; };
  writeFileSync(file, Buffer.concat([head(0x46546c67, 2, 28 + long + at, long, 0x4e4f534a), Buffer.from(text), head(at, 0x004e4942), ...bufs]));
  return 28 + long + at;
}
