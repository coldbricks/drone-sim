// Water that shoots up or splashes: a dense white jet that tears apart, drops that rain down around it, and splashes where they land. Like in dust.js nothing is simulated step by step:
// the graphics card works out from the clock alone where every shred of it is right now, so a hydrant costs nothing but its pixels.
import { BufferAttribute, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, ShaderMaterial, Vector4 } from 'three';
import { DEVELOP, OPEN } from './light.js';

export const JETS = 8, LONG = 100; // so many at once, and after so many seconds somebody has turned off the water of a hydrant
const PER = 1500; // shreds and drops of each

/** How hard a hydrant pushes t seconds after it broke: first the pipe has to fill, and at the end somebody closes the valve. */
export function hard(t) { return t < 0 ? 0 : Math.min(1, 0.35 + 2.2 * t) * (t > LONG ? Math.exp((LONG - t) / 5) : 1) * (1 + 0.05 * Math.sin(7.3 * t) + 0.04 * Math.sin(17.9 * t + 1)); }

const FLIGHT = /* glsl */`
  const float G = 9.81;
  /** How far something falls in that time when the air lets it get no faster than vt, and how long it takes for h meters. */
  float down(float t, float vt) { float x = G * t / vt; return vt * vt / G * (x + log(1. + exp(-2. * x)) - .6931472); }
  float lasts(float h, float vt) { float e = exp(min(G * max(h, 0.) / (vt * vt), 40.)); return vt / G * log(e + sqrt(max(0., e * e - 1.))); }
  float hard(float t) { return t < 0. ? 0. : min(1., .35 + 2.2 * t) * (t > ${LONG.toFixed(1)} ? exp((${LONG.toFixed(1)} - t) / 5.) : 1.) * (1. + .05 * sin(7.3 * t) + .04 * sin(17.9 * t + 1.)); }`;

export class Spray extends Mesh {
  constructor(light) {
    const g = new InstancedBufferGeometry(), at = Array.from({ length: JETS }, () => new Vector4()), v = at.map(() => new Vector4()), when = at.map(() => new Vector4()), how = at.map(() => new Vector4()), u = { ...light.uniforms, clock: { value: 0 }, tall: { value: 1000 }, jetAt: { value: at }, jetV: { value: v }, jetWhen: { value: when }, jetHow: { value: how } };
    g.setAttribute('position', new BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    let s = 7; // the same shreds every time
    g.setAttribute('seed', new InstancedBufferAttribute(Float32Array.from({ length: 4 * PER * JETS }, () => { s = (s * 1103515245 + 12345) % 2147483648; return s / 2147483648; }), 4));
    g.instanceCount = 0;
    super(g, new ShaderMaterial({
      transparent: true, depthWrite: false, uniforms: u,
      // jetAt: where it comes out, and how wide the hole is. jetV: how fast and which way, and how fast to the sides. jetWhen: from when until when, how high the ground is, and 1: a hydrant. jetHow: how big its shreds are
      vertexShader: /* glsl */`
        precision highp sampler2DShadow; attribute vec4 seed; uniform vec3 airSun; uniform vec4 jetAt[${JETS}], jetV[${JETS}], jetWhen[${JETS}], jetHow[${JETS}]; uniform float clock, tall; uniform mat4 sunBox[4]; uniform sampler2DShadow sunDepth; varying vec2 vAt; varying float vSun; flat varying vec4 vLook; flat varying vec2 vSeed; ${OPEN} ${FLIGHT}
        void main() {
          int j = gl_InstanceID / ${PER}; float n = float(gl_InstanceID - j * ${PER}) / ${PER.toFixed(1)}; vec4 A = jetAt[j], V = jetV[j], W = jetWhen[j], M = jetHow[j];
          float kind = n < .4 ? 0. : n < .84 ? 1. : 2., vt = kind == 1. ? 9.5 : 5.; vec4 q = seed; gl_Position = vec4(2., 2., 2., 1.); vAt = position.xy; vSeed = 40. * seed.zy; vSun = 1.; vLook = vec4(0.);
          float L = .24 + .2 * seed.z, turns = floor(clock / L + seed.w); if (kind == 2.) { q.x = fract(q.x + .381966 * turns); q.y = fract(q.y + .618034 * turns); }
          vec3 out0 = normalize(V.xyz), r1 = normalize(cross(out0, abs(out0.y) < .9 ? vec3(0., 1., 0.) : vec3(1., 0., 0.))), r2 = cross(out0, r1), side = r1 * cos(6.2831853 * q.x) + r2 * sin(6.2831853 * q.x);
          vec3 v = V.xyz * (kind == 1. ? .7 + .36 * q.z : .82 + .22 * q.z) + side * V.w * (kind == 1. ? .35 + 1.5 * q.y * q.y : .12 + q.y * q.y);
          float over = A.y - W.z, top = max(v.y, 0.) / G, T = top + lasts(.5 * v.y * top + over, vt) + .06, slow = kind == 1. ? .22 : .4; bool once = W.y - W.x < T;
          float born, age, s = 0.; if (kind < 2.) { born = once ? W.x + seed.w * (W.y - W.x) : clock - mod(clock - W.x + seed.w * T, T); age = clock - born; if (age < 0. || born < W.x || born > W.y) return; }
          else { s = fract(clock / L + seed.w) * L; age = T - .06; born = once ? clock - age : clock - s - age; if (once ? clock < W.x + .5 * T || clock > W.y + 1.4 * T : born < W.x || born > W.y) return; }
          float k = W.w > .5 ? hard(born - W.x) : 1.; if (k < .12) return; v *= k; top = max(v.y, 0.) / G;
          float y = age < top ? v.y * age - .5 * G * age * age : .5 * v.y * top - down(age - top, vt), vy = age < top ? v.y - G * age : -vt * tanh(G * (age - top) / vt), far = (1. - exp(-slow * age)) / slow; if (v.y < 0.) { y += v.y * far; vy += v.y; }
          vec3 p = A.xyz + side * A.w * sqrt(q.y) + vec3(v.x * far + .12 * age * age, y, v.z * far + .05 * age * age), way = vec3(v.x * exp(-slow * age), vy, v.z * exp(-slow * age)); float old = clamp(age / T, 0., 1.), wide, high, thick;
          if (kind == 2.) { p.y = W.z + .03 + 1.1 * s - 4.9 * s * s; way = vec3(0., 1., 0.); wide = M.x * (.03 + .42 * s); high = wide * .5; thick = .36 * (1. - s / L); } else if (p.y < W.z) return;
          else if (kind == 1.) { wide = M.x * (.007 + .014 * q.z * q.z); high = wide * 2. + .011 * length(way); thick = .8; }
          else { float lost = q.y * q.y * smoothstep(0., .3, old); wide = M.x * mix(.1, .4, smoothstep(0., .9, old)) * (.55 + .8 * q.z) * mix(1.1, .5, lost); high = wide * 1.35 + .035 * abs(vy); thick = mix(.95, .3, smoothstep(.25, 1., old)) * mix(1., .45, lost) * smoothstep(0., .25, p.y - W.z + .1); } // far from the others it is only a wisp
          vec4 w = modelMatrix * vec4(p, 1.), e = viewMatrix * w; vec2 on = (viewMatrix * modelMatrix * vec4(way, 0.)).xy; on = length(on) < 1e-3 ? vec2(0., 1.) : normalize(on);
          float one = -e.z / (tall * projectionMatrix[1][1]), was = wide; wide = max(wide, .55 * one); high = max(high, wide); thick *= min(1., was / wide) * smoothstep(.15, .8, -e.z);
          e.xy += on * position.y * high + vec2(on.y, -on.x) * position.x * wide; vec3 aside = (modelMatrix * vec4(side, 0.)).xyz; vSun = open(sunDepth, sunBox, w.xyz, vec3(0.), 0., 1.) * mix(1., .55 + .45 * dot(aside, airSun), kind == 2. ? 0. : .75 * sqrt(q.y)); vLook = vec4(kind, thick, old, .72 + .36 * fract(17. * seed.x)); gl_Position = projectionMatrix * e; // the side away from the sun is in the shadow of all the rest
        }`,
      fragmentShader: /* glsl */`
        varying vec2 vAt; varying float vSun; flat varying vec4 vLook; flat varying vec2 vSeed; uniform vec3 sunLight, skyLight[9]; uniform vec4 warmth; uniform float expose, lift, heatOn; ${DEVELOP}
        float dice(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
        float cloud(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(dice(i), dice(i + vec2(1., 0.)), f.x), mix(dice(i + vec2(0., 1.)), dice(i + vec2(1.)), f.x), f.y); }
        void main() {
          float d = length(vAt), a, old = vLook.z;
          if (vLook.x < .5) { float n = .5 * cloud(vAt * vec2(2.3, 1.6) + vSeed) + .5 * cloud(vAt * vec2(6.1, 3.7) - 1.7 * vSeed); a = smoothstep(.5 + .28 * old, .8 + .26 * old, n + .5 * (1. - d)) * smoothstep(1., .6, d); }
          else if (vLook.x < 1.5) a = smoothstep(1., .1, abs(vAt.x)) * smoothstep(1., .4, abs(vAt.y)) * smoothstep(.2, .6, cloud(vec2(vSeed.x, 2.6 * vAt.y + vSeed.y)));
          else { float ray = cloud(vec2(2.6 * atan(vAt.x, vAt.y + .6) + vSeed.x, vSeed.y)); a = smoothstep(1., .1, d) * mix(.6, 1., smoothstep(.4, .75, ray)); } // it jumps up in little rays
          a *= vLook.y; if (a < .01) discard;
          if (heatOn > .5) { gl_FragColor = vec4(min(warmth.x + 1., 9.), 0., 0., min(1., 1.5 * a)); return; } // it comes from under the ground
          vec3 all = skyLight[0], sky = mix(all, vec3(dot(all, vec3(.2126, .7152, .0722))), .7) * lift;
          gl_FragColor = vec4(develop(vec3(.80, .84, .87) * .32 * (sky * (1.02 + .1 * vAt.y) + sunLight * vSun * (.95 + .2 * vAt.y)) * vLook.w * expose), a);
          #include <colorspace_fragment>
        }`,
    }));
    Object.assign(this, { frustumCulled: false, renderOrder: 5, visible: false });
  }

  /** What shoots right now: { p, v: [x, y, z], wide: how fast to the sides, hole, from, until, floor, big, valve: a hydrant }. */
  show(list, clock, tall) {
    const { jetAt, jetV, jetWhen, jetHow, clock: c, tall: t } = this.material.uniforms, n = Math.min(JETS, list.length);
    this.visible = n > 0;
    this.geometry.instanceCount = n * PER;
    for (let i = 0; i < n; i++) { const j = list[list.length - n + i]; jetAt.value[i].set(...j.p, j.hole ?? 0.06); jetV.value[i].set(...j.v, j.wide); jetWhen.value[i].set(j.since ?? j.from, j.until ?? 1e6, j.floor, j.valve ? 1 : 0); jetHow.value[i].set(j.big ?? 1, 0, 0, 0); }
    c.value = clock; t.value = tall;
  }
}
