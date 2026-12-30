// How far a compass points away from north: the World Magnetic Model of NOAA and the British Geological Survey (WMM2025, public domain, good until 2030). East is plus. Runways, headings and what a controller says are magnetic, maps are not.
import ROWS from './wmm2025.json' with { type: 'json' };

const N = 12, RAD = Math.PI / 180;

/** In degrees. high: meters, year: with its part, like 2026.5. */
export function declination(lat, lon, high = 0, year = 2025 + (Date.now() - Date.UTC(2025, 0, 1)) / 31557600000) {
  const A = 6378.137, F = 1 / 298.257223563, E = F * (2 - F), s = Math.sin(lat * RAD), c = Math.cos(lat * RAD), h = high / 1000, R = A / Math.sqrt(1 - E * s * s), p = (R + h) * c, z = (R * (1 - E) + h) * s, r = Math.hypot(p, z);
  const at = Math.asin(z / r), ct = Math.sin(at), st = Math.max(1e-9, Math.cos(at)), P = [[1]], D = [[0]], S = [[1]]; // in degrees from the pole: cosine and sine
  for (let n = 1; n <= N; n++) {
    P[n] = []; D[n] = []; S[n] = [S[n - 1][0] * (2 * n - 1) / n];
    for (let m = 0; m <= n; m++) {
      if (m) S[n][m] = S[n][m - 1] * Math.sqrt((m === 1 ? 2 : 1) * (n - m + 1) / (n + m));
      if (m === n) { P[n][m] = st * P[n - 1][m - 1]; D[n][m] = st * D[n - 1][m - 1] + ct * P[n - 1][m - 1]; continue; }
      const k = n > 1 ? ((n - 1) ** 2 - m * m) / ((2 * n - 1) * (2 * n - 3)) : 0;
      P[n][m] = ct * P[n - 1][m] - k * (P[n - 2]?.[m] ?? 0);
      D[n][m] = ct * D[n - 1][m] - st * P[n - 1][m] - k * (D[n - 2]?.[m] ?? 0);
    }
  }
  let x = 0, y = 0, down = 0;
  for (const [n, m, g0, h0, dg, dh] of ROWS) {
    const g = (g0 + (year - 2025) * dg) * S[n][m], q = (h0 + (year - 2025) * dh) * S[n][m], a = (6371.2 / r) ** (n + 2), cm = Math.cos(m * lon * RAD), sm = Math.sin(m * lon * RAD), both = g * cm + q * sm;
    x += a * both * D[n][m];
    y += a * m * (g * sm - q * cm) * P[n][m] / st;
    down -= a * (n + 1) * both * P[n][m];
  }
  const t = at - lat * RAD;
  return Math.atan2(y, x * Math.cos(t) - down * Math.sin(t)) / RAD;
}
