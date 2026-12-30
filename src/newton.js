// What physics says about a flight and about a hit. Formulas only, nothing is tried out in here: the air from the weather report, rotors by momentum theory (Glauert, and Leishman's curve for sinking into one's own downwash), a fall with
// drag, energy, and how hard the ground shakes. Meters, kilograms, seconds. x east, y up, z south, like in drone.js.
export const G = 9.80665, RHO = 1.225;
const RAD = Math.PI / 180, IN = 0.0254, GAS = 287.05, LAPSE = 0.0065, T0 = 288.15, POWER = G / (GAS * LAPSE);

/** What they weigh, and what pushes them. prop: how wide in inches. jets: how many. area: how large a hole they tear into the air (drag coefficient times area, m2). The first two are DJI's numbers, and what holds the real ones back follows from how
 *  far they lean at full speed. The others exist only in here, and weigh what something like that would weigh. */
const real = (kg, prop, top, lean = 35) => ({ kg, prop, area: 2 * kg * G * Math.tan(lean * RAD) / (RHO * top * top) });
export const BODIES = {
  mini: real(0.249, 6, 16), mavic: real(0.958, 9.4, 21), thermal: real(0.92, 9.4, 21),
  racer: { kg: 0.72, prop: 5.1, area: 0.0072 }, bullet: { kg: 1.9, prop: 7, area: 0.0034 }, tank: { kg: 45, prop: 22, area: 0.12 },
  quadjet: { kg: 14, jets: 4, area: 0.012 }, mach: { kg: 40, jets: 1, area: 0.006, wings: true },
};
export const bodyOf = (id) => BODIES[id] ?? BODIES.mavic;

/** The air at a height over the sea. report: { pressure: hPa at sea level, temp, dew: degrees Celsius, high: where that was measured }, or null for a standard day. */
export function air(report, high) {
  const { pressure = 1013.25, dew = null } = report ?? {}, base = report?.high ?? 0, temp = (report?.temp ?? 15 - LAPSE * base) - LAPSE * (high - base) + 273.15, p = pressure * (1 - LAPSE * high / T0) ** POWER;
  const wet = dew === null ? 0 : 6.1094 * Math.exp(17.625 * dew / (dew + 243.04)), rho = 100 * p * (1 - 0.378 * wet / p) / (GAS * temp);
  return { p, temp, rho, sound: Math.sqrt(1.4 * GAS * temp), thin: T0 / LAPSE * (1 - (rho / RHO) ** (1 / (POWER - 1))) }; // thin: the density altitude
}

/** The wind at a height over the ground, as something that moves: { x, z }. It is measured ten meters up, and higher up there is more of it. */
export function wind(report, over) {
  if (!report?.wind || report.from === null || report.from === undefined) return { x: 0, z: 0 };
  const v = report.wind * Math.min(2, (Math.max(2, over) / 10) ** (1 / 7)), a = (report.from + 180) * RAD;
  return { x: v * Math.sin(a), z: -v * Math.cos(a) };
}

/** How fast the rotors blow the air down. hover: that speed when it hangs still, climb: how fast it goes against that wind (minus: it sinks into it), along: across it. */
export function inflow(hover, climb, along) {
  if (!(hover > 0)) return 0;
  const x = climb / hover, y = along / hover;
  let v = x > 0 ? 1 / (1 + x) : 1;
  for (let i = 0; i < 24; i++) { const w = Math.hypot(y, x + v), f = v * w - 1, d = w + v * (x + v) / (w || 1); v = Math.max(1e-4, v - f / Math.max(0.3, d)); }
  if (x >= 0) return v * hover;
  const sinks = x < -2 ? -x / 2 - Math.sqrt(x * x / 4 - 1) : 1 - 1.125 * x - 1.372 * x ** 2 - 1.718 * x ** 3 - 0.655 * x ** 4, k = Math.min(1, Math.max(0, (y - 0.4) / 0.8)); // straight down the simple formula has no answer, and what was measured in wind tunnels takes its place
  return hover * (sinks + (v - sinks) * k * k * (3 - 2 * k));
}

const TIP = 0.0135, SPREAD = 1.2, SKIN = 0.1 * 0.03; // thrust of small propellers against the speed of their tips, what they lose because they do not push evenly, and what it takes to turn the blades
/** Four propellers that push with so much. through, across: how fast it moves along its push and across it, against the air. */
export function rotors({ prop }, push, rho, through = 0, across = 0) {
  const r = prop * IN / 2, disk = 4 * Math.PI * r * r, hover = Math.sqrt(Math.max(0, push) / (2 * rho * disk)), down = inflow(hover, through, across), tips = Math.sqrt(Math.max(0, push) / (TIP * rho * disk)), mu = across / Math.max(1, tips);
  const power = Math.max(0, push * (through + SPREAD * down)) + SKIN / 8 * rho * disk * tips ** 3 * (1 + 4.65 * mu * mu), x = hover ? through / hover : 0;
  return { disk, hover, down, tips, fastest: tips + across, rpm: tips / r * 30 / Math.PI, power, load: push / disk, ring: x < -0.45 && x > -1.6 && across < 0.55 * hover }; // ring: it sinks in the air it just pushed down
}

/** What it takes to fly level at a speed. */
export function level(body, rho, v) { const drag = 0.5 * rho * body.area * v * v, w = body.kg * G, push = Math.hypot(w, drag), s = drag / push; return rotors(body, push, rho, v * s, v * w / push).power; }
/** The curve of that, and its two best speeds: longest in the air, and farthest. */
export function curve(body, rho, most, n = 60) {
  const list = Array.from({ length: n + 1 }, (_, i) => level(body, rho, most * i / n)), at = (f) => { let best = 1; for (let i = 1; i <= n; i++) if (f(i) < f(best)) best = i; return most * best / n; };
  return { list, most, longest: at((i) => list[i]), farthest: at((i) => list[i] / i) };
}

/** A fall from a height with air in the way. down: how fast it sinks already (minus: it still climbs), most: how fast at most. */
export function fall(h, down, most) {
  let t = 0, u = down;
  if (u < 0) { t = most / G * Math.atan(-u / most); h += most * most / (2 * G) * Math.log(1 + u * u / (most * most)); u = 0; } // up first
  if (h <= 0) return { t, v: u };
  const k = 2 * G / (most * most), v = Math.sqrt(Math.max(0, most * most + (u * u - most * most) * Math.exp(-k * h)));
  if (Math.abs(u - most) < 1e-6 * most) return { t: t + h / most, v };
  const from = -Math.log(Math.abs(1 - u * u / (most * most))) / 2, clock = (e) => (e > 20 ? e + Math.LN2 : u < most ? Math.acosh(Math.max(1, Math.exp(e))) : Math.asinh(Math.exp(e))); // as if it had begun to fall higher up, and at rest
  return { t: t + most / G * (clock(from + G * h / (most * most)) - clock(from)), v };
}

/** Everything about a flight right now. d: { vel, acc, yaw, power, kind: { id, falls } } like in drone.js, over: meters over the ground, high: over the sea. */
export function flight(d, { report = null, over = 0, high = 0 } = {}) {
  const body = bodyOf(d.kind.id), a = air(report, high), w = wind(report, over), v = [d.vel.x - w.x, d.vel.y, d.vel.z - w.z], fast = Math.hypot(...v), drag = 0.5 * a.rho * body.area * fast * fast, on = d.power ** 2, weight = body.kg * G;
  const D = v.map((x) => (fast ? -drag * x / fast : 0)), need = d.landed ? [0, 0, 0] : [d.acc.x, d.acc.y + G, d.acc.z].map((x, i) => on * (body.kg * x - D[i])), push = Math.hypot(...need), way = push > 1e-9 ? need.map((x) => x / push) : [0, 1, 0];
  const through = v[0] * way[0] + v[1] * way[1] + v[2] * way[2], across = Math.sqrt(Math.max(0, fast * fast - through * through)), flat = Math.hypot(d.vel.x, d.vel.z), side = flat > 0.5 ? (d.vel.x * d.acc.z - d.vel.z * d.acc.x) / flat : 0; // side: how hard it turns
  const out = { body, air: a, wind: w, tail: flat > 0.5 ? (w.x * d.vel.x + w.z * d.vel.z) / flat : w.x * Math.sin(d.yaw) - w.z * Math.cos(d.yaw), fast, mach: fast / a.sound, drag: D, push: need, weight, ratio: push / weight, g: d.landed ? 1 : Math.hypot(d.acc.x, d.acc.y + G, d.acc.z) / G, lean: Math.acos(Math.min(1, Math.max(-1, way[1]))) / RAD };
  Object.assign(out, { energy: 0.5 * body.kg * d.vel.lengthSq(), turn: flat > 0.5 ? side / flat / RAD : 0, radius: Math.abs(side) > 0.05 ? flat * flat / Math.abs(side) : null, q: 0.5 * a.rho * fast * fast, nose: a.temp * (1 + 0.2 * out.mach ** 2) - 273.15, cone: out.mach > 1 ? Math.asin(1 / out.mach) / RAD : null });
  if (body.prop) out.rotors = rotors(body, push, a.rho, through, across);
  const most = d.kind.falls?.v ?? 14, f = fall(Math.max(0, over), -d.vel.y, most);
  out.fall = { ...f, energy: 0.5 * body.kg * f.v * f.v };
  return out;
}

export const TNT = 4.184e6, POUND = 0.45359237, FOOTPOUND = 1.3558179;
/** Something heavy at some speed. A thousandth of its energy goes through the ground as waves, about what is measured when something falls down. Small ones have a magnitude below zero, that is how the scale works. */
export const blow = (kg, v) => { const energy = 0.5 * kg * v * v; return { energy, momentum: kg * v, tnt: energy / TNT, size: size(energy) }; };
export const size = (energy) => (energy > 0 ? (Math.log10(energy / 1000) - 4.8) / 1.5 : -Infinity);
/** How fast the ground moves some way off after a blow, in mm/s: the formula builders use when they drop weights to press soil together (BS 5228-2, for 5 to 100 meters). */
export const shake = (energy, far) => (energy > 0 ? 0.037 * (Math.sqrt(energy) / Math.max(3, far)) ** 1.7 : 0);
