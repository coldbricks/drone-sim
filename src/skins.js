// Photographed surfaces: brick, concrete, wood, roofing and so on. A small set comes with the program, tools/skins.py makes sharper ones. They lie on the graphics card as two stacks of
// pictures: color with height, and which way it leans with how rough it is and how much light gets into its corners. The height makes joints and
// boards really deep: a look goes on until it meets the surface, and the sun throws small shadows in there.
import { LinearFilter, LinearMipmapLinearFilter, NoBlending, NoColorSpace, RepeatWrapping, SRGBColorSpace, ShaderMaterial, Texture, WebGLArrayRenderTarget } from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import LIST from './skins.json' with { type: 'json' };

const n = (x) => (Number.isInteger(x) ? `${x}.` : `${x}`);
/** name -> its place in the stacks. */
export const PIC = Object.fromEntries(LIST.map((s, i) => [s.name, i]));

export const PHOTO = /* glsl */`
  uniform highp sampler2DArray skinA, skinB; uniform float skinsOn;
  ${LIST.map((s, i) => `const int P_${s.name.toUpperCase()} = ${i};`).join(' ')}
  const vec4 SKIN[${LIST.length}] = vec4[${LIST.length}](${LIST.map((s) => `vec4(${n(s.w)}, ${n(s.h)}, ${n(s.relief)}, ${n(s.rough)})`).join(', ')}); // how wide and high in meters, how deep, how rough
  const vec3 MEAN[${LIST.length}] = vec3[${LIST.length}](${LIST.map((s) => `vec3(${s.mean.map(n).join(', ')})`).join(', ')});
  struct Skin { vec3 color; float rough, metal, shut, lit; vec3 lean; }; // shut: how much of the sky gets in, lit: how much of the sun; lean: the way it faces along U, V and N
  /** One surface. uv: where, in meters; dx, dy: how that changes from pixel to pixel; eye, sun: the way there along U, V and N. deep: how much of its depth to use. */
  Skin photo(int k, vec2 uv, vec2 dx, vec2 dy, vec3 eye, vec3 sun, float deep) {
    vec4 s = SKIN[k]; vec2 at = uv / s.xy; dx /= s.xy; dy /= s.xy; float px = max(length(dx) * s.x, length(dy) * s.x), relief = s.z * deep, lit = 1.;
    float close = smoothstep(relief * .9, relief * .25, px) * smoothstep(.02, .10, eye.z);
    if (close > 0. && relief > .0015) {
      float lod = max(0., log2(px / s.x * float(textureSize(skinA, 0).x))), count = mix(30., 9., eye.z), h = 1., part = 1. / count; vec2 go = -eye.xy / max(eye.z, .12) * relief / s.xy * part * close;
      float now = textureLod(skinA, vec3(at, k), lod).a, was = now;
      for (int i = 0; i < 30; i++) { if (now >= h) break; h -= part; at += go; was = now; now = textureLod(skinA, vec3(at, k), lod).a; }
      float a = now - h, b = h + part - was; at -= go * clamp(a / max(a + b, 1e-4), 0., 1.);
      if (sun.z > .02) { // does the relief itself keep the sun off this spot?
        float base = textureLod(skinA, vec3(at, k), lod).a, most = 0.; vec2 up = sun.xy / max(sun.z, .15) * relief / s.xy * close;
        for (int i = 1; i <= 9; i++) { float t = float(i) / 9. * (1. - base + .02); most = max(most, (textureLod(skinA, vec3(at + up * t, k), lod).a - base - t) / (.06 + .25 * t)); }
        lit = 1. - close * clamp(most, 0., 1.);
      }
    }
    vec4 c = textureGrad(skinA, vec3(at, k), dx, dy), b = textureGrad(skinB, vec3(at, k), dx, dy); vec2 l = b.xy * 2. - 1.;
    return Skin(c.rgb, b.z, 0., b.w, lit, vec3(l, sqrt(max(.04, 1. - dot(l, l)))));
  }
  /** The same surface in another color. */
  vec3 dye(vec3 c, int k, vec3 tint, float much) { const vec3 L = vec3(.2126, .7152, .0722); vec3 own = c / MEAN[k]; return mix(c, tint * min(mix(vec3(dot(c, L) / dot(MEAN[k], L)), own, .3), vec3(2.2)), much); }`;

export class Skins {
  uniforms = { skinA: { value: null }, skinB: { value: null }, skinsOn: { value: 0 } };

  /** most: how many pixels wide they may be. At 2048 they take 1.2 GB of the graphics card's memory, at 1024 a quarter of that. */
  constructor(renderer, most = 2048) { Object.assign(this, { renderer, most }); }

  #stack(size) {
    const { renderer } = this, stack = (colorSpace) => {
      const t = new WebGLArrayRenderTarget(size, size, LIST.length, { depthBuffer: false });
      Object.assign(t.texture, { colorSpace, wrapS: RepeatWrapping, wrapT: RepeatWrapping, magFilter: LinearFilter, minFilter: LinearMipmapLinearFilter, generateMipmaps: false, anisotropy: 16, mipmaps: Array.from({ length: Math.log2(size) + 1 }, () => ({})) });
      renderer.initRenderTarget(t);
      return t;
    };
    this.stacks = [stack(SRGBColorSpace), stack(NoColorSpace)];
    this.uniforms.skinA.value = this.stacks[0].texture;
    this.uniforms.skinB.value = this.stacks[1].texture;
  }

  /** Fetches them all. They are unpacked beside the picture and handed over one at a time, so nothing stops for long. */
  load(from = 'skins/') {
    return this.loading ??= (async () => {
      const u = { color: { value: null }, lean: { value: null }, high: { value: null }, second: { value: false } };
      const copy = new FullScreenQuad(new ShaderMaterial({ uniforms: u, depthTest: false, depthWrite: false, blending: NoBlending, vertexShader: 'varying vec2 at;void main(){at=uv;gl_Position=vec4(position.xy,0.,1.);}',
        fragmentShader: `varying vec2 at; uniform sampler2D color, lean, high; uniform bool second;
          void main() { vec4 h = texture2D(high, at); if (second) { gl_FragColor = vec4(texture2D(lean, at).rgb, h.g); return; } vec3 c = texture2D(color, at).rgb; gl_FragColor = vec4(mix(c / 12.92, pow((c + .055) / 1.055, vec3(2.4)), step(.04045, c)), h.r); }` }));
      const picture = async (name) => {
        const r = await fetch(`${from}${name}.jpg`);
        if (!r.ok) throw new Error(`The surface ${name} is missing`);
        const t = new Texture(await createImageBitmap(await r.blob(), { imageOrientation: 'flipY', premultiplyAlpha: 'none', colorSpaceConversion: 'none' }));
        Object.assign(t, { flipY: false, generateMipmaps: false, minFilter: LinearFilter, needsUpdate: true });
        return t;
      };
      let line = Promise.resolve();
      await Promise.all(LIST.map(async ({ name }, i) => {
        const three = await Promise.all(['_c', '_n', '_h'].map((end) => picture(name + end)));
        await (line = line.then(async () => {
          await new Promise(requestAnimationFrame);
          const { renderer } = this, was = renderer.getRenderTarget();
          if (!this.stacks) this.#stack(Math.min(this.most, three[0].image.width));
          [u.color.value, u.lean.value, u.high.value] = three;
          this.stacks.forEach((s, k) => { u.second.value = k === 1; renderer.setRenderTarget(s, i); copy.render(renderer); });
          renderer.setRenderTarget(was);
          for (const t of three) { t.image.close(); t.dispose(); }
        }));
      }));
      const { renderer } = this, gl = renderer.getContext();
      for (const s of this.stacks) { renderer.state.bindTexture(gl.TEXTURE_2D_ARRAY, renderer.properties.get(s.texture).__webglTexture); gl.generateMipmap(gl.TEXTURE_2D_ARRAY); }
      copy.material.dispose();
      copy.dispose();
      this.uniforms.skinsOn.value = 1;
    })();
  }
}
