import test from 'node:test';
import assert from 'node:assert/strict';
import { sunAt, whenAt } from '../src/air.js';

const near = (a, b, d, what) => assert.ok(Math.abs(a - b) <= d, `${what}: ${a.toFixed(2)}, expected ${b}`);
/** The same thing from another book: Meeus' low precision sun (chapter 25) with sidereal time, no refraction. */
function meeus(date, lat, lon) {
  const R = Math.PI / 180, d = date.getTime() / 86400000 + 2440587.5 - 2451545, g = (357.529 + 0.98560028 * d) * R, q = 280.459 + 0.98564736 * d, l = (q + 1.915 * Math.sin(g) + 0.020 * Math.sin(2 * g)) * R, e = (23.439 - 0.00000036 * d) * R;
  const ra = Math.atan2(Math.cos(e) * Math.sin(l), Math.cos(l)), dec = Math.asin(Math.sin(e) * Math.sin(l)), ha = ((280.46061837 + 360.98564736629 * d + lon) * R - ra), p = lat * R;
  return { height: Math.asin(Math.sin(p) * Math.sin(dec) + Math.cos(p) * Math.cos(dec) * Math.cos(ha)) / R, azimuth: (Math.atan2(Math.sin(ha), Math.cos(ha) * Math.sin(p) - Math.tan(dec) * Math.cos(p)) / R + 540) % 360 };
}

test('the sun stands where the books say, at any time of the year', () => {
  for (const t of ['2026-06-21T17:00:00Z', '2026-12-27T17:00:00Z', '2026-03-20T12:00:00Z', '2026-08-01T23:30:00Z', '2027-01-15T14:20:00Z', '2026-10-05T21:00:00Z']) {
    const a = sunAt(new Date(t), 42.73, -73.78), b = meeus(new Date(t), 42.73, -73.78);
    near(a.azimuth, b.azimuth, 0.05, t + ' azimuth');
    near(a.height, b.height, a.height > 10 ? 0.12 : 0.6, t + ' height'); // the first one adds what the air bends
  }
});

test('Albany: noon height in June and December, and the sun goes down in the northwest in summer', () => {
  near(sunAt(new Date('2026-06-21T16:57:00Z'), 42.73, -73.78).height, 90 - 42.73 + 23.44, 0.1, 'June noon');
  near(sunAt(new Date('2026-12-21T16:53:00Z'), 42.73, -73.78).height, 90 - 42.73 - 23.44, 0.1, 'December noon');
  const set = whenAt(0, true, '2026-06-21', 42.73, -73.78), s = sunAt(set, 42.73, -73.78);
  near(s.azimuth, 302.5, 1.5, 'sunset direction');
  near(set.getTime() / 60000 % 1440, 32, 12, 'minutes after midnight UTC'); // about 8:35 in the evening
  near(sunAt(whenAt(9, false, '2026-08-01', 42.73, -73.78), 42.73, -73.78).height, 9, 0.01, 'morning');
});
