// The AREAS window: go anywhere, keep it as an area, put rings and models in it.
import { say } from './hud.js';
const $ = (id) => document.getElementById(id);

export async function api(path, { method = 'GET', body, raw } = {}) {
  let r;
  try { r = await fetch('api/' + path, { method, headers: { 'X-Drone-Sim': '1' }, body: raw ?? (body && JSON.stringify(body)) }); } catch { throw new Error('The Drone Sim server is not running. Start it with the Drone Sim shortcut.'); }
  const j = await r.json();
  if (!r.ok) throw Object.assign(new Error(j.error || `Error ${r.status}`), { need: j.need, again: j.again });
  return j;
}

export class Areas {
  list = [];
  now = null; // the area being flown; without an id it is not saved yet
  #sure = null;
  #asked = 0; // counts the searches

  /** sim: go(area), start() -> a start spot from where the drone is, course, models, lap, near() -> [lat, lon], look() -> a spot in front */
  constructor(sim) {
    this.sim = sim;
    $('go').onsubmit = (e) => { e.preventDefault(); this.find($('where').value); };
    $('save').onclick = () => this.keep();
    $('mark').onclick = () => this.mark();
    $('here').onclick = () => { this.now.start = sim.start(); this.now.moved = true; this.changed('Start moved here'); };
    $('ring').onclick = () => this.ring();
    $('unring').onclick = () => this.unring();
    $('model').onclick = () => $('file').click();
    $('file').onchange = () => { const f = $('file').files[0]; $('file').value = ''; if (f) this.addModel(f); };
    $('scope').onclick = () => sim.toggleScope();
    document.querySelectorAll('[data-light]').forEach((b) => { b.onclick = () => sim.setLight(b.dataset.light); });
    $('hour').oninput = () => sim.setLight(Number($('hour').value), { live: true });
    $('hour').onchange = () => { sim.setLight(Number($('hour').value)); $('hour').blur(); };
    $('areas').addEventListener('click', (e) => { if (e.target.closest('button')) setTimeout(() => document.activeElement?.tagName === 'BUTTON' && document.activeElement.blur()); });
    for (const kind of ['dragover', 'drop']) addEventListener(kind, (e) => { e.preventDefault(); if (kind === 'drop' && e.dataTransfer.files[0]) this.drop(e.dataTransfer.files[0]); });
  }

  async load() { this.list = (await api('areas')).areas; }

  /** Flies to an address or a place. Gives what is wrong with it, or null. */
  async find(q) {
    if (!q.trim()) return null;
    $('found').textContent = 'Searching...';
    const run = ++this.#asked, trip = this.sim.trip, late = () => run !== this.#asked || trip !== this.sim.trip; // something else was searched, or another place was picked while the answer was on its way
    try {
      const p = await api(`find?q=${encodeURIComponent(q)}&near=${this.sim.near().map((x) => x.toFixed(4))}`);
      if (late()) return null;
      $('found').textContent = '';
      $('where').value = '';
      $('where').blur();
      await this.sim.go({ name: p.name, spot: { lat: p.lat, lon: p.lon }, rings: [], models: [], layers: [] });
      return null;
    } catch (err) { return late() ? null : ($('found').textContent = err.message); }
  }

  /** Keeps the spot where the drone is right now as a place of its own, whatever else is here, and gives it a name nobody has to type. */
  async mark() {
    const { sim } = this, start = sim.start(), had = new Set(this.list.map((x) => x.name)), name = sim.called(start);
    let one = name;
    for (let i = 2; had.has(one); i++) one = `${name}, NO. ${i}`;
    try {
      const { name: kept } = await api('areas', { method: 'POST', body: { name: one, start, rings: [], models: [], layers: [], light: sim.shown } });
      await this.load();
      this.draw();
      say(`${kept} IS SAVED`, 'good', 4);
    } catch (err) { say(err.message, 'warn', 8); }
  }

  /** Everything an area is, from what is in the world right now. */
  get whole() {
    const a = this.now;
    return { id: a.id, name: a.name, start: a.start, rings: this.sim.course.list, models: this.sim.models.plain, layers: this.sim.scopeOn ? ['scope'] : [], light: this.sim.shown, best: this.sim.course.best ?? undefined };
  }

  async keep() {
    const area = this.now; // by the time the answer comes one may be somewhere else
    area.name = $('name').value.trim() || area.name;
    while (this.sim.busy) await new Promise((ok) => { setTimeout(ok, 100); });
    if (this.now !== area) return;
    try {
      const a = await api('areas', { method: 'POST', body: this.whole });
      Object.assign(area, a);
      await this.load();
      this.draw();
      say(`${a.name} is saved`, 'good');
    } catch (err) { say(err.message, 'warn', 8); }
  }

  /** Changes to a saved area are saved at once. A place that is only visited stays unsaved until SAVE. */
  async changed(text) {
    if (text) say(text, 'good', 2.5);
    const area = this.now;
    while (this.sim.busy) await new Promise((ok) => { setTimeout(ok, 100); }); // while it loads its rings and models are not all there: saved now, they would be lost
    if (this.now !== area) return;
    if (!this.now.id) return this.draw();
    try { await api('areas', { method: 'POST', body: this.whole }); await this.load(); } catch (err) { say(`Not saved: ${err.message}`, 'warn', 8); }
    this.draw();
  }

  ring() {
    if (!this.sim.course.on) this.sim.setPlay('rings', true);
    const s = this.sim.start();
    this.sim.course.best = null; // a new ring is a new course
    this.sim.course.add({ lat: s.lat, lon: s.lon, h: s.h, heading: s.heading });
    this.sim.course.rewind();
    this.changed(`Ring ${this.sim.course.rings.length} is here`);
  }

  unring() {
    if (!this.sim.course.on) return this.sim.setPlay('rings');
    if (!this.sim.course.removeLast()) return say('No ring to remove');
    this.sim.course.best = null;
    this.changed(`${this.sim.course.rings.length} rings left`);
  }

  /** Something fell on the page: a drone flies, everything else stands where one looks. */
  async drop(file) { const { name, drone } = await this.sim.hangar.take(file); if (name && !drone) this.addModel(file); }

  async addModel(file) {
    if (!/\.glb$/i.test(file.name)) return say('Only .glb files. In Blender: File, Export, glTF 2.0, glTF Binary.', 'warn', 7);
    const at = this.sim.look();
    if (!at) return say('Look at the ground where it should stand, then add it', 'warn', 6);
    say(`Loading ${file.name}`, '', 0);
    try {
      const { file: name } = await api(`models?name=${encodeURIComponent(file.name)}`, { method: 'POST', raw: file });
      await this.sim.models.add({ file: name, ...at, turn: Math.round(this.sim.start().heading + 180) % 360, scale: 1 });
      await this.changed(`${name} stands in front of you`);
    } catch (err) { say(err.message, 'warn', 8); }
  }

  /** For the controller: one up or down in the list, and open the one it stands on. */
  step(n) {
    const all = [...$('list').querySelectorAll('.wide')], at = all.indexOf(document.activeElement);
    all[((at < 0 ? all.findIndex((b) => b.getAttribute('aria-pressed') === 'true') : at) + n + all.length) % all.length]?.focus();
  }

  get chosen() { return document.activeElement?.closest('#list .wide'); }

  draw() {
    const { course, models } = this.sim, make = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
    $('list').replaceChildren(...this.list.map((a) => {
      const here = a.id === this.now?.id, n = a.rings.length, facts = [n && `${n} RING${n > 1 ? 'S' : ''}`, a.best && `BEST ${a.best.toFixed(1)} S`, a.models.length && `${a.models.length} MODEL${a.models.length > 1 ? 'S' : ''}`, a.layers.includes('scope') && 'ALBANY MAP'].filter(Boolean).join(' · ');
      const fly = make('button', { textContent: a.name, className: 'wide', onclick: () => this.sim.go(a) });
      fly.setAttribute('aria-pressed', here);
      const drop = make('button', { textContent: this.#sure === a.id ? 'DELETE?' : '×', title: `Delete ${a.name}`, onclick: () => this.#delete(a) });
      return make('li', {}, make('div', { className: 'row' }, fly, drop), ...(facts ? [make('span', { className: 'small', textContent: facts })] : []));
    }));
    if (!this.now) return;
    if (document.activeElement !== $('name')) $('name').value = this.now.name;
    $('save').textContent = this.now.id ? 'RENAME' : 'SAVE THIS AREA';
    $('ringCount').textContent = course.rings.length;
    $('unring').disabled = !course.rings.length;
    $('models').replaceChildren(...models.list.map((m) => make('li', {}, make('span', { className: 'small', textContent: m.file }), make('div', { className: 'row' },
      ...[['TURN', () => { m.turn = ((m.turn ?? 0) + 15) % 360; }], ['BIGGER', () => { m.scale = (m.scale ?? 1) * 1.25; }], ['SMALLER', () => { m.scale = (m.scale ?? 1) / 1.25; }]].map(([t, f]) => make('button', { textContent: t, onclick: () => { f(); models.place(m); this.changed(); } })),
      make('button', { textContent: '×', title: 'Remove', onclick: () => { models.remove(m); this.changed(`${m.file} is gone`); } })))));
    $('scope').setAttribute('aria-pressed', this.sim.scopeOn);
    this.light();
  }

  /** Which light is on. */
  light() {
    const { shown, sunNow, photo } = this.sim;
    document.querySelectorAll('[data-light]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.light === shown));
    if (shown === 'photo' || typeof shown === 'number') $('hour').value = shown === 'photo' ? this.sim.photoClock : shown;
    const at = (s) => `SUN AT ${String(Math.round(s.azimuth) % 360 || 360).padStart(3, '0')}°, ${Math.round(s.height)}° HIGH`;
    $('lit').textContent = shown === 'photo' ? `${at(photo)}, READ OFF THE SHADOWS` : shown === 'night' ? '' : `${sunNow.label} · ${sunNow.height > -0.5 ? at(sunNow) : 'SUN IS DOWN'}`;
  }

  async #delete(a) {
    if (this.#sure !== a.id) { this.#sure = a.id; this.draw(); setTimeout(() => { if (this.#sure === a.id) { this.#sure = null; this.draw(); } }, 4000); return; }
    this.#sure = null;
    try { await api('areas/' + a.id, { method: 'DELETE' }); await this.load(); if (this.now?.id === a.id) this.now.id = undefined; say(`${a.name} is deleted`); } catch (err) { say(err.message, 'warn', 8); }
    this.draw();
  }
}
