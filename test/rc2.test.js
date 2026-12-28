// The controller reader against a recording of a real RC 2 (rusty407/dji-rc2-linux-joystick, MIT): each stick and dial was moved, one at a time.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { request, Frames, sticks, fromPayload, RC2 } from '../src/rc2.js';

const hex = (s) => Uint8Array.from(s.match(/../g).map((x) => parseInt(x, 16)));
const lines = readFileSync(new URL('rc2_recording.log', import.meta.url), 'utf8').split(/\r?\n/).filter((l) => l && l[0] !== '#').map((l) => l.split(' '));

// the same checksums again, written the slow way, so the reader is not checked against itself
const crc = (d, seed, poly) => { let c = seed; for (const b of d) { c ^= b; for (let i = 0; i < 8; i++) c = c & 1 ? (c >> 1) ^ poly : c >> 1; } return c; };
function reply(payload, seq = 1) {
  const n = 13 + payload.length, p = [0x55, n & 255, 4 | (n >> 8), 0, 6, 0x0a, seq & 255, seq >> 8, 0x80, 6, 1, ...payload];
  p[3] = crc(p.slice(0, 3), 0x77, 0x8c);
  const c = crc(p, 0x3692, 0x8408);
  return Uint8Array.from([...p, c & 255, c >> 8]);
}

test('the request is byte for byte the one a real RC 2 answered', () => {
  assert.deepEqual([...request(0x34eb)], [...hex('550d04330a06eb344006017424')]);
});

test('every reply in the recording gives six sticks, and all of them reach both ends', () => {
  assert.ok(lines.length > 1000);
  const lo = {}, hi = {};
  for (const [, p] of lines) {
    const v = fromPayload(hex(p));
    assert.ok(v);
    for (const k in v) { lo[k] = Math.min(lo[k] ?? 0, v[k]); hi[k] = Math.max(hi[k] ?? 0, v[k]); }
  }
  for (const k of ['roll', 'pitch', 'throttle', 'yaw', 'dialL', 'dialR']) assert.ok(lo[k] < -0.95 && hi[k] > 0.95, `${k} ${lo[k]} ${hi[k]}`);
  assert.deepEqual(Object.values(fromPayload(hex(lines[0][1]))), [0, 0, 0, 0, 0, 0], 'hands off means zero');
});

test('packets survive being cut in pieces, with noise in between', () => {
  const all = lines.slice(0, 300).flatMap(([, p], i) => [0x55, 0x00, 0x99, ...reply(hex(p), i)]), f = new Frames();
  let n = 0;
  for (let i = 0; i < all.length; i += 7) n += f.push(Uint8Array.from(all.slice(i, i + 7))).filter(sticks).length;
  assert.equal(n, 300);
});

test('a damaged packet and an unknown layout give no sticks', () => {
  const bad = reply(hex(lines[0][1]));
  bad[14] ^= 4;
  assert.equal(new Frames().push(bad).length, 0);
  assert.equal(fromPayload(new Uint8Array(18).fill(255)), null);
});

// A stand-in for Chrome's USB device that answers with the recording.
function fakeUsb({ claim = async () => {} } = {}) {
  const waiting = [], out = [];
  let i = 0;
  const device = {
    vendorId: 0x2ca3, productId: 0x1021, sent: [], mute: false,
    configuration: { interfaces: [
      { interfaceNumber: 2, alternates: [{ interfaceClass: 255, interfaceSubclass: 0x42, interfaceProtocol: 1, endpoints: [] }] },
      { interfaceNumber: 0, alternates: [{ interfaceClass: 255, interfaceSubclass: 0x43, interfaceProtocol: 1, endpoints: [{ direction: 'out', type: 'bulk', endpointNumber: 1 }, { direction: 'in', type: 'bulk', endpointNumber: 1 }] }] }] },
    async open() {}, async close() {}, claimInterface: claim,
    async transferOut(ep, d) { this.sent.push([...d]); if (!this.mute) { out.push(reply(hex(lines[i++ % lines.length][1]), i)); waiting.shift()?.(); } },
    async transferIn() { if (!out.length) await new Promise((ok) => waiting.push(ok)); const b = out.shift(); return { status: 'ok', data: new DataView(b.buffer) }; },
  };
  return { device, addEventListener() {}, getDevices: async () => [], requestDevice: async () => device };
}
const sleep = (ms) => new Promise((ok) => setTimeout(ok, ms));

test('live: sticks arrive, only the stick question is ever sent, silence lets go of the sticks', async () => {
  const usb = fakeUsb(), rc = new RC2(usb);
  await rc.pick();
  await sleep(120);
  assert.equal(rc.state, 'live');
  assert.equal(typeof rc.read().pitch, 'number');
  assert.ok(usb.device.sent.every((p) => p.length === 13 && p[9] === 6 && p[10] === 1));
  usb.device.mute = true;
  await sleep(400);
  assert.equal(rc.read(), null);
  assert.equal(rc.state, 'silent');
  usb.device.mute = false;
  await sleep(60);
  assert.ok(rc.read());
  usb.device.transferOut = async () => { throw new Error('unplugged'); };
  await sleep(40);
  assert.equal(rc.state, 'gone');
});

test('no Windows driver yet: says so instead of hanging', async () => {
  const rc = new RC2(fakeUsb({ claim: () => new Promise(() => {}) }));
  await rc.pick();
  assert.equal(rc.state, 'driver');
});
