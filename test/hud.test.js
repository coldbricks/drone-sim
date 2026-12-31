// What the instruments write.
import test from 'node:test';
import assert from 'node:assert/strict';

const { climbs } = await import('../src/hud.js');

test('how fast it climbs: meters per second to a tenth, feet per minute to ten, and never a plus in front of nothing', () => {
  for (const [v, metric, feet] of [[3, '3.0', '590'], [-3, '3.0', '590'], [5, '5.0', '980'], [-5, '5.0', '980'], [0.34, '0.3', '70'], [-7.62, '7.6', '1,500']]) assert.deepEqual([climbs(v, 'METRIC'), climbs(v, 'US'), climbs(v, 'ATC')], [metric, feet, feet]);
});
