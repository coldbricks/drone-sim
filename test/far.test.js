// The physics counts from the middle of the place it looks at. Whoever asks never notices: everything has its place in the frame, also miles from the middle of that, and a ruin that leaves and comes back lies where it lay.
import test from 'node:test';
import assert from 'node:assert/strict';

const flags = new Proxy({}, { get: () => 1 });
Object.assign(globalThis, { GPUBufferUsage: flags, GPUTextureUsage: flags, GPUShaderStage: flags, GPUMapMode: flags });
const { Smash } = await import('../src/smash.js');

/** Memory like that of a graphics card, without anything that calculates. */
function card() {
  const bytes = (d) => new Uint8Array(d.buffer ?? d, d.byteOffset ?? 0, d.byteLength);
  const buffer = ({ size }) => { const all = new Uint8Array(size); return { all, mapAsync: async () => {}, getMappedRange: (at = 0, n = size - at) => all.buffer.slice(at, at + n), unmap() {}, destroy() {} }; };
  return { lost: new Promise(() => {}), createBuffer: buffer, createTexture: () => ({ createView: () => ({}) }), createBindGroup: () => ({}), queue: { submit() {}, writeTexture() {}, writeBuffer: (b, at, d) => b.all.set(bytes(d), at) },
    createCommandEncoder: () => ({ clearBuffer: (b, at = 0, n = b.all.length - at) => b.all.fill(0, at, at + n), copyBufferToBuffer: (a, i, b, j, n) => b.all.set(a.all.subarray(i, i + n), j), finish() {} }) };
}

const HERE = [12000, -9000], box = (x, y, z, more) => ({ p: [x, y, z], s: [1, 1, 1], mass: 2000, made: 1, grip: 0.6, q: [0, 0, 0, 1], ...more });
const flat = (S, x, z) => S.ground(new Float32Array(1024 * 1024), x - 128, z - 128, 0.25);
const near = (a, b, far, label) => a.forEach((v, i) => assert.ok(Math.abs(v - b[i]) <= far, `${label}: ${[...a]} instead of ${[...b]}`));

test('a wall nine miles out is put up, leaves in pieces, and comes back beside another place just as it lay', async () => {
  const S = new Smash(card());
  S.singles = 4;
  S.clear();
  flat(S, ...HERE);
  near(S.mid, HERE, 8, 'counts from there');
  const four = [[0.5, 0, 0.5], [0.5, 0, -0.5], [-0.5, 0, 0.5], [-0.5, 0, -0.5]], pack = Smash.pack([box(0, 0.5, 0), box(0, 1.5, 0)], [{ a: 0, b: -1, n: [0, 1, 0], la: four.map(([x, , z]) => [x, -0.5, z]), lb: four.map(([x, , z]) => [x, 0, z]), pull: 1e6, shear: 1e6 }, { a: 1, b: 0, n: [0, 1, 0], la: four.map(([x, , z]) => [x, -0.5, z]), lb: four.map(([x, , z]) => [x, 0.5, z]), pull: 1e6, shear: 1e6 }]);
  const first = S.place(pack, { at: [HERE[0] + 20.123, 3, HERE[1] - 7.377], turn: Math.PI / 2, group: 2 }), raw = await S.read('pose', 32 * first, 64);
  assert.ok(Math.hypot(raw[0], raw[2]) < 40, 'small numbers for the graphics card');
  const foot = async (s, k) => { const g = await s.read('glue', 144 * k, 144); return [g[20] + s.mid[0], g[21], g[22] + s.mid[1]]; }, home = async (s, i) => { const t = await s.read('things', 64 * i, 64); return [t[8] + s.mid[0], t[9], t[10] + s.mid[1]]; };
  near(await home(S, first), [HERE[0] + 20.123, 3.5, HERE[1] - 7.377], 1e-4, 'where it belongs');
  near(await foot(S, 0), [HERE[0] + 20.623, 3, HERE[1] - 7.877], 1e-4, 'where it stands on the ground, turned along');
  // the upper stone falls beside the wall
  S.device.queue.writeBuffer(S.b.pose, 32 * (first + 1), new Float32Array([raw[8] + 2.5, 3.5, raw[10] + 1, 0.2, 0, 0, 0, 1]));
  const out = await S.lift(first, pack), lay = Smash.spots(out);
  near(lay.subarray(8, 11), [HERE[0] + 22.623, 3.5, HERE[1] - 6.377], 2e-3, 'as everybody else counts');
  S.drop(first);
  S.clear();
  flat(S, HERE[0] + 96, HERE[1] - 48);
  assert.notDeepEqual(S.mid, out.mid);
  S.put({ p: [HERE[0], 1, HERE[1]], ball: 1, mass: 100, made: 3, grip: 0.5 });
  S.add([box(...[HERE[0] + 90, 0.5, HERE[1]])]);
  const again = S.place(out), pose = await S.read('pose', 32 * again, 64);
  near([pose[8] + S.mid[0], pose[9], pose[10] + S.mid[1]], [HERE[0] + 22.623, 3.5, HERE[1] - 6.377], 1e-4, 'the stone lies where it fell');
  near(await home(S, again + 1), [HERE[0] + 20.123, 4.5, HERE[1] - 7.377], 1e-4, 'and one still knows where it belongs');
  near(await foot(S, S.last), [HERE[0] + 20.623, 3, HERE[1] - 7.877], 1e-4, 'the lower one stands where it stood');
  const { pose: all, n } = await S.report();
  assert.ok(n > again + 1);
  near(all.subarray(8 * again + 8, 8 * again + 11), [HERE[0] + 22.623, 3.5, HERE[1] - 6.377], 2e-3, 'and so says the report');
  near(all.subarray(16, 19), [HERE[0], 1, HERE[1]], 1e-3, 'the ball');
});

test('it only moves to another middle while nothing is there', () => {
  const S = new Smash(card());
  S.singles = 4;
  S.clear();
  flat(S, 0, 0);
  S.put({ p: [0, 1, 0], ball: 1, mass: 100, made: 3, grip: 0.5 });
  flat(S, 5000, 5000);
  assert.deepEqual(S.mid, [0, 0]);
  S.clear();
  flat(S, 5000, 5000);
  near(S.mid, [5000, 5000], 8, 'now');
});
