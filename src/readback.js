// Takes a picture back from the graphics card without anybody noticing: in strips, each one after a picture of its own, and never waiting for the card. In one piece, a map of four million heights stops everything for 10 to 80 milliseconds.
import { FloatType, HalfFloatType, RedFormat, UnsignedByteType } from 'three';
import { rest } from './slices.js';

const STRIP = 1 << 21, AHEAD = 3; // bytes of one strip, and how many are on their way at once
const kinds = new WeakMap(), soon = () => new Promise((ok) => setTimeout(ok, 4));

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
  try {
    for (let y = 0; y < height || out.length;) {
      if (y < height && out.length < AHEAD) {
        const n = Math.min(rows, height - y), buffer = gl.createBuffer();
        gl.bindBuffer(gl.PIXEL_PACK_BUFFER, buffer);
        gl.bufferData(gl.PIXEL_PACK_BUFFER, n * row * px.BYTES_PER_ELEMENT, gl.STREAM_READ);
        within(() => gl.readPixels(0, y, width, n, format, type, 0));
        gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
        out.push({ buffer, sync: gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0), from: y * row, n: n * row });
        gl.flush();
        y += n;
      }
      await soon();
      const r = rest();
      if (r) await r;
      const said = gl.clientWaitSync(out[0].sync, gl.SYNC_FLUSH_COMMANDS_BIT, 0);
      if (said === gl.TIMEOUT_EXPIRED) continue;
      if (said === gl.WAIT_FAILED) throw new Error('the graphics card gave nothing back');
      const { buffer, sync, from, n } = out.shift();
      gl.bindBuffer(gl.PIXEL_PACK_BUFFER, buffer);
      gl.getBufferSubData(gl.PIXEL_PACK_BUFFER, 0, px, from, n);
      gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
      gl.deleteBuffer(buffer);
      gl.deleteSync(sync);
    }
    return px;
  } finally { for (const { buffer, sync } of out) { gl.deleteBuffer(buffer); gl.deleteSync(sync); } }
}
