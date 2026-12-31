// Saved places: answers that come late must not end up in another place.
import test from 'node:test';
import assert from 'node:assert/strict';

const things = new Map(), thing = (id = '') => ({ id, value: '', textContent: '', kids: [], append(...k) { this.kids.push(...k); }, replaceChildren(...k) { this.kids = k; }, setAttribute() {}, addEventListener() {}, blur() {}, click() {}, querySelectorAll: () => [], files: [] });
globalThis.document = { getElementById: (id) => things.get(id) ?? things.set(id, thing(id)).get(id), querySelectorAll: () => [], createElement: () => thing(), activeElement: null };
globalThis.addEventListener ??= () => {};
const { Areas } = await import('../src/areas.js');

/** A page with two saved places, and a server whose answers one lets come when one likes. */
function page() {
  const waiting = [], sent = [], A = { id: 'a', name: 'A', start: { lat: 1, lon: 1 }, rings: [], models: [], layers: [] }, B = { id: 'b', name: 'B', start: { lat: 2, lon: 2 }, rings: [{ lat: 2, lon: 2 }], models: [], layers: [] };
  globalThis.fetch = (path, { method, body }) => { if (method === 'POST') sent.push(JSON.parse(body)); return new Promise((ok) => { waiting.push({ path, give: (x) => ok({ ok: true, json: async () => x }) }); }); };
  const went = [], sim = { trip: 0, busy: false, course: { list: [], rings: [], best: null }, models: { plain: [], list: [] }, shown: 'photo', photo: { azimuth: 200, height: 40 }, light: { hour: 12 }, near: () => [1, 1], start: () => ({}), called: () => 'HERE', go: async (a) => { sim.trip++; went.push(a.name); areas.now = { ...a }; sim.course.list = a.rings; } }, areas = new Areas(sim);
  areas.list = [A, B];
  const next = async (x) => { for (let i = 0; i < 20 && !waiting.length; i++) await new Promise((ok) => setImmediate(ok)); waiting.shift().give(x); for (let i = 0; i < 5; i++) await new Promise((ok) => setImmediate(ok)); };
  return { areas, sim, sent, went, next, A, B };
}

test('A is renamed, and while that is saved one flies to B: B stays B', async () => {
  const { areas, sim, sent, next, A, B } = page();
  await sim.go(A);
  document.getElementById('name').value = 'NEW NAME';
  const saving = areas.keep();
  await sim.go(B);
  await next({ ...A, name: 'NEW NAME' });
  await next({ areas: [{ ...A, name: 'NEW NAME' }, B] });
  await saving;
  assert.deepEqual([areas.now.id, areas.now.start.lat], ['b', 2]);
  const change = areas.changed();
  await next({});
  await next({ areas: [A, B] });
  await change;
  assert.deepEqual(sent.map((x) => [x.id, x.rings.length, x.start.lat]), [['a', 0, 1], ['b', 1, 2]], 'each one was saved as itself');
});

test('a search that answers after one has already picked another place, or searched for something else, leads nowhere', async () => {
  const { areas, sim, went, next, B } = page(), place = (name) => ({ name, lat: 5, lon: 5 });
  let search = areas.find('somewhere');
  await sim.go(B);
  await next(place('SOMEWHERE'));
  assert.equal(await search, null);
  assert.deepEqual([went, areas.now.id], [['B'], 'b']);
  search = areas.find('one');
  const second = areas.find('two');
  await next(place('ONE'));
  await next(place('TWO'));
  await Promise.all([search, second]);
  assert.deepEqual(went, ['B', 'TWO']);
});
