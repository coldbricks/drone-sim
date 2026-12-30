// A voice as a store of whole sentences, with the time of every word in them. A new sentence is put together from the fewest and longest pieces of the old ones, cut where the speaker takes a breath anyway,
// and with the right melody: the end of a sentence comes from the end of a sentence. With enough of them nobody hears that it was never said in one go. data/voice_bank/ holds one, if somebody has made it.
import { aloud, tokens } from './phrases.js';

const DIGIT = new Set('ZERO ONE TWO THREE FOUR FIVE SIX SEVEN EIGHT NINER'.split(' '));
const COMMA = 1, END = 2;
/** How much it costs when a piece was followed by something else than it is now: [what is wanted][what it was]. 0: the next word, 1: a comma, 2: the end. */
const TAIL = [[0, 1.6, 2.6], [1.6, 0, 1.1], [2.6, 1.3, 0]];
const SHUT = /^(F|H|S|C|K|P|Q|T(?!H)|J|X|Z)/, EDGE = 0.03, LAST = 0.06; // words that begin with a hiss or with the mouth closed: a cut before them is in a moment of quiet. How much of a take lies before its first word and after its last one, in seconds: that much voice_store.mjs leaves there
const PIECE = 1, INSIDE = 1.3, LOUD = 1.6, LUCK = 0.4, GROUP = 1.1, SEAMS = new Set(['AT', 'GUSTS', 'RUNWAY', 'HEADING', 'UNTIL', 'FROM', 'CONTACT', 'POINT', 'APPROACH', 'ADVISE']); // each piece, one more if it begins in the middle of a phrase, a cut where the voice is loud, less before one of these words, a little chance, so that it does not always sound the same, and a cut in the middle of a number

export class Bank {
  #sentences = 0;
  #words = []; // of all sentences in a row: { w, stop, a, b: from where to where, i, o: how loud it is at both cuts, first }
  #at = new Map(); // word: where it is found
  moments = new Map(); // what: [{ a, b, text }]

  /** said: [{ t: the sentence, c: [from, to, loud at the beginning, loud at the end] for every word, w: what it is for }]. rate: samples in a second. */
  constructor({ rate, said }) {
    this.rate = rate;
    this.#sentences = said.length;
    said.forEach(({ t, c, w: what }, s) => {
      const lo = Math.max(0, c[0] - Math.round(EDGE * rate)), hi = Math.min(said[s + 1] ? said[s + 1].c[0] - Math.round(EDGE * rate) : Infinity, c.at(-3) + Math.round(LAST * rate)); // what belongs to this take
      if (what) { if (!this.moments.has(what)) this.moments.set(what, []); this.moments.get(what).push({ a: c[0], b: c.at(-3), lo, hi, text: t }); return; }
      tokens(t).forEach(({ w, stop }, k) => {
        const [a, b, i, o] = c.slice(4 * k, 4 * k + 4);
        if (!this.#at.has(w)) this.#at.set(w, []);
        if (i >= 0) this.#at.get(w).push(this.#words.length); // less than nothing: it was not said well enough
        this.#words.push({ w, stop, a, b, i: Math.abs(i), o, bad: i < 0, first: k === 0, lo, hi });
      });
    });
  }

  get size() { return this.#sentences; }

  /** What this voice makes of {this|that}: the first that it can say. */
  words(text) { return text.replace(/\{([^{}]*)\}/g, (_, list) => { const all = list.split('|'); return all.find((t) => tokens(aloud(t)).every(({ w }) => this.#at.get(w)?.length)) ?? all[0]; }); }

  /** The pieces of a sentence: [{ a, b, stop, lo, hi }], in samples, or null if there is a word nobody has said. lo, hi: what around it belongs to the same take. {this|that}: see words(). luck: 0 to 1. Its `cost` says how well it can be said: the fewer pieces the less. */
  find(text, luck = Math.random) {
    const want = tokens(aloud(this.words(text))), n = want.length, words = this.#words, digit = (w) => DIGIT.has(w);
    if (!n || want.some(({ w }) => !this.#at.get(w)?.length)) return null;
    want[n - 1].stop = END;
    const best = Array.from({ length: n + 1 }, (_, i) => ({ cost: i === n ? 0 : Infinity }));
    for (let i = n - 1; i >= 0; i--) {
      const fresh = i === 0 || want[i - 1].stop > 0;
      for (const p of this.#at.get(want[i].w)) {
        const before = words[p].first || words[p - 1].stop > 0;
        const head = PIECE + (fresh ? (before ? 0 : 1.2) : INSIDE * (SEAMS.has(want[i].w) ? 0.4 : 1) * (SHUT.test(want[i].w) ? 0.6 : 1) + (digit(want[i].w) && digit(want[i - 1].w) ? GROUP * (i + 1 < n && want[i].stop === 0 && digit(want[i + 1].w) ? 1 : 0.5) : 0) + (before ? 0.9 : 0)) + LOUD * words[p].i + LUCK * luck();
        for (let k = 0; i + k < n; k++) {
          const x = words[p + k], y = want[i + k];
          if (!x || x.w !== y.w || x.bad || (k && x.first)) break;
          const cost = head + TAIL[y.stop][x.stop] + LOUD * x.o + best[i + k + 1].cost;
          if (cost < best[i].cost) best[i] = { cost, p, n: k + 1 };
          if (x.stop !== y.stop && (x.stop === 0 || y.stop === 0)) break; // it goes on differently from here
        }
      }
      if (best[i].cost === Infinity) return null;
    }
    const out = [];
    for (let i = 0; i < n; i += best[i].n) { const { p, n: k } = best[i]; out.push({ a: words[p].a, b: words[p + k - 1].b, stop: want[i + k - 1].stop, lo: words[p].lo, hi: words[p].hi, words: want.slice(i, i + k).map((x) => x.w).join(' ') }); }
    out.cost = best[0].cost;
    return out;
  }
}
export { COMMA, END };
