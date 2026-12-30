// What a controller says, cut into pieces that somebody can read aloud once, so that the radio has a real voice: which lines there are, how a sentence is said digit by digit (FAA Order JO 7110.65, 2-4-17), and which pieces make one.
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

/** A sentence can say {ALBANY TOWER|TOWER}: the first if somebody has read it, or the next one. On the screen it is always the first. */
export const plain = (text) => text.replace(/\{([^|{}]*)[^{}]*\}/g, '$1');

const line = (key, read = key, hint = '') => ({ id: key.toLowerCase().replace(/'/g, '').replace(/[^a-z0-9]+/g, '-'), key, read, hint });
const numbers = (from, to, word, one = word) => DIGITS.slice(from, to + 1).map((d, i) => line(`${d} ${from + i === 1 ? one : word}`));
/** Things that happen: whatever somebody wants to say to that. More than one take is fine, one of them is played. */
export const MOMENTS = [
  ['crash', 'YOU CRASH', 'COLDBRICKS ONE, RADAR CONTACT LOST.'],
  ['house', 'A HOUSE COMES DOWN', 'COLDBRICKS ONE... SAY INTENTIONS?'],
  ['big', 'THE BIG ONE GOES OFF', 'ALL AIRCRAFT, STAND BY.'],
  ['high', 'THE DRONE COMES APART, TOO HIGH', 'COLDBRICKS ONE, SAY ALTITUDE.'],
  ['fast', 'YOU FLY OVER 300 MILES AN HOUR', 'COLDBRICKS ONE, SAY AIRSPEED. NEVER MIND.'],
  ['landed', 'A GOOD LANDING', 'COLDBRICKS ONE, NICE LANDING.'],
  ['car', 'YOU HIT A CAR ON THE ROAD', "COLDBRICKS ONE, THAT WAS SOMEBODY'S CAR."],
].flatMap(([id, when, read]) => [ // more of them: any-crash-3, any-crash-4 and so on
  { id: `any-${id}`, key: null, read, hint: `WHEN ${when}. Say what you like, this is only an idea.` }, { id: `any-${id}-2`, key: null, read: 'SOMETHING ELSE', hint: `WHEN ${when}, another one. Or go on to the next.` }]);

/** Everything there is to read, the most useful first. id: the name of the file, key: the words in a sentence, read: what to say, hint. */
export const SECTIONS = [
  { name: 'TRAFFIC ALERT', lines: [
    line('TRAFFIC ALERT'), line('COLDBRICKS ONE'), line('DESCEND IMMEDIATELY'), line('CLIMB IMMEDIATELY'), line('TYPE UNKNOWN'), line('LESS THAN A MILE'), ...numbers(1, 6, 'MILES', 'MILE'),
    ...HOURS.slice(1).map((h) => line(`${h} O'CLOCK`)),
    ...['NORTH', 'NORTHEAST', 'EAST', 'SOUTHEAST', 'SOUTH', 'SOUTHWEST', 'WEST', 'NORTHWEST'].map((d) => line(`${d}BOUND`)),
    ...numbers(1, 9, 'THOUSAND'), ...numbers(1, 9, 'HUNDRED')] },
  { name: 'NUMBERS', lines: [
    ...DIGITS.map((d) => line(d, d, 'in the middle of a number: the voice stays up')), ...DIGITS.map((d) => ({ ...line(d, d, 'the last one of a number: the voice goes down'), id: `${d.toLowerCase()}-end` }))] },
  { name: 'LANDING', lines: [
    line('FROM THE RUNWAY'), line('FLY HEADING'), line('MAINTAIN'), line('UNTIL ESTABLISHED ON THE FINAL APPROACH COURSE'), line('CLEARED RNAV RUNWAY', 'CLEARED R-NAV RUNWAY'), line('APPROACH'), line('LEFT'), line('RIGHT'), line('CENTER'),
    line('TOWER'), line('ALBANY TOWER'), line('WIND'), line('AT'), line('WIND CALM'), line('WIND VARIABLE AT'), line('RUNWAY'), line('CLEARED TO LAND'), line('GO AROUND')] },
  { name: 'WHEN SOMEBODY FLIES WHERE THEY SHOULD NOT', lines: [
    line('POSSIBLE PILOT DEVIATION'), line('ADVISE YOU CONTACT'), line('THE TOWER'), line('ALBANY APPROACH'), line('YOU ARE IN'), line('RESTRICTED AIRSPACE'), line('SOMEBODY IS ALREADY ON THE WAY')] },
  { name: 'WHAT THE OTHERS FLY', lines: [
    line('BOEING SEVEN THREE SEVEN', 'BOEING SEVEN THIRTY-SEVEN'), line('AIRBUS A THREE TWO ZERO', 'AIRBUS THREE TWENTY'), line('AIRBUS A THREE TWO ONE', 'AIRBUS THREE TWENTY-ONE'), line('EMBRAER ONE SEVEN FIVE', 'EMBRAER ONE SEVENTY-FIVE'), line('REGIONAL JET'), line('SKYHAWK'), line('CIRRUS'), line('CHEROKEE'), line('GULFSTREAM'), line('KING AIR'), line('BLACK HAWK'), line('HELICOPTER'), line('HERCULES'), line('GLOBEMASTER')] },
  { name: 'ANYTHING YOU LIKE', lines: MOMENTS },
];
export const LINES = SECTIONS.flatMap((s) => s.lines);
const BY_KEY = new Map(LINES.filter((l) => l.key && !l.id.endsWith('-end')).map((l) => [l.key, l.id])), LONGEST = Math.max(...[...BY_KEY.keys()].map((k) => k.split(' ').length));

const ENDS = new Set(LINES.filter((l) => l.id.endsWith('-end')).map((l) => l.id));
const words = (text) => [...spoken(text).matchAll(/([A-Z'-]+)([,.?!]*)/g)].map(([, w, stop]) => ({ w, stop: /[.?!]/.test(stop) ? 2 : stop ? 1 : 0 }));

/** The pieces for a sentence: [{ id, stop }], or null if one of them was never read. has(id): is there one? stop: a comma (1) or the end of a sentence (2) comes after it. */
export function pieces(text, has) {
  let known = true;
  const flat = text.replace(/\{([^{}]*)\}/g, (_, list) => { const all = list.split('|'), good = all.find((t) => pieces(t, has)); known &&= good !== undefined; return good ?? all[0]; });
  if (!known) return null;
  const all = words(flat), out = [];
  for (let i = 0; i < all.length;) {
    let n = Math.min(LONGEST, all.length - i), id = null;
    for (; n > 0; n--) {
      const part = all.slice(i, i + n);
      if (part.slice(0, -1).some((x) => x.stop)) continue;
      id = BY_KEY.get(part.map((x) => x.w).join(' '));
      const last = `${part[0].w.toLowerCase()}-end`;
      if (n === 1 && ENDS.has(last) && (part[0].stop || i + 1 === all.length) && has(last)) id = last;
      if (id && has(id)) break;
    }
    if (!n) return null;
    i += n;
    out.push({ id, stop: i === all.length ? 2 : all[i - 1].stop });
  }
  return out;
}
