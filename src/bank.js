// A voice as a store of whole sentences, with the time of every word in them. A new sentence is put together from the fewest and longest pieces of the old ones, cut where the speaker takes a breath anyway,
// and with the right melody: the end of a sentence comes from the end of a sentence. With enough of them nobody hears that it was never said in one go. data/voice_bank/ holds one, if somebody has made it.
import { aloud, tokens } from './phrases.js';

const COMMA = 1, END = 2;
/** How much it costs when a piece was followed by something else than it is now: [what is wanted][what it was]. 0: the next word, 1: a comma, 2: the end. */
const TAIL = [[0, 1.6, 2.6], [1.6, 0, 1.1], [2.6, 1.3, 0]];
const PIECE = 1, INSIDE = 1.3, LOUD = 1.6, LUCK = 0.4, SEAMS = new Set(['AT', 'GUSTS', 'RUNWAY', 'HEADING', 'UNTIL', 'FROM', 'CONTACT', 'POINT', 'APPROACH', 'ADVISE']); // each piece, one more if it begins in the middle of a phrase, a cut where the voice is loud, less before one of these words, and a little chance, so that it does not always sound the same

export class Bank {
  #sentences = 0;
  #words = []; // of all sentences in a row: { w, stop, a, b: from where to where, i, o: how loud it is at both cuts, first }
  #at = new Map(); // word: where it is found
  moments = new Map(); // what: [{ a, b, text }]

  /** said: [{ t: the sentence, c: [from, to, loud at the beginning, loud at the end] for every word, w: what it is for }]. rate: samples in a second. */
  constructor({ rate, said }) {
    this.rate = rate;
    this.#sentences = said.length;
    for (const { t, c, w: what } of said) {
      if (what) { if (!this.moments.has(what)) this.moments.set(what, []); this.moments.get(what).push({ a: c[0], b: c.at(-3), text: t }); continue; }
      tokens(t).forEach(({ w, stop }, k) => {
        const [a, b, i, o] = c.slice(4 * k, 4 * k + 4);
        if (!this.#at.has(w)) this.#at.set(w, []);
        if (i >= 0) this.#at.get(w).push(this.#words.length); // less than nothing: it was not said well enough
        this.#words.push({ w, stop, a, b, i: Math.abs(i), o, bad: i < 0, first: k === 0 });
      });
    }
  }

  get size() { return this.#sentences; }

  /** The pieces of a sentence: [{ a, b, stop }], in samples, or null if there is a word nobody has said. {this|that}: the first that is there. luck: 0 to 1. */
  find(text, luck = Math.random) {
    let known = true;
    const flat = text.replace(/\{([^{}]*)\}/g, (_, list) => { const all = list.split('|'), good = all.find((t) => tokens(aloud(t)).every(({ w }) => this.#at.get(w)?.length)); known &&= good !== undefined; return good ?? all[0]; });
    const want = known ? tokens(aloud(flat)) : [], n = want.length, words = this.#words;
    if (!n || want.some(({ w }) => !this.#at.get(w)?.length)) return null;
    want[n - 1].stop = END;
    const best = Array.from({ length: n + 1 }, (_, i) => ({ cost: i === n ? 0 : Infinity }));
    for (let i = n - 1; i >= 0; i--) {
      const fresh = i === 0 || want[i - 1].stop > 0;
      for (const p of this.#at.get(want[i].w)) {
        const before = words[p].first || words[p - 1].stop > 0;
        const head = PIECE + (fresh ? (before ? 0 : 1.2) : INSIDE * (SEAMS.has(want[i].w) ? 0.4 : 1) + (before ? 0.9 : 0)) + LOUD * words[p].i + LUCK * luck();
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
    for (let i = 0; i < n; i += best[i].n) { const { p, n: k } = best[i]; out.push({ a: words[p].a, b: words[p + k - 1].b, stop: want[i + k - 1].stop, words: want.slice(i, i + k).map((x) => x.w).join(' ') }); }
    return out;
  }
}
export { COMMA, END };
