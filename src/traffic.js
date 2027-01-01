// The planes that really are in the air around here, right now: their antennas say every few seconds where they are, how high and how fast (sky.py gets it). In between each one flies on the way it was flying, in a turn on
// its circle, and what was wrong about that is made up for little by little, so none of them ever jumps. Knows nothing of the screen. Distances in meters, heights over the ellipsoid of the GPS, ways in degrees.
import { FOOT, away, bearing } from './sky.js';

const RAD = Math.PI / 180, G = 9.81, MILE = 1852;
export const KEEP = 35, DOT = 4.8; // seconds: whoever was not heard for that long is gone, and how often a radar like the one at an airport looks at everything
const FADE = 0.9, JUMP = 4000, TURN = 12;

// Which of our models stands for which types, and how long the real ones are in meters.
const SHAPES = Object.entries({
  b737: 'B732 29.5 B733 33.4 B734 36.4 B735 31 B736 31.2 B737 33.6 B738 39.5 B739 42.1 B37M 35.6 B38M 39.5 B39M 42.2 B3XM 43.8 P8 39.5',
  a320: 'A318 31.4 A319 33.8 A320 37.6 A321 44.5 A19N 33.8 A20N 37.6 A21N 44.5 BCS1 35 BCS3 38.7 C919 38.9',
  b767: 'B752 47.3 B753 54.4 B762 48.5 B763 54.9 B764 61.4 A306 54.1 A30B 54.1 A310 46.7 MD11 61.2 DC10 55.5 KC10 55.5 K35R 41.5 B703 46.6',
  b777: 'B772 63.7 B77L 63.7 B773 73.9 B77W 73.9 B788 56.7 B789 62.8 B78X 68.3 A332 58.8 A333 63.7 A338 58.8 A339 63.7 A342 59.4 A343 63.7 A345 67.9 A346 75.3 A359 66.8 A35K 73.8',
  a380: 'A388 72.7 B742 70.7 B744 70.7 B748 76.3', // and whoever else has two decks and four engines
  e170: 'E170 29.9 E75L 31.7 E75S 31.7 E190 36.2 E195 38.7 E290 36.2 E295 41.5 SU95 29.9',
  crj9: 'CRJ1 26.8 CRJ2 26.8 CRJ7 32.5 CRJ9 36.4 CRJX 39.1 MD80 45.1 MD81 45.1 MD82 45.1 MD83 45.1 MD87 39.8 MD88 45.1 MD90 46.5 B712 37.8 DC93 36.4 F70 30.9 F100 35.5',
  cl60: 'CL30 20.9 CL35 20.9 CL60 20.9 GLEX 30.3 GL5T 29.5 GL6T 30.3 GL7T 33.9 GLF2 24.4 GLF3 25.3 GLF4 26.9 GLF5 29.4 GLF6 30.4 GA4C 23 GA5C 27.8 GA6C 29.2 GA7C 33.5 GA8C 29.2 G150 17.3 G280 20.3 ASTR 16.9 C500 13.3 C501 13.3 C510 12.4 C525 13 C25A 14.5 C25B 15.6 C25C 16.3 C25M 13 C550 14.4 C551 14.4 C560 14.9 C56X 16 C650 16.9 C680 19.4 C68A 19 C700 22.3 C750 22 E50P 12.8 E55P 15.6 E545 19.7 E550 20.7 F2TH 20.2 F900 20.2 FA10 13.9 FA20 17.2 FA50 18.5 FA6X 25.7 FA7X 23.2 FA8X 24.5 LJ31 14.8 LJ35 14.8 LJ40 16.9 LJ45 17.7 LJ55 16.8 LJ60 17.9 LJ70 17.1 LJ75 17.7 H25A 15.6 H25B 15.6 H25C 16.4 HA4T 21.1 HDJT 13 PRM1 14 BE40 14.8 MU30 14.8 PC24 16.8 SF50 9.4 EA50 10.2 T38 14.1 WW24 15.9 SBR1 13.6',
  e145: 'E135 26.3 E145 29.9 E45X 29.9 E35L 26.3',
  c130: 'C130 29.8 C30J 34.4 L382 34.4 P3 35.6 E2 17.6 C2 17.3 CN35 21.4 C295 24.5 A400 45.1 C27J 22.7 DH8A 22.3 DH8B 22.3 DH8C 25.7 DH8D 32.8 AT43 22.7 AT45 22.7 AT46 22.7 AT72 27.2 AT75 27.2 AT76 27.2 SF34 19.7 D328 21.3 E120 20 J328 21.3 SH36 21.6',
  c17: 'C17 53 C5 75.3 C5M 75.3 A124 69.1',
  heli: 'EC35 12.2 EC45 13 H145 13.6 EC55 14.3 EC75 15.7 B412 17.1 B427 13 B429 12.7 B430 15.3 AS65 13.7 H60 19.8 S70 19.8 UH1 17.4 UH60 19.8 H47 30.1 H53 30.2 H64 17.7 S76 16 S92 20.9 A109 13 A139 16.7 A169 14.7 G2CA 11.7 CABR 6.3 V22 17.5 MD60 11.7 EXPL 11.8 GAZL 11.9',
  as35: 'AS50 11 AS55 11 B06 10.5 B06T 10.5 B407 11 B505 11.6 EC30 11 EC20 10.3 H500 8.3 R22 7.9 R44 10.4 R66 10.4 A119 11.2 MD52 8.3 LAMA 11.4 B47G 11.7',
}).flatMap(([model, list]) => { const w = list.split(' '); return w.flatMap((t, i) => (i % 2 ? [] : [[t, { model, long: Number(w[i + 1]) }]])); });
const SHAPE = new Map(SHAPES), BY_SIZE = { A1: { model: 'c172', long: 8.3 }, A2: { model: 'cl60', long: 18 }, A3: { model: 'a320', long: 37.6 }, A4: { model: 'b767', long: 47 }, A5: { model: 'b777', long: 63 }, A6: { model: 'cl60', long: 15 }, A7: { model: 'heli', long: 12 }, B1: { model: 'c172', long: 7 } };
const LONGER = { C150: 7.3, C152: 7.3, C172: 8.3, C182: 8.8, C206: 8.6, C208: 11.5, C210: 8.6, C310: 9.7, C340: 10.5, C402: 11.1, C414: 11.1, C421: 11.1, SR20: 7.9, SR22: 7.9, S22T: 7.9, PA31: 9.9, PA34: 8.7, PA44: 8.4, PA46: 8.8, P46T: 9, DA40: 8.1, DA42: 8.6, DA62: 9.2, BE36: 8.4, BE58: 9.1, BE9L: 10.8, BE9T: 10.8, BE20: 13.3, BE30: 13.3, B350: 14.2, B190: 17.6, PC12: 14.4, TBM7: 10.7, TBM8: 10.7, TBM9: 10.7, DHC6: 15.8, DHC2: 9.2, C441: 11.9 };

/** What to draw for a plane: { model, long: in meters }, or null for a car on the airport. */
export function shape({ type, size }) {
  if (/^C[0-7]$/.test(size ?? '') && !type) return null;
  return SHAPE.get(type) ?? (LONGER[type] ? { model: 'c172', long: LONGER[type] } : BY_SIZE[size] ?? BY_SIZE.A1);
}

/** What color the tail of an airline has. */
const TAILS = { SKI: 0xd4431a, MXY: 0x14264f, AAY: 0x1e4f9c, AVA: 0xb8141c, CMP: 0x0f3f87, AMX: 0x14305e, SWR: 0xb0121c, THY: 0xb0121c, EJA: 0x2b3036, AAL: 0x5a6a7a, ACA: 0x15181c, ASA: 0x0b3a5c, AFR: 0x1b2f6b, BAW: 0x1e2f5c, DAL: 0x8c1424, DLH: 0x101c46, EIN: 0x0c6b52, FDX: 0x3c1f63, FFT: 0x0d5a34, HAL: 0x4b1f63, ICE: 0x15305c, JBU: 0x123a7a, KLM: 0x1b83c4, NKS: 0xd8c21a, POE: 0x1d2a44, QTR: 0x5c1638, ROU: 0x7a1a22, SCX: 0xb0521a, SWA: 0x26368c, UAL: 0x123a86, UAE: 0xa8201e, UPS: 0x3c2413, VIR: 0xa3122a, WJA: 0x0c5a68, WZZ: 0xb01a72 };
/** Small ones that fly for a big one, and in its colors. SkyWest and Republic fly for all of them, so nobody knows. */
const FOR = { EDV: 'DAL', ENY: 'AAL', PDT: 'AAL', JIA: 'AAL', AWI: 'AAL', GJS: 'UAL', UCA: 'UAL', ASH: 'UAL', JZA: 'ACA', QXE: 'ASA' };
export const tail = (call, or = 0xb8bcc0) => { const who = call?.slice(0, 3); return TAILS[FOR[who] ?? who] ?? or; };

/** What a controller calls it: how it is written, and how it is said (FAA Order JO 7110.65, 2-4-21). */
export const NAMES = [
  [/^QUAD$/, 'DRONE'],
  [/^B7([0-9])[0-9MWXL]?$/, 'BOEING 7$17'], [/^B3[789X]M$/, 'BOEING 737'], [/^A3(10|18|19|20|21)$/, 'AIRBUS A3$1'], [/^A3([03458])\w$/, 'AIRBUS A3$10'], [/^A(19|20|21)N$/, 'AIRBUS A3$1'], [/^BCS\d$/, 'AIRBUS A220'],
  [/^E75|^E170/, 'EMBRAER 175'], [/^E(19|29)/, 'EMBRAER 190'], [/^E(135|145|45X)/, 'EMBRAER 145'], [/^E(35L|545|550)$/, 'LEGACY'], [/^E5[05]P/, 'PHENOM'], [/^CRJ/, 'REGIONAL JET'], [/^MD11/, 'MD-11'], [/^MD[89]/, 'MD-80'],
  [/^C(130|30J)$/, 'HERCULES'], [/^C17$/, 'GLOBEMASTER'], [/^C5M?$/, 'GALAXY'], [/^K35/, 'KC-135'], [/^K46/, 'KC-46'], [/^F(15|16|18|35)/, 'F-$1'], [/^A10/, 'A-10'], [/^T38/, 'T-38'], [/^(T6|TEX2)$/, 'TEXAN'],
  [/^C172$/, 'SKYHAWK'], [/^C182$/, 'SKYLANE'], [/^C15[02]$/, 'CESSNA 152'], [/^C206$/, 'STATIONAIR'], [/^C208$/, 'CARAVAN'], [/^C210$/, 'CENTURION'], [/^C(310|340|402|414|421)$/, 'TWIN CESSNA'], [/^C(25[ABCM]|5\d\w|6[58]\w|700|750)$/, 'CITATION'],
  [/^LJ/, 'LEARJET'], [/^CL[36]/, 'CHALLENGER'], [/^GL(EX|\dT)/, 'GLOBAL EXPRESS'], [/^GLF|^GA\dC|^G[12]\d0$/, 'GULFSTREAM'], [/^F2TH|^F900|^FA\d/, 'FALCON'], [/^H25|^HA4T/, 'HAWKER'], [/^BE40/, 'BEECHJET'], [/^HDJT/, 'HONDA JET'], [/^SF50/, 'VISION JET'],
  [/^SR2|^S22T/, 'CIRRUS'], [/^P28|^P32/, 'CHEROKEE'], [/^PA31/, 'NAVAJO'], [/^PA34/, 'SENECA'], [/^PA44/, 'SEMINOLE'], [/^PA46|^P46T|^M[56]00/, 'MALIBU'], [/^BE3[356]/, 'BONANZA'], [/^BE5[58]/, 'BARON'], [/^M20/, 'MOONEY'], [/^DA[2-6]/, 'DIAMOND'],
  [/^B[E3][25]0|^BE9/, 'KING AIR'], [/^B190/, 'BEECH 1900'], [/^PC(12|24)/, 'PILATUS'], [/^TBM/, 'T B M'], [/^DH8/, 'DASH 8'], [/^DHC6/, 'TWIN OTTER'], [/^AT[47]/, 'A T R'],
  [/^H60|^UH60|^S70/, 'BLACK HAWK'], [/^H47/, 'CHINOOK'], [/^H64/, 'APACHE'], [/^V22/, 'OSPREY'],
];
export function called(p) {
  for (const [is, name] of NAMES) { const m = is.exec(p.type ?? ''); if (m) return name.replace(/\$(\d)/g, (_, i) => m[i]); }
  return ['heli', 'as35'].includes(shape(p)?.model) ? 'HELICOPTER' : p.type ?? 'TYPE UNKNOWN';
}

const median = (l) => { const s = [...l].sort((a, b) => a - b); return s.length ? s[s.length >> 1] : null; }, turned = (a, b) => ((b - a + 540) % 360) - 180;
/** So far to the east and to the north from a spot. */
const moved = ({ lat, lon }, [e, n]) => { const la = lat + n / 110950; return { lat: la, lon: lon + e / (111320 * Math.cos((lat + la) / 2 * RAD)) }; };

/** Where a plane is a while after its last report, when it goes on as it was: on a circle in a turn. Meters to the east and north, and its way then. */
export function onward({ speed, way, turn = 0 }, dt) {
  if (way === null || way === undefined || !speed) return [0, 0, way ?? 0];
  const a = way * RAD, w = turn * RAD;
  if (Math.abs(turn) < 0.05) return [speed * dt * Math.sin(a), speed * dt * Math.cos(a), way];
  const b = a + w * dt, r = speed / w;
  return [r * (Math.cos(a) - Math.cos(b)), r * (Math.sin(b) - Math.sin(a)), (b / RAD + 720) % 360];
}

export class Traffic {
  planes = new Map(); // hex -> what is known about it, and as `at` { lat, lon, h, way, bank, climb } where it is shown now
  heard = -Infinity; // when the last answer came, in seconds
  every = 3; // so many seconds lie between two answers
  gone = new Set(); // hex of those that somebody shot down: whatever the server says about them, they are not up there anymore

  /** A new answer of the server. now: in seconds, the same clock as for step(). sea: how high sea level is over the ellipsoid there; pressure: in hPa, for planes that only know their height by air pressure. */
  take({ planes, ago = 0, every = 3 }, now, { sea = null, pressure = null } = {}) {
    this.heard = now;
    this.every = every;
    const lift = median(planes.filter((p) => p.high !== null && p.baro !== null).map((p) => p.high - p.baro)) ?? ((pressure ?? 1013.25) - 1013.25) * 8.4 + (sea ?? 0);
    for (const p of planes) {
      if (this.gone.has(p.hex)) continue;
      const was = this.planes.get(p.hex), t = now - ago - p.old, h = p.high ?? (p.baro !== null ? p.baro + lift : null);
      if (was && was.t >= t - 0.05) { Object.assign(was, { squawk: p.squawk, trouble: p.trouble, call: p.call ?? was.call }); continue; } // nothing new from this one
      const gap = was ? t - was.t : 0, turn = was && gap > 0.6 && gap < 40 && p.way !== null && was.way !== null && !p.down ? Math.max(-4, Math.min(4, 0.6 * turned(was.way, p.way) / gap + 0.4 * was.turn)) : 0;
      const q = { ...p, way: p.way ?? was?.way ?? null, call: p.call ?? was?.call ?? null, t, h, turn, off: [0, 0, 0], trail: was?.trail ?? [], dot: was?.dot ?? -Infinity, at: was?.at ?? null, spot: was?.spot, base: was?.base, long: was?.long, far: was?.far };
      if (was?.at) { // from where one saw it to where it is: that way is gone in a second or two
        const is = this.#where(q, now), [e, n] = away(is, was.at), u = is.h !== null && was.at.h !== null ? was.at.h - is.h : 0;
        if (Math.hypot(e, n) < JUMP) q.off = [e, n, u];
      }
      this.planes.set(p.hex, q);
    }
  }

  lose(hex) { this.gone.add(hex); this.planes.delete(hex); }

  #where(p, now) {
    const dt = Math.max(0, Math.min(Math.max(20, 1.6 * this.every), now - p.t)), [a, b, way] = p.down && p.speed < 1 ? [0, 0, p.way ?? 0] : onward(p, Math.min(dt, TURN)), [c, d] = dt > TURN && way !== null ? onward({ speed: p.speed, way }, dt - TURN) : [0, 0], e = a + c, n = b + d, { off } = p; // nobody turns forever
    return { ...moved(p, [e + off[0], n + off[1]]), h: p.h === null ? null : p.h + p.rate * dt + off[2], way, bank: p.down ? 0 : Math.max(-38, Math.min(38, Math.atan(p.speed * p.turn * RAD / G) / RAD)), climb: p.speed > 5 ? Math.atan2(p.rate, p.speed) / RAD : 0 };
  }

  /** Once per picture. */
  step(dt, now) {
    const k = Math.exp(-dt / Math.max(FADE, this.every / 5)), keep = Math.max(KEEP, 2.6 * this.every);
    for (const [hex, p] of this.planes) {
      if (p.made) { if (now - p.dot >= DOT && p.at) this.#mark(p, now); continue; } // made.js moves these
      if (now - p.t > keep) { this.planes.delete(hex); continue; }
      for (let i = 0; i < 3; i++) p.off[i] *= k;
      const at = this.#where(p, now);
      if (p.at) at.bank = p.at.bank + (at.bank - p.at.bank) * (1 - Math.exp(-dt / 1.5)); // nobody rolls into a turn at once
      p.at = at;
      if (now - p.dot >= DOT) this.#mark(p, now);
    }
  }
  #mark(p, now) { p.dot = now; p.trail.unshift({ lat: p.at.lat, lon: p.at.lon }); p.trail.length = Math.min(p.trail.length, 6); }
}

const WINDS = ['NORTH', 'NORTHEAST', 'EAST', 'SOUTHEAST', 'SOUTH', 'SOUTHWEST', 'WEST', 'NORTHWEST'];
/** Who comes too close to a drone within the next 40 seconds: the most urgent one, or null. own: { lat, lon, h, way: where it flies or looks, vel: [east, north, up] }. Gives { plane, clock, miles, up: feet over the drone, in: seconds, bound }. */
export function conflict(planes, own, { side = 0.75 * MILE, tall = 500 * FOOT, ahead = 40 } = {}) {
  let worst = null;
  for (const p of planes) {
    if (!p.at || p.at.h === null || p.down) continue;
    const [e, n] = away(own, p.at), far = Math.hypot(e, n);
    if (far > 12 * MILE) continue;
    const u = p.at.h - own.h, a = (p.at.track ?? p.at.way) * RAD, dv = [p.speed * Math.sin(a) - own.vel[0], p.speed * Math.cos(a) - own.vel[1], p.rate - own.vel[2]], q = dv[0] ** 2 + dv[1] ** 2, t = q > 1 ? Math.max(0, Math.min(ahead, -(e * dv[0] + n * dv[1]) / q)) : 0;
    const miss = Math.hypot(e + dv[0] * t, n + dv[1] * t), high = Math.abs(u + dv[2] * t);
    if (miss > side || high > tall || (worst && worst.in <= t)) continue;
    const off = turned(own.way, bearing(e, n)), clock = ((Math.round(off / 30) % 12) + 12) % 12 || 12;
    worst = { plane: p, clock, miles: far / MILE, up: u / FOOT, in: t, bound: `${WINDS[Math.round(p.at.way / 45) % 8]}BOUND` };
  }
  return worst;
}

const far = (m) => (m < 0.75 ? 'LESS THAN A MILE' : `${Math.round(m)} MILE${Math.round(m) === 1 ? '' : 'S'}`);
const where = (c, sea) => `${c.clock} O'CLOCK, ${far(c.miles)}, ${c.bound}, {${called(c.plane)}|TYPE UNKNOWN}, ${(Math.max(1, Math.round((c.plane.at.h - sea) / FOOT / 100)) * 100).toLocaleString('en-US')}`;
/** FAA Order JO 7110.65, 2-1-6: the words for that. First where it is, then what to do, and the last word is IMMEDIATELY. */
export function alert(c, call, sea = 0) { const go = `${c.up > 0 ? 'DESCEND' : 'CLIMB'} IMMEDIATELY`; return `TRAFFIC ALERT, ${call}, ${where(c, sea)}, {ADVISE YOU ${go}|${go}}.`; }
/** 2-1-21: somebody to look out for, nothing to worry about yet. */
export function advisory(c, call, sea = 0) { return `${call}, TRAFFIC, ${where(c, sea)}.`; }
