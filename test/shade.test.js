// The soft shade around what is built: the map from straight above has to be read where it was drawn.
import test from 'node:test';
import assert from 'node:assert/strict';
import { OrthographicCamera, Vector3 } from 'three';
import { BLOCKS, overhead } from '../src/light.js';

test('what stands next to a spot is looked up where it stands, not north for south', () => {
  const [, u, v] = /textureLod\(blockTop, vec2\((.+?), (.+?)\), log2/.exec(BLOCKS), look = new Function('at', 'd', 'r', 'blockPlan', `return [${u}, ${v}]`); // the line of the shader itself
  for (const mid of [new Vector3(0, 0, 0), new Vector3(117, 12, -643)]) for (const half of [30, 60]) {
    const cam = overhead(new OrthographicCamera(), mid, half, mid.y), plan = { x: mid.x - half, y: mid.z - half, z: 0.5 / half };
    for (const [x, z] of [[0, 0], [0, -12], [0, 12], [-9, 5], [20, -17]]) for (const [d, r] of [[{ x: 0, y: 0 }, 0], [{ x: 0, y: 1 }, 2.5], [{ x: 0.6, y: -0.8 }, 3]]) {
      const p = new Vector3(mid.x + x + d.x * r, mid.y + 3, mid.z + z + d.y * r).project(cam), at = { x: (mid.x + x - plan.x) * plan.z, y: (mid.z + z - plan.y) * plan.z }, got = look(at, d, r, plan);
      assert.ok(Math.abs(got[0] - (p.x + 1) / 2) < 1e-6 && Math.abs(got[1] - (p.y + 1) / 2) < 1e-6, `${x}, ${z}: looks at ${got.map((w) => w.toFixed(3))}, and it was drawn at ${[p.x, p.y].map((w) => ((w + 1) / 2).toFixed(3))}`);
    }
  }
});
