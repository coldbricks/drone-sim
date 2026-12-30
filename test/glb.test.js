import assert from 'node:assert/strict';
import { test } from 'node:test';
import { loosen } from '../src/corners.js';
import { finish, open, tile } from '../src/glb.js';

/** A tile the way Google sends them: a roof of n by n squares, somewhere on Earth, with two photos if need be. */
function file({ n = 6, at = [1313823.13, 4299040.37, 4511049.94], more = {}, twice = false } = {}) {
  const position = [], uv = [], index = [], jpg = Uint8Array.of(255, 216, 255, 1, 2, 3, 255, 217);
  for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) { position.push(i, j, 0.2 * Math.sin(i)); uv.push(i / n, j / n); }
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const a = j * (n + 1) + i; index.push(a, a + 1, a + n + 1, a + 1, a + n + 2, a + n + 1); }
  const pad = (b) => Buffer.concat([b, Buffer.alloc((4 - b.length % 4) % 4)]), pieces = [Uint16Array.from(index), Float32Array.from(position), Float32Array.from(uv), jpg].map((a) => pad(Buffer.from(a.buffer, a.byteOffset, a.byteLength)));
  let from = 0;
  const views = pieces.map((p, i) => { const v = { buffer: 0, byteOffset: from, byteLength: i === 3 ? 8 : p.length }; from += p.length; return v; }), one = { attributes: { POSITION: 1, TEXCOORD_0: 2 }, indices: 0, material: 0, mode: 4 };
  const json = { extensionsRequired: ['KHR_materials_unlit'], asset: { copyright: 'Google;Somebody', version: '2.0' }, buffers: [{ byteLength: from }], bufferViews: views, images: [{ mimeType: 'image/jpeg', bufferView: 3 }], textures: [{ source: 0 }], materials: [{ pbrMetallicRoughness: { baseColorTexture: { index: 0 } } }],
    accessors: [{ bufferView: 0, componentType: 5123, count: index.length, type: 'SCALAR' }, { bufferView: 1, componentType: 5126, count: position.length / 3, type: 'VEC3' }, { bufferView: 2, componentType: 5126, count: uv.length / 2, type: 'VEC2' }],
    meshes: [{ primitives: twice ? [one, one] : [one] }], nodes: [{ matrix: [1, 0, 0, 0, 0, 0, -1, 0, 0, 1, 0, 0, ...at, 1], mesh: 0 }], ...more };
  const head = pad(Buffer.from(JSON.stringify(json).padEnd(Math.ceil(JSON.stringify(json).length / 4) * 4))), body = Buffer.concat(pieces), b = Buffer.alloc(28 + head.length + body.length);
  b.write('glTF', 0); b.writeUInt32LE(2, 4); b.writeUInt32LE(b.length, 8); b.writeUInt32LE(head.length, 12); b.write('JSON', 16); head.copy(b, 20); b.writeUInt32LE(body.length, 20 + head.length); b.write('BIN\0', 24 + head.length, 'latin1'); body.copy(b, 28 + head.length);
  return { buffer: b.buffer.slice(b.byteOffset, b.byteOffset + b.length), position, uv, index };
}

const UP = [1, 0, 0, 0, 0, 0, 1, 0, 0, -1, 0, 0, 0, 0, 0, 1];

test('reads what is in a tile', () => {
  const f = file({ twice: true }), t = open(f.buffer);
  assert.equal(t.copyright, 'Google;Somebody');
  assert.equal(t.parts.length, 2);
  assert.deepEqual([...t.parts[0].index], f.index);
  assert.deepEqual([...t.parts[1].position], [...Float32Array.from(f.position)]);
  assert.deepEqual([...t.parts[0].uv], [...Float32Array.from(f.uv)]);
  assert.deepEqual([...new Uint8Array(f.buffer, t.parts[0].photo.from, t.parts[0].photo.size)], [255, 216, 255, 1, 2, 3, 255, 217]);
});

test('leaves files it does not know to the big loader', () => {
  assert.equal(open(new ArrayBuffer(8)), null);
  assert.equal(open(new ArrayBuffer(64)), null);
  assert.equal(open(file({ more: { extensionsRequired: ['KHR_draco_mesh_compression'] } }).buffer), null);
  assert.equal(open(file({ more: { nodes: [{ children: [1] }, { mesh: 0 }] } }).buffer), null);
});

test('makes a finished tile of it: same triangles, same photo, and everything faces the way it should', async () => {
  const f = file(), t = await tile(f.buffer, { turn: UP, deep: 1 }, async (bytes, type) => `${type} ${bytes.length}`), [p] = t.parts, n = p.position.length / 3;
  assert.equal(p.photo, 'image/jpeg 8');
  assert.equal(p.index.length, f.index.length);
  assert.equal(p.packed.count, f.index.length);
  const { uv, facing } = loosen(p.packed, p.index, n);
  p.index.forEach((v, i) => {
    const w = f.index[i];
    for (let k = 0; k < 3; k++) assert.ok(Math.abs(p.position[3 * v + k] - f.position[3 * w + k]) < 1e-6);
    for (let k = 0; k < 2; k++) assert.ok(Math.abs(uv[2 * v + k] - f.uv[2 * w + k]) < 1e-4);
    assert.ok(facing[4 * v + 2] > 120, 'a flat roof faces its own way up');
  });
  const [x, y, z, r] = p.ball;
  for (let i = 0; i < n; i++) assert.ok(Math.hypot(p.position[3 * i] - x, p.position[3 * i + 1] - y, p.position[3 * i + 2] - z) <= r + 1e-6);
});

test('knows how high a tile reaches, whichever way is up in it', () => {
  const f = file(), p = Float32Array.from(f.position), uv = Float32Array.from(f.uv);
  for (const up of [[0, 0, 1], [0.6, 0, 0.8], [0, -1, 0]]) {
    const { ball, packed } = finish(p, uv, f.index, { up, deep: 1 }), over = [];
    for (let i = 0; i < p.length; i += 3) over.push((p[i] - ball[0]) * up[0] + (p[i + 1] - ball[1]) * up[1] + (p[i + 2] - ball[2]) * up[2]);
    assert.ok(Math.abs(packed.peak - Math.max(...over)) < 1e-4, `${up}`);
  }
});
