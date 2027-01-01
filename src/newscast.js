// What SKY ONE puts on the air when a replay is watched from up there: a strip like on television, with what happened, what it has cost so far, and a line that crawls along under it. Draws onto any 2D canvas, on the page as well as into a clip.
const BY = { CRASH: 'DRONE CRASHES INTO', BOMB: 'BOMB HITS', METEOR: 'METEOR HITS', MISSILE: 'MISSILE HITS', AIRSTRIKE: 'AIRSTRIKE HITS', EARTHQUAKE: 'EARTHQUAKE ROCKS', FLARE: 'FIRE AT' };
/** The line in large letters. arm: what was thrown, what: what it hit. */
export const headline = (arm, what) => (arm ? `${BY[arm] ?? (/TONS?$/.test(arm) ? `${arm} OF STEEL HIT` : `${arm} HITS`)} ${what}` : `${what} COMES APART`);
const WORDS = { house: 'HOUSE', flats: 'APARTMENT BUILDING', shed: 'GARAGE', office: 'OFFICE BUILDING', works: 'FACTORY', shop: 'STORE', school: 'SCHOOL', church: 'CHURCH', parking: 'PARKING GARAGE', canopy: 'GAS STATION', bridge: 'BRIDGE', tank: 'TANK', '': 'BUILDING' };
/** What a building is called on the air. name: its own, if it has one, kind: what the map says it is, plan: how ours was drawn. */
export const called = ({ name = '', kind = '', plan = '' } = {}) => (name || (WORDS[plan === 'tank' ? plan : kind ?? ''] ?? kind)).toUpperCase();
export const dollars = (v) => `$${Math.round(v).toLocaleString('en-US')}`;

export const CRAWL = [
  'WITNESS: "IT WAS THERE A MINUTE AGO"',
  'NOBODY WAS HURT. THE ARCHITECT IS SITTING DOWN',
  'DRONE PILOT: "I ONLY LOOKED AWAY FOR A SECOND"',
  'TRAFFIC: EXPECT DELAYS. EXPECT A LOT OF THEM',
  'POLICE ARE LOOKING FOR A VERY SMALL AIRCRAFT',
  'WEATHER: CLEAR, WITH FALLING BRICKS IN THE AFTERNOON',
  'CITY ENGINEER: "THAT IS NOT HOW WE USUALLY DO IT"',
  'INSURANCE COMPANIES HAVE STOPPED ANSWERING THE PHONE',
  'LOCAL CRANE COMPANY REPORTS A RECORD DAY',
  'SPORTS: THE WRECKING BALL LEADS, 1 TO 0',
  'MAYOR ASKS FOR PATIENCE, AND FOR A NEW BUILDING',
  'HARDWARE STORES ARE OUT OF EVERYTHING',
];
const HIGH = [40, 84, 34], EDGE = 22, BETWEEN = '   \u2022   '; // how high its three rows are, and the room beside the letters, for a picture that is 1080 high
export const DEEP = HIGH.reduce((a, b) => a + b);

/** A size at which it fits into so much room. */
function fit(c, text, font, size, room) {
  c.font = font(size);
  const w = c.measureText(text).width;
  return w > room ? Math.max(0.45 * size, size * room / w) : size;
}

/** Draws the strip. x, y: its upper left corner, w: how wide it is, u: how large 1/1080 of the picture is.
 *  told: { head, cost: dollars, clock: what a watch says, s: the second of the film, first: with which line the crawl begins }, look: { font, alarm, onAlarm, brand, onBrand, text, bright, muted, panel, recess, border } */
export function strip(c, x, y, w, u, { head, cost, clock, s = 0, first = 0 }, look) {
  const font = (size, heavy = 700) => `${heavy} ${(size * u).toFixed(1)}px ${look.font}`, e = EDGE * u, [a, b, d] = HIGH.map((v) => v * u);
  const wide = (text, size, heavy) => { c.font = font(size, heavy); return c.measureText(text).width; };
  const say = (text, px, py, size, color, heavy, align = 'left') => { c.font = font(size, heavy); c.fillStyle = color; c.textAlign = align; c.fillText(text, px, py); };
  c.textBaseline = 'middle';
  // the first row: that it matters, and who says so
  let at = x;
  for (const [text, size, heavy, back, ink] of [['BREAKING NEWS', 23, 800, look.alarm, look.onAlarm], ['SKY ONE', 23, 800, look.brand, look.onBrand], [`REPLAY  ${clock}`, 20, 600, look.recess, look.muted]]) {
    const long = wide(text, size, heavy) + 2 * e;
    c.fillStyle = back;
    c.fillRect(at, y, long, a);
    say(text, at + e, y + a / 2, size, ink, heavy);
    at += long;
  }
  // the second: what happened, and what it costs
  const sum = dollars(cost), label = 'DAMAGE SO FAR', big = fit(c, sum, (z) => font(z, 800), 46, 0.36 * w), side = Math.max(wide(sum, big, 800), wide(label, 15, 600)) + 2 * e;
  c.fillStyle = look.panel;
  c.fillRect(x, y + a, w, b);
  c.fillStyle = look.border;
  c.fillRect(x + w - side, y + a + 0.16 * b, Math.max(1, 1.5 * u), 0.68 * b);
  say(label, x + w - e, y + a + 0.2 * b, 15, look.muted, 600, 'right');
  say(sum, x + w - e, y + a + 0.62 * b, big, look.bright, 800, 'right');
  say(head, x + e, y + a + 0.52 * b, fit(c, head, (z) => font(z, 800), 44, w - side - 2 * e), look.text, 800);
  // the third crawls along
  const from = y + a + b, line = CRAWL.map((_, i) => CRAWL[(i + first) % CRAWL.length]).join(BETWEEN) + BETWEEN;
  c.fillStyle = look.recess;
  c.fillRect(x, from, w, d);
  c.save();
  c.beginPath();
  c.rect(x, from, w, d);
  c.clip();
  const all = wide(line, 19, 600);
  for (let k = x + e - (s * 95 * u) % all; k < x + w; k += all) say(line, k, from + 0.54 * d, 19, look.text, 600);
  c.restore();
  c.textAlign = 'left';
}

const ROLLS = 0.22; // seconds: that often the bill is written, see wreck.js. Whatever it says broke in the time before, so meanwhile the digits roll
/** What it had cost at a moment of the tape. log: [[when, all of it by then], …], from: when the take began. */
export function spent(log, from, t) {
  let was = 0, now = 0;
  for (const [when, all] of log) {
    if (when - ROLLS >= t) break;
    if (when <= from) was = all;
    now += (all - now) * Math.min(1, (t - when + ROLLS) / ROLLS);
  }
  return Math.max(0, now - was);
}
