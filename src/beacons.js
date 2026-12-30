// The lights of a runway, as one sees them coming out of the clouds: the bars that lead to it with the flash that runs along them, green where it begins, white along its edges, yellow toward the end, red where it is over, and four at its side
// that are red or white, depending on how high one is (PAPI). They shine about twice as far through the murk as anything else can be seen.
import { AddEquation, BufferAttribute, BufferGeometry, CustomBlending, OneFactor, Points, ShaderMaterial } from 'three';

const FT = 0.3048, WHITE = [1, 0.95, 0.86], GREEN = [0.1, 1, 0.45], RED = [1, 0.08, 0.04], YELLOW = [1, 0.7, 0.18], STEADY = 0, FLASH = 1, SLOPE = 2;

/** All of them: { out: meters before the threshold, side: to the right, color, kind, more }. long, wide: of the runway. */
export function lamps(long, wide) {
  const list = [], put = (out, side, color, kind = STEADY, more = 0) => list.push({ out, side, color, kind, more }), half = wide / 2;
  for (let k = 1; k <= 7; k++) { for (let i = -2; i <= 2; i++) put(k * 200 * FT, i * 1.6, WHITE); if (k === 5) for (let i = 0; i < 5; i++) for (const s of [-1, 1]) put(1000 * FT, s * (10 + i * 1.6), WHITE); }
  for (let k = 8; k <= 12; k++) put(k * 200 * FT, 0, [0.9, 0.95, 1], FLASH, (12 - k) / 15); // it runs toward the runway, twice a second
  for (let s = -half; s <= half + 0.1; s += 3) { put(2, s, GREEN); put(-long - 2, s, RED); }
  for (let d = 0; d <= long; d += 60) for (const s of [-1, 1]) put(-d, s * (half + 3), long - d < 600 ? YELLOW : WHITE);
  [3.5, 3.17, 2.83, 2.5].forEach((angle, i) => put(-50 * FT / Math.tan(3 * Math.PI / 180), -(half + 15 + 9 * i), WHITE, SLOPE, angle)); // on the path two of them are red
  return list;
}

export class Beacons extends Points {
  constructor(light) {
    const { airMurk, heatOn } = light.uniforms;
    super(new BufferGeometry(), new ShaderMaterial({ uniforms: { airMurk, heatOn, now: { value: 0 }, dot1: { value: 0.001 }, bright: { value: 1 } }, transparent: true, depthWrite: false, blending: CustomBlending, blendEquation: AddEquation, blendSrc: OneFactor, blendDst: OneFactor,
      vertexShader: /* glsl */`attribute vec3 tint; attribute vec2 kind; uniform float now, dot1, airMurk, bright; varying vec3 c;
        void main() {
          vec4 w = modelMatrix * vec4(position, 1.); vec3 e = cameraPosition - w.xyz; float far = length(e); c = tint;
          if (kind.x > 1.5) c = mix(vec3(1., .05, .03), vec3(1., .96, .9), smoothstep(kind.y - .06, kind.y + .06, degrees(atan(e.y, length(e.xz))))) * 1.5;
          else if (kind.x > .5) { float t = fract(now * 2. - kind.y); c *= 5. * step(t, .1) + .12; }
          float wide = clamp(2.4 / (far * dot1), 4.5, 40.);
          c *= bright * exp(-airMurk * far * .34) * min(1.6, .5 + 900. / (far + 60.));
          gl_PointSize = wide * (1. + min(1.2, airMurk * 130.)); gl_Position = projectionMatrix * viewMatrix * w;
        }`,
      fragmentShader: 'varying vec3 c; uniform float heatOn; void main() { float r = length(gl_PointCoord - .5) * 2.; if (heatOn > .5 || r > 1.) discard; gl_FragColor = vec4(c * (4.2 * exp(-r * r * 15.) + .6 * pow(1. - r, 3.)), 0.); }' }));
    Object.assign(this, { visible: false, frustumCulled: false, renderOrder: 3 });
  }

  /** list: lamps(), at(lamp): where that is in the scene. */
  set(list, at) {
    const p = new Float32Array(3 * list.length), t = new Float32Array(3 * list.length), k = new Float32Array(2 * list.length);
    list.forEach((l, i) => { const { x, y, z } = at(l); p.set([x, y, z], 3 * i); t.set(l.color, 3 * i); k.set([l.kind, l.more], 2 * i); });
    this.geometry.dispose();
    this.geometry = new BufferGeometry().setAttribute('position', new BufferAttribute(p, 3)).setAttribute('tint', new BufferAttribute(t, 3)).setAttribute('kind', new BufferAttribute(k, 2));
    this.visible = true;
  }

  /** day: 1 in the sun, 0 at night or under clouds. */
  tick(now, dot, day = 0) { const u = this.material.uniforms; u.now.value = now % 3600; u.dot1.value = dot; u.bright.value = 1 - 0.45 * day; }
}
