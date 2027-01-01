// A tornado. The wind in it is the one the physics knows (gale() in smash.wgsl.js), the funnel is what one sees of that: water that condenses in the low pressure, and everything it picked up. It is worked out on the graphics card, step by step
// along every line of sight, and laid over the dust like everything else in fire.js.
import { BoxGeometry, Mesh, ShaderMaterial, Vector4 } from 'three';

const HIGH = 430; // meters: so high it reaches

/** How the wind blows at a spot p: [x, y, z]. As seen from above it turns against the clock, as almost all of them do north of the equator. storm: { x, z, r: how wide its core is, v: how fast it turns there, low: how high the ground is, way: [x, z], how fast all of it moves }. Into out, in meters per second. */
export function gale({ x, z, r: wide, v, low, way }, p, out = [0, 0, 0]) {
  const a = p[0] - x, b = p[2] - z, r = Math.max(0.5, Math.hypot(a, b)), u = a / r, w = b / r, high = Math.max(0, p[1] - low), turns = v * (r < wide ? r / wide : (wide / r) ** 0.7), goes = turns * (0.15 + 0.5 * Math.exp(-high / 30));
  out[0] = w * turns - u * goes + way[0];
  out[1] = 0.5 * v * Math.exp(-r * r / (1.7 * wide * wide));
  out[2] = -u * turns - w * goes + way[1];
  return out;
}

export class Twister extends Mesh {
  constructor(shared, lit, { before, over }) {
    const own = { storm: { value: new Vector4() }, more: { value: new Vector4() } };
    super(new BoxGeometry(2, 1, 2).translate(0, 0.5, 0), new ShaderMaterial({ uniforms: { ...shared, ...lit, ...own }, ...over, side: 1,
      vertexShader: /* glsl */`
        uniform vec4 storm; varying vec3 at, eye; varying vec3 ahead; // storm: where it stands and how wide it is
        void main() {
          vec3 p = storm.xyz + position * vec3(9. * storm.w, ${HIGH.toFixed(1)}, 9. * storm.w); mat4 back = inverse(modelViewMatrix); eye = (back * vec4(0., 0., 0., 1.)).xyz - storm.xyz; ahead = -vec3(modelViewMatrix[0].z, modelViewMatrix[1].z, modelViewMatrix[2].z);
          at = p - storm.xyz; gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.);
        }`,
      fragmentShader: /* glsl */`${before} uniform vec3 sunLight, skyLight[9]; uniform float expose, lift, clock; uniform vec4 storm, more; varying vec3 at, eye, ahead; // more: how much of it is there, for how long it has been there, and how brown its foot is
        float dice(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
        float ring(vec2 p, float n) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); float a = mod(i.x, n), b = mod(i.x + 1., n); return mix(mix(dice(vec2(a, i.y)), dice(vec2(b, i.y)), f.x), mix(dice(vec2(a, i.y + 1.)), dice(vec2(b, i.y + 1.)), f.x), f.y); } // it closes after n fields
        void main() {
          vec3 d = normalize(at - eye); float W = 9. * storm.w, H = ${HIGH.toFixed(1)}; vec3 lo = vec3(-W, 0., -W), hi = vec3(W, H, W), a = (lo - eye) / d, b = (hi - eye) / d, n = min(a, b), m = max(a, b); float t0 = max(0., max(n.x, max(n.y, n.z))), t1 = min(m.x, min(m.y, m.z));
          float z = lens.y / (textureLod(depth, gl_FragCoord.xy * dot1, 0.).r * ndc.x + ndc.y + lens.x); t1 = min(t1, z / max(.05, dot(d, ahead)));
          float flat1 = max(1e-3, length(d.xz)), tc = -dot(eye.xz, d.xz) / (flat1 * flat1), hc = clamp((eye.y + d.y * tc) / H, 0., 1.), rad = storm.w * (1.45 * (.42 + 3.1 * pow(hc, .95) + 3.4 * smoothstep(.66, 1., hc)) + 2.2 * hc + 3.4 * exp(-hc * H / (1.6 * storm.w))) / flat1; t0 = max(t0, tc - rad); t1 = min(t1, tc + rad); if (t1 <= t0) discard; // only where it is: then the steps are short
          const float N = 52.; float dt = (t1 - t0) / N, t = t0 + dt * fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715))) + clock * 7.), all = 1., T = more.y; vec3 sum = vec3(0.), sky = mix(skyLight[0], vec3(dot(skyLight[0], vec3(.2126, .7152, .0722))), .6) * lift;
          for (float i = 0.; i < N; i++, t += dt) {
            vec3 p = eye + d * t; float h = p.y / H, f = storm.w * (.42 + 3.1 * pow(h, .95) + 3.4 * smoothstep(.66, 1., h)); vec2 q = p.xz - storm.w * vec2(sin(h * 3.4 + T * .7) + .35 * sin(h * 9. - T * 1.1), cos(h * 2.7 + T * .55) - 1.) * 1.3 * h; float r = length(q), w = r / f; // it bends like a rope
            float foot = exp(-p.y / (.75 * storm.w)) * smoothstep(3.4, .9, r / storm.w); if (w > 1.35 && foot < .02) continue;
            float o = atan(q.y, q.x) / 6.2831853, e = T * (.55 + .25 / (w + .35)); // the closer to the middle, the faster
            float s = .55 * ring(vec2((o + e * .5) * 7., p.y * .035 - T * .5 + w * 1.5), 7.) + .30 * ring(vec2((o + e * .8) * 17., p.y * .09 - T * 1.2 + w * 3.), 17.) + .15 * ring(vec2((o + e) * 41., p.y * .23 - T * 2.4), 41.);
            float dens = smoothstep(1.18, .62, w + 1.05 * (s - .5)) * (.35 + .65 * smoothstep(.1, .75, w)) * .11 + foot * smoothstep(.30, .72, s) * .085; dens *= more.x * smoothstep(1., .86, h) * smoothstep(1. - 1.25 * more.w, 1.02 - 1.25 * more.w, h);
            if (dens < 1e-4) continue;
            float k = 1. - exp(-dens * dt * 20. / storm.w); vec3 c = mix(mix(vec3(.50, .51, .52), vec3(.34, .27, .20), more.z), vec3(.44, .46, .49), smoothstep(.02, .30, h)) * (.16 + 1.35 * s * s + .25 * s), l = sky * (.20 + .12 * h) + sunLight * (.02 + .12 * smoothstep(.35, 1.1, w) * (1. - .5 * foot));
            sum += all * k * c * l * expose; all *= 1. - k; if (all < .02) break;
          }
          float mine = length(eye.xz) / max(.15, length(d.xz)) * dot(d, ahead), o1 = 1. - all, veiled = mix(1., textureLod(veil, gl_FragCoord.xy * dot1, 0.).a, smoothstep(-1.2, .15, (mine - cloud.z) / cloud.w)); sum *= veiled; o1 *= veiled; if (o1 < .003) discard; gl_FragColor = heatOn > .5 ? vec4(0., 0., 0., .5 * o1) : vec4(sum, o1);
        }` }));
    this.own = own;
    this.visible = false;
    this.frustumCulled = false;
    this.renderOrder = 0;
  }

  /** It stands there now. s: see gale(), and there: how much of it one sees already, 0 to 1, t: for how many seconds it has been there. null: it is gone. */
  show(s) {
    this.visible = Boolean(s) && s.there > 0.01;
    if (!this.visible) return;
    this.own.storm.value.set(s.x, s.low - 1, s.z, s.r);
    this.own.more.value.set(Math.min(1, 1.3 * s.there), s.t, 0.85, s.there); // it reaches down from the cloud, and then the ground answers
  }
}
