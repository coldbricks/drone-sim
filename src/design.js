// Takes a drone apart that comes as one single skin (Tripo makes them like that): finds the propellers, the motors and the arms by their shape,
// so that the propellers can turn and everything can fly off when it crashes. No screen in here: it runs in a worker and in the tests.
// The drone stands on y = 0 or anywhere else, y is up. All lengths in here are parts of its width.

const CELLS = 420;

/** The smallest circle around points [x, z, x, z, ...]. */
export function around(p) {
  let x = p[0], z = p[1], r = 0, step = 1;
  const far = () => { let k = 0, d = -1; for (let i = 0; i < p.length; i += 2) { const e = (p[i] - x) ** 2 + (p[i + 1] - z) ** 2; if (e > d) { d = e; k = i; } } return [k, Math.sqrt(d)]; };
  for (let i = 0; i < p.length; i += 2) { x += (p[i] - x) / (i / 2 + 1); z += (p[i + 1] - z) / (i / 2 + 1); }
  for (let i = 0; i < 600; i++, step *= 0.985) { const [k, d] = far(); x += (p[k] - x) * 0.25 * step; z += (p[k + 1] - z) * 0.25 * step; r = d; }
  return { x, z, r: far()[1] || r };
}

/** pos: three numbers per point, index: three points per triangle. eye: { lo, hi }, a box around the camera, if one knows it.
 *  Gives { size, lo, hi, rotors: [{ x, z, r: how long a blade is, cut: where the propeller begins, low: where the motor ends, bell: how wide the motor is, veil: how dense its blur is }],
 *  parts: [{ name: 'body' | 'cover' | 'eye' | 'blades' | 'motor' | 'arm', rotor, index, lo, hi }] }, or null when this is no drone. */
export function takeApart(pos, index, { eye = null } = {}) {
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity], tris = index.length / 3;
  for (let i = 0; i < pos.length; i += 3) for (let a = 0; a < 3; a++) { const v = pos[i + a]; if (v < lo[a]) lo[a] = v; if (v > hi[a]) hi[a] = v; }
  const W = Math.max(hi[0] - lo[0], hi[2] - lo[2]), cx = (lo[0] + hi[0]) / 2, cz = (lo[2] + hi[2]) / 2, cell = 1.02 * W / CELLS, x0 = cx - 0.51 * W, z0 = cz - 0.51 * W;
  if (!(W > 0)) return null;

  // seen from above: how high the top is in every cell
  const top = new Float32Array(CELLS * CELLS).fill(-Infinity);
  for (let t = 0; t < tris; t++) {
    const [a, b, c] = [3 * index[3 * t], 3 * index[3 * t + 1], 3 * index[3 * t + 2]], ax = (pos[a] - x0) / cell, az = (pos[a + 2] - z0) / cell, bx = (pos[b] - x0) / cell, bz = (pos[b + 2] - z0) / cell, dx = (pos[c] - x0) / cell, dz = (pos[c + 2] - z0) / cell;
    const u0 = Math.floor(Math.min(ax, bx, dx)), u1 = Math.floor(Math.max(ax, bx, dx)), v0 = Math.floor(Math.min(az, bz, dz)), v1 = Math.floor(Math.max(az, bz, dz)), y = Math.max(pos[a + 1], pos[b + 1], pos[c + 1]), area = (bx - ax) * (dz - az) - (bz - az) * (dx - ax);
    for (let v = v0; v <= v1; v++) for (let u = u0; u <= u1; u++) {
      const k = v * CELLS + u;
      if (u1 - u0 > 1 || v1 - v0 > 1) { // a large one: only the cells it really covers, at the height it has there
        const px = u + 0.5, pz = v + 0.5, f = ((bx - px) * (dz - pz) - (bz - pz) * (dx - px)) / area, g = ((dx - px) * (az - pz) - (dz - pz) * (ax - px)) / area, h = 1 - f - g;
        if (!(f >= -0.02 && g >= -0.02 && h >= -0.02)) continue;
        const here = f * pos[a + 1] + g * pos[b + 1] + h * pos[c + 1];
        if (here > top[k]) top[k] = here;
      } else if (y > top[k]) top[k] = y;
    }
  }

  // the tips of the propellers are farthest out. From there on along the blade as long as its top goes on without a step.
  const far = (k) => Math.hypot((k % CELLS) + 0.5 - CELLS / 2, Math.floor(k / CELLS) + 0.5 - CELLS / 2), order = [], seen = new Uint8Array(top.length), blade = new Int8Array(top.length).fill(-1), found = [];
  for (let k = 0; k < top.length; k++) if (top[k] > -Infinity) order.push(k);
  order.sort((a, b) => far(b) - far(a));
  for (const s of order) {
    if (seen[s] || found.length > 12) continue;
    if (far(s) * cell < 0.25 * W) break;
    const q = [s], mine = [];
    seen[s] = 1;
    while (q.length) { const k = q.pop(); mine.push(k); for (const d of [1, -1, CELLS, -CELLS, CELLS + 1, CELLS - 1, 1 - CELLS, -1 - CELLS]) { const n = k + d; if (n >= 0 && n < top.length && !seen[n] && Math.abs(top[n] - top[k]) < 0.014 * W) { seen[n] = 1; q.push(n); } } }
    if (mine.length * cell * cell < 0.0015 * W * W) continue;
    const c = around(mine.flatMap((k) => [((k % CELLS) + 0.5) * cell + x0, (Math.floor(k / CELLS) + 0.5) * cell + z0]));
    if (c.r > 0.08 * W && c.r < 0.34 * W && Math.hypot(c.x - cx, c.z - cz) > 0.7 * c.r) found.push({ ...c, mine });
  }
  if (found.length < 3) return null;
  const middle = [...found].sort((a, b) => a.r - b.r)[found.length >> 1].r, slim = found.filter((f) => Math.abs(f.r / middle - 1) < 0.2); // an arm can look like that, too

  // around every axis: how wide things are at each height, in 24 directions. The motor is round, a blade and an arm are not.
  const SLICES = 150, DIRS = 24, dy = (hi[1] - lo[1]) / SLICES, mid = new Float32Array(3 * tris);
  for (let t = 0; t < tris; t++) for (let a = 0; a < 3; a++) mid[3 * t + a] = (pos[3 * index[3 * t] + a] + pos[3 * index[3 * t + 1] + a] + pos[3 * index[3 * t + 2] + a]) / 3;
  // points all over it: the middle of every small triangle, many on a large one
  const dots = [];
  for (let t = 0; t < tris; t++) {
    const [a, b, c] = [0, 1, 2].map((k) => 3 * index[3 * t + k]), long = Math.max(Math.hypot(pos[a] - pos[b], pos[a + 1] - pos[b + 1], pos[a + 2] - pos[b + 2]), Math.hypot(pos[b] - pos[c], pos[b + 1] - pos[c + 1], pos[b + 2] - pos[c + 2]), Math.hypot(pos[c] - pos[a], pos[c + 1] - pos[a + 1], pos[c + 2] - pos[a + 2])), n = Math.min(60, Math.ceil(long / (0.8 * dy)));
    if (n < 6 && tris > 1e5) { dots.push(mid[3 * t], mid[3 * t + 1], mid[3 * t + 2]); continue; }
    for (let i = 0; i < n; i++) for (let j = 0; j < 2 * (n - i) - 1; j++) { const u = (i + (j % 2 ? 2 : 1) / 3) / n, v = ((j >> 1) + (j % 2 ? 2 : 1) / 3) / n, w = 1 - u - v; dots.push(pos[a] * u + pos[b] * v + pos[c] * w, pos[a + 1] * u + pos[b + 1] * v + pos[c + 1] * w, pos[a + 2] * u + pos[b + 2] * v + pos[c + 2] * w); }
  }
  const widths = (f) => {
    const w = new Float32Array(SLICES * DIRS);
    for (let t = 0; t < dots.length; t += 3) { const ex = dots[t] - f.x, ez = dots[t + 2] - f.z, r = Math.hypot(ex, ez); if (r < 0.5 * f.r) { const k = Math.min(SLICES - 1, Math.floor((dots[t + 1] - lo[1]) / dy)) * DIRS + Math.floor((Math.atan2(ez, ex) / (2 * Math.PI) + 0.5) * DIRS) % DIRS; if (r > w[k]) w[k] = r; } }
    return Array.from({ length: SLICES }, (_, s) => [...w.subarray(s * DIRS, (s + 1) * DIRS)].sort((a, b) => a - b));
  };
  const rotors = slim.filter((f) => {
    const blades = f.mine.map((k) => top[k]).sort((a, b) => a - b), under = Math.min(SLICES - 1, Math.floor((blades[Math.floor(blades.length * 0.3)] - lo[1]) / dy));
    let w = widths(f), s = under; // from the blades down to the first height where nothing sticks out anymore
    const thin = (v) => v[DIRS - 1] < 0.3 * f.r && v[DIRS >> 2] > 0;
    while (s > 0 && !thin(w[s])) s--;
    let e = s;
    while (e > 0 && thin(w[e - 1])) e--;
    if (s < 1) return false; // no motor under it, so it is no propeller
    const some = [], y0 = lo[1] + (e + 0.2 * (s - e)) * dy, y1 = lo[1] + (e + 0.95 * (s - e)) * dy;
    for (let t = 0; t < dots.length; t += 3) if (dots[t + 1] > y0 && dots[t + 1] < y1 && Math.hypot(dots[t] - f.x, dots[t + 2] - f.z) < 0.3 * f.r) some.push(dots[t], dots[t + 2]);
    const c = around(some);
    Object.assign(f, { x: c.x, z: c.z, bell: c.r });
    w = widths(f);
    while (s > e && w[s][DIRS >> 1] < 0.9 * f.bell) s--;
    f.cut = lo[1] + (s + 1) * dy;
    f.low = lo[1] + e * dy;
    return true;
  });
  if (rotors.length < 3 || rotors.length > 8) return null;
  rotors.forEach((f, i) => { for (const k of f.mine) blade[k] = i; });

  // what belongs to what
  const part = new Uint8Array(tris), cellOf = (t) => Math.min(CELLS - 1, Math.max(0, Math.floor((mid[3 * t + 2] - z0) / cell))) * CELLS + Math.min(CELLS - 1, Math.max(0, Math.floor((mid[3 * t] - x0) / cell))), near = (k, i) => { for (let v = -2; v <= 2; v++) for (let u = -2; u <= 2; u++) if (blade[k + v * CELLS + u] === i) return true; return false; }, rest = new Uint8Array(top.length);
  for (let t = 0; t < tris; t++) {
    const k = cellOf(t), y = mid[3 * t + 1];
    for (let i = 0; i < rotors.length; i++) {
      const f = rotors[i], r = Math.hypot(mid[3 * t] - f.x, mid[3 * t + 2] - f.z);
      if (r > 1.1 * f.r) continue;
      if (r < 1.25 * f.bell ? y > f.cut : y > f.cut - 0.012 * W && near(k, i)) part[t] = 1 + 3 * i; else if (r < 1.15 * f.bell && y > f.low) part[t] = 2 + 3 * i;
      if (part[t]) break;
    }
    if (!part[t]) rest[k] = 1;
  }
  for (let k = 0; k < top.length; k++) if (top[k] > -Infinity && blade[k] < 0) rest[k] = 1;
  // the body is what stays when everything slim is taken away: seen from above, wherever a disk fits in. Slim things that lead to no motor belong to it, too.
  const steps = (from) => { // how far every cell is from the next one where from is 0
    const d = new Float32Array(top.length), at = (k) => (k < 0 || k >= d.length ? 0 : d[k]);
    for (let k = 0; k < d.length; k++) d[k] = from[k] ? Math.min(at(k - 1) + 1, at(k - CELLS) + 1, at(k - CELLS - 1) + Math.SQRT2, at(k - CELLS + 1) + Math.SQRT2) : 0;
    for (let k = d.length - 1; k >= 0; k--) if (from[k]) d[k] = Math.min(d[k], at(k + 1) + 1, at(k + CELLS) + 1, at(k + CELLS + 1) + Math.SQRT2, at(k + CELLS - 1) + Math.SQRT2);
    return d;
  }, disk = 0.045 * W / cell, deep = steps(rest), out = steps(deep.map((d) => (d > disk ? 0 : 1))), arm = new Uint8Array(top.length), cover = lo[1] + 0.8 * (Math.max(...[0, 1, 2, 3, 4].map((i) => top[Math.floor((cz + (i - 2) * 0.06 * W - z0) / cell) * CELLS + (CELLS >> 1)])) - lo[1]);
  for (const f of rotors) {
    const q = [], add = (k) => { if (k >= 0 && k < arm.length && !arm[k] && rest[k] && out[k] > disk + 1) { arm[k] = 1; q.push(k); } }, u = Math.floor((f.x - x0) / cell), v = Math.floor((f.z - z0) / cell), n = Math.ceil(1.6 * f.bell / cell);
    for (let j = -n; j <= n; j++) for (let i = -n; i <= n; i++) add((v + j) * CELLS + u + i);
    while (q.length) { const k = q.pop(); for (const d of [1, -1, CELLS, -CELLS]) add(k + d); }
  }
  for (let t = 0; t < tris; t++) {
    if (part[t]) continue;
    const x = mid[3 * t], y = mid[3 * t + 1], z = mid[3 * t + 2];
    if (eye && x > eye.lo[0] && y > eye.lo[1] && z > eye.lo[2] && x < eye.hi[0] && y < eye.hi[1] && z < eye.hi[2]) { part[t] = 253; continue; }
    if (!arm[cellOf(t)]) { part[t] = y > cover ? 254 : 255; continue; }
    let best = Infinity;
    rotors.forEach((f, i) => { const dx = f.x - cx, dz = f.z - cz, k = Math.max(0, Math.min(1, ((x - cx) * dx + (z - cz) * dz) / (dx * dx + dz * dz))), d = Math.hypot(x - cx - k * dx, z - cz - k * dz); if (d < best) { best = d; part[t] = 3 + 3 * i; } });
  }

  const count = new Uint32Array(256), parts = [], place = new Map();
  for (let t = 0; t < tris; t++) count[part[t]]++;
  for (let p = 0; p < 256; p++) {
    if (!count[p]) continue;
    const name = { 255: 'body', 254: 'cover', 253: 'eye' }[p] ?? ['blades', 'motor', 'arm'][(p - 1) % 3], q = { name, rotor: p > 250 ? -1 : Math.floor((p - 1) / 3), index: new Uint32Array(3 * count[p]), lo: [Infinity, Infinity, Infinity], hi: [-Infinity, -Infinity, -Infinity] };
    parts.push(q);
    place.set(p, [q, 0]);
  }
  for (let t = 0; t < tris; t++) {
    const w = place.get(part[t]), q = w[0];
    for (let k = 0; k < 3; k++) { const v = index[3 * t + k]; q.index[w[1]++] = v; for (let a = 0; a < 3; a++) { const x = pos[3 * v + a]; if (x < q.lo[a]) q.lo[a] = x; if (x > q.hi[a]) q.hi[a] = x; } }
  }
  // how much of the light turning blades take, from the axis (first) to their tips (last): what they cover, spread over the whole way around
  const RINGS = 64, veils = rotors.map((f, i) => {
    const veil = new Float32Array(RINGS), q = parts.find((p) => p.name === 'blades' && p.rotor === i)?.index ?? [];
    for (let k = 0; k < q.length; k += 3) {
      const [a, b, c] = [3 * q[k], 3 * q[k + 1], 3 * q[k + 2]], area = Math.abs((pos[b] - pos[a]) * (pos[c + 2] - pos[a + 2]) - (pos[b + 2] - pos[a + 2]) * (pos[c] - pos[a])) / 4; // half of its size, and half again: it is there from above and from below
      const r = Math.hypot((pos[a] + pos[b] + pos[c]) / 3 - f.x, (pos[a + 2] + pos[b + 2] + pos[c + 2]) / 3 - f.z), n = Math.min(RINGS - 1, Math.floor(r / f.r * RINGS));
      veil[n] += area;
    }
    for (let n = 0; n < RINGS; n++) veil[n] = Math.min(1, veil[n] / (Math.PI * (2 * n + 1) * (f.r / RINGS) ** 2));
    return veil;
  });
  return { size: W, lo, hi, rotors: rotors.map(({ x, z, r, cut, low, bell }, i) => ({ x, z, r, cut, low, bell, veil: veils[i] })), parts };
}
