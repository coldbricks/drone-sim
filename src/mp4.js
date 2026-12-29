// An MP4 file out of what the browser's encoders give: one track of pictures, and one of sound if there is any. The list of what is where comes first, so it starts to play before all of it is there.
const TEXT = new TextEncoder(), HALF = 0.5; // pictures and sound take turns in pieces this long, in seconds
const join = (parts) => { const list = parts.flat(Infinity).map((p) => (typeof p === 'number' ? Uint8Array.of(p) : typeof p === 'string' ? TEXT.encode(p) : p)), all = new Uint8Array(list.reduce((n, p) => n + p.length, 0)); let o = 0; for (const p of list) { all.set(p, o); o += p.length; } return all; };
const u16 = (...v) => v.map((x) => [x >> 8 & 255, x & 255]), u32 = (...v) => v.map((x) => [x >>> 24, x >>> 16 & 255, x >>> 8 & 255, x & 255]), none = (n) => new Uint8Array(n);
const box = (name, ...parts) => { const body = join(parts); return join([u32(body.length + 8), name, body]); };
const part = (tag, ...parts) => { const body = join(parts), n = body.length; return join([tag, 0x80 | n >> 21 & 127, 0x80 | n >> 14 & 127, 0x80 | n >> 7 & 127, n & 127, body]); }; // the way MPEG-4 packs things
const MATRIX = u32(0x10000, 0, 0, 0, 0x10000, 0, 0, 0, 0x40000000);
/** The same number many times in a row takes one line. */
const runs = (list) => { const out = []; for (const x of list) if (out.at(-1)?.[1] === x) out.at(-1)[0]++; else out.push([1, x]); return out; };

function pictures({ width, height, config }) {
  const { primaries = 'bt709', transfer = 'bt709', matrix = 'bt709', fullRange = false } = config.colorSpace ?? {}, of = (list, x) => list[x] ?? 1;
  return box('avc1', none(6), u16(1), none(16), u16(width, height), u32(0x480000, 0x480000, 0), u16(1), none(32), u16(24, 0xffff), box('avcC', new Uint8Array(config.description)),
    box('colr', 'nclx', u16(of({ bt709: 1, bt470bg: 5, smpte170m: 6 }, primaries), of({ bt709: 1, smpte170m: 6, 'iec61966-2-1': 13 }, transfer), of({ rgb: 0, bt709: 1, bt470bg: 5, smpte170m: 6 }, matrix)), fullRange ? 128 : 0));
}
function voices({ channels, rate, config }) {
  const head = [none(6), u16(1), none(8), u16(channels, 16), u32(0)];
  if (config.codec === 'opus') return box('Opus', head, u32(48000 * 65536), box('dOps', 0, channels, u16(312), u32(rate), u16(0), 0));
  return box('mp4a', head, u16(rate, 0), box('esds', u32(0), part(3, u16(1), 0, part(4, 0x40, 0x15, 0, u16(0), u32(256000, 192000), part(5, new Uint8Array(config.description))), part(6, 2))));
}

/** video: { width, height, scale: ticks per second, config: what the encoder says about itself, list: [{ data, key, long: ticks }] }, audio: { rate, channels, config, list: [{ data, long }], skip: samples before the sound really begins } or null. */
export function mp4(video, audio = null) {
  const tracks = [{ ...video, kind: 'vide' }, ...(audio ? [{ ...audio, scale: audio.rate, kind: 'soun' }] : [])], long = (t) => t.list.reduce((n, s) => n + s.long, 0);
  for (const t of tracks) { // cut into pieces
    t.pieces = [];
    let at = 0;
    for (const s of t.list) { const n = Math.floor(at / t.scale / HALF); if (!t.pieces[n]) t.pieces[n] = { list: [], at: n * HALF }; t.pieces[n].list.push(s); at += s.long; }
    t.pieces = t.pieces.filter(Boolean);
  }
  const order = tracks.flatMap((t) => t.pieces).sort((a, b) => a.at - b.at), all = Math.max(...tracks.map((t) => Math.round(1000 * (long(t) - (t.skip ?? 0)) / t.scale)));
  const table = () => box('moov', box('mvhd', u32(0, 0, 0, 1000, all, 0x10000), u16(0x100, 0), u32(0, 0), MATRIX, u32(0, 0, 0, 0, 0, 0, tracks.length + 1)), tracks.map((t, i) => {
    const seen = t.kind === 'vide', n = Math.round(1000 * (long(t) - (t.skip ?? 0)) / t.scale), times = runs(t.list.map((s) => s.long)), sizes = runs(t.pieces.map((p) => p.list.length)), keys = seen ? t.list.flatMap((s, k) => (s.key ? [k + 1] : [])) : [];
    let first = 1;
    const packs = sizes.map(([many, each]) => { const row = u32(first, each, 1); first += many; return row; });
    return box('trak', box('tkhd', u32(3, 0, 0, i + 1, 0, n, 0, 0), u16(0, 0, seen ? 0 : 0x100, 0), MATRIX, u32(seen ? t.width * 65536 : 0, seen ? t.height * 65536 : 0)), box('edts', box('elst', u32(0, 1, n, t.skip ?? 0, 0x10000))),
      box('mdia', box('mdhd', u32(0, 0, 0, t.scale, long(t)), u16(0x55c4, 0)), box('hdlr', u32(0, 0), t.kind, none(12), seen ? 'Pictures' : 'Sound', 0),
        box('minf', seen ? box('vmhd', u32(1), none(8)) : box('smhd', u32(0, 0)), box('dinf', box('dref', u32(0, 1), box('url ', u32(1)))),
          box('stbl', box('stsd', u32(0, 1), seen ? pictures(t) : voices(t)), box('stts', u32(0, times.length, ...times.flat())), keys.length ? box('stss', u32(0, keys.length, ...keys)) : [], box('stsc', u32(0, packs.length), packs), box('stsz', u32(0, 0, t.list.length, ...t.list.map((s) => s.data.length))), box('stco', u32(0, t.pieces.length, ...t.pieces.map((p) => p.from ?? 0)))))));
  }));
  const type = box('ftyp', 'isom', u32(512), 'isom', 'iso2', 'avc1', 'mp41');
  let at = type.length + table().length + 8;
  for (const p of order) { p.from = at; for (const s of p.list) at += s.data.length; }
  const data = order.flatMap((p) => p.list.map((s) => s.data)), size = data.reduce((n, d) => n + d.length, 8);
  return [type, table(), join([u32(size), 'mdat']), ...data];
}
