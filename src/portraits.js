// What Google's picture shows of a building: its four sides and its roof, drawn once when it opens, without any light on them. All of it stays on the graphics card, and nobody reads it back. Its pieces wear that (blocks.js),
// so it is still the same building while it breaks, and what lies in the street afterwards is its own front.
import { DataTexture, FloatType, LinearFilter, LinearMipmapLinearFilter, Matrix4, Mesh, NearestFilter, OrthographicCamera, PlaneGeometry, RedFormat, RGBAFormat, Scene, ShaderMaterial, UnsignedByteType, Vector4, WebGLRenderTarget } from 'three';

const PAD = 8, FINE = 8; // so many dots are left free around each picture, and a meter has at most so many
const OUT = 2.5, OVER = 3, ABOVE = 14; // from so far in front of its walls one looks at them, so much higher than the building is, and from so high above it

/** Where there is room in a large picture: rows of things that are about as high, each filled from the left. */
export class Rows {
  #rows = []; // { y, h, used: [[x, w], ...] }, from top to bottom
  constructor(w, h) { Object.assign(this, { w, h }); }
  #gap({ used }, w) { let x = 0; for (const [a, b] of used) { if (a - x >= w) break; x = a + b; } return x + w <= this.w ? x : -1; }
  #into(r, x, w) { r.used.push([x, w]); r.used.sort((a, b) => a[0] - b[0]); return { x, y: r.y }; }
  /** A place for something so wide and high, or null. */
  put(w, h) {
    if (w > this.w || h > this.h) return null;
    const fits = this.#rows.filter((r) => r.h >= h && this.#gap(r, w) >= 0).sort((a, b) => a.h - b.h), best = fits[0];
    if (best && best.h <= 1.3 * h + 16) return this.#into(best, this.#gap(best, w), w);
    let y = 0, i = 0;
    for (; i < this.#rows.length && this.#rows[i].y - y < h; i++) y = this.#rows[i].y + this.#rows[i].h;
    if (y + h <= this.h) { const r = { y, h, used: [] }; this.#rows.splice(i, 0, r); return this.#into(r, 0, w); }
    return best ? this.#into(best, this.#gap(best, w), w) : null;
  }
  drop({ x, y }) {
    const r = this.#rows.find((q) => q.y === y);
    if (!r) return;
    r.used = r.used.filter((q) => q[0] !== x);
    if (!r.used.length) this.#rows.splice(this.#rows.indexOf(r), 1);
  }
  clear() { this.#rows = []; }
}

/** How large the pictures of a building become: wide, deep and high in meters, times: how many there are of each side, most: how many dots all of them have together, side: how many one picture may have. Dots per meter for the walls and for the roof. */
export const grain = (wide, deep, high, times, most, side) => [Math.min(FINE, Math.sqrt(most / (2 * (wide + deep) * high * times)), side / Math.max(wide, deep, high)), Math.min(FINE, Math.sqrt(0.5 * most / (wide * deep)), side / Math.max(wide, deep))];

/** Into how many slices a building has to be cut, so that hardly any of its walls hides behind another wing. Each one is looked at from where it begins, and only what faces that way is in the picture. p: its outline, the inside to the right. */
export function slices(p, lo, hi, most = 8) {
  const walls = [];
  p.forEach((a, i) => {
    const b = p[(i + 1) % p.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]), n = [-(b[1] - a[1]) / l, (b[0] - a[0]) / l], k = Math.abs(n[0]) > Math.abs(n[1]) ? 0 : 1, way = Math.sign(n[k]);
    if (l > 0.5) for (const t of [0.17, 0.5, 0.83]) { // straight out from here: which fronts stand in the way?
      const at = [a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])], o = 1 - k, met = [];
      p.forEach((c, j) => { const d = p[(j + 1) % p.length]; if (j === i || (c[o] > at[o]) === (d[o] > at[o])) return; const far = way * (c[k] + (d[k] - c[k]) * (at[o] - c[o]) / (d[o] - c[o]) - at[k]); if (far > 0.05) met.push(far); });
      walls.push({ l, k, deep: way > 0 ? hi[k] - at[k] : at[k] - lo[k], met: met.sort((u, v) => u - v).filter((_, q) => q % 2) });
    }
  });
  const all = walls.reduce((s, w) => s + w.l, 0) || 1;
  let best = [1, Infinity];
  for (let n = 1; n <= most; n++) {
    const hidden = walls.reduce((s, { l, k, deep, met }) => { const thick = (hi[k] - lo[k]) / n, room = deep - Math.min(n - 1, Math.floor(deep / thick)) * thick + OUT; return s + (met.some((far) => far < room) ? l : 0); }, 0) / all;
    if (hidden < 0.04) return n;
    if (hidden < best[1] - 0.05) best = [n, hidden];
  }
  return best[0];
}

export class Portraits {
  #known = new Map(); // number -> { id, cells, used }
  #cam = new OrthographicCamera(-1, 1, 1, -1, 0, 1);
  #m = new Matrix4();
  #count = 0;

  /** most: of how many buildings there may be one. strong: is there room for many? */
  constructor(renderer, most, strong) {
    const [w, h, side] = strong ? [8192, 4096, 2048] : [4096, 2048, 1024];
    Object.assign(this, { renderer, most, side, dots: strong ? 1.5e6 : 4e5, rows: new Rows(w, h) });
    this.target = new WebGLRenderTarget(w, h, { type: UnsignedByteType, format: RGBAFormat, minFilter: LinearMipmapLinearFilter, magFilter: LinearFilter, generateMipmaps: true, depthBuffer: false, count: 2 }); // what it is like without any light, with how close that was, and how much sun was on it
    this.target.textures[1].format = RedFormat;
    this.frames = new DataTexture(new Float32Array(4 * most * 3), most, 3, RGBAFormat, FloatType);
    this.#cam.matrixAutoUpdate = false;
    this.flat = new Scene();
    this.flat.add(new Mesh(new PlaneGeometry(2, 2), new ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { shot: { value: null }, sunny: { value: null }, cell: { value: new Vector4() } }, vertexShader: 'void main() { gl_Position = vec4(position.xy, 0., 1.); }', fragmentShader: `uniform sampler2D shot, sunny; uniform vec4 cell; layout(location = 1) out highp vec4 sunny1; // where the picture begins in the large one, and how many dots it has
      void main() { // where the picture has nothing right beside the edge of a building, that edge goes on a little: ours may be half a foot wider
        ivec2 most = ivec2(cell.zw) - 1, p = clamp(ivec2(gl_FragCoord.xy - cell.xy), ivec2(0), most), q = p; vec4 c = texelFetch(shot, p, 0);
        for (int r = 1; r < 7 && c.a <= 0.; r++) for (int k = 0; k < 8 && c.a <= 0.; k++) { float a = float(k) * .7853982; q = clamp(p + ivec2(round(float(r) * vec2(cos(a), sin(a)))), ivec2(0), most); c = texelFetch(shot, q, 0); }
        for (int r = 1; r < 24 && c.a <= 0. && p.y >= r; r++) { q = p - ivec2(0, r); c = texelFetch(shot, q, 0); } // and its upper edge, for a parapet that is higher than the real one
        gl_FragColor = c; sunny1 = texelFetch(sunny, q, 0);
      }` })));
    this.flat.children[0].frustumCulled = false;
  }

  /** What blocks.js needs. */
  get uniforms() { return { portraits: this.target.textures[0], portraitSun: this.target.textures[1], frames: this.frames }; }

  /** Is there one of it? */
  has(number) { return this.#known.has(number); }

  /** Looks at a building. number: of its color, see hues.js. frame, box, shoot: the same as there, high: up to where there is anything of it, times: see slices(). walls: also its sides? used(id): does somebody still need the one of that building? pause: when there are many, others go first in between. */
  async take(number, id, frame, { x, y, z, turn, lo, hi, high, times = 1 }, shoot, walls, used, pause = async () => {}) {
    if (number < 0 || this.#known.get(number)?.id === id) return;
    this.drop(number);
    const { renderer } = this, wide = hi[0] - lo[0], deep = hi[1] - lo[1], up = high + OVER;
    if (!(wide > 1 && deep > 1 && up < 900 && Math.max(wide, deep) < 900)) return;
    const run = this.#run;
    if (!walls) times = 1;
    for (const few of [times > 1 ? 1.6 : 1, 0.25]) { // a coarser one is better than none
      const [s, r] = grain(wide, deep, up, times, few * this.dots, this.side - 2), w = [deep, wide, deep, wide].map((v) => Math.max(2, Math.round(v * s))), h = Math.max(2, Math.round(up * s)), a = [Math.max(2, Math.round(wide * r)), Math.max(2, Math.round(deep * r))];
      const strip = walls ? this.#place(w.reduce((sum, v) => sum + v + 2 * PAD, 0), times * (h + 2 * PAD), used) : { x: 0, y: 0 }, roof = strip && this.#place(a[0] + 2 * PAD, a[1] + 2 * PAD, used);
      if (!roof) { if (strip && walls) this.rows.drop(strip); continue; }
      const it = { id, cells: walls ? [strip, roof] : [roof], used: ++this.#count }, shot = this.#shot ??= new WebGLRenderTarget(this.side, this.side, { type: UnsignedByteType, format: RGBAFormat, minFilter: NearestFilter, magFilter: NearestFilter, count: 2 }), { textures } = this.target, place = new Matrix4().makeRotationY(turn).setPosition(x, y, z).premultiply(frame);
      this.#known.set(number, it);
      const look = (basis, [l, r2, b, t], far, size, at, last) => {
        const cam = this.#cam, was = renderer.getRenderTarget();
        Object.assign(cam, { left: l, right: r2, bottom: b, top: t, near: 0, far });
        cam.updateProjectionMatrix();
        cam.matrixWorld.multiplyMatrices(place, basis);
        cam.matrix.copy(cam.matrixWorld);
        cam.matrixWorldInverse.copy(cam.matrixWorld).invert();
        shot.scissorTest = true;
        shot.viewport.set(0, 0, ...size);
        shot.scissor.copy(shot.viewport);
        shoot(shot, cam);
        const { uniforms } = this.flat.children[0].material;
        [uniforms.shot.value, uniforms.sunny.value] = shot.textures;
        uniforms.cell.value.set(at[0] + PAD, at[1] + PAD, ...size);
        this.target.scissorTest = true;
        this.target.viewport.set(...at, size[0] + 2 * PAD, size[1] + 2 * PAD);
        this.target.scissor.copy(this.target.viewport);
        for (const t of textures) t.generateMipmaps = last;
        renderer.setRenderTarget(this.target);
        renderer.render(this.flat, cam);
        renderer.setRenderTarget(was);
      };
      const tell = (row, ...what) => { this.frames.image.data.set(what, 4 * (row * this.most + number)); this.frames.needsUpdate = true; };
      // the roof first: that is what one sees most of
      look(this.#m.set(1, 0, 0, (lo[0] + hi[0]) / 2, 0, 0, 1, high + ABOVE, 0, -1, 0, (lo[1] + hi[1]) / 2, 0, 0, 0, 1), [-wide / 2, wide / 2, -deep / 2, deep / 2], high + ABOVE + 1, a, [roof.x, roof.y], !walls);
      tell(0, lo[0], lo[1], wide, deep);
      if (!walls) tell(2, roof.x + PAD, roof.y + PAD, r, high + ABOVE);
      for (let k = 0; walls && k < times; k++) {
        let at = strip.x;
        for (const [i, [u, v]] of [[1, 0], [0, 1], [-1, 0], [0, -1]].entries()) { // from the right, from the front, from the left, from behind
          const half = (u ? deep : wide) / 2, thick = (u ? wide : deep) / times, mx = (lo[0] + hi[0]) / 2 + u * (wide / 2 + OUT - k * thick), mz = (lo[1] + hi[1]) / 2 + v * (deep / 2 + OUT - k * thick);
          look(this.#m.set(v, 0, u, mx, 0, 1, 0, 0, -u, 0, v, mz, 0, 0, 0, 1), [-half, half, 0, up], thick + 2 * OUT, [w[i], h], [at, strip.y + k * (h + 2 * PAD)], i === 3);
          at += w[i] + 2 * PAD;
        }
        if (!k) tell(2, roof.x + PAD, roof.y + PAD, r, high + ABOVE); // only now it has all of its sizes
        if (k < times - 1) await pause();
        if (run !== this.#run || this.#known.get(number) !== it) return; // another place, or another building
      }
      if (walls) tell(1, strip.x + PAD, strip.y + PAD, s, times);
      return;
    }
  }
  #run = 0; // another place, another number
  #shot = null; // where a picture is drawn first: it takes depth, and the large one has none

  /** Room in the large picture. Those nobody needs anymore make way, the oldest first. */
  #place(w, h, used) {
    for (;;) {
      const at = this.rows.put(w, h);
      if (at) return at;
      const old = [...this.#known].filter(([, q]) => !used(q.id)).sort((a, b) => a[1].used - b[1].used)[0];
      if (!old) return null;
      this.drop(old[0]);
    }
  }

  /** That number belongs to another building now. */
  drop(number) {
    const it = this.#known.get(number);
    if (!it) return;
    for (const c of it.cells) this.rows.drop(c);
    this.#known.delete(number);
    for (const k of [0, 1, 2]) this.frames.image.data.fill(0, 4 * (k * this.most + number), 4 * (k * this.most + number + 1));
    this.frames.needsUpdate = true;
  }

  /** Another place. */
  clear() { this.#run++; this.#known.clear(); this.rows.clear(); this.frames.image.data.fill(0); this.frames.needsUpdate = true; }
}

/** For blocks.js: what the picture has at a spot of the outside. P, N: where that is and which way it looks, in the measure of the building, dx, dy: how far P goes from one dot of the screen to the next. a: how sure that is, 0 without a picture, and below 0 where the picture does not show this wall. gloom: is it a window?
 *  They are as dark as anything around them. shine: how much sun was on it, and on what is around it. */
export const LIKE = /* glsl */`
  uniform sampler2D portraits, portraitSun; uniform highp sampler2D frames; flat varying float vLike;
  vec4 portrait(vec3 P, vec3 N, vec3 dx, vec3 dy, out float gloom, out vec2 shine) {
    gloom = 0.; shine = vec2(0.); int who = int(vLike); vec4 box = texelFetch(frames, ivec2(who, 0), 0), a = texelFetch(frames, ivec2(who, 1), 0), b = texelFetch(frames, ivec2(who, 2), 0); vec3 n = abs(N); vec2 q, u, v; float far, all; vec4 room = vec4(1.3, 2.6, 5., 8.); // so much closer than our wall, or farther away, may be what it shows: a bay that stands back is still what one sees there
    if (b.z <= 0.) return vec4(0.);
    if (n.y > .5) { // from above
      if (N.y < 0.) return vec4(0.);
      q = b.xy + vec2(P.x - box.x, box.y + box.w - P.z) * b.z; u = vec2(dx.x, dx.z) * b.z; v = vec2(dy.x, dy.z) * b.z; far = b.w - P.y; all = b.w + 1.; room = vec4(2., 6., 2., 4.);
    } else { // in a row: from the right, from the front, from the left, from behind
      if (a.z <= 0.) return vec4(0.);
      vec2 hi = box.xy + box.zw, step0 = floor(box.zw * a.z + .5) + ${(2 * PAD).toFixed(1)}; float along; // how wide the pictures of the front and of the side are
      if (n.x > n.z) { along = N.x > 0. ? (hi.y - P.z) * a.z : step0.x + step0.y + (P.z - box.y) * a.z; far = N.x > 0. ? hi.x - P.x : P.x - box.x; all = box.z / a.w; u = vec2(dx.z, dx.y); v = vec2(dy.z, dy.y); }
      else { along = N.z > 0. ? step0.y + (P.x - box.x) * a.z : step0.x + 2. * step0.y + (hi.x - P.x) * a.z; far = N.z > 0. ? hi.y - P.z : P.z - box.y; all = box.w / a.w; u = dx.xy; v = dy.xy; }
      float cut = clamp(floor(far / all), 0., a.w - 1.); far += ${OUT.toFixed(1)} - cut * all; all += ${(2 * OUT).toFixed(1)}; u *= a.z; v *= a.z; q = a.xy + vec2(along, P.y * a.z + cut * (floor((b.w - ${(ABOVE - OVER).toFixed(1)}) * a.z + .5) + ${(2 * PAD).toFixed(1)})); // the slices lie on top of each other
    }
    vec2 size = vec2(textureSize(portraits, 0)); float l = clamp(.5 * log2(max(dot(u, u), dot(v, v)) + 1e-9) - .3, 0., 3.); vec4 t = textureLod(portraits, q / size, l);
    if (t.a <= .002) return vec4(0., 0., 0., -1.); // nobody ever saw this wall: a neighbor stood against it
    float off = (1. - t.a) * all - far; vec3 c = t.rgb * t.rgb, c2 = textureLod(portraits, q / size, 4.6).rgb; const vec3 L = vec3(.3, .59, .11);
    gloom = n.y > .5 ? 0. : smoothstep(.84, .58, dot(c, L) / max(dot(c2 * c2, L), .004));
    shine = vec2(textureLod(portraitSun, q / size, l).r, textureLod(portraitSun, q / size, 4.6).r);
    float sure = off < 0. ? 1. - smoothstep(room.x, room.y, -off) : 1. - smoothstep(room.z, room.w, off);
    return vec4(c, sure > 0. ? sure : -1.);
  }`;
