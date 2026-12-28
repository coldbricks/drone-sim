// The drones one can fly: the Mini, and designs of one's own. A .glb with propellers that lands on the page becomes a drone, everything else a model.
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { api } from './areas.js';
import { own } from './body.js';
import { say } from './hud.js';
const $ = (id) => document.getElementById(id), nameOf = (file) => file.replace(/\.glb$/i, '');

export class Hangar {
  list = []; // { file, size, turn, eye }
  now = null; // the file of the one that flies, or null for the Mini
  #run = 0;

  /** work: hands a job to a worker, as World.work does. */
  constructor({ body, light, work }) {
    Object.assign(this, { body, light, work });
    $('newDrone').onclick = () => $('droneFile').click();
    $('droneFile').onchange = async () => { const f = $('droneFile').files[0]; $('droneFile').value = ''; if (f && !(await this.take(f)).drone) say('No propellers found in it. As a thing to look at: ADD 3D MODEL.', 'warn', 8); };
  }

  async load() {
    const d = await api('drones');
    this.list = d.drones;
    if (d.now) try { await this.#wear(this.list.find((x) => x.file === d.now)); } catch (err) { say(`${nameOf(d.now)} did not load: ${err.message}`, 'warn', 8); }
    this.draw();
  }

  async #open(item) { const { scene } = await new GLTFLoader().loadAsync(`models/${encodeURIComponent(item.file)}`); return own(this.light, scene, this.work, item); }

  /** Puts another drone in the air. item: one of the list, or null for the Mini. False when it has no propellers. */
  async #wear(item) {
    const run = ++this.#run, made = item && await this.#open(item);
    if (run !== this.#run) return true; // another one was picked in the meantime
    if (item && !made) return false;
    const old = this.body.made;
    this.body.wear(made);
    this.now = item?.file ?? null;
    if (old !== this.body.mini) old.root.traverse((m) => { m.geometry?.dispose(); for (const k of [m.material ?? []].flat()) { for (const v of Object.values(k)) if (v?.isTexture) v.dispose(); k.dispose(); } });
    return true;
  }

  async fly(item) {
    try {
      if (item) say(`Loading ${nameOf(item.file)}`, '', 0);
      if (!(await this.#wear(item))) return say(`No propellers found in ${nameOf(item.file)}`, 'warn', 8);
      say(item ? `You fly the ${nameOf(item.file)}` : 'You fly the MINI', 'good', 3);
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
      say(`${this.body.made.rotors} propellers found. You fly the ${nameOf(name)}.`, 'good', 6);
      this.keep();
      this.draw();
      return { name, drone: true };
    } catch (err) { say(err.message, 'warn', 8); return {}; }
  }

  keep() { api('drones', { method: 'POST', body: { now: this.now, drones: this.list } }).catch((err) => say(`Not saved: ${err.message}`, 'warn', 8)); }

  draw() {
    const make = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
    $('drones').replaceChildren(...[null, ...this.list].map((x) => {
      const on = (x?.file ?? null) === this.now, b = make('button', { textContent: x ? nameOf(x.file) : 'MINI', className: 'wide', onclick: () => { b.blur(); this.fly(x); } });
      b.setAttribute('aria-pressed', on);
      const change = (f) => () => { f(); this.fly(x); };
      return make('li', {}, make('div', { className: 'row' }, b), ...(x && on ? [make('div', { className: 'row' }, make('button', { textContent: 'TURN', onclick: change(() => { x.turn = ((x.turn ?? 0) + 90) % 360; }) }), make('button', { textContent: 'BIGGER', onclick: change(() => { x.size = Math.min(3, x.size * 1.15); }) }), make('button', { textContent: 'SMALLER', onclick: change(() => { x.size = Math.max(0.1, x.size / 1.15); }) }),
        make('button', { textContent: '×', title: 'Take it off this list', onclick: () => { this.list = this.list.filter((y) => y !== x); this.fly(null); } }))] : []));
    }));
  }
}
