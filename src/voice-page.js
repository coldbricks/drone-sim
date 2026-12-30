// The page where somebody reads the words of the controller aloud: line by line with this microphone, or all at once into a phone. Every line is kept as a file of its own by the server, on this computer only.
import { LINES as WRITTEN, SECTIONS, plain } from './phrases.js';
import { Radio } from './radio.js';
import { RATE, clean, even, match, noiseOf, parts, snip, wav, wet } from './voice.js';

const $ = (id) => document.getElementById(id), stage = $('stage'), sleep = (ms) => new Promise((ok) => setTimeout(ok, ms));
const TESTS = [
  ['TRAFFIC ALERT', "TRAFFIC ALERT, COLDBRICKS 1, 2 O'CLOCK, 1 MILE, NORTHBOUND, {BOEING 737|TYPE UNKNOWN}, 2,500, {ADVISE YOU DESCEND IMMEDIATELY|DESCEND IMMEDIATELY}."],
  ['CLEARED FOR THE APPROACH', 'COLDBRICKS 1, 5 MILES FROM THE AIRPORT, FLY HEADING 350, MAINTAIN 2,300 UNTIL ESTABLISHED ON THE FINAL APPROACH COURSE, CLEARED RNAV RUNWAY 1 APPROACH.'],
  ['CLEARED TO LAND', 'COLDBRICKS 1, {ALBANY TOWER|TOWER}, RUNWAY 1, WIND 010 AT 12, CLEARED TO LAND.'],
  ['CALL THIS NUMBER', 'COLDBRICKS 1, POSSIBLE PILOT DEVIATION. ADVISE YOU CONTACT {ALBANY APPROACH|THE TOWER} AT 555-0149.'],
];
const have = new Set(), doubt = new Set(), LINES = [...WRITTEN]; // and the further takes of what happens
let at = Math.max(0, LINES.findIndex((l) => l.id === localStorage.getItem('drone_voice_line'))), ear = null, reading = false, busy = 0;

const api = async (path, options = {}) => { const r = await fetch(`api/${path}`, { ...options, headers: { 'X-Drone-Sim': '1' } }); if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error ?? `${r.status}`); return r; };
const gone = (is) => { $('server').hidden = !is; };

// ------------------------------------------------- what is on the page

function draw() {
  const l = LINES[at], s = SECTIONS.find((x) => x.lines.includes(l)) ?? SECTIONS.at(-1);
  $('part').textContent = s.name;
  $('number').textContent = `LINE ${at + 1} OF ${LINES.length}`;
  $('read').textContent = l.read;
  $('hint').textContent = l.hint;
  $('next').textContent = LINES[at + 1] ? `then: ${LINES[at + 1].read}` : 'the last one';
  $('count').textContent = `${have.size} OF ${LINES.length} READ`;
  $('count').className = `chip ${have.size === LINES.length ? 'ok' : 'off'}`;
  $('go').firstChild.textContent = reading ? 'PAUSE ' : have.size ? 'GO ON READING ' : 'START READING ';
  $('go').setAttribute('aria-pressed', reading);
  $('back').disabled = !at;
  $('skip').disabled = at === LINES.length - 1;
  $('hear').disabled = !have.has(l.id);
  stage.classList.toggle('on', reading);
  for (const b of $('list').querySelectorAll('button[data-id]')) { const { id } = b.dataset; b.className = doubt.has(id) ? 'ask' : have.has(id) ? 'have' : ''; b.setAttribute('aria-current', id === l.id); b.title = have.has(id) ? 'Read. Click to hear it.' : 'Not read yet'; }
  localStorage.setItem('drone_voice_line', l.id);
}
function go(to, scroll = true) { at = Math.max(0, Math.min(LINES.length - 1, to)); ear?.fresh(); state(''); draw(); if (scroll) $('list').querySelector('[aria-current=true]')?.scrollIntoView({ block: 'nearest' }); }
function state(text, kind = '') { $('state').textContent = text || (reading ? 'READ IT NOW' : have.has(LINES[at].id) ? 'READ' : ''); $('state').className = kind; }

const row = (l) => { const b = document.createElement('button'), t = document.createElement('b'), n = document.createElement('span'); b.dataset.id = l.id; t.textContent = l.read; t.style.fontWeight = 'inherit'; n.textContent = l.id.endsWith('-end') ? 'at the end' : l.key ? '' : l.hint.split('.')[0].toLowerCase(); b.append(t, n); b.onclick = () => { pause(); go(LINES.indexOf(l), false); if (have.has(l.id)) hear(l.id); }; return b; };
/** The next take for something that happens. */
function another(what, id = null) {
  const its = LINES.filter((l) => l.id === `any-${what}` || l.id.startsWith(`any-${what}-`)), last = its.at(-1), n = id ? Number(id.split('-').at(-1)) : Math.max(...its.map((l) => Number(l.id.split('-')[2] ?? 1))) + 1;
  const l = { id: `any-${what}-${n}`, key: null, read: '(YOUR OWN WORDS)', hint: its[1].hint.replace('another one', `number ${n}`) };
  LINES.splice(LINES.indexOf(last) + 1, 0, l);
  $('list').querySelector(`[data-id="${last.id}"]`).after(row(l));
  return LINES.indexOf(l);
}
for (const s of SECTIONS) {
  const h = document.createElement('h2');
  h.textContent = s.name;
  $('list').append(h, ...s.lines.flatMap((l) => {
    const what = /^any-([a-z]+)-2$/.exec(l.id)?.[1];
    if (!what) return [row(l)];
    const more = document.createElement('button');
    more.className = 'more';
    more.textContent = 'ONE MORE';
    more.onclick = () => { const was = LINES[at], to = another(what); at = LINES.indexOf(was); go(to); };
    return [row(l), more];
  }));
}
$('which').append(...[['', 'THE WHOLE LIST'], ...SECTIONS.map((s, i) => [String(i), `ONLY: ${s.name}`])].map(([v, t]) => new Option(t, v)));

// ------------------------------------------------- listening

const ears = { on: true, ctx: null, all: null, click() {}, wake() { if (!this.ctx) { this.ctx = new AudioContext(); this.all = this.ctx.createGain(); this.all.connect(this.ctx.destination); } this.ctx.resume(); } };
const radio = new Radio(ears);
const fetched = async (id) => new Uint8Array(await (await api(`voice?name=${id}`)).arrayBuffer());

async function hear(id) { ears.wake(); await radio.learn(id, fetched); radio.piece(id); }
for (const [name, text] of TESTS) {
  const b = document.createElement('button');
  b.textContent = name;
  b.onclick = async () => {
    pause();
    ears.wake();
    $('said').textContent = plain(text);
    await Promise.all([...have].map((id) => radio.learn(id, fetched)));
    if (!radio.say(text)) $('said').textContent = 'Somebody is still talking.'; else if (!radio.own) $('said').textContent += ' (The computer says it: some of its words have not been read yet.)';
  };
  $('tests').append(b);
}

/** Whole sentences of one voice, if there is a store of them (tools/voice_store.mjs): who talks is a matter of taste then. */
async function store() {
  const get = async (path) => (await api(path)).arrayBuffer();
  radio.store(JSON.parse(new TextDecoder().decode(await get('voice?bank=1'))), (a, b) => get(`voice?from=${a}&to=${b}`));
  $('who').hidden = false;
  $('stored').textContent = `${radio.stored.toLocaleString('en-US')} sentences are in the store. What is not in there is put together from them.`;
  $('talks').value = radio.talks = localStorage.getItem('drone_talks') === 'mine' ? 'mine' : 'all';
  $('talks').onchange = () => { radio.talks = $('talks').value; localStorage.setItem('drone_talks', radio.talks); $('joke').disabled = radio.talks === 'mine'; };
  $('joke').disabled = radio.talks === 'mine';
  $('joke').onclick = () => { pause(); ears.wake(); const all = radio.stories; $('said').textContent = radio.moment(all[Math.floor(Math.random() * all.length)], 0) ? radio.story : 'Somebody is still talking.'; };
}

// ------------------------------------------------- the microphone

/** Hears when somebody starts to speak and when they are done. done(samples): one line. */
class Ear {
  #all = new Float32Array(RATE * 30); // the last 30 seconds, in a circle
  #n = 0;
  #frames = []; // how loud the last seconds were
  #since = null;
  #quiet = 0;
  noise = null; // how the room sounds when nobody speaks
  #still = new Float32Array(RATE); // the last second of that
  #stills = 0;
  level = -90;
  floor = -60;
  speaking = false;
  clipped = 0;

  async open(id) {
    this.close();
    this.stream = await navigator.mediaDevices.getUserMedia({ audio: { deviceId: { exact: id || 'default' }, echoCancellation: false, noiseSuppression: false, autoGainControl: false, channelCount: 1 } }).catch((err) => { if (id || err.name === 'NotAllowedError') throw err; return navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } }); }); // "default" is the one of Windows. Without it Chrome takes the one it likes
    this.name = this.stream.getAudioTracks()[0].label.replace(/^(Default|Communications) - /, '').replace(/ \([0-9a-f]{4}:[0-9a-f]{4}\)$/i, '');
    this.noise = null;
    this.ctx = new AudioContext({ sampleRate: RATE });
    const code = 'registerProcessor("ear", class extends AudioWorkletProcessor { b = new Float32Array(240); n = 0; process([[x]]) { if (x) for (const v of x) { this.b[this.n++] = v; if (this.n === 240) { this.port.postMessage(this.b); this.n = 0; } } return true; } })', url = URL.createObjectURL(new Blob([code], { type: 'text/javascript' }));
    await this.ctx.audioWorklet.addModule(url);
    URL.revokeObjectURL(url);
    const node = new AudioWorkletNode(this.ctx, 'ear', { numberOfOutputs: 0 });
    node.port.onmessage = ({ data }) => this.#hear(data);
    this.ctx.createMediaStreamSource(this.stream).connect(node);
  }
  close() { this.stream?.getTracks().forEach((t) => t.stop()); this.ctx?.close(); this.stream = this.ctx = null; }
  /** Whatever was heard until now does not count. */
  fresh() { this.#since = null; this.#quiet = 0; this.speaking = false; }

  #hear(x) { // 10 ms
    let s = 0, most = 0, mean = 0;
    for (const v of x) mean += v / x.length;
    for (const v of x) { s += (v - mean) ** 2; most = Math.max(most, Math.abs(v)); this.#all[this.#n++ % this.#all.length] = v; }
    this.level = 10 * Math.log10(s / x.length + 1e-9);
    if (most > 0.985) this.clipped = performance.now();
    this.#frames.push(this.level);
    if (this.#frames.length > 500) this.#frames.shift();
    if (this.#n % (RATE / 4) < x.length) { const f = [...this.#frames].sort((a, b) => a - b); this.floor = Math.max(-78, f[Math.floor(f.length * 0.12)]); }
    if (this.level < this.floor + 5 && !this.speaking) { // nobody speaks: this is how the microphone and the room sound
      for (const v of x) this.#still[this.#stills++ % RATE] = v - mean;
      if (this.#stills >= RATE / 2 && this.#stills % (RATE / 2) < x.length) this.noise = noiseOf(this.#stills >= RATE ? this.#still : this.#still.subarray(0, this.#stills));
    }
    if (!reading) return;
    const now = this.#n;
    if (this.#since === null) { this.#loud = this.level > this.floor + 13 ? (this.#loud ?? 0) + 1 : 0; if (this.#loud >= 6) { this.#since = now - 6 * x.length; this.#quiet = 0; this.speaking = true; } return; }
    this.#quiet = this.level > this.floor + 7 ? 0 : this.#quiet + 1;
    const long = LINES[at].key ? 55 : 110; // whoever says something of their own may think for a moment
    if (this.#quiet < long && now - this.#since < RATE * 14) return;
    const from = Math.max(0, this.#since - RATE * 0.25), n = Math.min(now - from, this.#all.length), out = Float32Array.from({ length: n }, (_, i) => this.#all[(now - n + i) % this.#all.length]);
    this.fresh();
    this.done?.(out);
  }
  #loud = 0;
}

async function keep(line, x, noise) {
  if (noise) x = clean(x, noise);
  const found = parts(x, RATE, { gap: 1.2 });
  if (!found.length || found.reduce((n, [a, b]) => n + b - a, 0) < RATE * 0.18) return false;
  const y = even(snip(x, RATE, [found[0][0], found.at(-1)[1]]), RATE);
  busy++;
  try { await api(`voice?name=${line.id}`, { method: 'POST', body: wav(y, RATE) }); gone(false); } finally { busy--; }
  have.add(line.id);
  doubt.delete(line.id);
  radio.forget(line.id);
  return true;
}

async function start() {
  try {
    ear ??= new Ear();
    if (!ear.ctx) await ear.open($('mic').value);
    ear.done = async (x) => {
      const line = LINES[at];
      if (!(await keep(line, x, ear.noise).catch((err) => { gone(true); state(`Not kept: ${err.message}`, 'late'); pause(); return false; }))) return;
      if (LINES[at] !== line) return draw();
      stage.classList.add('good');
      state('GOT IT');
      await sleep(240);
      stage.classList.remove('good');
      if (at < LINES.length - 1) go(at + 1); else { pause(); state('THAT WAS ALL OF THEM. THANK YOU.'); draw(); }
    };
    reading = true;
    ear.fresh();
    await microphones();
  } catch (err) { reading = false; state(err.name === 'NotAllowedError' ? 'The browser may not use the microphone. Click the icon left of the address.' : `No microphone: ${err.message}`, 'late'); draw(); return; }
  state('');
  draw();
}
function pause() { if (!reading) return; reading = false; state(''); draw(); }

async function microphones() {
  const all = (await navigator.mediaDevices.enumerateDevices()).filter((d) => d.kind === 'audioinput' && d.deviceId !== 'communications'), now = $('mic').value;
  if (!all.some((d) => d.label)) return;
  $('mic').replaceChildren(...all.map((d) => new Option(d.deviceId === 'default' ? `as in Windows: ${d.label.replace(/^Default - /, '')}` : d.label, d.deviceId === 'default' ? '' : d.deviceId)));
  $('mic').value = [...$('mic').options].some((o) => o.value === now) ? now : '';
}
$('mic').onchange = async () => { localStorage.setItem('drone_voice_mic', $('mic').value); if (ear?.ctx) { ear.close(); if (reading) await start(); } };

{ // how loud it is: gray is the room, green is right
  const c = $('level'), g = c.getContext('2d'), color = (name) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  let shown = -80, best = -80, was = '';
  const frame = () => {
    requestAnimationFrame(frame);
    const on = Boolean(ear?.ctx), level = on ? ear.level : -80, x = (v) => Math.max(0, Math.min(1, (v + 72) / 72)) * c.width;
    shown = level > shown ? level : shown + (level - shown) * 0.12;
    best = Math.max(shown, best - 0.15);
    const key = `${shown.toFixed(1)}${best.toFixed(1)}${on}${document.documentElement.dataset.theme}`;
    if (key === was) return;
    was = key;
    g.clearRect(0, 0, c.width, c.height);
    if (!on) return;
    g.fillStyle = color('--border');
    g.fillRect(x(-36), 0, x(-8) - x(-36), 8); // the good part
    g.fillStyle = color(best > -4 ? '--caution' : best > -40 ? '--ok' : '--muted');
    g.fillRect(0, 14, x(shown), c.height - 20);
    g.fillStyle = color('--bright');
    g.fillRect(x(best), 12, 3, c.height - 16);
    stage.classList.toggle('hears', reading && ear.speaking);
    const loud = performance.now() - ear.clipped < 1500, soft = reading && best > ear.floor + 10 && best < -46;
    if ($('heard').textContent !== `IT HEARS: ${ear.name}`) $('heard').textContent = `IT HEARS: ${ear.name}`;
    $('advice').textContent = loud ? 'Too loud: a bit farther away.' : soft ? 'Very quiet: come closer.' : ear.floor > -42 ? 'It is noisy here. The quieter the room, the better the cut.' : 'Read what you see, the way you said it at work. When you stop, the next line comes by itself.';
    $('advice').className = `small${loud || soft ? ' late' : ''}`;
  };
  frame();
}

// ------------------------------------------------- one long file from a phone

/** What is said in every part, if there is somebody on this computer who can listen. */
async function listen(x, all, tell) {
  const n = Math.floor(x.length * 2 / 3), y = new Int16Array(n), head = new TextEncoder().encode(JSON.stringify({ parts: all.map((p) => p.map((v) => Math.round(v * 2 / 3))) }));
  for (let i = 0; i < n; i++) { const p = i * 1.5, k = Math.floor(p); y[i] = Math.max(-1, Math.min(1, (x[k] + (x[k + 1] ?? 0)) / 2)) * 32767; }
  tell(`Listening to ${all.length} pieces. This takes about 20 seconds...`);
  busy++;
  try { return (await (await api('hear', { method: 'POST', body: new Blob([Uint32Array.of(head.length), head, y]) })).json()).heard; } catch (err) { if (!/no listener/.test(err.message)) console.warn(err); return null; } finally { busy--; }
}

async function phone(file) {
  pause();
  const tell = (text, late = false) => { $('found').textContent = text; $('found').className = late ? 'late' : ''; };
  tell(`Looking for the lines in ${file.name}...`);
  await sleep(30);
  try {
    const x = (await new OfflineAudioContext(1, RATE, RATE).decodeAudioData(await file.arrayBuffer())), one = x.getChannelData(0).slice(), lines = $('which').value ? SECTIONS[Number($('which').value)].lines : LINES;
    if (x.numberOfChannels > 1) { const b = x.getChannelData(1); for (let i = 0; i < one.length; i++) one[i] = (one[i] + b[i]) / 2; }
    const all = parts(one, RATE), heard = all.length ? await listen(one, all, tell) : null, found = match(all, lines, RATE, heard), good = found.filter(Boolean).length;
    if (good < Math.min(3, lines.length)) return tell('I hear no lines in there. Is it the right file?', true);
    const gaps = all.slice(1).map(([a], i) => [all[i][1] + RATE * 0.05, a - RATE * 0.03]).filter(([a, b]) => b - a > RATE * 0.12), quiet = gaps.length ? Float32Array.from(gaps.flatMap(([a, b]) => Array.from(one.subarray(a, b))).slice(0, RATE * 20)) : null, through = wet(one, RATE), still = quiet && !through && clean(one, noiseOf(quiet)); // what one hears between the lines is the noise
    for (let i = 0; i < lines.length; i++) {
      if (!found[i]) continue;
      if (i % 8 === 0) tell(`Keeping line ${i + 1} of ${lines.length}...`);
      await api(`voice?name=${lines[i].id}`, { method: 'POST', body: wav(even(snip(still || one, RATE, [found[i].from, found[i].to]), RATE), RATE, through) });
      have.add(lines[i].id);
      radio.forget(lines[i].id);
      if (found[i].sure < (heard ? 0.6 : 0.45)) doubt.add(lines[i].id); else doubt.delete(lines[i].id);
    }
    const left = lines.length - good, ask = lines.filter((l) => doubt.has(l.id)).length;
    tell(`${good} of ${lines.length} lines found.${left ? ` ${left} were not in there.` : ''}${ask ? ` ${ask} have a question mark: click them and listen.` : ''}`, Boolean(left || ask));
    draw();
  } catch (err) { tell(`That did not work: ${err.message}`, true); }
}
$('file').onchange = () => { if ($('file').files[0]) phone($('file').files[0]); $('file').value = ''; };
for (const kind of ['dragover', 'dragleave', 'drop']) addEventListener(kind, (e) => { e.preventDefault(); $('phone').classList.toggle('over', kind === 'dragover'); if (kind === 'drop' && e.dataTransfer.files[0]) phone(e.dataTransfer.files[0]); });

// ------------------------------------------------- buttons and keys

$('go').onclick = () => (reading ? pause() : start());
$('back').onclick = () => go(at - 1);
$('skip').onclick = () => go(at + 1);
$('hear').onclick = () => hear(LINES[at].id);
addEventListener('keydown', (e) => {
  if (e.target.matches('select,input') || e.repeat || e.ctrlKey || e.altKey || e.metaKey) return;
  const what = { ' ': $('go'), ArrowLeft: $('back'), ArrowRight: $('skip'), Enter: e.target.matches('button,a') ? null : $('hear') }[e.key];
  if (!what) return;
  e.preventDefault();
  if (!what.disabled) what.click();
});
addEventListener('beforeunload', (e) => { if (busy) e.preventDefault(); });

coldbricksThemes(document.querySelector('[data-theme-select]')); // from the page
window.voicePage = { have, get at() { return at; }, get ear() { return ear; }, radio, phone, go };
draw();
state('');
try { const { voice, rooms, bank } = await (await api('voice')).json(); if (bank) store().catch((err) => console.warn('the store of sentences', err)); for (const id of Object.keys(voice)) { have.add(id); if (!LINES.some((l) => l.id === id)) { const what = /^any-([a-z]+)-\d+$/.exec(id)?.[1]; if (what && LINES.some((l) => l.id === `any-${what}-2`)) another(what, id); else have.delete(id); } } radio.rooms(rooms, async (name) => (await fetch(`sounds/${name}.mp3`)).arrayBuffer()); if (have.size && have.size < LINES.length && have.has(LINES[at].id)) at = LINES.findIndex((l) => !have.has(l.id)); } catch { gone(true); }
go(at);
