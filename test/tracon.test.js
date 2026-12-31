// The controller of the made-up planes: is everybody kept apart, does everybody only do what was said, and what happens when a drone is in the way?
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { RADIO } from '../src/sky.js';
import { ends } from '../src/approach.js';
import { GOSSIP } from '../src/clearances.js';
import { Talk, Tracon, lasts } from '../src/tracon.js';
import { CROSS, FT, GLIDE, KT, NM, behind, turn } from '../src/wings.js';

Object.assign(RADIO, JSON.parse(readFileSync(new URL('../web/towers.json', import.meta.url), 'utf8')));
// runways as the FAA lists them
const FIELDS = {
  ALB: { at: [-73.80198, 42.74911611], high: 86.8, runways: [{ name: ['01', '19'], ends: [[-73.804257, 42.737166], [-73.805265, 42.760476]], wide: 45.7 }, { name: ['10', '28'], ends: [[-73.812091, 42.74915], [-73.785302, 42.749777]], wide: 45.7 }] },
  DFW: { at: [-97.03769472, 32.89723305], high: 184.8, runways: [{ name: ['17C', '35C'], ends: [[-97.025975, 32.915707], [-97.026172, 32.878879]], wide: 45.7 }, { name: ['17R', '35L'], ends: [[-97.029883, 32.915722], [-97.03008, 32.878895]], wide: 61 }] },
  LGA: { at: [-73.87260555, 40.77724222], high: 6.3, runways: [{ name: ['04', '22'], ends: [[-73.884119, 40.769163], [-73.870673, 40.785437]], wide: 45.7 }] },
  ISP: { at: [-73.10066505, 40.79613569], high: 30.1, runways: [{ name: ['06', '24'], ends: [[-73.112449, 40.788636], [-73.094557, 40.802235]], wide: 45.7 }] },
};
const dice = (s) => () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
function tracon(id, end, { leave = end, ...o } = {}) {
  const field = { id, pad: false, private: false, ...FIELDS[id] }, all = ends(field), r = RADIO[id];
  return new Tracon({ field, end: all.find((e) => e.name === end), leave: all.find((e) => e.name === leave), east: -13, names: { name: r[1] || r[0], tower: r[0], center: r[6], freq: { tower: r[2], ground: r[4], center: r[7] } }, ils: r[8].split(' ').includes(end), ...o });
}
/** One goes around while somebody takes off: the tower looks at both until their courses are apart (5-8-5, 7-2-1). */
const seen = (a, b) => a.job === 'cross' && !a.met && /go|up|out/.test(b.job) && (a.bends || Math.abs(turn(a.way, b.way)) > 28);
/** Two that are closer than they may be: three miles or a thousand feet, on the final less if the book says so. Whoever looks out of the window looks for itself, and one that takes off has its own rule (5-8-4), see below. */
function close(w) {
  const up = w.planes.filter((p) => !p.down && p.job !== 'over' && !p.vfr), out = [], near = (p) => p.job === 'final' && w.final.at(p.e, p.n).out < 3 * NM;
  for (const [i, p] of up.entries()) for (const q of up.slice(i + 1)) {
    const far = Math.hypot(p.e - q.e, p.n - q.n) / NM, tall = Math.abs(p.h - q.h) / FT, least = p.job === 'final' && q.job === 'final' ? (p.sees || q.sees ? 1.5 : 2.3) : 2.9;
    if (tall < 900 && far < least && ![[p, q], [q, p]].some(([a, b]) => (near(a) && /go|up|out/.test(b.job)) || seen(a, b))) out.push(`${p.one.call} ${p.job} and ${q.one.call} ${q.job}: ${far.toFixed(2)} NM, ${tall.toFixed(0)} ft`);
  }
  return out;
}

const wind = (from, knots) => ({ from, speed: knots * KT });
for (const [id, end, o, least] of [['ALB', '19', { size: 2, rate: 11, pattern: 1, wind: wind(200, 9), dice: dice(3) }, 8], ['LGA', '22', { size: 3, rate: 15, wind: wind(230, 14), dice: dice(5) }, 11], ['DFW', '17C', { leave: '17R', size: 3, rate: 24, wind: wind(160, 11), dice: dice(9) }, 18], ['ISP', '24', { size: 1, rate: 8, pattern: 2, visual: true, wind: wind(270, 6), dice: dice(2) }, 6]]) {
  test(`an hour at ${id}: everybody lands on the runway, and nobody gets too close to anybody`, () => {
    const w = tracon(id, end, o), said = [], spots = [], bad = [], seen = new Set(), rolls = new Set();
    w.speak = (part) => { said.push(part); return null; };
    for (let i = 0; i < 4800; i++) {
      w.step(1);
      if (i > 900 && i % 5 === 0) bad.push(...close(w));
      for (const p of w.planes) {
        if (p.job === 'final' && !p.vfr) assert.ok(p.down || w.final.at(p.e, p.n).out > -900, `${p.one.call} flies over the runway and does not land`);
        if (p.job !== 'go' || rolls.has(p)) continue; // whoever begins to roll has two miles to the next one
        rolls.add(p);
        const next = Math.min(...w.planes.filter((q) => q.job === 'final' && !q.down && !q.vfr).map((q) => w.final.at(q.e, q.n).out / NM).filter((x) => x > 0));
        if (!p.vfr && w.tight) assert.ok(next > 1.9, `${p.one.call} rolls, and the next one is ${next.toFixed(2)} NM away`);
      }
      for (const p of w.planes) if (p.down && !seen.has(p) && /land|touch/.test(p.job)) { seen.add(p); spots.push([p.one.call, w.final.at(p.e, p.n)]); }
    }
    assert.deepEqual([...new Set(bad)].slice(0, 5), []);
    assert.ok(w.landed >= least && w.left >= least * 0.6, `${w.landed} landed, ${w.left} left`);
    assert.ok(w.around <= 1, `${w.around} went around`);
    for (const [call, s] of spots) assert.ok(Math.abs(s.side) < 15 && s.out < 0 && s.out > -1500, `${call} comes down ${s.side.toFixed(0)} m beside, ${(-s.out).toFixed(0)} m past the threshold`);
    const show = said.map((p) => p.show);
    assert.ok(show.length > 60 && !show.some((s) => /undefined|NaN|null/.test(s)), show.find((s) => /undefined|NaN|null/.test(s)));
    for (const [i, p] of said.entries()) if (/CLEARED TO LAND|CLEARED FOR TAKEOFF/.test(p.show) && !p.p && i < said.length - 1) assert.ok(said[i + 1].p === p.about, `${p.show} is read back by the one it is for`);
  });
}

test('students say which way they really fly', () => {
  for (const [right, hand] of [[false, 'LEFT'], [true, 'RIGHT']]) {
    const w = tracon('ISP', '24', { size: 1, rate: 3, pattern: 2, right, visual: true, wind: wind(270, 6), dice: dice(4) }), said = [];
    w.speak = (part) => { said.push(part.show); return null; };
    for (let i = 0; i < 3000; i++) w.step(1);
    const calls = said.filter((s) => /DOWNWIND.*TOUCH AND GO/.test(s)), way = said.filter((s) => /CLOSED TRAFFIC/.test(s));
    assert.ok(calls.length > 3, `${calls.length} calls on the downwind`);
    for (const s of [...calls, ...way]) assert.ok(s.includes(` ${hand} `) || s.startsWith(`${hand} `), s);
  }
});

test('a plane only does what it has heard: nobody turns before the controller has said so', () => {
  const w = tracon('ALB', '19', { size: 2, rate: 10, dice: dice(4) }), told = new Map(), was = new Map();
  w.speak = (part) => { if (!part.p && part.about) told.set(part.about, w.t); return null; };
  for (let i = 0; i < 2400; i++) {
    w.step(1);
    for (const p of w.planes) {
      if (p.vfr || p.down || /over|up/.test(p.job) || (p.sees && /base|final/.test(p.job))) { was.delete(p); continue; } // the first height after takeoff was in its clearance before anybody listened, and on a visual approach it comes down by itself
      if (was.has(p) && was.get(p) !== p.high) assert.ok(w.t - (told.get(p) ?? -1e9) < 30, `${p.one.call} goes to ${p.high / FT} ft, and nobody has told it`);
      was.set(p, p.high);
    }
  }
  assert.ok(told.size > 6);
});

test('a drone on the final: everybody is warned, whoever would hit it goes around, and afterwards everything goes on', () => {
  const w = tracon('ALB', '19', { size: 2, rate: 11, dice: dice(6) }), said = [];
  w.speak = (part) => { said.push(part.show); return null; };
  w.step(1500);
  while (w.planes.some((p) => p.job === 'final' && w.final.at(p.e, p.n).out < 6 * NM)) w.step(1); // nobody is right in front of it when it appears
  const [e, n] = w.final.spot(1500), h = w.final.ground + 15 + 1500 * Math.tan(3 * Math.PI / 180), n0 = said.length;
  let closest = Infinity;
  for (let i = 0; i < 900; i++) { w.step(1, { e, n, h, vel: [0, 0, 0] }); for (const p of w.planes) if (!p.down) closest = Math.min(closest, Math.hypot(p.e - e, p.n - n, p.h - h)); }
  const then = said.slice(n0);
  assert.ok(then.some((s) => /UAS ACTIVITY, \d+ O'CLOCK, .*QUAD COPTER/.test(s)), 'traffic is pointed out');
  assert.ok(then.some((s) => /GO AROUND, DRONE ON THE FINAL/.test(s)) && w.around > 0, then.join(' | '));
  assert.ok(closest > 45, `one came as close as ${closest.toFixed(0)} m`);
  const landed = w.landed;
  w.step(1800);
  assert.ok(w.landed > landed + 2, 'and they land again');
});

test('a drone right before the runway: small ones that fly by looking out of the window go around as well, and come back', () => {
  for (const [seed, right] of [[2, false], [3, true]]) {
    const w = tracon('ISP', '24', { size: 1, rate: 8, pattern: 2, visual: true, right, wind: wind(270, 6), dice: dice(seed) }), said = [];
    w.step(1700);
    w.speak = (part) => { said.push(part.show); return null; };
    const [e, n] = w.final.spot(500), h = w.final.ground + CROSS + 500 * GLIDE;
    let closest = Infinity;
    for (let i = 0; i < 2400; i++) { w.step(0.5, { e, n, h, vel: [0, 0, 0] }); for (const p of w.planes) if (!p.down) closest = Math.min(closest, Math.hypot(p.e - e, p.n - n, p.h - h)); }
    const sent = said.filter((s) => /GO AROUND, DRONE ON THE FINAL\. ENTER (LEFT|RIGHT) DOWNWIND RUNWAY 24\.$/.test(s));
    assert.ok(closest > 45, `one came as close as ${closest.toFixed(0)} m`);
    assert.ok(sent.length > 2 && sent.every((s) => s.includes(right ? 'RIGHT' : 'LEFT')), sent.join(' | '));
    const landed = w.landed;
    w.step(1500);
    assert.ok(w.landed > landed + 3, 'when it is gone they land');
  }
});

test('with the clearance for the approach an assigned speed is over, unless it is said again: 5-7-1', () => {
  let kept = 0, over = 0;
  for (const [seed, sec] of [[13, 1900], [12, 1500]]) {
    const w = tracon('DFW', '17C', { leave: '17R', size: 3, rate: 24, wind: wind(160, 11), dice: dice(seed) }), had = new Map();
    let said = '';
    w.speak = (part) => { if (!part.p) said = part.show; return null; };
    for (let i = 0; i < sec; i++) {
      w.step(1);
      for (const p of w.planes) {
        if (p.vfr) continue;
        if (had.has(p) && had.get(p).job !== 'final' && p.job === 'final' && had.get(p).limit) { // it has just heard it
          const again = /MAINTAIN (\d{3}) UNTIL FIVE MILE FINAL/.exec(said)?.[1];
          if (p.limit) { kept++; assert.ok(!said.startsWith(p.one.brief) || Number(again) === Math.round(p.limit / KT / 10) * 10, `${said} | ${p.limit / KT}`); } else over++;
          assert.ok(!p.limit || p.limit < 178 * KT, `${p.one.call} still has to fly ${(p.limit / KT).toFixed(0)} knots, and nobody has said so`);
        }
        had.set(p, { job: p.job, limit: p.limit });
      }
    }
  }
  assert.ok(kept > 0 && over > 1, `${kept} and ${over}`);
});

test('a drone that is cleared for the approach is one of them: behind the others, before the others, and on the runway in everybody\'s way', () => {
  const said = [], w = tracon('ALB', '19', { size: 2, rate: 13, dice: dice(21) }), out0 = 3 * NM, fast = 38;
  w.step(1500);
  let n = 0;
  while (!w.gap(out0 / fast + 10, out0) && n++ < 900) w.step(1);
  assert.ok(n < 900, 'there is a gap sooner or later');
  w.speak = (part) => { said.push(part.show); return null; };
  const p = w.admit(), at = (out, down = false) => { const [e, n] = w.final.spot(out), a = w.final.course * Math.PI / 180, v = down ? 0 : fast; return { e, n, h: w.final.ground + (down ? 0 : CROSS + out * GLIDE), vel: [v * Math.sin(a), v * Math.cos(a), -v * GLIDE], down, landed: down }; };
  for (let out = out0; out > 0; out -= fast) {
    w.step(1, at(out));
    assert.ok(w.planes.includes(p) && p.job === 'final' && Math.abs(p.eta - w.t - out / fast) < 40, `${p.eta - w.t} s for ${out} m`);
    for (const q of w.planes) if (q !== p && q.job === 'final' && !q.down && !q.vfr) assert.ok(Math.hypot(q.e - p.e, q.n - p.n) > 1.3 * NM || q.h - p.h > 300, `${q.one.call} is too close`);
  }
  assert.ok(!said.some((s) => /DRONE ON THE|UAS ACTIVITY/.test(s)), 'nobody is surprised by it');
  for (let i = 0; i < 600; i++) w.step(1, at(-400, true));
  assert.equal(p.job, 'land');
  assert.ok(said.some((s) => /GO AROUND, DRONE ON THE RUNWAY/.test(s)), 'it stands there for ten minutes');
  const up = { ...at(-600), h: w.final.ground + 40 };
  w.step(3, up);
  assert.ok(!w.guest && !w.planes.includes(p), 'and off it goes, on its own');
  w.admit(); w.dismiss();
  assert.ok(!w.guest && w.before === null);
});

test('nobody who is behind the drone and twice as fast has to fly through it', () => {
  for (let seed = 40; seed < 52; seed++) {
    const w = tracon('ALB', '19', { size: 2, rate: 13, dice: dice(seed) }), out0 = 3 * NM, fast = 38;
    w.step(1500);
    let n = 0;
    while (!w.gap(out0 / fast + 10, out0) && n++ < 1800) w.step(1);
    if (n >= 1800) continue; // no gap in half an hour: then it waits
    const p = w.admit();
    let closest = Infinity;
    for (let out = out0; out > 0; out -= fast) {
      const [e, k] = w.final.spot(out), a = w.final.course * Math.PI / 180;
      w.step(1, { e, n: k, h: w.final.ground + CROSS + out * GLIDE, vel: [fast * Math.sin(a), fast * Math.cos(a), -fast * GLIDE], down: false, landed: false });
      for (const q of w.planes) if (q !== p && q.job === 'final' && !q.down && !q.vfr) closest = Math.min(closest, Math.hypot(q.e - p.e, q.n - p.n) / NM);
    }
    assert.ok(closest > 1, `${closest.toFixed(2)} NM with ${seed}`);
  }
});

test('who comes behind the drone hears that it is a drone', () => {
  const w = tracon('LGA', '22', { size: 3, rate: 15, dice: dice(30) }), said = [];
  w.step(1800);
  for (let round = 0; round < 12 && !said.some((s) => /FOLLOW THE DRONE/.test(s)); round++) {
    for (let n = 0; !w.gap(150, 5200) && n < 900; n++) w.step(1);
    w.speak = (part) => { said.push(part.show); return null; };
    w.admit();
    for (let out = 5200; out > 0; out -= 34) { const [e, n] = w.final.spot(out); w.step(1, { e, n, h: w.final.ground + CROSS + out * GLIDE, vel: [-20, -27, -1.8], down: false, landed: false }); }
    w.dismiss();
    w.step(120);
  }
  assert.ok(said.some((s) => /NUMBER \d, FOLLOW THE DRONE ON A \d MILE FINAL/.test(s) || /FOLLOW THE DRONE, \d MILES AHEAD/.test(s)), said.filter((s) => /FOLLOW/.test(s)).join(' | '));
});

test('they talk about what they have seen, but not all the time', () => {
  const w = tracon('ALB', '19', { size: 2, rate: 11, dice: dice(8) }), said = [];
  w.step(1500);
  w.speak = (part) => { said.push(part.show); return null; };
  assert.equal(w.gossip('nonsense'), false);
  assert.equal(w.gossip('house', () => false), false, 'nobody has a voice for it');
  assert.ok(w.gossip('house'));
  assert.equal(w.gossip('house'), false);
  w.step(60);
  assert.ok(GOSSIP.house.some(([a, b]) => said.some((s) => s.endsWith(a)) && said.some((s) => s.endsWith(b))), said.join(' | '));
});

test('one speaks and the others wait, and what matters comes first', () => {
  const said = [], t = new Talk((p) => { said.push(p.show); return 3; }, () => 0), line = (show) => () => [{ show, say: show }];
  let taken = true;
  t.taken = () => taken;
  t.ask('a', line('LATER'), 5); t.ask('b', line('NOW'), 0); t.ask('c', line('NEVER'), 3); t.ask('d', () => null, 1);
  t.step(1);
  assert.deepEqual(said, [], 'somebody else is talking');
  taken = false;
  assert.ok(t.forget('c') && !t.forget('c'));
  for (let i = 1; i < 12; i += 0.5) t.step(i);
  assert.deepEqual(said, ['NOW', 'LATER']);
  t.ask('x', line('WAITS LONG'), 5);
  for (let i = 12; i < 14; i += 0.5) t.step(i);
  assert.equal(said.at(-1), 'WAITS LONG');
  assert.ok(lasts('ONE TWO THREE FOUR') > 1);
});

test('without a view everybody is on the final before the gate and under the path: 5-9-1', () => {
  const w = tracon('ALB', '19', { size: 2, rate: 11, visual: false, dice: dice(14) }), seen = new Set(), up = [];
  assert.ok(w.gate > 5 * NM);
  for (let i = 0; i < 9000; i++) {
    w.step(1);
    for (const p of w.planes) {
      const s = w.final.at(p.e, p.n), over = p.h - w.final.ground - CROSS - s.out * GLIDE;
      if (p.job === 'final' && p.along && !p.vfr && !seen.has(p)) { seen.add(p); assert.ok(s.out > w.gate - 0.3 * NM && over < 60, `${p.one.call} gets there ${(s.out / NM).toFixed(1)} NM out, ${over.toFixed(0)} m over the path`); }
      if (p.job === 'final' && !p.vfr && !p.low && p.h - w.final.ground < 152) { p.low = true; up.push(over); }
    }
  }
  assert.ok(seen.size > 14 && up.length > 14 && up.every((x) => Math.abs(x) < 6), `at 500 ft ${up.map((x) => x.toFixed(0))} m off the path`);
});

test('between two on the final there is as much room as the book wants', () => {
  const w = tracon('DFW', '17C', { leave: '17R', size: 3, rate: 24, visual: false, dice: dice(12) }), at = [];
  for (let i = 0; i < 5400; i++) { w.step(1); for (const p of w.planes) if (p.job === 'final' && !p.over && w.final.at(p.e, p.n).out <= 0) { p.over = true; const q = w.planes.filter((x) => x !== p && x.job === 'final' && !x.down && w.final.at(x.e, x.n).out > 0).sort((a, b) => w.final.at(a.e, a.n).out - w.final.at(b.e, b.n).out)[0]; if (q) at.push([w.final.at(q.e, q.n).out / NM, behind(p.type, q.type), `${q.one.call} behind ${p.one.call}`]); } }
  assert.ok(at.length > 12, `${at.length}`);
  for (const [is, needs, who] of at) assert.ok(is > needs - 0.25, `${who}: ${is.toFixed(2)} NM instead of ${needs}`);
});
