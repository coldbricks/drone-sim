// DJI RC 2 (the Mini 4 Pro's controller with the screen) over USB, read by Chrome itself.
// It only ever asks one question, "where are your sticks?" (set 06, command 01). Nothing is changed on the controller.
// The packet layout was worked out by others, thanks: rusty407/dji-rc2-linux-joystick (MIT), o-gs/dji-firmware-tools, and the
// RC-N1 projects before them. The physical buttons are not in this data, so C/N/S and return-to-home stay on the keyboard.

const table = (poly) => Uint16Array.from({ length: 256 }, (_, i) => {
  let c = i;
  for (let b = 0; b < 8; b++) c = c & 1 ? (c >> 1) ^ poly : c >> 1;
  return c;
});
const T8 = table(0x8c), T16 = table(0x8408);
const crc8 = (d, n) => { let c = 0x77; for (let i = 0; i < n; i++) c = T8[(d[i] ^ c) & 255]; return c & 255; };
const crc16 = (d, n) => { let c = 0x3692; for (let i = 0; i < n; i++) c = (c >> 8) ^ T16[(d[i] ^ c) & 255]; return c; };

/** The stick request with a running number: 13 bytes. */
export function request(seq) {
  const p = new Uint8Array([0x55, 13, 4, 0, 0x0a, 0x06, seq & 255, (seq >> 8) & 255, 0x40, 6, 1, 0, 0]);
  p[3] = crc8(p, 3);
  const c = crc16(p, 11);
  p[11] = c & 255;
  p[12] = c >> 8;
  return p;
}

/** Cuts the byte stream into packets. Anything with a wrong checksum is skipped. */
export class Frames {
  buf = new Uint8Array(0);

  push(bytes) {
    const b = new Uint8Array(this.buf.length + bytes.length), out = [];
    b.set(this.buf);
    b.set(bytes, this.buf.length);
    let i = 0;
    while (i < b.length) {
      if (b[i] !== 0x55) { i++; continue; }
      if (b.length - i < 4) break;
      const f = b.subarray(i), len = (f[1] | (f[2] << 8)) & 0x3ff;
      if (crc8(f, 3) !== f[3] || len < 13) { i++; continue; }
      if (f.length < len) break;
      if (crc16(f, len - 2) !== (f[len - 2] | (f[len - 1] << 8))) { i++; continue; }
      out.push(f.slice(0, len));
      i += len;
    }
    this.buf = b.slice(i);
    return out;
  }
}

const NAMES = ['roll', 'pitch', 'throttle', 'yaw', 'dialL', 'dialR'];
const MID = 1024, SPAN = 660, DEAD = 0.012;

/** Stick values from a reply, -1 to 1 each, or null if this packet is something else. */
export function sticks(f) {
  if (!(f[8] & 0x80) || f[9] !== 6 || f[10] !== 1) return null;
  return fromPayload(f.subarray(11, f.length - 2));
}

export function fromPayload(p) {
  if (p.length < 18) return null;
  const out = {};
  for (let k = 0; k < 6; k++) {
    const v = p[1 + 3 * k] | (p[2 + 3 * k] << 8);
    if (v < MID - SPAN - 40 || v > MID + SPAN + 40) return null; // a different layout: better no sticks than wrong ones
    const x = Math.max(-1, Math.min(1, (v - MID) / SPAN));
    out[NAMES[k]] = Math.abs(x) < DEAD ? 0 : x;
  }
  return out;
}

const DJI = 0x2ca3, QUIET_MS = 300;
const wait = (ms) => new Promise((ok) => setTimeout(ok, ms));
const within = (promise, ms) => Promise.race([promise, wait(ms).then(() => { throw new Error('timeout'); })]);

export class RC2 {
  state = 'off'; // off, opening, live, silent, driver (Windows has no driver for the stick channel yet), gone
  #values = null;
  #heard = 0;
  #device = null;

  constructor(usb = globalThis.navigator?.usb) {
    this.usb = usb;
    usb?.addEventListener?.('connect', (e) => { if (e.device.vendorId === DJI && !this.#device) this.#open(e.device); });
    usb?.addEventListener?.('disconnect', (e) => { if (e.device === this.#device) this.#lose(); });
  }

  /** A controller that was allowed on an earlier visit comes back by itself. */
  async resume() {
    const d = (await this.usb?.getDevices?.() ?? []).find((x) => x.vendorId === DJI);
    if (d) await this.#open(d);
  }

  /** Needs a click: Chrome shows its own list, and there one picks the controller. */
  async pick() {
    if (!this.usb) { this.state = 'nousb'; return; }
    let d;
    try { d = await this.usb.requestDevice({ filters: [{ vendorId: DJI }] }); } catch { return; } // closed the list
    await this.#open(d);
  }

  /** The sticks, or null when there is nothing fresh. A silent controller must never keep an old stick held. */
  read(now = performance.now()) {
    if (this.state === 'live' && now - this.#heard > QUIET_MS) this.state = 'silent';
    return this.state === 'live' ? this.#values : null;
  }

  #lose() { this.#device = null; this.#values = null; this.state = 'gone'; }

  async #open(d) {
    if (this.#device === d && (this.state === 'live' || this.state === 'opening')) return;
    this.#device = d;
    this.state = 'opening';
    try {
      await within(d.open(), 3000);
      if (!d.configuration) await d.selectConfiguration(1);
      // the stick channel is the vendor interface FF.43.01; FF.42.01 next to it is ADB and is left alone
      const part = d.configuration.interfaces.map((i) => ({ n: i.interfaceNumber, a: i.alternates[0] }))
        .find(({ a }) => a.interfaceClass === 0xff && a.interfaceSubclass === 0x43 && a.interfaceProtocol === 1);
      if (!part) throw new Error('no stick channel');
      await within(d.claimInterface(part.n), 2500); // without a driver Chrome neither takes nor refuses it
      const ep = (dir) => part.a.endpoints.find((e) => e.direction === dir && e.type === 'bulk').endpointNumber;
      this.state = 'silent';
      this.#listen(d, ep('in'));
      this.#ask(d, ep('out'));
    } catch (err) {
      this.error = String(err?.message ?? err);
      if (this.#device === d) this.state = 'driver';
      try { await d.close(); } catch { /* it was never open */ }
      this.#device = null;
    }
  }

  async #listen(d, ep) {
    const frames = new Frames();
    while (this.#device === d) {
      let r;
      try { r = await d.transferIn(ep, 4096); } catch { if (this.#device === d) this.#lose(); return; }
      if (r.status === 'stall') { await d.clearHalt('in', ep); continue; }
      for (const f of frames.push(new Uint8Array(r.data.buffer, r.data.byteOffset, r.data.byteLength))) {
        const v = sticks(f);
        if (v) { this.#values = v; this.#heard = performance.now(); this.state = 'live'; }
      }
    }
  }

  async #ask(d, ep) {
    for (let seq = 1; this.#device === d; seq++) {
      try { await d.transferOut(ep, request(seq)); } catch { if (this.#device === d) this.#lose(); return; }
      await wait(8);
    }
  }
}
