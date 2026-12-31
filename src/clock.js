// Which sun is shown: the one in Google's pictures, a time of day, the real one right now, or none at all.
import { sunAt } from './air.js';

const RAD = Math.PI / 180, DAY = 86400000;

/** The day Google's pictures of a place were taken, read off the sun in them. The sun passes every height twice a year; the one with leaves on the trees is meant. */
export function photoDay({ azimuth, height }, lat, year = new Date().getUTCFullYear()) {
  const d = Math.asin(Math.sin(lat * RAD) * Math.sin(height * RAD) + Math.cos(lat * RAD) * Math.cos(height * RAD) * Math.cos(azimuth * RAD)) / RAD;
  const june = Date.UTC(year, 5, 21, 17), s = Math.max(-1, Math.min(1, d / 23.44)), late = lat < 0 ? -1 : 1; // north of the equator between June and December, south of it between December and June
  return new Date(june + late * Math.acos(s) / Math.PI * 182.6 * DAY);
}

/** Minutes the clocks at a place are ahead of world time: this computer's zone if the place lies in it, else by the sun. */
export function zone(lon, date) {
  const own = -date.getTimezoneOffset();
  return Math.abs(lon / 15 - own / 60) < 1.7 ? own : Math.round(lon / 15) * 60;
}

export const clock = (minutes) => { const m = ((Math.round(minutes) % 1440) + 1440) % 1440, h = Math.floor(m / 60); return `${h % 12 || 12}:${String(m % 60).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`; };

/** how: 'photo', 'now', 'night' or minutes after midnight on the day of the pictures. minutes: what the clocks there say, where that matters. */
export function sunFor(how, { lat, lon, photo, now = new Date() }) {
  if (how === 'night') return { azimuth: 0, height: -40, label: 'NIGHT' };
  if (how === 'now') { const m = now.getTime() / 60000 + zone(lon, now); return { ...sunAt(now, lat, lon), label: clock(m), minutes: (m % 1440 + 1440) % 1440 }; }
  if (typeof how !== 'number') return { azimuth: photo.azimuth, height: photo.height, label: 'PHOTO' };
  const day = photoDay(photo, lat, now.getUTCFullYear()), ahead = zone(lon, day), start = Math.floor((day.getTime() / 60000 + ahead) / 1440) * 1440 - ahead;
  return { ...sunAt(new Date((start + how) * 60000), lat, lon), label: clock(how), minutes: how };
}

/** The clock when Google's pictures were taken. */
export function photoTime(place) {
  const off = (t) => Math.abs((sunFor(t, place).azimuth - place.photo.azimuth + 540) % 360 - 180);
  return Array.from({ length: 288 }, (_, i) => i * 5).filter((t) => sunFor(t, place).height > 0).reduce((a, b) => (off(b) < off(a) ? b : a), 780);
}

/** The clock when the sun passes a height on the day of the pictures. */
export function timeOf(height, evening, place) {
  const noon = Array.from({ length: 96 }, (_, i) => i * 15).reduce((a, b) => (sunFor(b, place).height > sunFor(a, place).height ? b : a));
  let lo = noon, hi = noon + (evening ? 720 : -720);
  for (let i = 0; i < 20; i++) { const mid = (lo + hi) / 2; if (sunFor(mid, place).height > height) lo = mid; else hi = mid; }
  return Math.round(lo);
}
