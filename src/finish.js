// The last steps of a picture while something is being smashed: corners and gaps between rubble get less light from the sky (M. McGuire, "Scalable
// Ambient Obscurance", 2012), dust and fire are laid over it, what is brighter than white glows a little, and then it is developed. While nothing
// is built the scene goes straight to the screen instead.
import { DepthTexture, HalfFloatType, LinearFilter, LinearMipmapLinearFilter, NearestFilter, NoBlending, RedFormat, ShaderMaterial, UnsignedIntType, Vector2, Vector3, Vector4, WebGLRenderTarget } from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { DEVELOP } from './light.js';

const DEPTH = /* glsl */`
  varying vec2 spot; uniform sampler2D depth; uniform vec2 lens, small; // near and far; how many pixels the small pictures have
  float away(vec2 at) { float d = textureLod(depth, at, 0.).r; return lens.x * lens.y / (lens.y - d * (lens.y - lens.x)); }`;

const SHADE = /* glsl */`${DEPTH}
  uniform vec2 open, px; uniform vec4 zone; // how wide the picture is at one meter, one pixel; where it matters: a ball, as the camera sees it
  vec3 eyeAt(vec2 at) { return vec3((at * 2. - 1.) * open, -1.) * away(at); }
  void main() {
    vec3 p = eyeAt(spot); float r = .9, inside = 1. - smoothstep(zone.w * .75, zone.w, distance(p, zone.xyz)), wide = r / -p.z / open.y * .5;
    gl_FragColor = vec4(1.); if (inside <= 0. || wide < .0025) return;
    vec3 l = p - eyeAt(spot - vec2(px.x, 0.)), o = eyeAt(spot + vec2(px.x, 0.)) - p, d = p - eyeAt(spot - vec2(0., px.y)), u = eyeAt(spot + vec2(0., px.y)) - p;
    vec3 n = normalize(cross(abs(l.z) < abs(o.z) ? l : o, abs(d.z) < abs(u.z) ? d : u)); wide = min(wide, .12);
    float turn = 6.2831853 * fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))), sum = 0.;
    for (int i = 0; i < 16; i++) {
      float k = (float(i) + .5) / 16., a = turn + k * 6.2831853 * 5.; vec3 v = eyeAt(spot + vec2(cos(a) * open.y / open.x, sin(a)) * wide * k) - p; float vv = dot(v, v), f = max(r * r - vv, 0.);
      sum += f * f * f * max(0., (dot(v, n) - .012 - .002 * -p.z) / (.02 + vv));
    }
    gl_FragColor = vec4(mix(1., max(0., 1. - sum * 4.2 / (r * r * r * r * r * r * 16.)), inside * smoothstep(.0025, .006, wide)));
  }`;

/** Evens out the grain of the small pictures, but not across edges. */
const SOFTEN = /* glsl */`${DEPTH}
  uniform sampler2D pic;
  void main() {
    vec2 px = 1. / small; float z = away(spot), all = 0.; vec4 sum = vec4(0.);
    for (int y = -1; y < 3; y++) for (int x = -1; x < 3; x++) { vec2 at = spot + (vec2(x, y) - .5) * px; float w = 1. / (.01 + abs(away(at) - z) / z); sum += textureLod(pic, at, 0.) * w; all += w; }
    gl_FragColor = sum / all;
  }`;

/** What is brighter than white. */
const GLOW = /* glsl */`
  varying vec2 spot; uniform sampler2D pic, smoke; uniform vec2 px; uniform float smoking;
  void main() { vec3 c = vec3(0.); for (int i = 0; i < 4; i++) c += min(texture2D(pic, spot + (vec2(i & 1, i >> 1) * 2. - 1.) * px).rgb, vec3(9.)) * .25; if (smoking > 0.) { vec4 s = texture2D(smoke, spot); c = c * s.a + min(s.rgb, vec3(14.)); }
    float m = max(c.r, max(c.g, c.b)); gl_FragColor = vec4(c * max(0., m - 1.1) / max(m, 1e-4), 1.); }`;

const LAST = /* glsl */`${DEPTH} ${DEVELOP}
  uniform sampler2D pic, smoke, shade, glow; uniform float smoking, shading; uniform vec2 dots;
  vec4 up(sampler2D t, float z) { // from a small picture to the big one, not across edges
    vec2 p = spot * small - .5, i = floor(p), f = p - i; vec4 sum = vec4(0.); float all = 0.;
    for (int k = 0; k < 4; k++) { vec2 o = vec2(k & 1, k >> 1), at = (i + o + .5) / small, g = mix(1. - f, f, o); float w = (g.x * g.y + .002) / (.01 + abs(away(at) - z) / z); sum += textureLod(t, at, 0.) * w; all += w; }
    return sum / all;
  }
  void main() {
    vec3 c = texelFetch(pic, ivec2(gl_FragCoord.xy), 0).rgb; float z = away(spot);
    if (shading > 0.) { float a = up(shade, z).r; c *= mix(1., a, mix(.95, .55, smoothstep(.15, .9, dot(c, vec3(.2126, .7152, .0722))))); }
    if (smoking > 0.) { vec4 s = up(smoke, z); c = c * s.a + s.rgb; }
    vec3 g = vec3(0.); for (int l = 0; l < 6; l++) { vec2 o = exp2(float(l)) * .5 / dots; g += (textureLod(glow, spot + o, float(l)).rgb + textureLod(glow, spot - o, float(l)).rgb + textureLod(glow, spot + vec2(o.x, -o.y), float(l)).rgb + textureLod(glow, spot + vec2(-o.x, o.y), float(l)).rgb) * .25 * (l < 2 ? .10 : .055); }
    gl_FragColor = vec4(develop(c + g), 1.);
    #include <colorspace_fragment>
    gl_FragColor.rgb += (fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))) - .5) / 255.;
  }`;

const _v = new Vector3();

export class Finish {
  constructor(renderer, light) {
    this.renderer = renderer;
    this.raw = light.uniforms.raw;
    const u = this.u = { pic: { value: null }, depth: { value: null }, smoke: { value: null }, shade: { value: null }, glow: { value: null }, raw: { value: 0 }, lens: { value: new Vector2() }, small: { value: new Vector2() }, open: { value: new Vector2() }, px: { value: new Vector2() }, dots: { value: new Vector2() }, zone: { value: new Vector4() }, smoking: { value: 0 }, shading: { value: 0 } };
    this.quads = Object.fromEntries(Object.entries({ SHADE, SOFTEN, GLOW, LAST }).map(([k, fragmentShader]) => [k, new FullScreenQuad(new ShaderMaterial({ uniforms: u, vertexShader: 'varying vec2 spot; void main() { spot = uv; gl_Position = vec4(position.xy, 0., 1.); }', fragmentShader, depthTest: false, depthWrite: false, blending: NoBlending }))]));
  }

  /** The pictures it needs on the way, as big as the screen or half of it. */
  fit() {
    const { renderer, u } = this, size = renderer.getDrawingBufferSize(new Vector2());
    if (this.full?.width === size.x && this.full.height === size.y) return;
    for (const t of [this.full, this.half, this.soft, this.dim, this.dim2, this.bright]) { t?.depthTexture?.dispose(); t?.dispose(); }
    const make = (k, more) => new WebGLRenderTarget(Math.ceil(size.x / k), Math.ceil(size.y / k), { type: HalfFloatType, minFilter: LinearFilter, magFilter: LinearFilter, depthBuffer: false, ...more }), depth = new DepthTexture(size.x, size.y, UnsignedIntType);
    depth.minFilter = depth.magFilter = NearestFilter;
    this.full = make(1, { samples: 4, depthBuffer: true, depthTexture: depth });
    this.half = make(2);
    this.soft = make(2);
    this.dim = make(2, { format: RedFormat });
    this.dim2 = make(2, { format: RedFormat });
    this.bright = make(4, { generateMipmaps: true, minFilter: LinearMipmapLinearFilter });
    u.small.value.set(this.half.width, this.half.height);
    u.dots.value.set(this.bright.width, this.bright.height);
    u.px.value.set(1 / size.x, 1 / size.y);
    u.depth.value = depth;
  }

  #to(target, name, pic) { this.u.pic.value = pic.texture; this.renderer.setRenderTarget(target); this.quads[name].render(this.renderer); }

  /** Has the graphics card translate all of it before the first explosion needs it. */
  warm(smoke, camera) {
    const was = this.renderer.getRenderTarget();
    this.fit();
    this.#to(this.dim, 'SHADE', this.full);
    this.#to(this.dim2, 'SOFTEN', this.dim);
    smoke.draw(this.half, camera, this.full.depthTexture);
    this.#to(this.bright, 'GLOW', this.full);
    this.#to(null, 'LAST', this.full);
    this.renderer.setRenderTarget(was);
  }

  /** smoke: what is in the air. zone: { at, r }, where things are close together, in the scene, or null. */
  draw(scene, camera, smoke, zone) {
    const { renderer, u } = this;
    this.fit();
    this.raw.value = 1;
    renderer.setRenderTarget(this.full);
    renderer.render(scene, camera);
    this.raw.value = 0;
    u.lens.value.set(camera.near, camera.far);
    const e = camera.projectionMatrixInverse.elements;
    u.open.value.set(e[0], e[5]);
    u.smoking.value = smoke?.on ? 1 : 0;
    u.shading.value = zone ? 1 : 0;
    if (zone) {
      u.zone.value.set(..._v.copy(zone.at).applyMatrix4(camera.matrixWorldInverse).toArray(), zone.r);
      this.#to(this.dim, 'SHADE', this.full);
      this.#to(this.dim2, 'SOFTEN', this.dim);
      u.shade.value = this.dim2.texture;
    }
    if (smoke?.on) {
      smoke.draw(this.half, camera, this.full.depthTexture);
      this.#to(this.soft, 'SOFTEN', this.half);
      u.smoke.value = this.soft.texture;
    }
    this.#to(this.bright, 'GLOW', this.full);
    u.glow.value = this.bright.texture;
    this.#to(null, 'LAST', this.full);
  }
}
