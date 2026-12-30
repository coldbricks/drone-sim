// The two needles of an instrument approach, as in a glass cockpit: a scale under the middle of the view and one at its right side, a magenta diamond on each. The diamond is where the way is: fly toward it. Drawn onto any canvas, on nothing.
import { DOTS, MINIMUMS, OFF, runway } from './approach.js';
import { FOOT } from './sky.js';

export const SIDE = 400; // the picture is so many units wide and high
const FONT = '"Cascadia Mono",Consolas,monospace', MAGENTA = '#ff5cff', DOT = 46;

/** above: with the scale over the middle of the view, where a headset has room for it. s: what Approach.at() says, name: which one, more: { say: what is written over the scale, high: a height in the units one flies with, auto }. w: pixels. */
export function needles(c, w, s, { name, course, ground, look, high, auto = false, over = null, decided = false, caught = false, above = false }) {
  const k = w / SIDE, X = SIDE / 2, Y = above ? 66 : SIDE - 44, R = SIDE - 26, M = SIDE / 2, face = globalThis.document?.documentElement.dataset.faa ? `"Flightdeck Oceanic L",${FONT}` : FONT;
  c.setTransform(k, 0, 0, k, 0, 0);
  c.clearRect(0, 0, SIDE, SIDE);
  c.lineJoin = c.lineCap = 'round';
  c.textBaseline = 'middle';
  const plate = (x, y, wide, tall) => { c.fillStyle = `${look.field}b8`; c.beginPath(); c.roundRect(x, y, wide, tall, 9); c.fill(); }; // like behind the other instruments
  const line = (color, wide, f) => { c.beginPath(); f(); c.strokeStyle = color; c.lineWidth = wide; c.stroke(); };
  const say = (text, x, y, color, size, at = 'center') => { c.font = `700 ${size}px ${face}`; c.textAlign = at; c.fillStyle = color; c.fillText(text, x, y); };
  const scale = (x, y, down) => {
    line(look.name, 2, () => { if (down) { c.moveTo(x - 11, y); c.lineTo(x + 11, y); } else { c.moveTo(x, y - 11); c.lineTo(x, y + 11); } });
    for (const d of [-2, -1, 1, 2]) line(look.name, 1.8, () => { const u = x + (down ? 0 : d * DOT), v = y + (down ? d * DOT : 0); c.moveTo(u + 4.5, v); c.arc(u, v, 4.5, 0, 7); });
  };
  const diamond = (x, y, on) => { c.beginPath(); c.moveTo(x - 9, y); c.lineTo(x, y - 9); c.lineTo(x + 9, y); c.lineTo(x, y + 9); c.closePath(); if (on) { c.fillStyle = MAGENTA; c.fill(); } c.strokeStyle = on ? look.name : MAGENTA; c.lineWidth = on ? 1 : 2.4; c.stroke(); };
  const held = (v) => Math.max(-OFF, Math.min(OFF, v)) * DOT;
  plate(X - 142, Y - 54, 284, 96);
  if (s.out > -s.long) {
    if (s.out > 0) plate(R - 17, M - 122, 34, 244);
    scale(X, Y, false);
    diamond(X - held(s.loc), Y, Math.abs(s.loc) < OFF); // right of the middle: the way is to the left
    if (s.out > 0) { scale(R, M, true); diamond(R, M + held(s.gs), Math.abs(s.gs) < OFF); }
  }
  say(`${name.replace(/ \S+$/, '')} RUNWAY ${runway(name.split(' ').at(-1))}`, X, Y - 36, look.name, 15);
  say(`${course}°`, X - 128, Y + 26, look.dim, 13, 'left');
  say(s.out > 0 ? `${s.miles.toFixed(1)} NM` : 'OVER IT', X, Y + 26, look.name, 14);
  say(`MIN ${high(ground + MINIMUMS)}`, X + 128, Y + 26, decided ? look.near : look.dim, 13, 'right');
  if (auto) say('AUTO', X + 128, Y - 36, look.ok, 13, 'right');
  if (decided && !over && s.up > 6 * FOOT && s.out > 0) { const y = above ? Y + 66 : 82; plate(X - 66, y - 18, 132, 36); say('MINIMUMS', X, y + 1, look.near, 20); }
  else if (!caught && !over) { const y = above ? Y + 60 : Y - 72; plate(X - 118, y - 12, 236, 24); say(s.loc < 0 ? 'THE BEAM COMES FROM THE RIGHT' : 'THE BEAM COMES FROM THE LEFT', X, y + 0.5, look.text ?? look.name, 12); }
  if (DOTS !== 2) throw new Error('the scales have two dots to each side');
}
