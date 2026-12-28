// Where did the sun stand when Google's pictures were taken? Nobody says, but the shadows do. From straight above: how high everything is,
// and how bright it is in the picture. For a possible sun the heights tell which spots lie in shade and which slopes face the light; the
// right sun is the one whose light agrees best with the picture.

const RAD = Math.PI / 180, VEIL = [0.0055, 0.0135, 0.031];

/** The haze over the pictures: what even the darkest corners still have. Never more than the usual haze, for places without dark corners. */
export function haze(color, most = [0.0088, 0.0178, 0.045]) {
  return [0, 1, 2].map((c) => { const v = []; for (let k = 0; k < color.length; k += 4) if (color[k + 3] > 0) v.push(color[k + c]); v.sort((a, b) => a - b); return v.length ? Math.round(Math.min(most[c], v[Math.floor(v.length * 0.002)]) * 0.92 * 1e5) / 1e5 : most[c]; });
}

const LUMA = [0.2126, 0.7152, 0.0722], bright = (c) => c[0] * LUMA[0] + c[1] * LUMA[1] + c[2] * LUMA[2];

/** Google's cameras see colors a little off, differently from place to place. Streets and parking lots in the sun are gray, so they show by how much.
 *  Returns white: three factors that make gray gray again, and expose: how much more light a camera would give a place that is mostly dark woods.
 *  sunny(k): did the sun shine on spot k, and is it level there? */
export function camera(color, veil, sunny) {
  const red = [], blue = [];
  let sum = 0, count = 0;
  for (let k = 0; k < color.length / 4; k++) {
    if (!(color[4 * k + 3] > 0)) continue;
    const c = [0, 1, 2].map((q) => Math.max(1e-4, color[4 * k + q] - veil[q])), l = bright(c);
    if (l > 0.03 || !sunny(k)) { sum += Math.log(l); count++; } // level, in the sun and still dark: that is water, it says nothing about the light
    if (l > 0.12 && l < 0.5 && Math.max(...c) < 1.45 * Math.min(...c) && sunny(k)) { red.push(c[0] / c[1]); blue.push(c[2] / c[1]); }
  }
  const middle = (a) => a.sort((p, q) => p - q)[a.length >> 1], fit = (v) => Math.max(0.8, Math.min(1.2, v)), w = red.length > 300 ? [fit(1.03 / middle(red)), 1, fit(0.95 / middle(blue))] : [1, 1, 1], l = bright(w);
  return { white: w.map((v) => Math.round(v / l * 1e3) / 1e3), expose: count ? Math.round(Math.max(0.95, Math.min(1.25, (0.16 / Math.exp(sum / count)) ** 0.45)) * 1e3) / 1e3 : 1 };
}

/** height: meters, north row first; color: linear rgba; n x n spots of `cell` meters. Returns { azimuth, height, fit, veil, white, expose }, fit 0.2 is weak, 0.5 is clear. */
export function sunFit(height, color, n, cell = 1) {
  const L = new Float32Array(n * n), kind = new Uint8Array(n * n), N = new Float32Array(n * n * 3), use = [], y = new Float32Array(n * n);
  for (let j = 1; j < n - 1; j++) for (let i = 1; i < n - 1; i++) { let s = 0; for (let b = -1; b < 2; b++) for (let a = -1; a < 2; a++) s += height[(j + b) * n + i + a] * (a ? 1 : 2) * (b ? 1 : 2); y[j * n + i] = s / 16; }
  const order = Float32Array.from(height).sort(), middle = order[order.length >> 1] + 4;
  for (let j = 3; j < n - 3; j++) for (let i = 3; i < n - 3; i++) {
    const k = j * n + i, c = [0, 1, 2].map((q) => Math.max(0, color[4 * k + q] - VEIL[q] * 0.9)), all = c[0] + c[1] + c[2];
    if (!(color[4 * k + 3] > 0)) continue;
    const gx = (y[k + 1] - y[k - 1]) / 2 / cell, gz = (y[k + n] - y[k - n]) / 2 / cell, l = Math.hypot(gx, 1, gz);
    N[3 * k] = -gx / l; N[3 * k + 1] = 1 / l; N[3 * k + 2] = -gz / l;
    L[k] = Math.log(c[0] * 0.2126 + c[1] * 0.7152 + c[2] * 0.0722 + 0.004);
    kind[k] = (c[1] / (all + 1e-4) > 0.4 ? 1 : 0) + (height[k] > middle ? 2 : 0); // green or gray, high or low: each is compared with its own kind only
    use.push(k);
  }
  const veil = haze(color);
  if (use.length < n * n / 4) return { azimuth: 180, height: 55, fit: 0, veil, ...camera(color, veil, () => true) };
  const top = new Float32Array(n * n), I = new Float32Array(n * n), seen = new Map(), steps = [];
  for (let t = 1.5; t < 20; t++) steps.push(t);
  for (let t = 20; t < 70 / cell; t += 2) steps.push(t);
  const look = (az) => { // the steepest thing between every spot and the sky on that side
    const dx = Math.sin(az * RAD), dz = -Math.cos(az * RAD);
    top.fill(-1);
    for (const t of steps) {
      const ox = dx * t, oz = dz * t, ix = Math.floor(ox), iz = Math.floor(oz), fx = ox - ix, fz = oz - iz, a = (1 - fx) * (1 - fz), b = fx * (1 - fz), c = (1 - fx) * fz, d = fx * fz, far = 1 / (t * cell), at = iz * n + ix;
      for (let j = Math.max(3, -iz); j < Math.min(n - 3, n - 1 - iz); j++) for (let i = Math.max(3, -ix), e = Math.min(n - 3, n - 1 - ix); i < e; i++) {
        const k = j * n + i, q = k + at, s = (height[q] * a + height[q + 1] * b + height[q + n] * c + height[q + n + 1] * d - height[k] - 0.25) * far;
        if (s > top[k]) top[k] = s;
      }
    }
    for (const k of use) top[k] = Math.atan(top[k]) / RAD;
  };
  const score = (az, h) => {
    const sx = Math.sin(az * RAD) * Math.cos(h * RAD), sy = Math.sin(h * RAD), sz = -Math.cos(az * RAD) * Math.cos(h * RAD), count = [0, 0, 0, 0], a = [0, 0, 0, 0], b = [0, 0, 0, 0];
    for (const k of use) { const z = (top[k] - h) / 2.5, lit = z > 8 ? 0 : z < -8 ? 1 : 1 / (1 + Math.exp(z)), v = Math.log(1 + 5 * lit * Math.max(0, N[3 * k] * sx + N[3 * k + 1] * sy + N[3 * k + 2] * sz) / sy); I[k] = v; count[kind[k]]++; a[kind[k]] += v; b[kind[k]] += L[k]; }
    let ab = 0, aa = 0, bb = 0;
    for (const k of use) { const q = kind[k]; if (count[q] < 400) continue; const p = I[k] - a[q] / count[q], r = L[k] - b[q] / count[q]; ab += p * r; aa += p * p; bb += r * r; }
    return ab / Math.sqrt(aa * bb + 1e-9);
  };
  let best = { azimuth: 180, height: 55, fit: -1 };
  const run = (azs, hs) => { for (const az of azs) { const todo = hs.filter((h) => h > 8 && h < 80 && !seen.has(az * 100 + h)); if (!todo.length) continue; look(az); for (const h of todo) { const f = score(az, h); seen.set(az * 100 + h, f); if (f > best.fit) best = { azimuth: az, height: h, fit: f }; } } };
  const range = (a, b, s) => Array.from({ length: Math.floor((b - a) / s) + 1 }, (_, i) => a + i * s);
  run(range(84, 276, 12), range(20, 74, 9));
  run(range(best.azimuth - 8, best.azimuth + 8, 4), range(best.height - 6, best.height + 6, 3));
  run(range(best.azimuth - 2, best.azimuth + 2, 1), range(best.height - 2, best.height + 2, 1));
  look(best.azimuth);
  return { ...best, veil, ...camera(color, veil, (k) => N[3 * k + 1] > 0.99 && (best.fit < 0.2 || top[k] < best.height - 8)) };
}
