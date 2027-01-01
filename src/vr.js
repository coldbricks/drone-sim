// In a headset: the same sim for two eyes, two hands and one's own head. The browser talks to the headset (WebXR: over Virtual Desktop, Link or SteamVR), and the graphics card of the computer draws both
// eyes. Every picture comes when the headset asks for it. Hands and boards are laid over the finished picture, in the measures of the room at home.
import { AdditiveBlending, CylinderGeometry, DirectionalLight, Group, HemisphereLight, Mesh, PerspectiveCamera, Quaternion, Scene, ShaderMaterial, SRGBColorSpace, Vector3, WebGLRenderTarget } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const FAR = 45000, NEAR = 0.05, SHARP = [0.5, 0.56, 0.63, 0.71, 0.8, 0.9, 1], _p = new Vector3(), _q = new Quaternion(), _w = new Vector3();
const BUTTONS = [['trigger', 0], ['grip', 1], ['stick', 3], ['low', 4], ['high', 5]]; // low: A and X, high: B and Y

class Hand {
  there = false;
  p = new Vector3(); q = new Quaternion(); // the hand
  from = new Vector3(); way = new Vector3(0, 0, -1); // where it points
  x = 0; y = 0; // its stick
  pull = 0; // the trigger, 0 to 1
  held = new Set(); // which buttons are down
  went = new Set(); // and which went down since they were last asked for, see heard()
  motor = null;

  read(pad) {
    this.motor = pad?.hapticActuators?.[0] ?? pad?.vibrationActuator ?? null;
    [this.x, this.y] = pad ? [pad.axes[2] ?? pad.axes[0] ?? 0, pad.axes[3] ?? pad.axes[1] ?? 0] : [0, 0];
    this.pull = pad?.buttons[0]?.value ?? 0;
    for (const [name, i] of BUTTONS) {
      const b = pad?.buttons[i], v = b?.value || (b?.pressed ? 1 : 0), was = this.held.has(name), now = v > (was ? 0.35 : 0.55); // a trigger that is held halfway does not flutter
      if (now && !was) this.went.add(name);
      if (now) this.held.add(name); else this.held.delete(name);
    }
  }
}

const RATES = [72, 75, 80, 90, 100, 120, 144].map((hz) => 1000 / hz);
/** How often the headset asks, in milliseconds, from the times between the pictures. Each of them is that long or a whole multiple of it, even when hardly any picture comes in time. Where two fit: the slower one. */
export function beatOf(gaps) {
  const some = gaps.filter((g) => g < 70), off = RATES.map((b) => some.reduce((s, g) => s + Math.abs(g - Math.max(1, Math.round(g / b)) * b), 0) / some.length), best = Math.min(...off);
  return some.length < 20 ? null : RATES[off.findIndex((x) => x < best + 0.1)];
}

export class Vr {
  on = false;
  asking = false; // the browser is just moving over to the graphics card of the headset
  head = { p: new Vector3(0, 1.6, 0), q: new Quaternion() };
  hands = { left: new Hand(), right: new Hand() };
  eyes = [];
  room = new Scene(); // what is laid over the picture: hands and boards
  beat = 1000 / 90; // milliseconds from picture to picture, when none is late
  asks = 90; // how many pictures a second the headset asks for
  gap = 0; // how long ago the one before this one was
  took = 0; // milliseconds from the beginning of a picture until it was drawn, with the graphics card if it waits for that
  sharp = SHARP.length - 1; // how finely it is drawn, one of the steps above
  most = 12.6e6; // so many pixels the headset's picture has at most, both eyes together. Many ask for far more, and then handing it over alone takes a good part of the time
  fixed = null; // somebody wants it exactly this fine, one of the steps, whatever comes late. null: it finds out by itself
  braced = false; // something heavy is on its way: it is drawn coarser before that, not after the first pictures came late, see brace()
  #calm = 0; // how fine it was before
  depth = 1; // how far apart the eyes are, times as far as they really are
  strained = false; // it asks for 120 or 144 pictures a second, and that is too much here
  /** Does it wait for the graphics card itself, right after drawing? Chrome does so anyway on Windows before it hands a picture to the headset, but it asks over and over, and NVIDIA's driver takes a nap at each
   *  question. In a process with the coarse clock of Windows such a nap lasts up to 15.6 ms, and then half of all pictures come too late. Reading one pixel waits to the point, and after that nothing is left to ask for. */
  waits = /Windows/.test(globalThis.navigator?.userAgent ?? '');
  /** What the sticks look like to input.js: a controller like any other, without buttons. */
  pad = { connected: true, mapping: 'standard', id: 'headset', axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) };
  #session = null;
  #space = null;
  #layer = null;
  #to = null; // the picture the headset takes
  #last = 0;
  #begin = 0;
  #n = 0; // pictures so far
  #gaps = [];
  #maybe = 0; // the beat it looked like the last time
  #half = false; // it asks more often than this computer can draw, so every other time has to do, and that is what beat says then
  #cost = [];
  #since = 0; // when something else was shown, or how fine it is changed
  #up = 0; // when it became finer, as long as nobody knows whether that was too much
  #wait = 1500;
  #bad = 0; // how many times in a row it did not keep up
  #seen = 0;
  #late = 0;
  #low = 0; // since when it has been much coarser than the headset can show
  #from = null; // how it was before it became coarser
  #limit = Infinity; // milliseconds: with so many it was too slow
  #rest = 30000; // for how long it is left alone when coarser was no help
  #share = 0.4; // how much of the time goes with the number of pixels, as far as that is known
  #vain = 0; // until then that would be of no use
  #models = {};
  #dot = new WebGLRenderTarget(1, 1, { depthBuffer: false });
  #pixel = new Uint8Array(4);
  #slip = null; // where the card writes that pixel when it is through with both eyes
  #asked = false;

  /** exact: is depth written the exact way (finish.js)? picture(t): draws one, ended(): VR is over, shown(on): the headset was put on or taken off, straight(): this is how one sits straight now. */
  constructor(renderer, exact, { picture, ended, shown, straight }) {
    Object.assign(this, { renderer, exact, picture, ended, shown, straight });
    const sun = new DirectionalLight(0xffffff, 2.2);
    sun.position.set(0.3, 1, 0.5);
    this.room.add(new HemisphereLight(0xffffff, 0x555555, 1.6), sun);
    this.beam = new Mesh(new CylinderGeometry(0.0012, 0.0012, 1, 8, 1, true).translate(0, 0.5, 0).rotateX(-Math.PI / 2), new ShaderMaterial({
      transparent: true, depthWrite: false, blending: AdditiveBlending, uniforms: { color: { value: new Vector3(1, 1, 1) } },
      vertexShader: 'varying float far; void main() { far = -position.z; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: 'varying float far; uniform vec3 color; void main() { gl_FragColor = vec4(color, .75 * (1. - far) * smoothstep(0., .03, far)); }' }));
    this.beam.visible = false;
    this.beam.renderOrder = 5;
    this.room.add(this.beam);
  }

  /** How the left eye looks into the world: sixteen numbers, or null. */
  get lens() { return this.eyes[0]?.lens ?? null; }
  get size() { const b = this.eyes[0]?.box, k = SHARP[this.sharp]; return b ? { x: Math.round(b[2] * k), y: Math.round(b[3] * k) } : null; }

  async start() {
    const { renderer } = this, gl = renderer.getContext(), { xr } = navigator;
    if (!xr) throw new Error('This browser has no VR. Chrome and Edge on the computer have it.');
    let session;
    try { session = await xr.requestSession('immersive-vr', { optionalFeatures: ['local-floor'] }); } catch (err) { // has to be the first thing after the click
      const there = await xr.isSessionSupported('immersive-vr').catch(() => false);
      throw Object.assign(new Error(there ? `The headset does not start: ${err.message}` : 'NO HEADSET. Put it on, connect it to this computer (Virtual Desktop, Link, SteamVR), then press VR again.'), { none: !there });
    }
    try {
      this.asking = true;
      await gl.makeXRCompatible(); // it can fail or lose all pictures, in any order: then asking stays as it is, see putOn() in main.js
      this.asking = false;
      const small = new XRWebGLLayer(session, gl, { antialias: false, alpha: false, depth: false, stencil: false, framebufferScaleFactor: 0.25 }), // only to learn how large it should be
        layer = this.#layer = new XRWebGLLayer(session, gl, { antialias: true, alpha: false, depth: true, stencil: false, framebufferScaleFactor: Math.min(1, Math.sqrt(this.most / (16 * small.framebufferWidth * small.framebufferHeight))) });
      session.updateRenderState({ baseLayer: layer, depthNear: NEAR, depthFar: FAR });
      this.#space = await session.requestReferenceSpace('local-floor').catch(() => session.requestReferenceSpace('local'));
      this.#to = new WebGLRenderTarget(layer.framebufferWidth, layer.framebufferHeight, { colorSpace: SRGBColorSpace });
      this.#to.isXRRenderTarget = true;
      renderer.initRenderTarget(this.#dot);
    } catch (err) { session.end().catch(() => {}); throw err; }
    this.#session = session;
    this.#space.addEventListener('reset', () => this.straight());
    session.addEventListener('end', () => this.#end());
    session.addEventListener('visibilitychange', () => this.shown?.(session.visibilityState !== 'hidden'));
    this.eyes.length = 0;
    this.#last = this.#n = 0;
    this.beat = 1000 / 90; // most of them, until it is known
    this.asks = 90;
    this.#maybe = 0;
    this.#half = false;
    this.sharp = SHARP.length - 3; // the first seconds are the hardest, everything is still on its way. It gets finer by itself
    this.strained = this.braced = false;
    this.anew();
    this.#hands().catch(() => {}); // without them it is the beam and the boards alone
    this.on = true;
    session.requestAnimationFrame(this.#frame);
  }

  stop() { this.#session?.end().catch(() => {}); }

  /** Milliseconds until the next picture begins, a little less to be sure. */
  get spare() { return Math.max(this.beat, this.#real) - 1 - (performance.now() - this.#begin); }
  #real = 0; // how far apart they come right now. When the card cannot keep up the headset leaves every other one out, and then there is twice the time in between

  /** on: the physics needs the graphics card as well for a while. Two steps coarser at once, and as fine as before when that is over. True when it changed. */
  brace(on) {
    if (on === this.braced || this.fixed !== null) return false;
    this.braced = on;
    const was = this.sharp;
    if (on) { this.#calm = was; this.sharp = Math.max(Math.min(was, 2), was - 2); } else { this.sharp = Math.max(was, Math.min(this.#calm, was + 2)); this.#up = 0; }
    this.#since = performance.now();
    this.#cost = [];
    this.#seen = this.#late = 0;
    return was !== this.sharp;
  }

  #end() {
    this.on = false;
    this.#session = this.#space = this.#layer = null;
    this.#to?.dispose();
    this.#to = null;
    for (const h of Object.values(this.hands)) { h.there = false; h.read(null); }
    this.heard();
    this.renderer.setRenderTarget(null);
    this.ended();
  }

  /** The controllers as they are, with everything on them that moves. */
  async #hands() {
    for (const side of ['left', 'right']) {
      if (this.#models[side]) continue;
      const { scene } = await new GLTFLoader().loadAsync(`vr/${side}.glb`), g = new Group();
      g.add(scene);
      g.moves = [];
      scene.traverse((x) => {
        const [, name] = /^(.*)_value$/.exec(x.name) ?? [], [min, max] = ['min', 'max'].map((k) => scene.getObjectByName(`${name}_${k}`));
        if (name && min && max) g.moves.push({ x, min, max, by: { xr_standard_trigger_pressed: (h) => h.pull, xr_standard_thumbstick_xaxis_pressed: (h) => h.x / 2 + 0.5, xr_standard_thumbstick_yaxis_pressed: (h) => h.y / 2 + 0.5, xr_standard_squeeze_pressed: (h) => +h.held.has('grip'), a_button_pressed: (h) => +h.held.has('low'), x_button_pressed: (h) => +h.held.has('low'), b_button_pressed: (h) => +h.held.has('high'), y_button_pressed: (h) => +h.held.has('high') }[name] });
      });
      g.visible = false;
      this.#models[side] = g;
      this.room.add(g);
    }
  }

  /** Whoever wanted to know which buttons went down knows it now. */
  heard() { for (const h of Object.values(this.hands)) h.went.clear(); }

  /** Something else is shown from now on. If every other picture had to do before, it is worth another try. */
  anew() { if (this.#half) { this.#half = false; this.beat /= 2; this.sharp = SHARP.length >> 1; } this.#gaps = []; this.#bad = this.#vain = this.#up = 0; this.#from = null; this.#wait = 1500; this.#rest = 30000; this.#limit = Infinity; this.#since = this.#low = performance.now(); }

  #frame = (t, f) => {
    const session = this.#session;
    if (!session) return;
    session.requestAnimationFrame(this.#frame);
    this.#begin = performance.now();
    const pose = f.getViewerPose(this.#space);
    if (!pose) return;
    this.gap = this.#last ? t - this.#last : 0;
    if (this.gap > 0) { this.#gaps.push(this.gap); this.#real += 0.15 * (Math.min(this.gap, 3 * this.beat) - this.#real); }
    if (this.#gaps.length >= 60) {
      const b = beatOf(this.#gaps) ?? this.beat;
      if (!this.#half && (b === this.#maybe || !this.#maybe)) { this.beat = b; this.asks = Math.round(1000 / b); }
      this.#maybe = b;
      this.#gaps = [];
    }
    this.#last = t;
    const first = !this.eyes.length;
    pose.views.forEach((v, i) => {
      const e = this.eyes[i] ??= { camera: new PerspectiveCamera(), box: [0, 0, 1, 1], p: new Vector3(), q: new Quaternion(), lens: null }, b = this.#layer.getViewport(v), { position: p, orientation: q } = v.transform;
      e.camera._reversedDepth = this.exact;
      e.box = [b.x, b.y, b.width, b.height];
      e.p.set(p.x, p.y, p.z);
      e.q.set(q.x, q.y, q.z, q.w);
      e.lens = v.projectionMatrix;
    });
    this.eyes.length = pose.views.length;
    const { position: p, orientation: q } = pose.transform;
    this.head.p.set(p.x, p.y, p.z);
    this.head.q.set(q.x, q.y, q.z, q.w);
    for (const h of Object.values(this.hands)) h.there = false;
    for (const s of session.inputSources) {
      const h = this.hands[s.handedness], ray = h && s.gamepad && f.getPose(s.targetRaySpace, this.#space);
      if (!ray) continue;
      const grip = (s.gripSpace && f.getPose(s.gripSpace, this.#space)) ?? ray, { position: a, orientation: b } = ray.transform, { position: c, orientation: d } = grip.transform;
      h.there = true;
      h.from.set(a.x, a.y, a.z);
      h.way.set(0, 0, -1).applyQuaternion(_q.set(b.x, b.y, b.z, b.w));
      h.p.set(c.x, c.y, c.z);
      h.q.set(d.x, d.y, d.z, d.w);
      h.read(s.gamepad);
    }
    for (const h of Object.values(this.hands)) if (!h.there) h.read(null);
    const { left, right } = this.hands;
    this.pad.axes = [left.x, left.y, right.x, right.y];
    if (first || ++this.#n === 45) this.straight(); // the very first moments it may not know yet where it is
    this.picture(t);
    this.renderer.setRenderTarget(null); // outside of this the headset's picture must not be touched
  };

  /** Puts the eyes where one sits, and the camera of the screen right between them, looking as wide as both together: that one says what is needed. size: how many pixels it would have. */
  sit(seat, camera, size) {
    const near = NEAR * seat.big, { exact } = this, c = exact ? near / (FAR - near) : (FAR + near) / (near - FAR), d = exact ? FAR * near / (FAR - near) : 2 * FAR * near / (near - FAR), small = this.size;
    let wide = 0, tall = 0;
    for (const e of this.eyes) {
      const l = e.lens, m = e.camera;
      seat.place(_p.copy(e.p).sub(this.head.p).multiplyScalar(this.depth).add(this.head.p), m.position);
      seat.turned(e.q, m.quaternion);
      m.projectionMatrix.set(l[0], 0, l[8], 0, 0, l[5], l[9], 0, 0, 0, c, d, 0, 0, -1, 0);
      m.projectionMatrixInverse.copy(m.projectionMatrix).invert();
      m.updateMatrixWorld();
      wide = Math.max(wide, (1 + Math.abs(l[8])) / l[0]);
      tall = Math.max(tall, (1 + Math.abs(l[9])) / l[5]);
    }
    seat.place(this.head.p, camera.position);
    seat.turned(this.head.q, camera.quaternion);
    camera.fov = 360 / Math.PI * Math.atan(tall);
    camera.aspect = wide / tall;
    camera.near = near;
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    if (small) size.set(Math.round(wide * small.x * this.eyes[0].lens[0]), Math.round(tall * small.y * this.eyes[0].lens[5]));
  }

  /** Both eyes. paint(camera, to, last): draws one into the headset's picture. */
  draw(paint) {
    const { renderer, eyes } = this, to = this.#to, auto = renderer.autoClear, gl = renderer.getContext();
    this.#dress();
    eyes.forEach((e, i) => {
      renderer.setRenderTargetFramebuffer(to, this.#layer.framebuffer);
      to.viewport.set(...e.box);
      to.scissor.set(...e.box);
      to.scissorTest = true;
      paint(e.camera, to, i === eyes.length - 1);
      const { lens: l, camera: m } = e, n = 0.02, f = 100; // the room at home, laid over it
      m.position.copy(e.p);
      m.quaternion.copy(e.q);
      m.projectionMatrix.set(l[0], 0, l[8], 0, 0, l[5], l[9], 0, 0, 0, (f + n) / (n - f), 2 * f * n / (n - f), 0, 0, -1, 0);
      m.projectionMatrixInverse.copy(m.projectionMatrix).invert();
      m._reversedDepth = false;
      m.updateMatrixWorld();
      renderer.autoClear = false;
      renderer.setRenderTarget(to);
      renderer.render(this.room, m);
      renderer.autoClear = auto;
      m._reversedDepth = this.exact;
      gl.flush(); // the card may begin with it while the next one is on its way
    });
    if (this.waits) this.#ask();
    this.took = performance.now() - this.#begin;
  }

  /** Asks for one pixel behind everything that was drawn. It comes when the card is that far, and until then there is time for something else. */
  #ask() {
    const { renderer } = this, gl = renderer.getContext(), was = renderer.getRenderTarget();
    if (!this.#slip) { this.#slip = gl.createBuffer(); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, this.#slip); gl.bufferData(gl.PIXEL_PACK_BUFFER, 4, gl.STREAM_COPY); } else gl.bindBuffer(gl.PIXEL_PACK_BUFFER, this.#slip);
    renderer.setRenderTarget(this.#dot);
    gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, 0);
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
    renderer.setRenderTarget(was);
    gl.flush();
    this.#asked = true;
  }

  /** Waits until the card is through with both eyes, see waits. What it was given after that does not count. */
  wait() {
    if (!this.#asked) return;
    const gl = this.renderer.getContext(), t0 = performance.now();
    this.#asked = false;
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, this.#slip);
    gl.getBufferSubData(gl.PIXEL_PACK_BUFFER, 0, this.#pixel);
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
    this.took = performance.now() - this.#begin;
    const waited = performance.now() - t0 > 0.6, d = this.took - this.#through; // without a wait it was through before that, nobody knows when
    this.#through = Math.max(0, waited ? this.#through + (d > 0 ? 0.3 : 1) * d : Math.min(this.#through, this.took) - 1.5);
  }
  #through = 0; // so many milliseconds after a picture begins the card is through with it, going by the last ones
  /** Milliseconds until the card is through with both eyes, more or less. */
  get left() { return this.#asked ? this.#through - 0.7 - (performance.now() - this.#begin) : 0; }

  /** The hands as they are held right now. */
  #dress() {
    for (const [side, g] of Object.entries(this.#models)) {
      const h = this.hands[side];
      g.visible = h.there;
      if (!h.there) continue;
      g.position.copy(h.p);
      g.quaternion.copy(h.q);
      for (const { x, min, max, by } of g.moves) { const k = by?.(h) ?? 0; x.position.lerpVectors(min.position, max.position, k); x.quaternion.slerpQuaternions(min.quaternion, max.quaternion, k); }
    }
    const { there, from, way } = this.hands.right;
    this.beam.visible = this.beam.visible && there;
    if (there) { this.beam.position.copy(from); this.beam.quaternion.setFromUnitVectors(_w.set(0, 0, -1), way); }
  }

  /** How finely it can be drawn. card: what a picture took on the graphics card, in milliseconds, or null, for when it does not wait for that itself. What counts is whether pictures come late, because nobody says how much
   *  time the browser and the headset need for themselves. Too many of them twice in a row, or far too many: coarser, step by step, until it is good. If it does not get better, something else is in the way, or the headset only asks half
   *  as often on purpose: then it is as sharp as before and left alone for a while. And finer again as soon as that seems to fit, each time a little later when it did not. True when it changed. */
  spent(card, now = performance.now()) {
    if (this.fixed !== null) { const same = this.sharp === this.fixed; this.sharp = this.fixed; this.braced = false; this.#cost = []; this.#seen = this.#late = 0; this.#since = now; return !same; }
    const { gap, beat, sharp: was, waits } = this, quick = beat < 9.5; // 120 times a second and more: there a late one is shorter, and it is worth a little sharpness, but not all of it
    if (now - this.#since < 700 || gap > 400) { this.#cost = []; this.#seen = this.#late = 0; return false; } // what was just loaded or made does not count
    if (waits) card = this.took;
    if (card !== null) this.#cost.push(card);
    this.#seen++;
    if (gap > 1.4 * beat) this.#late++;
    if (this.#seen < 45) return false;
    const all = this.#cost.sort((a, b) => a - b), ms = all[all.length >> 1] ?? beat, most = all[Math.floor(0.9 * all.length)] ?? beat, late = this.#late / this.#seen, from = this.#from,
      slow = late > (!quick ? 0.08 : was > 3 ? 0.1 : 0.25), mine = ms > (waits ? 0.4 : 0.5) * beat; // when it is through long before, it is not the picture that takes so long
    this.#cost = [];
    this.#seen = this.#late = 0;
    this.#bad = slow && mine ? this.#bad + 1 : 0;
    if (was > 2) this.#low = now;
    this.strained ||= quick && now - this.#low > 10000; // not for a moment, as when something breaks
    if (this.#up && now - this.#up > 5000) { this.#up = 0; this.#wait = 1500; } // that went well
    if (from && from.ms > 0) this.#share = Math.max(0.25, Math.min(0.9, (1 - ms / from.ms) / (1 - (SHARP[was] / SHARP[from.last]) ** 2)));
    if (!slow) { this.#from = null; this.#limit *= 1.005; }
    if (!was && slow && quick) { // not even the coarsest picture keeps up: then every other one, as sharp as can be. Half of 144 is 72, and that is steady
      this.#half = this.strained = true;
      this.beat *= 2;
      this.sharp = SHARP.length - 1;
      this.#from = null;
      this.#limit = Infinity;
      this.#wait = 1500;
    } else if (from && slow && late > 0.6 * from.late && (!was || !mine || (!waits && ms > 0.93 * from.ms))) { // that was no help
      this.sharp = from.sharp;
      this.#from = null;
      this.#vain = now + this.#rest;
      this.#rest = Math.min(600000, 2 * this.#rest);
    } else if (was && (this.#bad > 1 || (this.#bad && late > (quick ? 0.6 : 0.25))) && now > this.#vain) {
      this.sharp = Math.max(0, was - (late > 0.4 && !this.#up ? 2 : 1)); // right after a try only back to where it was good
      this.#from = { sharp: was, late, ...from, last: was, ms };
      this.#limit = Math.min(this.#limit, most);
      this.#wait = this.#up ? Math.min(60000, 2 * this.#wait) : 1500;
      this.#up = 0;
    } else if (!this.braced && was < SHARP.length - 1 && late < (quick ? 0.05 : 0.03) && now - this.#since > this.#wait && (!waits || most * (1 + this.#share * ((SHARP[was + 1] / SHARP[was]) ** 2 - 1)) < 0.97 * this.#limit)) {
      this.sharp++;
      this.#up = now;
    } else { if (from) from.ms = NaN; return false; }
    this.#bad = 0;
    this.#since = now;
    return true;
  }

  /** A nudge in both hands, or in one. */
  rumble(ms, hard, side = null) { for (const [k, h] of Object.entries(this.hands)) if (!side || k === side) { try { const no = h.motor?.pulse?.(Math.min(1, hard), ms); no?.catch?.(() => {}); } catch { /* it has no motor */ } } }
}
