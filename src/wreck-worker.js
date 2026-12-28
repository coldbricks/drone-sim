// Runs the smashing (rubble.js) away from the picture, so a falling tower never makes it stutter.
import R from '@dimforge/rapier3d-simd-compat';
import { Matrix4, Vector3 } from 'three';
import { Rubble } from './rubble.js';

let w;
const ready = R.init().then(() => { w = new Rubble(R); }), _m = new Matrix4(), _v = new Vector3();
let stale = false; // new ground is only found by rays after a step
let run = 0; // counts how often everything was swept away

const jobs = {
  /** A tile of Google's. matrix takes its corners to where the smashing is counted from. */
  ground({ id, position, index, matrix }) {
    _m.fromArray(matrix);
    for (let i = 0; i < position.length; i += 3) _v.fromArray(position, i).applyMatrix4(_m).toArray(position, i);
    w.ground(id, position, index);
    stale = true;
  },
  drop({ id }) { w.drop(id); },
  find({ kind, at, from, far, wide }) {
    if (stale) { w.world.step(); stale = false; }
    return { site: w.find(kind, at, from, far, wide) };
  },
  build({ kind, at, turn }) {
    if (stale) { w.world.step(); stale = false; }
    w.deep = Math.min(w.deep, at[1] - 150);
    return { built: w.build(kind, at, turn) };
  },
  ball({ p, v, r }) { w.ball(p, v, r); },
  hang({ r, p }) { if (p) w.fly(p, [0, 0, 0]); w.hang(r); },
  parts({ list, deep }) { w.deep = Math.min(w.deep, deep); for (const x of list) w.add(x); },
  whole() { w.whole(); },
  clear({ run: n }) { w.clear(); run = n; },
  tick({ dt, p, v }) { w.fly(p, v); return w.pass(dt) || w.log.length ? {} : null; },
};

self.onmessage = async ({ data }) => {
  await ready;
  const { do: what, ask } = data;
  let out;
  try { out = jobs[what](data); } catch (err) { return self.postMessage({ ask, error: err.message ?? String(err) }); }
  const tick = what === 'tick';
  if (out === null) return self.postMessage({ tick }); // no step in the meantime
  if (what === 'ground' || what === 'drop') return;
  const { ids, xf } = w.moved(), hits = Float32Array.from(w.hits);
  self.postMessage({ ask, tick, ...out, log: w.log, ids, xf, hits, crash: w.crash, time: w.time, all: w.all, down: w.down, hung: w.rope ? w.hung : -1, run }, [ids.buffer, xf.buffer, hits.buffer]);
  w.log = [];
  w.hits = [];
  w.crash = 0;
};
