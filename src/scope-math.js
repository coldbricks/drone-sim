// The Albany map (osm_power\build_scope.py) was made for Google Earth: meters east, north and up of the airport, on a perfect sphere,
// heights above sea level. Google's 3D tiles sit on the real WGS84 shape and count heights from there. 10 km out the two differ by up to
// 27 m, so every point is moved: sphere -> latitude, longitude, height -> WGS84.
const R = 6371010, A = 6378137, E2 = 0.0066943799901413165, RAD = Math.PI / 180;

export function wgs84(lat, lon, h) {
  const s = Math.sin(lat), c = Math.cos(lat), n = A / Math.sqrt(1 - E2 * s * s);
  return [(n + h) * c * Math.cos(lon), (n + h) * c * Math.sin(lon), (n * (1 - E2) + h) * s];
}

/** Height of sea level above WGS84 at a spot, from a grid of NOAA values (four corners, straight in between). */
export function geoid(g, lat, lon) {
  const x = Math.max(0, Math.min(g.nx - 1.000001, (lon - g.lon0) / g.dlon)), y = Math.max(0, Math.min(g.ny - 1.000001, (lat - g.lat0) / g.dlat));
  const i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j, at = (a, b) => g.values[b * g.nx + a];
  return (at(i, j) * (1 - u) + at(i + 1, j) * u) * (1 - v) + (at(i, j + 1) * (1 - u) + at(i + 1, j + 1) * u) * v;
}

/** position: x west, y up, z north (how Google Earth wants models). Returns x east, y up, z south around the same spot on WGS84. */
export function bend(position, { lat, lon, grid }) {
  const a = lon * RAD, b = lat * RAD, sa = Math.sin(a), ca = Math.cos(a), sb = Math.sin(b), cb = Math.cos(b);
  const O = wgs84(b, a, 0), out = new Float32Array(position.length);
  for (let i = 0; i < position.length; i += 3) {
    const e = -position[i], u = position[i + 1] + R, n = position[i + 2];
    const x = -sa * e - sb * ca * n + cb * ca * u, y = ca * e - sb * sa * n + cb * sa * u, z = cb * n + sb * u, r = Math.hypot(x, y, z);
    const la = Math.asin(z / r), lo = Math.atan2(y, x), p = wgs84(la, lo, r - R + geoid(grid, la / RAD, lo / RAD));
    const dx = p[0] - O[0], dy = p[1] - O[1], dz = p[2] - O[2];
    out[i] = -sa * dx + ca * dy;
    out[i + 1] = cb * ca * dx + cb * sa * dy + sb * dz;
    out[i + 2] = sb * ca * dx + sb * sa * dy - cb * dz;
  }
  return out;
}
