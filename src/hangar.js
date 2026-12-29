// The window with the drones one can fly: the fleet, and designs of one's own. A .glb with propellers that lands on the page becomes a drone, everything else a model.
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { api } from './areas.js';
import { own } from './body.js';
import { FLEET, kindOf } from './fleet.js';
import { say } from './hud.js';
const $ = (id) => document.getElementById(id), nameOf = (file) => file.replace(/\.glb$/i, '');

export class Hangar {
  list = []; // one's own: { file, size, turn, eye, like }. like: which one of the fleet it flies like
  now = null; // the file of the one that flies, or null for one of the fleet
  kind = FLEET[0]; // how it flies
  #run = 0;
  #lent = null; // which one flew before, while another one is only borrowed

  /** work: hands a job to a worker, as World.work does. picked(kind, quiet): another one flies now. speed(m/s): how that is written. */
  constructor({ body, light, work, picked, speed }) {
    Object.assign(this, { body, light, work, picked, speed });
    $('newDrone').onclick = () => $('droneFile').click();
    $('droneFile').onchange = async () => { const f = $('droneFile').files[0]; $('droneFile').value = ''; if (f && !(await this.take(f)).drone) say('No propellers found in it. As a thing to look at: ADD 3D MODEL in AREAS.', 'warn', 8); };
  }

  async load() {
    const d = await api('drones');
    this.list = d.drones;
    this.kind = kindOf(d.kind);
    try { await this.body.ready(this.kind.id); } catch (err) { say(`${this.kind.name} did not load: ${err.message}`, 'warn', 8); }
    this.body.wear(this.kind.id);
    if (d.now) try { await this.#wear(this.list.find((x) => x.file === d.now)); } catch (err) { say(`${nameOf(d.now)} did not load: ${err.message}`, 'warn', 8); }
    this.picked(this.kind, true);
    this.draw();
  }

  async #open(item) { const { scene } = await new GLTFLoader().loadAsync(`models/${encodeURIComponent(item.file)}`); return own(this.light, scene, this.work, item); }

  /** Puts another drone in the air. item: one of the list, or null for one of the fleet. False when it has no propellers. */
  async #wear(item, kind = kindOf(item?.like)) {
    const run = ++this.#run, made = item ? await this.#open(item) : await this.body.ready(kind.id);
    if (run !== this.#run) return true; // another one was picked in the meantime
    if (item && !made) return false;
    if (made) await this.body.prepare?.(made.root);
    if (run !== this.#run) return true;
    const old = this.body.made;
    this.body.wear(made ?? kind.id);
    this.now = item?.file ?? null;
    this.kind = kind;
    if (old.own) old.root.traverse((m) => { m.geometry?.dispose(); for (const k of [m.material ?? []].flat()) { for (const v of Object.values(k)) if (v?.isTexture) v.dispose(); k.dispose(); } });
    return true;
  }

  /** Another one of the fleet for a while, for a job that needs it. Nothing is saved, and with null the old one comes back, unless something else was picked in the meantime. */
  async lend(kind) {
    if (!kind && !this.#lent) return;
    const { file, kind: old } = kind ? {} : this.#lent;
    this.#lent = kind ? this.#lent ?? { file: this.now, kind: this.kind } : null;
    await this.#wear(this.list.find((x) => x.file === file) ?? null, kind ?? old);
    this.picked(this.kind, true);
    this.draw();
  }

  /** item: one's own, or null. kind: one of the fleet. */
  async fly(item, kind) {
    this.#lent = null;
    try {
      if (item) say(`Loading ${nameOf(item.file)}`, '', 0);
      if (!(await this.#wear(item, kind))) return say(`No propellers found in ${nameOf(item.file)}`, 'warn', 8);
      this.picked(this.kind, false, item ? nameOf(item.file) : undefined);
      this.keep();
    } catch (err) { say(err.message, 'warn', 8); }
    this.draw();
  }

  /** A .glb that was dropped or picked. Gives its name on the server, and whether it is a drone, which then flies. */
  async take(file) {
    if (!/\.glb$/i.test(file.name)) { say('Only .glb files. In Tripo or Blender: export as GLB.', 'warn', 7); return {}; }
    say(`Loading ${file.name}`, '', 0);
    try {
      const { file: name } = await api(`models?name=${encodeURIComponent(file.name)}`, { method: 'POST', raw: file }), item = this.list.find((x) => x.file === name) ?? { file: name, size: 0.5, turn: 0 };
      if (!(await this.#wear(item))) return { name, drone: false };
      if (!this.list.includes(item)) this.list.push(item);
      this.picked(this.kind, true);
      say(`${this.body.made.rotors} propellers found. You fly the ${nameOf(name)}.`, 'good', 6);
      this.keep();
      this.draw();
      return { name, drone: true };
    } catch (err) { say(err.message, 'warn', 8); return {}; }
  }

  keep() { api('drones', { method: 'POST', body: { now: this.now, kind: this.kind.id, drones: this.list } }).catch((err) => say(`Not saved: ${err.message}`, 'warn', 8)); }

  /** With the D-pad through the list. */
  step(n) {
    const all = [...document.querySelectorAll('#fleet .fly')], at = all.indexOf(document.activeElement);
    all[((at < 0 ? all.findIndex((b) => b.getAttribute('aria-pressed') === 'true') : at) + n + all.length) % all.length]?.focus();
  }

  get chosen() { return document.activeElement?.closest('#fleet .fly'); }

  draw() {
    const make = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
    const row = (name, line, speed, on, onclick) => { const b = make('button', { className: 'fly', onclick: () => { b.blur(); onclick(); } }, make('b', { textContent: name }), make('span', { textContent: speed }), make('small', { textContent: line })); b.setAttribute('aria-pressed', on); return b; };
    $('fleetList').replaceChildren(...FLEET.map((k) => make('li', {}, row(k.name, k.line, this.speed(k.modes.S.h, k.modes.S.surge), !this.now && this.kind === k, () => this.fly(null, k)))));
    $('drones').replaceChildren(...this.list.map((x) => {
      const on = x.file === this.now, change = (f) => () => { f(); this.fly(x); }, like = kindOf(x.like);
      const pick = make('select', { onchange: () => { x.like = pick.value; pick.blur(); this.fly(x); } }, ...FLEET.map((k) => make('option', { value: k.id, textContent: k.name, selected: k === like })));
      pick.setAttribute('aria-label', 'Flies like');
      return make('li', {}, row(nameOf(x.file), `Your own. Flies like the ${like.name}`, this.speed(like.modes.S.h), on, () => this.fly(x)), ...(on ? [make('div', { className: 'row' }, make('label', { textContent: 'FLIES LIKE ' }, pick), make('button', { textContent: 'TURN', onclick: change(() => { x.turn = ((x.turn ?? 0) + 90) % 360; }) }), make('button', { textContent: 'BIGGER', onclick: change(() => { x.size = Math.min(3, x.size * 1.15); }) }), make('button', { textContent: 'SMALLER', onclick: change(() => { x.size = Math.max(0.1, x.size / 1.15); }) }),
        make('button', { textContent: '×', title: 'Take it off this list', onclick: () => { this.list = this.list.filter((y) => y !== x); this.fly(null, FLEET[0]); } }))] : []));
    }));
  }
}
