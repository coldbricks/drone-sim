// Reads a model from Tripo Studio (one mesh, three pictures, packed with meshopt) and writes our own files. For goods.mjs and cars.mjs.
import { spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

const KINDS = { 5120: [1, 'readInt8', 127], 5121: [1, 'readUInt8', 255], 5122: [2, 'readInt16LE', 32767], 5123: [2, 'readUInt16LE', 65535], 5125: [4, 'readUInt32LE', 1], 5126: [4, 'readFloatLE', 1] }, SIZES = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 };
export const run = (args, input) => { const f = spawnSync('ffmpeg', ['-loglevel', 'error', '-y', ...args], { input, windowsHide: true, maxBuffer: 1e9 }); if (f.status) throw new Error(String(f.stderr)); return f.stdout; };
const step = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/** turn: so many quarter turns to the left until its front looks toward +z. painted: is it something with paint on it, like a car, so that only that takes a dye?
 *  Gives { position, normal, uv, index: plain numbers, gray: how bright the gray in its color picture is, pictures(size): { color, lean, rough }, three bytes per dot }. In the third one: green how rough, blue how much of a metal, red what takes a dye. */
export async function open(file, turn = 0, painted = false) {
  const b = readFileSync(file), long = b.readUInt32LE(12), j = JSON.parse(b.subarray(20, 20 + long)), bin = b.subarray(28 + long);
  await MeshoptDecoder.ready;
  const views = j.bufferViews.map((v) => {
    const x = v.extensions?.EXT_meshopt_compression;
    if (!x) return bin.subarray(v.byteOffset ?? 0, (v.byteOffset ?? 0) + v.byteLength);
    const t = new Uint8Array(x.count * x.byteStride);
    MeshoptDecoder.decodeGltfBuffer(t, x.count, x.byteStride, bin.subarray(x.byteOffset ?? 0, (x.byteOffset ?? 0) + x.byteLength), x.mode, x.filter);
    return Buffer.from(t.buffer);
  });
  const read = (i) => {
    const a = j.accessors[i], v = j.bufferViews[a.bufferView], d = views[a.bufferView], [size, get, full] = KINDS[a.componentType], n = SIZES[a.type], wide = v.extensions?.EXT_meshopt_compression?.byteStride ?? v.byteStride ?? n * size, all = new Float64Array(a.count * n);
    for (let k = 0; k < a.count; k++) for (let c = 0; c < n; c++) all[k * n + c] = d[get]((a.byteOffset ?? 0) + k * wide + c * size) / (a.normalized ? full : 1);
    return all;
  };
  if (j.meshes.length !== 1 || j.meshes[0].primitives.length !== 1) throw new Error('this one has more than one part');
  const { attributes: A, indices, material } = j.meshes[0].primitives[0], { scale = [1, 1, 1], translation = [0, 0, 0], rotation, matrix } = j.nodes.find((n) => n.mesh === 0), q = turn & 3;
  if (rotation || matrix) throw new Error('its node is turned');
  const spun = (a) => { const o = new Float32Array(a.length), c = [1, 0, -1, 0][q], s = [0, 1, 0, -1][q]; for (let i = 0; i < a.length; i += 3) { o[i] = a[i] * c + a[i + 2] * s; o[i + 1] = a[i + 1]; o[i + 2] = a[i + 2] * c - a[i] * s; } return o; };
  const m = j.materials[material], r = m.pbrMetallicRoughness, image = (t) => views[j.images[j.textures[t.index].source].bufferView];
  // how bright the gray in its color picture is, so that a dye comes out as bright as it is meant to be
  const small = r.baseColorTexture ? run(['-i', '-', '-vf', 'scale=128:128', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], image(r.baseColorTexture)) : Buffer.alloc(3, 128), grays = [];
  for (let i = 0; i < small.length; i += 3) { const c = [0, 1, 2].map((k) => (small[i + k] / 255) ** 2.2), most = Math.max(...c); if (most > 0.06 && (most - Math.min(...c)) / most < 0.3) grays.push((c[0] + c[1] + c[2]) / 3); }
  const gray = +(grays.sort((x, y) => x - y)[grays.length >> 1] ?? 0.33).toFixed(3);
  const pictures = (size) => {
    const dots = (t, flat) => (t ? run(['-i', '-', '-vf', `scale=${size}:${size}:flags=lanczos`, '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], image(t)) : Buffer.alloc(size * size * 3, Buffer.from(flat.map((v) => Math.round(255 * v)))));
    const color = dots(r.baseColorTexture, [0.5, 0.5, 0.5]), lean = dots(m.normalTexture, [0.5, 0.5, 1]), rough = Buffer.from(dots(r.metallicRoughnessTexture, [1, r.roughnessFactor ?? 1, r.metallicFactor ?? 1]));
    for (let i = 0; i < rough.length; i += 3) { // paint is a smooth metal and equally bright all over
      const c = [0, 1, 2].map((k) => (color[i + k] / 255) ** 2.2), most = Math.max(...c), takes = step(0.42, 0.22, (most - Math.min(...c)) / Math.max(most, 0.001)) * (painted ? step(0.14, 0.3, rough[i + 2] / 255) * step(0.2, 0.4, most / gray) * step(1.45, 1.2, most / gray) : 1);
      rough[i] = Math.round(255 * takes);
    }
    return { color, lean, rough };
  };
  return { position: spun(read(A.POSITION).map((v, i) => v * scale[i % 3] + translation[i % 3])), normal: spun(read(A.NORMAL)), uv: read(A.TEXCOORD_0), index: read(indices), gray, pictures };
}

const mul = (a, b) => { const o = new Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3]; return o; };
const matrix = ({ matrix: m, translation: t = [0, 0, 0], rotation: [x, y, z, w] = [0, 0, 0, 1], scale: s = [1, 1, 1] }) => m ?? [(1 - 2 * (y * y + z * z)) * s[0], 2 * (x * y + z * w) * s[0], 2 * (x * z - y * w) * s[0], 0, 2 * (x * y - z * w) * s[1], (1 - 2 * (x * x + z * z)) * s[1], 2 * (y * z + x * w) * s[1], 0, 2 * (x * z + y * w) * s[2], 2 * (y * z - x * w) * s[2], (1 - 2 * (x * x + y * y)) * s[2], 0, ...t, 1];
/** Some meshes out of a glb that holds many, as they stand in its scene. What has several pictures gets them side by side in one, `cells` by `cells` of them. Nothing in there is packed.
 *  Gives the same as open(); pictures(size, change): change(dots, size, which picture) may paint something else on each of them. */
export function parts(file, meshes) {
  const b = readFileSync(file), long = b.readUInt32LE(12), j = JSON.parse(b.subarray(20, 20 + long)), bin = b.subarray(28 + long), found = new Map(), position = [], normal = [], uv = [], index = [];
  const view = (i) => { const v = j.bufferViews[i]; return bin.subarray(v.byteOffset ?? 0, (v.byteOffset ?? 0) + v.byteLength); };
  const read = (i) => { const a = j.accessors[i], v = j.bufferViews[a.bufferView], d = view(a.bufferView), [size, get, full] = KINDS[a.componentType], n = SIZES[a.type], wide = v.byteStride ?? n * size, all = new Float64Array(a.count * n); for (let k = 0; k < a.count; k++) for (let c = 0; c < n; c++) all[k * n + c] = d[get]((a.byteOffset ?? 0) + k * wide + c * size) / (a.normalized ? full : 1); return all; };
  const walk = (i, up) => { const n = j.nodes[i], w = mul(up, matrix(n)); if (n.mesh !== undefined && meshes.includes(n.mesh)) found.set(n.mesh, w); for (const c of n.children ?? []) walk(c, w); };
  for (const i of j.scenes[j.scene ?? 0].nodes) walk(i, [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
  const all = meshes.flatMap((m) => { if (!found.has(m)) throw new Error(`${file} has no mesh ${m}`); return j.meshes[m].primitives.map((p) => ({ p, w: found.get(m) })); }), looks = [...new Set(all.map(({ p }) => p.material))], cells = Math.ceil(Math.sqrt(looks.length));
  for (const { p: { attributes: A, indices, material }, w } of all) {
    const from = position.length / 3, P = read(A.POSITION), N = read(A.NORMAL), T = read(A.TEXCOORD_0), k = looks.indexOf(material), cx = k % cells, cy = Math.floor(k / cells), in1 = (v) => 0.001 + 0.998 * Math.max(0, Math.min(1, v));
    for (let i = 0; i < P.length; i += 3) {
      const [x, y, z] = P.subarray(i, i + 3), [a, c, d] = N.subarray(i, i + 3), n = [0, 1, 2].map((q) => w[q] * a + w[4 + q] * c + w[8 + q] * d), l = Math.hypot(...n) || 1;
      position.push(...[0, 1, 2].map((q) => w[q] * x + w[4 + q] * y + w[8 + q] * z + w[12 + q]));
      normal.push(...n.map((v) => v / l));
      uv.push((cx + in1(T[i / 3 * 2])) / cells, (cy + in1(T[i / 3 * 2 + 1])) / cells);
    }
    for (const i of read(indices)) index.push(from + i);
  }
  const pictures = (size, change = (dots) => dots) => {
    const W = size * cells, out = { color: Buffer.alloc(3 * W * W, 90), lean: Buffer.alloc(3 * W * W, Buffer.from([128, 128, 255])), rough: Buffer.alloc(3 * W * W) };
    looks.forEach((i, k) => {
      const m = j.materials[i], r = m.pbrMetallicRoughness ?? {}, dots = (t, flat) => (t ? run(['-i', '-', '-vf', `scale=${size}:${size}:flags=lanczos`, '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], view(j.images[j.textures[t.index].source].bufferView)) : Buffer.alloc(3 * size * size, Buffer.from(flat.map((v) => Math.round(255 * v)))));
      const got = { color: change(dots(r.baseColorTexture, (r.baseColorFactor ?? [0.5, 0.5, 0.5]).slice(0, 3)), size, k), lean: dots(m.normalTexture, [0.5, 0.5, 1]), rough: dots(null, [0, 0.75 * (r.roughnessFactor ?? 1), Math.min(0.2, r.metallicFactor ?? 1)]) }; // there is paint on everything out there, no bare metal
      for (const [q, d] of Object.entries(got)) for (let y = 0; y < size; y++) d.copy(out[q], 3 * ((Math.floor(k / cells) * size + y) * W + (k % cells) * size), 3 * y * size, 3 * (y + 1) * size);
    });
    return out;
  };
  return { position, normal, uv, index, cells, pictures };
}

/** Writes the three pictures as name_c, name_n and name_m. */
export function show(name, { color, lean, rough }, size) { for (const [k, d, crf] of [['c', color, 24], ['n', lean, 20], ['m', rough, 24]]) if (d) run(['-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', `${size}x${size}`, '-i', '-', '-c:v', 'libaom-av1', '-still-picture', '1', '-crf', `${crf}`, '-cpu-used', '4', '-pix_fmt', 'yuv444p', `${name}_${k}.avif`], d); }

const NAMES = { position: 'POSITION', normal: 'NORMAL', uv: 'TEXCOORD_0', color: 'COLOR_0' };
/** Writes shapes into one file. shapes: { name: { position, normal, uv, index, anything else: one number per corner } }, extras: what else belongs to it. Returns its size in KB. */
export function write(file, shapes, extras = {}) {
  const parts = [], accessors = [], views = [], meshes = [];
  let at = 0;
  const put = (d, componentType, type, count, more = {}, stride = 0) => { const pad = (4 - d.length % 4) % 4; views.push({ buffer: 0, byteOffset: at, byteLength: d.length, ...(stride ? { byteStride: stride } : {}) }); parts.push(d, Buffer.alloc(pad)); at += d.length + pad; accessors.push({ bufferView: views.length - 1, componentType, type, count, ...more }); return accessors.length - 1; };
  for (const [name, o] of Object.entries(shapes)) {
    const count = o.position.length / 3, low = [Infinity, Infinity, Infinity], high = [-Infinity, -Infinity, -Infinity], attributes = {};
    if (count > 65535) throw new Error('that is too fine');
    o.position.forEach((v, i) => { const k = i % 3; low[k] = Math.min(low[k], Math.fround(v)); high[k] = Math.max(high[k], Math.fround(v)); });
    for (const [k, d] of Object.entries(o)) {
      if (k === 'index' || !d) continue;
      const key = NAMES[k] ?? `_${k.toUpperCase()}`;
      if (k === 'position') attributes[key] = put(Buffer.from(Float32Array.from(d).buffer), 5126, 'VEC3', count, { min: low, max: high });
      else if (k === 'normal') { const f = new Int8Array(4 * count); d.forEach((v, i) => { f[4 * Math.floor(i / 3) + i % 3] = Math.round(v * 127); }); attributes[key] = put(Buffer.from(f.buffer), 5120, 'VEC3', count, { normalized: true }, 4); }
      else if (k === 'uv') attributes[key] = put(Buffer.from(Uint16Array.from(d, (v) => Math.round(Math.max(0, Math.min(1, v)) * 65535)).buffer), 5123, 'VEC2', count, { normalized: true });
      else if (k === 'color') attributes[key] = put(Buffer.from(Uint8Array.from(d)), 5121, 'VEC4', count, { normalized: true });
      else attributes[key] = put(Buffer.from(Float32Array.from(d).buffer), 5126, 'SCALAR', count);
    }
    const indices = o.index && put(Buffer.from(Uint16Array.from(o.index).buffer), 5123, 'SCALAR', o.index.length);
    meshes.push({ name, primitives: [{ attributes, ...(o.index ? { indices } : {}), extras }] });
  }
  let text = JSON.stringify({ asset: { version: '2.0' }, extensionsUsed: ['KHR_mesh_quantization'], extensionsRequired: ['KHR_mesh_quantization'], scene: 0, scenes: [{ nodes: meshes.map((_, i) => i) }], nodes: meshes.map((m, mesh) => ({ mesh, name: m.name })), meshes, accessors, bufferViews: views, buffers: [{ byteLength: at }] });
  text += ' '.repeat((4 - Buffer.byteLength(text) % 4) % 4);
  const head = (...v) => { const h = Buffer.alloc(4 * v.length); v.forEach((x, i) => h.writeUInt32LE(x, 4 * i)); return h; }, body = Buffer.from(text);
  writeFileSync(file, Buffer.concat([head(0x46546c67, 2, 28 + body.length + at, body.length, 0x4e4f534a), body, head(at, 0x004e4942), ...parts]));
  return Math.round((28 + body.length + at) / 1024);
}
