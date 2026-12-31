// Winter: snow that lies on everything that looks up, and snow that falls.
import { BufferAttribute, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, ShaderMaterial, Vector3 } from 'three';
import { DEVELOP } from './develop.js';

const FLAKES = 14000, WIDE = 34; // so many, in a cube that wide around the eye

export const snowUniforms = () => ({ snow: { value: 0 } });

/** How much of it lies on a spot. tree: whether it is one, crumpled: how rough it is there. */
export const SNOW = /* glsl */`
  uniform float snow; const vec3 SNOWY = vec3(.150, .161, .176);
  float snowDice(vec3 p) { p = fract(p * .1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
  float snowGrain(vec3 p) { vec3 i = floor(p), f = p - i; f = f * f * (3. - 2. * f); vec2 e = vec2(0., 1.); return mix(mix(mix(snowDice(i), snowDice(i + e.yxx), f.x), mix(snowDice(i + e.xyx), snowDice(i + e.yyx), f.x), f.y), mix(mix(snowDice(i + e.xxy), snowDice(i + e.yxy), f.x), mix(snowDice(i + e.xyy), snowDice(i + 1.), f.x), f.y), f.z); }
  float snowed(vec3 p, vec3 n, float tree, float crumpled) {
    if (snow <= 0.) return 0.;
    float g = snowGrain(p * .9) * .5 + snowGrain(p * 3.7) * .3 + snowGrain(p * .17) * .35 - .55;
    float lies = smoothstep(.34, .66, n.y + g * mix(.22, .75, max(tree, crumpled)));
    if (tree > .01) { // in a tree it lies on the twigs, with dark in between
      float foot = length(fwidth(p)), b = snowGrain(p * vec3(2.3, 3.4, 2.3)) * .42 + mix(.5, snowGrain(p * vec3(6.7, 9.5, 6.7)), smoothstep(.16, .05, foot)) * .34 + mix(.5, snowGrain(p * 21.), smoothstep(.05, .015, foot)) * .24;
      lies = mix(lies, smoothstep(.5, .62, b + .2 * n.y) * .86, tree);
    }
    return snow * lies;
  }`;

/** The flakes. They hang in a cube that goes along with the eye, so there are always as many. */
export class Flakes {
  constructor(scene, light) {
    const g = new InstancedBufferGeometry(), a = new Float32Array(4 * FLAKES);
    for (let i = 0; i < a.length; i++) a[i] = Math.random();
    g.setAttribute('position', new BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    g.setAttribute('dice', new InstancedBufferAttribute(a, 4));
    g.instanceCount = 0;
    const l = light.uniforms, u = this.u = { eye: { value: new Vector3() }, drift: { value: new Vector3() }, go: { value: new Vector3() }, thick: { value: 0 }, wet: { value: 0 }, bright: { value: new Vector3() }, raw: l.raw, lampAt: l.lampAt, lampWay: l.lampWay, lampLight: l.lampLight, heatOn: l.heatOn, warmth: l.warmth };
    this.mesh = new Mesh(g, new ShaderMaterial({ uniforms: u, transparent: true, depthWrite: false,
      vertexShader: /* glsl */`attribute vec4 dice; uniform vec3 eye, drift, go; uniform float thick, wet; varying vec2 at; varying float shine; varying vec3 there;
        void main() {
          vec3 p = mod(dice.xyz * ${WIDE}. + drift * (.75 + .5 * dice.w) - eye, ${WIDE}.) - ${WIDE / 2}.; // around the eye
          float far = length(p), size = (.0035 + .006 * dice.w * dice.w) * mix(1., .42, wet); at = position.xy; there = eye + p;
          vec4 v = viewMatrix * vec4(there, 1.); vec3 run = mat3(viewMatrix) * go; vec2 way = run.xy - v.xy / v.z * run.z; float l = length(way); // while the picture is taken it moves, so it draws a streak
          size = max(size, -v.z * .00085); vec2 a = l > 1e-4 ? way / l : vec2(0., 1.), b = vec2(a.y, -a.x);
          v.xy += b * position.x * size + a * position.y * (size + l * .5); shine = mix(size0(size, l), .3, wet) * smoothstep(${WIDE / 2}., ${WIDE / 2 - 5}., far) * smoothstep(.5, 1.4, far);
          gl_Position = -v.z < .3 ? vec4(2., 2., 2., 1.) : projectionMatrix * v;
        }`.replace('void main()', 'float size0(float s, float l) { return s / (s + .35 * l) * min(1., .011 / s); }\n        void main()'),
      fragmentShader: /* glsl */`varying vec2 at; varying float shine; varying vec3 there; uniform vec3 bright, lampWay, lampLight; uniform vec4 lampAt, warmth; uniform float heatOn; ${DEVELOP}
        void main() {
          float a = shine * smoothstep(1., .25, length(at)); if (a < .004) discard;
          if (heatOn > .5) { gl_FragColor = vec4(warmth.x - 3., 0., 0., a * .16); return; }
          vec3 d = there - lampAt.xyz; float l = dot(d, d) + .5, c = lampLight.r > 0. ? smoothstep(lampAt.w, mix(lampAt.w, 1., .35), dot(d / sqrt(l), lampWay)) * 60. / (l + 12.) : 0.;
          gl_FragColor = vec4(develop(bright + lampLight * c), a * .85);
          #include <colorspace_fragment>
        }` }));
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 6;
    this.mesh.visible = false;
    scene.add(this.mesh);
    this.light = light;
  }

  /** thick: 0 to 1, how much of it falls. eye: where one looks from, and v how fast that moves. rain: then it is rain: thinner, darker, and six times as fast. wind: [x, z] in m/s. */
  tick(dt, thick, eye, v, rain = false, wind = [0, 0]) {
    this.mesh.visible = thick > 0;
    if (!thick) return;
    const { u } = this, sky = this.light.uniforms.skyLight.value[0], l = this.light.uniforms.lift.value;
    const way = rain ? [0.7 * wind[0], -7.4, 0.7 * wind[1]] : [1.7, -1.25, 0.6];
    u.wet.value = rain ? 1 : 0;
    u.drift.value.add(_w.set(...way).multiplyScalar(dt));
    for (const k of 'xyz') { u.drift.value[k] %= WIDE * 400; }
    u.eye.value.copy(eye);
    u.go.value.set(...way).sub(v).multiplyScalar(rain ? 1 / 45 : 1 / 90);
    u.bright.value.set(Math.max(0, sky.x), Math.max(0, sky.y), Math.max(0, sky.z)).multiplyScalar((rain ? 0.6 : 0.32) * l);
    this.mesh.geometry.instanceCount = Math.round(FLAKES * thick);
  }

  /** The middle of the scene moved. */
  moved(m) { this.u.drift.value.add(_w.set(0, 0, 0).applyMatrix4(m)); }
}
const _w = new Vector3();
