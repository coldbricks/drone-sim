process.env.TZ = 'America/New_York';
import test from 'node:test';
import assert from 'node:assert/strict';
import { sunAt } from '../src/air.js';
import { clock, photoDay, photoTime, sunFor, timeOf, zone } from '../src/clock.js';

const albany = { lat: 42.73, lon: -73.78 };

test('the day comes back from the sun alone', () => {
  for (const day of ['2026-07-10', '2026-08-15', '2026-09-05', '2026-10-01']) for (const hour of [15, 17, 19]) {
    const t = new Date(`${day}T${hour}:00:00Z`), back = photoDay(sunAt(t, albany.lat, albany.lon), albany.lat, 2026);
    assert.ok(Math.abs(back - t) / 86400000 < 4, `${day}: ${back.toISOString()}`);
  }
});

test('clocks: this computer in Albany, the sun elsewhere', () => {
  assert.equal(zone(-73.8, new Date('2026-09-05T12:00:00Z')), -240);
  assert.equal(zone(-73.8, new Date('2026-12-27T12:00:00Z')), -300);
  assert.equal(zone(139.7, new Date('2026-09-05T12:00:00Z')), 540);
  assert.deepEqual([0, 59.6, 720, 825, 1439].map(clock), ['12:00 AM', '1:00 AM', '12:00 PM', '1:45 PM', '11:59 PM']);
});

test('a time of day on the day of the pictures', () => {
  const place = { ...albany, photo: sunAt(new Date('2026-09-05T17:30:00Z'), albany.lat, albany.lon), now: new Date('2026-12-27T20:00:00Z') };
  const morning = sunFor(8 * 60, place), same = sunFor(13 * 60 + 30, place);
  assert.ok(morning.azimuth > 90 && morning.azimuth < 105 && morning.height > 12 && morning.height < 20, JSON.stringify(morning));
  assert.ok(Math.abs(same.azimuth - place.photo.azimuth) < 1.5 && Math.abs(same.height - place.photo.height) < 1, JSON.stringify([same, place.photo]));
  const t = timeOf(7, true, place);
  assert.ok(Math.abs(sunFor(t, place).height - 7) < 0.3 && t > 18 * 60 && t < 19.2 * 60, clock(t));
  assert.ok(Math.abs(sunFor(timeOf(14, false, place), place).height - 14) < 0.3);
  assert.ok(Math.abs(photoTime(place) - 810) <= 5, clock(photoTime(place)));
  assert.equal(sunFor('photo', place).label, 'PHOTO');
  assert.equal(sunFor('now', place).label, '3:00 PM');
  assert.ok(sunFor('night', place).height < -18);
});
