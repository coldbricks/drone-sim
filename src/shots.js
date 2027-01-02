// The director: from where one watches something break, and how fast. Like in a sports broadcast: along with what comes flying, then the hit once more from the side and slowly, then all of it from above.
// Only numbers in here, counted in the frame of the smashing: up is y, a meter is a meter. Every camera is an eye, a spot it looks at, and how tall its picture is in degrees.
const RAD = Math.PI / 180, TICK = 1 / 240, SLOW = 0.16;
export const LONGEST = 29.5; // seconds: Google allows clips of its world up to 30
const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k], sub = (a, b) => add(a, b, -1), len = (a) => Math.hypot(...a), mix = (a, b, k) => a.map((x, i) => x + (b[i] - x) * k);
const soft = (x) => { const k = Math.max(0, Math.min(1, x)); return k * k * (3 - 2 * k); };
// Looking for a good spot takes a while. So it is done in little pieces while something else is on, see warm(), and at the latest when it is the camera's turn.
const shared = (plan) => { let v, g; return function* () { while (v === undefined) { const r = (g ??= plan()).next(); if (r.done) v = r.value; else yield; } return v; }; };
const late = (plan) => { let f = null, g = null; const warm = (until) => { while (!f) { const r = (g ??= plan()).next(); if (r.done) f = r.value; else if (performance.now() > until) return false; } return true; }; return Object.assign((t, s) => { warm(Infinity); return f(t, s); }, { warm }); };
const least = (a, b, w) => (a < b - 4 * w ? a : b - w * Math.log1p(Math.exp((b - a) / w))); // the smaller of the two, without a corner where they meet

/** How fast time goes by at the moment t when nobody says otherwise: slowly around the hit, then faster and faster again. */
export function pace(t, hit) {
  if (hit === null) return 1;
  const s = t - hit;
  if (s < -0.25) return 1;
  if (s < -0.05) return 1 + (SLOW - 1) * soft((s + 0.25) / 0.2);
  if (s < 0.5) return SLOW;
  return SLOW + (1 - SLOW) * soft((s - 0.5) / 1.5);
}

/** From where one sees a spot well while one goes around it a little: the closest to the angle that is wanted, on the street rather than on a roof, with nothing in the way at the beginning, in the middle and at the end.
 *  far: how far away, high: over the ground there, foot: how high the building stands, sweep: how many degrees one goes around it, free(eye, look): is nothing in between, also: other spots one would like to see, too, hit: the spot it is all about, and sees(eye, hit): is it on this side of the house? */
export function* seek({ look, far, high, want, floor, free, foot = look[1] - 4, sweep = 0, also = [], hit = null, sees = () => true, turns = [0, 12, 25, 40, 58, 80, 105, 135, 165] }) {
  const list = [];
  for (const lift of [0, 0.35, 0.8, 1.4]) for (const turn of turns) for (const side of turn ? [1, -1] : [1]) for (const near of [1, 0.82, 1.25]) for (const way of sweep ? [1, -1] : [1]) list.push({ lift, angle: want + side * turn * RAD, far: near * far, way, bad: turn / 75 + 3 * lift + 1.3 * Math.abs(Math.log(near)) + (way < 0 ? 0.04 : 0) });
  list.sort((a, b) => a.bad - b.bad);
  const known = new Map(), ground = (x, z) => { const k = `${x.toFixed(1)} ${z.toFixed(1)}`; if (!known.has(k)) known.set(k, floor(x, z) ?? look[1] - 4); return known.get(k); };
  let best = null;
  for (const c of list) {
    if (best && c.bad >= best.bad) break; // none of the others can be better
    yield;
    let { bad } = c, high0 = 0;
    for (const [n, part] of (sweep ? [0, 0.5, 1] : [0]).entries()) {
      const a = c.angle + c.way * sweep * part * RAD, x = look[0] + c.far * Math.cos(a), z = look[2] + c.far * Math.sin(a), g = ground(x, z), eye = [x, Math.max(g + high, c.lift * c.far + Math.min(g, look[1])), z], share = sweep ? 1 / 3 : 1;
      if (!n) high0 = eye[1] - look[1];
      bad += share * 0.45 * Math.max(0, g - foot - 1.2 - 0.05 * c.far); // that is a roof or a tree
      if (best && bad >= best.bad) break;
      if (!free(eye, look)) { bad += n ? 1.5 : 50; if (!n) break; }
      if (hit && !sees(eye, hit)) bad += share * 4; // rather from higher up, or from the other side
      if (best && bad >= best.bad) break;
      const way = [0.35, 0.65].map((k) => [x + (look[0] - x) * k, foot + 0.8 + (g - foot) * (1 - k), z + (look[2] - z) * k]); // something close by that covers the lower half of the picture
      bad += share * (2.4 * also.filter((p) => !free(eye, p)).length / Math.max(1, also.length) + 0.9 * way.filter((p) => !free(eye, p)).length / way.length);
      if (best && bad >= best.bad) break;
    }
    if (bad < 50 && (!best || bad < best.bad)) best = { eye: [look[0] + c.far * Math.cos(c.angle), look[1] + high0, look[2] + c.far * Math.sin(c.angle)], angle: c.angle, high: high0, far: c.far, way: c.way, bad };
  }
  return best ?? { eye: [look[0] + far * Math.cos(want), look[1] + far * 0.8, look[2] + far * Math.sin(want)], angle: want, high: 0.8 * far, far, way: 1, bad: 99 };
}

/** The same in one go. */
export function stand(o) { const g = seek(o); for (;;) { const r = g.next(); if (r.done) return r.value; } }

/** Along with what comes flying, on the very same way, a bit behind it, and it stops before it would be in the middle of it. */
function chase({ hero, from, hit, spot, near, behind, begin, lift }) {
  let stop = hit;
  while (stop > from && len(sub(hero(stop), spot)) < near) stop -= 0.01;
  const speed = Math.max(4, len(sub(hero(hit), hero(hit - 0.2))) / 0.2), lag = Math.min(0.5, behind / speed), a = hero(from);
  return (t) => {
    const s = least(t - lag, stop, 0.06), p = s >= from ? hero(s) : mix(begin ?? a, a, soft(1 - (from - s) / Math.max(lag, 0.01))), ahead = hero(Math.min(t, hit)), k = soft((t - hit + 0.5) / 0.7);
    return { eye: add(p, [0, lift, 0]), look: mix(ahead, spot, k), fov: 52 };
  };
}

/** Around a spot, slowly. s: seconds that went by for the one who watches. Softly over what stands in the way: it begins to climb before it is there. */
const around = ({ look, far, angle, high, turn, fov, floor }) => {
  const EACH = 3 * RAD, floors = new Map(), at = (a) => [look[0] + far * Math.cos(a), look[2] + far * Math.sin(a)], low = (i) => { if (!floors.has(i)) floors.set(i, floor(...at(angle + i * EACH)) ?? -Infinity); return floors.get(i); }, y = (i) => Math.max(look[1] + high, Math.min(Math.max(low(i - 1), low(i), low(i + 1)) + 1.2, look[1] + high + 6));
  return (t, s) => { const go = turn * RAD * s, i = Math.floor(go / EACH), k = soft(go / EACH - i), [x, z] = at(angle + go); return { eye: [x, y(i) + (y(i + 1) - y(i)) * k, z], look, fov }; };
};

/** From the helicopter of the news: it circles high above, and the one at the camera has a long lens. First everything around, then closer and closer to what is about to happen, a hand that is a bit too slow when it does, and after a while closer again to what is left.
 *  size, tall: of the building, reach: how far an explosion goes, 0 when there is none. One sees a hit at once, and feels it when the sound has come that far. */
const press = ({ look, angle, far, high, way, hit, size, tall, reach }) => {
  const tight = Math.max(26, 1.5 * size + 0.75 * tall + 9), wide = Math.max(80, 3 * size + 1.7 * tall + 1.2 * reach), away = Math.hypot(far, high), felt = hit === null ? Infinity : hit + away / 343, hand = (t, k) => Math.sin(1.9 * t + k) + 0.6 * Math.sin(4.3 * t + 2.1 * k) + 0.35 * Math.sin(9.7 * t + 0.7 * k); // no hand is quite still
  return (t, s) => {
    const a = angle + way * 2.4 * RAD * s, x = Math.cos(a), z = Math.sin(a), since = t - (hit ?? t), closer = hit === null ? soft((s - 1) / 3) : soft((since + 3.6) / 2.2) * (1 - soft((since - 0.4) / 1.5)) + 0.62 * soft((since - 3.4) / 2.6);
    const shown = wide * (tight / wide) ** closer, jolt = t < felt ? 0 : (reach ? 0.011 : 0.002) * Math.exp((felt - t) / 0.45) * Math.sin(41 * (t - felt)), u = 0.0009 * shown * hand(t, 0), v = 0.0007 * shown * hand(t, 4) + away * jolt - 0.07 * shown; // what matters stands a bit over the middle, the strip is under it
    return { eye: [look[0] + far * x, look[1] + high + 1.5 * Math.sin(0.31 * s), look[2] + far * z], look: [look[0] - z * u, look[1] + v, look[2] + x * u], fov: 2 * Math.atan(shown / 2 / away) / RAD };
  };
};

/** Beside something that flies through the air, as if one flew along: always from the same side, the one from where it is seen best. star: see stars.js. */
export function follow(star, { floor, free }) {
  const { from, to, at } = star, soft2 = (t, w) => { const sum = [0, 0, 0]; for (const k of [-1, -0.6, -0.25, 0, 0.25, 0.6, 1]) at(t + k * w).forEach((x, i) => { sum[i] += x / 7; }); return sum; }, a = at(from), b = at(to), way = Math.atan2(b[2] - a[2], b[0] - a[0]), when = [0, 0.15, 0.3, 0.45, 0.6, 0.8, 1].map((k) => from + k * (to - from));
  const list = [];
  for (const high of [1.3, 2.6, 4.2, 6.5]) for (const far of [5.4, 4, 7.5]) for (const turn of [75, -75, 110, -110, 45, -45, 145, -145, 180]) list.push({ off: [far * Math.cos(way + turn * RAD), high, far * Math.sin(way + turn * RAD)], bad: Math.abs(Math.abs(turn) - 75) / 90 + 0.12 * high + 0.15 * Math.abs(far - 5.4) });
  list.sort((x, y) => x.bad - y.bad);
  const spots = when.map((t) => soft2(t, 0.4));
  let best = null;
  for (const c of list) {
    if (best && c.bad >= best.bad) break;
    for (const p of spots) { // is it in a wall, or behind one?
      const e = add(p, c.off), g = floor(e[0], e[2]);
      if (g !== null && g > e[1] - 0.4) c.bad += 1.5;
      if (!free(e, p)) c.bad += 1.2;
      if (best && c.bad >= best.bad) break;
    }
    if (!best || c.bad < best.bad) best = c;
  }
  return (t) => { const eye = add(soft2(t, 0.45), best.off), g = floor(eye[0], eye[2]); if (g !== null && eye[1] < g + 0.5 && eye[1] > g - 2) eye[1] = g + 0.5; return { eye, look: soft2(t, 0.12), fov: 42, near: 2.4 }; }; // what is closer than that is cut away: it flies through a cloud of planks, and one of them right in front of the lens would hide it all
}

/** Everything that is the same for all cameras of a take.
 *  o: from, lead, hit, calm (seconds of the physics), spot: where it hits, mid, size, tall: of the building, hero(t): where that is what comes flying, boom: how far an explosion reaches, meteor, drone: what the hero is, eye: where the one who threw it was,
 *  floor(x, z): the ground, free(a, b): can one look from a to b? sees(a, b): and is there not even the house itself in between? */
export function angles(o) {
  const { hit, spot, mid, size, tall, hero, boom = 0, floor, free, sees } = o, end = hit ?? o.from + 1, came = hero ? sub(hero(end), hero(end - 0.35)) : [1, 0, 0], flat = Math.hypot(came[0], came[2]);
  const back = flat > 0.5 ? Math.atan2(-came[2], -came[0]) : o.eye ? Math.atan2(o.eye[2] - spot[2], o.eye[0] - spot[0]) : 0; // toward where it came from
  const foot = mid[1] - 0.42 * tall, also = [0, 1, 2, 3].map((i) => [mid[0] + 0.62 * size * Math.cos(i * Math.PI / 2 + 0.4), i % 2 ? foot + 1 : mid[1], mid[2] + 0.62 * size * Math.sin(i * Math.PI / 2 + 0.4)]);
  const large = soft((Math.max(size, 0.6 * tall) - 14) / 22), near = mix(mid, spot, 0.55 + 0.3 * large), whole = mix(mid, spot, 0.5 * large); // of a house one shows all of it, of a tower the floors where it was hit
  const reach = 2.1 * boom, look = [near[0], (Math.min(spot[1], mid[1] + 0.2 * tall) * 0.6 + mid[1] * 0.4) * (1 - large) + near[1] * large, near[2]], see = { floor, free, foot, also, ...(sees && hit !== null ? { hit: spot, sees } : {}) };
  const from = (a) => ({ look, far: Math.max(13, 1.15 * size + 9, 1.05 * tall, reach + 6), high: 1.7, want: back + a * RAD, sweep: 24, ...see });
  const wide = Math.max(24, 1.75 * size + 17, 1.7 * tall, 1.5 * reach + 14), side = shared(function* () { const [low, other] = [yield* seek(from(62)), yield* seek(from(-62))]; return other.bad < low.bad - 0.05 ? { ...other, more: -24 } : { ...low, more: 24 }; });
  const street = late(function* () { const p = yield* side(); return around({ look, far: p.far, angle: p.angle, high: p.high, turn: 2.8 * p.way, fov: 46, floor }); });
  const above = late(function* () { const q = yield* side(), p = yield* seek({ look: whole, far: wide, high: 0.5 * wide, want: q.angle + q.more * RAD, sweep: 42, ...see }); return around({ look: whole, far: p.far, angle: p.angle, high: p.high, turn: 6.5 * p.way, fov: 44, floor }); });
  const with0 = hero && hit !== null && !o.meteor ? chase({ hero, from: o.from - (o.drone ? o.lead : 0), hit, spot, near: Math.max(9, 0.75 * size + 6, reach + 4), behind: o.drone ? 4.2 : 6, begin: o.eye, lift: o.drone ? 0.9 : 1.1 }) : null;
  const up = hero && o.meteor ? (t, s) => { const c = street(t, s), k = soft((t - end + 0.35) / 0.5); return { ...c, look: mix(hero(Math.min(t, end)), look, k), fov: 62 - 12 * k }; } : null; // from the street up to it
  const ring = Math.max(195, 2.2 * tall + 110), sky = Object.assign(late(function* () { const q = yield* side(), p = yield* seek({ look: mid, far: ring, high: 0.62 * ring, want: q.angle - 0.6 * q.more * RAD, sweep: 36, ...see }); return press({ look: mix(mid, spot, 0.35), angle: p.angle, far: p.far, high: p.high, way: p.way, hit, size, tall, reach }); }), { live: true });
  return { along: with0 ?? up ?? street, street, above, sky, ...(o.star ? { star: late(function* () { yield; return follow(o.star, o); }) } : {}) };
}

/** What one sees at every moment of a film that is made of several pieces. Each: { from, to, pace(t), cam(t, s), most }: from which moment to which, and at most so many seconds. */
export class Program {
  constructor(parts, longest = LONGEST) {
    this.parts = [];
    let long = 0;
    for (const { from, to, pace: p, cam, most = Infinity, what = '' } of parts) { // what: the name of the camera
      const times = [from], limit = Math.min(most, longest - long);
      let t = from;
      while (t < to - 1e-9 && times.length * TICK < limit) { t = Math.min(to, t + p(t) * TICK); times.push(t); }
      if (times.length < 2) continue;
      this.parts.push({ begin: long, long: (times.length - 1) * TICK, times, cam, what });
      long += (times.length - 1) * TICK;
    }
    this.long = long;
  }

  /** s: seconds since it began. Gives the moment t of the tape, the camera, and in which piece that is. */
  at(s) {
    const { parts } = this, n = Math.max(0, parts.findLastIndex((p) => p.begin <= s + 1e-9)), p = parts[n], x = Math.min(p.long, Math.max(0, s - p.begin)) / TICK, i = Math.min(p.times.length - 2, Math.floor(x)), t = p.times[i] + (p.times[i + 1] - p.times[i]) * Math.min(1, x - i);
    return { t, part: n, ...p.cam(t, s - p.begin) };
  }

  /** Looks for the spots of the cameras to come, for so many milliseconds. */
  warm(ms) { const until = performance.now() + ms; for (const p of this.parts) if (p.cam.warm && !p.cam.warm(until)) return; }

  /** The world around can be seen better by now: other spots for the cameras, but not for the one that is on right now. */
  swap(cams, now) { this.parts.forEach((p, i) => { if (i !== now && cams[p.what]) p.cam = cams[p.what]; }); }

  /** The second in which this moment is shown for the first time. */
  when(t) { for (const p of this.parts) { const i = p.times.findIndex((x) => x >= t); if (i >= 0 && p.times[0] <= t + 1e-6) return p.begin + i * TICK; } return 0; }
}

/** The film of a take, cut by the director. */
export function direct(o, cams = angles(o)) {
  const { from, lead, hit, calm } = o, one = () => 1, begin = from - Math.min(lead, o.drone ? 1.9 : 0.5);
  if (hit === null) return new Program([{ from: begin, to: calm, pace: one, cam: cams.above, most: 14, what: 'above' }]);
  const after = hit + 1.45;
  return new Program([
    { from: Math.max(begin, hit - 6), to: Math.min(calm, hit + 0.7), pace: one, cam: cams.along, what: 'along' },
    { from: Math.max(begin, hit - 0.2), to: Math.min(calm, after), pace: (t) => (t < hit + 0.5 ? SLOW : SLOW + 0.4 * soft((t - hit - 0.5) / 0.9)), cam: cams.street, most: 9, what: 'street' },
    ...(o.star?.far > 6 && o.star.out && cams.star ? [{ from: o.star.from - 0.12, to: Math.min(o.star.to + 0.7, o.star.from + 4.5), pace: (t) => (t < o.star.from + 0.45 ? 0.4 : 0.8), cam: cams.star, most: 6, what: 'star' }] : []),
    { from: Math.min(calm, after - 0.15), to: Math.max(calm, after + 1), pace: one, cam: cams.above, most: 6.5, what: 'above' },
  ]);
}

/** The same take in one go, from one of the cameras. */
export function straight(o, cam) { return new Program([{ from: o.from - Math.min(o.lead, cam.live ? 3 : o.drone ? 1.9 : 0.5), to: o.calm, pace: cam.live ? () => 1 : (t) => pace(t, o.hit), cam }], 90); } // live: on television nobody slows time down

/** What somebody flew by hand: list of [real second, moment of the tape, eye x y z, look x y z, fov, near, 1 when it was SKY ONE's], as it was watched. Evenly again, whatever the pictures did. */
export class Flown {
  constructor(list, longest = LONGEST) { this.list = list; this.long = Math.min(longest, list.at(-1)[0] - list[0][0]); }
  at(s) {
    const { list } = this, x = list[0][0] + s, i = Math.max(1, Math.min(list.length - 1, list.findIndex((r) => r[0] >= x) >>> 0)), a = list[i - 1], b = list[i], cut = b[1] < a[1] - 1e-6 || Math.hypot(b[2] - a[2], b[3] - a[3], b[4] - a[4]) > 4, k = b[0] > a[0] ? Math.max(0, Math.min(1, (x - a[0]) / (b[0] - a[0]))) : 0, y = a.map((v, c) => (cut ? (k < 0.5 ? v : b[c]) : v + (b[c] - v) * k)); // not halfway between two shots
    return { t: y[1], part: 0, eye: y.slice(2, 5), look: y.slice(5, 8), fov: y[8], near: y[9], live: y[10] > 0.5 };
  }
}
