// Who flies when the traffic is made up: which airlines come to a place, in what, and how they are called on the radio (FAA Order JO 7110.65, 2-4-20: the numbers of an airline in groups, those of everybody else one by one). The list is short on purpose:
// every one of them can be said in one breath by a voice that somebody has made for it. Knows nothing of the screen.
import { TEENS, TENS, HOURS, DIGITS } from './phrases.js';

// what they are called on the radio, their flights, what they fly, and in which part of the country how often: [northeast, southeast, middle, south, west]
const LINES = {
  SWA: ['SOUTHWEST', '1234 417 2260 38 1519 745 3071', 'B738 B737 B38M', [4, 4, 4, 5, 5]], DAL: ['DELTA', '1862 54 2377 921 1440 618', 'A321 B739 A320 B738 BCS1 B752', [4, 6, 4, 2, 3]], AAL: ['AMERICAN', '1675 203 2518 86 1129 754', 'B738 A321 A319 A320', [4, 5, 3, 6, 3]],
  UAL: ['UNITED', '1947 52 2385 611 1730 489', 'B738 B739 A320 B38M A319', [4, 2, 5, 4, 4]], JBU: ['JETBLUE', '602 1158 73 2417 836', 'A320 A321 BCS3 E190', [4, 2, 0, 0, 1]], RPA: ['BRICKYARD', '4512 3368 5771 4620 3419', 'E75L E170', [4, 2, 3, 1, 0]],
  EDV: ['ENDEAVOR', '4857 5123 4936 5388 4774', 'CRJ9 CRJ7', [4, 4, 3, 1, 0]], SKW: ['SKYWEST', '3856 5214 4473 3329 5681', 'CRJ2 CRJ7 E75L CRJ9', [1, 1, 4, 3, 6]], ENY: ['ENVOY', '3547 4160 3925 3712', 'E75L E170', [1, 2, 3, 5, 0]],
  JIA: ['BLUE STREAK', '5218 5446 5630 5167', 'CRJ7 CRJ9', [2, 4, 1, 0, 0]], PDT: ['PIEDMONT', '5926 6043 5871', 'E145', [3, 3, 0, 0, 0]], GJS: ['LINDBERGH', '4391 4526 4418', 'CRJ7', [2, 1, 2, 1, 0]],
  ASA: ['ALASKA', '328 1175 512 87', 'B739 B738 E75L', [0.5, 0, 0.5, 0.5, 5]], FFT: ['FRONTIER FLIGHT', '2146 1327 668', 'A20N A21N A320', [1, 2, 1, 1, 2]], AAY: ['ALLEGIANT', '1456 639 2715', 'A320 A319', [1, 2, 2, 1, 1]], MXY: ['MOXY', '418 227', 'BCS3 E190', [1, 1, 0, 0, 0.5]],
  FDX: ['FEDEX', '1415 342 1782 526', 'B763 B752 MD11', [0.7, 0.8, 0.8, 0.7, 0.7]], UPS: ['U-P-S', '1284 2056 975', 'B763 A306 B752', [0.6, 0.7, 0.7, 0.6, 0.6]], ACA: ['AIR CANADA', '741 8862', 'BCS3 A320', [0.5, 0.2, 0.2, 0, 0.3]], JZA: ['JAZZ', '7914 8230', 'E75L CRJ9 DH8D', [0.6, 0, 0.3, 0, 0.3]],
  EJA: ['EXECJET', '347 582 916', 'C56X CL35', [1, 1, 1, 1, 1]], LXJ: ['FLEXJET', '428 571', 'GLF5 CL35', [0.6, 0.6, 0.6, 0.6, 0.6]], BAW: ['SPEEDBIRD', '215 177', 'B772 B789', [0, 0, 0, 0, 0]], DLH: ['LUFTHANSA', '404 431', 'B748 B789', [0, 0, 0, 0, 0]],
  GTI: ['GIANT', '8123 412', 'B744 B748', [0, 0, 0, 0, 0]], CKS: ['CONNIE', '742 256', 'B744', [0, 0, 0, 0, 0]], WIG: ['WIGGINS', '1042 1067', 'C208', [1.2, 0, 0, 0, 0]], GPD: ['GOODSPEED', '72 118', 'PC12', [1, 0.3, 0, 0, 0]],
};
/** Who is at home where, and comes and goes there all day. */
const HOME = { ATL: 'DAL DAL SWA EDV', DTW: 'DAL EDV SKW', MSP: 'DAL SKW EDV', SLC: 'DAL SKW', JFK: 'DAL JBU AAL EDV BAW DLH GTI', LGA: 'DAL AAL RPA EDV', BOS: 'DAL JBU AAL UAL BAW DLH', SEA: 'ASA ASA DAL SKW', PDX: 'ASA ASA SWA SKW', ANC: 'ASA FDX UPS GTI CKS', LAX: 'AAL DAL UAL SWA ASA SKW BAW', SFO: 'UAL UAL ASA SKW DLH', DEN: 'UAL UAL SWA FFT SKW', ORD: 'UAL AAL SKW ENY RPA DLH', IAH: 'UAL UAL SKW', EWR: 'UAL UAL RPA GJS', IAD: 'UAL UAL GJS BAW DLH',
  DFW: 'AAL AAL ENY', CLT: 'AAL AAL JIA PDT', PHL: 'AAL AAL PDT RPA', MIA: 'AAL AAL ENY BAW GTI', PHX: 'AAL SWA SKW', DCA: 'AAL RPA JIA SWA', MDW: 'SWA SWA', BWI: 'SWA SWA', DAL: 'SWA SWA', HOU: 'SWA SWA', LAS: 'SWA SWA FFT AAY', FLL: 'JBU SWA', MCO: 'JBU SWA FFT', TPA: 'SWA DAL', OAK: 'SWA SWA', BNA: 'SWA SWA', MEM: 'FDX FDX DAL', SDF: 'UPS UPS', ONT: 'UPS FDX SWA', CVG: 'DAL AAY GTI CKS' };
/** Those who only come to a large airport, and in what. */
const BIG = { FDX: 'B763 MD11 B77L', UPS: 'B763 A306 B748', DAL: 'A333 B763', UAL: 'B772 B789', AAL: 'B772 B789' };

const ALFA = { A: 'ALFA', B: 'BRAVO', C: 'CHARLIE', D: 'DELTA', E: 'ECHO', F: 'FOXTROT', G: 'GOLF', H: 'HOTEL', J: 'JULIETT', K: 'KILO', L: 'LIMA', M: 'MIKE', N: 'NOVEMBER', P: 'PAPA', Q: 'QUEBEC', R: 'ROMEO', S: 'SIERRA', T: 'TANGO', U: 'UNIFORM', V: 'VICTOR', W: 'WHISKEY', X: 'X-RAY', Y: 'YANKEE', Z: 'ZULU', I: 'INDIA', O: 'OSCAR' };
export const letter = (l) => ALFA[l];
// everybody else: [what it says on its side, type, what a controller calls it]
const OTHERS = [['N345EX', 'C172', 'SKYHAWK'], ['N9218R', 'C172', 'SKYHAWK'], ['N61747', 'C172', 'SKYHAWK'], ['N5123G', 'C172', 'SKYHAWK'], ['N738ZL', 'C182', 'SKYLANE'], ['N4419T', 'P28A', 'CHEROKEE'], ['N8130W', 'P28A', 'CHEROKEE'], ['N226SR', 'SR22', 'CIRRUS'], ['N871CD', 'SR22', 'CIRRUS'],
  ['N350KA', 'B350', 'KING AIR'], ['N617PC', 'PC12', 'PILATUS'], ['N5090X', 'GLF5', 'GULFSTREAM'], ['N9C', 'GLF5', 'GULFSTREAM'], ['N525BE', 'C25B', 'CITATION'], ['N208FX', 'C208', 'CARAVAN']];
const ARMY = [['SKI92', 'C130', 'SKIER NINETY-TWO', 'SKIER 92'], ['SKI75', 'C130', 'SKIER SEVENTY-FIVE', 'SKIER 75'], ['RCH285', 'C17', 'REACH TWO EIGHTY-FIVE', 'REACH 285'], ['RCH417', 'C17', 'REACH FOUR SEVENTEEN', 'REACH 417'], ['KING21', 'C130', 'KING TWO ONE', 'KING 21']];

const two = (n) => (n < 10 ? HOURS[n] : n < 20 ? TEENS[n - 10] : `${TENS[Math.floor(n / 10)]}${n % 10 ? `-${HOURS[n % 10]}` : ''}`);
/** 1234 is TWELVE THIRTY-FOUR, 417 is FOUR SEVENTEEN, 203 is TWO ZERO THREE. */
export function group(number) {
  const n = Number(number), a = Math.floor(n / 100), b = n % 100;
  if (n < 100) return two(n);
  if (!b) return `${two(a)} HUNDRED`;
  return `${two(a)} ${b < 10 ? `ZERO ${HOURS[b]}` : two(b)}`;
}
/** N345EX as it is said: with the letters of the alphabet for pilots. short: only the last three, once both know who is meant. Whoever has less than that keeps it all: GULFSTREAM NINER CHARLIE. */
const last = (call) => call.slice(Math.max(1, call.length - 3));
const single = (call, short) => [...(short ? last(call) : call.slice(1))].map((c) => ALFA[c] ?? DIGITS[c]).join(' ');

/** Everybody there is: { call, type, show: how it is written, say: how it is said, brief, short: the same, once both know each other, wing: which airline, or '' }. */
export const ALL = [
  ...Object.entries(LINES).flatMap(([wing, [name, list]]) => list.split(' ').map((n) => ({ call: `${wing}${n}`, wing, show: `${name.replace(/-/g, '')} ${n}`, say: `${name} ${group(n)}` }))),
  ...OTHERS.map(([call, type, name]) => ({ call, type, wing: '', show: `${name} ${call.slice(1)}`, say: `${name} ${single(call)}`, brief: `${name} ${last(call)}`, short: `${name} ${single(call, true)}` })),
  ...ARMY.map(([call, type, say, show]) => ({ call, type, wing: 'army', army: true, show, say })),
].map((x) => ({ brief: x.show, short: x.say, ...x }));

const part = ({ lat, lon }) => (lon > -82 ? (lat > 37.5 ? 0 : 1) : lon > -100 ? (lat > 37 ? 2 : lon > -90 ? 1 : 3) : lat < 34 && lon > -107 ? 3 : 4);

/** Who comes to an airport. field: { id }, here: { lat, lon }, size: 3 for the largest (Class B), 2 (Class C), 1 for one with only a tower, night: then mostly boxes fly. dice(): from 0 to 1. Gives the next one: { ...one of ALL, type }, never one of `busy`, a set of callsigns. */
export function next({ field, here, size, night = false, small = 0 }, busy, dice = Math.random) {
  const pick = (list) => list[Math.floor(dice() * list.length)], free = (list) => list.filter((x) => !busy.has(x.call));
  const any = free(ALL.filter((x) => x.type && !x.army && (x.type === 'C172' || x.type === 'P28A' ? size < 2 : true)));
  if (size === 1 || dice() < small) return any.length ? pick(any) : null;
  const where = part(here), home = (HOME[field.id] ?? '').split(' ').filter(Boolean), weights = Object.entries(LINES).map(([wing, [, , , often]]) => [wing, (night && !/FDX|UPS/.test(wing) ? 0.12 : night ? 4 : 1) * (often[where] * (home.length ? 0.35 : 1) + 7 * home.filter((h) => h === wing).length)]);
  for (let i = 0; i < 12; i++) {
    let at = dice() * weights.reduce((s, [, w]) => s + w, 0);
    const [wing] = weights.find(([, w]) => (at -= w) <= 0) ?? weights[0], one = pick(free(ALL.filter((x) => x.wing === wing)));
    if (one) return { ...one, type: pick((size === 3 && BIG[wing] && dice() < (/FDX|UPS/.test(wing) ? 0.8 : 0.12) ? BIG[wing] : LINES[wing][2]).split(' ')) };
  }
  return any.length ? pick(any) : null;
}
/** The ones that keep going around. */
export const pupils = ALL.filter((x) => /^(C172|P28A)$/.test(x.type ?? ''));
