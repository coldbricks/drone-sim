import assert from 'node:assert/strict';
import { test } from 'node:test';
import { mp4 } from '../src/mp4.js';

const whole = (parts) => Buffer.concat(parts.map((p) => Buffer.from(p)));
/** The boxes of a file: [{ name, at, size, inner }]. */
function boxes(b, from = 0, to = b.length) {
  const out = [];
  for (let o = from; o < to;) { const size = b.readUInt32BE(o), name = b.toString('latin1', o + 4, o + 8); assert.ok(size >= 8 && o + size <= to, `${name} at ${o} has ${size}`); out.push({ name, at: o + 8, end: o + size }); o += size; }
  return out;
}
const find = (b, path) => path.split('/').reduce((where, name) => boxes(b, where.at, where.end).find((x) => x.name === name), { at: 0, end: b.length });
const video = (n) => ({ width: 1920, height: 1080, scale: 60000, config: { codec: 'avc1.640034', description: Uint8Array.of(1, 100, 0, 52, 255, 225, 0, 0, 1, 0, 0).buffer, colorSpace: { primaries: 'bt709', transfer: 'bt709', matrix: 'bt709', fullRange: false } }, list: Array.from({ length: n }, (_, i) => ({ data: new Uint8Array(100 + i).fill(i), key: i % 120 === 0, long: 1000 })) });
const audio = (n) => ({ rate: 48000, channels: 2, config: { codec: 'mp4a.40.2', description: Uint8Array.of(17, 144).buffer }, list: Array.from({ length: n }, (_, i) => ({ data: new Uint8Array(50 + (i % 7)).fill(200 + (i % 50)), long: 1024 })) });

test('a clip has its list first, and all lengths add up', () => {
  const b = whole(mp4(video(150), audio(117)));
  assert.deepEqual(boxes(b).map((x) => x.name), ['ftyp', 'moov', 'mdat']);
  const m = find(b, 'moov/mvhd');
  assert.equal(b.readUInt32BE(m.at + 12), 1000);
  assert.ok(Math.abs(b.readUInt32BE(m.at + 16) - 2500) < 10);
  assert.equal(boxes(b, find(b, 'moov').at, find(b, 'moov').end).filter((x) => x.name === 'trak').length, 2);
});

test('every picture and every bit of sound lies where the list says', () => {
  const v = video(150), a = audio(117), b = whole(mp4(v, a)), traks = boxes(b, find(b, 'moov').at, find(b, 'moov').end).filter((x) => x.name === 'trak');
  for (const [k, t] of [v, a].entries()) {
    const table = ['mdia', 'minf', 'stbl'].reduce((w, name) => boxes(b, w.at, w.end).find((x) => x.name === name), traks[k]), get = (name) => boxes(b, table.at, table.end).find((x) => x.name === name);
    const stsz = get('stsz'), stco = get('stco'), stsc = get('stsc'), sizes = [], many = [];
    for (let i = 0; i < b.readUInt32BE(stsz.at + 8); i++) sizes.push(b.readUInt32BE(stsz.at + 12 + 4 * i));
    assert.deepEqual(sizes, t.list.map((s) => s.data.length));
    const pieces = b.readUInt32BE(stco.at + 4), rows = b.readUInt32BE(stsc.at + 4);
    for (let r = 0; r < rows; r++) { const first = b.readUInt32BE(stsc.at + 8 + 12 * r), each = b.readUInt32BE(stsc.at + 12 + 12 * r), next = r + 1 < rows ? b.readUInt32BE(stsc.at + 8 + 12 * (r + 1)) : pieces + 1; for (let p = first; p < next; p++) many[p - 1] = each; }
    let i = 0;
    for (let p = 0; p < pieces; p++) for (let o = b.readUInt32BE(stco.at + 8 + 4 * p), c = 0; c < many[p]; c++, i++) { assert.ok(b.subarray(o, o + sizes[i]).every((x) => x === t.list[i].data[0]), `track ${k}, number ${i}`); o += sizes[i]; }
    assert.equal(i, t.list.length);
  }
});

test('it says which pictures one can start from, and does without sound', () => {
  const b = whole(mp4(video(250))), s = find(b, 'moov/trak/mdia/minf/stbl/stss');
  assert.deepEqual([0, 1, 2, 3].map((i) => b.readUInt32BE(s.at + 4 + 4 * i)), [3, 1, 121, 241]);
  assert.equal(boxes(b, find(b, 'moov').at, find(b, 'moov').end).filter((x) => x.name === 'trak').length, 1);
});
