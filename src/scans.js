// The drones that began as a scan or as a design: the shapes come out of web/drones, what turns, glows and burns is built here. Meters, looking toward -z.
import { BufferAttribute, BufferGeometry, CanvasTexture, CylinderGeometry, DoubleSide, Group, LatheGeometry, LinearMipmapLinearFilter, Matrix4, Mesh, Raycaster, RepeatWrapping, Shape, ShapeGeometry, SphereGeometry, TextureLoader, TorusGeometry, Vector2, Vector3 } from 'three';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { LEGS } from './drone.js';
import { kit } from './frames.js';

const UP = Math.PI / 2, RAD = Math.PI / 180, mm = (...p) => p.map((x) => x / 1000);

/** A line through points [x, y], x rising. */
const along = (points, x) => { let i = 1; while (i < points.length - 1 && points[i][0] < x) i++; const [a, b] = [points[i - 1], points[i]], k = Math.max(0, Math.min(1, (x - a[0]) / (b[0] - a[0]))); return a[1] + (b[1] - a[1]) * k * k * (3 - 2 * k); };

/** One propeller blade along +x, rounded like a wing. chord, twist: how wide (parts of r) and how steep (degrees) it is from the axis (0) to the tip (1). way: 1 when it turns to the left seen from above, else -1. */
function blade(r, { chord, twist, from = 0.11, to = 1, sweep = 0.05 }, way) {
  const N = 26, ring = [[0, 0], [0.06, 0.55], [0.25, 1], [0.55, 0.8], [0.85, 0.32], [1, 0.02], [0.8, -0.16], [0.45, -0.34], [0.15, -0.36]], p = new Float32Array(3 * (N + 1) * ring.length), index = [], M = ring.length;
  for (let i = 0; i <= N; i++) {
    const u = from + (to - from) * i / N, c = along(chord, u) * r, a = along(twist, u) * RAD, thick = c * (0.075 - 0.03 * u), back = sweep * r * Math.max(0, u - 0.55) ** 2 * 4;
    ring.forEach(([s, y], j) => { const z = (s - 0.35) * c, h = y * thick + 0.05 * c * 4 * s * (1 - s); p.set([u * r, h * Math.cos(a) - z * Math.sin(a), way * (z * Math.cos(a) + h * Math.sin(a) + back)], 3 * (i * M + j)); });
    if (i) for (let j = 0; j < M; j++) { const a0 = (i - 1) * M + j, a1 = (i - 1) * M + (j + 1) % M, b0 = i * M + j, b1 = i * M + (j + 1) % M; index.push(...(way > 0 ? [a0, a1, b0, a1, b1, b0] : [a0, b0, a1, a1, b0, b1])); }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(p, 3));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

/** Carbon with a name on it, all around a jet. */
function lettered(text = 'COLDBRICKS') {
  const c = Object.assign(document.createElement('canvas'), { width: 1024, height: 384 }), g = c.getContext('2d'), n = 16; // half of the way around: it is on there twice
  for (let y = 0; y < c.height; y += n) for (let x = 0; x < c.width; x += n) { // twill: every thread goes over two and under two
    const over = ((x / n + y / n) & 3) < 2, l = g.createLinearGradient(x, y, over ? x : x + n, over ? y + n : y), [a, b] = over ? [38, 24] : [19, 29];
    l.addColorStop(0, `rgb(${a - 8},${a - 7},${a - 5})`); l.addColorStop(0.5, `rgb(${b + 14},${b + 15},${b + 17})`); l.addColorStop(1, `rgb(${a - 10},${a - 9},${a - 7})`);
    g.fillStyle = l; g.fillRect(x, y, n, n);
  }
  Object.assign(g, { font: '600 128px Bahnschrift, "DIN Alternate", "Segoe UI", Arial, sans-serif', letterSpacing: '10px', textAlign: 'center', textBaseline: 'middle', fillStyle: '#e9ebed' });
  g.fillText(text, 512, 202);
  const t = Object.assign(new CanvasTexture(c), { colorSpace: 'srgb', anisotropy: 8, wrapS: RepeatWrapping });
  t.repeat.x = 2;
  t.offset.x = -0.25 + 0.75;
  return t;
}

/** A Mavic 3 Pro in its real size. Scanned by johnnokomis (CC BY 4.0, see web/drones/CREDITS.txt). Its motors had melted in the scan, propellers and glass were missing: those are new. */
function mavic(light, { parts, c, n }) {
  const { root, make, put, soft, rod, piece, shine, prop, done, metal, glass } = kit(light), skin = make(0xffffff, 0.5, { map: c, normalMap: n, metalness: 0.06, side: DoubleSide, warm: 5 }), hollow = make(0x0c0d0e, 0.9, { side: DoubleSide }), bell = make(0x24272b, 0.34, { metalness: 0.55, warm: 20 }), black = make(0x1b1d20, 0.4), orange = make(0xd8641a, 0.42), coat = make(0x0b0716, 0.02, { metalness: 0.75 }), barrel = make(0x15171a, 0.3, { metalness: 0.6 }), pane = make(0x030405, 0.035, { side: DoubleSide });
  root.position.y = 0.0653 - LEGS; // its feet are that far down
  const from = (name, on = root) => { const g = new Group(); for (const [k, m] of [[name, skin], [name + 'In', hollow]]) if (parts.has(k)) g.add(new Mesh(parts.get(k), m)); on.add(g); return g; };
  piece(from('body'), [0.09, 0.09, 0.24], 0.3);
  piece(from('cover'), [0.08, 0.014, 0.2], 0.32, true);
  piece(put(soft(0.052, 0.034, 0.11, 0.008), make(0x24272b, 0.5, { warm: 9 }), [0, -0.002, 0.05]), [0.052, 0.034, 0.11], 0.295, false, true); // the battery and a board, for when it opens
  piece(put(soft(0.05, 0.003, 0.09, 0.001), make(0x174a2b, 0.5, { warm: 25 }), [0, 0.012, -0.03]), [0.05, 0.003, 0.09], 0.33, false, true);

  // the camera. It hung a little crooked when it was scanned, here it looks straight ahead.
  const eye = new Group(), straight = new Group(), hinge = new Vector3(...mm(0, -19.5, -93)), z = new Vector3(-0.0996, -0.0215, 0.9948).normalize(), y = new Vector3(0, 1, 0).addScaledVector(z, -z.y).normalize(), x = new Vector3().crossVectors(y, z), way = new Matrix4().makeBasis(x, y, z), face = new Group();
  eye.position.copy(hinge);
  straight.quaternion.setFromRotationMatrix(way).invert();
  straight.quaternion.premultiply(new Group().rotateZ(0.021).quaternion);
  root.add(eye);
  eye.add(straight);
  from('eye', straight).position.copy(hinge).negate();
  face.position.set(...mm(0, -20, -110)).sub(hinge);
  face.quaternion.setFromRotationMatrix(way);
  straight.add(face);
  for (const [deep, points] of [[2, [[23.2, 17], [20.6, 20.4], [4.3, 20.4], [4.3, 6.9], [17.7, 1.9], [24.2, 12.7]]], [1.2, [[1.9, 20.2], [-16.5, 20.2], [-19, 17.5], [-18.9, 12.7], [-12.2, 1.9], [1.9, 6.3]]], [-0.25, [[2.3, 3.9], [-12.2, -1.1], [-12, -18.9], [16.7, -18.9], [17, -1.4]]]]) put(new ShapeGeometry(new Shape(points.map((p) => new Vector2(...mm(...p))))), pane, mm(0, 0, -deep), null, face);
  for (const [lx, ly, r, deep] of [[13.4, 11.2, 5.6, 2], [-8.2, 11.2, 5.6, 1.2], [2.4, -8.6, 8.6, -0.25]]) { // 166 mm, 70 mm, and the Hasselblad
    put(new TorusGeometry(...mm(r, 0.55), 10, 48), barrel, mm(lx, ly, -deep - 0.15), null, face);
    put(new TorusGeometry(...mm(r * 0.74, 0.3), 8, 48), metal, mm(lx, ly, -deep - 0.1), null, face);
    const dome = put(new SphereGeometry(r / 1000 * 0.72, 28, 14, 0, 2 * Math.PI, 0, UP), coat, mm(lx, ly, -deep), [-UP, 0, 0], face);
    dome.scale.y = 0.16;
  }
  piece(eye, [0.08, 0.055, 0.05], 0.3);

  // arms, motors and propellers. The motors lean outward a little, like the real ones.
  const shape = { chord: [[0.1, 0.12], [0.18, 0.16], [0.36, 0.225], [0.6, 0.19], [0.82, 0.14], [0.95, 0.1], [1, 0.035]], twist: [[0.1, 26], [0.36, 21], [0.7, 13], [1, 8]] }, side = [[0, 8.4], [6, 8.4], [6.3, 7], [10.6, 6.8], [12.7, 5.7], [13.5, 3.5], [13.5, -3.4], [13, -4.4], [11.8, -4.8]].map((p) => new Vector2(...mm(...p))), belly = new LatheGeometry(side.reverse(), 48), slot = soft(0.0044, 0.0042, 0.0014, 0.0005), ray = new Raycaster(), skinAt = (arm, x, y, z, way) => { ray.set(new Vector3(x, y, z + way * 0.08), new Vector3(0, 0, -way)); return ray.intersectObject(arm, true)[0]?.point.z ?? z + way * 0.016; }, back = [];
  for (const [i, [mx, mz, my, lean]] of [[-160.6, -82.6, -13.2, 8], [160.4, -81.6, -13.2, 8], [-127.4, 165.2, -12.4, 12], [127.4, 164.8, -12.4, 12]].entries()) {
    const arm = piece(from('arm' + i), [0.03, 0.05, 0.12], 0.305), stand = new Group(), turns = i % 3 ? 1 : -1;
    stand.position.set(...mm(mx, my, mz));
    stand.rotation.z = -Math.sign(mx) * lean * RAD;
    root.add(stand);
    const motor = piece(put(rod(0.0162, 0.007, 0.0158, 40), black, [0, 0.0005, 0], null, stand), [0.032, 0.022, 0.032], 0.295);
    put(rod(0.0141, 0.002, 0.0141, 40), metal, [0, 0.0043, 0], null, motor);
    put(belly, bell, [0, 0.0101, 0], null, motor);
    for (let k = 0; k < 9; k++) { const a = 2 * Math.PI * k / 9; put(slot, black, [0.0131 * Math.sin(a), 0.0101, 0.0131 * Math.cos(a)], [0, a, 0], motor); }
    const hub = prop([0, 0.0214, 0], 0.1165, { n: 2, wide: 0.2, color: black, on: stand, tint: 0.85, blades: (g) => {
      put(soft(0.034, 0.0052, 0.0125, 0.002), black, [0, 0, 0], null, g);
      put(rod(0.0072, 0.0068, 0.0078, 24), bell, [0, 0.001, 0], null, g);
      for (const s of [-1, 1]) put(rod(0.0029, 0.0012, 0.0029, 16), metal, [s * 0.0118, 0.0031, 0], null, g);
      for (const s of [0, Math.PI]) { put(blade(0.1165, { ...shape, to: 0.945 }, turns), black, [0, 0, 0], [0, s, 0], g); put(blade(0.1165, { ...shape, from: 0.945 }, turns), orange, [0, 0, 0], [0, s, 0], g); }
    } });
    hub.renderOrder = 3;
    const lx = mx / 1000, ly = (my - 11) / 1000, ahead = i < 2 ? -1 : 1; // the lights under the motors: red in front, green at the back
    if (i < 2) shine(0xff2413, new SphereGeometry(0.0021, 10, 8), [lx, ly, skinAt(arm, lx, ly, mz / 1000, ahead)]).scale.set(1.5, 0.8, 0.8); else back.push([lx, ly, skinAt(arm, lx, ly, mz / 1000, ahead)]);
  }
  const lamp = new Group();
  for (const at of back) shine(0x4dff88, new SphereGeometry(0.0026, 10, 8), at, null, lamp).scale.set(1.5, 0.8, 0.8);
  root.add(lamp);
  return done({ eye, lamp, tilt(a) { eye.rotation.x = Math.max(-95 * RAD, Math.min(70 * RAD, a)); } });
}

/** The COLDBRICKS 5 PRO with four jets instead of propellers. They point down to hover and back to fly. */
function quadjet(light, { parts, c, n, m, g: glow }) {
  const { root, make, put, soft, rod, piece, shine, fire, done, dark, metal } = kit(light), skin = make(0xffffff, 1, { map: c, normalMap: n, roughnessMap: m, metalnessMap: m, metalness: 1, emissiveMap: glow, emissive: 0xffffff, side: DoubleSide, warm: 6 });
  root.position.y = -LEGS;
  const from = (name) => { const h = new Mesh(parts.get(name), skin); root.add(h); return h; };
  const hull = piece(from('body'), [0.14, 0.09, 0.225], 0.3);
  piece(from('cover'), [0.12, 0.03, 0.215], 0.32, true);
  piece(put(soft(0.06, 0.03, 0.09, 0.008), dark, [0, 0.055, 0.03]), [0.06, 0.03, 0.09], 0.295, false, true);
  piece(put(soft(0.062, 0.003, 0.075, 0.001), make(0x174a2b, 0.5), [0, 0.062, -0.045]), [0.062, 0.003, 0.075], 0.33, false, true);
  const eye = new Group(), at = new Vector3(0, 0.0371, -0.0825);
  eye.position.copy(at);
  root.add(eye);
  const ball = from('eye');
  ball.position.copy(at).negate();
  eye.add(ball);
  piece(eye, [0.07, 0.073, 0.06], 0.3);

  const shell = make(0x868a8f, 0.36, { metalness: 0.62, warm: 16 }), under = make(0x2a2d31, 0.34, { metalness: 0.6, warm: 16 }), carbon = make(0xffffff, 0.3, { map: lettered(), metalness: 0.3, warm: 12 }), copper = make(0xb4622e, 0.24, { metalness: 0.95, warm: 14 }), burnt = make(0x6a4a3a, 0.28, { metalness: 0.95, side: DoubleSide, warm: 240 }), steel = make(0xa8adb3, 0.28, { metalness: 0.9 }), white = make(0xe6e8ea, 0.4), hot = make(0x1a0a04, 0.6, { side: DoubleSide, emissive: 0xff5a14, emissiveIntensity: 0, warm: 500 }), black = make(0x0d0e10, 0.45, { side: DoubleSide });
  const round = (points, sides = 56) => new LatheGeometry(points.map(([r, h]) => new Vector2(r / 1000, h / 1000)), sides);
  const front = round([[27.4, 23.6], [27.9, 24], [27.9, 34], [27.2, 44], [25.6, 51.5], [23.8, 55]]), sleeve = new CylinderGeometry(0.0277, 0.0277, 0.033, 64, 1, true), back = round([[17.8, -52], [21, -42], [24.6, -28], [26.8, -14], [27.5, -10.4], [27.4, -10]]), duct = round([[21.6, 54.5], [21, 46], [21, 30]]), cone = round([[0.01, 55.5], [2.6, 53], [5, 48], [6.2, 42.5], [6.3, 38]], 30), pipe = round([[17.9, -51], [16.8, -58], [14.8, -67]]), inside = round([[14.6, -67], [15.6, -56], [13.5, -46]]), plug = round([[7.6, -44], [6.8, -54], [0.1, -71]], 30), scoop = soft(0.0085, 0.0165, 0.004, 0.0016), slit = soft(0.0008, 0.0135, 0.0032, 0.0003);
  const pods = [], fans = [], tubes = [];
  for (const [i, [px, py, pz]] of [[-0.1883, 0.0768, -0.1211], [0.1882, 0.0768, -0.121], [-0.1798, 0.0725, 0.1258], [0.1797, 0.0725, 0.1257]].entries()) {
    const s = Math.sign(px);
    piece(from('arm' + [1, 0, 3, 2][i]), [0.03, 0.05, 0.12], 0.305);
    const seat = put(rod(0.0186, 0.007, 0.0186, 36), under, [px, py + 0.0018, pz]); // where the motor was: a lid, and the shaft the jet turns on
    put(rod(0.0118, 0.003, 0.0138, 30), copper, [0, 0.005, 0], null, seat);
    for (let k = 0; k < 6; k++) put(rod(0.0012, 0.0008, 0.0012, 10), steel, [0.0161 * Math.cos(k * RAD * 60), 0.0038, 0.0161 * Math.sin(k * RAD * 60)], null, seat);
    put(rod(0.0074, 0.03, 0.0074, 24), steel, [s * 0.0225, 0.0015, 0], [0, 0, UP], seat);
    put(rod(0.011, 0.0055, 0.011, 28), under, [s * 0.02, 0.0015, 0], [0, 0, UP], seat);
    const pod = new Group();
    pod.position.set(px + s * 0.0605, py + 0.0033, pz);
    root.add(pod);
    put(front, shell, [0, 0, 0], null, pod);
    put(sleeve, carbon, [0, 0.0068, 0], null, pod);
    put(back, shell, [0, 0, 0], null, pod);
    for (const h of [0.0237, -0.0101]) put(new TorusGeometry(0.02765, 0.0007, 8, 56), copper, [0, h, 0], [UP, 0, 0], pod);
    put(rod(0.0116, 0.0045, 0.0128, 30), copper, [-s * 0.0286, 0.0002, 0], [0, 0, UP], pod);
    put(new TorusGeometry(0.0227, 0.0019, 14, 56), copper, [0, 0.055, 0], [UP, 0, 0], pod);
    put(duct, black, [0, 0, 0], null, pod);
    put(rod(0.021, 0.002, 0.021, 40), black, [0, 0.031, 0], null, pod);
    for (const a of [-0.9, 0.9]) { const g = new Group(); g.rotation.y = a + (s > 0 ? UP : -UP); put(scoop, under, [0, -0.024, 0.0253], [0.16, 0, 0], g); pod.add(g); } // cooling air
    for (let k = 0; k < 7; k++) { const g = new Group(); g.rotation.y = (k - 3) * 0.105 + (s > 0 ? UP : -UP); put(slit, black, [0, 0.0385, 0.0266], [-0.06, 0, 0], g); pod.add(g); }
    const fan = new Group();
    fan.position.y = 0.0415;
    for (let k = 0; k < 16; k++) { const arm = new Group(); arm.rotation.y = 2 * Math.PI * k / 16; put(soft(0.0152, 0.0007, 0.0068, 0.0003), steel, [0.0133, 0, 0], [0.72, 0, 0], arm); fan.add(arm); }
    put(cone, under, [0, -0.0415, 0], null, fan);
    for (let k = 0; k < 26; k++) { const h = k / 25, r = 0.9 + 4.3 * h; put(new SphereGeometry(0.00062, 6, 5), white, [r / 1000 * Math.cos(k * 0.21), (13.2 - 1.2 * h - 7.2 * h * h) / 1000, r / 1000 * Math.sin(k * 0.21)], null, fan); } // the white spiral says that it turns
    pod.add(fan);
    put(pipe, burnt, [0, 0, 0], null, pod);
    put(inside, hot, [0, 0, 0], null, pod);
    put(plug, burnt, [0, 0, 0], null, pod);
    put(new TorusGeometry(0.0179, 0.0009, 10, 48), steel, [0, -0.0515, 0], [UP, 0, 0], pod);
    if (i < 2) shine(s < 0 ? 0xff2413 : 0x1dff5a, new SphereGeometry(0.0026, 10, 8), [s * 0.0262, -0.0185, 0], null, pod);
    const flame = fire(0.0146, 0.5);
    flame.position.y = -0.0655;
    flame.rotation.x = Math.PI;
    pod.add(flame);
    piece(pod, [0.057, 0.125, 0.057], 0.29);
    pod.name = 'jet';
    pods.push(pod);
    fans.push(fan);
    tubes.push(flame);
  }
  const lamp = shine(0xffffff, new SphereGeometry(0.0036, 10, 8), [0, 0.079, 0.1265]);
  let angle = 0, power = 0;
  return done({ eye, lamp, rotors: 4,
    tilt(a) { eye.rotation.x = Math.max(-95 * RAD, Math.min(50 * RAD, a)); },
    spin(a, speed) { fans.forEach((f, i) => { f.rotation.y = (i % 3 ? a : -a) * 1.7; }); this.fast = false; hot.emissiveIntensity = 3.2 * power; },
    tick({ t, dt, push, full, heat, run, ahead = 0, up = 9.81 }) { // ahead, up: which way it has to push right now, m/s2
      const to = run ? Math.max(-0.6, Math.min(1.5, Math.atan2(ahead, Math.max(1.5, up)))) : 0;
      angle += (to - angle) * (1 - Math.exp(-dt / 0.12));
      power += ((run ? 0.34 + 0.66 * Math.max(full ** 1.5, push) : 0) - power) * (1 - Math.exp(-dt / 0.14));
      for (const p of pods) p.rotation.x = -angle;
      tubes.forEach((f, i) => { const u = f.material.uniforms; u.t.value = (t + i * 0.37) % 100; u.power.value = power; u.hot.value = heat ? 1 : 0; f.scale.set(1, 0.16 + 0.95 * power * (0.94 + 0.06 * Math.sin(t * 71 + 2 * i)), 1); f.visible = power > 0.02; });
    } });
}

const BUILD = { mavic: [mavic, 'cn'], quadjet: [quadjet, 'cnmg'] };
export const SCANS = Object.keys(BUILD);
export const filesOf = (id) => [`${id}.glb`, ...[...BUILD[id][1]].map((k) => `${id}_${k}.avif`)];
let reader;

/** The shapes in a file, by their names. */
export async function shape(url) {
  reader ??= new GLTFLoader().setDRACOLoader(new DRACOLoader().setDecoderPath('draco/'));
  const { scene } = await reader.loadAsync(url), parts = new Map();
  scene.traverse((m) => { if (m.isMesh) parts.set(m.name, m.geometry); });
  return parts;
}

/** Gets one of them from the server and builds it. */
export async function scan(id, light) {
  const [make, pictures] = BUILD[id], [file, ...skins] = filesOf(id).map((f) => `drones/${f}`);
  const [parts, ...maps] = await Promise.all([shape(file), ...skins.map((f) => new TextureLoader().loadAsync(f))]);
  maps.forEach((t, i) => Object.assign(t, { flipY: false, anisotropy: 8, colorSpace: 'cg'.includes(pictures[i]) ? 'srgb' : '', minFilter: LinearMipmapLinearFilter }));
  return make(light, { parts, ...Object.fromEntries([...pictures].map((k, i) => [k, maps[i]])) });
}
