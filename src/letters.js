// Lettering that hangs in the air next to something and is always as large as on a page, for the screen and for both eyes: one small quad for every letter, all of them in one call. The letters come from a picture that is drawn once, for
// exactly the size they have on this screen, and they sit on whole pixels, so they are as sharp as the rest of the page. Its colors go onto the finished picture as they are.
import { CanvasTexture, Color, CustomBlending, DynamicDrawUsage, InstancedBufferAttribute, InstancedBufferGeometry, BufferAttribute, LinearFilter, LinearMipmapLinearFilter, Mesh, NearestFilter, OneFactor, OneMinusSrcAlphaFactor, Scene, ShaderMaterial, Vector2 } from 'three';

const FONT = '"Cascadia Mono",Consolas,monospace', CHARS = ' ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789.,:;+-*/()#&%\'"!?=<>↑↓→←°·×–', COLS = 16, MOST = 6000;
/** What is there besides letters: the signs a collision warning in a cockpit has for others, and a plain field. */
export const SIGNS = { diamond: 0, full: 1, circle: 2, square: 3, field: 4, corners: 5, cross: 6 };
const FIRST = Math.ceil(CHARS.length / COLS) * COLS, ROWS = FIRST / COLS + 1, AT = new Map([...CHARS].map((c, i) => [c, i]));
const _c = new Color();

export class Letters {
  scene = new Scene();
  n = 0;
  wide = 0.6; // how wide a letter is, in lines
  #px = 0;
  #a = new Float32Array(3 * MOST);
  #b = new Float32Array(4 * MOST);
  #c = new Float32Array(4 * MOST);
  #d = new Float32Array(2 * MOST);

  constructor() {
    const g = this.geometry = new InstancedBufferGeometry(), at = (a, n) => { const q = new InstancedBufferAttribute(a, n); q.setUsage(DynamicDrawUsage); return q; };
    g.setAttribute('position', new BufferAttribute(new Float32Array([0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 1, 0]), 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    g.setAttribute('at', at(this.#a, 3)); // where the thing is
    g.setAttribute('box', at(this.#b, 4)); // from here to there next to it, in lines. For a line: its two ends
    g.setAttribute('tint', at(this.#c, 4));
    g.setAttribute('what', at(this.#d, 2)); // which letter, and how thick a line is in pixels, or 0
    this.canvas = document.createElement('canvas');
    this.u = { map: { value: null }, half: { value: new Vector2(1, 1) }, line: { value: 0.01 }, snap: { value: 1 }, cell: { value: new Vector2() }, dot: { value: 1 } };
    this.mesh = new Mesh(g, new ShaderMaterial({
      uniforms: this.u, transparent: true, depthTest: false, depthWrite: false, blending: CustomBlending, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor,
      vertexShader: `attribute vec3 at; attribute vec4 box, tint; attribute vec2 what; uniform vec2 half0, cell; uniform float line, snap, dot1; varying vec2 uv0; varying vec4 ink;
        void main() {
          vec4 p = projectionMatrix * viewMatrix * vec4(at, 1.); gl_Position = vec4(2., 2., 2., 1.); if (p.w <= 0.) return;
          vec2 one = line * vec2(projectionMatrix[0][0], projectionMatrix[1][1]) * half0, mid = p.xy / p.w * half0, q; // everything in pixels from the middle of the picture
          if (snap > .5) mid = floor(mid + .5);
          if (what.y > 0.) { vec2 a = box.xy * one, d = box.zw * one - a, n = normalize(vec2(-d.y, d.x) + 1e-6); q = a + d * position.x + n * (position.y - .5) * what.y * dot1; }
          else { vec2 a = box.xy * one, b = box.zw * one; if (snap > .5) { a = floor(a + .5); b = a + floor(b - box.xy * one + .5); } q = mix(a, b, position.xy); }
          gl_Position = vec4((mid + q) / half0, 0., 1.);
          float i = what.x; uv0 = (vec2(mod(i, ${COLS}.), floor(i / ${COLS}.)) + vec2(position.x, 1. - position.y)) * cell; if (what.y > 0.) uv0 = (vec2(mod(i, ${COLS}.), floor(i / ${COLS}.)) + .5) * cell;
          ink = vec4(tint.rgb, 1.) * tint.a;
        }`,
      fragmentShader: 'uniform sampler2D map; varying vec2 uv0; varying vec4 ink; void main() { gl_FragColor = ink * texture2D(map, uv0).a; }',
    }));
    this.u.half0 = this.u.half;
    this.u.dot1 = this.u.dot;
    this.mesh.frustumCulled = false;
    this.scene.add(this.mesh);
    this.scene.matrixWorldAutoUpdate = false;
  }

  /** The picture with all letters, one line px pixels high. fine: for a headset, where they never sit on whole pixels. */
  #draw(px, fine) {
    const high = fine ? 64 : px, { canvas } = this, pen = canvas.getContext('2d'), size = Math.round(high * 0.86);
    pen.font = `700 ${size}px ${FONT}`;
    const wide = Math.ceil(pen.measureText('M').width);
    this.wide = wide / high;
    canvas.width = COLS * wide;
    canvas.height = ROWS * high;
    Object.assign(pen, { font: `700 ${size}px ${FONT}`, fillStyle: '#fff', strokeStyle: '#fff', textAlign: 'center', textBaseline: 'alphabetic', lineWidth: Math.max(1.4, high * 0.09) });
    [...CHARS].forEach((c, i) => pen.fillText(c, (i % COLS + 0.5) * wide, (Math.floor(i / COLS) + 0.78) * high));
    const cell = (k, f) => { pen.save(); pen.translate((k + 0.5) * wide, (ROWS - 0.5) * high); f(wide * 0.46); pen.restore(); }, path = (l, full) => { pen.beginPath(); l.forEach(([x, y], i) => (i ? pen.lineTo(x, y) : pen.moveTo(x, y))); pen.closePath(); if (full) pen.fill(); else pen.stroke(); };
    cell(SIGNS.diamond, (r) => path([[0, -r], [r * 0.86, 0], [0, r], [-r * 0.86, 0]].map((p) => p.map((x) => x * 0.88))));
    cell(SIGNS.full, (r) => path([[0, -r], [r * 0.86, 0], [0, r], [-r * 0.86, 0]], true));
    cell(SIGNS.circle, (r) => { pen.beginPath(); pen.arc(0, 0, r * 0.92, 0, 7); pen.fill(); });
    cell(SIGNS.square, (r) => path([[-1, -1], [1, -1], [1, 1], [-1, 1]].map((p) => p.map((x) => x * r * 0.86)), true));
    cell(SIGNS.field, () => pen.fillRect(-wide / 2, -high / 2, wide, high));
    cell(SIGNS.corners, (r) => { for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { pen.beginPath(); pen.moveTo(x * r * 0.5, y * r); pen.lineTo(x * r, y * r); pen.lineTo(x * r, y * r * 0.5); pen.stroke(); } });
    cell(SIGNS.cross, (r) => { for (const [x, y] of [[1, 0], [0, 1]]) { pen.beginPath(); pen.moveTo(-x * r, -y * r); pen.lineTo(x * r, y * r); pen.stroke(); } });
    this.map?.dispose();
    this.map = new CanvasTexture(canvas);
    Object.assign(this.map, { premultiplyAlpha: true, flipY: false, generateMipmaps: fine, minFilter: fine ? LinearMipmapLinearFilter : NearestFilter, magFilter: fine ? LinearFilter : NearestFilter, anisotropy: 1 });
    this.u.map.value = this.map;
    this.u.cell.value.set(1 / COLS, 1 / ROWS);
    this.#px = fine ? -1 : px;
  }

  /** A new picture begins. high: how high a line is, in pixels, or for a headset { angle: in radians }. size: of the picture, camera: what sees it. */
  begin(high, size, camera) {
    const fine = typeof high === 'object', px = fine ? -1 : Math.max(8, Math.round(high));
    if (px !== this.#px) this.#draw(px, fine);
    this.n = 0;
    this.line = this.u.line.value = fine ? high.angle : px / size.y * 2 / camera.projectionMatrix.elements[5];
    this.u.snap.value = fine ? 0 : 1;
    this.u.dot.value = fine ? 2.4 : Math.max(1, px / 15);
  }

  #put(p, x0, y0, x1, y1, color, alpha, letter, thick = 0) {
    const i = this.n;
    if (i >= MOST) return;
    this.n++;
    this.#a.set([p.x, p.y, p.z], 3 * i);
    this.#b.set([x0, y0, x1, y1], 4 * i);
    _c.set(color).convertLinearToSRGB(); // as it is on the page
    this.#c.set([_c.r, _c.g, _c.b, alpha], 4 * i);
    this.#d.set([letter, thick], 2 * i);
  }

  /** One line of text next to a spot. x, y: where its left end stands, in lines, y upward. big: how many lines high. */
  text(p, x, y, text, color, alpha = 1, big = 1) {
    const w = this.wide * big;
    for (const c of text) { const k = AT.get(c) ?? AT.get(c.toUpperCase()) ?? 0; if (k) this.#put(p, x, y, x + w, y + big, color, alpha, k); x += w; }
    return x;
  }
  /** A sign on the spot, or next to it. r: how large, in lines. */
  sign(p, what, r, color, alpha = 1, x = 0, y = 0) { const w = r * this.wide; this.#put(p, x - w, y - r, x + w, y + r, color, alpha, FIRST + SIGNS[what]); }
  field(p, x0, y0, x1, y1, color, alpha = 1) { this.#put(p, x0, y0, x1, y1, color, alpha, FIRST + SIGNS.field); }
  line2(p, x0, y0, x1, y1, color, alpha = 1, thick = 1) { this.#put(p, x0, y0, x1, y1, color, alpha, FIRST + SIGNS.field, thick); }

  /** Everything is written: over to the graphics card. */
  end() {
    const { attributes } = this.geometry;
    this.geometry.instanceCount = this.n;
    for (const k of ['at', 'box', 'tint', 'what']) { const a = attributes[k]; a.clearUpdateRanges(); a.addUpdateRange(0, this.n * a.itemSize); a.needsUpdate = true; }
  }

  /** Lays it over a finished picture. to: the picture, or null for the screen. half: half as many pixels as that has. */
  draw(renderer, camera, to, w, h) {
    const was = renderer.getRenderTarget(), auto = renderer.autoClear;
    this.u.half.value.set(w / 2, h / 2);
    renderer.setRenderTarget(to);
    renderer.autoClear = false;
    renderer.render(this.scene, camera);
    renderer.autoClear = auto;
    renderer.setRenderTarget(was);
  }
}
