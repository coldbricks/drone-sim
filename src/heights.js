// The public heights have broken spots along every river that rises and falls with the tide: dots without a height, and around them what is left when a picture with such dots in it is made smaller. One is 30,000 meters deep, the next
// one 500 meters high, and the ground was pulled up to it like a tent. And out at sea they are the heights of its floor. This puts it right before anything is built on it.

/** Is there land here that is lower than the sea? Death Valley, and the valley around the Salton Sea. Everywhere else what is lower is water. */
export const dry = (lat, lon) => (lat > 35.4 && lat < 37.4 && lon > -117.7 && lon < -116) || (lat > 32.4 && lat < 34 && lon > -116.6 && lon < -115);

/** h: heights in meters over the sea, size: so many in a row, wide: meters from one to the next. Changes them in place, and gives how many were broken. */
export function mend(h, size, wide, { below = false } = {}) {
  const limit = Math.max(60, 5 * wide), n = h.length, last = size - 1, bad = new Uint8Array(n); // no slope is that steep
  const five = new Float64Array(49), off = new Float64Array(49), steep = Math.max(40, 1.2 * wide); let wrong = 0, todo = [];
  // what is next to something impossibly deep has no height worth keeping: it is filled from around it
  for (let y = 0, i = 0; y < size; y++) for (let x = 0; x < size; x++, i++) {
    const v = h[i];
    if (v > -25) continue;
    const jump = Math.max(Math.abs(v - h[x ? i - 1 : i + 1]), Math.abs(v - h[x < last ? i + 1 : i - 1]), Math.abs(v - h[y ? i - size : i + size]), Math.abs(v - h[y < last ? i + size : i - size]));
    if (jump <= limit && v > -12000) continue; // the floor of the sea
    for (let b = Math.max(0, y - 3); b <= Math.min(last, y + 3); b++) for (let a = Math.max(0, x - 3); a <= Math.min(last, x + 3); a++) { const k = b * size + a; if (!bad[k]) { bad[k] = 1; todo.push(k); } }
  }
  // and around lakes there are pits and peaks side by side, where the land is flat. Nature does not do that: a butte has no pit next to it, and a canyon has steep land all around
  for (let y = 0, i = 0; y < size; y++) for (let x = 0; x < size; x++, i++) {
    if (!((x && Math.abs(h[i] - h[i - 1]) > steep) || (y && Math.abs(h[i] - h[i - size]) > steep)) || bad[i]) continue;
    const y0 = Math.max(0, y - 3), y1 = Math.min(last, y + 3), x0 = Math.max(0, x - 3), x1 = Math.min(last, x + 3); let many = 0;
    for (let b = y0; b <= y1; b++) for (let a = x0; a <= x1; a++) five[many++] = h[b * size + a];
    const mid = five.subarray(0, many).sort()[many >> 1];
    for (let k = 0; k < many; k++) off[k] = Math.abs(five[k] - mid);
    const odd = Math.max(40, 8 * off.subarray(0, many).sort()[many >> 1]); let pits = 0, peaks = 0;
    for (let k = 0; k < many; k++) if (five[k] < mid - odd) pits++; else if (five[k] > mid + odd) peaks++;
    if (!pits || !peaks || pits + peaks > 0.45 * many) continue;
    for (let b = y0; b <= y1; b++) for (let a = x0; a <= x1; a++) { const k = b * size + a; if (!bad[k] && Math.abs(h[k] - mid) > 0.5 * odd) { bad[k] = 1; todo.push(k); } }
  }
  wrong = todo.length;
  const around = (i, from, to) => { let sum = 0, many = 0; const x = i % size, y = (i - x) / size; for (let b = Math.max(0, y - 1); b <= Math.min(last, y + 1); b++) for (let a = Math.max(0, x - 1); a <= Math.min(last, x + 1); a++) { const k = b * size + a; if (!bad[k]) { sum += h[k]; many++; } } if (many) from.push(i, sum / many); else to.push(i); };
  while (todo.length) { // from its edge inward, one ring after the other
    const put = [], rest = [];
    for (const i of todo) around(i, put, rest);
    if (!put.length) { for (const i of rest) h[i] = 0; break; }
    for (let k = 0; k < put.length; k += 2) { h[put[k]] = put[k + 1]; bad[put[k]] = 0; }
    todo = rest;
  }
  if (!below) for (let i = 0; i < n; i++) if (h[i] < 0) h[i] = 0; // the sea is flat
  // a needle of a few dots that stands alone
  for (let turn = 0, more = true; turn < 3 && more; turn++) {
    const put = [];
    for (let y = 0, i = 0; y < size; y++) for (let x = 0; x < size; x++, i++) {
      const v = h[i], w = h[i - Math.min(x, 3)], e = h[i + Math.min(last - x, 3)], s = h[i - size * Math.min(y, 3)], t = h[i + size * Math.min(last - y, 3)];
      if ((x && Math.abs(v - w) <= limit) || (x < last && Math.abs(v - e) <= limit) || (y && Math.abs(v - s) <= limit) || (y < last && Math.abs(v - t) <= limit)) continue;
      let many = 0, kin = 0;
      for (let b = Math.max(0, y - 2); b <= Math.min(last, y + 2); b++) for (let a = Math.max(0, x - 2); a <= Math.min(last, x + 2); a++) { const q = h[b * size + a]; five[many++] = q; if (Math.abs(q - v) <= limit) kin++; }
      const mid = five.subarray(0, many).sort()[many >> 1];
      if (kin <= 9 && Math.abs(v - mid) > limit) put.push(i, mid);
    }
    for (let k = 0; k < put.length; k += 2) h[put[k]] = put[k + 1];
    wrong += put.length / 2; more = put.length > 0;
  }
  return wrong;
}
