// The drones of the fleet, built from simple shapes. Every part is a piece of its own, for when one of them comes apart. Meters, looking toward -z.
import { AdditiveBlending, BoxGeometry, CapsuleGeometry, ConeGeometry, CylinderGeometry, DataTexture, DoubleSide, ExtrudeGeometry, Group, LatheGeometry, LinearFilter, LinearMipmapLinearFilter, Matrix4, Mesh, MeshBasicMaterial, MeshStandardMaterial, PlaneGeometry, ShaderMaterial, Shape, SphereGeometry, TorusGeometry, Vector2, Vector3 } from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

const UP = Math.PI / 2;

/** What fast blades look like: a veil, as dense at every distance from the axis as they cover it. */
export function veilOf(veil) {
  const n = 256, px = new Uint8Array(4 * n * n);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const x = (i + 0.5) / n * 2 - 1, y = (j + 0.5) / n * 2 - 1, r = Math.hypot(x, y) * veil.length, k = Math.min(veil.length - 1, Math.floor(r)), a = r < veil.length ? veil[k] + ((veil[k + 1] ?? 0) - veil[k]) * (r - k) : 0, flash = 1 + 0.45 * Math.cos(2 * Math.atan2(y, x));
    px.set([88, 91, 95, Math.min(225, 255 * 1.9 * a * flash)], 4 * (j * n + i));
  }
  const t = new DataTexture(px, n, n);
  Object.assign(t, { magFilter: LinearFilter, minFilter: LinearMipmapLinearFilter, generateMipmaps: true, colorSpace: 'srgb', needsUpdate: true });
  return t;
}

/** Stripes as on a barrier. */
function stripes() {
  const n = 128, px = new Uint8Array(4 * n * n);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) px.set((i + j) % 64 < 32 ? [214, 150, 16, 255] : [22, 22, 23, 255], 4 * (j * n + i));
  const t = new DataTexture(px, n, n);
  Object.assign(t, { magFilter: LinearFilter, minFilter: LinearMipmapLinearFilter, generateMipmaps: true, anisotropy: 8, colorSpace: 'srgb', needsUpdate: true });
  return t;
}

/** What all of them are made with. */
export function kit(light) {
  const root = new Group(), pieces = [], props = [], glows = [];
  /** warm: degrees over the air, for the heat camera. */
  const make = (color, roughness, { warm = 0, ...more } = {}) => { const m = new MeshStandardMaterial({ color, roughness, ...more }); m.userData.warm = { value: warm }; light.dress(m); return m; };
  const put = (geometry, material, [x, y, z], turn, on = root) => { const m = new Mesh(geometry, material); m.position.set(x, y, z); if (turn) m.rotation.set(...turn); on.add(m); return m; };
  const soft = (x, y, z, r) => new RoundedBoxGeometry(x, y, z, 4, r), rod = (r, h, low = r, sides = 20) => new CylinderGeometry(r, low, h, sides);
  const piece = (mesh, s, drag, loose = false, inside = false) => { pieces.push({ mesh, s, drag, loose, inside }); return mesh; }; // inside: only seen once it is open
  const shine = (color, geometry, at, turn, on = root) => { const m = put(geometry, new MeshBasicMaterial({ color }), at, turn, on); glows.push(m); return m; };
  const dark = make(0x17191c, 0.42);
  /** A propeller: n blades of radius r, and the veil they become when they are fast. shape(group): builds the blades, when plain ones will not do. */
  const prop = (at, r, { n = 3, wide = 0.2, color = dark, drag = 0.36, tint = 1, on = root, blades: shape = null } = {}) => {
    const hub = new Group(), blades = new Group(), veil = Array.from({ length: 24 }, (_, i) => { const u = (i + 0.5) / 24; return u < 0.12 ? 0.1 : Math.min(0.5, n * wide * 0.42 * Math.sin(Math.PI * Math.min(1, u * 0.9 + 0.12)) / (2 * Math.PI * u) * 3.4) * tint; });
    blades.name = 'blades';
    if (shape) shape(blades); else {
      for (let i = 0; i < n; i++) { const arm = new Group(); arm.rotation.y = 2 * Math.PI * i / n; put(new BoxGeometry(r * 0.88, 0.0025, r * wide), color, [r * 0.54, 0, 0], [0.24, 0, 0], arm); blades.add(arm); }
      put(rod(0.13 * r, 0.012), color, [0, 0, 0], null, blades);
    }
    const disc = new Mesh(new PlaneGeometry(2 * r, 2 * r), new MeshStandardMaterial({ map: veilOf(veil), transparent: true, depthWrite: false, side: DoubleSide, roughness: 0.5 }));
    light.dress(disc.material);
    disc.rotation.x = -UP;
    disc.renderOrder = 3;
    hub.add(disc);
    hub.position.set(...at);
    on.add(hub);
    blades.position.set(...at);
    on.add(blades);
    pieces.push({ mesh: blades, s: [2 * r, 0.012, r * wide], drag });
    props.push({ blades, disc });
    return hub;
  };
  /** The flame of a jet along +y: how wide it is where it comes out, and how long. */
  const fire = (r, long = 1) => {
    const m = new Mesh(new ConeGeometry(r, long, 28, 24, true).translate(0, long / 2, 0), new ShaderMaterial({ uniforms: { t: { value: 0 }, power: { value: 0 }, hot: { value: 0 } }, transparent: true, depthWrite: false, side: DoubleSide, blending: AdditiveBlending, vertexShader: 'varying vec2 at;varying vec3 n,eye,way;void main(){at=vec2(uv.x,1.-uv.y);vec4 p=modelViewMatrix*vec4(position,1.);n=normalMatrix*vec3(normal.x,0.,normal.z);way=normalMatrix*vec3(0.,1.,0.);eye=-p.xyz;gl_Position=projectionMatrix*p;}', fragmentShader: FLAME }));
    m.renderOrder = 4;
    return m;
  };
  /** What the simulator wants to have of it. */
  const done = (more = {}) => ({
    root, pieces, glows, rotors: props.length, tilt() {}, tick() {}, // tick: t seconds, v how fast it is, push how hard it speeds up, full: how fast for what it can, 0 to 1, heat: seen by the heat camera, run: it flies
    spin(angle, speed) { // slow ones one can see, fast ones are a veil
      props.forEach(({ blades, disc }, i) => { const a = i % 3 ? angle : -angle; blades.rotation.y = a; disc.rotation.z = a * 0.31; disc.material.opacity = Math.max(0, Math.min(1, (speed - 0.2) * 2)); disc.visible = speed > 0.2; });
      this.fast = speed > 0.55;
    },
    ...more,
  });
  return { root, pieces, make, put, soft, rod, piece, shine, prop, fire, done, dark, metal: make(0x5a5f66, 0.32, { metalness: 0.85, warm: 14 }), glass: make(0x05070a, 0.05), light };
}

/** For finding people and animals: three cameras side by side, one of them sees heat. */
function thermal(light) {
  const { make, put, soft, rod, piece, shine, prop, done, dark, metal, glass } = kit(light), shell = make(0x4b5158, 0.5), pale = make(0xb4b9be, 0.5), orange = make(0xd94f12, 0.45), gold = make(0x9a6a2c, 0.12, { metalness: 0.9 }), pack = make(0x2a2e33, 0.5, { warm: 9 });
  const hull = piece(put(soft(0.092, 0.072, 0.23, 0.026), shell, [0, 0.006, 0]), [0.092, 0.072, 0.23], 0.3);
  put(soft(0.06, 0.012, 0.15, 0.005), pale, [0, 0.037, -0.01], null, hull);
  for (const x of [-1, 1]) { put(soft(0.004, 0.016, 0.15, 0.002), orange, [x * 0.0455, 0.012, -0.01], null, hull); put(rod(0.009, 0.006), glass, [x * 0.026, 0.012, -0.1135], [UP, 0, 0], hull); }
  piece(put(soft(0.07, 0.05, 0.07, 0.01), pack, [0, 0.008, 0.095]), [0.07, 0.05, 0.07], 0.295); // the battery
  put(rod(0.012, 0.014, 0.015), orange, [0, 0.05, 0.03]); // what blinks on top
  shine(0xff5a2a, new SphereGeometry(0.007, 10, 8), [0, 0.06, 0.03]);
  const eye = piece(put(soft(0.075, 0.054, 0.05, 0.014), dark, [0, -0.036, -0.125]), [0.075, 0.054, 0.05], 0.3);
  put(rod(0.0165, 0.012), metal, [-0.017, 0.004, -0.028], [UP, 0, 0], eye);
  put(rod(0.0135, 0.004), glass, [-0.017, 0.004, -0.0345], [UP, 0, 0], eye);
  put(rod(0.0125, 0.012), metal, [0.018, 0.008, -0.028], [UP, 0, 0], eye);
  put(rod(0.0102, 0.004), gold, [0.018, 0.008, -0.0345], [UP, 0, 0], eye); // the one that sees heat has a lens of germanium
  put(rod(0.006, 0.01), glass, [0.018, -0.014, -0.0265], [UP, 0, 0], eye);
  for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    piece(put(soft(0.022, 0.02, 0.17, 0.008), shell, [x * 0.105, 0.012, z * 0.095], [0, x * z * 0.9, 0]), [0.022, 0.02, 0.17], 0.305);
    const motor = piece(put(rod(0.021, 0.034), dark, [x * 0.172, 0.022, z * 0.148]), [0.042, 0.034, 0.042], 0.295);
    put(rod(0.0195, 0.012), metal, [0, 0.022, 0], null, motor);
    put(rod(0.0215, 0.004), orange, [0, -0.012, 0], null, motor);
    piece(put(soft(0.014, 0.058, 0.02, 0.005), shell, [x * 0.172, -0.022, z * 0.148]), [0.014, 0.058, 0.02], 0.31, true);
    prop([x * 0.172, 0.053, z * 0.148], 0.128, { n: 2, wide: 0.17 });
  }
  const lamp = shine(0x4dff88, new SphereGeometry(0.006, 8, 6), [0, 0.01, 0.134]);
  return done({ eye, lamp, tilt(a) { eye.rotation.x = a; } });
}

/** A racing drone: carbon plates, a camera that looks up because it flies leaning forward, and nothing else. */
function racer(light) {
  const { root, make, put, soft, rod, piece, shine, prop, done, dark, metal, glass } = kit(light), carbon = make(0x1c1e21, 0.34, { metalness: 0.25 }), hot = make(0xf03a10, 0.32, { warm: 26 }), pack = make(0x243a86, 0.4, { warm: 18 }), strap = make(0xe8e8e8, 0.7), clear = make(0xff7a1a, 0.3, { transparent: true, opacity: 0.86 }), bell = make(0xf03a10, 0.24, { metalness: 0.75, warm: 38 });
  const low = piece(put(soft(0.044, 0.005, 0.12, 0.002), carbon, [0, -0.012, 0]), [0.044, 0.006, 0.12], 0.32);
  for (const [x, z] of [[-0.017, -0.045], [0.017, -0.045], [-0.017, 0.045], [0.017, 0.045]]) put(rod(0.0026, 0.026), hot, [x, 0.0145, z], null, low);
  piece(put(soft(0.036, 0.003, 0.116, 0.001), carbon, [0, 0.016, 0.004]), [0.036, 0.004, 0.116], 0.33, true);
  piece(put(new BoxGeometry(0.031, 0.011, 0.031), make(0x123d22, 0.5, { warm: 30 }), [0, -0.001, 0.006]), [0.031, 0.011, 0.031], 0.32); // the electronics between the plates
  const cell = piece(put(soft(0.036, 0.03, 0.078, 0.005), pack, [0, 0.034, 0.012]), [0.036, 0.03, 0.078], 0.295);
  put(soft(0.0375, 0.0315, 0.013, 0.004), strap, [0, 0, 0.005], null, cell);
  const eye = piece(put(soft(0.02, 0.02, 0.018, 0.003), dark, [0, 0.004, -0.058], [0.5, 0, 0]), [0.02, 0.02, 0.02], 0.3);
  put(rod(0.0072, 0.012, 0.0085), metal, [0, 0, -0.013], [UP, 0, 0], eye);
  put(new SphereGeometry(0.0066, 14, 10), glass, [0, 0, -0.0175], null, eye);
  for (const x of [-1, 1]) put(soft(0.002, 0.03, 0.034, 0.001), carbon, [x * 0.0135, 0.003, -0.054]);
  for (const x of [-1, 1]) { const a = put(rod(0.0012, 0.05), dark, [x * 0.012, 0.03, 0.066], [0.7, 0, x * -0.45]); put(rod(0.0045, 0.006), hot, [0, 0.026, 0], null, a); }
  for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    const arm = piece(put(soft(0.017, 0.006, 0.112, 0.002), carbon, [x * 0.052, -0.012, z * 0.052], [0, x * z * UP / 2, 0]), [0.017, 0.006, 0.112], 0.31);
    shine(0x39d5ff, new BoxGeometry(0.006, 0.0022, 0.05), [0, -0.0036, 0], null, arm);
    const motor = piece(put(rod(0.0125, 0.007), dark, [x * 0.086, -0.006, z * 0.086]), [0.028, 0.02, 0.028], 0.29);
    put(rod(0.0138, 0.011), bell, [0, 0.0095, 0], null, motor);
    put(rod(0.004, 0.006), metal, [0, 0.0175, 0], null, motor);
    prop([x * 0.086, 0.0125, z * 0.086], 0.065, { n: 3, wide: 0.26, color: clear, tint: 0.9 });
  }
  const lamp = shine(0xff2a18, new BoxGeometry(0.03, 0.008, 0.002), [0, -0.002, 0.062]);
  return done({ root, eye, lamp });
}

/** A rocket with propellers. It stands upright, and lies down to fly. */
function bullet(light) {
  const { root, make, put, soft, rod, piece, shine, prop, done, dark, metal, glass } = kit(light), white = make(0xe9ebee, 0.2, { warm: 5 }), red = make(0xc4120c, 0.24), pod = make(0xd5d8dc, 0.25, { warm: 24 }), black = make(0x101214, 0.3);
  const side = [[0.0001, 0.265], [0.008, 0.258], [0.0185, 0.238], [0.029, 0.206], [0.0375, 0.162], [0.0425, 0.108], [0.044, 0.05], [0.0425, -0.02], [0.038, -0.085], [0.031, -0.135], [0.024, -0.165], [0.0001, -0.168]], turned = (from, to, wider = 0) => new LatheGeometry(side.filter(([, y]) => y <= from + 1e-6 && y >= to - 1e-6).reverse().map(([r, y]) => new Vector2(r + wider, y)), 40);
  piece(put(turned(0.162, -0.168), white, [0, 0, 0]), [0.088, 0.33, 0.088], 0.29);
  const nose = piece(put(turned(0.265, 0.162), red, [0, 0, 0]), [0.074, 0.1, 0.074], 0.3, true);
  put(new SphereGeometry(0.0125, 20, 12), glass, [0, 0.253, 0], null, nose);
  put(rod(0.0441, 0.011, 0.0444, 40), red, [0, 0.03, 0]);
  put(rod(0.0438, 0.004, 0.0441, 40), black, [0, 0.016, 0]);
  put(rod(0.018, 0.02, 0.023), black, [0, -0.174, 0]);
  const fin = new Shape();
  fin.moveTo(0.03, 0.06); fin.lineTo(0.118, -0.005); fin.lineTo(0.118, -0.062); fin.lineTo(0.03, -0.09); fin.closePath();
  const plate = new ExtrudeGeometry(fin, { depth: 0.005, bevelEnabled: true, bevelThickness: 0.0012, bevelSize: 0.0012, bevelSegments: 2 }).translate(0, 0, -0.0025);
  for (let i = 0; i < 4; i++) {
    const a = Math.PI / 4 + i * UP, c = Math.cos(a), s = Math.sin(a);
    piece(put(plate, i % 2 ? white : red, [0, 0, 0], [0, -a, 0]), [0.09, 0.15, 0.008], 0.33, true);
    const motor = piece(put(new CapsuleGeometry(0.0148, 0.05, 6, 16), pod, [0.12 * c, -0.022, 0.12 * s]), [0.03, 0.08, 0.03], 0.29);
    put(rod(0.0136, 0.01), metal, [0, 0.041, 0], null, motor);
    prop([0.12 * c, 0.027, 0.12 * s], 0.078, { n: 3, wide: 0.24, color: black });
  }
  const lamp = shine(0xff2a18, new SphereGeometry(0.006, 10, 8), [0, -0.186, 0]);
  return done({ root, eye: nose, lamp });
}

const FLAME = /* glsl */`
  uniform float t, power, hot; varying vec2 at; varying vec3 n, eye, way; float dice(float x) { return fract(sin(x * 91.7) * 4375.5); }
  void main() { // it shines the more the farther one looks through it: most from right behind
    vec3 v = normalize(eye), a = normalize(way), side = v - a * dot(v, a); float flat_ = max(length(side), .02), along = 1. - at.y, deep = pow(abs(dot(normalize(n), side / flat_)), 1.7) * min(2.6, 1. / flat_), wave = .8 + .2 * sin(along * 26. - t * 90.) + .12 * (dice(floor(t * 90.)) - .5), k = pow(1. - along, 1.6) * wave * power * deep, rings = .55 + .75 * pow(.5 + .5 * cos(along * 34.), 3.) * (1. - along);
    if (hot > .5) { gl_FragColor = vec4(620. * k, 0., 0., clamp(k * 1.4, 0., 1.)); return; }
    vec3 c = mix(vec3(6.5, 2.1, .55), mix(vec3(1.3, 1.5, 5.6), vec3(4.4, 5., 7.), smoothstep(.75, 1., 1. - along) * deep), smoothstep(.0, .5, 1. - along)); // blue where it comes out, orange at its end
    gl_FragColor = vec4(c * k * rings * 1.5, k);
  }`;

const MIST = /* glsl */`
  uniform float t, near; varying vec2 at; float dice(vec2 p) { return fract(sin(dot(p, vec2(12.99, 78.23))) * 43758.5); }
  float soft(vec2 p, float round) { p.x *= round; vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); float a = mod(i.x, round), b = mod(i.x + 1., round); return mix(mix(dice(vec2(a, i.y)), dice(vec2(b, i.y)), f.x), mix(dice(vec2(a, i.y + 1.)), dice(vec2(b, i.y + 1.)), f.x), f.y); } // all the way around without a seam
  void main() { float a = smoothstep(0., .3, at.y) * smoothstep(1., .55, at.y), n = .55 + .6 * soft(vec2(at.x, at.y * 5. - t * 22.), 44.) * soft(vec2(at.x, at.y * 9. - t * 40. + 7.), 90.); gl_FragColor = vec4(vec3(1.05), a * n * near * .8); }`;

/** A jet of a drone, about four feet long. */
function mach(light) {
  const { root, make, put, soft, rod, piece, shine, fire, done, dark, metal, glass } = kit(light), skin = make(0x33373d, 0.36, { metalness: 0.55, warm: 6 }), pale = make(0x8d949c, 0.3, { metalness: 0.5, warm: 6 }), burnt = make(0x6b4a3a, 0.28, { metalness: 0.95, warm: 320 }), red = make(0xb3150e, 0.35), front = [UP, 0, 0];
  const side = [[0.0001, 0.62], [0.006, 0.6], [0.018, 0.54], [0.033, 0.45], [0.048, 0.33], [0.058, 0.2], [0.063, 0.05], [0.064, -0.15], [0.062, -0.32], [0.055, -0.43]], turned = (from, to) => new LatheGeometry(side.filter(([, y]) => y <= from + 1e-6 && y >= to - 1e-6).reverse().map(([r, y]) => new Vector2(r, y)), 36);
  const hull = piece(put(turned(0.45, -0.43), skin, [0, 0, 0], [-UP, 0, 0]), [0.13, 0.13, 0.88], 0.28);
  const nose = piece(put(turned(0.62, 0.45), pale, [0, 0, 0], [-UP, 0, 0]), [0.07, 0.07, 0.17], 0.3, true);
  put(rod(0.0012, 0.07), metal, [0, 0.652, 0], null, nose);
  const hood = put(new SphereGeometry(0.05, 28, 16), glass, [0, 0.036, -0.24]);
  hood.scale.set(0.62, 0.62, 2.1);
  const wing = new Shape();
  wing.moveTo(0.05, 0.2); wing.lineTo(0.13, 0.08); wing.lineTo(0.4, -0.26); wing.lineTo(0.4, -0.33); wing.lineTo(0.05, -0.36); wing.closePath();
  const small = new Shape();
  small.moveTo(0.04, 0.36); small.lineTo(0.135, 0.27); small.lineTo(0.135, 0.245); small.lineTo(0.045, 0.265); small.closePath();
  const tail = new Shape();
  tail.moveTo(0, -0.17); tail.lineTo(0.17, -0.36); tail.lineTo(0.17, -0.42); tail.lineTo(0, -0.41); tail.closePath();
  const plate = (shape, d) => new ExtrudeGeometry(shape, { depth: d, bevelEnabled: true, bevelThickness: 0.0022, bevelSize: 0.0022, bevelSegments: 2 }).translate(0, 0, -d / 2);
  for (const x of [-1, 1]) {
    const w = piece(put(plate(wing, 0.007), skin, [0, -0.008, 0], [-UP, x < 0 ? Math.PI : 0, 0]), [0.35, 0.01, 0.4], 0.34);
    if (x < 0) w.rotation.set(-UP, 0, 0), w.scale.x = -1, w.material = skin;
    const c = piece(put(plate(small, 0.004), pale, [0, 0.012, 0], [-UP, 0, 0]), [0.1, 0.006, 0.1], 0.35, true);
    c.scale.x = x;
    const lean = put(new BoxGeometry(0.001, 0.001, 0.001), skin, [x * 0.05, 0.034, 0], [0, 0, -x * 0.34]), f = piece(put(plate(tail, 0.005), skin, [0, 0, 0], null, lean), [0.008, 0.17, 0.24], 0.34, true); // upright, and leaning out a little
    f.quaternion.setFromRotationMatrix(new Matrix4().makeBasis(new Vector3(0, 1, 0), new Vector3(0, 0, -1), new Vector3(-1, 0, 0)));
    put(new BoxGeometry(0.036, 0.058, 0.0105), red, [0.155, -0.386, 0], null, f);
    piece(put(soft(0.05, 0.062, 0.3, 0.016), skin, [x * 0.072, -0.018, -0.02]), [0.05, 0.062, 0.3], 0.31); // the intakes
    put(new BoxGeometry(0.04, 0.05, 0.004), dark, [x * 0.072, -0.018, -0.1705]);
    shine(x < 0 ? 0xff2413 : 0x1dff5a, new SphereGeometry(0.0055, 10, 8), [x * 0.402, -0.008, 0.29]);
  }
  piece(put(rod(0.036, 0.26, 0.042), metal, [0, 0, 0.26], front), [0.08, 0.08, 0.26], 0.29, false, true); // the engine, the battery and the electronics
  piece(put(soft(0.07, 0.05, 0.13, 0.008), dark, [0, 0, 0.02]), [0.07, 0.05, 0.13], 0.295, false, true);
  piece(put(new BoxGeometry(0.06, 0.004, 0.12), make(0x174a2b, 0.5), [0, 0.01, -0.16]), [0.06, 0.004, 0.12], 0.33, false, true);
  const pipe = piece(put(rod(0.055, 0.07, 0.046, 32), burnt, [0, 0, 0.46], front), [0.11, 0.11, 0.07], 0.29);
  put(new TorusGeometry(0.047, 0.006, 10, 32), metal, [0, 0.036, 0], front, pipe);
  const u = { t: { value: 0 }, near: { value: 0 } }, flame = fire(0.043);
  flame.position.z = 0.49;
  flame.rotation.x = UP;
  root.add(flame);
  // right at the speed of sound the air around it turns to mist
  const cone = new Mesh(new LatheGeometry([[0.07, 0.3], [0.2, 0.2], [0.42, 0.09], [0.66, 0.015], [0.86, 0]].map(([r, y]) => new Vector2(r, y)), 64), new ShaderMaterial({ uniforms: u, transparent: true, depthWrite: false, side: DoubleSide, vertexShader: 'varying vec2 at;void main(){at=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: MIST }));
  cone.rotation.x = -UP;
  cone.position.z = 0.16;
  cone.renderOrder = 5;
  root.add(cone);
  const lamp = shine(0xffffff, new SphereGeometry(0.005, 10, 8), [0, 0.068, 0.12]);
  return done({ root, eye: nose, lamp,
    tick({ t, v, push, full, heat, run }) {
      const k = run ? 0.3 + 0.7 * Math.max(full, push) : 0, near = Math.exp(-(((v - 343) / 24) ** 2));
      const f = flame.material.uniforms;
      u.t.value = f.t.value = t % 100;
      f.power.value += (k - f.power.value) * 0.12;
      f.hot.value = heat ? 1 : 0;
      flame.scale.set(1, 0.25 + 1.15 * f.power.value * (0.93 + 0.07 * Math.sin(t * 77)), 1);
      flame.visible = f.power.value > 0.02;
      u.near.value = near;
      cone.visible = near > 0.02 && !heat;
    } });
}

/** An armored box with four big fans in rings, and a ram in front. */
function tank(light) {
  const { root, make, put, soft, rod, piece, shine, prop, done, dark, metal, glass } = kit(light), olive = make(0x4a5238, 0.62, { metalness: 0.15 }), deep = make(0x353b29, 0.66, { metalness: 0.15 }), steel = make(0x7d8287, 0.34, { metalness: 0.9 }), sign = make(0xffffff, 0.5, { map: stripes(), metalness: 0.2 });
  const hull = piece(put(soft(0.3, 0.14, 0.42, 0.03), olive, [0, 0.01, 0]), [0.3, 0.14, 0.42], 0.28);
  put(soft(0.21, 0.05, 0.27, 0.018), deep, [0, 0.085, 0.02], null, hull);
  for (const z of [-0.06, 0, 0.06, 0.12]) put(new BoxGeometry(0.15, 0.006, 0.02), dark, [0, 0.112, z], null, hull); // where the heat gets out
  for (const x of [-1, 1]) for (const z of [-0.15, -0.05, 0.05, 0.15]) put(rod(0.007, 0.006, 0.007, 6), steel, [x * 0.151, 0.03, z], [0, 0, UP], hull);
  const ram = new Shape();
  ram.moveTo(-0.24, -0.06); ram.lineTo(0.24, -0.06); ram.lineTo(0.2, 0.075); ram.lineTo(-0.2, 0.075); ram.closePath();
  const front = piece(put(new ExtrudeGeometry(ram, { depth: 0.02, bevelEnabled: true, bevelThickness: 0.004, bevelSize: 0.004, bevelSegments: 2 }), steel, [0, 0, -0.33], [-0.18, 0, 0]), [0.48, 0.14, 0.03], 0.29);
  put(new PlaneGeometry(0.36, 0.05), sign, [0, 0.004, -0.0046], [0, Math.PI, 0], front);
  for (const x of [-1, 1]) { put(rod(0.012, 0.12), steel, [x * 0.1, 0.0, -0.26], [UP, 0, 0]); const l = put(rod(0.02, 0.026), dark, [x * 0.09, 0.1, -0.195], [UP, 0, 0]); shine(0xfff1cf, rod(0.0165, 0.003), [0, -0.0135, 0], null, l); }
  const eye = piece(put(soft(0.06, 0.05, 0.05, 0.012), dark, [0, 0.128, -0.12]), [0.06, 0.05, 0.05], 0.3, true);
  put(rod(0.016, 0.01), glass, [0, 0, -0.027], [UP, 0, 0], eye);
  for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    piece(put(soft(0.05, 0.045, 0.17, 0.012), deep, [x * 0.19, 0.0, z * 0.17], [0, x * z * 0.95, 0]), [0.05, 0.045, 0.17], 0.3);
    const ring = piece(put(new CylinderGeometry(0.168, 0.16, 0.075, 40, 1, true), make(0x41482f, 0.6, { metalness: 0.2, side: DoubleSide }), [x * 0.3, 0.02, z * 0.25]), [0.33, 0.075, 0.33], 0.33, z > 0);
    for (const y of [-0.0375, 0.0375]) put(new TorusGeometry(y > 0 ? 0.168 : 0.16, 0.0085, 10, 44), steel, [0, y, 0], [UP, 0, 0], ring);
    put(soft(0.32, 0.012, 0.018, 0.004), deep, [0, -0.026, 0], [0, 0.5, 0], ring);
    const motor = piece(put(rod(0.03, 0.045), metal, [x * 0.3, 0.012, z * 0.25]), [0.06, 0.045, 0.06], 0.29);
    put(rod(0.012, 0.02), steel, [0, 0.03, 0], null, motor);
    prop([x * 0.3, 0.045, z * 0.25], 0.15, { n: 5, wide: 0.24 });
  }
  const lamp = shine(0xff2a18, new BoxGeometry(0.05, 0.012, 0.004), [0, 0.03, 0.212]);
  return done({ root, eye, lamp, tilt(a) { eye.rotation.x = Math.max(-0.5, Math.min(0.5, a)); } });
}

/** A Mini 4 Pro in its real size (298 x 373 x 101 mm with propellers). */
function mini(light) {
  const { make, put, soft, rod, piece, shine, prop, done, glass } = kit(light), gray = make(0x9da2a8, 0.5), pale = make(0x868b92, 0.55), dark = make(0x23272c, 0.4, { warm: 7 }), green = make(0x1f6b3a, 0.5, { warm: 25 }), metal = make(0x4a4e54, 0.35, { metalness: 0.8, warm: 16 });
  const hull = piece(put(soft(0.066, 0.042, 0.142, 0.018), gray, [0, 0, 0]), [0.066, 0.042, 0.142], 0.3); // all of it falls about equally fast, so that one sees it come down together
  for (const x of [-0.02, 0.02]) { put(rod(0.0075, 0.004), glass, [x, 0.007, -0.0695], [1.35, 0, 0], hull); put(rod(0.0065, 0.004), glass, [x * 0.8, 0.006, 0.0695], [1.8, 0, 0], hull); } // the eyes it sees obstacles with
  piece(put(soft(0.044, 0.026, 0.05, 0.005), dark, [0, 0.003, 0.05]), [0.044, 0.026, 0.05], 0.295); // the battery sticks out at the back
  piece(put(soft(0.05, 0.014, 0.106, 0.006), pale, [0, 0.021, -0.002]), [0.05, 0.014, 0.106], 0.32, true); // the cover on top
  const eye = piece(put(soft(0.032, 0.026, 0.026, 0.008), dark, [0, -0.013, -0.078]), [0.032, 0.026, 0.026], 0.3);
  put(rod(0.0085, 0.005), glass, [0, 0, -0.0135], [UP, 0, 0], eye);
  piece(put(new BoxGeometry(0.046, 0.003, 0.08), green, [0, 0, 0]), [0.046, 0.003, 0.08], 0.33); // the board inside
  for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    piece(put(soft(0.017, 0.013, 0.105, 0.005), gray, [x * 0.062, 0.004, z * 0.064], [0, x * z * 0.95, 0]), [0.017, 0.013, 0.105], 0.305);
    const motor = piece(put(rod(0.0135, 0.024), dark, [x * 0.105, 0.014, z * 0.09]), [0.027, 0.024, 0.027], 0.295);
    put(rod(0.0125, 0.007), metal, [0, 0.0145, 0], null, motor);
    piece(put(soft(0.011, 0.038, 0.014, 0.004), gray, [x * 0.105, -0.018, z * 0.09]), [0.011, 0.038, 0.014], 0.31, true);
    prop([x * 0.105, 0.036, z * 0.09], 0.076, { n: 2, wide: 0.17 }); // the propellers fall a little behind
  }
  const lamp = shine(0x4dff88, new SphereGeometry(0.005, 8, 6), [0, 0.004, 0.0765]);
  return done({ eye, lamp, tilt(a) { eye.rotation.x = a; } });
}

export const FRAMES = { mini, thermal, racer, bullet, mach, tank };
