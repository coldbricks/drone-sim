// The airspace around here as glass walls in the sky, where the FAA draws lines on a chart: blue for Class B, magenta for Class C, both dashed for Class D and what is Class E down to the ground. Lines every 500 feet, floors and ceilings,
// and a bright seam where a wall meets the ground. They are laid over the finished picture and look up for themselves what stands in front of them, so their colors are the ones of the chart in any light.
import { BufferAttribute, BufferGeometry, Color, CustomBlending, DoubleSide, Group, Matrix4, Mesh, OneFactor, OneMinusSrcAlphaFactor, ShaderMaterial, ShapeUtils, Vector2, Vector3 } from 'three';
import { FOOT, away } from './sky.js';

export const COLORS = { B: 0x5e8df6, C: 0xd822ff, D: 0x5e8df6, E: 0xd822ff, P: 0xfe930d, R: 0xfe930d }, DASHED = { D: true, E: true };
const REACH = 42000, OPEN = 700, _m = new Matrix4(), _v = new Vector3(), _c = new Color();

/** The walls of one airspace: { at: [lon, lat, height over sea level ...], one of them three numbers, index, line: [meters along, over the floor, under the ceiling], cap: 1 for a floor or a ceiling }. low, high: in meters over sea level. What has no end up there fades out: line is then [.., 2e4 and what is left, ..].
 *  bottom: how low a wall goes that stands on the ground. */
export function walls({ shapes, low, high, ground }, bottom = -60) {
  const at = [], line = [], cap = [], index = [], from = ground ? bottom : low, to = high ?? low + OPEN, up = to - from;
  for (const shape of shapes) {
    for (const ring of shape) {
      let far = 0;
      for (let i = 0; i < ring.length - 1; i++) {
        const [a, b] = [ring[i], ring[i + 1]], long = Math.hypot(...away({ lon: a[0], lat: a[1] }, { lon: b[0], lat: b[1] })), n = at.length / 3;
        if (long < 0.5) continue;
        for (const [p, x] of [[a, far], [b, far + long]]) for (const [h, over] of [[from, 0], [to, up]]) { at.push(p[0], p[1], h); line.push(x, (high === null ? 2e4 : 0) + (ground ? 1e4 : over), up - over); cap.push(0); }
        index.push(n, n + 2, n + 3, n, n + 3, n + 1);
        far += long;
      }
    }
    const [o] = shape[0], flat = shape.map((r) => r.slice(0, -1).map(([x, y]) => new Vector2(...away({ lon: o[0], lat: o[1] }, { lon: x, lat: y })))), all = flat.flat(), faces = ShapeUtils.triangulateShape(flat[0], flat.slice(1)), pts = shape.flatMap((r) => r.slice(0, -1));
    for (const [h, is] of [[from, !ground], [to, high !== null]]) {
      if (!is) continue;
      const n = at.length / 3;
      pts.forEach((p, i) => { at.push(p[0], p[1], h); line.push(all[i].x, all[i].y, 0); cap.push(1); });
      for (const f of faces) index.push(...f.map((i) => n + i));
    }
  }
  return { at, line, cap, index };
}

function shape({ at, line, tint, kind, index }) {
  const g = new BufferGeometry();
  for (const [k, a, m] of [['position', at, 3], ['line', line, 3], ['tint', tint, 3], ['kind', kind, 2]]) g.setAttribute(k, new BufferAttribute(new Float32Array(a), m));
  g.setIndex(index);
  return g;
}

export class Walls {
  group = new Group();
  lines = new Group(); // the grid for drones
  #home = new Matrix4();
  #laid = new Matrix4();
  #key = null;
  #grid = '';

  /** depth: the uniforms of finish.js that say how far away everything in the picture is, and the code that reads them. */
  constructor(world, { DEPTH, u }) {
    this.world = world;
    this.group.matrixAutoUpdate = this.lines.matrixAutoUpdate = false;
    this.much = { value: 0 };
    this.material = new ShaderMaterial({
      transparent: true, depthTest: false, depthWrite: false, side: DoubleSide, blending: CustomBlending, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor,
      uniforms: { depth: u.depth, lens: u.lens, ndc: u.ndc, small: u.small, much: this.much },
      vertexShader: 'attribute vec3 line, tint; attribute vec2 kind; varying vec3 vLine, vTint, from; varying vec2 vKind; varying vec4 clip; void main() { vLine = line; vTint = tint; vKind = kind; vec4 p = modelMatrix * vec4(position, 1.); from = p.xyz - cameraPosition; clip = gl_Position = projectionMatrix * viewMatrix * p; clip.z = -(viewMatrix * p).z; }',
      fragmentShader: `${DEPTH.replace('varying vec2 spot;', '')} uniform float much; varying vec3 vLine, vTint, from; varying vec2 vKind; varying vec4 clip;
        float ruled(float x, float wide) { float w = fwidth(x); return smoothstep(wide, wide - 1., abs(fract(x - .5) - .5) / max(w, 1e-6)) * smoothstep(.5, .12, w); } // a line at every whole number, as long as they are not too close together
        void main() {
          float far = length(from), behind = away(clip.xy / clip.w * .5 + .5) - clip.z + (vKind.x > 1.5 ? 2. + .02 * clip.z : 0.); vec3 n = normalize(cross(dFdx(from), dFdy(from))); float side = abs(dot(n, from / far)); // how far behind it the rest of the world is
          float hidden = behind < 0. ? 0. : 1., a, seam = 0.;
          if (vKind.x > 1.5) { vec2 e = min(vLine.xy, 1. - vLine.xy) / fwidth(vLine.xy); a = .06 + .75 * smoothstep(2.4, 1.2, min(e.x, e.y)); side = 1.; far = min(far, 12000.); } // a square of the grid for drones
          else if (vKind.x > .5) a = .008 + .055 * max(ruled(vLine.x / 1852., 1.1), ruled(vLine.y / 1852., 1.1)); // a floor or a ceiling, with a line every nautical mile
          else {
            bool ends = vLine.y < 2e4; float up = ends ? vLine.y : vLine.y - 2e4, w = fwidth(vLine.z); if (up > 9e3) up = 1e4; float feet = vLine.z / 152.4, dash = vKind.y > .5 ? smoothstep(.02, .0, abs(fract(vLine.x / 900.) - .5) - .3) : 1.;
            a = .022 + .085 * ruled(feet, 1.1) * dash + .05 * ruled(vLine.x / 1852., 1.1);
            a += .72 * dash * max(ends ? smoothstep(2.6, 1.4, vLine.z / w) : 0., smoothstep(2.6, 1.4, up / w)); // its rims
            if (!ends) a *= smoothstep(0., 500., vLine.z);
            seam = smoothstep(1., 0., behind / (4. + far * .012)) * hidden;
          }
          a = min(1., a / mix(1., max(side, .3), .8) + .55 * seam) * smoothstep(3., 60., far) * exp(-far * far / 9e8) * hidden * (vKind.x > 1.5 ? 1. : much);
          if (a < .002) discard;
          gl_FragColor = vec4(vTint * a, a);
        }`,
    });
  }

  /** Builds the walls that are close enough to be seen, when they are not the ones that stand there. sea: how high sea level is over the ellipsoid. */
  set(sky, { lat, lon }) {
    const key = `${sky.version} ${Math.round(lat * 8)} ${Math.round(lon * 8)}`;
    if (key === this.#key) return;
    this.#key = key;
    this.group.clear();
    this.mesh?.geometry.dispose();
    this.mesh = null;
    const x = REACH / 111320 / Math.cos(lat * Math.PI / 180), y = REACH / 110950, near = sky.spaces.filter(({ box }) => box[0] < lon + x && box[2] > lon - x && box[1] < lat + y && box[3] > lat - y), at = [], line = [], tint = [], kind = [], index = [], sea = sky.sea ?? 0;
    for (const s of near) {
      const w = walls(s), n = at.length / 3, c = _c.set(COLORS[s.class] ?? 0x9aa3ab).convertLinearToSRGB();
      for (let i = 0; i < w.at.length; i += 3) { this.world.toWorld(w.at[i + 1], w.at[i], w.at[i + 2] + sea, _v); at.push(_v.x, _v.y, _v.z); tint.push(c.r, c.g, c.b); kind.push(w.cap[i / 3], DASHED[s.class] ? 1 : 0); }
      for (const v of w.line) line.push(v);
      for (const i of w.index) index.push(n + i);
    }
    if (!index.length) return;
    this.mesh = Object.assign(new Mesh(shape({ at, line, tint, kind, index }), this.material), { frustumCulled: false });
    this.group.add(this.mesh);
    this.#home.copy(this.world.geo.matrixWorld).invert();
  }

  /** The squares that say how high a drone may go. list: [[lon, lat: the middle, h: how high it lies over the ellipsoid, color]], per: so many of them in one degree. */
  grid(list, per) {
    const key = list.map((q) => q.join()).join(' ');
    if (key === this.#grid) return;
    this.#grid = key;
    this.squares?.geometry.dispose();
    this.squares?.removeFromParent();
    this.squares = null;
    if (!list.length) return;
    const at = [], line = [], tint = [], kind = [], index = [], r = 0.485 / per;
    for (const [lon, lat, h, color] of list) { const n = at.length / 3, c = _c.set(color).convertLinearToSRGB(); for (const [x, y] of [[0, 0], [1, 0], [1, 1], [0, 1]]) { this.world.toWorld(lat + (2 * y - 1) * r, lon + (2 * x - 1) * r, h, _v); at.push(_v.x, _v.y, _v.z); line.push(x, y, 0); tint.push(c.r, c.g, c.b); kind.push(2, 0); } index.push(n, n + 1, n + 2, n, n + 2, n + 3); }
    this.squares = Object.assign(new Mesh(shape({ at, line, tint, kind, index }), this.material), { frustumCulled: false });
    this.lines.add(this.squares);
    this.#laid.copy(this.world.geo.matrixWorld).invert();
  }

  /** They stay where they are on Earth, however the middle of the scene moves. */
  tick(on, dt) {
    this.much.value += ((on ? 1 : 0) - this.much.value) * (1 - Math.exp(-dt / 0.35));
    this.group.visible = this.much.value > 0.01 && Boolean(this.mesh);
    this.lines.visible = Boolean(this.squares);
    if (this.group.visible) { this.group.matrix.multiplyMatrices(this.world.geo.matrixWorld, this.#home); this.group.updateMatrixWorld(true); }
    if (this.lines.visible) { this.lines.matrix.multiplyMatrices(this.world.geo.matrixWorld, this.#laid); this.lines.updateMatrixWorld(true); }
  }
}
