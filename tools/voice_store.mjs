// Makes the store of sentences the controller talks from (src/bank.js): every sentence through the radio, one after the other in one file, and a list of where every word is.
//   node tools/voice_store.mjs times.json [more.json ...] [--stories stories.json] [--by XX] [--out data/voice_bank]
// times.json comes from tools/voice_times.py. stories.json: { "crash": ["COLDBRICKS ONE, SAY NUMBER OF PIECES.", ...], "landed": [...] } are sentences that are said as they are when that happens; the names are those of aside2() in src/main.js.
// --by: the initials the controller signs with, on the radar. What comes out stays in data/, and that never goes to GitHub.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { radio, unwav } from '../src/voice.js';

const RATE = 12000, SURE = 0.3; // samples in a second. Words the aligner is less sure of than this are not used for anything new
const LETTERS = /^(DFW|TSTC|CWA|HCF|D-O-T|V-F-R|UH)$/i; // it never is sure of these: they are letters, not words

const args = process.argv.slice(2), option = (name, or) => { const i = args.indexOf(`--${name}`); return i < 0 ? or : args.splice(i, 2)[1]; };
const out = resolve(option('out', join(import.meta.dirname, '../data/voice_bank'))), by = option('by', ''), stories = option('stories', null);
if (!args.length) throw new Error('node tools/voice_store.mjs times.json [--stories stories.json] [--by XX]');

const plain = (text) => text.replace(/\[[^\]]*\]/g, ' ').replace(/\s+/g, ' ').trim();
const what = new Map(Object.entries(stories ? JSON.parse(readFileSync(stories, 'utf8')) : {}).flatMap(([name, list]) => list.map((text) => [plain(text), name])));

/** Half as many samples: everything over 5 kHz goes first, so that it does not come back lower. */
const SIDE = 48, LOW = Float64Array.from({ length: 2 * SIDE + 1 }, (_, i) => {
  const k = i - SIDE, f = 2 * 5000 / (2 * RATE), soft = 0.42 + 0.5 * Math.cos(Math.PI * k / SIDE) + 0.08 * Math.cos(2 * Math.PI * k / SIDE);
  return soft * (k ? Math.sin(Math.PI * f * k) / (Math.PI * k) : f);
});
function half(x) {
  const y = new Int16Array(x.length >> 1);
  for (let i = 0; i < y.length; i++) {
    let sum = 0;
    for (let k = -SIDE; k <= SIDE; k++) sum += LOW[k + SIDE] * (x[2 * i + k] ?? 0);
    y[i] = Math.max(-32767, Math.min(32767, Math.round(sum * 32767)));
  }
  return y;
}

const takes = new Map(), take = (name) => { if (!takes.has(name)) takes.set(name, unwav(readFileSync(name))); return takes.get(name); };
const parts = [], said = [];
let at = 0, words = 0, weak = 0;
for (const { name, text, words: list } of args.flatMap((file) => JSON.parse(readFileSync(file, 'utf8')))) {
  const { x, rate } = take(name), story = what.get(text), c = [];
  if (rate !== 2 * RATE) throw new Error(`${name}: ${2 * RATE} samples in a second, please`);
  const from = Math.max(0, list[0][2] - 0.03 * rate), to = Math.min(x.length, list.at(-1)[3] + 0.06 * rate), made = half(radio(x.slice(from, to), rate));
  for (const [word, , a, b, before, after, sure] of list) {
    const bad = !story && sure < SURE && word.length > 1 && !LETTERS.test(word);
    words++;
    weak += bad;
    c.push(at + Math.max(0, Math.round((a - from) / 2)), at + Math.min(made.length, Math.round((b - from) / 2)), bad ? -Math.max(0.01, before) : before, after);
  }
  said.push({ t: text.toUpperCase(), c, ...(story && { w: story }) });
  parts.push(made);
  at += made.length;
}

const all = new Int16Array(at);
let o = 0;
for (const p of parts) { all.set(p, o); o += p.length; }
mkdirSync(out, { recursive: true });
writeFileSync(join(out, 'voice.raw'), new Uint8Array(all.buffer));
writeFileSync(join(out, 'index.json'), JSON.stringify({ rate: RATE, ...(by && { by }), said }));
console.log(`${said.length} sentences, ${words} words (${weak} not sure enough), ${said.filter((s) => s.w).length} stories, ${(at / RATE / 60).toFixed(1)} minutes, ${(2 * at / 1e6).toFixed(1)} MB: ${out}`);
