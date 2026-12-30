// Small invented maps for the tests of the traffic, in meters around a spot, the way the server hands over real ones.
const RAD = Math.PI / 180;

/** nodes: { name: [east, north] }, ways: [{ on: 'a b c', kind, ...}], signs: { node: kind }. */
export function map(nodes, ways, signs = {}, [lat, lon] = [42.7, -73.8], first = 0) { // first: so two maps can lie next to each other
  const names = Object.keys(nodes), id = (n) => first + names.indexOf(n) + 1, at = (n) => [lon + nodes[n][0] / (111320 * Math.cos(lat * RAD) * 1.0025), lat + nodes[n][1] / 111080];
  return { ways: ways.map(({ on, ...w }, i) => ({ id: 100 + first + i, kind: 'secondary', ...w, nodes: on.split(' ').map(id), pts: on.split(' ').map(at) })), signs: Object.entries(signs).map(([n, kind]) => ({ id: id(n), at: at(n), kind })) };
}
export const HERE = [42.7, -73.8], LONDON = [51.5, -0.12];

/** Two streets that cross, so many cars a day on each. */
export const crossing = (count = [16000, 300, 40, 0.1, 0.5, 0], more = {}, signs = {}, where) => map({ n: [0, 400], s: [0, -400], w: [-400, 0], e: [400, 0], m: [0, 0] }, [{ on: 's m n', count, ...more }, { on: 'w m e', count, ...more }], signs, where);
/** A highway toward the east, so many meters long, and a ramp onto it halfway. */
export const highway = (count, { long = 3000, lanes = 3, ramp = null } = {}) => map({ a: [0, 0], b: [long / 2, 0], c: [long, 0], r: [long / 2 - 320, -90], q: [long / 2 - 120, -14] }, [{ on: 'a b', kind: 'motorway', one: 1, lanes, limit: 29, count }, { on: 'b c', kind: 'motorway', one: 1, lanes, limit: 29, count }, ...(ramp ? [{ on: 'r q b', kind: 'motorway', link: 1, one: 1, lanes: 1, limit: 18, count: ramp }] : [])]);
/** A ring with four streets. */
export function ring(count = [9000, 100, 0, 0.1, 0.5, 0], r = 18) {
  const nodes = {}, at = (a, l) => [l * Math.cos(a), l * Math.sin(a)], n = 16;
  for (let i = 0; i < n; i++) nodes[`o${i}`] = at(2 * Math.PI * i / n, r);
  for (let k = 0; k < 4; k++) nodes[`x${k}`] = at(Math.PI / 2 * k, 300);
  return map(nodes, [{ on: [...Array(n).keys(), 0].map((i) => `o${i}`).join(' '), kind: 'secondary', one: 1, round: 1, lanes: 1, limit: 9, count }, ...[0, 1, 2, 3].map((k) => ({ on: `x${k} o${4 * k}`, limit: 15, lanes: 2, count }))]);
}
