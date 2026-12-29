// A clip to keep: every picture is drawn for itself, however long that takes, so nothing can stutter in it. The browser's own encoder (on the graphics card where it can) packs them, mp4.js puts them into a file.
import { mp4 } from './mp4.js';

export const FPS = 60, RATE = 48000;
const MOST = 4; // pictures that wait for the encoder
export const able = () => typeof VideoEncoder === 'function' && typeof OfflineAudioContext === 'function';

async function fit(list, ask) { for (const c of list) try { if ((await ask(c)).supported) return c; } catch { /* not that one */ } return null; }

/** The sound as one track, or null if the browser cannot pack any. sound: an AudioBuffer. */
async function pack(sound) {
  if (typeof AudioEncoder !== 'function') return null;
  const channels = 2, list = [], c = await fit(['mp4a.40.2', 'opus'].map((codec) => ({ codec, sampleRate: RATE, numberOfChannels: channels, bitrate: 192000 })), (x) => AudioEncoder.isConfigSupported(x));
  if (!c) return null;
  let config = null, failed = null;
  const e = new AudioEncoder({ output: (x, more) => { const data = new Uint8Array(x.byteLength); x.copyTo(data); list.push({ data, at: x.timestamp, long: Math.round((x.duration ?? 0) * RATE / 1e6) || (c.codec === 'opus' ? 960 : 1024) }); config ??= more?.decoderConfig ?? null; }, error: (err) => { failed = err; } });
  e.configure(c);
  const n = sound.length, step = RATE / 10, a = sound.getChannelData(0), b = sound.numberOfChannels > 1 ? sound.getChannelData(1) : a;
  for (let i = 0; i < n; i += step) {
    const m = Math.min(step, n - i), data = new Float32Array(channels * m);
    data.set(a.subarray(i, i + m));
    data.set(b.subarray(i, i + m), m);
    const d = new AudioData({ format: 'f32-planar', sampleRate: RATE, numberOfFrames: m, numberOfChannels: channels, timestamp: Math.round(i * 1e6 / RATE), data });
    e.encode(d);
    d.close();
  }
  await e.flush();
  e.close();
  if (failed || !config || !list.length) { console.warn('The clip stays silent:', failed?.message ?? 'no sound came out of the encoder'); return null; }
  return { rate: RATE, channels, config: { codec: config.codec ?? c.codec, description: config.description }, list, skip: 0 };
}

/** Makes one. width, height: of the clip. long: seconds. paint(i, s): draws the ith picture, for second s, and gives the canvas it is on. sound(): the AudioBuffer when all are painted. told(part): how far it is, 0 to 1; false stops it.
 *  Resolves to a Blob, or to null if it was stopped. */
export async function make({ width, height, long, paint, sound, told = () => true, rate = null }) {
  const n = Math.max(2, Math.round(long * FPS)), list = [], bitrate = rate ?? Math.round(width * height * FPS * 0.17);
  const c = await fit(['avc1.640034', 'avc1.640033', 'avc1.64002a', 'avc1.4d0034', 'avc1.42e034', 'avc1.42001f'].flatMap((codec) => ['prefer-hardware', 'no-preference'].map((hardwareAcceleration) => ({ codec, width, height, bitrate, framerate: FPS, hardwareAcceleration, bitrateMode: 'variable', latencyMode: 'quality', avc: { format: 'avc' } }))), (x) => VideoEncoder.isConfigSupported(x));
  if (!c) throw new Error('This browser cannot make a video of that size');
  let config = null, failed = null;
  const e = new VideoEncoder({ output: (x, more) => { const data = new Uint8Array(x.byteLength); x.copyTo(data); list.push({ data, key: x.type === 'key', at: x.timestamp, long: 1000 }); if (more?.decoderConfig?.description) config ??= more.decoderConfig; }, error: (err) => { failed = err; } });
  try {
    e.configure(c);
    for (let i = 0; i < n; i++) {
      if (told(i / n) === false) return null;
      const f = new VideoFrame(await paint(i, i / FPS), { timestamp: Math.round(i * 1e6 / FPS), duration: Math.round(1e6 / FPS), alpha: 'discard' });
      e.encode(f, { keyFrame: i % (2 * FPS) === 0 });
      f.close();
      while (e.encodeQueueSize > MOST && !failed) await new Promise((ok) => { e.addEventListener('dequeue', ok, { once: true }); setTimeout(ok, 200); });
      if (failed) throw failed;
    }
    await e.flush();
  } finally { if (e.state !== 'closed') e.close(); }
  if (failed || !config) throw failed ?? new Error('The encoder gave no pictures');
  if (list.some((x, i) => i && x.at <= list[i - 1].at)) list.sort((a, b) => a.at - b.at);
  const voice = sound ? await pack(await sound()) : null;
  return new Blob(mp4({ width, height, scale: 1000 * FPS, config, list }, voice), { type: 'video/mp4' });
}
