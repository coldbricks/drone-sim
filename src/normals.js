// Google's tiles say nothing about which way a surface faces, and light needs that. Worked out here from the triangles: melted walls and
// roofs are calmed down so they catch light like flat ones, their edges stay sharp, and the many seams in the pictures do not show. Trees are
// something else: crumpled all over. They become one soft, round surface.

/** position: xyz of every corner, index: three corners per triangle, up: away from the ground there, finds the skirts,
 *  which are no deeper than `deep`.
 *  Returns new corners: from (which old corner each one is), normal (4 signed bytes each, the last one how crumpled it is there, below zero for
 *  cables) and the new index. */
export function normals(position, index, { crease = 48, blend = 58, rounds = 6, up = null, deep = 1 } = {}) {
  const count = position.length / 3, faces = index.length / 3;
  // corners at the same spot belong together, also when the picture is cut there
  const bits = new Int32Array(position.buffer, position.byteOffset, position.length), size = 2 ** Math.ceil(Math.log2(count * 2 + 2)), table = new Int32Array(size).fill(-1), spot = new Uint32Array(count);
  let spots = 0;
  for (let i = 0; i < count; i++) {
    const a = bits[3 * i], b = bits[3 * i + 1], c = bits[3 * i + 2];
    let h = Math.imul(a, 73856093) ^ Math.imul(b, 19349663) ^ Math.imul(c, 83492791);
    h = (h ^ (h >>> 15)) & (size - 1);
    for (let t; ; h = (h + 1) & (size - 1)) {
      t = table[h];
      if (t < 0) { table[h] = i; spot[i] = spots++; break; }
      if (bits[3 * t] === a && bits[3 * t + 1] === b && bits[3 * t + 2] === c) { spot[i] = spot[t]; break; }
    }
  }
  // every triangle: where it faces and how big it is
  let N = new Float32Array(faces * 3), M = new Float32Array(faces * 3);
  const area = new Float32Array(faces), start = new Uint32Array(spots + 1);
  for (let f = 0; f < faces; f++) {
    const a = index[3 * f] * 3, b = index[3 * f + 1] * 3, c = index[3 * f + 2] * 3;
    const ux = position[b] - position[a], uy = position[b + 1] - position[a + 1], uz = position[b + 2] - position[a + 2], vx = position[c] - position[a], vy = position[c + 1] - position[a + 1], vz = position[c + 2] - position[a + 2];
    const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx, l = Math.sqrt(x * x + y * y + z * z);
    area[f] = l;
    if (l > 0) { N[3 * f] = x / l; N[3 * f + 1] = y / l; N[3 * f + 2] = z / l; }
    for (let k = 0; k < 3; k++) start[spot[index[3 * f + k]] + 1]++;
  }
  for (let s = 0; s < spots; s++) start[s + 1] += start[s];
  const fill = start.slice(), around = new Uint32Array(faces * 3); // the triangles around every spot
  for (let f = 0; f < faces; f++) for (let k = 0; k < 3; k++) around[fill[spot[index[3 * f + k]]]++] = f;
  if (up) skirts();
  // loose scraps of a few triangles hang in every tree of Google's: what is connected to what, and how big is it?
  const root = Uint32Array.from({ length: spots }, (_, i) => i), pieces = new Uint32Array(spots), find = (a) => { while (root[a] !== a) { root[a] = root[root[a]]; a = root[a]; } return a; };
  for (let f = 0; f < faces; f++) { const a = find(spot[index[3 * f]]); root[find(spot[index[3 * f + 1]])] = a; root[find(spot[index[3 * f + 2]])] = a; }
  for (let f = 0; f < faces; f++) pieces[find(spot[index[3 * f]])]++;
  const cable = new Uint8Array(spots);
  if (up) cables();
  // calm: every triangle leans toward its neighbors, but only toward those that face nearly the same way; in a tree toward all of them
  const flat = Math.cos(blend * Math.PI / 180), raw = N.slice(), rough = new Float32Array(faces);
  for (let r = 0; r < rounds; r++) {
    if (r === 2) crumpled();
    for (let f = 0; f < faces; f++) {
      const nx = N[3 * f], ny = N[3 * f + 1], nz = N[3 * f + 2], low = flat + (-1 - flat) * rough[f], span = 1 / (1 - low);
      let x = 0, y = 0, z = 0;
      for (let k = 0; k < 3; k++) {
        const s = spot[index[3 * f + k]];
        for (let i = start[s]; i < start[s + 1]; i++) {
          const g = around[i], gx = N[3 * g], gy = N[3 * g + 1], gz = N[3 * g + 2], d = (nx * gx + ny * gy + nz * gz - low) * span;
          if (d <= 0) continue;
          const w = d * d * area[g];
          x += gx * w; y += gy * w; z += gz * w;
        }
      }
      const l = Math.sqrt(x * x + y * y + z * z);
      if (l > 0) { M[3 * f] = x / l; M[3 * f + 1] = y / l; M[3 * f + 2] = z / l; } else { M[3 * f] = nx; M[3 * f + 1] = ny; M[3 * f + 2] = nz; }
    }
    [N, M] = [M, N];
  }
  /** Cables over streets and fields come out as loose ribbons, a few feet wide, with a picture of the ground behind them. They get the light of the
   *  ground, so they do not hang there glowing when the sun is low. */
  function cables() {
    const parts = new Map(), where = (s) => 3 * first[s], first = new Uint32Array(spots), away = (a, b) => Math.hypot(position[a] - position[b], position[a + 1] - position[b + 1], position[a + 2] - position[b + 2]);
    for (let i = count - 1; i >= 0; i--) first[spot[i]] = i;
    for (let s = 0; s < spots; s++) { const r = find(s); if (pieces[r] > 3 && pieces[r] < 250) { const l = parts.get(r); if (l) l.push(s); else parts.set(r, [s]); } }
    const farthest = (l, o) => l.reduce((best, s) => (away(where(s), o) > away(where(best), o) ? s : best), l[0]);
    for (const [r, l] of parts) {
      const a = where(farthest(l, where(l[0]))), b = where(farthest(l, a)), long = away(a, b);
      if (long < 6) continue;
      const d = [0, 1, 2].map((k) => (position[b + k] - position[a + k]) / long);
      let wide = 0;
      for (const s of l) { const o = where(s), x = position[o] - position[a], y = position[o + 1] - position[a + 1], z = position[o + 2] - position[a + 2], t = x * d[0] + y * d[1] + z * d[2]; wide = Math.max(wide, Math.sqrt(Math.max(0, x * x + y * y + z * z - t * t))); }
      if (long > 4.4 * wide && Math.abs(d[0] * up[0] + d[1] * up[1] + d[2] * up[2]) < 0.6) cable[r] = 1; // long, narrow, and not a mast
    }
    for (let f = 0; f < faces; f++) if (cable[find(spot[index[3 * f]])]) for (let k = 0; k < 3; k++) N[3 * f + k] = up[k];
  }
  /** Google hides the cracks between its tiles with skirts: exactly upright strips that hang from the edge of every tile, a quarter of all triangles.
   *  They get the direction of the surface they hang from. Lit like the walls they are, a low sun would draw bright lines all over the ground. */
  function skirts() {
    const size = 2 ** Math.ceil(Math.log2(faces * 6 + 2)), edge = new Float64Array(size).fill(-1), shared = new Uint8Array(size), loose = new Uint8Array(spots), skirt = new Uint8Array(faces);
    for (let f = 0; f < faces; f++) for (let k = 0; k < 3; k++) {
      const p = spot[index[3 * f + k]], q = spot[index[3 * f + (k + 1) % 3]], a = Math.min(p, q), b = Math.max(p, q), id = a * spots + b;
      let h = Math.imul(a, 73856093) ^ Math.imul(b, 19349663);
      for (h = (h ^ (h >>> 15)) & (size - 1); edge[h] >= 0 && edge[h] !== id; h = (h + 1) & (size - 1));
      if (edge[h] === id) shared[h] = 1; else edge[h] = id;
    }
    for (let h = 0; h < size; h++) if (edge[h] >= 0 && !shared[h]) { loose[Math.floor(edge[h] / spots)] = 1; loose[edge[h] % spots] = 1; } // where the surface ends
    const upright = [], high = (i) => position[3 * i] * up[0] + position[3 * i + 1] * up[1] + position[3 * i + 2] * up[2];
    for (let f = 0; f < faces; f++) {
      if (!(area[f] > 0) || Math.abs(N[3 * f] * up[0] + N[3 * f + 1] * up[1] + N[3 * f + 2] * up[2]) > 0.004) continue;
      const a = high(index[3 * f]), b = high(index[3 * f + 1]), c = high(index[3 * f + 2]);
      if (Math.max(a, b, c) - Math.min(a, b, c) <= deep) upright.push(f); // the towers downtown have walls that are just as upright, but those are higher
    }
    for (let more = true, turn = 0; more && turn < 3; turn++) { // a skirt can be several rows deep: what is upright and touches one belongs to it
      more = false;
      for (const f of upright) if (!skirt[f] && (loose[spot[index[3 * f]]] || loose[spot[index[3 * f + 1]]] || loose[spot[index[3 * f + 2]]])) { skirt[f] = 1; more = true; }
      for (const f of upright) if (skirt[f]) for (let k = 0; k < 3; k++) loose[spot[index[3 * f + k]]] = 1;
    }
    for (let turn = 1; turn < 6; turn++) for (const f of upright) { // from the surface down, row by row
      if (skirt[f] !== 1) continue;
      let x = 0, y = 0, z = 0;
      for (let k = 0; k < 3; k++) { const s = spot[index[3 * f + k]]; for (let i = start[s]; i < start[s + 1]; i++) { const g = around[i]; if (skirt[g] === 0 || (skirt[g] > 1 && skirt[g] <= turn)) { x += N[3 * g] * area[g]; y += N[3 * g + 1] * area[g]; z += N[3 * g + 2] * area[g]; } } }
      const l = Math.sqrt(x * x + y * y + z * z);
      if (l > 0) { N[3 * f] = x / l; N[3 * f + 1] = y / l; N[3 * f + 2] = z / l; skirt[f] = turn + 1; }
    }
    for (const f of upright) if (skirt[f] > 1) area[f] *= 1e-4; // they follow the surface and do not pull at it
  }
  /** How much the triangles of a neighborhood stick out of the calm surface: a melted wall by 10 degrees, a tree by 30 and more. */
  function crumpled() {
    const off = new Float32Array(faces), at = new Float32Array(spots);
    for (let f = 0; f < faces; f++) off[f] = area[f] > 0 ? Math.acos(Math.max(-1, Math.min(1, raw[3 * f] * N[3 * f] + raw[3 * f + 1] * N[3 * f + 1] + raw[3 * f + 2] * N[3 * f + 2]))) : 0;
    for (let r = 0; r < 3; r++) {
      for (let s = 0; s < spots; s++) { let v = 0, w = 0; for (let i = start[s]; i < start[s + 1]; i++) { const g = around[i], a = area[g] + 1e-9; v += off[g] * a; w += a; } at[s] = w ? v / w : 0; }
      for (let f = 0; f < faces; f++) off[f] = (at[spot[index[3 * f]]] + at[spot[index[3 * f + 1]]] + at[spot[index[3 * f + 2]]]) / 3;
    }
    for (let f = 0; f < faces; f++) { const t = Math.max(0, Math.min(1, (off[f] * 180 / Math.PI - 7) / 6)); rough[f] = t * t * (3 - 2 * t); }
  }
  // around every spot the triangles fall into groups with an edge between them; each group gets one direction
  const sharp = Math.cos(crease * Math.PI / 180), head = new Int32Array(count).fill(-1), next = new Int32Array(faces * 3), group = new Int32Array(faces * 3), from = new Uint32Array(faces * 3), out = new Uint32Array(faces * 3);
  const normal = new Int8Array(faces * 12), part = new Int32Array(64), sum = new Float64Array(64 * 3);
  let made = 0;
  const cornerOf = new Uint32Array(faces * 3); // same order as around: which corner of the triangle it was
  fill.set(start);
  for (let f = 0; f < faces; f++) for (let k = 0; k < 3; k++) cornerOf[fill[spot[index[3 * f + k]]]++] = 3 * f + k;
  for (let s = 0; s < spots; s++) {
    const a = start[s], n = Math.min(64, start[s + 1] - a);
    for (let i = 0; i < n; i++) part[i] = i;
    for (let i = 0; i < n; i++) {
      const f = around[a + i] * 3;
      for (let j = i + 1; j < n; j++) {
        if (part[i] === part[j]) continue;
        const g = around[a + j] * 3;
        if (N[f] * N[g] + N[f + 1] * N[g + 1] + N[f + 2] * N[g + 2] > sharp + (-1.01 - sharp) * Math.min(1, 1.6 * Math.min(rough[f / 3], rough[g / 3]))) { const p = part[i], q = part[j]; for (let t = 0; t < n; t++) if (part[t] === q) part[t] = p; }
      }
    }
    sum.fill(0, 0, n * 3);
    let bumpy = 0;
    for (let i = 0; i < n; i++) bumpy += rough[around[a + i]] / n;
    if (cable[find(s)]) bumpy = -1; else if (pieces[find(s)] < 24) bumpy = Math.max(bumpy, 0.9);
    for (let i = 0; i < n; i++) { const g = around[a + i], p = part[i] * 3, w = area[g] + 1e-9; sum[p] += N[3 * g] * w; sum[p + 1] += N[3 * g + 1] * w; sum[p + 2] += N[3 * g + 2] * w; }
    for (let i = 0; i < start[s + 1] - a; i++) {
      const corner = cornerOf[a + i], v = index[corner], p = part[Math.min(i, n - 1)];
      let e = head[v];
      while (e >= 0 && group[e] !== p) e = next[e];
      if (e < 0) {
        e = made++;
        from[e] = v; group[e] = p; next[e] = head[v]; head[v] = e;
        const x = sum[3 * p], y = sum[3 * p + 1], z = sum[3 * p + 2], l = Math.sqrt(x * x + y * y + z * z) || 1;
        normal[4 * e] = Math.round(x / l * 127); normal[4 * e + 1] = Math.round(y / l * 127); normal[4 * e + 2] = Math.round(z / l * 127); normal[4 * e + 3] = Math.round(bumpy * 127);
      }
      out[corner] = e;
    }
  }
  return { from: from.slice(0, made), normal: normal.slice(0, made * 4), index: out };
}
