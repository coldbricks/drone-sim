// What a controller says on the radio: the words as they are spoken, digit by digit (FAA Order JO 7110.65, 2-4-17), and the computer's own voice for them, with the click of a radio before and after. Whoever has a better voice lies it into web/sounds.
const DIGITS = ['ZERO', 'ONE', 'TWO', 'THREE', 'FOUR', 'FIVE', 'SIX', 'SEVEN', 'EIGHT', 'NINER'], HOURS = ['', 'ONE', 'TWO', 'THREE', 'FOUR', 'FIVE', 'SIX', 'SEVEN', 'EIGHT', 'NINE', 'TEN', 'ELEVEN', 'TWELVE'];
const each = (n) => [...String(n)].map((d) => DIGITS[d]).join(' ');

/** 5,800 is FIVE THOUSAND EIGHT HUNDRED, 12 O'CLOCK is TWELVE, and a 9 is a NINER. */
export function spoken(text) {
  return text.replace(/\b(\d{1,2}) O'CLOCK/g, (_, n) => `${HOURS[Number(n)]} O'CLOCK`)
    .replace(/\b(\d{1,3}),(\d{3})\b/g, (_, a, b) => `${each(a)} THOUSAND${b[0] === '0' ? '' : ` ${DIGITS[b[0]]} HUNDRED`}`)
    .replace(/\b(\d)00\b/g, (_, a) => `${DIGITS[a]} HUNDRED`)
    .replace(/(\d+)-(\d+)/g, (_, a, b) => `${each(a)}, ${each(b)}`)
    .replace(/\d+/g, each);
}

export class Radio {
  #last = 0;

  /** ears: for the click, and because it is quiet when they are off. */
  constructor(ears) { this.ears = ears; this.synth = globalThis.speechSynthesis; }

  /** Says it, unless somebody is still talking. plane: the calm voice in the cockpit, which waits until the radio is quiet. */
  say(text, plane = false) {
    const { synth, ears } = this, now = performance.now();
    if (!ears.on || !synth || (!plane && synth.speaking && now - this.#last < 15000)) return false;
    if (!plane) { this.#last = now; synth.cancel(); }
    const u = new SpeechSynthesisUtterance(spoken(text).toLowerCase()), all = synth.getVoices().filter((v) => /^en[-_]US/i.test(v.lang));
    Object.assign(u, { voice: all.find((v) => /guy|davis|andrew|mark|david/i.test(v.name)) ?? all[0] ?? null, rate: 1.22, pitch: 0.92, volume: 0.9, onend: () => ears.click(), onerror: () => {} });
    if (plane) { Object.assign(u, { voice: all.find((v) => /zira|aria|jenny|michelle|samantha/i.test(v.name)) ?? u.voice, rate: 1.05, pitch: 1, onend: null }); synth.speak(u); return true; }
    ears.click();
    setTimeout(() => synth.speak(u), 90);
    return true;
  }
}
