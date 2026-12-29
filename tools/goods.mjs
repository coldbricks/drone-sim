// node tools/goods.mjs model.glb sofa [quarter turns] [512] : makes a model from Tripo Studio ready for the houses. It is turned until its front looks toward +z (so many quarter turns to the left), stretched until it fills
// the room its boxes in src/house.js fill, cut along them, and goes to web/goods as sofa.glb with three pictures: color, relief, and how rough and how much of a metal it is.
import { spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { PIECES } from '../src/kit.js';
import { boxesOf, cut } from './cut.js';

const [file, what, turn = '0', wide = '1024'] = process.argv.slice(2), out = `web/goods/${what}`, b = readFileSync(file), long = b.readUInt32LE(12), j = JSON.parse(b.subarray(20, 20 + long)), bin = b.subarray(28 + long);
await MeshoptDecoder.ready;
const views = j.bufferViews.map((v) => {
  const x = v.extensions?.EXT_meshopt_compression;
  if (!x) return bin.subarray(v.byteOffset ?? 0, (v.byteOffset ?? 0) + v.byteLength);
  const t = new Uint8Array(x.count * x.byteStride);
  MeshoptDecoder.decodeGltfBuffer(t, x.count, x.byteStride, bin.subarray(x.byteOffset ?? 0, (x.byteOffset ?? 0) + x.byteLength), x.mode, x.filter);
  return Buffer.from(t.buffer);
});
const KINDS = { 5120: [1, 'readInt8', 127], 5121: [1, 'readUInt8', 255], 5122: [2, 'readInt16LE', 32767], 5123: [2, 'readUInt16LE', 65535], 5125: [4, 'readUInt32LE', 1], 5126: [4, 'readFloatLE', 1] }, SIZES = { SCALAR: 1, VEC2: 2, VEC3: 3 };
const read = (i) => {
  const a = j.accessors[i], v = j.bufferViews[a.bufferView], d = views[a.bufferView], [size, get, full] = KINDS[a.componentType], n = SIZES[a.type], step = v.extensions?.EXT_meshopt_compression?.byteStride ?? v.byteStride ?? n * size, all = new Float64Array(a.count * n);
  for (let k = 0; k < a.count; k++) for (let c = 0; c < n; c++) all[k * n + c] = d[get]((a.byteOffset ?? 0) + k * step + c * size) / (a.normalized ? full : 1);
  return all;
};
if (j.meshes.length !== 1 || j.meshes[0].primitives.length !== 1) throw new Error('this one has more than one part');
const { attributes: A, indices, material } = j.meshes[0].primitives[0], node = j.nodes.find((n) => n.mesh === 0), index = read(indices), q = +turn & 3;
let p = read(A.POSITION), n = read(A.NORMAL);
const uv = read(A.TEXCOORD_0), { scale = [1, 1, 1], translation = [0, 0, 0], rotation, matrix } = node;
if (rotation || matrix) throw new Error('its node is turned');
p = p.map((v, i) => v * scale[i % 3] + translation[i % 3]);
const spun = (a) => { const o = new Float32Array(a.length), c = [1, 0, -1, 0][q], s = [0, 1, 0, -1][q]; for (let i = 0; i < a.length; i += 3) { o[i] = a[i] * c + a[i + 2] * s; o[i + 1] = a[i + 1]; o[i + 2] = a[i + 2] * c - a[i] * s; } return o; };
p = spun(p);
n = spun(n);
const o = cut({ position: p, normal: n, uv, index }, boxesOf(what)), count = o.part.length, low = [Infinity, Infinity, Infinity], high = [-Infinity, -Infinity, -Infinity];
o.position.forEach((v, i) => { const k = i % 3; low[k] = Math.min(low[k], Math.fround(v)); high[k] = Math.max(high[k], Math.fround(v)); });
if (count > 65535) throw new Error('that is too fine');
const facing = new Int8Array(4 * count); // four bytes for every corner
o.normal.forEach((v, i) => { facing[4 * Math.floor(i / 3) + i % 3] = Math.round(v * 127); });
const parts = [
  [Buffer.from(Float32Array.from(o.position).buffer), 5126, 'VEC3', count, { min: low, max: high }], [Buffer.from(facing.buffer), 5120, 'VEC3', count, { normalized: true }], [Buffer.from(Uint16Array.from(o.uv, (v) => Math.round(Math.max(0, Math.min(1, v)) * 65535)).buffer), 5123, 'VEC2', count, { normalized: true }],
  [Buffer.from(Float32Array.from(o.part).buffer), 5126, 'SCALAR', count], [Buffer.concat([Buffer.from(Uint16Array.from(o.index).buffer), Buffer.alloc(o.index.length % 2 * 2)]), 5123, 'SCALAR', o.index.length],
];
// how bright the gray in its color picture is, so that a dye comes out as bright as it is meant to be
const m = j.materials[material], r = m.pbrMetallicRoughness, image = (t) => views[j.images[j.textures[t.index].source].bufferView];
const small = r.baseColorTexture ? spawnSync('ffmpeg', ['-loglevel', 'error', '-i', '-', '-vf', 'scale=128:128', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], { input: image(r.baseColorTexture), windowsHide: true, maxBuffer: 1e9 }).stdout : Buffer.alloc(3, 128), grays = [];
for (let i = 0; i < small.length; i += 3) { const c = [0, 1, 2].map((k) => (small[i + k] / 255) ** 2.2), most = Math.max(...c); if (most > 0.06 && (most - Math.min(...c)) / most < 0.3) grays.push((c[0] + c[1] + c[2]) / 3); }
const gray = +(grays.sort((a, b) => a - b)[grays.length >> 1] ?? 0.33).toFixed(3);
let at = 0;
const doc = { asset: { version: '2.0' }, extensionsUsed: ['KHR_mesh_quantization'], extensionsRequired: ['KHR_mesh_quantization'], scene: 0, scenes: [{ nodes: [0] }], nodes: [{ mesh: 0, name: 'all' }], meshes: [{ primitives: [{ attributes: { POSITION: 0, NORMAL: 1, TEXCOORD_0: 2, _PART: 3 }, indices: 4, extras: { gray } }] }], accessors: parts.map(([, componentType, type, count, more], bufferView) => ({ bufferView, componentType, type, count, ...more })), bufferViews: parts.map(([d], i) => { const v = { buffer: 0, byteOffset: at, byteLength: d.length, ...(i === 1 ? { byteStride: 4 } : {}) }; at += d.length; return v; }), buffers: [{ byteLength: at }] };
let text = JSON.stringify(doc);
text += ' '.repeat((4 - text.length % 4) % 4);
const head = (...v) => { const h = Buffer.alloc(4 * v.length); v.forEach((x, i) => h.writeUInt32LE(x, 4 * i)); return h; };
writeFileSync(`${out}.glb`, Buffer.concat([head(0x46546c67, 2, 28 + text.length + at, text.length, 0x4e4f534a), Buffer.from(text), head(at, 0x004e4942), ...parts.map(([d]) => d)]));
// The third picture: green how rough, blue how much of a metal, as Tripo makes it, and red what takes a dye: of a car the paint, which is a smooth metal and equally bright all over, of the rest what is gray.
const run = (args, input) => { const f = spawnSync('ffmpeg', ['-loglevel', 'error', '-y', ...args], { input, windowsHide: true, maxBuffer: 1e9 }); if (f.status) throw new Error(String(f.stderr)); return f.stdout; }, size = +wide;
const pixels = (t, flat) => (t ? run(['-i', '-', '-vf', `scale=${size}:${size}:flags=lanczos`, '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], image(t)) : Buffer.alloc(size * size * 3, Buffer.from(flat.map((v) => Math.round(255 * v)))));
const color = pixels(r.baseColorTexture, [0.5, 0.5, 0.5]), lean = pixels(m.normalTexture, [0.5, 0.5, 1]), rough = Buffer.from(pixels(r.metallicRoughnessTexture, [1, r.roughnessFactor ?? 1, r.metallicFactor ?? 1]));
const step = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
for (let i = 0; i < rough.length; i += 3) { const c = [0, 1, 2].map((k) => (color[i + k] / 255) ** 2.2), most = Math.max(...c); rough[i] = Math.round(255 * step(0.42, 0.22, (most - Math.min(...c)) / Math.max(most, 0.001)) * (what === 'car' ? step(0.14, 0.3, rough[i + 2] / 255) * step(0.2, 0.4, most / gray) * step(1.45, 1.2, most / gray) : 1)); }
for (const [k, d, crf] of [['c', color, 24], ['n', lean, 20], ['m', rough, 24]]) run(['-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', `${size}x${size}`, '-i', '-', '-c:v', 'libaom-av1', '-still-picture', '1', '-crf', `${crf}`, '-cpu-used', '4', '-pix_fmt', 'yuv444p', `${out}_${k}.avif`], d);
console.log(`${out}.glb: ${index.length / 3} triangles became ${o.index.length / 3}, ${count} corners, ${Math.round((28 + text.length + at) / 1024)} KB, in ${new Set(o.part.map((v) => v % PIECES)).size} pieces`);
