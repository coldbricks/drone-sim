// The window SKY: its switches, whose air this is, the weather report, and everybody who flies around here right now, the closest first. A click turns the camera to one of them and keeps it there.
import { FOOT, away, bearing, town } from './sky.js';
import { feet } from './tags.js';
import { called } from './traffic.js';
import { LISTEN } from './skies.js';

const $ = (id) => document.getElementById(id), WAYS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
const put = (id, text) => { if ($(id).textContent !== text) $(id).textContent = text; };

/** When something goes on: 'at 7:00 PM', or 'tomorrow at 1:15 AM'. */
export function soon(at, now = Date.now()) { const d = new Date(at), t = d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }); return `${d.toDateString() === new Date(now).toDateString() ? '' : 'tomorrow '}at ${t}`; }
/** What a spot is called that nobody gave a name: how far it is from the closest airport and which way, as a controller would say it. near: what sky.field() answers. */
export function whereabouts({ lat, lon }, near) {
  if (!near || near.far > 60 * 1852) return `${lat.toFixed(4)}, ${lon.toFixed(4)}`;
  const { id, at } = near.field, [e, n] = away({ lon: at[0], lat: at[1] }, { lat, lon }), miles = Math.hypot(e, n) / 1852;
  return miles < 0.8 ? `OVER ${id}` : `${miles < 9.95 ? miles.toFixed(1) : Math.round(miles)} NM ${WAYS[Math.round(bearing(e, n) / 45) % 8]} OF ${id}`;
}

/** Everybody around a spot, the closest first: [{ p, far: in meters, way: 'NE' }]. */
export function around(planes, here, most = 14) {
  return [...planes].filter((p) => p.at).map((p) => { const [e, n] = away(here, p.at); return { p, far: Math.hypot(e, n), way: WAYS[Math.round(bearing(e, n) / 45) % 8] }; }).sort((a, b) => a.far - b.far).slice(0, most);
}

export class SkyList {
  #due = 0;
  #key = '';

  /** here(): { lat, lon }, look(p): turns the camera to a plane, landing: see landing.js. */
  constructor({ skies, here, look, landing }) { Object.assign(this, { skies, here, look, landing }); }

  /** The runways one can land on without seeing them. */
  #ways() {
    const { landing } = this, list = landing.choices(this.here()), key = `${list.map((e) => e.field.id + e.name)}`, on = landing.final?.name;
    if (key !== this.#key) {
      this.#key = key;
      $('ways').replaceChildren(...list.slice(0, 8).map((e) => Object.assign(document.createElement('button'), { textContent: `${e.field.id} ${e.name}`, onclick: (x) => { x.target.blur(); landing.start(e); } })));
    }
    for (const b of $('ways').children) b.setAttribute('aria-pressed', b.textContent === on);
    $('ways').hidden = !list.length;
    $('lowClouds').setAttribute('aria-pressed', landing.clouds);
    $('autoland').setAttribute('aria-pressed', landing.auto);
  }

  /** Once a second is enough. */
  tick(t) { if ($('skies').hidden || t < this.#due) return; this.#due = t + 1000; this.draw(); }

  /** What was said on the radio. */
  #radio() {
    const { made, set } = this.skies, last = made.log.slice(-6), key = `${made.log.length} ${last.at(-1)?.t}`;
    $('skyBusy').value = set.busy;
    put('skyField', `${made.tracon.field.name ?? made.tracon.field.id}, RUNWAY ${made.tracon.end.name}`);
    if (key === this.#said) return;
    this.#said = key;
    $('skyLog').replaceChildren(...last.map((l) => Object.assign(document.createElement('li'), { textContent: l.show, className: l.pilot ? 'pilot' : 'atc' })));
  }
  #said = '';

  draw() {
    const { skies, here } = this, { set, line, weather, traffic, lost } = skies, press = (id, on) => $(id).setAttribute('aria-pressed', on), sea = skies.sky.sea ?? 0, { up } = skies.watch.now;
    press('skyPlanes', set.planes); press('skySpace', set.space); press('skyGrid', set.grid); press('skyWatch', set.watch); press('skyTags', set.tags !== 'off');
    press('skyListen', set.listen !== 'off');
    put('skyListen', `ATC RADIO: ${LISTEN[set.listen]}`);
    put('skyTags', { radar: 'LABELS LIKE ON RADAR', plain: 'LABELS IN PLAIN WORDS', off: 'NO LABELS' }[set.tags]);
    put('skyNow', skies.sky.lost ? `The FAA does not answer: ${skies.sky.lost}` : line ? `${line.text}${line.over ? ', AND YOU ARE HIGHER' : ''}` : `Nobody controls the air here. A drone may go up to 400 ft.${up && up.by < 3000 ? ` ${/[PR]/.test(up.space.class) ? up.space.name : `Class ${up.space.class} ${town(up.space.name)}`} begins ${(Math.round(up.by / FOOT / 50) * 50).toLocaleString('en-US')} ft over you.` : ''}`);
    $('skyNow').className = line?.over ? 'late' : '';
    put('skyReport', weather?.raw ?? '');
    this.#ways();
    const list = set.planes || skies.wants ? around(traffic.planes.values(), here()) : [];
    put('skyWho', !set.planes ? 'Switched off.' : lost && set.from !== 'sim' ? `${skies.again > Date.now() ? `${lost}. It goes on ${soon(skies.again)}` : `No answer: ${lost}`}. Until then these planes are simulated.` : list.length ? '' : traffic.heard > 0 ? 'Nobody within 40 miles.' : 'Listening...');
    $('skyWho').hidden = !$('skyWho').textContent;
    $('skyFrom').value = set.from;
    $('skyRadio').hidden = !(skies.invents && skies.made.name);
    if (!$('skyRadio').hidden) this.#radio();
    put('skyHow', set.from === 'sim' ? 'Nobody of them is really there. They fly to a real airport, on the runway into the real wind, and a controller works them by the book.' : skies.from === 'own' ? 'Heard by your own receiver.' : set.from === 'fi' ? 'New every 3 seconds. For personal use only: whoever picks it agrees to its terms.' : `It answers 500 times a day, so there is something new every ${traffic.every} seconds. Few left: more slowly.`);
    const had = $('skyList').children;
    list.forEach(({ p, far, way }, i) => {
      const li = had[i] ?? $('skyList').appendChild(Object.assign(document.createElement('li'), { className: 'row', innerHTML: '<button class="wide"></button><span class="small"></span>' })), h = feet(p, sea);
      const name = `${p.call ?? p.type ?? p.hex.toUpperCase()}  ${called(p)}`, more = `${p.down ? 'GROUND' : h === null ? '' : `${(Math.round(h / 100) * 100).toLocaleString('en-US')} FT`} · ${(far / 1852).toFixed(far < 18520 ? 1 : 0)} NM ${way}`;
      if (li.firstChild.textContent !== name) li.firstChild.textContent = name;
      if (li.lastChild.textContent !== more) li.lastChild.textContent = more;
      li.firstChild.onclick = () => { li.firstChild.blur(); this.look(traffic.planes.get(p.hex)); };
    });
    while (had.length > list.length) $('skyList').lastChild.remove();
  }
}
