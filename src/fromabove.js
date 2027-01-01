// The aerial photo of a square of the map, the way our server keeps it: one JPEG, or four that belong together. It asks for those at the same time, that is three times as fast as all of it in one piece.
const FOUR = 0x344a5047; // "4JPG", then how long each of the four is, then the four, from the northwest to the southeast

/** blob: what the server gave, how: for createImageBitmap(). Gives one picture. */
export async function whole(blob, how) {
  const head = new DataView(await blob.slice(0, 20).arrayBuffer());
  if (head.byteLength < 20 || head.getUint32(0) !== FOUR) return createImageBitmap(blob, how);
  let at = 20;
  const four = await Promise.all([0, 1, 2, 3].map((k) => { const n = head.getUint32(4 + 4 * k, true), part = blob.slice(at, at + n, 'image/jpeg'); at += n; return createImageBitmap(part, how); })), [a, b, c] = four, [wide, high] = [a.width, a.height];
  const g = new OffscreenCanvas(wide + b.width, high + c.height).getContext('2d', { alpha: false, willReadFrequently: true }); // on the processor: the graphics card has enough to do
  four.forEach((p, k) => { g.drawImage(p, k % 2 * wide, k < 2 ? 0 : high); p.close(); }); // one that is closed has no size anymore
  return g.canvas.transferToImageBitmap();
}
