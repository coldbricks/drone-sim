// The traffic runs here, beside the picture: ten small steps a second, and after each one the page gets the places of everybody. See roads.js for the roads, drivers.js for the people and commute.js for the messages.
import { Commute } from './commute.js';
import { lane } from './lane.js';

const KIND = { roads: (r) => r.json(), ground: async (r) => new Float32Array(await r.arrayBuffer()) };
const all = new Commute((what, row, col) => (what === 'roads' ? lane : (_, ask) => ask())('maps', async () => { const r = await fetch(`/api/${what}?row=${row}&col=${col}`, { headers: { 'X-Drone-Sim': '1' } }); if (!r.ok) throw new Error(`${what} ${r.status}`); return KIND[what](r); }));
all.told = (reply) => postMessage(reply);
onmessage = async ({ data }) => {
  const { reply, move = [] } = (await all.do(data)) ?? {};
  if (reply) postMessage(reply, move);
};
