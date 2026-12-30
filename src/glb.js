// Reads one of Google's tiles: a .glb file with a photo and the triangles it lies on. Runs in a worker, so nothing of this ever holds up a picture.
import { pack } from './corners.js';
import { normals } from './normals.js';

const KINDS = { 5121: Uint8Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array }, SIZES = { SCALAR: 1, VEC2: 2, VEC3: 3 };
const A = 6378137 ** 2, B = 6356752.314245179 ** 2; // the Earth, to know where up is

/** What is in the file, or null when it is packed in a way this does not know: then the big loader has to do it. */
export function open(buffer) {
  const v = new DataView(buffer);
  if (buffer.byteLength < 28 || v.getUint32(0, true) !== 0x46546c67 || v.getUint32(4, true) !== 2 || v.getUint32(16, true) !== 0x4e4f534a) return null;
  const long = v.getUint32(12, true), bin = 28 + long, j = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 20, long)));
  if (j.extensionsRequired?.some((x) => x !== 'KHR_materials_unlit') || j.buffers?.length !== 1 || !j.nodes?.every((n) => n.mesh !== undefined && n.matrix && !n.children)) return null;
  const read = (i, type, kinds) => {
    const a = j.accessors[i], b = a && j.bufferViews[a.bufferView], Kind = KINDS[a?.componentType], size = SIZES[type];
    if (!b || a.type !== type || !kinds.includes(a.componentType) || a.sparse || (b.byteStride && b.byteStride !== size * Kind.BYTES_PER_ELEMENT)) return null;
    const from = bin + (b.byteOffset ?? 0) + (a.byteOffset ?? 0);
    return new Kind(buffer.slice(from, from + a.count * size * Kind.BYTES_PER_ELEMENT));
  };
  const parts = [];
  for (const { mesh, matrix } of j.nodes) for (const { attributes, indices, material, mode = 4 } of j.meshes[mesh].primitives) {
    const position = read(attributes.POSITION, 'VEC3', [5126]), uv = read(attributes.TEXCOORD_0, 'VEC2', [5126]), index = read(indices, 'SCALAR', [5121, 5123, 5125]), t = j.materials?.[material]?.pbrMetallicRoughness?.baseColorTexture;
    const image = t && !t.extensions && !t.texCoord ? j.images?.[j.textures[t.index].source] : null, b = j.bufferViews[image?.bufferView];
    if (!position || !uv || !index || mode !== 4 || !b) return null;
    parts.push({ matrix, position, uv, index, photo: { from: bin + (b.byteOffset ?? 0), size: b.byteLength, type: image.mimeType } });
  }
  return parts.length ? { copyright: j.asset?.copyright ?? '', parts } : null;
}

/** a times b, both 16 numbers, column by column. */
const times = (a, b) => Array.from({ length: 16 }, (_, i) => { const r = i % 4, c = i - r; return a[r] * b[c] + a[4 + r] * b[c + 1] + a[8 + r] * b[c + 2] + a[12 + r] * b[c + 3]; });

/** Makes of a mesh what is needed here: every corner knows which way it faces, everything is packed for the graphics card, and there is a ball around it.
 *  frame: from the mesh to Google's own frame, with the middle of the Earth at zero, or up: away from the ground, in the mesh. deep: how deep the skirts are. */
export function finish(position, uv, index, { frame = null, up = null, deep }) {
  const low = [Infinity, Infinity, Infinity], high = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < position.length; i++) { const v = position[i], k = i % 3; if (v < low[k]) low[k] = v; if (v > high[k]) high[k] = v; }
  const mid = low.map((v, k) => (v + high[k]) / 2);
  if (frame) {
    const at = [0, 1, 2].map((r) => frame[r] * mid[0] + frame[4 + r] * mid[1] + frame[8 + r] * mid[2] + frame[12 + r]), n = [at[0] / A, at[1] / A, at[2] / B];
    up = [0, 1, 2].map((c) => frame[4 * c] * n[0] + frame[4 * c + 1] * n[1] + frame[4 * c + 2] * n[2]);
    const l = Math.hypot(...up);
    up = up.map((v) => v / l);
  }
  const { from, normal, index: ix } = normals(position, index, { up, deep }), n = from.length, p = new Float32Array(n * 3), t = new Float32Array(n * 2);
  let far = 0, peak = -Infinity;
  for (let i = 0; i < n; i++) {
    const f = from[i], x = p[3 * i] = position[3 * f], y = p[3 * i + 1] = position[3 * f + 1], z = p[3 * i + 2] = position[3 * f + 2];
    t[2 * i] = uv[2 * f];
    t[2 * i + 1] = uv[2 * f + 1];
    far = Math.max(far, (x - mid[0]) ** 2 + (y - mid[1]) ** 2 + (z - mid[2]) ** 2);
    peak = Math.max(peak, (x - mid[0]) * up[0] + (y - mid[1]) * up[1] + (z - mid[2]) * up[2]);
  }
  return { position: p, index: n < 65536 ? Uint16Array.from(ix) : ix, ball: [...mid, Math.sqrt(far)], packed: { ...pack(p, t, normal, ix), peak } }; // peak: how far its highest spot is above the middle of that ball
}

/** The whole tile. turn: from the file to Google's own frame. picture(bytes, type): decodes a photo. Resolves to { copyright, parts } or null. */
export async function tile(buffer, { turn, deep }, picture) {
  const file = open(buffer);
  if (!file) return null;
  const photos = file.parts.map(({ photo: { from, size, type } }) => picture(new Uint8Array(buffer, from, size), type)); // these run elsewhere meanwhile
  const parts = file.parts.map(({ matrix, position, uv, index }) => ({ matrix, ...finish(position, uv, index, { frame: times(turn, matrix), deep }) }));
  (await Promise.all(photos)).forEach((photo, i) => { parts[i].photo = photo; });
  return { copyright: file.copyright, parts };
}
