// The animals of ANIMAL RESCUE. Each one grows from a handful of round shapes that melt into one smooth skin, with bones in it, so it can walk, run, graze and lie down.
// Nothing is loaded. x right, y up, it looks along -z, in meters.
import { Bone, BufferAttribute, BufferGeometry, Color, Group, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, MeshStandardMaterial, PlaneGeometry, Quaternion, ShaderMaterial, Skeleton, SkinnedMesh, SphereGeometry, Vector3 } from 'three';

const RAD = Math.PI / 180, mix = (a, b, t) => a + (b - a) * t, step = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); }, blend = (a, b, t) => a.map((v, i) => mix(v, b[i], t));
const COAT = { body: 1, neck: 1.05, mane: 1.6, head: 0.3, muzzle: 0.1, ear: 0.32, leg: 0.42, foot: 0.12, tail: 1.15, udder: 0.05 }, LAYERS = 18; // how long the fur is where, and of how many layers it is made when one is close
const BODY = 0, NECK = 1, HEAD = 2, TAIL = 3; // then four legs: front left, front right, back left, back right, each with an upper and a lower half
const grain = (x, y, z) => { const h = (i, j, k) => { const s = Math.sin(i * 127.1 + j * 311.7 + k * 74.7) * 43758.5453; return s - Math.floor(s); }, f = [x, y, z].map(Math.floor), t = [x - f[0], y - f[1], z - f[2]].map((v) => v * v * (3 - 2 * v)), at = (a, b, c) => h(f[0] + a, f[1] + b, f[2] + c); return mix(mix(mix(at(0, 0, 0), at(1, 0, 0), t[0]), mix(at(0, 1, 0), at(1, 1, 0), t[0]), t[1]), mix(mix(at(0, 0, 1), at(1, 0, 1), t[0]), mix(at(0, 1, 1), at(1, 1, 1), t[0]), t[1]), t[2]); };

/** h: how high the back is, l: from the chest to the rump, r: how thick chest, belly and rump are, neck: how long, how steep (degrees), how thick, head: length and thickness of the skull, muzzle: the same, how far down it hangs,
 *  ear: length, thickness, how far they stand out, how steep; leg: thickness at the top and at the bottom; tail: how long, how steep, how thick at the root and the end, how it bends. fur: how much warmth gets through on the trunk, 0 to 1.
 *  hair: how long the fur is, in meters. paint(part, x, y, z, up, eye): the color of a spot. part: body, neck, head, muzzle, ear, leg, foot, tail or udder; x, y, z in body measures (h is 1), up: how much it faces the sky, -1 to 1,
 *  eye: how far it is from the nearer eye, in skulls. */
const WHITE = [0.6, 0.6, 0.58], dog = { h: 0.56, l: 0.48, r: [0.15, 0.122, 0.128], neck: [0.165, 54, 0.082], head: [0.075, 0.084], muzzle: [0.115, 0.041, 13], ear: [0.085, 0.038, 0.058, 80], leg: [0.064, 0.0225], tail: [0.42, 58, 0.036, 0.055, 175], fur: 0.3, hair: 0.026 };
export const SHAPES = {
  husky: { ...dog, iris: [0.09, 0.2, 0.32], eye: [0.35, 0.75, 1], paint: (part, x, y, z, up, eye) => { const dark = [0.075, 0.08, 0.088]; if (part === 'foot' || part === 'leg') return blend(WHITE, dark, step(0.55, 0.85, y)); if (part === 'muzzle') return blend(WHITE, dark, 0.7 * step(0.6, 0.95, up) * step(0.02, 0, Math.abs(x) - 0.012)); if (part === 'ear') return dark; if (part === 'head') return blend(WHITE, dark, step(0.02, 0.4, up + 0.5 * Math.max(0, 1 - Math.abs(x) * 26) - 0.12) * step(0.22, 0.42, eye)); return blend(WHITE, dark, step(-0.35, 0.25, up + 0.35 * (grain(x * 9, y * 9, z * 5) - 0.5))); } },
  retriever: { ...dog, h: 0.58, r: [0.155, 0.135, 0.13], neck: [0.16, 50, 0.08], head: [0.072, 0.09], ear: [0.1, 0.034, 0.105, -76], tail: [0.4, 14, 0.032, 0.052, 12], muzzle: [0.115, 0.05, 11], hair: 0.032, eye: [0.55, 1, 0.45], paint: (part, x, y, z, up, eye) => (part === 'ear' ? [0.24, 0.105, 0.03] : blend(blend([0.52, 0.34, 0.16], [0.36, 0.18, 0.058], step(-0.5, 0.5, up)), [0.44, 0.27, 0.12], part === 'muzzle' ? 0.7 : 0)) },
  coyote: { ...dog, h: 0.56, l: 0.52, r: [0.115, 0.1, 0.1], neck: [0.2, 45, 0.075], muzzle: [0.14, 0.034, 10], ear: [0.11, 0.034, 0.055, 80], leg: [0.05, 0.017], tail: [0.36, -48, 0.035, 0.044, -10], eye: [0.6, 1, 0.5], paint: (part, x, y, z, up) => (part === 'leg' || part === 'foot' ? [0.26, 0.17, 0.09] : blend([0.4, 0.34, 0.26], [0.17, 0.135, 0.1], step(-0.3, 0.35, up + 0.3 * (grain(x * 20, y * 20, z * 9) - 0.5)))) },
  fox: { ...dog, hair: 0.022, h: 0.38, l: 0.4, r: [0.085, 0.075, 0.08], neck: [0.13, 42, 0.056], head: [0.06, 0.056], muzzle: [0.1, 0.024, 10], ear: [0.09, 0.027, 0.042, 80], leg: [0.038, 0.012], tail: [0.4, -14, 0.03, 0.056, 8], eye: [0.55, 1, 0.45], paint: (part, x, y, z, up) => { const red = [0.4, 0.125, 0.03]; if (part === 'foot') return [0.025, 0.022, 0.02]; if (part === 'leg') return blend([0.025, 0.022, 0.02], red, step(0.45, 0.8, y)); if (part === 'ear') return [0.06, 0.03, 0.02]; if (part === 'tail') return blend(red, WHITE, step(1.65, 1.8, z)); return blend(WHITE, red, step(-0.62, -0.25, up)); } },
  cat: { ...dog, hair: 0.011, h: 0.25, l: 0.27, r: [0.06, 0.058, 0.062], neck: [0.075, 40, 0.044], head: [0.03, 0.05], muzzle: [0.03, 0.024, 8], ear: [0.045, 0.017, 0.03, 76], leg: [0.03, 0.0125], tail: [0.29, 25, 0.014, 0.0135, 110], eye: [0.5, 1, 0.35], fur: 0.4, paint: (part, x, y, z, up) => blend(blend([0.32, 0.29, 0.25], [0.15, 0.135, 0.115], step(-0.6, 0.1, up)), [0.03, 0.028, 0.025], 0.75 * step(0.25, 0.75, Math.sin((part === 'tail' ? 26 : 20) * z + 2.5 * grain(x * 6, y * 6, 0))) * step(-0.4, 0.2, up)) },
  raccoon: { ...dog, hair: 0.024, h: 0.28, l: 0.34, r: [0.085, 0.1, 0.11], neck: [0.08, 22, 0.06], head: [0.045, 0.058], muzzle: [0.06, 0.024, 6], ear: [0.035, 0.022, 0.044, 74], leg: [0.042, 0.016], tail: [0.27, -22, 0.034, 0.036, -4], eye: [0.65, 1, 0.5], fur: 0.28, paint: (part, x, y, z, up, eye) => { if (part === 'tail') return Math.sin(21 * z) > 0 ? [0.035, 0.033, 0.03] : [0.24, 0.22, 0.19]; if (part === 'head' || part === 'muzzle') return blend(blend([0.016, 0.016, 0.016], [0.42, 0.4, 0.37], step(0.5, 0.62, eye)), [0.17, 0.155, 0.135], step(0.85, 1.15, eye)); if (part === 'foot' || part === 'leg') return [0.05, 0.045, 0.04]; return blend([0.2, 0.18, 0.15], [0.115, 0.105, 0.09], step(-0.3, 0.4, up)); } },
  rabbit: { ...dog, side: 1, hair: 0.012, h: 0.17, l: 0.17, r: [0.05, 0.062, 0.075], neck: [0.05, 48, 0.036], head: [0.03, 0.036], muzzle: [0.028, 0.02, 16], ear: [0.095, 0.0135, 0.018, 68], leg: [0.03, 0.011], tail: [0.03, 30, 0.018, 0.022, 0], eye: [1, 0.55, 0.4], fur: 0.35, paint: (part, x, y, z, up) => (part === 'tail' ? WHITE : blend([0.42, 0.37, 0.3], [0.17, 0.12, 0.075], step(-0.55, 0, up))) },
  deer: { ...dog, side: 1, hair: 0.012, h: 0.92, l: 0.8, r: [0.185, 0.175, 0.165], neck: [0.46, 58, 0.085], head: [0.13, 0.078], muzzle: [0.17, 0.04, 26], ear: [0.17, 0.036, 0.1, 34], leg: [0.09, 0.021], tail: [0.17, -66, 0.032, 0.035, 0], eye: [0.85, 0.95, 1], fur: 0.36, paint: (part, x, y, z, up) => { const coat = [0.165, 0.115, 0.072]; if (part === 'tail') return blend(WHITE, coat, step(0, 0.5, up)); if (part === 'muzzle') return blend([0.35, 0.3, 0.24], coat, step(-0.3, 0.4, up)); return blend([0.45, 0.41, 0.35], coat, part === 'leg' || part === 'foot' ? 1 : step(-0.75, -0.35, up)); } },
  cow: { ...dog, side: 1, hair: 0.008, udder: 0.15, h: 1.32, l: 1.35, r: [0.34, 0.39, 0.33], neck: [0.4, 16, 0.18], head: [0.2, 0.15], muzzle: [0.27, 0.092, 38], ear: [0.19, 0.05, 0.2, 4], leg: [0.15, 0.052], tail: [0.85, -84, 0.032, 0.035, 0], eye: [0.75, 0.95, 1], fur: 0.55, paint: (part, x, y, z) => (part === 'foot' ? [0.05, 0.045, 0.04] : part === 'udder' ? [0.62, 0.34, 0.29] : part === 'muzzle' ? blend([0.3, 0.19, 0.17], [0.03, 0.028, 0.027], step(-0.95, -0.85, z)) : part === 'leg' ? WHITE : part === 'head' && Math.abs(x) < 0.028 ? WHITE : blend(WHITE, [0.022, 0.021, 0.02], step(-0.02, 0.02, grain(x * 2.6 + 9, y * 2.6, z * 2.4 + 4) - (part === 'head' || part === 'neck' ? 0.3 : 0.47)))) },
  horse: { ...dog, side: 1, hair: 0.007, h: 1.5, l: 1.25, r: [0.3, 0.31, 0.3], neck: [0.72, 46, 0.155], head: [0.27, 0.115], muzzle: [0.26, 0.068, 44], ear: [0.12, 0.028, 0.05, 82], leg: [0.15, 0.043], tail: [0.8, -76, 0.05, 0.075, 0], eye: [0.7, 0.9, 1], fur: 0.55, mane: true, paint: (part, x, y, z, up) => { const bay = [0.13, 0.05, 0.02], black = [0.018, 0.016, 0.015]; if (part === 'tail' || part === 'mane' || part === 'foot') return black; if (part === 'leg') return blend(black, bay, step(0.4, 0.7, y)); return part === 'muzzle' ? blend(bay, black, step(-1.05, -1.2, z)) : bay; } },
};
SHAPES.calf = { ...SHAPES.cow, udder: 0, h: 0.74, l: 0.62, r: [0.15, 0.155, 0.15], neck: [0.2, 36, 0.078], head: [0.09, 0.09], muzzle: [0.12, 0.052, 32], ear: [0.13, 0.034, 0.115, 4], leg: [0.082, 0.033], tail: [0.4, -80, 0.02, 0.022, 0] };

const eyeSize = (h) => 0.0148 * h ** 0.45; // small animals have large eyes

/** An eye: the pupil in the middle of the way it looks, the iris around it. */
function eyeball(r, to, iris = [0.03, 0.013, 0.005]) {
  const g = new SphereGeometry(r, 28, 20), p = g.attributes.position, c = new Float32Array(3 * p.count), l = r * Math.hypot(...to);
  for (let i = 0; i < p.count; i++) { const d = (p.getX(i) * to[0] + p.getY(i) * to[1] + p.getZ(i) * to[2]) / l, dark = Math.max(step(0.8, 0.86, d), 1 - step(0.42, 0.52, d)); iris.forEach((v, k) => { c[3 * i + k] = mix(v, 0.004, dark); }); }
  g.setAttribute('color', new BufferAttribute(c, 3));
  return g;
}

/** The round shapes a body is made of, and where its joints are. */
function parts({ h, l, r, neck, head, muzzle, ear, leg, tail, mane, udder, side }) {
  const out = [], put = (part, bone, a, b, ra, rb, warm) => out.push({ part, bone, a, b, ra, rb, warm }), z0 = -l / 2, z1 = l / 2, y = h - r[0] * 0.95, mid = h - r[1] * 1.02, w = 0.6 * r[0], at = (p, long, up, z = 1) => [p[0], p[1] + long * Math.sin(up * RAD), p[2] - z * long * Math.cos(up * RAD)];
  put('body', BODY, [0, y, z0], [0, mid, 0.05 * l], r[0], r[1], 0);
  put('body', BODY, [0, mid, 0.05 * l], [0, h - r[2] * 1.02, z1], r[1], r[2], 0);
  const n0 = [0, y + 0.4 * r[0], z0 - 0.35 * r[0]], n1 = at(n0, neck[0], neck[1]), s1 = at(n1, head[0], 4), m0 = at([s1[0], s1[1] - 0.24 * head[1], s1[2]], 0.45 * head[1], -muzzle[2] * 0.5), m1 = at(m0, muzzle[0], -muzzle[2]); // the muzzle sits lower than the skull, that makes a forehead
  put('neck', NECK, n0, n1, neck[2] * 1.35, neck[2], 0.1);
  if (mane) put('mane', NECK, [0, n0[1] + 0.75 * neck[2], n0[2] + 0.75 * neck[2]], [0, n1[1] + 0.7 * neck[2], n1[2] + 0.5 * neck[2]], 0.045, 0.04, -0.2);
  put('head', HEAD, n1, s1, head[1], head[1] * 0.92, 0.32);
  put('muzzle', HEAD, m0, m1, muzzle[1] * 1.25, muzzle[1], 0.42);
  if (udder) put('udder', BODY, [0, 0.52 * h, z1 - 1.1 * r[2]], [0, 0.5 * h, z1 - 0.75 * r[2]], udder, udder * 1.05, 0.4);
  for (const x of [-1, 1]) { const e0 = [x * ear[2] * 0.8, n1[1] + head[1] * (ear[3] > 0 ? 0.7 : 0.35), n1[2] + 0.1 * head[1]], c = Math.cos(ear[3] * RAD); put('ear', HEAD, e0, [e0[0] + x * ear[0] * c, e0[1] + ear[0] * Math.sin(ear[3] * RAD), e0[2] + 0.12 * ear[0]], ear[1], ear[1] * 0.35, 0.12); }
  const joints = [[0, y, 0], n0, n1, [0, h - 0.5 * r[2], z1 + 0.6 * r[2]]];
  for (const [front, x] of [[1, -1], [1, 1], [0, -1], [0, 1]]) {
    const bone = 4 + 2 * ((front ? 0 : 2) + (x > 0 ? 1 : 0)), top = [x * w, front ? y - 0.2 * r[0] : h - r[2] * 1.15, front ? z0 + 0.12 * r[0] : z1 - 0.1 * r[2]], knee = [x * w, h * (front ? 0.45 : 0.44), front ? z0 + 0.28 * r[0] : z1 - 0.55 * r[2]], hock = [x * w, h * 0.27, front ? z0 + 0.1 * r[0] : z1 + 0.42 * r[2]], foot = [x * w, leg[1] * 1.1, front ? z0 + 0.02 * r[0] : z1 + 0.2 * r[2]];
    put('leg', bone, top, knee, leg[0] * (front ? 0.95 : 1.3), leg[0] * 0.55, 0.05);
    put('leg', bone + 1, knee, hock, leg[0] * 0.5, leg[1] * 1.15, 0.08);
    put('leg', bone + 1, hock, foot, leg[1] * 1.12, leg[1], 0.12);
    put('foot', bone + 1, foot, [foot[0], foot[1], foot[2] - 1.5 * leg[1]], leg[1] * 1.12, leg[1] * 1.05, 0.12);
    joints[bone] = top;
    joints[bone + 1] = knee;
  }
  for (let i = 0, a = joints[TAIL]; i < 6; i++) { const b = at(a, tail[0] / 6, tail[1] + tail[4] * (i / 5) ** 1.3, -1), thick = (s) => mix(tail[2], tail[3], Math.min(1, 2 * s)) * (s > 0.7 ? mix(1, 0.45, (s - 0.7) / 0.3) : 1); put('tail', TAIL, a, b, thick(i / 6), thick((i + 1) / 6), -0.12); a = b; }
  return { list: out, joints, skull: s1, eyes: [-1, 1].map((x) => (side ? [x * head[1] * 0.92, s1[1] + 0.3 * head[1], s1[2] - 0.28 * head[1]] : [x * head[1] * 0.45, s1[1] + 0.34 * head[1], s1[2] - 0.8 * head[1]])), /* who hunts looks ahead, who is hunted to the sides */ nose: [0, m1[1] + 0.42 * muzzle[1], m1[2] - 0.72 * muzzle[1]] };
}

/** The skin around the shapes: a surface through a grid (surface nets: one corner per cell that it passes through). */
export function grow(kind) {
  const shape = SHAPES[kind], { h } = shape, { list, joints, eyes, skull, nose } = parts(shape), k = 0.022 * h, cell = Math.max(0.0055, h / 62), lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (const { a, b, ra, rb } of list) for (let c = 0; c < 3; c++) { lo[c] = Math.min(lo[c], a[c] - ra - 2 * cell, b[c] - rb - 2 * cell); hi[c] = Math.max(hi[c], a[c] + ra + 2 * cell, b[c] + rb + 2 * cell); }
  for (const p of list) { p.ab = [0, 1, 2].map((c) => p.b[c] - p.a[c]); p.ll = p.ab.reduce((s, v) => s + v * v, 0) || 1; }
  const away = (p, x, y, z) => { const u = x - p.a[0], v = y - p.a[1], w = z - p.a[2], t = Math.max(0, Math.min(1, (u * p.ab[0] + v * p.ab[1] + w * p.ab[2]) / p.ll)); return Math.hypot(u - t * p.ab[0], v - t * p.ab[1], w - t * p.ab[2]) - (p.ra + (p.rb - p.ra) * t); };
  const f = (x, y, z) => { let s = 0; for (const p of list) { const d = away(p, x, y, z); if (d < 9 * k) s += Math.exp(-d / k); } return s > 0 ? -k * Math.log(s) : 9 * k; };
  for (const p of eyes) { // they sit in the skin, not under it
    const d = p.map((v, c) => v - skull[c]), l = Math.hypot(...d), at = (t) => d.map((v, c) => skull[c] + v / l * t);
    let a = 0, b = 3 * l;
    for (let i = 0; i < 24; i++) { const t = (a + b) / 2; if (f(...at(t)) < 0) a = t; else b = t; }
    at(a - 0.38 * eyeSize(h)).forEach((v, c) => { p[c] = v; });
  }
  const n = lo.map((v, c) => Math.ceil((hi[c] - v) / cell) + 1), [nx, ny, nz] = n, V = new Float32Array(nx * ny * nz), id = new Int32Array(nx * ny * nz).fill(-1), at = (i, j, l) => i + nx * (j + ny * l), position = [], index = [];
  for (let l = 0; l < nz; l++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) V[at(i, j, l)] = f(lo[0] + i * cell, lo[1] + j * cell, lo[2] + l * cell);
  const EDGES = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];
  for (let l = 0; l < nz - 1; l++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    const v = [0, 1, 2, 3, 4, 5, 6, 7].map((c) => V[at(i + (c & 1), j + ((c >> 1) & 1), l + (c >> 2))]), inside = v.filter((x) => x < 0).length;
    if (!inside || inside === 8) continue;
    let sx = 0, sy = 0, sz = 0, m = 0;
    for (const [a, b] of EDGES) if ((v[a] < 0) !== (v[b] < 0)) { const t = v[a] / (v[a] - v[b]); sx += mix(a & 1, b & 1, t); sy += mix((a >> 1) & 1, (b >> 1) & 1, t); sz += mix(a >> 2, b >> 2, t); m++; }
    id[at(i, j, l)] = position.length / 3;
    position.push(lo[0] + (i + sx / m) * cell, lo[1] + (j + sy / m) * cell, lo[2] + (l + sz / m) * cell);
  }
  for (let l = 1; l < nz - 1; l++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const a = V[at(i, j, l)] < 0;
    for (const [b, q] of [[V[at(i + 1, j, l)] < 0, [at(i, j - 1, l - 1), at(i, j, l - 1), at(i, j, l), at(i, j - 1, l)]], [V[at(i, j + 1, l)] < 0, [at(i - 1, j, l - 1), at(i - 1, j, l), at(i, j, l), at(i, j, l - 1)]], [V[at(i, j, l + 1)] < 0, [at(i - 1, j - 1, l), at(i, j - 1, l), at(i, j, l), at(i - 1, j, l)]]]) {
      if (a === b) continue;
      const [p, r, s, t] = q.map((c) => id[c]);
      if (a) index.push(p, r, s, p, s, t); else index.push(p, s, r, p, t, s);
    }
  }
  const m = position.length / 3, normal = new Float32Array(3 * m), color = new Float32Array(3 * m), blood = new Float32Array(m), coat = new Float32Array(m), bones = new Uint16Array(4 * m), weights = new Float32Array(4 * m), e = 0.35 * cell;
  for (let i = 0; i < m; i++) {
    const x = position[3 * i], y = position[3 * i + 1], z = position[3 * i + 2], g = [f(x + e, y, z) - f(x - e, y, z), f(x, y + e, z) - f(x, y - e, z), f(x, y, z + e) - f(x, y, z - e)], gl = Math.hypot(...g) || 1;
    for (let c = 0; c < 3; c++) normal[3 * i + c] = g[c] / gl;
    const near = list.map((p) => ({ p, d: away(p, x, y, z) })).sort((a, b) => a.d - b.d), soft = 0.03 * h, by = new Map();
    const look = Math.min(...eyes.map((q) => Math.hypot(x - q[0], y - q[1], z - q[2]))) / shape.head[1];
    let all = 0, warm = 0, long = 0, paint = [0, 0, 0];
    for (const { p, d } of near) { const w = Math.exp(-(d - near[0].d) / soft); if (w < 0.03) break; all += w; warm += w * p.warm; long += w * COAT[p.part]; const c = shape.paint(p.part, x / h, y / h, z / h, g[1] / gl, look); paint = paint.map((v, q) => v + w * c[q]); by.set(p.bone, Math.max(by.get(p.bone) ?? 0, w)); }
    const tip = 1 - step(0.5, 0.74, Math.hypot(x - nose[0], y - nose[1], z - nose[2]) / shape.muzzle[1]); // the nose is dark and wet
    color.set(paint.map((v) => mix(v / all, 0.018, Math.max(tip, 0.9 * (1 - step(1.2, 1.75, look * shape.head[1] / eyeSize(h)))))), 3 * i);
    coat[i] = shape.hair * long / all * (1 - tip) * step(0.17, 0.4, look) * (0.75 + 0.5 * grain(x * 11 / h, y * 11 / h, z * 11 / h));
    blood[i] = Math.min(0.95, shape.fur + warm / all + 0.14 * step(0.1, -0.8, g[1] / gl) + 0.05 * (grain(x * 14 / h, y * 14 / h, z * 14 / h) - 0.5));
    const best = [...by].sort((a, b) => b[1] - a[1]).slice(0, 4), sum = best.reduce((s, [, w]) => s + w, 0);
    best.forEach(([bone, w], q) => { bones[4 * i + q] = bone; weights[4 * i + q] = w / sum; });
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(position), 3));
  g.setAttribute('normal', new BufferAttribute(normal, 3));
  g.setAttribute('color', new BufferAttribute(color, 3));
  g.setAttribute('blood', new BufferAttribute(blood, 1));
  g.setAttribute('coat', new BufferAttribute(coat, 1));
  g.setAttribute('skinIndex', new BufferAttribute(bones, 4));
  g.setAttribute('skinWeight', new BufferAttribute(weights, 4));
  g.setIndex(index);
  g.computeBoundingSphere();
  const fur = new InstancedBufferGeometry();
  for (const k in g.attributes) fur.setAttribute(k, g.attributes[k]);
  fur.setIndex(g.index);
  fur.setAttribute('layer', new InstancedBufferAttribute(Float32Array.from({ length: LAYERS }, (_, i) => (i + 1) / LAYERS), 1));
  fur.instanceCount = LAYERS;
  fur.boundingSphere = g.boundingSphere;
  return { geometry: g, fur, joints, eyes, shape };
}

const PARENT = [-1, BODY, NECK, BODY, BODY, 4, BODY, 6, BODY, 8, BODY, 10], PHASE = [0.25, 0.75, 0, 0.5], GALLOP = [0, 0.12, 0.5, 0.62]; // which leg comes when: walking one after the other, running in pairs
const IN_FRONT = '#include <project_vertex>\n{ float l0 = -mvPosition.z; vec4 q0 = projectionMatrix * vec4(mvPosition.xyz * (1. - (.3 + .008 * l0) * smoothstep(1.5, 5., l0) / max(l0, .1)), 1.); if (l0 > 1.5) gl_Position.z = q0.z / q0.w * gl_Position.w; }';
const _v = new Vector3(), _q = new Quaternion(), _x = new Vector3(1, 0, 0), _y = new Vector3(0, 1, 0);

/** All animals that are out there. */
export class Animals extends Group {
  #grown = new Map();
  #turn = 0; // who was last looked at
  #steep = null; // and still needs to know how steep it is there

  constructor(light) {
    super();
    this.light = light;
    this.close = { value: 0 }; // fur is shown: what is under it is darker
    const dress = (fur) => {
      const m = new MeshStandardMaterial({ vertexColors: true, roughness: 0.92, alphaToCoverage: fur });
      light.dress(m);
      const dressed = m.onBeforeCompile;
      m.onBeforeCompile = (s) => {
        dressed(s);
        s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nattribute float blood, coat; varying float vBlood, vCoat; varying vec3 vRest0, vOut0; ${fur ? 'attribute float layer; varying float vLayer;' : ''}`)
          .replace('#include <begin_vertex>', `#include <begin_vertex>\nvBlood = blood; vCoat = coat; vRest0 = position; vOut0 = normal; ${fur ? 'vLayer = layer; transformed += coat * (normal * layer + vec3(0., -.5, .65) * layer * layer);' : ''} // hair is combed back and hangs down`)
          // a bit in front of where it is: the ground in the picture is bumpy, and nobody should sink into it
          .replace('#include <project_vertex>', IN_FRONT);
        s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying float vBlood, vCoat; varying vec3 vRest0, vOut0; uniform float furry; ${fur ? 'varying float vLayer;' : ''} float furDice(vec3 p) { p = fract(p * .1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }\nvec3 furDice3(vec3 p) { p = fract(p * vec3(.1031, .1030, .0973)); p += dot(p, p.yxz + 33.33); return fract((p.xxy + p.yxx) * p.zyx); }\nfloat furGrain(vec3 p) { vec3 i = floor(p), f = p - i; f = f * f * (3. - 2. * f); vec2 e = vec2(0., 1.); return mix(mix(mix(furDice(i), furDice(i + e.yxx), f.x), mix(furDice(i + e.xyx), furDice(i + e.yyx), f.x), f.y), mix(mix(furDice(i + e.xxy), furDice(i + e.yxy), f.x), mix(furDice(i + e.xyy), furDice(i + 1.), f.x), f.y), f.z); }`)
          .replace('#include <color_fragment>', `#include <color_fragment>\nownBlood = vBlood; float px0 = length(fwidth(vRest0)); diffuseColor.rgb *= mix(1., .62 + .76 * furGrain(vRest0 * vec3(230., 230., 70.)), smoothstep(.006, .001, px0)) * (.86 + .28 * furGrain(vRest0 * vec3(40., 40., 16.)));
            ${fur ? `{ // hairs stand here and there, thick at the root and thin at the end. From far away they get thicker, or they would glitter
              float wide = .0019 * exp2(floor(max(0., log2(px0 * 1.45 / .0019)) + furDice(floor(vRest0 * 700.)))), tuft = furGrain(vRest0 * 70.), best = 0., high = 0., one = 0.; vec3 q = vRest0 / wide - .5, i = floor(q);
              if (vCoat < .0006) discard;
              for (int c = 0; c < 8; c++) {
                vec3 j = i + vec3(c & 1, (c >> 1) & 1, c >> 2), r = furDice3(j), f = q - j - (r - .5) * .95; float n0 = dot(f, vOut0), k = vLayer / ((.45 + .55 * r.x) * (.5 + .75 * tuft));
                if (abs(n0) > .66 || k > 1.) continue;
                float s = (.6 * (1. - k * k) - length(f - vOut0 * n0)) / .2 + .3; if (s > best) { best = s; high = k; one = r.y; }
              }
              diffuseColor.a = min(1., best); if (best < .04) discard;
              diffuseColor.rgb *= mix(.5, 1.12, smoothstep(0., .85, high)) * (.84 + .32 * one); }` : 'diffuseColor.rgb *= mix(1., .55, furry * smoothstep(.001, .008, vCoat));'}`);
        s.uniforms.furry = this.close;
      };
      m.customProgramCacheKey = () => `animal ${fur}`;
      return m;
    };
    this.skin = dress(false);
    this.hairs = dress(true);
    this.shade = new ShaderMaterial({ transparent: true, depthWrite: false, uniforms: {}, vertexShader: 'varying vec2 at; void main() { at = uv * 2. - 1.; vec4 v = modelViewMatrix * vec4(position, 1.); gl_Position = projectionMatrix * v; vec4 q = projectionMatrix * vec4(v.xyz * (1. - min(.5, .25 / max(-v.z, .1))), 1.); if (-v.z > 1.) gl_Position.z = q.z / q.w * gl_Position.w; }',
      fragmentShader: 'varying vec2 at; void main() { float r = dot(at, at); gl_FragColor = vec4(0., 0., 0., .62 * exp(-r * 3.6) * smoothstep(1., .7, r)); }' }); // what little light there is does not get under it
  }

  /** animals: those of a Rescue (rescue.js). */
  set(animals) {
    for (const one of [...this.children]) { this.remove(one); one.userData.mesh.skeleton.dispose(); }
    for (const a of animals) {
      if (!this.#grown.has(a.kind)) this.#grown.set(a.kind, grow(a.kind));
      const { geometry, fur, joints, eyes, shape } = this.#grown.get(a.kind), bones = joints.map((p, i) => { const b = new Bone(), q = PARENT[i] < 0 ? [0, 0, 0] : joints[PARENT[i]]; b.position.set(p[0] - q[0], p[1] - q[1], p[2] - q[2]); return b; });
      bones.forEach((b, i) => { if (PARENT[i] >= 0) bones[PARENT[i]].add(b); });
      const mesh = new SkinnedMesh(geometry, this.skin), hairs = new SkinnedMesh(fur, this.hairs), under = new Mesh(SPOT, this.shade), one = new Group();
      mesh.add(bones[0]);
      mesh.updateMatrixWorld(true);
      const skeleton = new Skeleton(bones);
      mesh.bind(skeleton);
      hairs.bind(skeleton, mesh.bindMatrix);
      hairs.visible = false;
      under.scale.set(0.62 * a.is.size, 1, 1.15 * a.is.size);
      one.add(mesh, hairs, under);
      // in the light of the lamp their eyes shine
      const shine = new MeshStandardMaterial({ vertexColors: true, roughness: 0.06, emissive: new Color(0, 0, 0) });
      this.light.dress(shine);
      const dressed = shine.onBeforeCompile;
      shine.onBeforeCompile = (s) => { dressed(s); s.vertexShader = s.vertexShader.replace('#include <project_vertex>', IN_FRONT); };
      shine.customProgramCacheKey = () => 'eye';
      const looks = eyes.map((p) => { const e = new Mesh(eyeball(eyeSize(shape.h), shape.side ? [Math.sign(p[0]), 0.05, -0.3] : [0.42 * Math.sign(p[0]), 0.05, -0.9], shape.iris), shine); e.position.set(p[0] - joints[HEAD][0], p[1] - joints[HEAD][1], p[2] - joints[HEAD][2]); bones[HEAD].add(e); return e; });
      one.userData = { a, mesh, hairs, under, bones, shape, shine, looks, base: joints[BODY][1], y: null, pitch: 0, phase: Math.random(), lie: a.act === 'lie' ? 1 : 0, graze: 0, seed: Math.random() * 100 };
      this.add(one);
    }
  }

  /** t: seconds. sharp: how many meters wide a dot of the picture is at one meter: whoever is large enough in it gets fur. place(a): where on Earth it is, in the scene, as high as the ground there, or null. eye: where one looks from. lamp: 0 to 1, is the lamp on? */
  follow(dt, t, place, eye, lamp = 0, sharp = 0) {
    const n = this.children.length;
    if (!n) return;
    // looking for the ground takes long, so it is done for one of them per picture, only when it has moved, and first how high it is, then in the next picture how steep
    let next = -1, steep = this.#steep;
    this.#steep = null;
    if (!steep?.parent) for (let k = 1; k <= n && next < 0; k++) { const j = (this.#turn + k) % n, { a, spot } = this.children[j].userData; if (!spot || Math.hypot(a.x - spot[0], a.z - spot[1]) > 0.2) next = j; }
    if (next >= 0) this.#turn = next;
    const plain = Boolean(this.light.uniforms.heatOn.value);
    this.children.forEach((one, i) => {
      const u = one.userData, { a, bones, shape, base } = u, { h } = shape;
      const new1 = u.y === null, l = 0.6 * a.is.size;
      if (i === next || new1) {
        const p = place(a.x, a.z);
        u.spot = [a.x, a.z];
        if (p) { u.want = p.y; if (new1) u.y = p.y; this.#steep = one; }
      }
      if (one === steep || (new1 && u.y !== null)) {
        const f = place(a.x + Math.sin(a.heading) * l, a.z - Math.cos(a.heading) * l);
        u.slope = f ? Math.max(-0.5, Math.min(0.5, Math.atan2(f.y - u.want, l))) : 0;
        if (new1) u.pitch = u.slope;
      }
      if (u.y === null) { one.visible = false; return; }
      one.visible = true;
      const k = 1 - Math.exp(-dt / 0.18);
      u.y += (u.want - u.y) * k;
      u.pitch += (u.slope - u.pitch) * k;
      one.position.copy(place.at(a.x, a.z, _v)).setY(u.y);
      one.quaternion.setFromAxisAngle(_y, -a.heading - (place.turn ?? 0)).multiply(_q.setFromAxisAngle(_x, u.pitch * (1 - u.lie)));
      const dist = one.position.distanceTo(eye);
      u.hairs.visible = sharp > 0 && !plain && h / (dist * sharp) > 45;
      u.under.visible = !plain && dist < 150;
      u.under.position.y = 0.03;
      if (dist > 400) return; // a dot anyway
      const run = step(1.6 * a.is.walk, 0.5 * a.is.run, a.speed), stride = mix(1.5 * h, 4.2 * h, run), going = Math.min(1, a.speed / (0.5 * a.is.walk));
      u.phase = (u.phase + a.speed * dt / stride) % 1;
      u.lie += ((a.act === 'lie' ? 1 : 0) - u.lie) * (1 - Math.exp(-dt / 0.7));
      u.graze += ((a.act === 'stand' && ['deer', 'cow', 'horse', 'rabbit'].includes(a.kind) && Math.sin(t * 0.13 + u.seed) > -0.2 ? 1 : 0) - u.graze) * (1 - Math.exp(-dt / 0.9));
      const { lie } = u, up = 1 - lie;
      let back = 0, high = 0; // where the drone is, when that is who it is glad to see
      if (a.happy) {
        const dx = eye.x - one.position.x, dz = eye.z - one.position.z, off = Math.atan2(Math.sin(Math.atan2(dx, -dz) - a.heading), Math.cos(Math.atan2(dx, -dz) - a.heading));
        a.heading += Math.sign(off) * Math.max(0, Math.abs(off) - 0.5) * (1 - Math.exp(-dt / 0.5));
        back = Math.max(-1.2, Math.min(1.2, off));
        high = Math.min(0.75, Math.atan2(eye.y - one.position.y - h, Math.hypot(dx, dz)));
      }
      const glad = u.glad = (u.glad ?? 0) + ((a.happy ? 1 : 0) - (u.glad ?? 0)) * (1 - Math.exp(-dt / 0.35));
      for (let q = 0; q < 4; q++) {
        const front = q < 2, w = 2 * Math.PI * (u.phase + mix(PHASE[q], GALLOP[q], run)), swing = Math.sin(w) * mix(24, 44, run) * RAD * going, bend = Math.max(0, Math.cos(w)) * mix(34, 70, run) * RAD * going;
        bones[4 + 2 * q].rotation.x = up * swing + lie * (front ? -62 : 74) * RAD;
        bones[5 + 2 * q].rotation.x = up * (front ? -bend : bend * 0.8) + lie * (front ? 136 : -142) * RAD * (front ? 1 : 1);
      }
      const breath = Math.sin(t * 2.1 + u.seed), bounce = Math.sin(4 * Math.PI * u.phase) * mix(0.012, 0.05, run) * h * going;
      bones[BODY].position.y = base - lie * (base - 0.98 * shape.r[0]) + bounce + 0.003 * h * breath;
      bones[BODY].rotation.x = run * 0.09 * Math.sin(2 * Math.PI * u.phase) * going;
      bones[NECK].rotation.x = -u.graze * (shape.neck[1] + 42) * RAD * up - lie * 8 * RAD + 0.05 * Math.sin(2 * Math.PI * u.phase) * going + 0.02 * breath;
      bones[NECK].rotation.x += glad * high * 0.45;
      bones[NECK].rotation.y = mix((1 - going) * 0.35 * Math.sin(t * 0.31 + u.seed), -back * 0.45, glad);
      bones[HEAD].rotation.x = u.graze * 30 * RAD * up + glad * high * 0.55;
      bones[HEAD].rotation.y = mix((1 - going) * 0.4 * Math.sin(t * 0.53 + 2 * u.seed), -back * 0.55, glad);
      bones[HEAD].rotation.z = glad * 0.16 * Math.sin(t * 0.9); // the head to one side
      bones[TAIL].rotation.y = 0.16 * Math.sin(t * 1.7 + u.seed) + (a.happy ? 0.8 * Math.sin(t * 17) : 0);
      // the lamp of the drone comes back out of their eyes when they look at it
      const look = lamp ? _v.copy(eye).sub(one.position).normalize().dot(_f.set(0, 0, -1).applyQuaternion(one.quaternion)) : 0, bright = lamp * Math.max(glad, step(0.1, 0.75, look)) * 7;
      u.shine.emissive.setRGB(shape.eye[0] * bright, shape.eye[1] * bright, shape.eye[2] * bright);
    });
    this.close.value = this.children.some((c) => c.visible && c.userData.hairs.visible) ? 1 : 0;
  }
}
const _f = new Vector3(), SPOT = new PlaneGeometry(2, 2).rotateX(-Math.PI / 2);
