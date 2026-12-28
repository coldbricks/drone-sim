import { PerspectiveCamera, Scene, Vector2, Vector3, WebGLRenderer } from 'three';
import { Air, PHOTO } from './air.js';
import { Areas, api } from './areas.js';
import { photoTime, sunFor, timeOf } from './clock.js';
import { Course } from './course.js';
import { Drone, MODES, forward } from './drone.js';
import { Hud, far, lap, say } from './hud.js';
import { Input } from './input.js';
import { Light } from './light.js';
import { Body, Models, Scope, Sky } from './things.js';
import { World } from './world.js';

const $ = (id) => document.getElementById(id), RAD = Math.PI / 180;
const WIDE = 0.6966; // half the width of the picture at 1 m: 82.1 degrees corner to corner on a 4:3 chip, the Mini 4 Pro's 24 mm lens
const css = (name) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();
const VIEWS = ['CAMERA', 'BEHIND', 'PILOT'];

const canvas = $('view');
const renderer = new WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
const scene = new Scene(), camera = new PerspectiveCamera(45, 1, 0.15, 45000), size = new Vector2();
const drone = new Drone(), hud = new Hud(), air = new Air(renderer), light = new Light(renderer, air), sky = new Sky(scene, air), body = new Body(light);
scene.add(body);
light.warm(scene);

let world, course, models, scope, view = 0, busy = true, shown = 'photo', sunNow = { ...PHOTO, label: 'PHOTO' }, scopeOn = false, area = null, last = 0, warned = '';
let env = { ground: null, near: [], found: {}, sweep: () => null };
let kept = 0, going = 0;
const before = new Vector3(), chase = new Vector3(), look = new Vector3(), _v = new Vector3();

// ------------------------------------------------ what the buttons do

const mode = (m) => {
  drone.mode = m;
  document.querySelectorAll('[data-mode]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.mode === m));
  say(`${MODES[m].name}: ${Math.round(MODES[m].h * hud.u.speed[0])} ${hud.u.speed[1]}, ${MODES[m].senses ? 'stops for obstacles' : 'does not stop for obstacles'}`, '', 2.5);
};
const panel = (id, on = $(id).hidden) => { for (const p of ['areas', 'keys']) $(p).hidden = p !== id || !on; if (id === 'areas' && on) areas.draw(); };
const actions = {
  C: () => mode('C'), N: () => mode('N'), S: () => mode('S'),
  slower: () => mode({ S: 'N', N: 'C', C: 'C' }[drone.mode]), faster: () => mode({ C: 'N', N: 'S', S: 'S' }[drone.mode]),
  view: () => { view = (view + 1) % 3; chase.set(0, 0, 0); say(`${VIEWS[view]} VIEW`, '', 1.5); },
  home: () => { if (drone.landed || drone.crashed) return; drone.auto = drone.auto === 'home' ? null : 'home'; say(drone.auto ? 'Coming home. Move a stick to take over.' : 'You have it', '', 3); },
  land: () => { if (drone.landed || drone.crashed) return; drone.auto = drone.auto === 'land' ? null : 'land'; say(drone.auto ? 'Landing here. Move a stick to stop.' : 'You have it', '', 3); },
  level: () => { drone.gimbal = drone.gimbal < -45 ? 0 : Math.abs(drone.gimbal) < 2 ? -90 : 0; },
  reset: () => { if (area?.start) toStart(); },
  ring: () => areas.ring(), unring: () => areas.unring(),
  areas: () => panel('areas'), keys: () => panel('keys'), back: () => { if (!$('areas').hidden || !$('keys').hidden) { document.activeElement?.blur(); panel('areas', false); } else drone.auto = null; },
  prev: () => areas.step(-1), next: () => areas.step(1), pick: () => { const b = areas.picked; if (b) { panel('areas', false); b.click(); } },
  light: () => sim.nextLight(), earlier: () => sim.turnClock(-15), later: () => sim.turnClock(15), units: () => say(`${hud.nextUnits()} units`, '', 1.5),
  full: () => (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()),
};
const input = new Input((name) => { if (!busy || ['areas', 'keys', 'back', 'full'].includes(name)) actions[name]?.(); });
input.menu = () => !$('areas').hidden;

// ------------------------------------------------ areas

const sim = {
  drone, input, hud,
  get course() { return course; }, get models() { return models; }, get world() { return world; }, get shown() { return shown; }, get sunNow() { return sunNow; }, get photo() { return area?.photo ?? PHOTO; }, light, air, sky, get scopeOn() { return scopeOn; }, get env() { return env; }, get busy() { return busy; },
  get area() { return area; },
  near: () => { const e = world.toEarth(drone.pos); return [e.lat, e.lon]; },
  start: () => ({ ...world.toEarth(drone.pos), heading: Math.round((drone.yaw / RAD + 360) % 360), gimbal: Math.round(drone.gimbal) }),
  look: () => { const p = world.hit(camera.position, camera.getWorldDirection(_v).clone()); return p && world.toEarth(p); },
  /** how: 'photo', 'now', 'night', or minutes after midnight on the day Google took its pictures. */
  setLight(how, { quiet, live } = {}) {
    shown = how;
    sunNow = sunFor(how, sim.place);
    air.set(sunNow, { mirror: !live });
    sky.follow(sim.photo.expose);
    if (quiet) return;
    say(how === 'photo' ? 'Light as photographed' : how === 'night' ? 'Night' : `${sunNow.label}, sun ${sunNow.height > 0.5 ? `${Math.round(sunNow.height)}° high in the ${['north', 'northeast', 'east', 'southeast', 'south', 'southwest', 'west', 'northwest'][Math.round(sunNow.azimuth / 45) % 8]}` : 'is down'}`, '', 2.5);
    if (live) areas.light(); else areas.changed();
  },
  get place() { return { lat: area?.start?.lat ?? 42.7, lon: area?.start?.lon ?? -73.8, photo: sim.photo }; },
  get photoClock() { return photoTime(sim.place); },
  /** One after the other: as in the pictures, morning, evening, night. */
  nextLight() {
    const p = sim.place, all = ['photo', timeOf(16, false, p), timeOf(7, true, p), 'night'], at = typeof shown === 'number' ? (shown < 780 ? 1 : 2) : all.indexOf(shown);
    sim.setLight(all[(at + 1) % 4]);
  },
  turnClock(by) {
    const p = sim.place, from = typeof shown === 'number' ? shown : photoTime(p);
    sim.setLight((from + by + 1440) % 1440, { live: true });
    clearTimeout(kept);
    kept = setTimeout(() => sim.setLight(shown), 700); // saved once the clock stands still
  },
  async toggleScope(on = !scopeOn, quiet) {
    scopeOn = on;
    if (on && !scope.loaded) say('Loading your Albany map', '', 0);
    try { await scope.show(on); if (!quiet) areas.changed(on ? 'Albany map is on' : 'Albany map is off'); } catch (err) { scopeOn = false; say(`The Albany map did not load: ${err.message}`, 'warn', 8); }
  },
  go,
};
const areas = new Areas(sim);

function curtain(title, note = '') { $('curtain').hidden = !title; if (title) { $('where2').textContent = title; $('how').textContent = note; } }

function toStart() {
  const s = area.start;
  drone.place(world.toWorld(s.lat, s.lon, s.h), (s.heading ?? 0) * RAD, s.gimbal ?? 0);
  // home is the ground under the start, like the spot a real one takes off from
  drone.home.y = area.ground === undefined ? drone.pos.y : world.toWorld(s.lat, s.lon, area.ground, _v).y;
  before.copy(drone.pos);
  chase.set(0, 0, 0);
  course.rewind();
}

/** Fly somewhere: a saved area, or a new spot { name, spot: { lat, lon } }. */
async function go(a) {
  const run = ++going, late = () => run !== going; // another area was picked while this one was loading
  busy = true;
  document.activeElement?.blur();
  area = { ...a };
  areas.now = area;
  $('place').textContent = a.name;
  document.title = `${a.name} - Drone Sim`;
  curtain(a.name);
  world.hurry(true);
  const at = a.start ?? a.spot;
  try {
    world.setOrigin(at.lat, at.lon, a.start?.h ?? 0);
    camera.position.set(0, a.start ? 0 : 3000, 0);
    course.set(a.rings, a.best ?? null);
    sim.setLight(a.light ?? (a.night ? 'night' : 'photo'), { quiet: true });
    const top = await world.surface(at.lat, at.lon);
    if (late()) return;
    if (top === null) throw new Error(world.error ? 'Google does not answer. If NordVPN is on, switch it off for Chrome.' : 'Google has no 3D picture there');
    area.ground = top;
    // a new spot starts 100 feet over whatever stands there; a saved one where it was saved, but never inside something
    if (!a.start) { area.start = { lat: at.lat, lon: at.lon, h: top + 30, heading: 0, gimbal: -12 }; world.setOrigin(at.lat, at.lon, top); } else if (a.start.h < top + 0.3 && a.start.h > top - 30) area.start = { ...a.start, h: top + 0.5 };
    toStart();
    let learned = false;
    if (!area.photo) { // seen for the first time: read the sun off the shadows
      const sun = await light.measure(world, scene, noShadow());
      if (late()) return;
      if (sun) { area.photo = { ...(sun.fit > 0.2 ? { azimuth: sun.azimuth, height: sun.height } : PHOTO), veil: sun.veil, white: sun.white, expose: sun.expose }; learned = Boolean(a.id); sim.fit = sun; }
    }
    light.setPhoto(sim.photo);
    sim.setLight(shown, { quiet: true });
    await Promise.all([sim.toggleScope(a.layers.includes('scope'), true), models.set(a.models).then((gone) => { if (gone.length) say(`Not found: ${gone.join(', ')}`, 'warn', 8); })]);
    if (late()) return;
    world.ready = false;
    await world.settled(20000, () => world.ready && world.calm >= 2);
    if (late()) return;
    toStart();
    aim(0.01);
    light.update(scene, camera.position, noShadow(), true);
    if (learned) areas.changed(); // waits until everything is in place
    curtain('');
    say(input.source === 'KEYBOARD' ? 'W A S D climb and turn, arrows move. K shows all keys.' : `${input.source}: left stick climbs and turns, right stick moves`, '', 6);
  } catch (err) { if (late()) return; curtain(a.name, err.message); }
  world.hurry(false);
  busy = false;
  areas.draw();
}

// ------------------------------------------------ the picture

const noShadow = () => [sky.dome, body, course?.group, scope?.group].filter(Boolean);

function resize() {
  const w = innerWidth, h = innerHeight;
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.setSize(w, h, false);
  renderer.getDrawingBufferSize(size);
  camera.aspect = w / h;
}

function aim(dt) {
  const zoom = view === 0 ? drone.zoom : 1;
  if (view === 0) {
    camera.position.copy(drone.pos).addScaledVector(forward(drone.yaw, _v), 0.09);
    camera.rotation.set(drone.gimbal * RAD, -drone.yaw, 0, 'YXZ');
    if (drone.crashed && !drone.crashed.down) camera.rotation.z = drone.crashed.t * 5;
  } else if (view === 1) {
    const want = _v.copy(drone.pos).addScaledVector(forward(drone.yaw, look), -1.9);
    want.y += 0.62;
    if (chase.lengthSq() === 0) chase.copy(want); else chase.lerp(want, 1 - Math.exp(-dt / 0.13));
    camera.position.copy(chase);
    camera.lookAt(look.copy(drone.pos).addScaledVector(forward(drone.yaw, _v), 1.2));
  } else {
    camera.position.copy(drone.home);
    camera.position.y += 1.7;
    camera.lookAt(drone.pos);
  }
  const tall = view === 2 ? Math.min(0.42, Math.max(0.02, 1.6 / Math.max(4, camera.position.distanceTo(drone.pos)))) : WIDE / camera.aspect / zoom;
  camera.fov = 2 * Math.atan(tall) / RAD;
  const close = Math.min(...env.near.map((n) => n.dist), 40);
  camera.near = view === 0 ? Math.max(0.05, Math.min(1.5, close * 0.3)) : 0.1;
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld();
}

const bearing = (to) => (Math.atan2(to.x - drone.pos.x, -(to.z - drone.pos.z)) / RAD + 360) % 360;

function warn() {
  const above = env.ground === null ? Infinity : drone.pos.y - env.ground;
  const w = drone.crashed ? 'crash' : drone.braking && drone.braking < 6 ? 'brake' : '';
  if (w === warned) return above;
  if (w === 'crash') { say(`CRASHED AT ${Math.round(drone.crashed.speed * hud.u.speed[0])} ${hud.u.speed[1]}. ${input.source === 'XBOX' ? 'View button' : 'R'} puts you back.`, 'bad', 0); input.rumble(700, 1, 0.8); }
  if (w === 'brake') { say('BRAKING FOR AN OBSTACLE', 'warn', 2); input.rumble(90, 0.15, 0.5, 0.45); }
  if (warned === 'crash' && !w) say('');
  warned = w;
  return above;
}

// Loading and sorting run right after a picture is out, not while one is being made.
const after = new MessageChannel();
after.port1.onmessage = () => world?.update(camera, size, area?.ground === undefined ? null : drone);

setInterval(() => { if (shown === 'now' && !busy) sim.setLight('now', { quiet: true, live: true }); }, 60000); // the real sun moves on

let frames = 0, since = performance.now();
function frame(t) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, (t - last) / 1000 || 0.004);
  last = t;
  const sticks = input.read(dt);
  if (!busy) {
    if (Math.hypot(drone.pos.x, drone.pos.z) > 2500) { // far from the middle numbers get coarse, so the middle moves along
      const e = world.toEarth(drone.pos), m = world.setOrigin(e.lat, e.lon, e.h);
      for (const p of [drone.pos, drone.home, chase]) p.applyMatrix4(m);
    }
    before.copy(drone.pos);
    env = world.sense(drone);
    const was = drone.landed;
    drone.step(dt, sticks, env);
    if (drone.landed && !was) { input.rumble(120, 0.5, 0.2); say('LANDED. Push up to take off.', 'good', 4); }
    course.check(before, drone.pos, t);
  }
  aim(dt);
  body.visible = view > 0;
  body.follow(drone, t / 1000);
  sky.dome.position.copy(camera.position);
  light.uniforms.drone.value.set(drone.pos.x, drone.pos.y, drone.pos.z, busy ? 0 : 1);
  if (!busy) light.update(scene, camera.position, noShadow());
  renderer.render(scene, camera);
  after.port2.postMessage(0);

  if (!busy) {
    const above = warn(), next = course.target(look), home = { dist: Math.hypot(drone.home.x - drone.pos.x, drone.home.z - drone.pos.z), bearing: bearing(drone.home) };
    hud.draw(drone, { above, home, ring: next && { bearing: bearing(next) }, sticks, found: MODES[drone.mode].senses ? env.found : null, earth: world.toEarth(drone.pos), light: sunNow.label });
    const time = course.time(t), n = course.rings.length;
    const text = !n ? '' : `RING ${course.next + 1} OF ${n} · ${far(next.distanceTo(drone.pos), hud.u)}${time === null ? '' : ` · ${lap(time)}`}${course.best ? ` · BEST ${lap(course.best)}` : ''}`;
    if ($('course').textContent !== text) { $('course').textContent = text; $('course').hidden = !text; }
  } else if (!$('curtain').hidden && !$('how').textContent) $('bar').style.width = `${Math.round((world?.tiles.loadProgress ?? 0) * 100)}%`;

  frames++;
  if (t - since > 500) {
    $('smooth').textContent = `SMOOTH · ${Math.round(frames * 1000 / (t - since))} HZ`;
    frames = 0;
    since = t;
    if ($('source').textContent !== input.source) $('source').textContent = input.source;
    $('credit').textContent = `Google Maps · ${world?.tiles.getAttributions().map((a) => a.value).join('; ') ?? ''}`;
    rcState();
  }
}

// ------------------------------------------------ DJI RC 2

const RC = { off: 'Plug it in with a data cable and switch it on, then press CONNECT.', opening: 'Opening...', live: 'Flying with it. The left dial tilts the camera, the right one zooms.', silent: 'Connected, but it sends no sticks. Is it switched on?',
  driver: 'Windows has no driver for its sticks yet. That is a one-time step: see RC 2 in README.md.', gone: 'Unplugged.', nousb: 'Only Chrome and Edge can read it.' };
function rcState() { const s = RC[input.rc2.state]; if ($('rcsay').textContent !== s) $('rcsay').textContent = s; }

// ------------------------------------------------ start

$('rc').onclick = () => input.rc2.pick();
document.querySelectorAll('[data-mode]').forEach((b) => { b.onclick = () => { actions[b.dataset.mode](); b.blur(); }; });
document.querySelectorAll('[data-act]').forEach((b) => { b.onclick = () => { actions[b.dataset.act](); b.blur(); }; });
addEventListener('resize', resize);
canvas.addEventListener('webglcontextlost', () => curtain('THE PICTURE STOPPED', 'The graphics driver restarted. Reload the page.'));
coldbricksThemes($('theme'), () => { course?.colors(css); $('theme').blur(); });
resize();

(async () => {
  curtain('DRONE SIM');
  try {
    const s = await api('session', { method: 'POST' });
    const gl = renderer.getContext(), info = gl.getExtension('WEBGL_debug_renderer_info'), gpu = info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : '';
    $('gpu').textContent = `${/RTX \d+|Intel|AMD|SwiftShader/i.exec(gpu)?.[0] ?? 'GPU'} · MAP LOAD ${s.used} OF ${s.cap} FREE ONES THIS MONTH`;
    sim.gpu = gpu;
    world = new World({ key: s.key, scene, renderer, light, renew: async () => { try { await api('session', { method: 'POST' }); return true; } catch (err) { say(err.message, 'warn', 0); return false; } } });
    course = new Course(world, ({ ring, of, t, done, record }) => {
      input.rumble(done ? 260 : 70, done ? 0.7 : 0.25, 0.6);
      if (done && of > 1) { say(`FINISHED IN ${lap(t)}${record ? ', YOUR BEST' : ''}`, 'good', 8); if (record) areas.changed(); } else say(`RING ${ring}`, 'good', 1.2);
    });
    course.colors(css);
    models = new Models(world);
    scope = new Scope(world);
    drone.mode = 'N';
    mode('N');
    requestAnimationFrame(frame);
    await areas.load();
    const want = new URLSearchParams(location.search).get('area');
    await go(areas.list.find((a) => a.id === want) ?? areas.list[0]);
  } catch (err) { curtain('DRONE SIM', err.message); }
})();
window.sim = Object.assign(sim, { scene, camera, renderer, actions, areas });
