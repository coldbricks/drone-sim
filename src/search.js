// ANIMAL RESCUE on the screen. The rules are in rescue.js, the animals in animals.js. Here they get a real field, a clock, a map of what was searched, and the list of who is missing.
import { Group, Matrix4, Vector3 } from 'three';
import { Animals } from './animals.js';
import { clock, far, say } from './hud.js';
import { BATTERY, CLOSE, CRASHED, Field, MISSIONS, Rescue, Seen, WRONG, compass } from './rescue.js';

const $ = (id) => document.getElementById(id), RAD = Math.PI / 180, STORE = 'drone_rescue', DOWN = new Vector3(0, -1, 0), SVG = 'http://www.w3.org/2000/svg';
const N = 512, ROOM = 70, MAP = 112; // heights along a side of the field, how many meters it reaches farther than the animals do, and the dots along a side of the map
const _p = new Vector3(), _d = new Vector3(), _e = new Vector3(), _v = new Vector3();
const rgb = (color) => { const n = parseInt(color.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255]; };

/** Where a mission begins: at the rim of the field, looking at its middle. In meters from there, x east, z south. */
export const startOf = ({ from = 180, reach }) => [0.92 * reach * Math.sin(from * RAD), -0.92 * reach * Math.cos(from * RAD)];

export class Search {
  mission = null; // the one that is flown
  run = null; // and how it goes, see Rescue
  moved = false; // the clock starts with the first move of a stick
  frame = new Group(); // stands in the middle of the field: x east, y up, z south
  #inside = new Matrix4(); // from the scene into it
  #free = null;
  #looked = 0;
  #shown = '';
  #news = null;
  #over = false;

  /** fly(mission): takes one there. told: { found, wrong, empty } */
  constructor({ world, light, terrain, fly, told, units }) {
    Object.assign(this, { world, terrain, fly, told, units });
    this.animals = new Animals(light);
    this.frame.matrixAutoUpdate = false;
    this.frame.visible = false;
    this.frame.add(this.animals);
    world.geo.add(this.frame);
    try { this.best = JSON.parse(localStorage.getItem(STORE)) ?? {}; } catch { this.best = {}; }
    this.place = Object.assign((x, z) => { const hit = world.hit(_p.set(x, 500, z).applyMatrix4(this.frame.matrixWorld), DOWN, 1000); return hit && hit.applyMatrix4(this.#inside); }, { at: (x, z, out) => out.set(x, 0, z), turn: 0 });
  }

  colors(css) { this.look = { wood: rgb(css('--borderHi')), open: rgb(css('--recess')), seen: rgb(css('--bright')) }; this.#paint(); }

  /** Puts everyone out there, behind the loading screen. late(): was something else picked in the meantime? ready(group): prepares the graphics card for them. */
  async prepare(mission, late, ready) {
    this.stop();
    const { world, frame } = this, { at: { lat, lon }, reach } = mission, half = reach + ROOM, h = await world.surface(lat, lon);
    if (late()) return;
    if (h === null) throw new Error(world.open ? 'The map of that place does not come' : 'Google has no 3D picture there');
    world.frame(lat, lon, h, 0, frame.matrix);
    frame.matrixWorldNeedsUpdate = true;
    frame.updateMatrixWorld(true);
    const free = world.pin(_p.setFromMatrixPosition(frame.matrixWorld), half * 1.15, reach > 350 ? 7 : reach > 270 ? 5 : 3); // all of the field in the same detail, however far away it is: nobody floats or sinks in
    await world.settled(20000);
    const px = late() ? null : await this.terrain.raw(frame.matrixWorld, [0, 0, 0], half, N);
    if (late()) return free();
    const field = new Field(px, N, half), run = new Rescue(mission, field, startOf(mission)), seen = new Seen(reach);
    Object.assign(this, { mission, run, seen, moved: false });
    this.#free = free;
    this.#news = null;
    this.#over = false;
    // the map: woods and open ground, and how high the ground is under each spot that can be searched
    this.woods = new Uint8Array(MAP * MAP);
    for (let j = 0; j < MAP; j++) for (let i = 0; i < MAP; i++) this.woods[j * MAP + i] = field.open(((i + 0.5) / MAP * 2 - 1) * reach, ((j + 0.5) / MAP * 2 - 1) * reach, 0.5) ? 0 : 1;
    this.low = new Float32Array(seen.n * seen.n);
    for (let j = 0; j < seen.n; j++) for (let i = 0; i < seen.n; i++) this.low[j * seen.n + i] = field.floor((i + 0.5) * seen.cell - reach, (j + 0.5) * seen.cell - reach) - 5000;
    this.animals.set(run.animals);
    frame.visible = true;
    $('marks').replaceChildren();
    $('hint').setAttribute('d', '');
    this.#paint();
    await ready(frame);
  }

  stop() {
    this.#free?.();
    this.#free = null;
    this.mission = this.run = null;
    this.frame.visible = false;
    this.animals.set([]);
  }

  /** dt: seconds, t: now in ms. above: how high the drone is over the ground. sight: how far one can tell an animal of one meter from here, 0 when one sees nothing. lamp: 0 to 1. waits: the clock stands. sharp: see Animals.follow. */
  tick(dt, t, { drone, above, camera, sight, lamp, waits, sharp }) {
    const { run, frame, mission } = this;
    if (!run) return;
    this.#inside.copy(frame.matrixWorld).invert();
    const at = _d.copy(drone.pos).applyMatrix4(this.#inside);
    run.tick(dt, { x: at.x, z: at.z, up: Math.min(500, above) }, this.moved && !waits);
    this.animals.follow(dt, t / 1000, this.place, _e.copy(camera.position).applyMatrix4(this.#inside), lamp, sharp);
    if (run.hint) {
      const at0 = ['NORTH', 'NORTHEAST', 'EAST', 'SOUTHEAST', 'SOUTH', 'SOUTHWEST', 'WEST', 'NORTHWEST'].indexOf(run.hint) * 45, edge = (a, r) => `${(r * Math.sin(a * RAD)).toFixed(1)} ${(-r * Math.cos(a * RAD)).toFixed(1)}`;
      say(run.hint === 'MIDDLE' ? `A neighbor called: ${mission.name} was seen in the middle of the field.` : `A neighbor called: ${mission.name} was seen in the ${run.hint.toLowerCase()} of the field.`, '', 9);
      $('hint').setAttribute('d', run.hint === 'MIDDLE' ? 'M0 -14A14 14 0 1 1 0 14A14 14 0 1 1 0 -14' : `M${edge(at0 - 22, 47)}A47 47 0 0 1 ${edge(at0 + 22, 47)}`);
      run.hint = null;
    }
    if (run.state === 'empty' && !this.#over) this.#end(`THE BATTERY IS EMPTY. ${mission.name} was ${far(Math.hypot(run.lost.x - at.x, run.lost.z - at.z), this.units())} ${compass(run.lost.x - at.x, run.lost.z - at.z)} of you. A neighbor found ${mission.her === 'he' ? 'him' : 'her'} in the morning.`, 'late', 'empty');
    if (t - this.#looked > 120) { this.#looked = t; if (run.state === 'search' && sight) this.#look(camera, sight); }
    this.#draw(at, drone.yaw);
  }

  /** Which spots of the field are in the picture right now, and how well one would see somebody there. */
  #look(camera, sight) {
    const { seen, low, mission } = this, m = _m.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse).multiply(this.frame.matrixWorld).elements, size = this.run.lost.is.size;
    const fresh = seen.look((x, z, o) => {
      const y = low[o], w = m[3] * x + m[7] * y + m[11] * z + m[15];
      if (w < 1 || Math.abs(m[0] * x + m[4] * y + m[8] * z + m[12]) > 0.96 * w || Math.abs(m[1] * x + m[5] * y + m[9] * z + m[13]) > 0.96 * w) return 0;
      return Math.min(1, (sight * size / w) ** 1.2);
    });
    if (fresh) this.#paint(mission.reach);
  }

  /** The map: dark where nobody looked yet. */
  #paint() {
    if (!this.run || !this.look) return;
    const { woods, seen: { how, n }, look } = this, c = $('map').getContext('2d'), img = c.createImageData(MAP, MAP), at = (i, j) => how[Math.max(0, Math.min(n - 1, j)) * n + Math.max(0, Math.min(n - 1, i))];
    for (let j = 0; j < MAP; j++) for (let i = 0; i < MAP; i++) {
      const o = j * MAP + i, a = (i + 0.5) / MAP * n - 0.5, b = (j + 0.5) / MAP * n - 0.5, i0 = Math.floor(a), j0 = Math.floor(b), u = a - i0, v = b - j0;
      const s = 0.62 * Math.min(1, 1.3 * ((at(i0, j0) * (1 - u) + at(i0 + 1, j0) * u) * (1 - v) + (at(i0, j0 + 1) * (1 - u) + at(i0 + 1, j0 + 1) * u) * v)), base = woods[o] ? look.wood : look.open;
      for (let k = 0; k < 3; k++) img.data[4 * o + k] = base[k] * (1 - s) + look.seen[k] * s;
      img.data[4 * o + 3] = 255;
    }
    c.putImageData(img, 0, 0);
  }

  #draw(at, yaw) {
    const { run, seen, mission: { reach } } = this, k = 50 / reach, l = Math.hypot(at.x, at.z), s = Math.min(1, reach * 0.97 / l) * k, me = `translate(${(at.x * s).toFixed(2)} ${(at.z * s).toFixed(2)}) rotate(${(yaw / RAD).toFixed(1)})`;
    if (this.#shown !== me) { this.#shown = me; $('me').setAttribute('transform', me); }
    const text = { left: clock(Math.ceil(run.left)), searched: `${Math.round(100 * seen.part)}%` };
    for (const id in text) if ($(id).textContent !== text[id]) $(id).textContent = text[id];
    const part = `${(100 * run.left / BATTERY).toFixed(1)}%`, level = run.left < 180 ? 'low' : '';
    if ($('leftBar').style.width !== part) $('leftBar').style.width = part;
    if ($('hunt').dataset.level !== level) { $('hunt').dataset.level = level; if (level && run.state === 'search') { say('THREE MINUTES OF BATTERY LEFT', 'warn', 5); this.told.low?.(); } }
  }

  #mark(a, kind) {
    const k = 50 / this.mission.reach, m = document.createElementNS(SVG, 'path');
    m.setAttribute('class', kind);
    m.setAttribute('d', `M${a.x * k} ${a.z * k - 3}l3 5.4h-6z`);
    $('marks').append(m);
  }

  /** The shutter button: is that the one? */
  shutter(camera) {
    const { run, mission } = this;
    if (!run || run.state !== 'search') return;
    this.moved = true;
    const dir = camera.getWorldDirection(_v).clone(), to = (a) => { const one = this.animals.children.find((x) => x.userData.a === a); return _p.setFromMatrixPosition(one.matrixWorld).setY(_p.y + 0.45 * one.userData.shape.h).sub(camera.position); };
    const { what, animal } = run.mark((a) => { const p = to(a), l = p.length(), o = p.divideScalar(l).angleTo(dir) / RAD; return o > 9 || this.world.hit(camera.position, p, l - 1.5) ? null : o; }, (a) => to(a).length());
    const name = animal?.is.name, { units } = this;
    if (what === 'nothing') say('NOTHING WARM AT THE CROSS', '', 2);
    if (what === 'far') say(`TOO FAR TO TELL. Fly closer than ${far(CLOSE, units())}.`, '', 3);
    if (what === 'again') say(`THE SAME ${name} AGAIN`, '', 2);
    if (what === 'wrong') { this.#mark(animal, 'wrong'); say(`A ${name}, NOT ${mission.name}. ${WRONG / 60} MINUTE LESS.`, 'warn', 4); this.told.wrong(); }
    if (what === 'found') {
      const time = Math.round(run.took), had = this.best[mission.id];
      animal.happy = true;
      this.#mark(animal, 'found');
      if (!had || time < had) { this.best[mission.id] = time; localStorage.setItem(STORE, JSON.stringify(this.best)); }
      this.#end(`FOUND ${mission.name} IN ${clock(time)}. ${run.medal}${had && time < had ? ', YOUR BEST' : ''}.`, 'good', 'found', _p.setFromMatrixPosition(this.animals.children.find((x) => x.userData.a === animal).matrixWorld).clone());
    }
    return what;
  }

  /** The drone broke: the next one is in the air at once, but that takes time. */
  crashed() { if (this.run?.state === 'search') this.run.lose(CRASHED); }

  #end(text, kind, what, at) {
    this.#over = true;
    this.#news = { text, kind };
    say(text, kind === 'good' ? 'good' : 'warn', 9);
    this.told[what](at);
    this.draw();
  }

  // ------------------------------------------------ the list

  step(n) {
    const all = [...document.querySelectorAll('#lost .fly')], at = all.indexOf(document.activeElement);
    all[((at < 0 ? Math.max(0, all.findIndex((b) => b.getAttribute('aria-pressed') === 'true')) : at) + n + all.length) % all.length]?.focus();
  }

  get chosen() { return document.activeElement?.closest('#lost .fly'); }

  /** The one that is next is picked already. */
  offer() { document.querySelectorAll('#lost .fly')[MISSIONS.indexOf(this.due)]?.focus(); }

  /** The one after this: the first that was not found yet. */
  get due() { const at = MISSIONS.indexOf(this.mission), all = [...MISSIONS.slice(at + 1), ...MISSIONS.slice(0, Math.max(0, at + 1))]; return all.find((m) => !this.best[m.id]) ?? all[0]; }

  draw() {
    const make = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; }, news = this.#news;
    $('lostNews').hidden = !news;
    if (news) { $('lostNews').textContent = news.text; $('lostNews').className = news.kind; }
    $('lostList').replaceChildren(...MISSIONS.map((m) => {
      const best = this.best[m.id], b = make('button', { className: 'fly', onclick: () => { b.blur(); this.fly(m); } }, make('b', { textContent: m.name }), make('span', { textContent: best ? clock(best) : 'MISSING' }), make('small', { textContent: `${m.what[0].toUpperCase()}${m.what.slice(1)}. ${m.place}. ${m.story}` }));
      b.setAttribute('aria-pressed', m === this.mission);
      return make('li', {}, b);
    }));
    $('quit').hidden = !this.mission;
    $('closer').textContent = far(CLOSE, this.units());
  }
}
const _m = new Matrix4();
