// The drones one can fly. The Mini and the Mavic are the real ones. The others are for when nobody is looking.
import { MODES } from './drone.js';

const MPH = 0.44704, RAD = Math.PI / 180;
export const SOUND = 343; // meters per second

/** One gear: mph sideways and forward, m/s up and down, how hard it speeds up (m/s2), how long it takes to follow a stick (s), how fast it turns (degrees per second). */
const gear = (name, mph, up, down, accel, tau, yaw, yawTau, more = {}) => ({ name, h: mph * MPH, up, down, accel, tau, yaw, yawTau, lift: Math.max(7, accel * 0.8), senses: false, ...more });
const gears = (c, n, s) => ({ C: gear('CINE', ...c), N: gear('NORMAL', ...n), S: gear('SPORT', ...s) });

// tilt: how far it leans forward at full speed, roll: at most to the side, bank: how much of that the picture leans along, wide: how much wider the lens gets at full speed. r: half its size.
// far: how far behind it the camera hangs, against the Mini. nose: it points where it flies, like an airplane. hum: what its motors sound like.
// dives: with the stick all the way down it flies into the ground instead of slowing down for it, when it is fast.
// falls: what happens without engines: how fast at most (m/s), and how: it tumbles so many times a second, or it falls nose first like a dart, or glides on its wings.
// lenses: its cameras, from what zoom on and what they are called. zoom: how far it zooms at most (4 if it does not say). gimbal: how far up it looks (degrees).
// surge (of a gear): how much more there is over its speed, in mph. Then that is no wall: at full stick it keeps pulling, wins in a dive, and pays for a climb and for hard turns.
// first: the gear it starts in. ceiling: it comes apart when it is too high. ram: what a house gets that it hits: how heavy, how large, and whether it blows up. tough: nothing breaks it, and it leaves a hole that large (half its width).
export const FLEET = [
  { id: 'mini', name: 'MINI 4 PRO', line: 'Flies like the real one', modes: MODES, tilt: 35 * RAD, roll: 35 * RAD, bank: 0, wide: 0, r: 0.2, far: 1, hum: { from: 176, to: 262, tone: 0.035, air: 0.02 }, falls: { v: 11.5, turns: 0.55 }, first: 'N', ceiling: true, ram: { mass: 250, r: 0.25 } },
  { id: 'mavic', name: 'MAVIC 3 PRO', line: 'The real one, scanned. Three cameras', modes: gears([11.2, 1, 1, 1.7, 0.8, 32, 0.35, { senses: true }], [33.6, 6, 6, 4.8, 0.5, 80, 0.18, { senses: true }], [47, 8, 6, 7.2, 0.4, 110, 0.11]), tilt: 35 * RAD, roll: 35 * RAD, bank: 0, wide: 0, r: 0.25, far: 1.12, zoom: 28, gimbal: 35, lenses: [[1, '24 MM HASSELBLAD'], [3, '70 MM'], [7, '166 MM']], hum: { from: 132, to: 208, tone: 0.042, air: 0.024 }, falls: { v: 15, turns: 0.5 }, first: 'N', ceiling: true, ram: { mass: 350, r: 0.3 } },
  { id: 'thermal', name: 'THERMAL', line: 'Sees heat: white hot, black hot, iron', heat: true, modes: gears([22, 4, 3, 2.6, 0.8, 32, 0.35, { senses: true }], [33, 6, 6, 4.6, 0.5, 75, 0.18, { senses: true }], [47, 8, 6, 6.9, 0.42, 100, 0.12]), tilt: 35 * RAD, roll: 35 * RAD, bank: 0, wide: 0, r: 0.25, far: 1.25, hum: { from: 118, to: 186, tone: 0.045, air: 0.025 }, falls: { v: 17, turns: 0.45 }, first: 'N', ceiling: true, ram: { mass: 400, r: 0.3 } },
  { id: 'racer', name: 'RACER', line: 'Throws itself into every turn', modes: gears([30, 6, 6, 9, 0.45, 90, 0.16, { senses: true }], [90, 18, 15, 28, 0.42, 150, 0.1], [150, 35, 28, 62, 0.4, 210, 0.07]), tilt: 70 * RAD, roll: 72 * RAD, bank: 0.5, wide: 0.3, r: 0.18, far: 0.66, hum: { from: 300, to: 860, tone: 0.06, air: 0.05 }, falls: { v: 28, turns: 0.9 }, first: 'S', ceiling: true, dives: true, ram: { mass: 900, r: 0.4 } },
  { id: 'bullet', name: 'BULLET', line: 'A rocket with propellers', modes: gears([50, 10, 8, 14, 0.5, 80, 0.18], [120, 30, 20, 34, 0.5, 90, 0.14], [220, 60, 40, 58, 0.5, 100, 0.12]), tilt: 84 * RAD, roll: 60 * RAD, bank: 0.35, wide: 0.4, r: 0.18, far: 1, hum: { from: 230, to: 690, tone: 0.055, air: 0.09 }, falls: { v: 95, way: 'dart' }, first: 'S', ceiling: true, dives: true, ram: { mass: 3000, r: 0.5 } },
  { id: 'quadjet', name: 'QUADJET', line: 'A COLDBRICKS 5 PRO with four jets', modes: gears([40, 8, 6, 14, 0.5, 70, 0.2, { senses: true }], [180, 20, 15, 48, 0.5, 85, 0.16], [400, 30.48, 28, 120, 0.6, 85, 0.13, { surge: 45 * MPH }]), tilt: 12 * RAD, roll: 58 * RAD, bank: 0.4, wide: 0.45, r: 0.27, far: 1.25, hum: { from: 84, to: 172, tone: 0.045, air: 0.24, jet: true }, falls: { v: 42, turns: 0.5 }, first: 'S', ceiling: true, dives: true, ram: { mass: 4000, r: 0.55, boom: { reach: 10, out: 24 } } },
  { id: 'mach', name: 'MACH 2', line: 'Breaks the sound barrier, and windows', modes: gears([200, 60, 50, 60, 0.6, 60, 0.25], [700, 200, 150, 160, 0.8, 45, 0.3], [1500, 400, 300, 260, 0.9, 34, 0.3]), tilt: 7 * RAD, roll: 78 * RAD, bank: 0.75, wide: 0.55, r: 0.3, far: 2, nose: true, hum: { from: 48, to: 96, tone: 0.05, air: 0.3, jet: true }, falls: { v: 160, way: 'wing' }, first: 'S', ceiling: false, dives: true, ram: { mass: 1400, r: 0.6, boom: { reach: 17, out: 34 } } },
  { id: 'tank', name: 'TANK', line: 'Goes in one side of a house and out the other', modes: gears([25, 5, 5, 6, 0.6, 60, 0.25], [50, 10, 8, 12, 0.6, 80, 0.2], [90, 16, 12, 22, 0.55, 100, 0.16]), tilt: 32 * RAD, roll: 40 * RAD, bank: 0.15, wide: 0.12, r: 0.4, far: 1.8, hum: { from: 58, to: 112, tone: 0.11, air: 0.05 }, falls: { v: 48, turns: 0.22 }, first: 'S', ceiling: true, tough: true, hole: 0.8, ram: null },
];
export const kindOf = (id) => FLEET.find((k) => k.id === id) ?? FLEET[0];
export const top = (kind, mode = 'S') => kind.modes[mode].h;
