import { corners, drawn, nameOf as cardOf, strong as strongCard } from './card.js'; // before everything else
import { Euler, LinearMipmapLinearFilter, PerspectiveCamera, Quaternion, SRGBColorSpace, Scene, Vector2, Vector3, WebGLRenderTarget, WebGLRenderer } from 'three';
import { Air, PHOTO } from './air.js';
import { Areas, api } from './areas.js';
import { Awake } from './awake.js';
import { Body } from './body.js';
import { Cabin } from './cabin.js';
import { photoDay, photoTime, sunFor, timeOf, zone } from './clock.js';
import { Course } from './course.js';
import { CRASH, Drone, LEGS, forward } from './drone.js';
import { Ears } from './ears.js';
import { KNOBS, MOST as LOUDEST } from './mixer.js';
import { Mixboard } from './mixboard.js';
import { DEPTH, Finish, TASTE } from './finish.js';
import { FLEET, SOUND, kindOf } from './fleet.js';
import { Heat, PALETTES, airAt } from './heat.js';
import { Hangar } from './hangar.js';
import { Hud, climbs, far, lap, say } from './hud.js';
import { Input } from './input.js';
import { Light, VERTEX } from './light.js';
import { Look, VIEWS } from './look.js';
import { Pace, Timer } from './pace.js';
import { CRASHED, MISSIONS } from './rescue.js';
import { Search, startOf } from './search.js';
import { BEHIND, GIANT, GROUND, INSIDE, SEATS, Seat, grip, heading } from './seat.js';
import { Flakes } from './snow.js';
import { Terrain } from './terrain.js';
import { Models, Scope, Sky } from './things.js';
import { Vr } from './vr.js';
import { World } from './world.js';
import { RUN } from './strike.js';
import { ABOARD } from './skyfall.js';
import { Skyhigh } from './skyhigh.js';
import { ARMS, KINDS, Wreck, nameOf } from './wreck.js';
import { NEWS } from './clearances.js';
import { Calls } from './calls.js';
import { News } from './news.js';
import { Talk } from './tracon.js';
import { ANGLES, Replay, SPEEDS } from './replay.js';
import { FPS, RATE, able, make } from './clip.js';
import { sparing } from './sparing.js';
import { DEEP as TALL_STRIP, strip } from './newscast.js';
import { lane } from './lane.js';
import { NOTHING, Storms, falls } from './storms.js';
import { END as SHOW_ENDS, Fireworks, newYear, season } from './fireworks.js';
import { TORN, above, blast, hearths, shoved } from './gusts.js';
import { wash } from './wash.js';
import { asked as orders, fetched, inHand } from './readback.js';
import { byHand, give, meanwhile } from './slices.js';
import { PICTURE, WISHES, Wishes } from './wishes.js';
import { Landing } from './landing.js';
import { flight, wind as windOf } from './newton.js';
import { HIGH as TALL, Numbers, WIDE as BROAD } from './numbers.js';
import { Radar } from './radar.js';
import { Glass, NAMES } from './glass.js';
import { Radio } from './radio.js';
import { RADIO } from './sky.js';
import { CALL, LISTEN, Skies } from './skies.js';
import { HIGH as DEEP, Operator, WIDE as LONG0 } from './operator.js';
import { Roadway } from './roadway.js';
import { Crash } from './crash.js';
import { Aerials, feet as feetOf } from './aerials.js';
import { Curb } from './curb.js';
import { PROPS } from './props.js';
import { CARS } from './drivers.js';
import { Dares, DARES } from './dares.js';
import { dollars } from './bill.js';
import { SkyList, whereabouts } from './skylist.js';

const $ = (id) => document.getElementById(id), RAD = Math.PI / 180;
const WIDE = 0.6966; // half the width of the picture at 1 m: 82.1 degrees corner to corner on a 4:3 chip, the Mini 4 Pro's 24 mm lens
const css = (name) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();
const agl = (m) => `${Math.round(m * hud.u.height[0])} ${hud.u.height[1]} AGL`; // over the ground, as pilots write it
const HIGH = 3500 * 0.3048, TOO_HIGH = 4000 * 0.3048, LAST = 100 * 0.3048; // meters over the ground: from there on it loses parts, and that much higher it comes apart
const LAMP = Math.cos(23 * RAD), BRIGHT = 1.7; // how wide its light is, and how bright
const SLEW = { C: 0.25, N: 1, S: 3 }, TOP = 30000 * 0.3048, DOWN = new Vector3(0, -1, 0); // how fast slewing goes, and how high up one can send it

const WISH = new URLSearchParams(location.search), OPEN = WISH.has('open') || (!WISH.has('google') && localStorage.getItem('drone_map') === 'open'); // the map without Google, see open.js. Whoever picked it once gets it the next time, too
document.body.classList.toggle('openmap', OPEN);
for (const b of document.querySelectorAll('[data-map]')) { b.setAttribute('aria-pressed', (b.dataset.map === 'open') === OPEN); b.onclick = () => { if ((b.dataset.map === 'open') !== OPEN) maps(b.dataset.map); }; }
if (location.search.includes('vr')) for (const a of document.querySelectorAll('a[href^="http"]')) a.replaceWith(...a.childNodes); // this window runs without the browser's sandbox: no other website is ever opened in it, see show() in server.py
const canvas = $('view'), AGAIN = 'drone_vr', second = sessionStorage.getItem(AGAIN); // set when the headset hangs on the other graphics card of this computer, see putOn()
const plain = { alpha: false, antialias: false, depth: false, stencil: false, powerPreference: 'high-performance' }; // the scene is drawn into a picture of its own, see finish.js
const renderer = (() => {
  try { return new WebGLRenderer({ canvas, ...plain, ...(second ? { context: canvas.getContext('webgl2', { ...plain, xrCompatible: true }) } : {}) }); } catch (err) { // nothing at all can be drawn: then at least say why
    $('how').textContent = 'This browser cannot draw in 3D: WebGL 2 is missing or switched off. Chrome or Edge can do it. If this is one of them, switch on "Use graphics acceleration when available" in its settings, under System, and restart it.';
    throw err;
  }
})();
sparing(renderer);
corners(renderer.getContext());
renderer.capabilities.maxTextures = renderer.getContext().getParameter(WebGL2RenderingContext.MAX_COMBINED_TEXTURE_IMAGE_UNITS); // three.js counts the textures of both halves of a shader against what one half may have, and writes a warning every time
renderer.debug.checkShaderErrors = typeof DEV !== 'undefined'; // asking for that takes ten milliseconds for every one of them, in the picture that needs it first
const card = drawn(cardOf(renderer.getContext())), strong = strongCard(card); // what has room for finer shadows and more of the city
const pace = new Pace(), timer = new Timer(renderer.getContext()), awake = new Awake();
const met = new WeakSet();
let known0 = 0;
/** The first question to a shader takes a while, and as long as it is still being translated the picture would stand. So each one is asked when it is ready, one per picture, and not when it is needed. */
function meet() {
  const all = renderer.info.programs;
  if (all.length === known0) return;
  let open = 0;
  for (const p of all) { if (met.has(p)) continue; if (!p.isReady()) { open++; continue; } met.add(p); p.getUniforms(); return; }
  if (!open) known0 = all.length;
}
const scene = new Scene(), camera = new PerspectiveCamera(45, 1, 0.15, 45000), size = new Vector2();
const drone = new Drone(), hud = new Hud(), air = new Air(renderer), light = new Light(renderer, air, strong ? 4096 : 2048, OPEN), sky = new Sky(scene, air, light.uniforms), body = new Body(light), ears = new Ears(), finish = new Finish(renderer, light), heat = new Heat(light), flakes = new Flakes(scene, light);
drone.kind = FLEET[0];
scene.add(body);
resize();
finish.fit();
light.warm(scene, finish);

let skies = null, skyList = null, radar = null, scopeDue = 0, scoped = localStorage.getItem('drone_radar') === 'on', newton = null, landing = null, needled = '', paged = localStorage.getItem('drone_newton') === 'on', pageDue = 0, roadway = null, operator = null, crash = null, curb = null, aerials = null, desked = localStorage.getItem('drone_desk') === 'on', deskDue = 0, hourIs = 13; // who flies here right now, and whose air it is
let locks = 0, skyhigh = null; // planes one can shoot down, see skyhigh.js
let gala = null, before2 = false, invited = false, partied = false; // the fireworks, whether they made it night, and whether anybody knows about them
let replay = null, making = null; // watching it again, and the clip that is made of it right now
const suns = new Map(); // where the sun stood when Google took its pictures of a place, and how hazy it was. Only for as long as this page is open: nothing that was read off those pictures is kept
let world, course, models, scope, wreck, hangar, search, busy = true, shown = 'photo', sunNow = { ...PHOTO, label: 'PHOTO' }, scopeOn = false, area = null, last = 0, warned = '';
let env = { ground: null, near: [], found: {}, sweep: () => null };
let kept = 0, kept2 = 0, kept3 = null, going = 0, play = localStorage.getItem('drone_play') ?? 'free';
let jolt = 0, shaking = 0; // how much the camera shakes, and until when the ground does
let breaks = localStorage.getItem('drone_breaks') !== 'off', strain = 0, shed = 0, shook = 0, trail = [], glide = null, fine = 0;
let slewing = false, below = null, asked = 0; // while slewing: the height of what is below, and when that was looked up
let rustled = 0; // when leaves were heard the last time
let supersonic = false; // was it faster than sound a moment ago?
let lampOn = false, glow = 0; // the lamp under the drone, and how bright it is right now
let turned = 0, thumbs = false; // when the camera window was last used, and whether it was opened from the controller
const cam = new Look();
const before = new Vector3(), chase = new Vector3(), look = new Vector3(), aside = new Vector3(), _v = new Vector3(), _ring = new Vector3(), _eye = new Vector3(), _turned = new Quaternion(), _lean = new Euler();

// ------------------------------------------------ what the buttons do

const mode = (m) => {
  drone.mode = m;
  document.querySelectorAll('[data-mode]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.mode === m));
  const { name, h, senses } = drone.gear;
  say(`${name}: ${quick(h)}, ${senses ? 'stops for obstacles' : drone.kind.tough ? 'stops for nothing' : 'does not stop for obstacles'}`, '', 2.5);
};
const quick = (v, more = false) => `${Math.round(v * hud.u.speed[0]).toLocaleString('en-US')}${more ? '+' : ''} ${hud.u.speed[1]}`;
/** How warm everything is follows from the hour, the day of the year, the sun and the snow. */
const climate = { snow: 0, falling: 0 };
/** With the light of NOW it is the weather of now, too: what falls over the drone as NOAA's radars see it (storms.js), and from the closest airport's report whether that is rain, how far one sees, and whether it is gray. */
const outside = { falling: 0, rain: false, murk: 0, gray: false }, falling = () => Math.max(climate.falling, outside.falling);
let storms = null;
function outdoors() {
  if (busy || !skies || !storms || document.hidden) return;
  const live = shown === 'now' && play !== 'rescue' && !climate.falling, { lat, lon } = world.toEarth(drone.pos), at = skies.weather, was = { ...outside };
  if (live || (scoped && radar?.wx)) storms.near(lat, lon, Math.max(40, scoped ? radar.range : 0));
  const t = new Date(), warm = (at?.temp ?? airAt(t.getHours() * 60, (t - Date.UTC(t.getUTCFullYear(), 0, 0)) / 86400000, lat)) > 1, f = live ? falls(storms.at(lat, lon) ?? NOTHING, !warm) : 0, rain = f > 0 && warm, sees = parseFloat(at?.sees);
  Object.assign(outside, { falling: Math.round(20 * f) / 20, rain, murk: live ? Math.max(f * (rain ? 0.0016 : 0.0055), sees < 6 ? 2.6 / (Math.max(0.2, sees) * 1609) : 0) : 0, gray: live && (f > 0 || (at?.clouds ?? []).some(([c, base]) => (c === 'OVC' || c === 'BKN') && (base ?? 0) < 12000)) });
  if (Object.keys(was).every((k) => was[k] === outside[k])) return;
  if (outside.falling && !was.falling) say(rain ? 'IT IS RAINING HERE RIGHT NOW' : 'IT IS SNOWING HERE RIGHT NOW', '', 6);
  if (shown === 'now' || was.murk || was.gray || was.falling) sim.setLight(shown, { quiet: true, live: true });
}
setInterval(outdoors, 3000);
/** What the air is like with all of that. */
const murky = (gray) => ({ clouds: falling() || outside.gray || gray ? 1 : 0, murk: Math.max(0.0055 * climate.falling, outside.murk) });
function weather() {
  const p = sim.place, winter = climate.snow > 0.5, minutes = shown === 'night' ? 90 : shown === 'now' ? new Date().getHours() * 60 + new Date().getMinutes() : typeof shown === 'number' ? shown : photoTime(p), date = shown === 'now' ? new Date() : photoDay(p.photo, p.lat);
  const day = winter ? (p.lat < 0 ? 200 : 18) : (date - Date.UTC(date.getUTCFullYear(), 0, 0)) / 86400000, high = Math.max(0, Math.sin(sunNow.height * RAD));
  light.uniforms.snow.value = climate.snow;
  heat.weather({ air: airAt(minutes, day, p.lat), sun: Math.min(1, high * 1.15) * (falling() ? 0.15 : 1), clear: falling() ? 0.25 : 1, snow: climate.snow, thick: falling() });
}
/** What share of the windows is lit so many minutes after midnight: most of them in the evening, hardly any at four. */
const HOME = [[0, 0.24], [60, 0.14], [150, 0.07], [270, 0.06], [330, 0.13], [400, 0.32], [480, 0.3], [960, 0.34], [1060, 0.46], [1290, 0.46], [1380, 0.34], [1440, 0.24]];
const atHome = (m) => { const i = HOME.findIndex(([t]) => t > m), [a, x] = HOME[i - 1] ?? HOME[0], [b, y] = HOME[i] ?? HOME.at(-1); return b > a ? x + (y - x) * (m - a) / (b - a) : x; };
function windows(now) {
  const u = light.uniforms, dark = Math.min(1, Math.max(0, ((air.night ?? 0) - 0.15) / 0.5)), share = dark * (shown === 'night' ? 0.36 : atHome(sunNow.minutes ?? 1260));
  if (world.open) u.windows.value = share; // Google's pictures say nothing about windows
  curb?.outages(u.outages.value, now);
  wreck.lights(share, u.outages.value);
}
/** Through which camera one looks: the one that sees heat, or the normal one. */
function lens(on) { heat.switch(on); body.heat = on; }
/** A real heat camera closes its shutter now and then, to learn what nothing looks like: a click, and for a moment the picture stands still. In a headset nothing ever does. True while it is closed. */
let shutBy = Infinity, shutFrom = 0;
function blinks(t) {
  if (!heat.on || vr.on || busy) { shutBy = t + 50_000; return false; }
  if (t > shutBy) { shutBy = t + 75_000 + 30_000 * Math.random(); shutFrom = t; ears.click(); }
  return t - shutFrom < 340;
}
/** Which of its cameras a drone with several looks through right now. */
const lensNow = () => drone.kind.lenses?.findLastIndex(([x]) => drone.zoom >= x - 0.01) ?? -1;
/** Looks through another one of its cameras. */
function pickLens(i) { const [x, name] = drone.kind.lenses[i]; cam.view = 0; glide = null; drone.zoom = x; say(name, '', 1.5); }
/** The radar: the antenna always turns, and four times a second it is drawn, in a headset twice. */
function scope4(t) {
  skies.wants = scoped;
  if (!scoped) return;
  radar.turn(t / 1000);
  if (vr.on || t < scopeDue) return;
  scopeDue = t + 250;
  const c = $('scopeView'), w = Math.round(c.clientWidth * Math.min(devicePixelRatio, 3));
  if (!w) return;
  if (c.width !== w) c.width = c.height = w;
  radar.draw(c.getContext('2d'), w, t / 1000);
  if ($('scopeRange').textContent !== `${radar.range} NM`) $('scopeRange').textContent = `${radar.range} NM`;
  for (const k of ['vfr', 'ifr']) $(k).setAttribute('aria-pressed', radar.chart === k);
  $('wx').setAttribute('aria-pressed', radar.wx);
}
/** Newton's page, thirty times a second. */
function physics(t) {
  if (!paged || vr.on || t < pageDue) return;
  pageDue = t + 32;
  const c = $('newtonView'), w = Math.round(c.clientWidth * Math.min(devicePixelRatio, 3));
  if (!w) return;
  if (c.width !== w) Object.assign(c, { width: w, height: Math.round(w * TALL / BROAD) });
  newton.draw(c.getContext('2d'), w, t / 1000);
  for (const [id, page] of [['newtonFlight', 'flight'], ['newtonHit', 'hit']]) $(id).setAttribute('aria-pressed', newton.showing === page);
}
/** The page of whoever watches the road, four times a second, and which road that is: the most important one close by. */
let watchedAt = null, watchDue = 0;
function desk(t) {
  if (!desked) return;
  if (t > watchDue && roadway.about) { watchDue = t + 3000; if (!watchedAt || !roadway.watched || watchedAt.distanceTo(drone.pos) > 600) { watchedAt = drone.pos.clone(); roadway.watch(drone.pos); } }
  if (vr.on || t < deskDue) return;
  deskDue = t + 250;
  const c = $('trafficView'), w = Math.round(c.clientWidth * Math.min(devicePixelRatio, 3));
  if (!w) return;
  if (c.width !== w) Object.assign(c, { width: w, height: Math.round(w * DEEP / LONG0) });
  operator.draw(c.getContext('2d'), w);
}
function drive(mode) { // off, clock: as many cars as there really are at this hour, rush: as in the busiest one
  localStorage.setItem('drone_traffic', mode);
  watchedAt = null;
  roadway.turn(mode).catch((e) => { roadway.trouble = String(e.message ?? e); });
  for (const [id, is] of [['roadOff', 'off'], ['roadClock', 'clock'], ['roadRush', 'rush']]) $(id).setAttribute('aria-pressed', mode === is);
}
/** What the drone feels, for that page. */
const felt = () => { const { h } = world.toEarth(drone.pos), report = skies.weather, high = h - (skies.sky.sea ?? 0), ground = env.ground; return { ...flight(drone, { report, high, over: ground === null ? 0 : Math.max(0, drone.pos.y - ground) }), deep: ground, report, kind: drone.kind, yaw: drone.yaw, pitch: drone.lean.pitch, roll: drone.lean.roll, power: drone.power, landed: drone.landed, fire: env.air ?? null, soft: drone.warm / drone.feels.melts }; };
/** The needles, only while one comes in on them. */
function beams() {
  const c = $('needles'), key = !vr.on && !busy ? landing.key : '';
  skies.cleared = landing.on;
  if (key === needled) return;
  needled = key;
  c.hidden = !key;
  if (!key) return;
  const w = Math.round(c.clientWidth * Math.min(devicePixelRatio, 3));
  if (c.width !== w) c.width = c.height = w;
  landing.draw(c.getContext('2d'), w, { look: skies.look, high: tall });
}
const tall = (m) => `${Math.round(m * hud.u.height[0]).toLocaleString('en-US')} ${hud.u.height[1]}`;
/** Whose air this is, next to the other numbers. */
function airspace() {
  const { line } = skies, text = line?.text ?? '', name = line?.over ? 'late' : '';
  if ($('airNow').textContent !== text) { $('airNow').textContent = text; $('airNow').parentElement.hidden = !text; }
  if ($('airNow').className !== name) $('airNow').className = name;
}
let lensed = '';
/** The buttons for that. */
function lenses() {
  const all = drone.kind.lenses, now = lensNow(), key = all && !drone.crashed ? `${drone.kind.id} ${cam.view ? -1 : now}` : '';
  if (key === lensed) return;
  lensed = key;
  $('lenses').hidden = !key;
  if (key) $('lensList').replaceChildren(...all.map(([x, name], i) => { const b = Object.assign(document.createElement('button'), { textContent: `${x}×`, title: name, onclick: () => { b.blur(); pickLens(i); } }); b.setAttribute('aria-pressed', !cam.view && i === now); return b; }));
}
/** The lamp shines where the camera looks. */
function shine(dt) {
  const { lampAt, lampWay, lampLight } = light.uniforms, on = lampOn && !heat.on && !busy && !drone.crashed?.apart, tilt = drone.gimbal * RAD;
  glow += ((on ? 1 : 0) - glow) * (1 - Math.exp(-dt / 0.07));
  if (!on && glow < 0.004) glow = 0;
  if (vr.on) lampWay.value.copy(ray.dir); else lampWay.value.set(Math.sin(drone.yaw) * Math.cos(tilt), Math.sin(tilt), -Math.cos(drone.yaw) * Math.cos(tilt));
  lampAt.value.set(drone.pos.x + 0.12 * lampWay.value.x, drone.pos.y - 0.05, drone.pos.z + 0.12 * lampWay.value.z, LAMP);
  lampLight.value.set(1, 0.95, 0.86).multiplyScalar(glow * BRIGHT);
}
/** Where the tank goes, the walls of a house do not count, only its blocks. */
const walls = () => { if (world) [world.through, world.bare] = play !== 'wreck' ? [null, null] : drone.kind.tough ? [wreck.inside, wreck.bare] : [null, wreck.deep]; };
/** Another drone is in the air. */
function picked(kind, quiet, name = kind.name) {
  const was = drone.kind;
  drone.kind = kind;
  hud.reach(kind.modes.S.h);
  lens(Boolean(kind.heat));
  walls();
  chase.set(0, 0, 0);
  body.whole();
  if (kind !== was || quiet) { mode(kind.first); drone.zoom = 1; }
  if (!quiet) say(`${name}: ${quick(kind.modes.S.h, kind.modes.S.surge)}. ${kind.line}.`, 'good', 4);
  if (kind.tough && !quiet) sim.setPlay('wreck', true); // there is nothing to go through otherwise
}
const onPad = () => /XBOX|GAMEPAD|HEADSET/.test(input.source);
const WINDOWS = ['areas', 'keys', 'look', 'mixer', 'fleet', 'lost', 'skies', 'dares', 'arms'], mixboard = new Mixboard($('knobs'), ears);
const panel = (id, on = $(id).hidden) => { for (const p of WINDOWS) $(p).hidden = p !== id || !on; if (on) ({ areas, lost: search, skies: skyList, mixer: mixboard })[id]?.draw(); };
const listed = () => (!$('fleet').hidden ? hangar : !$('lost').hidden ? search : areas); // the open window with a list
const actions = {
  C: () => mode('C'), N: () => mode('N'), S: () => mode('S'),
  faster: () => mode({ C: 'N', N: 'S', S: 'S' }[drone.mode]), sprint: () => mode(drone.mode === 'S' ? 'N' : 'S'),
  view: () => { cam.view = (cam.view + 1) % 3; chase.set(0, 0, 0); say(`VIEW: ${VIEWS[cam.view]}`, '', 1.5); },
  // the camera window: the D-pad picks a line and changes it, while one flies on
  camera: () => { panel('look'); if ($('look').hidden) return; cam.row = 1; thumbs = onPad(); turned = performance.now(); learn('camera'); looks(); },
  tuned: () => { panel($('mixer').hidden ? 'look' : 'mixer', false); }, mixer: () => { panel('mixer'); tools(); }, mixed: () => { ears.mixer.reset(); mixboard.draw(); },
  camPrev: () => tune(-1), camNext: () => tune(1), camLess: () => tune(0, -1), camMore: () => tune(0, 1),
  slew: () => { if (play === 'rescue') say('NOT DURING A RESCUE: it has to fly there', '', 3); else slew(); }, altUp: () => climb(1), altDown: () => climb(-1), altMore: () => climb(10), altLess: () => climb(-10),
  engines: () => { // off, and it falls. On again on the way down, and it catches itself, if there is room for that
    if (drone.crashed) return;
    if (slewing) slew(false);
    drone.cut();
    if (drone.engines) say(drone.landed ? 'ENGINES READY. Push up to take off.' : 'ENGINES RUNNING', 'good', 1.6); else if (drone.landed) say('ENGINES OFF', '', 2);
    ears.chime(drone.engines ? 'on' : 'off');
    if (drone.engines && drone.landed) aside2('takeoff', 1500, 120); else if (!drone.engines && !drone.landed) aside2('off', 900, 40);
    input.rumble(160, drone.engines ? 0.5 : 0.2, 0.6);
    learn('engines');
    tools();
  },
  home: () => { if (drone.landed || drone.crashed) return; drone.auto = drone.auto === 'home' ? null : 'home'; if (drone.auto) aside2('home', 1200, 120); say(drone.auto ? 'Coming home. Move a stick to take over.' : 'You have it', '', 3); },
  land: () => { if (drone.landed || drone.crashed) return; drone.auto = drone.auto === 'land' ? null : 'land'; say(drone.auto ? 'Landing here. Move a stick to stop.' : 'You have it', '', 3); },
  level: () => { drone.gimbal = drone.gimbal < -45 ? 0 : Math.abs(drone.gimbal) < 2 ? -90 : 0; },
  reset: () => { if (area?.start) { if (['wreck', 'rescue'].includes(play) && drone.crashed && !drone.crashed.high && trail.length) back(trail[0]); else toStart(); } },
  over: () => { // all of it once more: everything stands again, nothing burns, and the drone is where it began
    if (!area?.start || busy) return;
    if (replay?.on) unwatch();
    if (play === 'rescue') return actions.reset();
    if (slewing) slew(false);
    if (landing?.on) landing.stop?.();
    wreck.clear();
    news.clear();
    skyhigh?.clear();
    skies?.traffic.gone.clear();
    calls.clear();
    ruined.clear();
    toppled = false;
    saw = null;
    crash?.clear();
    curb?.clear(); aerials?.clear();
    flung.clear();
    blown = false;
    dared();
    toStart();
    ears.chime('good');
    say('EVERYTHING IS BACK', 'good', 2.2);
    tools();
  },
  high: () => { if (play !== 'rescue' && area?.start && area.ground !== undefined) { toStart(area.ground + HIGH); say(`${agl(HIGH)}. ${Math.round((TOO_HIGH - HIGH) * hud.u.height[0])} more and it comes apart.`, '', 4); } },
  ring: () => areas.ring(), rings: () => sim.setPlay(play === 'rings' ? 'free' : 'rings'), wreck: () => sim.setPlay(play === 'wreck' ? 'free' : 'wreck'),
  // A goes in, B goes out
  a: () => { if (play === 'rescue') actions.shutter(); else if (play === 'rings') areas.ring(); else if (play === 'wreck') { if (drone.crashed) actions.reset(); else if (wreck.picking || wreck.building) actions.build(); else { wreck.pick(0); tools(); } } else smashing(); }, // shows what could be built, the second time it is. While the weapons are safe it says how to arm them
  b: () => { if (WINDOWS.some((p) => p !== 'look' && p !== 'mixer' && !$(p).hidden) || drone.auto) actions.back(); else if (play === 'rescue') panel('lost', true); else if (play === 'wreck') wreck.drop(); else if (play === 'rings') sim.setPlay('free'); },
  click: () => { if (wreck.picking && !wreck.building) actions.build(); else actions.throw(); }, // the mouse: puts down what is shown, or throws
  undo: () => { if (play === 'wreck') actions.again(); else if (play === 'rings') areas.unring(); else if (drone.kind.heat || drone.kind.lenses) actions.colors(); },
  // smashing. Nothing of it happens while the weapons are safe.
  arm: () => arm(),
  kind: () => { if (!smashing()) return; wreck.pick(1); tools(); }, kindBack: () => { if (!smashing()) return; wreck.pick(-1); tools(); },
  build: async (first = false) => {
    if (!smashing()) return;
    const had = wreck.own.at(-1), no = await wreck.build(ray, drone, first);
    if (no) return say(no, 'warn', 4);
    if (!wreck.own.length || wreck.own.at(-1) === had) return; // the others may have left the physics for it
    if (!first) learn('build');
    if (vr.on) return;
    face(wreck.middle(wreck.own.at(-1)));
    const { tilt, off } = glide;
    if (!first && Math.abs(off) <= 0.5) glide = Math.abs(tilt - drone.gimbal) > 25 ? { tilt, off: 0 } : null; // it stands where the ground is level, which is not always where one looked
  },
  dares: () => { panel('dares'); dared(); }, arms: () => { if (!smashing()) return; panel('arms'); armory(); },
  throw: () => { if (play === 'rescue') return actions.shutter(); if (drone.crashed) return actions.reset(); if (!smashing()) return; if (slewing) slew(false); wreck.drop(); if (!wreck.thrown) { flung.clear(); blown = false; } flung.add(wreck.arm); blown ||= wreck.hot; if (wreck.arm.quake) aside2('quake', 2600, 60); else if (wreck.arm.name === 'METEOR') aside2('meteor', 900, 60); wreck.throw(ray, drone); input.rumble(140, 0.7, 0.3, 0.5); if (wreck.any) learn('throw'); },
  again: () => { if (!smashing()) return; if (wreck.down) learn('again'); wreck.again(); skyhigh?.clear(); crash.clear(); curb.clear(); aerials.clear(); }, clear: () => { if (!wreck.on) return; wreck.clear(); skyhigh?.clear(); crash.clear(); curb.clear(); aerials.clear(); if (!wreck.armed) wreck.on = false; },
  slow: () => { if (!smashing()) return; wreck.slow = !wreck.slow; tools(); }, heavier: () => heavier(1), lighter: () => heavier(-1),
  game: () => { input.setGame(true); tools(); }, asdrone: () => { input.setGame(false); tools(); },
  sound: () => { ears.toggle(); tools(); mixboard.draw(); },
  replay: () => (replay?.on ? unwatch() : watch()), play: () => { replay.toggle(); filmBar(); }, rewind: () => { replay.again(); filmBar(); }, angle: () => { replay.turn(1); filmBar(); }, takeNext: () => { replay.choose(replay.n + 1); filmBar(); }, takeBack: () => { replay.choose(replay.n - 1); filmBar(); },
  slower: () => { if (!replay?.on) return mode({ S: 'N', N: 'C', C: 'C' }[drone.mode]); replay.gear(1); filmBar(); }, quicker: () => { replay.gear(-1); filmBar(); }, gear: () => { if (replay.speed === SPEEDS.at(-1)) replay.gear(-9); else replay.gear(1); filmBar(); }, clip: () => clip(),
  show: () => { if (busy || !gala || replay?.on) return; if (gala.on && gala.t < SHOW_ENDS - 9) { gala.stop(); say('ENOUGH FOR TONIGHT', '', 3); } else party(); },
  hot: () => { if (!smashing()) return; wreck.hot = !wreck.hot; localStorage.setItem('drone_hot', wreck.hot ? 'on' : 'off'); learn('hot'); say(wreck.hot ? 'EVERYTHING EXPLODES' : 'ONLY BOMBS EXPLODE', wreck.hot ? 'warn' : '', 2.4); tools(); },
  breaks: () => { breaks = !breaks; localStorage.setItem('drone_breaks', breaks ? 'on' : 'off'); tools(); },
  fleet: () => { panel('fleet'); if (!$('fleet').hidden) hangar?.step(0); }, colors: () => { // one after the other, and the normal camera at the end
    if (drone.kind.lenses) return pickLens(cam.view ? 0 : (lensNow() + 1) % drone.kind.lenses.length);
    if (!drone.kind.heat) return say('The THERMAL drone has a heat camera. Press 5, or hold Y.', '', 4);
    if (!heat.on) { heat.palette = 0; lens(true); } else if (heat.palette === PALETTES.length - 1) { lens(false); return say('NORMAL CAMERA', '', 2); } else heat.next();
    say(PALETTES[heat.palette], '', 2);
  },
  eye: () => { if (!drone.kind.heat) return actions.colors(); lens(!heat.on); say(heat.on ? PALETTES[heat.palette] : 'NORMAL CAMERA', '', 1.5); if (play === 'rescue') learn('eye'); },
  lamp: () => { lampOn = !lampOn; say(lampOn ? (heat.on ? 'THE LAMP IS ON. The heat camera does not see it.' : 'LAMP ON') : 'LAMP OFF', '', 2); },
  rescue: () => { if (!search) return; panel('lost'); if (!$('lost').hidden && onPad()) search.offer(); }, quit: () => { panel('lost', false); sim.setPlay('free'); },
  shutter: () => {
    if (drone.crashed) return actions.reset();
    if (!search.run || busy) return;
    if (search.run.state !== 'search') { panel('lost', true); return search.offer(); }
    ears.shutter();
    input.rumble(50, 0.2, 0.5);
    search.shutter(sight());
    learn('shutter');
  },
  // the sky: a window with everybody who flies here, and its switches
  wx: () => { radar.weather(); scopeDue = 0; outdoors(); }, radar: () => { scoped = !scoped; localStorage.setItem('drone_radar', scoped ? 'on' : 'off'); $('radar').hidden = !scoped; $('radarOn').setAttribute('aria-pressed', scoped); scopeDue = 0; }, scopeNear: () => { radar.zoom(-1); scopeDue = 0; }, scopeFar: () => { radar.zoom(1); scopeDue = 0; }, vfr: () => { radar.under('vfr'); scopeDue = 0; }, ifr: () => { radar.under('ifr'); scopeDue = 0; },
  newton: () => { paged = !paged; localStorage.setItem('drone_newton', paged ? 'on' : 'off'); $('newton').hidden = !paged; $('newtonOn').setAttribute('aria-pressed', paged); pageDue = 0; }, newtonFlight: () => { newton.page = 'flight'; pageDue = 0; }, newtonHit: () => { newton.page = 'hit'; pageDue = 0; },
  road: () => { desked = !desked; localStorage.setItem('drone_desk', desked ? 'on' : 'off'); $('traffic').hidden = !desked; $('trafficOn').setAttribute('aria-pressed', desked); deskDue = 0; watchedAt = null; if (desked && roadway.mode === 'off') drive('clock'); }, roadOff: () => drive('off'), roadClock: () => drive('clock'), roadRush: () => drive('rush'), roadNext: () => drive({ off: 'clock', clock: 'rush', rush: 'off' }[roadway.mode]),
  approach: () => { if (landing.on) toStart(); else landing.start(); }, lowClouds: () => { landing.turn('clouds'); skyList.draw(); }, autoland: () => { landing.turn('auto'); skyList.draw(); say(landing.auto ? 'AUTOLAND: hands off. Any stick takes over.' : 'You fly it.', '', 3); },
  glass: () => { say(`HEAD-UP DISPLAY: ${glass.turn()}`, '', 1.6); worn(); }, voice: () => open('voice.html', 'voice'),
  listen: () => { const who = skies.turn('listen'); radio.tune(who); say(`ATC RADIO: ${LISTEN[who]}`, '', 2); skyList.draw(); },
  sky: () => panel('skies'), ...Object.fromEntries(Object.entries({ traffic: 'planes', tags: 'tags', airspace: 'space', grid: 'grid', watched: 'watch' }).map(([k, what]) => [k, () => { skies.turn(what); skyList.draw(); }])),
  areas: () => panel('areas'), mark: () => { if (!busy) areas.mark(); }, keys: () => panel('keys'), back: () => { if (WINDOWS.some((p) => !$(p).hidden)) { document.activeElement?.blur(); panel('areas', false); } else if (slewing) slew(false); else drone.auto = null; },
  prev: () => listed().step(-1), next: () => listed().step(1), pick: () => { const { chosen: b } = listed(); if (b) { panel('areas', false); b.click(); } },
  winter: () => { const next = !climate.snow ? [1, 0.5] : climate.falling ? [1, 0] : [0, 0]; sim.setWinter(...next); say(next[1] ? 'It snows' : next[0] ? 'Snow and a clear sky' : 'No snow', '', 2); }, // falling, lying, gone
  light: () => sim.nextLight(), earlier: () => sim.turnClock(-15), later: () => sim.turnClock(15), units: () => { say(`${hud.nextUnits()} units`, '', 1.5); tools(); hangar?.draw(); },
  vr: () => (vr.on ? vr.stop() : putOn()),
  full: () => (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()),
};
const WATCH = { play: 'play', throw: 'play', a: 'clip', replay: 'replay', back: 'replay', b: 'replay', wreck: 'replay', arm: 'replay', view: 'angle', angle: 'angle', kind: 'takeNext', kindBack: 'takeBack', takeNext: 'takeNext', takeBack: 'takeBack', heavier: 'takeNext', slow: 'gear', gear: 'gear', slower: 'slower', quicker: 'quicker', again: 'rewind', undo: 'rewind', rewind: 'rewind', clip: 'clip', build: 'clip', sound: 'sound', full: 'full' }; // what buttons and keys do while one watches it again
const input = new Input((name) => { if (making) { if (['back', 'replay', 'b'].includes(name)) making.stop = true; return; } if (replay?.on) return actions[WATCH[name]]?.(); if (!busy || ['areas', 'keys', 'camera', 'fleet', 'rescue', 'back', 'full'].includes(name)) actions[name]?.(); });
input.menu = () => !$('areas').hidden || !$('fleet').hidden || !$('lost').hidden;
input.rescuing = () => play === 'rescue';
input.smashing = () => play === 'wreck';
input.picking = () => wreck.picking;
input.tuning = () => !$('look').hidden || !$('mixer').hidden;
input.slewing = () => slewing;
input.watching = () => Boolean(replay?.on);
input.mouse(canvas);

// ------------------------------------------------ the camera window

const length = (m) => `${Math.round(m * hud.u.height[0] * (hud.name === 'METRIC' ? 10 : 1)) / (hud.name === 'METRIC' ? 10 : 1)} ${hud.u.height[1]}`, lines = () => cam.rows(drone, length, play === 'wreck' && input.game, heat.on ? heat : null, { on: lampOn, step: () => { lampOn = !lampOn; } }, { name: NAMES[glass.mode], step: () => { glass.turn(); worn(); } }, tasted);
function tune(move, by = 0) {
  if (!$('mixer').hidden) return mixboard.tune(move, by);
  const all = lines(), was = cam.view;
  cam.row = (cam.row + move + all.length) % all.length;
  if (by && !all[cam.row].off) { all[cam.row].step(by); cam.save(); if (cam.view !== was) chase.set(0, 0, 0); }
  turned = performance.now();
  looks();
}
let shownLines = '';
function looks() {
  const all = lines(), list = $('looks'), key = JSON.stringify([cam.row, all.map((r) => [r.name, r.value, r.off])]);
  if (key === shownLines) return;
  shownLines = key;
  if (list.children.length !== all.length) list.replaceChildren(...all.map((r, i) => {
    const li = document.createElement('li'), name = document.createElement('span'), less = document.createElement('button'), value = document.createElement(r.one ? 'button' : 'b'), more = document.createElement('button');
    [less.textContent, more.textContent] = ['◀', '▶'];
    for (const [b, by, what] of [[less, -1, 'less'], [more, 1, 'more'], ...(r.one ? [[value, 1, '']] : [])]) { b.type = 'button'; if (what) b.setAttribute('aria-label', `${r.name}: ${what}`); b.onclick = () => { cam.row = i; tune(0, by); b.blur(); }; }
    li.append(name, ...(r.one ? [value] : [less, value, more]));
    return li;
  }));
  all.forEach((r, i) => {
    const li = list.children[i];
    li.className = i === cam.row ? 'on' : '';
    li.firstChild.textContent = r.name;
    li.querySelector(r.one ? 'button' : 'b').textContent = r.value;
    li.querySelectorAll('button').forEach((b) => { b.disabled = Boolean(r.off); });
  });
}

// ------------------------------------------------ slewing: put it anywhere, at any height

/** The height of what is below, from far up and from inside a hill, too. */
function under(t = performance.now()) {
  if (env.ground !== null) below = env.ground;
  else if (t - asked > 120) { asked = t; below = world.hit(new Vector3(drone.pos.x, drone.pos.y + 3000, drone.pos.z), DOWN, 30000)?.y ?? null; }
  return below;
}
function slew(on = !slewing) {
  if (on === slewing || (on && (busy || !area || play === 'rescue'))) return;
  if (on && drone.crashed) actions.reset();
  slewing = on;
  $('slew').hidden = !on;
  $('slewOn').setAttribute('aria-pressed', on);
  drone.vel.set(0, 0, 0);
  drone.acc.set(0, 0, 0);
  drone.want = drone.auto = null;
  drone.landed = false;
  below = null;
  wreck.drop();
  wreck.cut();
  fresh(); // where it was put it stays in one piece, however high that is
  const field = $('altitude');
  field.value = '';
  if (on) { field.focus({ preventScroll: true }); say('SLEW: the sticks put it anywhere. Type an altitude and press Enter.', '', 6); } else { field.blur(); say('FLYING', '', 1.5); }
}
/** Sends it to a height over what is below, in the units on the screen. */
function height(n) {
  const u = hud.u.height[0], ground = under() ?? drone.home.y, high = Math.max(0, Math.min(Math.round(TOP * u), Math.round(n)));
  drone.want = ground + high / u;
  $('altitude').value = high;
  if (document.activeElement === $('altitude')) $('altitude').select();
}
/** One step up or down from where it is going, to a round number. */
function climb(by) {
  const step = Math.abs(by) * (hud.name === 'METRIC' ? 50 : 100), now = ((drone.want ?? drone.pos.y) - (under() ?? drone.home.y)) * hud.u.height[0];
  height(by > 0 ? Math.floor(now / step + 0.02) * step + step : Math.ceil(now / step - 0.02) * step - step);
}
$('slew').onsubmit = (e) => { e.preventDefault(); const n = parseFloat($('altitude').value.replace(/[^\d.]/g, '')); if (Number.isFinite(n)) height(n); };

/** Are the weapons hot? If they are safe nothing flies, and one reads how to arm them. Whoever takes a picture or a video with the headset pulls the trigger, too. quiet: nobody has to read it. */
const smashing = (quiet = false) => {
  const hot = play === 'wreck';
  if (!hot && !quiet && play !== 'rescue') say(`WEAPONS SAFE. ${vr.on ? 'Hold A' : onPad() ? 'Hold A' : 'X'} to arm them.`, '', 2.6);
  return hot;
};
/** Hot or safe. That takes a long press, so it never happens by itself. */
function arm() {
  if (play === 'rescue') return say('NOT DURING A RESCUE', '', 2);
  const hot = play !== 'wreck';
  sim.setPlay(hot ? 'wreck' : 'free', true);
  say(hot ? 'WEAPONS HOT' : 'WEAPONS SAFE', hot ? 'warn' : 'good', 2);
  ears.chime(hot ? 'on' : 'off');
  input.rumble(hot ? 220 : 90, hot ? 0.7 : 0.3, 0.5);
  if (vr.on) vr.rumble(hot ? 160 : 60, hot ? 0.8 : 0.4, 'right');
}
const heavier = (by) => { if (!smashing()) return; wreck.arm = ARMS[(ARMS.indexOf(wreck.arm) + by + ARMS.length) % ARMS.length]; tools(); armory(); };
const loadOf = (arm) => arm.name ?? (hud.name === 'METRIC' ? `${(arm.mass / 1000).toFixed(arm.mass < 9500 ? 1 : 0)} T` : `${arm.tons} TONS`);
/** What each of them does, in one line. */
const ARMORY = { FLARE: 'Lights up the night, and sets fire to what it lands on.', BOMB: 'Three thousand pounds. Goes off where it hits.', METEOR: 'Comes out of the sky in two and a half seconds.', AIRSTRIKE: 'A C-130 comes over low and walks nine bombs down the street.', EARTHQUAKE: 'Eight seconds of it. Everything here shakes.', MISSILE: 'Flies by itself, and follows a plane when one is under the cross.',
  CLUSTER: 'Opens on its way down into 26, and takes the whole row of houses.', LASER: 'Cuts for five seconds. Drag the cross through a tower.', ROD: 'A tungsten pole out of orbit at two miles a second, from the roof into the cellar.', 'THE BIG ONE': 'Twenty-one thousand pounds. The whole block.', 'BLACK HOLE': 'Seven seconds. It bends the light and takes the building.', TORNADO: 'Two hundred miles an hour, and it follows the cross.', 'BUNKER BUSTER': 'Thirty thousand pounds. Through the roof and every floor, and goes off in the cellar.' };
const tellOf = (arm) => ARMORY[arm.name] ?? `A steel ball. ${wreck.hot ? 'Goes off inside.' : 'Goes right through.'}`;
function armory() {
  if ($('arms').hidden) return;
  $('armList').replaceChildren(...ARMS.map((arm) => { const li = document.createElement('li'), go = document.createElement('button'), b = document.createElement('b'), is = document.createElement('span'), p = document.createElement('small'); go.className = 'fly'; go.setAttribute('aria-pressed', wreck.arm === arm); b.textContent = loadOf(arm); is.textContent = wreck.arm === arm ? 'READY' : ''; p.textContent = tellOf(arm); go.append(b, is, p); go.onclick = () => { wreck.arm = arm; tools(); panel('arms', false); }; li.append(go); return li; }));
}

// What to press next. Each hint goes away for good once that was done a few times.
const known = JSON.parse(localStorage.getItem('drone_known') ?? '{}');
function learn(what) { known[what] = (known[what] ?? 0) + 1; if (known[what] < 9) localStorage.setItem('drone_known', JSON.stringify(known)); }
const GLYPHS = { a: ['A', 'B', 'A', 'A'], b: ['B', 'X', 'B', 'Y'], throw: ['RB', 'CLICK', 'RT', 'TRIGGER'], again: ['X', 'BACKSPACE', 'X', 'LEFT GRIP'], watch: ['HOLD X', 'P', 'HOLD X', 'Y'], pick: ['◀ ▶', 'WHEEL', '◀ ▶', 'B'], arm: ['◀ ▶', 'M', '▲ ▼', 'B'], hold: ['LB', 'T', 'LT', 'LEFT TRIGGER'], hot: ['F6', 'F6', 'F6', 'MENU'], shutter: ['RB', 'SPACE', 'RB', 'TRIGGER'], eye: ['X', '9', 'X', 'B'], colors: ['◀', '6', '◀', 'B'] }; // on the controller, on the keyboard, on the controller when it is laid out like in a game, and in the headset
let tipped = '';
/** What to call the thing one aims at. */
const thing = (aimed) => { const { b, plan } = aimed?.home ?? {}; return !b ? 'place' : b.kind === 'bridge' ? 'bridge' : b.kind === 'canopy' ? 'gas station' : plan?.kind === 'tank' ? (plan.silo ? 'silo' : 'tank') : 'building'; }; // nothing is under the cross when somebody turns away from what a bomb is waiting for

function tip() {
  let line = [];
  const far = env.ground !== null && drone.pos.y - env.ground > 200;
  if (play === 'rescue' && !busy && search.run?.state === 'search') line = drone.crashed ? ['a', 'next drone'] : known.shutter > 4 ? [] : ['shutter', 'when an animal is at the cross', ...(known.eye > 3 ? [] : ['eye', heat.on ? 'normal camera and lamp' : 'heat camera'])];
  else if (play !== 'wreck' || busy || wreck.building || slewing) line = [];
  else if (drone.crashed) line = ['a', 'next drone'];
  else if (wreck.picking) line = known.build > 4 ? [] : wreck.kind === 'cable' ? ['a', 'hangs it under the drone', 'pick', 'something else'] : wreck.site ? ['a', 'puts it there', 'pick', 'something else', 'b', 'never mind'] : ['', 'NO LEVEL GROUND THERE'];
  else if (wreck.hovers) line = ['', wreck.aimed?.home.b.name ? `Getting ${wreck.aimed.home.b.name} ready` : `Getting that ${thing(wreck.aimed)} ready`];
  else if (wreck.aimed && !wreck.thrown) line = known.throw > 6 ? [] : ['throw', `breaks ${wreck.aimed.home.b.name || `that ${thing(wreck.aimed)}`}`, 'arm', 'something else to throw', 'a', `builds a ${nameOf(wreck.kind)}`];
  else if (!wreck.any && wreck.town.homes.size) line = known.throw > 6 ? [] : ['', 'Put the cross on any building', ...(far ? [] : ['a', `builds a ${nameOf(wreck.kind)}`])];
  else if (!wreck.any) line = far ? ['', 'Fly down to build something'] : ['a', `builds a ${nameOf(wreck.kind)} where you look`];
  else if (wreck.down < wreck.all * 0.2 && !wreck.thrown) line = known.throw > 3 ? [] : ['throw', wreck.arm.quake ? 'shakes the ground' : wreck.arm.name === 'METEOR' ? 'calls one down on the cross' : wreck.arm.row ? 'calls in a plane with nine bombs' : wreck.arm.laser ? 'cuts whatever the cross is on' : wreck.arm.twister ? 'a tornado that follows the cross' : wreck.arm.rod ? 'calls a tungsten rod down from orbit' : wreck.arm.drill ? 'drops it through the roof, down to the cellar' : wreck.arm.split ? 'drops 26 bombs in one' : wreck.arm.hole ? 'opens a black hole over the cross' : wreck.arm.rocket ? 'fires at the cross, or at the plane with the square around it' : `throws ${wreck.arm.name === 'BOMB' ? 'a bomb' : 'the ball'} at the cross`, 'arm', 'something else to throw'];
  else if (wreck.thrown && wreck.down > 20 && wreck.clock - (wreck.tape.takes.at(-1)?.from ?? 0) > 3.5 && !((known.replay ?? 0) > 2)) line = ['watch', vr.on ? 'and then WATCH IT AGAIN' : 'watch it again, in slow motion', 'again', 'stands it up again'];
  else if (wreck.down > wreck.all * 0.2 && wreck.calm > 1) line = known.again > 3 ? [] : ['again', 'stands it up again', 'pick', 'something else to build', ...((known.hot ?? 0) > 1 || vr.on || (onPad() && input.game) ? ['hold', 'slow motion'] : ['hot', wreck.hot ? 'no more explosions' : 'everything explodes'])];
  const at = vr.on ? 3 : !onPad() ? 1 : input.game ? 2 : 0, key = line.join('|') + at;
  if (key === tipped) return;
  tipped = key;
  $('tip').replaceChildren(...line.map((x, i) => { if (i % 2) return x; const k = document.createElement('kbd'); k.textContent = x && GLYPHS[x][at]; return k; }));
  $('tip').hidden = !line.length;
}
/** What is written on the little keys: the ones of the keyboard, or of the controller the way it is laid out right now. */
let caps = '';
function keycaps() {
  const pad = onPad(), pick = wreck?.picking, key = [pad, input.game, pick, slewing].join();
  if (key === caps) return;
  caps = key;
  document.body.classList.toggle('pad', pad);
  document.querySelectorAll('kbd[data-key]').forEach(({ dataset: d }, i, all) => { all[i].textContent = !pad ? d.key : input.game ? d.game ?? d.pad : (pick ? d.pick : undefined) ?? d.pad; });
}
/** What the buttons for smashing say. */
function tools() {
  $('kind').textContent = nameOf(wreck.kind);
  $('highGo').textContent = agl(HIGH);
  const { arm } = wreck;
  $('mass').textContent = loadOf(arm);
  $('throwing').textContent = arm.quake ? 'SHAKE' : arm.name === 'METEOR' || arm.row || arm.rod || arm.drill ? 'CALL' : arm.rocket || arm.laser ? 'FIRE' : arm.twister ? 'START' : arm.split || arm.boom?.reach > 30 ? 'DROP' : 'THROW';
  $('slow').setAttribute('aria-pressed', wreck.slow);
  $('hot').setAttribute('aria-pressed', wreck.hot);
  for (const id of ['sound', 'soundOn']) $(id).setAttribute('aria-pressed', ears.on);
  $('enginesOn').setAttribute('aria-pressed', drone.engines);
  $('breaks').setAttribute('aria-pressed', breaks);
  $('asGame').setAttribute('aria-pressed', input.game);
  $('asDrone').setAttribute('aria-pressed', !input.game);
  $('altFt').textContent = `${hud.u.height[1]} OVER THE GROUND`;
  document.querySelectorAll('[data-step]').forEach((s) => { const n = Number(s.dataset.step) * (hud.name === 'METRIC' ? 50 : 100); s.textContent = `${n < 0 ? '−' : '+'}${Math.abs(n).toLocaleString('en-US')}`; });
  $('djiKeys').hidden = input.game;
  $('gameKeys').hidden = !input.game;
}

// ------------------------------------------------ areas

const sim = {
  drone, input, hud, cam,
  get course() { return course; }, get wreck() { return wreck; }, get skies() { return skies; }, get radar() { return radar; }, get storms() { return storms; }, get newton() { return newton; }, get roadway() { return roadway; }, get crash() { return crash; }, get curb() { return curb; }, get aerials() { return aerials; }, get gala() { return gala; }, get radio() { return radio; }, get operator() { return operator; }, get landing() { return landing; }, get replay() { return replay; }, ears, awake, vr: () => ({ vr, seat, cabin, pages, wishes }), body, get hangar() { return hangar; }, get strain() { return strain; }, get trail() { return trail; }, get models() { return models; }, get world() { return world; }, get shown() { return shown; }, get sunNow() { return sunNow; }, get photo() { return area?.photo ?? PHOTO; }, light, air, sky, get scopeOn() { return scopeOn; }, get env() { return env; }, get busy() { return busy; },
  get area() { return area; },
  near: () => { const e = world.toEarth(drone.pos); return [e.lat, e.lon]; },
  get trip() { return going; }, // another number whenever one goes somewhere else
  /** What there is to do besides flying: 'free' is nothing, 'rings' shows the rings of the area and counts them, 'wreck' is for building and smashing. */
  setPlay(what, quiet) {
    unwatch();
    if (play === 'rescue' && what !== 'rescue') homeAgain();
    play = what;
    if (what !== 'rescue') localStorage.setItem('drone_play', what);
    $('hunt').hidden = what !== 'rescue';
    $('lostOn').setAttribute('aria-pressed', what === 'rescue');
    course.show(what === 'rings');
    const hot = wreck.armed = what === 'wreck';
    wreck.on = hot || (what === 'free' && wreck.touched); // whatever is broken stays broken, and goes on falling, while the weapons are safe
    walls();
    $('wreck').hidden = !hot;
    document.body.classList.toggle('smash', hot);
    drone.agile = hot ? 1.6 : 1;
    wreck.drop();
    $('ringsOn').setAttribute('aria-pressed', what === 'rings');
    $('wreckOn').setAttribute('aria-pressed', hot);
    if (!quiet) say({ rings: course.rings.length ? 'RINGS' : 'RINGS: put the first one here', wreck: '', free: 'JUST FLYING' }[what] ?? '', '', 1.5);
    if (hot) begin();
  },
  /** What a spot is called that has no name yet. */
  called: (at) => whereabouts(at, skies.sky.field(at.lat, at.lon)),
  start: () => ({ ...world.toEarth(drone.pos), heading: Math.round((drone.yaw / RAD + 360) % 360), gimbal: Math.round(drone.gimbal) }),
  look: () => { const p = world.hit(camera.position, camera.getWorldDirection(_v).clone()); return p && world.toEarth(p); },
  /** how: 'photo', 'now', 'night', or minutes after midnight on the day Google took its pictures. */
  setLight(how, { quiet, live } = {}) {
    shown = how;
    sunNow = sunFor(how, sim.place);
    hourIs = typeof how === 'number' ? how / 60 : how === 'night' ? 22 : how === 'photo' ? photoTime(sim.place) / 60 : (Date.now() / 60000 + zone(sim.place.lon, new Date())) / 60 % 24; // so many cars there are
    Object.assign(air, { moon: play === 'rescue' ? 0.2 : climate.falling ? 1.3 : 1, ...murky(landing?.soup.gray) }); // nobody would need a heat camera with a full moon on snow
    weather();
    air.set(sunNow, { mirror: !live });
    sky.follow(sim.photo.expose);
    landing?.soup.fresh();
    if (quiet) return;
    say(how === 'photo' ? 'Light as photographed' : how === 'night' ? 'Night' : `${sunNow.label}, sun ${sunNow.height > 0.5 ? `${Math.round(sunNow.height)}° high in the ${['north', 'northeast', 'east', 'southeast', 'south', 'southwest', 'west', 'northwest'][Math.round(sunNow.azimuth / 45) % 8]}` : 'is down'}`, '', 2.5);
    if (live) areas.light(); else areas.changed();
  },
  /** Snow on everything, and some that falls. falling: 0 to 1, how much. */
  setWinter(on, falling = 0.45) { Object.assign(climate, { snow: on ? 1 : 0, falling: on ? falling : 0 }); $('winter').setAttribute('aria-pressed', Boolean(on)); sim.setLight(shown, { quiet: true }); },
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

/** Something to smash right away, unless one is too high up to see it, or there are real buildings all around. */
async function begin() {
  const not = () => busy || play !== 'wreck' || wreck.any || wreck.building || wreck.thrown || drone.crashed || (env.ground !== null && drone.pos.y - env.ground > 200);
  if (not() || await Promise.race([wreck.real(drone.pos), new Promise((ok) => { setTimeout(ok, 4000, false); })]) || not()) return;
  aim(0.01);
  pointing(true);
  actions.build(true);
}

/** Where one aims: with the mouse, or with the middle of the picture. */
const ray = { eye: new Vector3(), dir: new Vector3() };
function pointing(middle) {
  if (vr.on) { // with the right hand, or by looking there
    const { there, from, way } = vr.hands.right;
    if (there) { seat.place(from, ray.eye); seat.way(way, ray.dir); } else { ray.eye.copy(camera.position); camera.getWorldDirection(ray.dir); }
    pointer.position.copy(ray.eye);
    pointer.lookAt(_v.copy(ray.eye).add(ray.dir));
    pointer.updateMatrixWorld();
    return;
  }
  const p = play === 'wreck' && !middle ? input.pointer : null, x = p?.x ?? 0, y = p?.y ?? 0;
  ray.eye.copy(camera.position);
  ray.dir.set(x, y, 0.5).unproject(camera).sub(camera.position).normalize();
  const to = `${(x * innerWidth / 2).toFixed(0)}px ${(-y * innerHeight / 2).toFixed(0)}px`;
  if ($('aim').style.translate !== to) $('aim').style.translate = to;
}

function curtain(title, note = '', story = '') { $('curtain').hidden = !title; if (title) { $('where2').textContent = title; $('how').textContent = note; $('story').textContent = story; } }

/** The very first start: a key is pasted, and our own little server keeps it on this computer. */
/** The other map: that is a new page, everything on this one belongs to the one that is shown. */
function maps(which) { localStorage.setItem('drone_map', which); location.href = `${location.pathname}${WISH.has('vr') ? '?vr' : ''}`; }
function askKey(why) {
  curtain('DRONE SIM', '', why);
  $('keyform').hidden = false;
  $('noKey').onclick = () => maps('open');
  api('open/ahead?lat=42.650&lon=-73.757').catch(() => {}); // while somebody reads this, our server gets what the first place without a key is made of
  $('keyform').onsubmit = async (e) => { e.preventDefault(); try { await api('key', { method: 'POST', body: { key: $('key').value } }); location.reload(); } catch (no) { $('keysay').textContent = no.message; } };
}

/** Back to where the area starts, or high over it. */
function toStart(h = area.start.h) {
  const s = area.start;
  drone.want = null;
  drone.place(world.toWorld(s.lat, s.lon, h), (s.heading ?? 0) * RAD, s.gimbal ?? 0);
  // home is the ground under the start, like the spot a real one takes off from
  drone.home.y = area.ground === undefined ? drone.pos.y : world.toWorld(s.lat, s.lon, area.ground, _v).y;
  fresh();
  course.rewind();
  landing?.again();
}

/** After a crash while smashing: back to where it was a few seconds before, for another go. */
function back({ pos, yaw, gimbal }) {
  const home = drone.home.clone();
  drone.place(pos, yaw, gimbal);
  drone.home.copy(home);
  fresh();
}

/** A drone in one piece. */
function fresh() {
  before.copy(drone.pos);
  chase.set(0, 0, 0);
  aside.set(0, 0, 0);
  finish.forget();
  supersonic = false;
  strain = shed = 0;
  glide = null;
  wreck.pace = 1;
  trail = [];
  body.whole();
  wreck.whole();
  fine = drone.pos.y + 15; // a start that was saved higher than that
}

/** The dares: what this round has done so far, and the list of them. */
let blown = false; // did steel balls go off this round?
const flung = new Set(), dares = new Dares({ store: localStorage, told: (d) => { say(`${d.name}: DONE`, 'good', 4); aside2('dare', 2400); ears.chime('good'); input.rumble(260, 0.5, 0.5); dared(); } });
function judge(bill) {
  const arms = [...flung], flat = [...bill.homes.values()].sort((a, b) => b.down - a.down)[0];
  if (dares.look({ homes: bill.homes, total: bill.total, cars: bill.cars, far: bill.far, planes: bill.planes, thrown: wreck.thrown, plain: arms.length > 0 && !blown && arms.every((a) => a.tons), light: arms.length > 0 && !blown && arms.every((a) => a === ARMS[0]), mover: crash?.mover ?? null, lanes: roadway?.shut ?? 0, props: bill.props, jets: wreck.gush.roar.length, near: flat ? wreck.town.near(flat.x, flat.z, 45).length - 1 : 0 }) && !$('dares').hidden) dared();
}
function dared() {
  $('dareCount').textContent = `DARES ${dares.count}/${DARES.length}`;
  if ($('dares').hidden) return;
  $('dareList').replaceChildren(...dares.rows().map((r) => { const li = document.createElement('li'), b = document.createElement('b'), p = document.createElement('span'), is = document.createElement('span'); li.className = r.done ? 'done' : ''; b.textContent = r.name; p.textContent = r.say; is.textContent = r.done ? 'DONE' : r.best; is.className = 'best'; li.append(b, is, p); return li; }));
}

/** The controller, and with whose voice: whatever somebody has read on voice.html. Again when there is something new. */
let radio = null, heard = {}, stored = null;
const manned = new Map(); // which pilots have a voice, and when it was made
async function hear() {
  try {
    const { voice, rooms, bank, crew } = await api('voice'), get = async (path) => { const r = await fetch(path, { headers: { 'X-Drone-Sim': '1' } }); if (!r.ok) throw new Error(`${path}: ${r.status}`); return r.arrayBuffer(); }, fresh = Object.keys(voice).filter((id) => voice[id] !== heard[id]), first = !Object.keys(heard).length;
    for (const id of fresh) radio.forget(id);
    heard = voice;
    radio.talks = localStorage.getItem('drone_talks') ?? 'all';
    if (bank && bank !== stored) { radio.store(JSON.parse(new TextDecoder().decode(await get('api/voice?bank=1'))), (a, b) => get(`api/voice?from=${a}&to=${b}`)); stored = bank; if (radar) radar.by = radio.by; }
    for (const [name, made] of Object.entries(crew ?? {})) if (manned.get(name) !== made) { manned.set(name, made); radio.join(name, JSON.parse(new TextDecoder().decode(await get(`api/voice?bank=1&who=${name}`))), (a, b) => get(`api/voice?from=${a}&to=${b}&who=${name}`)); }
    if (first && fresh.length) await radio.rooms(rooms, (name) => get(`sounds/${name}.mp3`));
    await radio.learnAll(fresh, async (id) => new Uint8Array(await get(`api/voice?name=${id}`)));
  } catch (err) { console.warn('the voice of the controller', err); } finally { radio.loading = false; }
}
/** Something happened that the controller may want to say something about, a moment later. */
const CAB = new Set('land option number enter closed extend base wait go hold wake exit around uas free'.split(' ')); // who works in the tower says these, and everything else comes out of the room with the radars
const aside2 = (what, wait = 1400, rest) => setTimeout(() => { if (!(skies?.set.listen === 'all' && Math.random() < 0.5 && skies.made.gossip(what))) radio?.moment(what, rest); }, wait); // now and then somebody up there has seen it
/** What is worth a word and has no place of its own: looked at a few times a second. */
let blocked = null, burnt = false, still = 0, noticed = 0, saw = null, wrecks = 0;
const ruined = new Set();
let toppled = false; // did something tall come down? Then nobody says that the tower still stands
/** Something fell that does not fall every day: { what, t }. */
function unusual() {
  for (const b of wreck.built) {
    if (b.tall > 25 && !b.trees && b.lost > 0.25 * b.n) toppled = true;
    const h = b.home, what = h && (h.b.kind === 'bridge' ? 'bridge' : h.plan?.kind === 'church' ? 'church' : h.plan?.kind === 'tank' ? 'oil' : null);
    if (!what || ruined.has(b.kind) || !(b.lost > 0.3 * b.n)) continue;
    ruined.add(b.kind);
    return what;
  }
  const { cars } = wreck.bill, many = cars - wrecks;
  wrecks = cars < wrecks ? cars : wrecks + Math.max(0, many) * 0.06; // how many went lately: it forgets them within some seconds
  if (many > 7) { wrecks = cars; return 'cars'; }
  return null;
}
function notice(dt, idle) {
  if ((noticed += dt) < 0.3) return;
  const by = crash?.blocked ?? null, fire = wreck.burning > 25;
  const odd = play === 'wreck' && !replay?.on ? unusual() : null;
  if (odd) { saw = { what: odd, t: performance.now() }; aside2(odd, 4200); }
  if (by && by !== blocked) { aside2('road', 5200, 90); saw = { what: 'road', t: performance.now() }; }
  if (fire && !burnt) aside2('fire', 3000, 60);
  blocked = by;
  burnt = fire;
  still = idle ? still + noticed : 0;
  if (still > 200) { still = -400; radio?.moment('idle', 600); }
  noticed = 0;
}

/** The helicopter of the news, see news.js: once per picture. Gives it the way skies.js wants to have it, or null. */
const news = new News({ told: (what) => reported(what) }), _heli = new Vector3(), _tail = new Vector3();
let smoked = 0;
const SKY_ONE = { call: 'SKY1', short: 'SKY ONE', say: 'SKY ONE', brief: 'SKY1' }, spoken1 = new Set(), newsdesk = new Talk((part) => { say(part.show, '', 5); return radio?.chat(part.say, part.p?.one ?? null, 'tower') ?? null; }, Math.random, () => radio?.taken ?? false); // newsdesk: when nobody works the traffic, the two of them have the frequency for themselves
/** What it has to say, and what the controller makes of it, see NEWS in clearances.js. */
function reported(what) {
  if (!skies || skies.set.listen !== 'all' || !radio) return;
  const kind = what === 'another' && saw && performance.now() - saw.t < 25000 ? saw.what : what, all = [...(NEWS[kind] ?? []), ...(kind === what ? [] : NEWS[what])].filter(([a, b]) => radio.can(a, SKY_ONE) && radio.can(b)), one = all.find(([a]) => !spoken1.has(a) && kind !== what) ?? all.filter(([a]) => !spoken1.has(a)).sort(() => Math.random() - 0.5)[0] ?? all[Math.floor(Math.random() * all.length)];
  if (!one) return;
  spoken1.add(one[0]);
  const parts = [{ p: { one: SKY_ONE }, kind: 'news', show: one[0], say: one[0] }, { p: null, kind: 'news', show: one[1], say: one[1] }];
  if (!skies.made.hear(parts)) newsdesk.ask(null, () => parts, 2);
  if (what === 'hit') aside2('news', 16000, 1);
}
function newsroom(dt, now) {
  newsdesk.step(now);
  if (play !== 'wreck' || !skies.set.planes) { news.home(); ears.rotor(null); return null; }
  if (replay?.on) { ears.rotor(replay.air ? 62 : null); return null; } // whoever watches from up there sits in it
  const eye = world.toEarth(drone.pos), p = news.tick(dt, now, { drone: drone.crashed ? null : eye, floor: (lat, lon) => { world.toWorld(lat, lon, eye.h, _heli); const y = world.floorAt(_heli.x, _heli.z); return y === null ? null : world.toEarth(_heli.setY(y)).h; } });
  if (!p) { ears.rotor(null); return null; }
  world.toWorld(p.at.lat, p.at.lon, p.at.h, _heli);
  const far = _heli.distanceTo(camera.position), way = p.at.way * RAD;
  ears.rotor(p.turns ? far : null, far < newsroom.far ? (newsroom.far - far) / Math.max(dt, 0.004) : -(far - newsroom.far) / Math.max(dt, 0.004));
  newsroom.far = far;
  if (news.job === 'fall') {
    if (now > smoked) { smoked = now + 0.07; _tail.set(-Math.sin(way), 0.1, Math.cos(way)).multiplyScalar(4.5).add(_heli); const [x, y, z] = wreck.into(_tail); wreck.dust.send(x, y, z, Math.random() - 0.5, 0.8, Math.random() - 0.5, 1.6 + Math.random(), 1.5, wreck.clock, 4.5); }
  } else if (!p.down) {
    const by = wreck.airborne().find((b) => b.at.distanceTo(_heli) < b.r + 5.2);
    if (by) { if (by.reach && by.p) wreck.burst(by.id, by.p); news.hit(); ears.hit(1, 4, far); ears.hit(0.8, 3, far); } else if (!drone.crashed && drone.pos.distanceTo(_heli) < 4.6 + drone.kind.r) { news.hit(); ears.hit(1, 4, 3); if (!drone.kind.tough) breakUp(12); }
  }
  return p;
}
newsroom.far = 0;

/** Those who come when something blows up, see calls.js. Where that is counts in meters to the east and south on Earth, as the scene may get a new middle. */
const calls = new Calls({ send: ({ at }, what, n, there) => roadway?.call(world.toWorld(at.lat, at.lon, at.h, _heli), what, n, there), home: (n) => roadway?.leave(n) }), howled = new Map(), SIRENS = { firetruck: 'fire', ambulance: 'ambulance' };
let dispatched = 0;
const spot911 = (p) => { const at = world.toEarth(p); return { at, x: at.lon * 111320 * Math.cos(Math.round(at.lat) * RAD), y: 0, z: -at.lat * 110950 }; };
function dispatch(dt, now) {
  if (play !== 'wreck' || !roadway || roadway.mode === 'off') { if (calls.sites.length) calls.clear(); ears.sirens([]); return; }
  if (now > dispatched) { dispatched = now + 0.5; calls.tick(now, roadway.rescue.length); const what = calls.sites.length && ears.wants; if (what) roadway.tune(what); }
  const list = [];
  if (!replay?.on) for (const [id, kind, on] of roadway.rescue) { const c = on && roadway.car(id); if (!c) continue; const far = c.at.distanceTo(camera.position), was = howled.get(id) ?? far; howled.set(id, far); list.push({ id, what: SIRENS[CARS[kind].name] ?? 'police', far, toward: (was - far) / Math.max(dt, 0.004) }); }
  if (!list.length) howled.clear();
  ears.sirens(list, slowly());
}

/** It comes apart: in a hard crash, or too high. From here on the pieces fall on their own, and one watches from outside. */
function breakUp(speed, high = false) {
  const { ram, far } = drone.kind, hit = drone.crashed?.vel; // how it hit, before it bounced off
  if (hit && speed > 15 && ram && play === 'wreck') wreck.ram(drone.pos, hit, ram);
  drone.landed = false;
  const came = (hit ?? drone.vel).clone(), back = came.length() > 6 ? came.normalize().negate() : null; // where it came from the way is free, so one sees the spot from there
  drone.vel.clampLength(0, 60);
  aside2(high ? 'high' : 'crash');
  drone.crashed = { back, far: 5.5 + (ram?.boom && speed > 60 ? 24 : Math.min(8, speed * 0.07)) + 2 * (far - 1), speed, t: 0, high: high && (env.ground === null ? 0 : drone.pos.y - env.ground), from: Math.hypot(drone.vel.x, drone.vel.z) > 1 ? Math.atan2(drone.vel.x, -drone.vel.z) : drone.yaw };
  if (!breaks || !wreck.apart(body.parts(), drone.vel, high ? 0.9 : Math.min(7, 0.8 + speed * 0.2), drone.pos, true, high ? 0 : Math.min(30, speed))) return;
  drone.crashed.apart = true;
  aside.copy(camera.position).sub(drone.pos);
  chase.copy(drone.pos);
  look.copy(drone.pos);
  ears.hit(0.8, 4, 1);
  ears.hit(0.5, 4, 2);
}

/** A lamp post, a sign, a tree of wires: what stands along the street is in the way, too. */
const _was = new Vector3();
function bump() {
  const from = _was.distanceTo(drone.pos) < 6 ? _was.clone() : drone.pos.clone(), n = Math.min(16, Math.ceil(from.distanceTo(drone.pos) / 0.25) || 1);
  _was.copy(drone.pos);
  if (drone.crashed || drone.landed || drone.kind.tough || slewing) return;
  for (let k = 1; k <= n; k++) {
    const spot = _v.lerpVectors(from, drone.pos, k / n), steel = curb.hit(spot, 0.5 * drone.kind.r) ? null : aerials.hit(spot, drone.kind.r);
    if (!steel && !curb.hit(spot, 0.5 * drone.kind.r)) continue;
    const speed = drone.vel.length();
    if (speed > CRASH) { drone.pos.copy(from); drone.crashed = { vel: drone.vel.clone() }; drone.vel.multiplyScalar(-0.12); ears.hit(0.7, 3, 1); input.rumble(320, 1, 0.8); jolt = 1; into = steel ? (steel.wire === null ? 'HIT A TOWER' : 'HIT A GUY WIRE') : ''; breakUp(speed); } else { drone.pos.copy(from); drone.vel.multiplyScalar(-0.4); }
    return;
  }
}

/** Faster than sound: that makes a bang, and windows burst. */
let razed = 0, rushed = false, into = ''; // into: what the drone flew into, if it was a tower
function barrier() {
  if (drone.vel.length() > 134 && !rushed) { rushed = true; aside2('fast', 900); } else if (drone.vel.length() < 60) rushed = false; // over 300 miles an hour
  const v = drone.vel.length(), now = v > SOUND * (supersonic ? 0.94 : 1);
  if (now && !supersonic) { say('MACH 1', 'good', 1.6); aside2('mach', 2600, 60); ears.boom(4, 0.5, false); ears.boom(42, 0.5, false); jolt = 1; /* its nose and its tail: two bangs, a tenth of a second apart */ input.rumble(500, 1, 1); wreck.shock(drone.pos, 420); }
  supersonic = now;
}

/** Too high it shakes and loses parts, and a bit higher it comes apart. */
function tooHigh(t) {
  const over = env.ground === null ? 0 : (drone.pos.y - Math.max(env.ground + TOO_HIGH, fine)) / LAST;
  strain = Math.max(0, Math.min(1, over));
  if (!strain) return;
  if (t - shook > 90) { shook = t; input.rumble(130, 0.1 + 0.6 * strain, 0.25 + 0.7 * strain); }
  if (over >= 1) return breakUp(drone.vel.length(), true);
  while (shed < Math.floor(strain * 6)) { shed++; const part = body.shed(); if (part && wreck.apart([part], drone.vel, 0.7, drone.pos)) ears.hit(0.35, 4, 0.5); }
}

// ------------------------------------------------ ANIMAL RESCUE

/** Off to the field where somebody is missing, at night, with the heat camera. */
async function rescue(mission) {
  const [x, z] = startOf(mission), { lat, lon } = mission.at;
  panel('lost', false);
  if (play !== 'rescue') { kept3 = { ...climate, lampOn }; sim.setPlay('rescue', true); }
  if (!drone.kind.heat) await hangar.lend(kindOf('thermal'));
  lens(true);
  drone.zoom = 1;
  lampOn = true;
  sim.setWinter(mission.snow > 0, mission.snow);
  await go({ name: mission.name, rings: [], models: [], layers: [], light: 'night', story: `${mission.story} One battery is 30 minutes.`, hello: `${mission.name} is out there. The clock starts when you move a stick.`,
    spot: { lat: lat - z / 111320, lon: lon + x / (111320 * Math.cos(lat * RAD)), up: 45, heading: ((mission.from ?? 180) + 180) % 360, gimbal: -34 },
    ready: (late) => search.prepare(mission, late, (group) => finish.prepare(() => renderer.compileAsync(group, camera, scene))) });
}

/** Everything as it was before the search. */
function homeAgain() {
  search.stop();
  lampOn = kept3?.lampOn ?? false;
  sim.setWinter(kept3?.snow, kept3?.falling);
  hangar.lend(null);
}

/** Turns the camera to a spot. zoom: that close, too, and it keeps looking there until a stick moves. */
function face(p, zoom = null) {
  if (vr.on) return; // nobody but oneself turns one's head
  const x = p.x - drone.pos.x, z = p.z - drone.pos.z, a = Math.atan2(x, -z) - drone.yaw;
  glide = { zoom, at: zoom && p, tilt: Math.max(-90, Math.min(60, Math.atan2(p.y - drone.pos.y, Math.hypot(x, z)) / RAD)), off: Math.atan2(Math.sin(a), Math.cos(a)) };
}

/** Fly somewhere: a saved area, or a new spot { name, spot: { lat, lon } }. Gives whether it got there. */
/** The map without Google ends where the public photos of the United States do. */
const covered = ({ lat, lon }) => lat > 17 && lat < 72 && lon > -180 && lon < -64;
async function go(a) {
  const run = ++going, late = () => run !== going; // another area was picked while this one was loading
  if (play === 'rescue' && !a.ready) sim.setPlay('free', true);
  if (!a.landing) landing?.stop(false);
  slew(false);
  busy = true;
  document.activeElement?.blur();
  const again = Boolean(a.id) && a.id === area?.id; // the same place once more means all of it from the beginning
  area = { ...a };
  areas.now = area;
  $('place').textContent = a.name;
  document.title = `${a.name} - Drone Sim`;
  curtain(a.name, '', a.story);
  skies?.fresh();
  news.home();
  calls.clear();
  world.hurry(true);
  const at = a.start ?? a.spot;
  skyhigh?.clear();
  if (again || !wreck.travel(at.lat, at.lon)) { wreck.clear(); crash?.clear(); curb?.clear(); aerials?.clear(); ruined.clear(); toppled = false; }
  let there = false; // did it get there? Not when another place was picked meanwhile, or when Google has no picture of it
  try {
    if (OPEN && !covered(at)) throw new Error('Without Google there is only the United States. To go there, switch to Google\'s 3D world: AREAS, THE MAP.');
    await world.session.check(); // after a long sleep Google wants to be asked anew
    if (late()) return;
    world.setOrigin(at.lat, at.lon, a.start?.h ?? 0);
    camera.position.set(0, a.start ? 0 : 3000, 0);
    course.set(a.rings, a.best ?? null);
    sim.setLight(a.light ?? (a.night ? 'night' : 'photo'), { quiet: true });
    const top = await world.surface(at.lat, at.lon);
    if (late()) return;
    if (top === null) {
      const no = String(world.error?.message ?? ''), refused = world.lost && !/fetch|network/i.test(no);
      throw Object.assign(new Error(OPEN ? `The map of that place does not come.${no ? ` ${no}` : ''}` : refused ? 'Google does not take this key. Is the Map Tiles API switched on, and billing? After switching it on it can take a few minutes.' : no ? 'Google does not answer. A VPN can be the reason.' : 'Google has no 3D picture there'), { need: refused && !OPEN ? 'key' : undefined });
    }
    area.ground = top;
    // a new spot starts 100 feet over whatever stands there; a saved one where it was saved, but never inside something
    if (!a.start) { area.start = { lat: at.lat, lon: at.lon, h: top + (at.up ?? 30), heading: at.heading ?? 0, gimbal: at.gimbal ?? -12 }; world.setOrigin(at.lat, at.lon, top); } else if (a.start.h < top + 0.3 && a.start.h > top - 30) area.start = { ...a.start, h: top + 0.5 };
    toStart();
    const spot = `${area.start.lat.toFixed(4)},${area.start.lon.toFixed(4)}`;
    if (!suns.has(spot)) { // seen for the first time: read the sun off the shadows
      const sun = await light.measure(world, scene, noShadow());
      if (late()) return;
      if (sun) { suns.set(spot, { ...(sun.fit > 0.2 ? { azimuth: sun.azimuth, height: sun.height } : PHOTO), veil: sun.veil, white: sun.white, expose: sun.expose }); sim.fit = sun; }
    }
    area.photo = suns.get(spot);
    light.setPhoto(sim.photo);
    sim.setLight(shown, { quiet: true });
    await Promise.all([sim.toggleScope(a.layers.includes('scope') && !$('scope').parentElement.hidden, true), models.set(a.models).then((gone) => { if (gone.length) say(`Not found: ${gone.join(', ')}`, 'warn', 8); })]);
    if (late()) return;
    await a.ready?.(late);
    if (late()) return;
    world.ready = false;
    await world.settled(20000, () => world.ready && world.calm >= 2);
    if (late()) return;
    toStart();
    aerials?.leave();
    aim(0.01);
    light.update(scene, camera.position, noShadow(), true);
    there = true;
    curtain('');
    seat.sit(seat.view);
    if (sessionStorage.getItem(AGAIN) === 'new') { sessionStorage.setItem(AGAIN, 'on'); say('NOW ON THE GRAPHICS CARD OF THE HEADSET. PRESS VR ONCE MORE.', 'good', 0); }
    else if (a.hello) say(a.hello, '', 7);
    else if (play !== 'wreck') say(input.source === 'KEYBOARD' ? 'W A S D climb and turn, arrows move. X is for wrecking. K shows all keys.' : `${input.source}: left stick climbs and turns, right stick moves${input.source === 'DJI RC 2' ? '' : ', A is for wrecking'}`, '', 6);
  } catch (err) { if (late()) return; if (err.need === 'key') askKey(err.message); else curtain(a.name, err.message); }
  world.hurry(false);
  pace.anew();
  vr.anew();
  busy = false;
  areas.draw();
  if (play === 'wreck') begin();
  return there;
}

// ------------------------------------------------ the picture

const noShadow = () => [sky.dome, body, course?.group, scope?.group, wreck?.group, search?.frame, skies?.planes.group, roadway?.group, curb?.group, aerials?.group, landing?.soup.mesh, landing?.beacons, gala?.group].filter(Boolean); // what is built has a shadow map of its own

function resize() {
  const w = innerWidth, h = innerHeight;
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.setSize(w, h, false);
  renderer.getDrawingBufferSize(size);
  camera.aspect = w / h;
}

let tilted = 0; // how far the picture leans along in a turn
let dropped = 0; // 0 to 1: it falls
let wider = 0; // how much wider the lens is because it is fast. It takes its time, or speeding up and braking would look like a zoom
const lean = (dt, much) => tilted + (-drone.lean.roll * much - tilted) * (1 - Math.exp(-dt / 0.12));
function aim(dt) {
  dropped += ((drone.falling ? 1 - drone.power ** 2 : 0) - dropped) * (1 - Math.exp(-dt / 0.25));
  const { view } = cam, back1 = cam.far * drone.kind.far, zoom = view === 0 && !drone.crashed?.apart ? drone.zoom : 1, t = last / 1000;
  if (drone.crashed?.apart) { // from outside
    const { t: since, high, from, back, far: away } = drone.crashed, a = from + 0.5 + since * (high ? 0.18 : 0.05), l = high ? 1.7 + Math.min(2.6, since * 0.3) : away;
    if (back && !high) { const g = 0.45 * Math.sin(since * 0.22), c = Math.cos(g), s = Math.sin(g); _v.set(back.x * c - back.z * s, Math.max(0.2, back.y + 0.08), back.x * s + back.z * c).setLength(l); } else _v.set(-Math.sin(a) * l, (high ? 0.45 : 0.3) * l, Math.cos(a) * l);
    if (!high && world) { const hit = world.cast(_eye.copy(chase).setY(chase.y + 0.5), _ring.copy(_v).divideScalar(l), l + 0.5); if (hit && hit.distance > 3.5) _v.setLength(hit.distance - 0.5); } // not behind a wall
    aside.lerp(_v, 1 - Math.exp(-dt / 0.45));
    if (high) { // falling along with what is left of it, slowly around it
      chase.addScaledVector(drone.vel, dt).lerp(drone.pos, 1 - Math.exp(-dt / 0.12));
      look.copy(drone.pos);
    } else look.lerp(_v.copy(drone.pos).sub(chase).clampLength(0, 2).add(chase), 1 - Math.exp(-dt / 0.3)); // or staying where it hit, to see what that did
    camera.position.copy(chase).add(aside);
    if (env.ground !== null) camera.position.y = Math.max(camera.position.y, env.ground + 0.6);
    camera.lookAt(look);
  } else if (view === 0) {
    camera.position.copy(drone.pos).addScaledVector(forward(drone.yaw, _v), 0.09);
    camera.rotation.set(drone.gimbal * RAD, -drone.yaw, 0, 'YXZ');
    if (drone.crashed && !drone.crashed.down) camera.rotation.z = drone.crashed.t * 5; else tilted = camera.rotation.z = lean(dt, drone.kind.bank);
    if (drone.falling) { const k = Math.min(1, 2.5 * (1 - drone.power ** 2)); camera.quaternion.multiply(_turned.setFromEuler(_lean.set(-drone.lean.pitch * k, 0, -drone.lean.roll * k))); } // it turns over and over, and the camera with it
    if (strain) { const s = strain * 0.03; camera.rotation.x += s * (Math.sin(t * 71) + Math.sin(t * 113 + 1)); camera.rotation.y += s * (Math.sin(t * 83 + 2) + Math.sin(t * 127)); camera.rotation.z += 1.5 * s * (Math.sin(t * 59 + 4) + Math.sin(t * 101)); }
  } else if (view === 1) {
    camera.rotation.set(Math.max(-88, Math.min(35, drone.gimbal)) * RAD, -drone.yaw, 0, 'YXZ'); // it looks where the drone's own camera looks, with the drone below the middle
    const want = _v.set(0, 0.41 - 0.36 * dropped, 1.5 + 0.35 * dropped).multiplyScalar(back1).applyQuaternion(camera.quaternion);
    if (back1 > 1.6 && !slewing && !drone.kind.tough) { const l = want.length(), hit = world.cast(drone.pos, _ring.copy(want).divideScalar(l), l + 0.4); if (hit) want.setLength(Math.max(0.8, hit.distance - 0.4)); } // not into a house behind it
    want.add(drone.pos);
    if (env.ground !== null) want.y = Math.max(want.y, env.ground + 0.3);
    const lag = drone.vel.length() * 0.09, most = Math.min(0.2 + 0.3 * back1, 0.5 * back1), low = 0.05 * back1; // it falls behind a little, but at a thousand miles an hour that would be a block. Up and down much less, or a small one leaves the picture
    if (chase.lengthSq() === 0) chase.copy(want); else { const keep = Math.max(lag > most ? 1 - most / lag : 0, 0.92 * dropped), sink = Math.abs(drone.vel.y) * 0.09; if (keep) chase.addScaledVector(drone.vel, dt * keep); if (sink > low) chase.y += drone.vel.y * dt * Math.max(0, 1 - low / sink - keep); chase.lerp(want, 1 - Math.exp(-dt / 0.09)); }
    camera.position.copy(chase);
    camera.rotateZ(tilted = lean(dt, drone.kind.bank * 0.45));
  } else {
    camera.position.copy(drone.home);
    camera.position.y += 1.7;
    camera.lookAt(drone.pos);
  }
  if (jolt > 0.002) { camera.rotateX(jolt * 0.022 * (Math.sin(t * 91) + Math.sin(t * 57 + 1))); camera.rotateY(jolt * 0.018 * (Math.sin(t * 73 + 2) + Math.sin(t * 113))); jolt *= Math.exp(-dt / 0.35); }
  wider += (drone.kind.wide * (view === 1 ? 0.6 : 1) * Math.min(1.25, drone.vel.length() / drone.kind.modes.S.h) ** 1.5 - wider) * (1 - Math.exp(-dt / 0.45));
  const tall = drone.crashed?.apart ? 0.42 : view === 2 ? Math.min(0.42, Math.max(0.02, 1.6 / Math.max(4, camera.position.distanceTo(drone.pos)))) : WIDE / camera.aspect / zoom * (1 + wider);
  camera.fov = 2 * Math.atan(tall) / RAD;
  const close = Math.min(...env.near.map((n) => n.dist), env.ground === null ? 40 : Math.max(0.1, drone.pos.y - env.ground), play === 'wreck' ? wreck.close(drone.pos) : 40); // Google's walls, the ground, and what is ours: in a crater there is nothing of Google's
  camera.near = view === 0 && !drone.crashed?.apart ? Math.max(0.05, Math.min(1.5, close * 0.3)) : 0.1;
  if (world && (drone.crashed?.apart ? !drone.crashed.high : view === 1 && !drone.crashed && drone.kind.tough)) { const to = drone.crashed ? chase : drone.pos, l = camera.position.distanceTo(to); if (world.cast(to, _ring.copy(camera.position).sub(to).divideScalar(l || 1), l, false, world.near, false)) camera.near = Math.max(0.1, l - (drone.crashed ? 2.5 : 1)); } // in a tree or a house one still sees it: what is in between is cut away
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld();
}

const bearing = (to) => (Math.atan2(to.x - drone.pos.x, -(to.z - drone.pos.z)) / RAD + 360) % 360;

let rang = 0;
/** A tone that comes again as long as the reason is there. every: seconds. */
function bell(name, every) { const now = performance.now(); if (now - rang < 1000 * every) return; rang = now; ears.chime(name); }
function warn() {
  const above = env.ground === null ? Infinity : drone.pos.y - env.ground;
  const w = drone.crashed ? 'crash' : strain ? 'high' : drone.braking && drone.braking < 6 ? 'brake' : '', put = vr.on ? 'THE TRIGGER' : ['wreck', 'rescue'].includes(play) ? (onPad() ? 'A' : 'R') : onPad() ? 'View button' : 'R', feet = (m) => `${Math.round(m * hud.u.height[0])} ${hud.u.height[1]}`;
  if (drone.falling && !drone.engines) { // the last height at which it can still catch itself
    const need = drone.last, room = above - need, text = room < -0.2 * need ? 'TOO LOW TO CATCH IT' : room < 0.6 * -drone.vel.y ? 'START THEM NOW' : `ENGINES OFF. ${onPad() ? 'BOTH STICKS DOWN AND IN' : 'DELETE'} STARTS THEM, NOT BELOW ${Math.ceil(need * hud.u.height[0] / 5) * 5} ${hud.u.height[1]}`;
    if (warned !== text) { say(text, room < 0.6 * -drone.vel.y ? 'bad' : 'warn', 0); if (text === 'START THEM NOW') input.rumble(400, 0.7, 0.7); warned = text; }
    if (text === 'START THEM NOW') bell('now', 0.95);
    return above;
  }
  if (w === 'brake') bell('near', 0.13 + 0.085 * Math.max(0, drone.braking - 1.5)); // like the real one: more often the closer it is
  if (w === warned) return above;
  if (w === 'crash') { say(drone.crashed.high ? `CAME APART AT ${feet(drone.crashed.high)}. ${put} builds a new one.` : `${into.endsWith('.') ? into : `${into || 'CRASHED'} AT ${Math.round(drone.crashed.speed * hud.u.speed[0])} ${hud.u.speed[1]}.`} ${play === 'rescue' ? `${CRASHED / 60} MINUTES LESS. ` : ''}${put} puts you back.`, 'bad', 0); into = ''; if (play === 'rescue') search.crashed(); input.rumble(700, 1, 0.8); }
  if (w === 'high') ears.chime('careful');
  if (w === 'high') say(`OVER ${feet(TOO_HIGH)}. IT IS COMING APART.`, 'warn', 0);
  if (w === 'brake') { say('BRAKING FOR AN OBSTACLE', 'warn', 2); input.rumble(90, 0.15, 0.5, 0.45); }
  if (!['', 'brake'].includes(warned) && !w && (warned === 'crash' || warned === 'high' || !drone.engines)) say('');
  warned = w;
  return above;
}

/** For tests: how long each part of a picture takes with a headset on, in milliseconds on average, and how often. */
const laps = typeof DEV === 'undefined' ? null : globalThis.LAPS = { last: 0, of: {} };
const stage = (name) => { if (!laps) return; const now = performance.now(), o = laps.of[name] ??= { ms: 0, n: 0 }; o.ms += now - laps.last; o.n++; laps.last = now; };

// Loading and sorting run right after a picture is out, not while one is being made.
const after = new MessageChannel(), later = [];
/** With a headset on the next moment is worked out while the card still draws the last one. What the card has to do for that comes after the picture is handed over, or the headset would wait for it, too. */
function late() { while (later.length) later.shift()(); }
after.port1.onmessage = () => {
  stage('handed over');
  if (vr.on) fetched(vr.waits ? ordered : null, wreck?.owes ? 3 : 1.2); // nothing has been asked of the card since it was through with the picture
  stage('fetched');
  late();
  stage('uploads');
  if (vr.on) wreck?.push();
  if (due !== null) ahead(due);
  world?.update(camera, size, area?.ground === undefined ? null : drone);
  if (vr.on) { renderer.getContext().flush(); stage('map'); give(vr.spare, Boolean(wreck?.owes)); wreck?.go(); stage('slices'); } // so the card is through with it before the next picture begins
};

setInterval(() => { if (shown === 'now' && !busy) sim.setLight('now', { quiet: true, live: true }); }, 60000); // the real sun moves on

/** Who made what is in the picture, those with the most first. A name that is new is there at once, but the others keep their places for a while: they changed all the time in flight. */
let named = [], namedAt = -1e9;
function credits(t) {
  const now = (world?.tiles.getAttributions() ?? []).flatMap((a) => a.value.split('; ')).filter(Boolean);
  if (now.length && (t - namedAt > 10000 || now.some((x) => !named.includes(x)))) { named = now; namedAt = t; }
  return named.join('; ');
}

const shotReady = () => timer.end();
let scouted = 0; // on the map without Google: when the laser scans around the drone were last asked for
let frames = 0, since = performance.now(), loop = 0;
function frame(t) { loop = 0; if (vr.on || making) return; loop = requestAnimationFrame(frame); if (pace.due(t)) picture(t); } // with the headset on the screen rests
/** One picture for the screen: everything moves on, then it is drawn. */
function picture(t) {
  const now = onward(t);
  if (blinks(t)) now.how.ready(); else draw(camera, now.how);
  tell(t, now);
  after.port2.postMessage(0);
}

let hinted = false;
let free = 0; // when the page was through with its part of this picture
let ordered = 0; // what was asked of the card before it began with this picture
let ready = null, due = null; // what the next picture in the headset shows, and the time of the last one as long as that is not worked out yet
/** One picture for the headset, the other way around: both eyes are drawn at once, with the head and the hands as they are right now, and only then, while the headset shows them, everything moves on for the next one.
 *  Chrome does not hand a picture over before this function is through, and the physics would take the graphics card away from the eyes in the middle of it. */
function both(t) {
  stage('between');
  if (due !== null || !ready) ahead(due ?? t); // there was no time for it in between
  late();
  stage('late');
  timer.begin();
  ordered = orders();
  show(ready.dt, ready.how);
  stage('show');
  due = t;
  if (!vr.waits) return over(t);
  ahead(t); // the card draws both eyes, and there is nothing to do but wait for it: so what comes next is worked out meanwhile. The physics still starts when the picture is through: see push()
  stage('ahead');
  free = performance.now();
  const aside = wreck?.owes ? meanwhile(vr.left) : null; // and after that whoever was hit has his turn
  if (aside) aside.then(() => { stage('meanwhile'); over(t); }); else over(t);
}
function over(t) {
  vr.wait();
  if (wreck && free) wreck.idle = performance.now() - free; // so long the page had nothing to do of its own
  stage('wait');
  if (vr.brace(Boolean(wreck?.tense)) || vr.spent(timer.last, t)) finish.size = vr.size;
  if (vr.strained && !hinted) { hinted = true; say(`THE HEADSET IS SET TO ${vr.asks} HZ. 90 WOULD BE SHARPER HERE.`, '', 12); }
  after.port2.postMessage(0);
}
function ahead(t) { due = null; ready = onward(t); tell(t, ready); filming(ready.how); }

const draw = (eye, how) => { finish.draw(scene, eye, busy ? null : wreck?.smoke, busy ? null : wreck?.zone, how); if (skies && !busy && !making) { skies.draw(renderer, eye, how.to ?? null, size.x, size.y); glass.draw(renderer, eye, how.to ?? null, size.x, size.y); } };

/** The lines a pilot looks through, see glass.js. In a headset they stay in front of the drone, and one can look away from them. */
const glass = new Glass(), worn = () => { document.body.classList.toggle('glass', glass.mode === 'all'); $('glassOn').setAttribute('aria-pressed', glass.on); };
worn();
function look2(dt, watched) {
  if (!glass.on && !glass.shown) return;
  const show = !watched && !drone.crashed && !(vr.on && seat.view > INSIDE) && !heat.on, wide = 2 * Math.atan(Math.tan(camera.fov * RAD / 2) * camera.aspect) / RAD, v = drone.vel, notes = [];
  camera.getWorldDirection(_v);
  const up = Math.asin(Math.max(-1, Math.min(1, _v.y))), flat = Math.hypot(_v.x, _v.z) > 0.02;
  if (glass.mode === 'all' && show) {
    const { g, mach } = skies.weather !== undefined && !drone.landed ? felt() : { g: 1, mach: 0 }, high = env.ground === null ? null : drone.pos.y - env.ground;
    notes.push([-0.3, -0.2, `${g.toFixed(1)} G`, 0.86, -1]);
    if (mach > 0.3) notes.push([-0.3, -0.235, `MACH ${mach.toFixed(2)}`, 0.86, -1]);
    if (vr.on) { // on the screen there are tapes for that
      notes.push([-0.3, 0.015, String(Math.round(Math.hypot(v.x, v.z) * hud.u.speed[0])), 1.5, -1], [-0.3, -0.03, hud.u.speed[1], 0.8, -1], [0.3, 0.015, high === null ? '---' : Math.max(0, Math.round(high * hud.u.height[0])).toLocaleString('en-US'), 1.5, 1], [0.3, -0.03, `${hud.u.height[1]} AGL`, 0.8, 1]);
      if (Math.abs(v.y) > 0.3) notes.push([0.3, -0.065, `${v.y > 0 ? '+' : '-'}${climbs(v.y, hud.name)}`, 0.8, 1]);
    }
  }
  glass.tick(dt, { show, camera, size, high: vr.on ? { angle: 0.021 } : 15 * size.y / innerHeight, color: green, way: drone.yaw, nose: -drone.lean.pitch, bank: drone.lean.roll, vel: [v.x, v.y, v.z], look: vr.on ? { way: drone.yaw, up: 0 } : { way: flat ? Math.atan2(_v.x, -_v.z) : drone.yaw, up }, sees: vr.on ? 50 : camera.fov, wide: vr.on ? 104 : wide, turn: skies.east, slope: landing.on, notes });
}

/** What has happened since the last picture: the sticks, the drone, the camera, all that falls. Gives what it takes to draw it. */
function onward(t) {
  const dt = Math.min(0.05, (t - last) / 1000 || 0.004);
  last = t;
  if (vr.on) squeezes();
  const sticks = input.read(dt);
  awake.tick(t / 1000, input.hands || vr.on); // in a headset nobody touches the computer, and it must not fall asleep
  if (vr.on) { press(); vr.heard(); }
  input.flip = cam.flip;
  drone.look = cam.pace(drone.zoom);
  if (cam.pull(sticks.zoom, dt)) { sticks.zoom = 0; clearTimeout(kept2); kept2 = setTimeout(() => cam.save(), 600); }
  if (replay?.on && !wreck.film) unwatch();
  const watched = replay?.on ? replay : null;
  if (watched) {
    const k = camera.fov * RAD / innerHeight * 1.6;
    Object.assign(sticks, { turned: input.drag.x * k, tilted: -input.drag.y * k });
    input.drag.x = input.drag.y = 0;
    watched.tick(dt, { sticks: vr.on ? null : sticks, hold: input.squeeze, camera });
  } else if (input.drag.x || input.drag.y) { // the mouse turns the camera like in a game
    const k = camera.fov * RAD / innerHeight * 1.6;
    if (!busy && !drone.crashed) { drone.yaw += input.drag.x * k; drone.gimbal = Math.max(-90, Math.min(60, drone.gimbal - input.drag.y * k / RAD)); glide = null; }
    input.drag.x = input.drag.y = 0;
  }
  if (!busy && !watched) {
    if (Math.hypot(drone.pos.x, drone.pos.z) > (drone.kind.modes.S.h > 200 ? 7000 : 2500)) { // far from the middle numbers get coarse, so the middle moves along
      const e = world.toEarth(drone.pos), m = world.setOrigin(e.lat, e.lon, e.h), { y } = drone.pos;
      for (const p of [drone.pos, drone.home, chase, ...trail.map((x) => x.pos)]) p.applyMatrix4(m);
      seat.moved(m);
      fine += drone.pos.y - y;
      if (drone.want !== null) drone.want += drone.pos.y - y;
      if (below !== null) below += drone.pos.y - y;
      flakes.moved(m);
      finish.forget();
    }
    before.copy(drone.pos);
    env = world.sense(drone);
    env.held = () => wreck.bears(drone.pos, LEGS + 0.35);
    env.air = slewing ? null : hotAir(t);
    shoves(t);
    if (wreck?.twister && !replay?.on && !busy) { const w = wreck.wind2(drone.pos, _blow); ears.storm(w ? _blow.length() : 0, wreck.twister ? wreck.spot([wreck.twister.x, drone.pos.y, wreck.twister.z]).setY(drone.pos.y).distanceTo(camera.position) : 999); if (w && !drone.crashed && !slewing) { const fast = _blow.sub(drone.vel).length(); if (fast > 4) { if (drone.landed && fast > 22) drone.landed = false; drone.kick(_blow.multiplyScalar(Math.min(0.5, 0.0085 * fast * dt))); jolt = Math.max(jolt, Math.min(0.9, fast / 90)); input.rumble(120, Math.min(1, fast / 80), Math.min(1, fast / 50)); } } } else ears.storm(0, 999);
    if (wreck?.void && !replay?.on && !drone.crashed && !drone.landed && !slewing) { wreck.pulls(drone.pos, _blow); if (_blow.lengthSq() > 1) { drone.kick(_blow.multiplyScalar(dt)); jolt = Math.max(jolt, 0.2); } const h = wreck.dark; if (h && breaks && !drone.kind.tough && h.at.distanceTo(drone.pos) < 1.6 * h.r) { drone.crashed = { vel: drone.vel.clone() }; into = 'PAST THE EVENT HORIZON.'; jolt = 1; breakUp(12); } }
    const was = drone.landed;
    if (drone.crashed?.apart) { // its pieces fall on their own now, the drone is where the biggest one is
      drone.crashed.t += dt;
      if (wreck.coreAt(drone.pos)) drone.vel.lerp(_v.copy(drone.pos).sub(before).divideScalar(dt), 1 - Math.exp(-dt / 0.1));
      wreck.pace = Math.min(1, 0.16 + Math.max(0, drone.crashed.t - (drone.crashed.high ? 1.6 : 0.9)) * 1.4); // the moment it bursts in slow motion
    } else {
      const flew = !drone.crashed;
      if (glide?.at) face(glide.at, glide.zoom);
      if (glide) { // the camera turns to what was just built, until a stick says otherwise
        const k = 1 - Math.exp(-dt / 0.22);
        drone.gimbal += (glide.tilt - drone.gimbal) * k;
        drone.yaw += glide.off * k;
        glide.off *= 1 - k;
        if (glide.zoom) drone.zoom *= (glide.zoom / drone.zoom) ** (1 - Math.exp(-dt / 0.6));
        if (Math.abs(sticks.gimbal) > 0.1 || Math.abs(sticks.yaw) > 0.1 || Math.abs(sticks.zoom) > 0.1 || (!glide.at && Math.abs(glide.tilt - drone.gimbal) + Math.abs(glide.off) < 0.2)) glide = null;
      }
      if (slewing) drone.slew(dt, sticks, under(t), SLEW[drone.mode]); else drone.step(dt, landing ? landing.hands(sticks) : sticks, env);
      if (flew && drone.crashed) breakUp(drone.crashed.speed);
      else if (flew && !drone.landed && !slewing && breaks && drone.kind.ceiling) tooHigh(t); else strain = 0;
      if (flew && !drone.crashed) roasts();
      if (drone.bump > 3 && drone.kind.tough) { ears.hit(Math.min(1, drone.bump / 25), 4, 1); input.rumble(120, Math.min(1, drone.bump / 20), 0.4); jolt = Math.max(jolt, Math.min(0.6, drone.bump / 40)); }
      drone.bump = 0;
      if (drone.kind.tough && wreck.brush(drone, dt) && t - rustled > 90) { rustled = t; ears.hit(0.16 + Math.min(0.3, drone.vel.length() / 90), 2, 1); input.rumble(60, 0.12, 0.35); }
      barrier();
    }
    if (drone.landed && !was) { input.rumble(120, 0.5, 0.2); say('LANDED. Push up to take off.', 'good', 4); }
    if (was && drone.falling && !drone.crashed) { input.rumble(200, 0.6, 0.6); say('NOTHING LEFT TO STAND ON', 'warn', 2.5); }
    if (!slewing) course.check(before, drone.pos, t);
    if (!drone.crashed && !slewing && !(t - trail.at(-1)?.t < 250)) { trail.push({ t, pos: drone.pos.clone(), yaw: drone.yaw, gimbal: drone.gimbal }); if (trail.length > 16) trail.shift(); }
  }
  if (vr.on) sit(dt); else if (watched) { if (watched.aim(camera, dt)) finish.forget(); } else aim(dt);
  body.heat = heat.on && !onFoot();
  body.visible = (vr.on ? seat.view !== INSIDE || Boolean(drone.crashed) : cam.view > 0) && !drone.crashed?.apart;
  const then0 = watched?.where(), kind0 = FLEET.indexOf(drone.kind); // the drone as it was then
  if (watched) body.visible = Boolean(then0?.whole && !then0.apart && then0.kind0 === kind0 && (making || watched.view !== 'drone' || then0.shown));
  else if (wreck && !busy) wreck.track(drone, camera, !drone.crashed?.apart, body.visible ? 1 : 0, kind0);
  body.follow(then0 ?? drone, t / 1000, watched ? 0 : strain);
  body.scale.setScalar(vr.on && seat.view === GIANT ? 0.11 * seat.big / drone.kind.r : 1); // a giant could not see it otherwise
  sky.dome.position.copy(camera.position);
  { const p = then0?.pos ?? drone.pos; light.uniforms.drone.value.set(p.x, p.y, p.z, busy || (watched ? !body.visible : drone.crashed?.apart) ? 0 : 1); }
  pointing();
  wreck.hold = input.squeeze;
  wreck.eye = camera.position;
  wreck.view = vr.on ? null : camera;
  wreck.dot = 2 * Math.tan(camera.fov * RAD / 2) / size.y;
  if (course) course.group.visible = course.on && !heat.on; // rings in the air have no temperature
  if (scope) scope.group.visible = scopeOn && !heat.on;
  shine(dt);
  if (play === 'rescue' && !busy && search.run) {
    if (!search.moved && Object.values(sticks).some((v) => Math.abs(v) > 0.15)) search.moved = true;
    search.tick(dt, t, { drone, above: env.ground === null ? 100 : drone.pos.y - env.ground, camera: sight(), sight: !vr.on && cam.view === 2 ? 0 : heat.on ? 75 * drone.zoom : lampOn ? 26 : 0, lamp: glow, waits: !$('lost').hidden || (vr.on && cabin.page !== null), sharp: 2 * Math.tan(camera.fov * RAD / 2) / size.y });
  }
  taste();
  if (falling() || flakes.mesh.visible) flakes.tick(dt, falling(), camera.position, drone.vel, !climate.falling && outside.rain, wreck?.wind);
  meet();
  if (!vr.on) timer.begin();
  if (!busy) {
    if (t < shaking && !watched) { wreck.loud = Math.max(wreck.loud, 0.35); if (env.ground !== null) jolt = Math.max(jolt, 0.16 * Math.min(1, 30 / (drone.pos.y - env.ground + 1))); if (t - shook > 180) { shook = t; input.rumble(190, 0.5, 0.3); } }
    const far = wreck.own.length ? wreck.middle(wreck.own.at(-1), 0.2).distanceTo(camera.position) : 60;
    ears.roar(wreck.loud, far, slowly());
    ears.fire(wreck.on ? wreck.burning : 0, far);
    ears.water(...(wreck.on ? wreck.rush(camera.position) : [0, 999]));
    wreck.wash = blows();
    wreck.tick(dt, drone, !drone.crashed && !slewing, light.uniforms.airSun.value, ray); light.update(scene, camera.position, noShadow());
    if (OPEN && t > scouted) { scouted = t + 700; const e = world.toEarth(drone.pos); world.open.at(e.lat, e.lon); wreck.scout(drone); }
    if (gala) festive(dt, air.night ?? 0);
  }
  if (world) { world.beat = vr.on ? 0.6 * vr.beat : pace.every * (pace.refresh || 8); world.batch.gentle = vr.on; world.batch.fade(); }
  if (wreck) { wreck.smoke.still = (vr.on ? 1000 / vr.beat : pace.hz) < 100; wreck.smoke.few = wreck.bits.few = vr.on; wreck.later = vr.on && vr.waits ? later : null; }
  if (landing) landing.tick(dt, { eye: camera.position, now: t / 1000, dot: wreck.dot, sun: Math.min(1, Math.max(0, sunNow.height / 8)) });
  if (world) { const murk = light.uniforms.airMurk.value; Object.assign(world.batch, heat.on ? { cover: null, sight: Infinity } : { cover: landing?.soup.cover ?? null, sight: murk > 1e-4 ? 6.5 / murk : Infinity }); } // the heat camera looks through both
  if (skies) hud.turn = skies.east;
  if (skies && !busy) look2(dt, watched);
  notice(dt, !drone.landed && !drone.crashed && !drone.auto && drone.vel.length() < 0.6 && !slewing && !replay?.on && play !== 'rescue' && document.hasFocus());
  const raid = skies && !busy && wreck?.raider();
  const paper = skies && !busy && wreck ? newsroom(dt, t / 1000) : null;
  if (!busy && wreck) dispatch(dt, t / 1000);
  if (skies) skies.extra = [...(paper ? [paper] : []), ...(raid ? [{ hex: '1a', type: 'C130', call: '', army: true, free: true, down: false, speed: RUN.speed, at: { ...world.toEarth(raid.at), way: (Math.atan2(raid.way.x, -raid.way.z) * 180 / Math.PI + 360) % 360, bank: 0, climb: raid.climb } }] : [])];
  if (skies && !busy) skies.tick(dt, { drone, earth: world.toEarth(drone.pos), agl: env.ground === null ? null : drone.pos.y - env.ground, flying: !drone.landed && !drone.crashed && !slewing && !watched, camera, size, high: vr.on ? { angle: 0.021 } : 15 * size.y / innerHeight, clear: play === 'wreck', plain: play === 'rescue' || Boolean(landing?.blind) || Boolean(gala?.on), dot: wreck.dot, night: Math.min(1, Math.max(0, (2 - sunNow.height) / 8)) });
  if (skyhigh && !busy) {
    const lock = play === 'wreck' && wreck.armed && !watched && !drone.crashed && !slewing ? skyhigh.aimed(wreck.into(ray.eye), wreck.toward(ray.dir))?.plane.id ?? null : null;
    if (lock && lock !== skies.locked && t > locks) { locks = t + 1500; ears.chime('ring'); }
    skies.locked = lock;
    const hit = skyhigh.tick(dt * slowly(), { drone: drone.crashed || slewing || watched ? null : { p: wreck.into(drone.pos), r: drone.kind.r }, clock: wreck.clock, play: play === 'wreck', hold: Boolean(watched) });
    if (hit) { ears.hit(1, 4, 3); if (!drone.kind.tough) breakUp(12); }
  }
  if (roadway && !busy) {
    const view = { pos: drone.pos, camera, pixel: wreck.dot, wide: vr.on ? 0.3 : Math.cos(Math.atan(Math.tan(camera.fov * RAD / 2) * Math.hypot(1, camera.aspect))), dark: air.night ?? 0, sea: skies.sky.sea ?? 0, calm: !wreck.hovers };
    if (watched) roadway.film(wreck.clock, view); else roadway.tick(dt * slowly(), view);
    curb.tick(t, dt, view, watched ? wreck.clock : null);
    aerials.tick(t, dt, view, watched ? wreck.clock : null);
    windows(t);
    light.glow.draw(camera.position, view.dark);
  }
  if (crash && !busy && !watched) { crash.tick(t, drone); curb.meet(t, drone); aerials.meet(t, drone); bump(); }
  heat.tick(dt);
  const rush = watched ? 0 : drone.vel.length(), streaks = busy || slewing || drone.crashed || rush < 25 ? 0 : Math.min(1, (rush - 25) / 50) * 0.011 / Math.max(dt, 0.002); // what goes by in a hundredth of a second draws a streak
  return { dt, sticks, rush, how: { heat: heat.on ? heat : null, ready: shotReady, wave: busy ? null : wreck?.pressure ?? null, hole: busy ? null : wreck?.dark ?? null, streaks, changing: world?.batch.swaps.changing, own: cam.view === 1 && !watched ? camera.position.distanceTo(drone.pos) + 3 * drone.kind.r : 0 } };
}

/** What there is to hear and to read about it. */
function tell(t, { rush, sticks }) {
  ears.wind(!busy && !replay?.on && !slewing && !drone.crashed && drone.falling ? Math.min(1, rush / 55) : 0);
  if (replay?.on) { const w = replay.where(); ears.motor(drone.kind.hum, Boolean(body.visible && w?.engines), Math.min(1.25, (w?.vel.length() ?? 0) / drone.kind.modes.S.h), 0.4, w ? camera.position.distanceTo(w.pos) : 99, replay.rate); } else ears.motor(drone.kind.hum, !busy && !drone.landed && !drone.crashed && !slewing && drone.engines, Math.min(1.25, rush / drone.kind.modes.S.h), Math.min(1, drone.acc.length() / drone.gear.accel), vr.on ? Math.max(1, camera.position.distanceTo(drone.pos) / seat.big) : cam.view === 2 ? camera.position.distanceTo(drone.pos) : 1, wreck?.slow ? 0.3 : 1 - 0.7 * (wreck?.hold ?? 0));
  if (!vr.on && !busy) pace.spent(timer.last, t, Boolean(wreck?.behind), wreck?.load ?? 0);

  if (replay?.on) { filmBar(t); broadcast(); } else if (!busy) {
    const above = warn(), next = course.target(_ring), home = { dist: Math.hypot(drone.home.x - drone.pos.x, drone.home.z - drone.pos.z), bearing: bearing(drone.home) };
    hud.thermal(heat, cam.marker);
    hud.draw(drone, { above, home, ring: next && { bearing: bearing(next) }, sticks, found: drone.gear.senses && !drone.crashed ? env.found : null, earth: world.toEarth(drone.pos), light: sunNow.label });
    const time = course.time(t), n = course.on ? course.rings.length : 0;
    const text = !n ? '' : `RING ${course.next + 1} OF ${n} · ${far(next.distanceTo(drone.pos), hud.u)}${time === null ? '' : ` · ${lap(time)}`}${course.best ? ` · BEST ${lap(course.best)}` : ''}`;
    if ($('course').textContent !== text) { $('course').textContent = text; $('course').hidden = !text; }
    const downs = Math.min(wreck.down, wreck.all), part = wreck.armed && wreck.all && downs ? downs / wreck.all : 0, fell = part ? `${downs} OF ${wreck.all} DOWN${wreck.thrown ? ` WITH ${wreck.thrown} THROW${wreck.thrown > 1 ? 'S' : ''}` : ''}` : '', cost = wreck.armed && wreck.bill.total >= 1 ? dollars(wreck.bill.total) : '';
    if (part > 0.45 && !(razed > 0.45)) aside2('house', 1800);
    razed = part;
    if ($('fell').textContent !== fell || $('cost').textContent !== cost) { $('fell').textContent = fell; $('cost').textContent = cost; $('part').textContent = part ? `${Math.round(part * 100)}%` : ''; $('partBar').style.width = `${(part * 100).toFixed(1)}%`; $('partBar').parentNode.hidden = !part; $('score').hidden = !part && !cost; }
    tip();
    airspace();
    skyList.tick(t);
    scope4(t);
    physics(t);
    desk(t);
    beams();
    lenses();
    keycaps();
    mixboard.tick(t);
    if (!$('look').hidden) { if (thumbs && t - turned > 15000) panel('look', false); else looks(); }
    if (slewing) {
      const ground = under(t), is = ground === null ? '---' : `${Math.max(0, Math.round((drone.pos.y - ground) * hud.u.height[0])).toLocaleString('en-US')} ${hud.u.height[1]}`;
      if ($('altIs').textContent !== is) $('altIs').textContent = is;
      const way = drone.want !== null && Math.abs(drone.want - drone.pos.y) > 0.5, { classList } = $('altitude');
      if (drone.want !== null && !way && classList.contains('sent')) ears.chime('there');
      classList.toggle('sent', way);
    }
  } else if (!$('curtain').hidden && !$('how').textContent) $('bar').style.width = `${Math.round((world?.tiles.loadProgress ?? 0) * 100)}%`;

  frames++;
  if (t - since > 500) {
    $('smooth').textContent = `SMOOTH · ${Math.round(frames * 1000 / (t - since))} HZ`;
    frames = 0;
    since = t;
    if ($('source').textContent !== input.source) {
      $('source').textContent = input.source;
    }
    const theirs = credits(t), own = [wreck?.on && wreck.town.homes.size && OURS, roadway?.drove && 'Traffic: roads © OpenStreetMap contributors, counts by the FHWA'].filter(Boolean).join(' · '); // on a line of its own: nobody may take it for Google's
    if ($('google').textContent !== theirs) $('google').textContent = theirs;
    if ($('ours').textContent !== own) $('ours').textContent = own;
    rcState();
  }
}

// ------------------------------------------------ watching it again

/** How fast time goes by, for the ears. */
const slowly = () => (replay?.on ? replay.rate : wreck.slow ? 0.14 : 1 - 0.86 * wreck.hold);

async function watch() {
  if (busy || making || !replay || replay.on) return;
  if (!wreck.taped) return say('Nothing to watch yet. Break something first.', '', 4);
  panel('areas', false);
  if (slewing) slew(false);
  wreck.drop();
  const slow = setTimeout(() => say('One moment, something is still being built', '', 8), 400), there = await replay.open();
  clearTimeout(slow);
  if (!there) return say('Something is still being built. Try again in a moment.', '', 4);
  jolt = 0;
  learn('replay');
  aside2('tape', 900, 240);
  document.body.classList.add('watching');
  $('film').hidden = false;
  say('', '', 0.01);
  finish.forget();
  tools();
  filmBar();
}

function unwatch() {
  if (!replay?.on) return;
  replay.close();
  document.body.classList.remove('watching');
  $('film').hidden = $('onair').hidden = true;
  finish.forget();
  before.copy(drone.pos);
  tools();
}

/** The strip of the news under a picture that SKY ONE's camera shows. c: what to draw on, x, y, w: where, u: how large 1/1080 of a picture is there. */
let ink = null, inked = '';
function onAir(c, x, y, w, u, air) {
  const theme = document.documentElement.dataset.theme ?? document.documentElement.className;
  if (inked !== theme || !ink) { inked = theme; ink = { font: getComputedStyle(document.body).fontFamily, onAlarm: '#fff', onBrand: css('--bg'), ...Object.fromEntries(['alarm', 'brand', 'text', 'bright', 'muted', 'panel', 'recess', 'border'].map((k) => [k, css(`--${k}`)])) }; }
  strip(c, x, y, w, u, air, ink);
}
/** The same on the page, over the bar of the film. */
function broadcast() {
  const page = $('onair'), air = vr.on ? null : replay.air;
  if (page.hidden === Boolean(air)) page.hidden = !air;
  if (!air) return;
  const wide = Math.round(page.clientWidth * devicePixelRatio), u = wide / 1730, high = Math.round(TALL_STRIP * u);
  if (page.width !== wide || page.height !== high) Object.assign(page, { width: wide, height: high });
  const c = page.getContext('2d');
  c.clearRect(0, 0, wide, high);
  onAir(c, 0, 0, wide, u, air);
}

/** The air where the drone is: over a fire it is hot, and rushes up. Looked at a few times a second what burns, and at every picture where the drone is. */
let burns1 = [], smelled = 0, roasted = false;
function hotAir(t) {
  if (t > smelled) { smelled = t + 250; burns1 = play === 'wreck' && wreck.on && wreck.burning ? hearths(wreck.flames()) : []; }
  if (!burns1.length) return null;
  const [x, y, z] = wreck.into(_v.copy(drone.pos)), a = above(burns1, x, y, z, wreck.wind);
  return a && { up: a.up, x: 0, z: 0, rough: a.rough * (vr.on ? 0.3 : 1), hot: a.hot }; // whoever sits in the headset does not want to be shaken
}
/** Too long in the flames, and it melts. */
function roasts() {
  const k = drone.warm / drone.feels.melts;
  if (k < 0.3) roasted = false; else if (k > 0.45 && !roasted) { roasted = true; say('TOO HOT. The propellers are getting soft.', 'warn', 2.5); input.rumble(260, 0.4, 0.6); }
  if (k < 1 || !breaks) return;
  drone.crashed = { vel: drone.vel.clone() };
  drone.warm = 0;
  into = 'IT MELTED OVER THE FIRE.';
  breakUp(4);
}
/** The swarm counts down and the fireworks go up, right in front of whoever watches, wherever that is. zero: seconds until midnight. See fireworks.js. */
function party(zero = 24) {
  const eye = vr.on ? camera.position.clone() : drone.pos.clone(), way = vr.on ? camera.getWorldDirection(new Vector3()) : new Vector3(Math.sin(drone.yaw), 0, -Math.cos(drone.yaw)), yaw = Math.atan2(way.x, -way.z), foot = eye.clone().add(_blow.set(Math.sin(yaw), 0, -Math.cos(yaw)).multiplyScalar(vr.on ? 190 : 290)); // in the headset one sees more of the sky, so it may fill more of it
  foot.y = Math.max(eye.y + 34, (world.floorAt(foot.x, foot.z) ?? eye.y - 60) + 58);
  for (let k = 0; k < 9 && world.hit(eye, _from.copy(foot).sub(eye).normalize().clone(), vr.on ? 175 : 270); k++) foot.y += 24; // over the roofs
  const c = Math.cos(yaw), s = Math.sin(yaw), ground = (x, z) => { const y = world.floorAt(foot.x + x * c - z * s, foot.z + x * s + z * c); return (y ?? foot.y - 110) - foot.y; };
  if ((air.night ?? 0) < 0.6) { before2 = true; sim.setLight('night', { quiet: true }); }
  gala.start({ foot: world.toEarth(foot), yaw, ground, zero, deep: vr.on ? 250 : 330, wind: wreck.wind });
  if (!vr.on && Math.abs(drone.gimbal) < 60) drone.gimbal = Math.max(drone.gimbal, 7);
  if (season()) setTimeout(() => radio?.moment('year', 0, /FIREWORKS/), Math.max(0, 1000 * (zero - 19)));
  $('show').setAttribute('aria-pressed', true);
}
/** Once per picture. */
function festive(dt, night) {
  if (gala.on) {
    if (busy) gala.stop(true);
    else {
      const eye = camera.position, { lat, lon, h } = gala.foot;
      gala.tick(dt * slowly(), { at: world.toWorld(lat, lon, h, _blow), eye, right: _from.setFromMatrixColumn(camera.matrixWorld, 0), pixel: wreck.dot, dark: night, ears, slow: slowly() });
      if (!drone.crashed && !drone.landed && !slewing && !replay?.on && gala.touches(drone.pos, drone.kind.r)) {
        if (drone.kind.tough) ears.hit(0.5, 3, 1); else { drone.crashed = { vel: drone.vel.clone() }; drone.vel.multiplyScalar(0.2); into = 'THAT WAS ONE OF THE 720 THAT WRITE UP HERE.'; ears.hit(0.7, 3, 1); input.rumble(320, 1, 0.8); jolt = 1; breakUp(8); }
      }
    }
    if (!gala.on) lightsOn();
  }
  gala.glare();
}
/** It is over. The night stays: whoever sits in the dark does not want the sun in their face all at once. */
function lightsOn() { $('show').setAttribute('aria-pressed', false); if (before2 && shown === 'night' && !busy) say(vr.on ? 'LIGHT, IN THE MENU, BRINGS THE DAY BACK' : 'N BRINGS THE DAY BACK', '', 6); before2 = false; }
/** At midnight on New Year's Eve it starts by itself, and before that somebody says how. */
setInterval(() => {
  const now = new Date(), left = new Date(now.getFullYear(), 11, 31, 23, 59, 60) - now;
  if (busy || !gala || gala.on || replay?.on || play === 'rescue' || document.hidden) return;
  if (left > 0 && left < 26000 && !partied) { partied = true; party(left / 1000); } else if (!invited && season(now) && performance.now() > 45000 && !drone.crashed) { invited = true; say(`HAPPY ${newYear(now)}! ${vr.on ? 'Y, FIREWORKS' : 'F3'} STARTS THE SHOW`, 'good', 9); }
}, 1000);

/** Blasts on their way to the drone: as fast as the sound. */
const waves = [], _blow = new Vector3(), _from = new Vector3();
function shoves(t) {
  for (const w of waves.splice(0)) {
    if (t < w.due) { waves.push(w); continue; }
    if (drone.crashed || drone.landed || slewing || busy) continue;
    const far = Math.max(1, w.at.distanceTo(drone.pos)), way = _blow.copy(drone.pos).sub(w.at).divideScalar(far), b = blast(w.reach, far, w.gas);
    if (far > 8 && world.hit(_from.copy(w.at).addScaledVector(way, 3), way, far - 6)) { b.p *= 0.35; b.q *= 0.2; } // there is a house in between
    if (b.p > TORN && breaks && !drone.kind.tough) { drone.vel.addScaledVector(way, 20); drone.crashed = { vel: drone.vel.clone() }; into = 'TORN APART BY THE BLAST.'; jolt = 1; input.rumble(500, 1, 1); breakUp(12); continue; }
    const v = shoved(drone.kind.id, b);
    if (v > 0.12) { drone.kick(way.multiplyScalar(v)); input.rumble(200, Math.min(1, 0.15 + v / 7), Math.min(1, v / 5)); }
  }
}

/** What the propellers push down right now, for the smoke below, see wash.js. */
function blows() {
  const d = replay?.on ? replay.where() : drone, w = d && !d.landed && !d.crashed && (!replay?.on || (d.engines && d.shown)) ? wash({ ...d, kind: d.kind, vel: d.vel, acc: d.acc, power: d.power ?? 1 }) : null;
  return w && { ...w, at: d.pos };
}

const clockOf = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
let reeled = '', dragged = false, shone = null;
/** What the bar under the film says. */
function filmBar(t = 0) {
  const { playing, over, view, speed, tape, n, s, long, starring } = replay;
  if (starring && starring !== shone) say(`${starring.name}: ${Math.round(starring.far * hud.u.height[0])} ${hud.u.height[1]} AT ${Math.round(starring.fast * hud.u.speed[0])} ${hud.u.speed[1]}`, '', replay.view === 'star' ? 6 : Math.max(2.5, replay.left));
  shone = starring;
  const part = long ? Math.round(1000 * s / long) : 0, key = [playing, over, view, speed, n, tape.takes.length, part >> (t ? 1 : 0), clockOf(s)].join();
  if (key === reeled) return;
  reeled = key;
  const name = tape.takes[n]?.name || 'IT BEGAN', put = (id, text) => { if ($(id).textContent !== text) $(id).textContent = text; };
  put('takeName', tape.takes.length > 1 ? `${name} · ${n + 1} OF ${tape.takes.length}` : name);
  put('playing', playing ? 'PAUSE' : over ? 'ONCE MORE' : 'PLAY');
  put('angling', view === 'star' ? `FOLLOW ${replay.facts.star.name}` : ANGLES[view]);
  put('gearing', speed === null ? 'SPEED AUTO' : speed === 1 ? 'FULL SPEED' : `SPEED ${speed * 100}%`);
  put('reelTime', `${clockOf(s)} / ${clockOf(long)}`);
  if (!dragged) $('reel').value = part;
  keycaps();
}
$('reel').oninput = () => { dragged = true; replay.playing = false; replay.seek($('reel').value / 1000); filmBar(); };
$('reel').onchange = () => { dragged = false; $('reel').blur(); };
$('skyFrom').onchange = (e) => { skies.turn('from', e.target.value); e.target.blur(); skyList.draw(); };
$('skyBusy').onchange = (e) => { skies.turn('busy', e.target.value); e.target.blur(); skyList.draw(); };

const breath = new MessageChannel(), waiting = [];
breath.port1.onmessage = () => waiting.shift()?.();
const pause = () => new Promise((ok) => { waiting.push(ok); breath.port2.postMessage(0); }); // lets the page do something else, also when nobody looks at it
const OURS = `What breaks is our own${OPEN ? '' : ", not Google's"}: © OpenStreetMap contributors, FEMA, USGS, USDA, EPA, NYS ITS`;

/** A clip of what was just watched, to keep: 1920 x 1080, 60 pictures a second, drawn one by one. Who made the world stands in it, Google wants that. */
async function clip([width, height] = [1920, 1080]) {
  if (!replay?.on || making || vr.on) return;
  if (!able()) return say('This browser cannot make videos. Chrome or Edge can.', 'warn', 6);
  making = { stop: false };
  $('made').textContent = '0%';
  $('madeBar').style.width = '0%';
  $('making').hidden = false;
  await replay.ready;
  if (making.stop || !replay.on) { making = null; $('making').hidden = true; return; }
  const film = replay.wanted, page = document.createElement('canvas'), c = Object.assign(page, { width, height }).getContext('2d', { alpha: false }), fine = strong ? 2 : 1, name = `drone-sim-${(replay.take.name || 'wreck').toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${new Date().toLocaleString('sv').replace(/[^0-9]+/g, '-')}.mp4`, began = performance.now();
  cancelAnimationFrame(loop);
  loop = 0;
  let clock = last, sounds = false, blob = null;
  const step = (ms) => { clock += ms; return onward(clock); }, see = (now) => draw(camera, now.how);
  try {
    renderer.setPixelRatio(1);
    renderer.setSize(width * fine, height * fine, false);
    renderer.getDrawingBufferSize(size);
    camera.aspect = width / height;
    replay.make(film);
    c.imageSmoothingQuality = 'high';
    ears.record(film.long, RATE);
    sounds = true;
    blob = await make({ width, height, long: film.long, told: (part) => { const text = `${Math.round(100 * part)}%`; if ($('made').textContent !== text) { $('made').textContent = text; $('madeBar').style.width = text; } return !making.stop; },
      paint: async (i, s) => {
        replay.s = s;
        ears.at = s;
        let now = step(1000 / FPS);
        if (replay.cut) { // another camera: what it sees of Google's world has to be there first
          finish.forget();
          for (const t0 = performance.now(); performance.now() - t0 < 4000 && !making.stop;) { see(now); await new Promise((ok) => setTimeout(ok, 30)); now = step(0.01); if (performance.now() - t0 > 350 && world.tiles.loadProgress >= 1) break; }
        }
        see(now);
        ears.roar(wreck.loud, 0.6 * camera.position.distanceTo(wreck.spot(replay.facts.spot, _v)), slowly());
        c.drawImage(canvas, 0, 0, width, height);
        const lines = OPEN ? [credits(clock)] : [credits(clock), `${wreck.town.homes.size ? `${OURS} · ` : ''}For promotional purposes only`], high = Math.round(height / 60), logo = OPEN ? null : $('credit').querySelector('img'), wide = logo ? 5.6 * high : -0.6 * high, u = height / 1080, { air } = replay; // Google wants its logo there, a good fifth taller than the letters
        if (air) onAir(c, 0.05 * width, height - lines.length * high * 1.45 - (TALL_STRIP + 14) * u, 0.9 * width, u, air);
        c.font = `600 ${high}px system-ui, sans-serif`;
        c.textBaseline = 'middle';
        lines.forEach((text, k) => { const y = height - (lines.length - k) * high * 1.45, x = 0.7 * high + (k ? 0 : wide + 0.6 * high); c.fillStyle = 'rgba(0,0,0,.5)'; c.fillRect(0, y, x + c.measureText(text).width + 0.7 * high, high * 1.45); c.fillStyle = '#fff'; c.fillText(text, x, y + high * 0.74); if (!k && logo) c.drawImage(logo, 0.7 * high, y + 0.12 * high, wide, wide * 22 / 105); });
        if (i % 4 === 0) await pause();
        return page;
      }, sound: () => { sounds = false; return ears.recorded(); } });
  } catch (err) { say(`No clip: ${err.message}`, 'bad', 8); }
  if (sounds) ears.recorded(false);
  replay.make(null);
  making = null;
  last = performance.now();
  $('making').hidden = true;
  resize();
  finish.forget();
  loop ||= requestAnimationFrame(frame);
  if (!blob) return;
  const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(blob), download: name });
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 60000);
  say(`CLIP SAVED TO YOUR DOWNLOADS: ${Math.round(film.long)} SECONDS, ${Math.round(blob.size / 1e6)} MB`, 'good', 8);
  sim.clip = { name, size: blob.size, long: film.long, took: performance.now() - began };
}

// ------------------------------------------------ in the headset

const seat = new Seat(), pointer = new PerspectiveCamera(40, 1.5, 0.1, 1000), spot = new Vector3(), STORE = 'drone_calm';
const vr = new Vr(renderer, finish.exact, { picture: both, ended: takenOff, shown: (on) => { ears.hush(!on); if (!on) awake.rest(); }, straight: () => seat.straighten(vr.head.p, vr.head.q) });
if (!strong) vr.most = 8.2e6;
const paint = () => { const c = css('--second'); spot.set(...[1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16) / 255)); cabin?.colors(css); }; // the colors of the page, there, too
const own = new PerspectiveCamera(50, 16 / 9, 0.1, 45000); // the drone's camera, when one stands on the ground with its picture in the hands
let film = null, live = null, reel = 0;
const wishes = new Wishes();
/** How one likes to see it: everything goes where it counts. */
function wish() {
  const small = wishes.get('size');
  vr.depth = seat.view === BEHIND ? Math.min(2, wishes.get('depth')) : wishes.get('depth'); // right behind a drone the eyes could not follow more than that
  if (seat.small !== small) { seat.small = small; seat.sit(seat.view); }
  if (cabin) cabin.wants = { screen: wishes.get('screen'), labels: wishes.get('labels') };
  vr.fixed = wishes.get('sharp') < 0 ? null : wishes.get('sharp');
}
const clear = light.uniforms.airLoss.value.clone(); // what the air takes away on a clear day
/** The picture as somebody likes it, on the screen and in the headset. */
function taste() { if (curb) { curb.on = wishes.get('street') > 0; curb.far = wishes.get('street') * (strong ? 1 : 0.6); } light.uniforms.airLoss.value.copy(clear).multiplyScalar(wishes.get('haze')); TASTE.value.set(wishes.get('bright'), wishes.get('color')); }
const tasted = PICTURE.map((k) => ({ name: WISHES[k].name, get value() { return wishes.said(k); }, step: (by) => wishes.step(k, by), back: () => wishes.reset([k]) })); // for the window on the screen
let cabin = null, blink = 0, sideways = 0, calm = localStorage.getItem(STORE) !== 'off', hurried = null, cut = null; // blink: 1 right after a jump to another seat, sideways: how dark it gets to the sides in a turn, cut: the seat it was dark for

/** The headset hangs on another graphics card than the page: once more, over there. */
function other() { if (second) curtain('NO PICTURE FOR THE HEADSET', 'It hangs on a graphics card the browser does not get along with. Reload the page.'); else { sessionStorage.setItem(AGAIN, 'new'); location.reload(); } }

/** Chrome keeps the driver of the headset in a sandbox, and the one of Virtual Desktop does not work in there (Chrome 159, Virtual Desktop 1.34). Whoever presses twice gets a window of its own, only for this, without the sandbox. */
const APART = 'drone_vr_apart'; // it was needed here before, so the next time once is enough
let knock = 0;
async function apart() {
  if (performance.now() > knock && !localStorage.getItem(APART)) { knock = performance.now() + 45000; return say("NO HEADSET. Put it on and connect it to this computer. Is it on Virtual Desktop? Its driver gets stuck in Chrome's sandbox. Press VR again, and a window without one opens, only for Drone Sim.", 'warn', 30); }
  knock = 0;
  try { const r = await fetch('api/vr', { method: 'POST', headers: { 'X-Drone-Sim': '1' }, body: JSON.stringify({ open: OPEN }) }); if (!r.ok) throw new Error((await r.json()).error); localStorage.setItem(APART, 'yes'); say('A WINDOW FOR VR OPENS. PRESS VR IN THERE. YOU CAN CLOSE THIS ONE.', 'good', 0); } catch (err) { say(err.message, 'warn', 12); }
}

/** The button on the page. The browser only lets one in right after a click. When the headset hangs on another graphics card than the page, the browser starts its graphics over on that one, and all pictures
 *  are gone: then the page loads once more, right there from the beginning, and VR has to be pressed again. */
async function putOn() {
  const start = vr.start();
  $('vrOn').blur();
  say('STARTING THE HEADSET. IF THE BROWSER ASKS: ALLOW.', '', 0);
  try { await start; } catch (err) { if (vr.asking) other(); else if (err.none && !location.search.includes('vr')) await apart(); else say(err.message, 'warn', 12); return; }
  byHand(true);
  inHand(true);
  wreck.byHand(true);
  cabin ??= new Cabin(vr);
  paint();
  ready = due = null;
  Object.assign(vr.pad, { rumble: (ms, hard) => vr.rumble(ms, hard) });
  input.headset = vr.pad;
  panel('areas', false);
  slew(false);
  drone.zoom = 1;
  glide = null;
  finish.forget();
  seat.sit(seat.view);
  $('vrOn').setAttribute('aria-pressed', true);
  document.body.classList.add('worn');
  say('LEFT STICK: UP, DOWN, TURN. RIGHT STICK: FLY. Y: MENU.', '', 9);
}

function takenOff() {
  drone.hurry = false;
  if (hurried) { mode(hurried); hurried = null; }
  byHand(false);
  inHand(false);
  wreck?.byHand(false);
  ready = due = null;
  Object.assign(finish, { size: null });
  input.headset = wreck.tall = null;
  body.scale.setScalar(1);
  cabin?.open(null);
  if (world) world.also = null;
  lens(heat.on);
  ears.hush(false);
  chase.set(0, 0, 0);
  resize();
  finish.forget();
  pace.anew();
  $('vrOn').setAttribute('aria-pressed', false);
  document.body.classList.remove('worn');
  loop ||= requestAnimationFrame(frame);
  say('BACK ON THE SCREEN', '', 2);
}

const onFoot = () => vr.on && seat.view === GROUND, sight = () => (!vr.on ? camera : onFoot() ? own : pointer); // what looks for the animals
const flying = () => (hangar?.now ? hangar.now.replace(/\.glb$/i, '') : drone.kind.name), armed = () => $('mass').textContent;
/** The ground under a spot: right under the drone that is known already. */
const floor = (p) => (seat.view === BEHIND && !drone.crashed ? env.ground : ((seat.view === GROUND ? null : world.hit(_eye.copy(p).setY(p.y + 0.5), DOWN, 4000)) ?? world.hit(_eye.copy(p).setY(p.y + 3000), DOWN, 9000))?.y ?? null);
const wayBack = (from, way, most) => (drone.kind.tough || slewing || !world ? most : world.cast(from, way, most)?.distance ?? most);

/** Where one sits. */
function sit(dt) {
  glide = null;
  drone.agile = 1;
  if (jolt > 0.05 && last - shook > 90) { shook = last; vr.rumble(90, jolt); } // the hands shake, never the picture
  jolt *= Math.exp(-dt / 0.35);
  wish();
  seat.follow(dt, drone, { far: cam.far * drone.kind.far * wishes.get('far'), high: wishes.get('high'), ground: floor, free: wayBack });
  if (cut !== seat.view || blink > 1) { cut = seat.view; blink = 1; }
  eyes();
}
/** Where the eyes are, right now. */
function eyes() {
  vr.sit(seat, camera, size);
  finish.size = vr.size;
  wreck.tall = finish.size.y;
}

/** With the picture in the hands the triggers tilt the camera, like the dial of the real one. */
const tilting = () => onFoot() && play !== 'wreck' && !menu();

/** What the fingers hold goes to input.js with the sticks, before those are read, or it would be one picture late. */
function squeezes() {
  const { left, right } = vr.hands, tilts = tilting(), b = vr.pad.buttons;
  b[4].pressed = play === 'wreck' && left.held.has('trigger'); // slow motion
  b[6].value = tilts ? left.pull : 0;
  b[7].value = tilts ? right.pull : 0;
}

/** What the buttons of the two controllers do. The sticks go the way of all the others, through input.js. */
function press() {
  const { left, right } = vr.hands, l = left.went, r = right.went, tilts = tilting();
  const flies = !busy && !cabin.page && !replay?.on && !drone.crashed && seat.view < GROUND, slow = flies && left.held.has('grip') && !stands(), fast = flies && right.held.has('grip');
  drone.hurry = fast && !slow; // the right grip: more than there is
  const held = grip(slow && play !== 'rescue', fast, drone.mode, hurried); // the left one: slow and exact. Whichever is still held counts, in whatever order they were pressed
  hurried = held.kept;
  if (held.mode !== drone.mode) mode(held.mode);
  if (l.has('high')) return cabin.open(cabin.page ? null : 'main');
  if (cabin.page) {
    if (r.has('high')) return cabin.open(cabin.page === 'main' ? null : 'main');
    const pulls = right.held.has('trigger') || right.held.has('low'), pulled = r.has('trigger') || r.has('low');
    if (!pulls) cabin.knob = null; // only the knob one has taken moves, and not the one that is there when a page opens
    if (cabin.chosen?.slide) { if (pulled) cabin.knob = cabin.chosen.name; if (pulls && cabin.knob === cabin.chosen.name) cabin.chosen.slide(cabin.along); } else if (pulled && cabin.chosen) { vr.rumble(25, 0.5, 'right'); cabin.tap(); cabin.chosen.act(); }
    return;
  }
  if (busy) return;
  if (l.has('low')) move();
  if (r.has('stick')) { seat.straighten(vr.head.p, vr.head.q); blink = 2; }
  if (r.has('grip')) {
    if (seat.view >= GROUND) { const p = world.hit(ray.eye, ray.dir, 2500 * Math.sqrt(seat.big)); if (p) { seat.stand(p); blink = 2; } } else { if (hurried === 'S' && !slow) say('FASTER', 'good', 0.9); vr.rumble(40, 0.6, 'right'); }
  }
  if (l.has('grip') && slow && play !== 'rescue') vr.rumble(25, 0.3, 'left');
  if (replay?.on) { if (r.has('low')) actions.play(); if (r.has('high')) actions.replay(); if (r.has('trigger')) actions.takeNext(); if (l.has('grip')) actions.rewind(); return; }
  if (drone.crashed) { if (r.has('trigger') || r.has('low')) actions.reset(); return; }
  if (l.has('stick')) actions.land();
  if (play === 'rescue') { if (r.has(tilts ? 'low' : 'trigger')) actions.shutter(); if (tilts ? l.has('grip') : r.has('low')) actions.lamp(); if (r.has('high')) actions.eye(); return; }
  if (l.has('grip') && stands()) actions.again();
  if (r.has('trigger') && !tilts && play === 'wreck') { if (wreck.picking && !wreck.building) actions.build(); else actions.throw(); } // while the weapons are safe it does nothing at all: whoever takes a picture of this with the headset pulls it, too
  const now = performance.now();
  if (r.has('low')) pressed = now; else if (pressed && !right.held.has('low')) { pressed = 0; actions.a(); }
  if (pressed && now - pressed > 700) { pressed = 0; arm(); }
  if (r.has('high')) { if (play !== 'wreck') another(1); else if (wreck.picking) actions.kind(); else actions.heavier(); }
}
let pressed = 0; // since when A is down
const stands = () => play === 'wreck' && wreck.any, menu = () => cabin?.page != null, move = () => { seat.sit((seat.view + 1) % SEATS.length); say(SEATS[seat.view], '', 1.5); };
const another = (by) => hangar.fly(null, FLEET[(FLEET.indexOf(drone.kind) + by + FLEET.length) % FLEET.length]);
const then = (f) => () => { cabin.open(null); f(); }, go2 = (page) => () => cabin.open(page), BACK = { name: 'BACK', act: go2('main') };

let real = 'lol';
/** The real sky, a made-up one, none. */
const nextSky = () => { const { planes, from } = skies.set; if (!planes) { skies.turn('planes', true); skies.turn('from', real); } else if (from !== 'sim') { real = from; skies.turn('from', 'sim'); } else skies.turn('planes', false); skyList.draw(); };

let typed = '';
/** Off to what was typed. */
async function seek() { const q = typed.trim(); say(`LOOKING FOR ${q}`, '', 8); const no = await areas.find(q); if (no) say(no, 'warn', 9); else typed = ''; }

/** What is in the menu. */
const pages = {
  main: () => ({ title: 'DRONE SIM', items: [
    { name: 'JUST FLY', value: 'WEAPONS SAFE', on: play === 'free', act: then(() => { if (play === 'wreck') arm(); else sim.setPlay('free'); }) }, { name: 'WRECK', value: 'WEAPONS HOT', on: play === 'wreck', act: then(() => { if (play !== 'wreck' && play !== 'rescue') arm(); else sim.setPlay('wreck'); }) }, { name: 'ANIMAL RESCUE', on: play === 'rescue', act: go2('rescue') }, { name: 'RINGS', on: play === 'rings', act: then(() => sim.setPlay('rings')) },
    { name: 'DRONE', value: flying(), act: go2('drones') }, { name: 'PLACE', value: area?.name ?? '', act: go2('places') }, { name: 'YOU ARE', value: SEATS[seat.view], act: move }, { name: 'LIGHT', value: sunNow.label, act: actions.light },
    { name: 'WEAPONS', value: armed(), off: play !== 'wreck', act: go2('arms') }, { name: 'BUILD', value: nameOf(wreck.kind), off: play !== 'wreck', act: then(() => { wreck.pick(0); tools(); }) }, { name: replay?.on ? 'END THE REPLAY' : 'WATCH IT AGAIN', on: Boolean(replay?.on), off: !wreck.taped, act: then(actions.replay) }, { name: 'CLEAR IT AWAY', off: play !== 'wreck' || !wreck.any, act: then(actions.clear) },
    ...(season() ? [{ name: 'FIREWORKS', value: gala.on ? 'ENOUGH' : `HAPPY ${newYear()}`, on: gala.on, act: then(actions.show) }] : []), { name: 'DARES', value: `${dares.count} OF ${DARES.length} DONE`, act: go2('dares') }, { name: 'ENGINES', value: drone.engines ? 'RUNNING' : 'OFF', act: then(actions.engines) }, { name: agl(HIGH), off: play === 'rescue', act: then(actions.high) }, { name: 'COME HOME', act: then(actions.home) },
    { name: 'SOUND', value: ears.on ? ears.mixer.usual ? 'HOW LOUD IS WHAT' : 'YOUR OWN MIX' : 'OFF', act: go2('sound') }, { name: 'ATC RADIO', value: LISTEN[skies.set.listen], act: actions.listen }, { name: 'PLANES', value: !skies.set.planes ? 'NONE' : skies.set.from === 'sim' ? 'SIMULATED' : 'THE REAL SKY', act: nextSky }, { name: 'TAGS ON YOUR HANDS', value: wishes.tags ? 'WHEN YOU LOOK' : 'OFF', act: () => wishes.untag() },
    { name: 'START OVER', value: 'EVERYTHING IS BACK', act: then(actions.over) }, { name: 'BACK TO THE START', act: then(actions.reset) }, { name: 'VIEW', value: 'PICTURE, HAZE, SIZE, 3D', act: go2('view') }, { name: 'SKY', value: 'PLANES, RADAR, LANDING', act: go2('sky') }, 
    { name: 'EVERYTHING EXPLODES', value: wreck.hot ? 'YES' : 'ONLY BOMBS', off: play !== 'wreck', act: actions.hot }, { name: 'SLOW MOTION', value: wreck.slow ? 'ON' : 'OFF', off: play !== 'wreck', act: actions.slow }, { name: `COMES APART OVER ${Math.round(TOO_HIGH * hud.u.height[0]).toLocaleString('en-US')} ${hud.u.height[1]}`, value: breaks ? 'YES' : 'NO', act: actions.breaks }, { name: 'LEAVE VR', act: () => vr.stop() },
  ] }),
  view: () => ({ title: 'VIEW', items: [
    ...Object.entries(WISHES).map(([k, { name }]) => ({ name, value: wishes.said(k), act: () => wishes.next(k) })), { name: 'DARK SIDES IN TURNS', value: calm ? 'ON' : 'OFF', act: () => { calm = !calm; localStorage.setItem(STORE, calm ? 'on' : 'off'); } }, { name: 'YOU ARE', value: SEATS[seat.view], act: move },
    { name: 'HEAD-UP DISPLAY', value: NAMES[glass.mode], act: actions.glass }, { name: 'NEWTON\'S PAGE', value: paged ? 'ON YOUR RIGHT' : 'OFF', act: actions.newton }, { name: 'UNITS', value: hud.name, act: actions.units }, { name: 'AS IT WAS', off: wishes.usual, act: () => wishes.reset() }, BACK, { name: $('credit').textContent, small: true, field: true, off: true, wide: 4 },
  ] }),
  sound: () => ({ title: 'HOW LOUD IS WHAT', items: [
    ...Object.entries(KNOBS).map(([k, [name]]) => ({ name, value: ears.mixer.said(k), level: ears.mixer.get(k) / LOUDEST, wide: 2, off: !ears.on, act: () => {}, slide: (at) => ears.mixer.set(k, Math.round(at * LOUDEST * 20) / 20) })),
    { name: 'SOUND', value: ears.on ? 'ON' : 'OFF', act: actions.sound }, { name: 'ATC RADIO', value: LISTEN[skies.set.listen], act: actions.listen }, { name: 'AS IT WAS', off: ears.mixer.usual, act: () => ears.mixer.reset() }, BACK,
  ] }),
  sky: () => ({ title: 'SKY', items: [
    { name: 'PLANES', value: skies.set.planes ? 'ON' : 'OFF', act: actions.traffic }, { name: 'WHERE THEY ARE FROM', value: skies.set.from === 'sim' ? 'SIMULATED' : skies.invents ? 'SIMULATED FOR NOW' : 'THE REAL SKY', off: !skies.set.planes, act: () => skies.turn('from', skies.set.from === 'sim' ? 'lol' : 'sim') }, { name: 'ATC RADIO', value: LISTEN[skies.set.listen], act: actions.listen }, { name: 'LABELS', value: { radar: 'LIKE ON RADAR', plain: 'IN PLAIN WORDS', off: 'OFF' }[skies.set.tags], act: actions.tags }, { name: 'AIRSPACE', value: skies.set.space ? 'ON' : 'OFF', act: actions.airspace },
    { name: 'DRONE GRID', value: skies.set.grid ? 'ON' : 'OFF', act: actions.grid }, { name: 'A CONTROLLER WATCHES', value: skies.set.watch ? 'YES' : 'NO', act: actions.watched }, { name: 'RADAR', value: scoped ? 'ON YOUR LEFT' : 'OFF', act: actions.radar }, { name: 'RADAR SHOWS', value: `${radar.range} MILES`, off: !scoped, act: () => { if (radar.range === 40) radar.zoom(-9); else radar.zoom(1); } }, { name: 'STORMS ON IT', value: radar.wx ? 'AS THEY ARE NOW' : 'OFF', off: !scoped, act: actions.wx }, { name: 'CHART UNDER IT', value: { vfr: 'VFR', ifr: 'IFR LOW' }[radar.chart] ?? 'NONE', off: !scoped, act: () => radar.under({ vfr: 'ifr', ifr: 'ifr' }[radar.chart] ?? 'vfr') },
    { name: 'TRAFFIC', value: { off: 'NONE', clock: 'AS MUCH AS THERE IS', rush: 'RUSH HOUR' }[roadway.mode], act: actions.roadNext }, { name: 'THE ROAD\'S PAGE', value: desked ? 'ON YOUR RIGHT' : 'OFF', act: actions.road },
    { name: 'FIREWORKS', value: gala.on ? 'ENOUGH' : season() ? `HAPPY ${newYear()}` : 'START THE SHOW', on: gala.on, act: then(actions.show) }, { name: 'SNOW', value: !climate.snow ? 'NONE' : climate.falling ? 'FALLING' : 'ON THE GROUND', act: actions.winter },
    { name: 'LAND ON THE NEEDLES', value: landing.on ? 'ONCE MORE' : (([e]) => (e ? `${e.field.id} ${e.name}` : 'NO RUNWAY HERE'))(landing.choices(world.toEarth(drone.pos))), act: then(actions.approach) }, { name: 'LOW CLOUDS', value: landing.clouds ? 'DOWN TO 200 FT' : 'NONE', act: actions.lowClouds }, { name: 'AUTOLAND', value: landing.auto ? 'IT FLIES' : 'YOU FLY', act: actions.autoland }, BACK,
  ] }),
  drones: () => ({ title: 'DRONES', items: [...FLEET.map((k) => ({ name: k.name, value: quick(k.modes.S.h, k.modes.S.surge), on: !hangar.now && drone.kind === k, act: then(() => hangar.fly(null, k)) })), ...hangar.list.slice(0, 11).map((x) => ({ name: x.file.replace(/\.glb$/i, ''), on: hangar.now === x.file, act: then(() => hangar.fly(x)) })), BACK] }),
  arms: () => ({ title: 'WEAPONS', items: [...ARMS.map((a) => ({ name: loadOf(a), value: wreck.arm === a ? 'READY' : '', on: wreck.arm === a, tell: tellOf(a), act: then(() => { wreck.arm = a; tools(); }) })), BACK,
    { name: cabin.chosen?.tell ?? 'Point at one to read what it does.', field: true, empty: !cabin.chosen?.tell, off: true, wide: 4 }] }),
  dares: () => ({ title: `DARES, ${dares.count} OF ${DARES.length} DONE`, items: [...dares.rows().map((r) => ({ name: r.name, value: r.done ? 'DONE' : r.best || 'NOT YET', on: r.done, tell: r.say, act: then(() => { if (play !== 'wreck') sim.setPlay('wreck'); say(r.say, '', 9); }) })), { name: 'WEAPONS', value: armed(), off: play !== 'wreck', act: go2('arms') }, BACK,
    { name: cabin.chosen?.tell ?? 'One round goes from the first throw until everything stands up again.', field: true, empty: !cabin.chosen?.tell, off: true, wide: 4 }] }),
  places: () => ({ title: 'PLACES', items: [{ name: 'SAVE THIS SPOT', value: busy ? '' : sim.called(sim.start()), off: busy, act: actions.mark }, { name: 'GO TO AN ADDRESS', value: 'TYPE IT', act: go2('type') }, ...areas.list.slice(0, 25).map((a) => ({ name: a.name, on: a.id === area?.id, act: then(() => go(a)) })), BACK] }),
  type: () => ({ title: 'WHERE TO?', across: 10, items: [{ name: typed ? `${typed}_` : 'An address, a town, an airport', field: true, empty: !typed, off: true, wide: 10 }, ...[...'1234567890QWERTYUIOPASDFGHJKL,ZXCVBNM.-\''].map((k) => ({ name: k, act: () => { if (typed.length < 80) typed += k; } })),
    { name: 'BACK', wide: 2, act: go2('places') }, { name: 'SPACE', wide: 4, act: () => { if (typed && !typed.endsWith(' ')) typed += ' '; } }, { name: 'DELETE', wide: 2, off: !typed, act: () => { typed = typed.slice(0, -1); } }, { name: 'GO', wide: 2, on: Boolean(typed.trim()), off: !typed.trim(), act: then(seek) }] }),
  rescue: () => ({ title: 'WHO IS LOST?', items: [...MISSIONS.map((m) => ({ name: m.name, value: search.best[m.id] ? lap(search.best[m.id]) : 'MISSING', on: play === 'rescue' && search.mission === m, act: then(() => search.fly(m)) })), { name: 'END THE SEARCH', off: play !== 'rescue', act: then(actions.quit) }, BACK] }),
};

/** What the buttons do, for the labels next to them. */
function labels() {
  if (cabin.page) return { left: [['Y', 'closes this']], right: [['TRIGGER', 'takes it'], ['B', 'goes back']] };
  const walk = seat.view >= GROUND, seatNext = SEATS[(seat.view + 1) % SEATS.length].toLowerCase(), left = [['STICK', 'up, down, turn'], ['X', `sit ${seatNext}`], ['Y', 'menu']], grip = ['GRIP', walk ? 'go there' : 'faster'], still = walk ? [] : [['GRIP', 'slow, exact']];
  if (replay?.on) return { left: [['TRIGGER', 'slower'], ['GRIP', 'from the beginning'], ['X', `sit ${seatNext}`], ['Y', 'menu']], right: [['A', replay.playing ? 'pause' : 'play'], ['B', 'ends the replay'], ['TRIGGER', 'next throw'], ...(walk ? [['GRIP', 'go there']] : [])] };
  if (drone.crashed) return { left, right: [['TRIGGER', 'next drone']] };
  if (onFoot() && play !== 'wreck') return { left: [...left, ['TRIGGER', 'camera down'], ...(play === 'rescue' ? [['GRIP', 'lamp']] : [])], right: [['STICK', 'flies'], ['TRIGGER', 'camera up'], ...(play === 'rescue' ? [['A', 'is that the one?'], ['B', heat.on ? 'normal camera' : 'heat camera']] : [['HOLD A', 'arms the weapons'], ['B', 'next drone']]), grip] };
  if (play === 'rescue') return { left, right: [['STICK', 'flies'], ['TRIGGER', 'found it'], ['A', 'lamp'], ['B', heat.on ? 'normal camera' : 'heat camera'], grip] };
  if (play !== 'wreck') return { left: [...left, ...still], right: [['STICK', 'flies'], ['HOLD A', 'arms the weapons'], ['B', 'next drone'], grip] };
  return { left: [...left, ['TRIGGER', 'slow motion'], ...(stands() ? [['GRIP', 'stand it up']] : still)], right: [['STICK', 'flies'], ['TRIGGER', wreck.picking ? 'puts it there' : $('throwing').textContent.toLowerCase()], ['A', wreck.picking ? 'puts it there' : 'build'], ['HOLD A', 'weapons safe'], ['B', wreck.picking ? 'something else' : `now ${armed()}`], grip] };
}

/** What the drone's own camera sees, thirty times a second, as long as one stands on the ground and looks at the screen in the hands. The heat camera is only in there. */
function filming(how) {
  const on = onFoot() && !busy && !drone.crashed?.apart;
  if (world) world.also = on ? own : null;
  if (!on) { if (cabin) cabin.live = null; return; }
  if (!film) {
    film = new Finish(renderer, light);
    film.size = { x: 960, y: 540 };
    live = new WebGLRenderTarget(960, 540, { colorSpace: SRGBColorSpace, generateMipmaps: true, minFilter: LinearMipmapLinearFilter, depthBuffer: false });
    live.isXRRenderTarget = true; // its colors are ready for the eye, like those of a screen
  }
  own.position.copy(drone.pos).addScaledVector(forward(drone.yaw, _v), 0.09);
  own.rotation.set(drone.gimbal * RAD, -drone.yaw, 0, 'YXZ');
  own.fov = 2 * Math.atan(WIDE / own.aspect / drone.zoom) / RAD;
  own.updateProjectionMatrix();
  own.updateMatrixWorld();
  if (cabin.live && (cabin.looked < 0.02 || reel++ % 3)) return;
  const was = body.visible, { heatOn } = light.uniforms, hot = heatOn.value;
  body.visible = false;
  heatOn.value = heat.on ? 1 : 0;
  film.draw(scene, own, wreck?.smoke, wreck?.zone, { ...how, heat: heat.on ? heat : null, ready: null, streaks: 0, own: 0, to: live, second: true, measure: true });
  body.visible = was;
  heatOn.value = hot; // the eyes see no heat
  cabin.live = live.texture;
}

/** Both eyes, and what is laid over them. */
function show(dt, how) {
  eyes();
  sky.dome.position.copy(camera.position);
  pointing();
  const menu = cabin.page !== null, text = (id) => $(id).textContent, part = Math.round((world?.tiles.loadProgress ?? 0) * 100);
  blink = Math.max(busy ? 1 : 0, Math.min(1, blink) * Math.exp(-dt / 0.09));
  if (blink < 0.004) blink = 0;
  sideways += ((calm && seat.view <= INSIDE && !drone.crashed ? Math.min(1, Math.max(0, Math.abs(drone.yawRate) - 0.25) / 0.9) * 0.9 : 0) - sideways) * (1 - Math.exp(-dt / 0.15));
  const now = {
    dt, name: flying(), mode: `${play === 'wreck' ? `${armed()} · ` : ''}${drone.gear.name}`, speed: [text('spdNow'), text('spdUnit')], height: [text('altNow'), text('altUnit')], up: text('vs'), home: text('home'), time: text('time'), say: { text: $('say').hidden ? '' : text('say'), level: $('say').className },
    tip: $('tip').hidden ? '' : [...$('tip').childNodes].map((x) => x.textContent).join(' '), credit: [...(OPEN ? [] : ['Google Maps']), ...named.slice(0, 1).map(() => named.join('; ')), text('ours')].filter(Boolean).join(' · '), google: `${OPEN ? '' : 'Google Maps · '}${named.join('; ')}`, score: replay?.on ? `REPLAY ${text('reelTime')}` : wreck.on && !$('score').hidden ? [text('cost'), text('part') && `${text('part')} DOWN`].filter(Boolean).join(' · ') : '', load: busy ? `${area?.name ?? ''} ${part}%` : '', keys: labels(),
  };
  if (onFoot() && !drone.crashed && !busy) { // where is it?
    const way = _v.copy(drone.pos).sub(camera.position), l = way.length(), room = new Vector3().copy(way.divideScalar(l)).applyQuaternion(_turned.copy(seat.around).invert()), off = Math.atan2(room.x, -room.z) + heading(vr.head.q), a = Math.round(Math.atan2(Math.sin(off), Math.cos(off)) / RAD);
    if (l > 8) now.tag = { way: room, text: `${Math.round(l * hud.u.height[0])} ${hud.u.height[1]}` };
    if (Math.abs(a) > 50 && !now.tip) now.tip = `IT IS TO YOUR ${a > 0 ? 'RIGHT' : 'LEFT'}`;
  }
  if (scoped && !busy) now.radar = { key: `${Math.floor(performance.now() / 500)} ${radar.range} ${radar.chart} ${radar.wx}`, draw: (pen, w) => radar.draw(pen, w) };
  if (landing?.on && !busy) now.needles = { key: landing.key, draw: (pen, w) => landing.draw(pen, w, { look: skies.look, high: tall, above: true }) };
  if (desked && !busy) now.newton = { key: `road ${Math.floor(performance.now() / 500)}`, draw: (pen, w) => operator.draw(pen, w) };
  else if (paged && !busy) now.newton = { key: `${Math.floor(performance.now() / 250)}`, draw: (pen, w) => newton.draw(pen, w) };
  cabin.tick(seat, now, pages, seat.view !== GROUND);
  const aims = !menu && !busy && !drone.crashed && (['wreck', 'rescue'].includes(play) || seat.view >= GROUND);
  vr.beam.visible = menu || aims;
  vr.beam.scale.z = menu ? cabin.touched || 1.5 : 3;
  const beam = aims ? { from: ray.eye, way: ray.dir, wide: 0.006, color: spot } : null;
  light.uniforms.heatOn.value = heat.on && !onFoot() ? 1 : 0;
  let first = true;
  vr.draw((eye, to, final) => { draw(eye, { ...how, heat: onFoot() ? null : how.heat, streaks: 0, own: 0, ready: final ? how.ready : null, to, second: !first, beam, dusk: [sideways, blink] }); first = false; });
}

// ------------------------------------------------ DJI RC 2

const RC = { off: 'Plug it in with a data cable and switch it on, then press CONNECT.', opening: 'Opening...', live: 'Flying with it. The left dial tilts the camera, the right one zooms.', silent: 'Connected, but it sends no sticks. Is it switched on?',
  driver: 'Windows has no driver for its sticks yet. That is a one-time step: see With a DJI RC 2 in docs/MANUAL.md.', gone: 'Unplugged.', nousb: 'Only Chrome and Edge can read it.' };
function rcState() { const s = RC[input.rc2.state]; if ($('rcsay').textContent !== s) $('rcsay').textContent = s; }

// ------------------------------------------------ start

$('rc').onclick = () => input.rc2.pick();
document.querySelectorAll('[data-mode]').forEach((b) => { b.onclick = () => { actions[b.dataset.mode](); b.blur(); }; });
document.querySelectorAll('[data-act]').forEach((b) => { b.onclick = () => { if (!making) actions[b.dataset.act](); else if (['back', 'replay'].includes(b.dataset.act)) making.stop = true; b.blur(); }; }); // while a clip is made only STOP means something
addEventListener('resize', () => { if (vr.on) return; resize(); finish.forget(); });
canvas.addEventListener('webglcontextlost', () => {
  if (vr.asking) other(); else curtain('THE PICTURE STOPPED', 'The graphics driver restarted. Reload the page.');
});
let green = css('--ok');
coldbricksThemes($('theme'), () => { green = css('--ok'); paint(); course?.colors(css); wreck?.colors(css); search?.colors(css); skies?.colors(css); $('theme').blur(); });

(async () => {
  curtain('DRONE SIM');
  try {
    const s = OPEN ? await api('about') : await api('session', { method: 'POST' });
    fetch('towers.json').then((r) => r.json()).then((t) => Object.assign(RADIO, t)).catch((err) => console.warn('what the towers are called', err));
    $('gpu').textContent = `${/RTX \d+|Intel|AMD|SwiftShader/i.exec(card)?.[0] ?? 'GPU'} · ${OPEN ? 'OPEN MAP, NO GOOGLE' : `MAP LOAD ${s.used} OF ${s.cap} FREE ONES THIS MONTH`}`;
    sim.gpu = card;
    ears.files(s.sounds ?? []);
    $('scope').parentElement.hidden = !s.scope;
    world = new World({ key: s.key, open: OPEN, scene, renderer, light, roomy: strong, renew: async () => { try { await api('session', { method: 'POST' }); return true; } catch (err) { say(err.message, 'warn', 0); return false; } } });
    course = new Course(world, ({ ring, of, t, done, record }) => {
      input.rumble(done ? 260 : 70, done ? 0.7 : 0.25, 0.6);
      ears.chime(done && of > 1 ? 'good' : 'ring');
      if (done && of > 1) { say(`FINISHED IN ${lap(t)}${record ? ', YOUR BEST' : ''}`, 'good', 8); if (record) areas.changed(); } else say(`RING ${ring}`, 'good', 1.2);
    });
    course.colors(css);
    const terrain = new Terrain(renderer, scene, noShadow, VERTEX);
    wreck = new Wreck({ world, light, renderer, terrain, fine: strong, soil: async (row, col) => { const r = await fetch(`/api/ground?row=${row}&col=${col}`, { headers: { 'X-Drone-Sim': '1' } }); if (!r.ok) throw new Error(`the ground: ${r.status}`); return new Float32Array(await r.arrayBuffer()); }, ask: (lat, lon) => api(`buildings?lat=${lat.toFixed(5)}&lon=${lon.toFixed(5)}`), told: {
      failed: (why, worked) => say(worked ? 'THE DEMOLITION STOPPED. START OVER (F10) BRINGS IT BACK.' : /WebGPU|too small/.test(why) ? `WRECK DOES NOT RUN HERE: ${why}` : 'THE DEMOLITION STOPPED. Reload the page.', 'warn', 9),
      cost: (bill) => { if (!replay.on) judge(bill); },
      boom: (at, reach, out, wet, gas) => {
        if (!replay.on) { if (!drone.crashed && at.distanceTo(drone.pos) < 30 * reach) waves.push({ at: at.clone(), reach, gas, due: performance.now() + 1000 * at.distanceTo(drone.pos) / 343 / Math.max(0.1, slowly()) }); crash?.boom(at, reach, out); curb?.boom(at, reach, out); aerials?.boom(at, reach); skyhigh?.blown(wreck.into(at), reach, out); if (skies) news.bang(world.toEarth(at), performance.now() / 1000, reach); calls.bang(spot911(at), performance.now() / 1000, reach); }
        if (reach > 7) aside2('big', 3200);
        const d = at.distanceTo(camera.position), near = at.distanceTo(drone.pos);
        ears.boom(d, slowly(), true, reach, wet);
        if (replay.on) return;
        jolt = Math.max(jolt, Math.min(1, reach * 2.2 / (d + 12)));
        input.rumble(420, Math.min(1, 3 * reach / (d + 10)), Math.min(1, 2 * reach / (d + 10)));
        if (!drone.crashed && !drone.kind.tough && near < 0.45 * reach) breakUp(9);
      },
      broke: (name, at) => { curb?.broke(name, at); if (PROPS[name]?.says) aside2(PROPS[name].says, 1900); },
      pop: (at, reach) => ears.boom(at.distanceTo(camera.position), slowly(), true, reach, false),
      rocket: (at) => ears.rocket(at.distanceTo(camera.position), slowly()),
      splash: (at, r) => ears.splash(at.distanceTo(camera.position), slowly(), r),
      falls: (seconds) => ears.falls(seconds),
      laser: (long) => ears.beam(long, slowly()),
      twister: (long) => { if (long) { say('STEER IT WITH THE CROSS', 'good', 4); aside2('big', 3200); } },
      tears: (at, r) => { crash?.boom(at, 0.8 * r, 15); curb?.boom(at, 0.9 * r, 12); aerials?.boom(at, r, 12); },
      burns: (at) => { if (!replay.on) { jolt = Math.max(jolt, 0.05); input.rumble(120, 0.15, 0.4); } curb?.boom(at, 1.6, 4); crash?.boom(at, 1.6, 4); aerials?.boom(at, 2.2, 6); },
      pops: (at) => ears.hit?.(0.5, 3, at.distanceTo(camera.position), slowly()),
      hole: (at, long) => { ears.hole(at.distanceTo(camera.position), long, slowly()); if (!replay.on) { jolt = Math.max(jolt, 0.4); input.rumble(900, 0.5, 0.2); } },
      strike: (r) => { if (!r) return; ears.flyby(r.left, Math.max(60, r.at.y - drone.pos.y), RUN.speed); ears.whistle(Math.max(0, RUN.first - r.gone), r.left + r.gone - RUN.first - (RUN.many - 1) / 2 * RUN.gap / RUN.speed, RUN.many, RUN.gap / RUN.speed); },
      quake: (long) => { if (!replay.on) shaking = performance.now() + long * 1000; },
      crash: (speed) => { if (!drone.crashed && speed > CRASH) { if (drone.kind.tough) { jolt = Math.max(jolt, Math.min(0.7, speed / 50)); input.rumble(90, Math.min(1, speed / 25), 0.5); } else breakUp(speed); } },
      hit: (hard, made, at) => { const d = at.distanceTo(camera.position); ears.hit(hard, made, d, slowly()); if (hard > 0.3 && d < 120 && !making) input.rumble(60 + 220 * hard, hard * (1 - d / 120), 0.6 * hard * (1 - d / 120)); },
    } });
    replay = new Replay({ wreck, world, drone });
    search = new Search({ world, light, terrain, fly: rescue, units: () => hud.u, told: {
      low: () => { ears.chime('careful'); aside2('low', 1500); },
      wrong: () => { ears.chime('no'); input.rumble(260, 0.7, 0.2); },
      found: (at) => { // the lamp on her, and a moment later who is next
        ears.chime('good');
        aside2('found', 3800);
        ears.voice(search.mission.name.toLowerCase(), at.distanceTo(camera.position));
        lens(false);
        lampOn = true;
        cam.view = 0;
        face(at, Math.max(1, Math.min(4, 0.34 * at.distanceTo(drone.pos) / search.run.lost.is.size)));
        input.rumble(420, 0.5, 0.9);
        setTimeout(() => { if (play === 'rescue' && search.run && search.run.state !== 'search' && $('lost').hidden) { panel('lost', true); search.offer(); } }, 7000);
      },
      empty: () => { if (!drone.landed && !drone.crashed) drone.auto = 'land'; setTimeout(() => { if (play === 'rescue' && search.run?.state === 'empty') { panel('lost', true); search.offer(); } }, 6000); },
    } });
    search.colors(css);
    radio = new Radio(ears);
    radio.untrue = (text) => toppled && /TOWER IS STILL STANDING/.test(text);
    radio.loading = true;
    hear();
    addEventListener('visibilitychange', () => { if (!document.hidden) hear(); }); // somebody comes back from reading
    skies = new Skies({ world, light, finish, depth: DEPTH, ask: (what, lat, lon) => api(`${what}?lat=${lat.toFixed(4)}&lon=${lon.toFixed(4)}${what === 'planes' ? `&from=${skies.set.from}` : ''}`), told: { say, voice: (text) => radio.say(text), radio: (p) => radio.chat(p.say, p.p?.one ?? null, CAB.has(p.kind) ? 'tower' : ''), taken: () => radio.taken, can: (text, one) => radio.can(text, one), prefers: (one, list, luck) => radio.prefers(one, list, luck), words: (one, text) => radio.words(one, text), alarm: () => { if (skies.set.listen !== 'off') ears.chime('careful'); }, near: () => aside2('near', 5000, 90), enter: () => aside2('enter', 1200, 180) } });
    radio.tune(skies.set.listen);
    skies.colors(css);
    scene.add(skies.planes.group);
    { // planes one can shoot down
      const far = (p) => wreck.spot(p).distanceTo(camera.position);
      skyhigh = new Skyhigh({ wreck, skies, light, told: {
        down: (plane) => { say(`${plane.call || plane.type || 'THAT PLANE'} IS DOWN. ${ABOARD[plane.model] ?? 6} PARACHUTES.`, 'good', 6); aside2('plane', 2600); },
        boom: (p, kg) => { const d = far(p), reach = Math.min(26, 5 + 1.1 * Math.cbrt(kg)); ears.boom(d, slowly(), true, reach, false); jolt = Math.max(jolt, Math.min(1, reach * 2.2 / (d + 12))); },
        snap: (p) => ears.hit(0.9, 8, far(p), slowly()),
        crash: (p) => ears.hit(1, 8, far(p), slowly()),
      } });
      wreck.aloft = () => skyhigh.busy;
      wreck.birds = (look) => { const a = skyhigh.aimed(wreck.into(look.eye), wreck.toward(look.dir)); return a && { id: a.plane.id, far: a.far, prey: (s) => wreck.spot(a.plane.p.map((x, k) => x + a.plane.v[k] * Math.min(s, 20))) }; };
      wreck.birdAt = (id, s) => skyhigh.ahead(id, s);
    }
    landing = new Landing({ world, scene, light, air, skies, drone, call: CALL, go, speak: (text, who) => radio.say(text, who === 'plane', who), nice: () => aside2('landed', 2500), tell: say, free: () => sim.setPlay('free', true), sport: () => mode('S'), relight: (gray, quick) => {
      Object.assign(air, murky(gray));
      air.set(sunNow, { mirror: !quick });
      sky.follow(sim.photo.expose);
    } });
    skyList = new SkyList({ skies, landing, here: () => world.toEarth(drone.pos), look: (p) => { if (p?.spot) face(p.spot, Math.max(1, Math.min(6, 0.09 * p.far / p.long))); } });
    storms = new Storms({ ask: async (row, col) => { const r = await fetch(`/api/storms?row=${row}&col=${col}`, { headers: { 'X-Drone-Sim': '1' } }); if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error ?? `${r.status}`); const pic = await createImageBitmap(await r.blob(), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' }), c = new OffscreenCanvas(pic.width, pic.height).getContext('2d', { willReadFrequently: true }); c.drawImage(pic, 0, 0); return c.getImageData(0, 0, pic.width, pic.height); } });
    radar = new Radar({ storms, skies, here: () => world.toEarth(drone.pos), own: () => ({ ft: (world.toEarth(drone.pos).h - (skies.sky.sea ?? 0)) / 0.3048, kt: drone.vel.length() / 0.514444, way: (drone.yaw / RAD % 360 + 360) % 360 }), square: async (kind, z, x, y) => {
      const r = await fetch(`/api/chart?kind=${kind}&z=${z}&x=${x}&y=${y}`, { headers: { 'X-Drone-Sim': '1' } });
      if (!r.ok) throw new Error(`Chart: ${r.status}`);
      return createImageBitmap(await r.blob());
    } });
    const spotted = (e) => { const b = $('scopeView').getBoundingClientRect(); return skies.traffic.planes.get(radar.hit((e.clientX - b.x) / b.width, (e.clientY - b.y) / b.height)); };
    $('scopeView').onclick = (e) => skyList.look(spotted(e));
    $('scopeView').onmousemove = (e) => { $('scopeView').style.cursor = spotted(e) ? 'pointer' : 'default'; };
    $('scopeView').onwheel = (e) => { e.stopPropagation(); radar.zoom(Math.sign(e.deltaY)); scopeDue = 0; };
    $('radar').hidden = !scoped;
    $('radarOn').setAttribute('aria-pressed', scoped);
    newton = new Numbers({ look: () => ({ ...skies.look, line: '#2f4552' }), flight: felt, sums: () => wreck.sums, units: () => hud.u, smashing: () => play === 'wreck' });
    $('newton').hidden = !paged;
    $('newtonOn').setAttribute('aria-pressed', paged);
    roadway = new Roadway({ world, light, terrain, renderer, hour: () => hourIs });
    crash = new Crash({ wreck, roadway, told: { took: (n, kind) => aside2(/truck|tractor|trailer|garbage/.test(kind) ? 'truck' : /bus/.test(kind) ? 'bus' : 'car', 2200), struck: (car, speed) => { if (drone.crashed) return; drone.crashed = { vel: drone.vel.clone() }; drone.vel.lerp(_v.copy(car.v), 0.7); ears.hit(0.7, 6, 1); input.rumble(320, 1, 0.8); jolt = 1; breakUp(Math.max(9, speed)); } } });
    curb = new Curb({ world, light, wreck, roadway, ask: (row, col) => lane('maps', () => api(`curb?row=${row}&col=${col}`)) });
    gala = new Fireworks({ light, told: { zero: () => { if (season()) { say(`HAPPY NEW YEAR ${newYear()}`, 'good', 7); setTimeout(() => radio?.moment('year', 0, /YEAR FROM THE TOWER|YEAR\.$/), 6500); } }, count: (n) => { if (n > 0) ears.chime(n > 3 ? 'near' : 'ring'); }, burst: (at, inch) => { const far = at.distanceTo(drone.pos); if (far < 60) waves.push({ at, reach: 0.14 * inch, gas: false, due: performance.now() + 1000 * far / 343 / Math.max(0.1, slowly()) }); } } });
    scene.add(gala.group);
    setTimeout(() => finish.prepare(() => renderer.compileAsync(gala.group, camera, scene)).catch(() => {}), 15000); // so that nothing stops when somebody starts it
    aerials = new Aerials({ world, light, wreck, ask: (row, col) => api(`towers?row=${row}&col=${col}`), told: { fell: (tower, at) => { toppled = true; say(`${feetOf(tower)} OF ${tower.spec.kind === 'stack' ? 'SMOKESTACK' : 'TOWER'}, DOWN`, 'good', 4); aside2('big', 2600); calls.bang(spot911(at), performance.now() / 1000, 14); } } });
    roadway.told.posts = (d) => curb.posts(d);
    roadway.told.siren = (what, d) => ears.horn(what, d);
    roadway.told.lost = (l) => calls.lost(l);
    roadway.told.called = ({ called, what, site, there }) => { if (called === null && there) calls.lost([[what, site]]); }; // no road there yet: once more in a while
    curb.start(renderer).catch((e) => { curb.trouble = String(e.message ?? e); });
    taste();
    wreck.paved = (at, half, n, into) => roadway.paved(at, half, n, into);
    wreck.tarmac = (p) => { const e = world.toEarth(p); return Boolean(e && skies?.sky?.tarmac(e.lat, e.lon)); };
    wreck.prey = (from) => crash.prey(from);
    wreck.posts = (eye, dir, far) => Math.min(curb.aim(eye, dir, far), aerials.aim(eye, dir)); // whoever points at a lamp post means the post, and not the house behind it
    wreck.crowd = (at, reach) => crash.crowd(at, reach);
    wreck.valet = roadway;
    roadway.clock = () => (wreck.on && wreck.anchored ? wreck.clock : null);
    operator = new Operator({ look: () => ({ ...skies.look, line: '#2f4552' }), units: () => hud.u, way: roadway, blocked: () => crash.blocked, crash: () => crash.closed });
    roadway.told.look = (l) => operator.hear(l);
    $('traffic').hidden = !desked;
    $('trafficOn').setAttribute('aria-pressed', desked);
    drive(localStorage.getItem('drone_traffic') ?? 'clock');
    light.warm(scene, finish); // once more: now it knows of the holes, and that makes it another shader
    wreck.warm(scene, camera, finish);
    finish.warm(wreck.smoke, camera);
    setInterval(() => { const at = skies?.weather, w = at ? windOf(at, 12) : { x: 0, z: 0 }; wreck.wind = [w.x, w.z]; wreck.wet = falling(); ears.rain(outside.rain && !climate.falling ? outside.falling : 0); }, 2000);
    wreck.colors(css);
    wreck.hot = localStorage.getItem('drone_hot') !== 'off'; // everything explodes unless somebody said no
    tools();
    sim.setPlay(['rings', 'wreck'].includes(play) ? play : 'free', true);
    models = new Models(world);
    body.prepare = async (root) => { // its pictures one after the other, and its shaders
      const pics = new Set();
      root.traverse((x) => { for (const k of [x.material ?? []].flat()) for (const v of [...Object.values(k), ...Object.values(k.uniforms ?? {}).map((u) => u?.value)]) if (v?.isTexture && v.image && !v.isRenderTargetTexture) pics.add(v); });
      for (const t of pics) { renderer.initTexture(t); await new Promise(requestAnimationFrame); }
      await finish.prepare(() => renderer.compileAsync(root, camera, scene)).catch(() => {});
    };
    hangar = new Hangar({ body, light, work: (...x) => world.work(...x), picked, speed: quick });
    const drones = hangar.load().catch((err) => say(err.message, 'warn', 8));
    scope = new Scope(world);
    mode('N');
    requestAnimationFrame(frame);
    await areas.load();
    const want = new URLSearchParams(location.search).get('area');
    const first = areas.list[0], here = !OPEN || !first || covered(first.start ?? first.spot) ? first : areas.list.find((a) => a.id === 'corning-tower') ?? areas.list.find((a) => a.id === 'chicago-river') ?? areas.list.find((a) => covered(a.start ?? a.spot)) ?? first; // without Google the first flight is not over Paris
    await Promise.all([drones, go(areas.list.find((a) => a.id === want) ?? here)]);
    setTimeout(() => wreck.prime(scene, camera, finish), 1500);
  } catch (err) {
    if (err.need === 'key') askKey(err.message); else curtain('DRONE SIM', err.message);
  }
})();
window.sim = Object.assign(sim, { skyhigh0: () => skyhigh, news, scene, camera, renderer, actions, areas, ears, ARMS, KINDS, rescue, search0: () => search, radio0: () => radio, lens, pace, timer, finish, heat, flakes });
