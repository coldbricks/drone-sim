// The corners of all map tiles live in one big picture instead of a normal buffer. When a tile arrives, only its own rows are written. With a buffer the browser hands
// the graphics card all of it again, 240 MB, for a change of three numbers: 10 milliseconds for every new tile (measured on the 5090).
export const ROW = 1024, HIGH = 8192; // corners per row, and rows

/** The corners of a tile, three per triangle, packed into four whole numbers each: where, which spot of the photo, which way it faces and how crumpled it is.
 *  low, step: how to get back from the whole numbers to meters. */
export function pack(position, uv, facing, index) {
  const low = [Infinity, Infinity, Infinity], high = [-Infinity, -Infinity, -Infinity], n = index.length, corners = new Uint32Array(4 * ROW * Math.max(1, Math.ceil(n / ROW))), bits = new Uint32Array(facing.buffer, facing.byteOffset, facing.length / 4);
  for (let i = 0; i < position.length; i++) { const v = position[i], k = i % 3; if (v < low[k]) low[k] = v; if (v > high[k]) high[k] = v; }
  const step = Math.max(high[0] - low[0], high[1] - low[1], high[2] - low[2], 1e-3) / 65535, whole = (v) => Math.max(0, Math.min(65535, Math.round(v * 65535)));
  for (let i = 0; i < n; i++) {
    const v = index[i], p = 3 * v, o = 4 * i;
    corners[o] = (Math.round((position[p] - low[0]) / step) | Math.round((position[p + 1] - low[1]) / step) << 16) >>> 0;
    corners[o + 1] = Math.round((position[p + 2] - low[2]) / step); // the upper half stays free for the number of its slot
    corners[o + 2] = (whole(uv[2 * v]) | whole(uv[2 * v + 1]) << 16) >>> 0;
    corners[o + 3] = bits[v];
  }
  return { corners, count: n, low, step };
}

/** Back again: photo spots and directions for a mesh of so many corners, for a tile that is drawn the usual way. */
export function loosen({ corners, count }, index, n) {
  const uv = new Float32Array(2 * n), facing = new Int8Array(4 * n), bits = new Uint32Array(facing.buffer);
  for (let i = 0; i < count; i++) { const v = index[i], b = corners[4 * i + 2]; uv[2 * v] = (b & 65535) / 65535; uv[2 * v + 1] = (b >>> 16) / 65535; bits[v] = corners[4 * i + 3]; }
  return { uv, facing };
}

/** Writes into every corner which slot it belongs to. */
export function mark({ corners, count }, slot) { for (let i = 1; i < 4 * count; i += 4) corners[i] = (corners[i] & 65535 | slot << 16) >>> 0; }

/** Which rows of the picture are free. */
export class Rows {
  constructor(n) { this.free = [[0, n]]; } // the first one and how many, in order
  /** The first of so many rows in a row, where the least is wasted, or -1. */
  take(n) {
    let best = -1;
    this.free.forEach(([, m], i) => { if (m >= n && (best < 0 || m < this.free[best][1])) best = i; });
    if (best < 0) return -1;
    const f = this.free[best], [at, m] = f;
    if (m === n) this.free.splice(best, 1); else { f[0] += n; f[1] -= n; }
    return at;
  }
  give(at, n) {
    const { free } = this;
    let i = free.findIndex((f) => f[0] > at);
    if (i < 0) i = free.length;
    free.splice(i, 0, [at, n]);
    if (free[i + 1]?.[0] === at + n) free[i][1] += free.splice(i + 1, 1)[0][1];
    if (i > 0 && free[i - 1][0] + free[i - 1][1] === at) free[i - 1][1] += free.splice(i, 1)[0][1];
  }
}

/** The same in the shader: corner number gl_VertexID, in the scene. */
export const CORNER = /* glsl */`
  uniform highp usampler2D batchingIdTexture; uniform highp sampler2D batchingTexture; // all corners, and where every tile stands: three rows of a matrix each
  uvec2 cornerRaw; // where it is in its tile, in the small steps of the tile: that stays the same wherever the tile stands
  int corner(out vec3 p, out vec2 at, out vec4 face) {
    uvec4 b = texelFetch(batchingIdTexture, ivec2(gl_VertexID & ${ROW - 1}, gl_VertexID >> ${Math.log2(ROW)}), 0); int id = int(b.y >> 16); cornerRaw = uvec2(b.x, b.y & 65535u);
    vec4 q = vec4(b.x & 65535u, b.x >> 16, b.y & 65535u, 1), x = texelFetch(batchingTexture, ivec2(0, id), 0), y = texelFetch(batchingTexture, ivec2(1, id), 0), z = texelFetch(batchingTexture, ivec2(2, id), 0);
    vec4 f = vec4(ivec4(b.w << 24, b.w << 16, b.w << 8, b.w) >> 24) / 127.;
    p = vec3(dot(x, q), dot(y, q), dot(z, q));
    at = vec2(b.z & 65535u, b.z >> 16) / 65535.;
    face = vec4(normalize(vec3(dot(x.xyz, f.xyz), dot(y.xyz, f.xyz), dot(z.xyz, f.xyz))), f.w);
    return id;
  }`;
