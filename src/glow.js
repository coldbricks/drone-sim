// The light of street lamps and headlights at night. Once per picture they are drawn from straight above into a small map of the surroundings: how much light there is at every spot, and how high the ground below it is.
// Whatever is drawn after that looks up its own spot there: the road, walls, trees, cars and rubble. So hundreds of lamps cost no more than one, and their light lies on everything the way the ground happens to be.
import { ClampToEdgeWrapping, Color, CustomBlending, HalfFloatType, LinearFilter, OneFactor, OrthographicCamera, RGBAFormat, Scene, ShaderMaterial, Vector4, WebGLRenderTarget } from 'three';

export const SPAN = 240, SIDE = 1024; // so far around one it reaches, in meters, and how many dots the map has along a side
const _c = new Color();

/** What everything that is lit has to know. glowBox: x and z of the middle, the height the numbers count from, and how far it reaches, or 0 when there is none. */
export const RIM = 'uniform vec4 glowBox; float glowRim(vec3 p) { vec2 q = abs(p.xz - glowBox.xz) / max(glowBox.w, 1.); return glowBox.w > 0. ? 1. - smoothstep(.84, .97, max(q.x, q.y)) : 0.; }'; // 1 where the map knows it all, 0 beyond it
export const GLOW = /* glsl */`
  uniform sampler2D glowMap; ${RIM}
  vec3 glowing(vec3 p, vec3 n) {
    float rim = glowRim(p); if (rim <= 0.) return vec3(0.);
    vec2 at = (p.xz - glowBox.xz) / glowBox.w * .5 + .5; vec4 l = textureLod(glowMap, at, 0.); float sum = l.r + l.g + l.b; if (sum < 1e-4) return vec3(0.);
    float high = p.y - glowBox.y - l.a / sum, e = 2.5 / ${SIDE.toFixed(1)}, wall = length(n.xz), side = .5; // what stands upright gets it from where it is brighter
    if (wall > .3) { vec3 one = vec3(1.); vec2 g = vec2(dot(textureLod(glowMap, at + vec2(e, 0.), 0.).rgb, one) - dot(textureLod(glowMap, at - vec2(e, 0.), 0.).rgb, one), dot(textureLod(glowMap, at + vec2(0., e), 0.).rgb, one) - dot(textureLod(glowMap, at - vec2(0., e), 0.).rgb, one)); side = .22 + .78 * max(0., dot(n.xz, g) / (length(g) * wall + 1e-4)); }
    return l.rgb * rim * (1. - smoothstep(5., 9.5, high)) * smoothstep(-4., -1.5, high) * mix(max(n.y, 0.), side, wall);
  }`;

/** For the shapes that are drawn into the map: from a spot in the scene to its place there. */
export const ONTO = 'uniform vec4 glowBox; varying float vGlowHigh; vec4 onto(vec3 w) { vGlowHigh = w.y - glowBox.y; return vec4((w.xz - glowBox.xz) / glowBox.w, 0., 1.); }';
export const INTO = 'varying float vGlowHigh; vec4 into(vec3 l) { return vec4(l, (l.r + l.g + l.b) * vGlowHigh); }';

export class Glow {
  scene = new Scene();
  #parts = []; // [what is drawn, the group its numbers belong to]

  constructor(renderer) {
    this.renderer = renderer;
    this.target = new WebGLRenderTarget(SIDE, SIDE, { type: HalfFloatType, format: RGBAFormat, minFilter: LinearFilter, magFilter: LinearFilter, wrapS: ClampToEdgeWrapping, wrapT: ClampToEdgeWrapping, depthBuffer: false, generateMipmaps: false });
    this.uniforms = { glowMap: { value: this.target.texture }, glowBox: { value: new Vector4() } };
    this.camera = new OrthographicCamera();
    this.scene.matrixWorldAutoUpdate = false;
  }

  /** The same material for every shape that goes into the map: the light of one adds to that of the next. */
  material(o) { return new ShaderMaterial({ transparent: true, depthTest: false, depthWrite: false, side: 2, blending: CustomBlending, blendSrc: OneFactor, blendDst: OneFactor, blendSrcAlpha: OneFactor, blendDstAlpha: OneFactor, ...o, uniforms: { ...o.uniforms, ...this.uniforms } }); }

  /** mesh: a shape with such a material, group: where its numbers count from. */
  add(mesh, group) { Object.assign(mesh, { frustumCulled: false, matrixAutoUpdate: false, matrixWorldAutoUpdate: false }); this.#parts.push([mesh, group]); this.scene.add(mesh); }

  /** Once per picture, before anything else is drawn. eye: what it lies around, dark: is it night? */
  draw(eye, dark) {
    const { renderer, target, uniforms } = this, box = uniforms.glowBox.value, some = dark > 0.02 && this.#parts.filter(([m, group]) => { m.visible = group.visible && m.geometry.instanceCount > 0; if (m.visible) m.matrixWorld.copy(group.matrixWorld); return m.visible; }).length > 0;
    if (!some) { box.w = 0; return; }
    const dot = 2 * SPAN / SIDE;
    box.set(Math.round(eye.x / dot) * dot, eye.y, Math.round(eye.z / dot) * dot, SPAN); // in whole dots, or the light would shimmer while one flies
    box.y = Math.round(eye.y);
    const was = renderer.getRenderTarget(), xr = renderer.xr.enabled, auto = renderer.autoClear, a = renderer.getClearAlpha();
    renderer.getClearColor(_c);
    renderer.xr.enabled = false;
    renderer.autoClear = true;
    renderer.setClearColor(0, 0);
    renderer.setRenderTarget(target);
    renderer.render(this.scene, this.camera);
    renderer.setRenderTarget(was);
    renderer.setClearColor(_c, a);
    renderer.autoClear = auto;
    renderer.xr.enabled = xr;
  }
}
