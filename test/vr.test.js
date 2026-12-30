// How finely the picture for a headset is drawn: as fine as the graphics card keeps up with, without swinging back and forth.
import assert from 'node:assert/strict';
import { test } from 'node:test';

globalThis.document ??= { createElementNS: () => ({}) };
const { Vr, beatOf } = await import('../src/vr.js');

const STEPS = [0.5, 0.56, 0.63, 0.71, 0.8, 0.9, 1];
/** Flies for so many seconds with a card that needs cost(sharpness, time) ms: whatever takes longer than the beat of the headset has to wait for the next one. Gives every change. */
function fly(vr, sec, cost, t0 = 1e6) {
  const all = [];
  for (let t = t0; t < t0 + 1000 * sec; t += vr.gap) { const ms = cost(STEPS[vr.sharp], t); vr.gap = Math.max(1, Math.ceil(ms / vr.beat)) * vr.beat; if (vr.spent(ms, t)) all.push([t, vr.sharp]); }
  return all;
}
const make = () => { const vr = new Vr({}, true, {}); vr.anew(); vr.beat = 1000 / 90; return vr; };

test('a card that keeps up draws as finely as the headset can show, and nothing ever changes', () => {
  assert.equal(fly(make(), 60, (k) => 1 + 6 * k * k).length, 0);
  const vr = make(); vr.sharp = 0;
  fly(vr, 25, (k) => 1 + 6 * k * k);
  assert.equal(vr.sharp, 6);
});

test('a card that slows itself down when it has little to do: still as fine as it gets', () => {
  const vr = make(); vr.sharp = 2;
  fly(vr, 25, () => 0.85 * vr.beat);
  assert.equal(vr.sharp, 6);
});

test('too slow: coarser until none is late, and then it hardly ever tries again', () => {
  const vr = make(), all = fly(vr, 120, (k) => 1.5 + 13 * k * k), late = all.filter(([, s], i) => s < (all[i - 1]?.[1] ?? 6));
  assert.ok(all[0][0] - 1e6 < 3500, `${all[0]}`);
  assert.ok(1.5 + 13 * STEPS[vr.sharp] ** 2 < vr.beat * 1.15);
  assert.ok(late.length <= 8, `${late.length} times too fine in two minutes`);
});

test('dust and fire for ten seconds: coarser, and fine again afterward', () => {
  const vr = make(), all = fly(vr, 45, (k, t) => 1 + (t > 1.005e6 && t < 1.015e6 ? 14 : 5) * k * k);
  assert.ok(all.some(([t, s]) => t < 1.0085e6 && s < 6), `${all[0]}`);
  assert.equal(vr.sharp, 6);
});

test('the processor is late, not the card: that is no reason for a blurry picture', () => {
  const vr = make(); let n = 0;
  for (let t = 1e6; t < 1.03e6; t += vr.gap) { vr.gap = (n++ % 4 ? 1 : 2) * vr.beat; assert.equal(vr.spent(3, t), false); }
});

test('a place loads, with two seconds of bustle: as fine as before a few seconds later', () => {
  const vr = make();
  fly(vr, 14, (k, t) => (t < 1.002e6 ? 30 : 1 + 5 * k * k));
  assert.equal(vr.sharp, 6);
});

test('something else is in the way: it tries once whether coarser helps, and then it is sharp again and stays that way', () => {
  const vr = make(); let n = 0;
  const all = [];
  for (let t = 1e6; t < 1.029e6; t += vr.gap) { vr.gap = (n++ % 4 ? 1 : 2) * vr.beat; if (vr.spent(0.6 * vr.beat, t)) all.push(vr.sharp); }
  assert.deepEqual(all, [5, 6]);
});

/** The same, when the page waits for the card itself: what a picture took, for the processor and for so many million pixels, with some scatter, and what the browser and the headset need on top. late: how often the
 *  headset skips one all by itself. Gives every change, how much of the time it was as sharp as can be, and how many came late in the last ten seconds. */
function wait(vr, sec, { cpu = 3.6, million = 12.6, each = 0.28, more = 2.3, late = () => false } = {}, t0 = 1e6) {
  const all = [], end = t0 + 1000 * sec, { beat } = vr; let n = 0, best = 0, last = 0, bad = 0; // it may decide to take every other one, but the headset keeps its beat
  vr.waits = true;
  for (let t = t0; t < end; t += vr.gap) {
    vr.took = (cpu + each * million * STEPS[vr.sharp] ** 2) * [0.92, 1, 0.97, 1.1, 0.95, 1.03, 1, 1.15, 0.98, 1.05][n++ % 10];
    vr.gap = (Math.max(1, Math.ceil((vr.took + more) / beat)) + (late(n) ? 1 : 0)) * beat;
    if (vr.sharp === 6) best += vr.gap;
    if (t > end - 1e4) { last++; bad += vr.gap > 1.4 * vr.beat; }
    if (vr.spent(1, t)) all.push(vr.sharp);
  }
  return { all, best: best / (1000 * sec), late: bad / last };
}

test('it waits for the card itself: then its own time counts, not what the card says', () => {
  const vr = make();
  assert.deepEqual(wait(vr, 60).all, []);
  const slow = wait(vr, 60, { each: 0.9 }, 2e6);
  assert.ok(slow.all[0] < 6 && slow.late < 0.09, JSON.stringify(slow));
  wait(vr, 90, {}, 3e6);
  assert.equal(vr.sharp, 6, 'as fine as before when that is over');
});

test('whatever the headset needs for itself: it finds what fits, and hardly ever tries again', () => {
  for (const more of [1, 3, 4, 5]) {
    const vr = make(), first = wait(vr, 20, { more }), then = wait(vr, 180, { more }, 1.02e6);
    assert.ok(then.late < 0.09, `${more} ms: ${JSON.stringify(then)}`);
    assert.ok(then.all.length <= 12, `${more} ms: ${first.all.join()} and then ${then.all.join()}`);
  }
});

test('120 times a second: a few late ones are better than a blurry picture', () => {
  const vr = make(); vr.beat = 1000 / 120;
  const { all, late } = wait(vr, 60);
  assert.ok(late < 0.26 && vr.sharp >= 3, `${all.join()}, ${late}`);
  assert.equal(vr.strained, false);
  wait(vr, 6, { cpu: 4.6 }, 2e6);
  assert.equal(vr.strained, false, 'something breaks for a few seconds');
  wait(vr, 20, { cpu: 7 }, 3e6);
  assert.ok(vr.strained, 'that is too much');
});

test('144 times a second: not even the coarsest picture keeps up, so every other one, steady and as sharp as can be', () => {
  const vr = make(); vr.beat = 1000 / 144;
  const first = wait(vr, 12);
  assert.ok(vr.sharp === 6 && Math.abs(vr.beat - 1000 / 72) < 0.01, `${first.all.join()}, ${vr.beat}`);
  assert.ok(vr.strained, 'and it says so');
  vr.beat /= 2; // the headset still asks 144 times
  const { beat } = vr; let late = 0, n = 0;
  for (let t = 2e6; t < 2.06e6; t += vr.gap) { vr.beat = 2 * beat; vr.took = 7.1 * [0.92, 1.1, 1, 1.15][n++ % 4]; vr.gap = Math.ceil((vr.took + 2.3) / beat) * beat; late += vr.gap > 2.5 * beat; assert.equal(vr.spent(1, t), false); }
  assert.equal(late, 0);
});

test('the headset only asks for every other picture, or something else is in the way: as sharp as before nearly all the time', () => {
  for (const late of [() => true, (n) => n % 4 === 0]) { const vr = make(), r = wait(vr, 600, { late }); assert.ok(r.best > 0.9 && vr.sharp === 6, JSON.stringify(r)); }
});

test('how often the headset asks: right even when nearly every picture comes late', () => {
  let seed = 7; const dice = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (const hz of [72, 80, 90, 120]) for (const late of [0, 0.1, 0.5, 0.9, 1]) for (const jitter of [0, 1.2]) {
    const gaps = Array.from({ length: 60 }, () => (1000 / hz) * (dice() < late ? 2 : 1) + (dice() - 0.5) * 2 * jitter);
    if (dice() < 0.5) gaps[7] = 400; // something was loaded
    assert.equal(Math.round(1000 / beatOf(gaps)), hz, `${hz} Hz, ${late * 100} % late, ${jitter} ms`);
  }
  assert.equal(beatOf([300, 400]), null);
});

test('somebody wants it one way: exactly as fine as that, whatever comes late, and by itself again afterward', () => {
  const vr = make();
  vr.fixed = 6; vr.sharp = 3;
  assert.equal(vr.spent(1, 1e6), true, 'at once');
  for (let t = 1e6; t < 1.02e6; t += 22) { vr.gap = 22; assert.equal(vr.spent(30, t), false); }
  assert.equal(vr.sharp, 6);
  assert.equal(vr.brace(true), false, 'not even for a meteor');
  assert.equal(vr.sharp, 6);
  vr.fixed = 2;
  vr.spent(1, 1.03e6);
  assert.equal(vr.sharp, 2);
  vr.fixed = null;
  fly(vr, 60, () => 4, 1.04e6);
  assert.equal(vr.sharp, 6);
});
