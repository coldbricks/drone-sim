// node tools/goods.mjs model.glb sofa [quarter turns] [512] : makes a model from Tripo Studio ready for the houses. It is turned until its front looks toward +z (so many quarter turns to the left), stretched until it fills
// the room its boxes in src/house.js (or src/vehicles.js) fill, cut along them, and goes to web/goods as sofa.glb with three pictures: color, relief, and how rough and how much of a metal it is, also what takes a dye.
import { PIECES } from '../src/kit.js';
import { VEHICLES } from '../src/vehicles.js';
import { boxesOf, cut } from './cut.js';
import { open, show, write } from './model.mjs';

const [file, what, turn = '0', wide = '1024'] = process.argv.slice(2), out = `web/goods/${what}`, m = await open(file, +turn, what === 'car' || Boolean(VEHICLES[what]));
const { position, normal, uv, part, index } = cut(m, boxesOf(what)), kb = write(`${out}.glb`, { all: { position, normal, uv, part, index } }, { gray: m.gray });
show(out, m.pictures(+wide), +wide);
console.log(`${out}.glb: ${m.index.length / 3} triangles became ${index.length / 3}, ${part.length} corners, ${kb} KB, in ${new Set(part.map((v) => v % PIECES)).size} pieces`);
