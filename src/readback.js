// Takes a picture back from the graphics card without anybody noticing: in strips, and never waiting for the card. In one piece, a map of four million heights stops everything for 10 to 80 milliseconds.
// Every question to the card waits until it has looked at all that was asked of it before. On a screen nobody knows when that is, so there is one strip after every picture. With a headset on there is one moment in
// every picture when the card has caught up with everything, see fetched(): then a strip takes a third of the time.
import { FloatType, HalfFloatType, RedFormat, UnsignedByteType } from 'three';
import { rest } from './slices.js';

const STRIP = 1 << 20, AHEAD = 4; // bytes of one strip, and how many are on their way at once
const kinds = new WeakMap(), soon = () => new Promise((ok) => setTimeout(ok, 4)), jobs = []; // who waits for something, the first one first
let count = 0, hand = false, going = false;

/** Does the card hand out numbers of that kind? Asking makes everything wait until it has caught up, so once is enough. */
function gives(renderer, gl, format, type) {
  const known = kinds.get(renderer) ?? kinds.set(renderer, new Map()).get(renderer), key = `${format},${type}`;
  if (!known.has(key)) known.set(key, format === gl.RGBA || (gl.getParameter(gl.IMPLEMENTATION_COLOR_READ_FORMAT) === format && gl.getParameter(gl.IMPLEMENTATION_COLOR_READ_TYPE) === type));
  return known.get(key);
}

/** All of a render target into px, rows from the bottom up: one number per dot when it only has red, else four. Gives px. */
export async function readback(renderer, target, px) {
  const gl = renderer.getContext(), { width, height, texture } = target, format = texture.format === RedFormat ? gl.RED : gl.RGBA, type = { [FloatType]: gl.FLOAT, [HalfFloatType]: gl.HALF_FLOAT, [UnsignedByteType]: gl.UNSIGNED_BYTE }[texture.type], row = px.length / height, frame = renderer.properties.get(target).__webglFramebuffer;
  const rows = Math.max(1, Math.min(height, Math.floor(STRIP / (row * px.BYTES_PER_ELEMENT)))), out = [];
  const within = (work) => { const was = renderer.state.getBoundFramebuffer(gl.READ_FRAMEBUFFER); renderer.state.bindFramebuffer(gl.READ_FRAMEBUFFER, frame); try { return work(); } finally { renderer.state.bindFramebuffer(gl.READ_FRAMEBUFFER, was); } };
  if (!frame || type === undefined || !within(() => gives(renderer, gl, format, type))) return renderer.readRenderTargetPixelsAsync(target, 0, 0, width, height, px); // it knows what to say about that
  return new Promise((ok, no) => {
    let y = 0;
    const end = (err) => { jobs.splice(jobs.indexOf(job), 1); for (const { buffer, sync } of out.splice(0)) { gl.deleteBuffer(buffer); gl.deleteSync(sync); } if (err) no(err); else ok(px); };
    const job = {
      out,
      /** Asks for so many strips more. */
      ask(most) {
        for (; most > 0 && y < height && out.length < AHEAD; most--) {
          const n = Math.min(rows, height - y), buffer = gl.createBuffer();
          gl.bindBuffer(gl.PIXEL_PACK_BUFFER, buffer);
          gl.bufferData(gl.PIXEL_PACK_BUFFER, n * row * px.BYTES_PER_ELEMENT, gl.STREAM_READ);
          within(() => gl.readPixels(0, y, width, n, format, type, 0));
          gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
          out.push({ buffer, sync: gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0), from: y * row, n: n * row, at: ++count });
          gl.flush();
          y += n;
        }
      },
      /** Fetches the first one. sure: it is there, nobody has to ask. Gives whether there was one. */
      take(sure) {
        if (!out.length) return false;
        const said = sure ? gl.CONDITION_SATISFIED : gl.clientWaitSync(out[0].sync, gl.SYNC_FLUSH_COMMANDS_BIT, 0);
        if (said === gl.TIMEOUT_EXPIRED) return false;
        if (said === gl.WAIT_FAILED) { end(new Error('the graphics card gave nothing back')); return false; }
        const { buffer, sync, from, n } = out.shift();
        gl.bindBuffer(gl.PIXEL_PACK_BUFFER, buffer);
        gl.getBufferSubData(gl.PIXEL_PACK_BUFFER, 0, px, from, n);
        gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
        gl.deleteBuffer(buffer);
        gl.deleteSync(sync);
        if (y >= height && !out.length) end();
        return true;
      },
    };
    jobs.push(job);
    job.ask(hand ? AHEAD : 1);
    if (!hand && !going) round();
  });
}

/** Without a headset: one strip for everybody, whenever there is time. */
async function round() {
  going = true;
  while (!hand && jobs.length) {
    await soon();
    for (const j of [...jobs]) {
      const r = rest();
      if (r) await r;
      if (hand) break;
      if (!jobs.includes(j)) continue;
      j.take(false);
      if (jobs.includes(j)) j.ask(1);
    }
  }
  going = false;
}

/** How many strips were asked for so far. */
export const asked = () => count;

/** With a headset on, right after the card is through with a picture: everything that was asked for before it is there, up to the one that asked() gave back then. null: nobody knows that. ms: so long may it take, but one strip there is in any case. */
export function fetched(upTo, ms) {
  const end = performance.now() + ms;
  let any = false;
  for (const j of [...jobs]) {
    while (j.out.length && (upTo === null || j.out[0].at <= upTo)) {
      if (any && performance.now() > end) return;
      if (!j.take(upTo !== null)) break;
      any = true;
    }
    if (jobs.includes(j)) j.ask(AHEAD);
  }
}

/** on: a headset is on, and somebody calls fetched() for every picture. */
export function inHand(on) { hand = on; if (!on && jobs.length && !going) round(); }
