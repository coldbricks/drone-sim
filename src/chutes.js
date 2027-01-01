// Parachutes: everybody who sat in a plane that was brought down comes down on one (skyfall.js knows where they are). A round canopy of sixteen pieces of cloth, its lines, and somebody in a harness. All of them are drawn at once.
import { BufferAttribute, BufferGeometry, Color, DoubleSide, DynamicDrawUsage, Group, InstancedMesh, Matrix4, MeshStandardMaterial, Quaternion, Vector3 } from 'three';

const MOST = 96, GORES = 16, WIDE = 3.7, LINES = 6.2; // so many at once, of so many pieces, half as wide, in meters, and so far over whoever hangs on it
const CLOTH = [0xe8622a, 0xf2efe6, 0x2f6fb5, 0xd9b23a], SUITS = [0x3a4a3a, 0x2b3a55, 0x6b2f2a, 0x4a4a4e];
const _m = new Matrix4(), _q = new Quaternion(), _p = new Quaternion(), _v = new Vector3(), _s = new Vector3(), _c = new Color(), _x = new Vector3(1, 0, 0), _y = new Vector3(0, 1, 0);

/** A canopy that is one meter in radius and hangs over the middle, with its rim at 0. */
function canopy() {
  const at = [], ink = [], put = (p, c) => { at.push(...p); ink.push(c, c, c); }, ring = (a, h) => { const r = Math.cos(h * Math.PI / 2) ** 0.75; return [r * Math.cos(a), 0.62 * Math.sin(h * Math.PI / 2), r * Math.sin(a)]; };
  for (let g = 0; g < GORES; g++) {
    const shade = g % 2 ? 1 : 0.42, S = 5;
    for (let i = 0; i < S; i++) for (let j = 0; j < 2; j++) {
      const w = 2 * Math.PI / GORES, a = (g + j / 2) * w, b = a + w / 2, h0 = i / S * 0.96, h1 = (i + 1) / S * 0.96, bulge = (x, h) => { const p = ring(x, h), k = 1 + (x === (g + 0.5) * w ? 0.045 : 0) * (1 - h); return [p[0] * k, p[1], p[2] * k]; }; // every piece of cloth is blown out between its seams
      const [p, q, r, s] = [bulge(a, h0), bulge(b, h0), bulge(b, h1), bulge(a, h1)];
      for (const v of [p, r, q, p, s, r]) put(v, shade);
    }
    const a = g * 2 * Math.PI / GORES, [x, , z] = ring(a, 0), t = 0.006, foot = [0.05 * Math.cos(a), -LINES / WIDE * 0.86, 0.05 * Math.sin(a)]; // and a line from every seam
    for (const v of [[x - t * z, 0, z + t * x], [x + t * z, 0, z - t * x], foot]) put(v, 0.55);
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(at), 3));
  g.setAttribute('color', new BufferAttribute(new Float32Array(ink), 3));
  g.computeVertexNormals();
  return g;
}
/** Somebody in a harness: a body, legs, arms and a helmet, one meter eighty high, hanging from the middle of the shoulders. */
function person() {
  const at = [], ink = [], box = ([x, y, z], [a, b, c], shade) => {
    const f = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
    for (const n of f) { const u = n[0] ? [0, 1, 0] : [1, 0, 0], v = [n[1] * u[2] - n[2] * u[1], n[2] * u[0] - n[0] * u[2], n[0] * u[1] - n[1] * u[0]], p = (i, j) => [x + a / 2 * (n[0] + i * u[0] + j * v[0]), y + b / 2 * (n[1] + i * u[1] + j * v[1]), z + c / 2 * (n[2] + i * u[2] + j * v[2])]; for (const q of [p(-1, -1), p(1, -1), p(1, 1), p(-1, -1), p(1, 1), p(-1, 1)]) { at.push(...q); ink.push(shade, shade, shade); } }
  };
  box([0, -0.35, 0], [0.42, 0.62, 0.26], 1); box([-0.11, -1.05, 0.06], [0.16, 0.82, 0.18], 0.8); box([0.11, -1.05, 0.06], [0.16, 0.82, 0.18], 0.8); box([-0.29, 0.02, 0], [0.12, 0.62, 0.13], 0.9); box([0.29, 0.02, 0], [0.12, 0.62, 0.13], 0.9); box([0, 0.13, 0], [0.25, 0.27, 0.27], 2.6);
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(at), 3));
  g.setAttribute('color', new BufferAttribute(new Float32Array(ink), 3));
  g.computeVertexNormals();
  return g;
}

export class Chutes extends Group {
  constructor(light) {
    super();
    const skin = new MeshStandardMaterial({ vertexColors: true, roughness: 0.85, metalness: 0, side: DoubleSide });
    light.dress(skin);
    this.sheets = new InstancedMesh(canopy(), skin, MOST);
    this.crew = new InstancedMesh(person(), skin, MOST);
    for (const mesh of [this.sheets, this.crew]) {
      mesh.instanceMatrix.setUsage(DynamicDrawUsage);
      mesh.setColorAt(0, _c.set(0xffffff));
      Object.assign(mesh, { frustumCulled: false, count: 0 });
      this.add(mesh);
    }
    this.visible = false;
  }

  /** list: the chutes of skyfall.js, clock: in seconds. In the frame of the smashing. */
  draw(list, clock) {
    let n = 0, k = 0;
    for (const c of list) {
      if (c.t < 0 || k >= MOST) continue;
      const down = c.down ? Math.min(1, (c.t - c.landed) / 1.6) : 0, swing = 0.16 * Math.sin(1.35 * clock + c.sway) * (1 - down), lean = swing + 1.35 * down, wide = c.wide * (1 - 0.25 * down);
      _q.setFromAxisAngle(_y, c.turn).multiply(_p.setFromAxisAngle(_x, lean));
      this.crew.setMatrixAt(k, _m.compose(_v.fromArray(c.p).setY(c.p[1] + (c.down ? 0.25 : 1.5)), c.down ? _p.setFromAxisAngle(_y, c.turn) : c.wide ? _q : _p.setFromAxisAngle(_x, 5 * c.t + c.sway), _s.set(1, 1, 1)));
      this.crew.setColorAt(k++, _c.set(SUITS[(c.dye * 7 + n) % 4]));
      if (c.t < c.opens - 0.5) continue; // still in its bag
      const high = c.wide ? LINES : LINES * Math.min(1, (c.t - c.opens + 0.5) / 0.5);
      _v.set(0, high, 0).applyQuaternion(_q).add(_s.fromArray(c.p)).setY(_v.y + 1.5 * (1 - down));
      this.sheets.setMatrixAt(n, _m.compose(_v, _q, _s.set(WIDE * (0.08 + 0.92 * wide), WIDE * (c.wide < 1 ? 1.25 - 0.25 * c.wide : 1) * (1 - 0.72 * down), WIDE * (0.08 + 0.92 * wide))));
      this.sheets.setColorAt(n++, _c.set(CLOTH[c.dye % 4]));
    }
    this.sheets.count = n;
    this.crew.count = k;
    this.visible = k > 0;
    if (k) for (const mesh of [this.sheets, this.crew]) mesh.instanceMatrix.needsUpdate = mesh.instanceColor.needsUpdate = true;
  }
}
