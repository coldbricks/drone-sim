// Google's 3D world around the drone: which part is loaded, where up is, and what can be bumped into.
import { Color, Group, Matrix4, PerspectiveCamera, Quaternion, Ray, Raycaster, Sphere, Vector3 } from 'three';
import { CAMERA_FRAME, TilesRenderer } from '3d-tiles-renderer';
import { GLTFExtensionsPlugin, GoogleCloudAuthPlugin, LoadRegionPlugin, RayRegion, SphereRegion } from '3d-tiles-renderer/plugins';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { MeshBVH } from 'three-mesh-bvh';
import { OneDraw } from './onedraw.js';
import { AHEAD, Touch } from './touch.js';

const RAD = Math.PI / 180, GB = 2 ** 30;
const WIDER = 1.18;
const _v = new Vector3(), _m = new Matrix4(), _s = new Sphere(), _q = new Quaternion(), _up = new Vector3(0, 1, 0);

export class World extends Touch {
  geo = new Group(); // things that belong to a place on Earth: rings, models, the Albany map
  origin = { lat: 0, lon: 0, h: 0 };
  tint = new Color(1, 1, 1);
  solids = new Map(); // mesh -> what is needed to bump into it
  calm = 0; // updates in a row with nothing left to load
  #jobs = new Map();
  #job = 0;
  #tick = 0;
  #next = 0;
  #seen = new Matrix4();
  #wide = new PerspectiveCamera();
  #changed = true;

  constructor({ key, scene, renderer, renew }) {
    super();
    const tiles = this.tiles = new TilesRenderer();
    const google = new GoogleCloudAuthPlugin({ apiToken: key, useRecommendedSettings: false });
    tiles.registerPlugin(google);
    tiles.registerPlugin(new GLTFExtensionsPlugin({ dracoLoader: new DRACOLoader().setDecoderPath('draco/').setWorkerLimit(10) }));
    tiles.registerPlugin(this.batch = new OneDraw(renderer));
    tiles.registerPlugin(this.regions = new LoadRegionPlugin());
    // Full detail around the drone and under it, also where the camera does not look: that is what it can hit.
    this.bubble = new SphereRegion({ errorTarget: 1.5 });
    this.below = new SphereRegion({ errorTarget: 4 });
    this.regions.addRegion(this.bubble);
    this.regions.addRegion(this.below);
    tiles.errorTarget = 28; // looks the same as 14 at 2560 x 1600 and costs a third
    tiles.errorFalloff = 16;
    tiles.errorFalloffDensity = 2.5e-4;
    const cache = tiles.lruCache, clean = cache.scheduleUnload.bind(cache);
    cache.maxBytesSize = 2.6 * GB;
    cache.minBytesSize = 1.6 * GB;
    cache.maxSize = 24000;
    cache.minSize = 16000;
    let due = 0; // cleaning up sorts thousands of tiles, so it is done every few seconds instead of every time
    cache.scheduleUnload = () => { const now = performance.now(); if (now > due || cache.isFull()) { due = now + 3000; clean(); } };
    tiles.downloadQueue.maxJobsPerOrigin = 40;
    this.hurry(true);
    tiles.addEventListener('load-model', ({ scene: s }) => s.traverse((m) => { if (m.isMesh) this.#take(m); }));
    tiles.addEventListener('dispose-model', ({ scene: s }) => s.traverse((m) => this.solids.delete(m)));
    tiles.addEventListener('load-error', (e) => { this.error = e; });
    tiles.addEventListener('needs-update', () => { this.#changed = true; });
    // One Google session lasts three hours. A new one is asked for only then: the library's own way would ask again on every
    // failed tile, and each of those counts as a load.
    setInterval(async () => { if (await renew()) google.auth.refreshToken().catch((err) => { this.error = err; }); }, 170 * 60 * 1000);
    this.geo.matrixAutoUpdate = false;
    scene.add(tiles.group, this.geo);
    this.worker = new Worker('bvh-worker.js', { type: 'module' });
    this.worker.onmessage = ({ data }) => { const f = this.#jobs.get(data.id); this.#jobs.delete(data.id); data.error ? f.no(new Error(data.error)) : f.ok(data); };
  }

  work(message, transfer = []) {
    return new Promise((ok, no) => { this.#jobs.set(++this.#job, { ok, no }); this.worker.postMessage({ ...message, id: this.#job }, transfer); });
  }

  // ------------------------------------------------ places

  /** Puts a spot on Earth in the middle of the scene. Returns the matrix that moves old positions along. */
  setOrigin(lat, lon, h) {
    const { group, ellipsoid } = this.tiles, old = new Matrix4().copy(group.matrixWorld);
    ellipsoid.getObjectFrame(lat * RAD, lon * RAD, h, 0, 0, 0, group.matrix, CAMERA_FRAME);
    group.matrix.invert().decompose(group.position, group.quaternion, group.scale);
    group.updateMatrixWorld(true);
    this.geo.matrix.copy(group.matrix);
    this.geo.matrixWorldNeedsUpdate = true;
    this.geo.updateMatrixWorld(true);
    this.origin = { lat, lon, h };
    // Tiles in the one big draw call are not children of the group, so they do not move along by themselves.
    // The ones not in use now are put in place by the library when they come back.
    const live = this.tiles.activeTiles;
    for (const t of live) t.engineData.scene?.updateMatrixWorld(true);
    for (const s of this.solids.values()) s.inverse = null;
    this.near = this.near.filter((s) => !s.tile || live.has(s.tile));
    for (const s of this.near) this.settle(s); // the very next picture measures against these
    return old.invert().premultiply(group.matrixWorld);
  }

  toWorld(lat, lon, h, out = new Vector3()) {
    return this.tiles.ellipsoid.getCartographicToPosition(lat * RAD, lon * RAD, h, out).applyMatrix4(this.tiles.group.matrixWorld);
  }

  toEarth(pos) {
    const c = {};
    this.tiles.ellipsoid.getPositionToCartographic(_v.copy(pos).applyMatrix4(this.tiles.group.matrixWorldInverse), c);
    return { lat: c.lat / RAD, lon: c.lon / RAD, h: c.height };
  }

  /** The matrix for a thing standing at a place on Earth, facing a heading (degrees), as a child of geo. */
  frame(lat, lon, h, heading = 0, out = new Matrix4()) {
    this.tiles.ellipsoid.getObjectFrame(lat * RAD, lon * RAD, h, 0, 0, 0, out, CAMERA_FRAME);
    return out.multiply(_m.makeRotationY(-heading * RAD));
  }

  // ------------------------------------------------ loading

  update(camera, size, drone) {
    const { tiles } = this, now = performance.now();
    if (drone && this.#tick++ % 6 === 0) this.#lookAround(drone);
    // Sorting out which tiles are needed takes a few milliseconds, so it runs 20 times a second and only when something moved.
    // It looks through a slightly wider lens than the picture and a little ahead in a turn, so a fast turn never shows an edge.
    if (now < this.#next || (!this.#changed && this.#seen.equals(_m.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)))) return;
    this.#next = now + 50;
    this.#changed = false;
    this.#seen.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    const w = this.#wide, tall = Math.tan(camera.fov * RAD / 2) * WIDER;
    w.fov = 2 * Math.atan(tall) / RAD;
    w.aspect = camera.aspect;
    w.near = camera.near;
    w.far = camera.far;
    w.updateProjectionMatrix();
    w.position.copy(camera.position);
    w.quaternion.copy(camera.quaternion);
    if (drone) w.quaternion.premultiply(_q.setFromAxisAngle(_up, -drone.yawRate * 0.04));
    w.updateMatrixWorld();
    tiles.setCamera(w);
    tiles.setResolution(w, size.x * WIDER, size.y * WIDER);
    if (drone) {
      const inv = tiles.group.matrixWorldInverse;
      this.bubble.sphere.center.copy(drone.pos).addScaledVector(drone.vel, 1.5).applyMatrix4(inv);
      this.bubble.sphere.radius = 30 + drone.vel.length() * 1.5;
      this.below.sphere.center.set(drone.pos.x, Math.min(drone.pos.y, this.floor ?? drone.pos.y), drone.pos.z).applyMatrix4(inv);
      this.below.sphere.radius = 25;
    }
    tiles.update();
    this.batch.tidy();
    this.calm = tiles.root && this.loading === 0 ? this.calm + 1 : 0;
  }

  /** Behind the loading screen everything is unpacked at once, in flight a few tiles at a time, so no picture is late. */
  hurry(on) { this.tiles.parseQueue.maxJobs = on ? 40 : 6; }

  get loading() { const s = this.tiles.stats; return s.queued + s.downloading + s.parsing; }

  /** Waits until everything asked for is there. True if it came in time. */
  async settled(patience, enough = () => this.calm >= 4) {
    const t0 = performance.now();
    this.calm = 0;
    while (!enough()) {
      if (performance.now() - t0 > patience) return false;
      this.#changed = true; // look again even when nothing moves
      await new Promise(requestAnimationFrame);
    }
    return true;
  }

  /** Loads the column over a spot and returns the height of what stands there (roof or ground), whatever the altitude of the land. */
  async surface(lat, lon, { from = 9000, patience = 25000 } = {}) {
    const { tiles } = this, up = new Vector3(), top = tiles.ellipsoid.getCartographicToPosition(lat * RAD, lon * RAD, from, new Vector3());
    tiles.ellipsoid.getCartographicToNormal(lat * RAD, lon * RAD, up);
    const region = new RayRegion({ ray: new Ray(top, up.clone().negate()), errorTarget: 2.5 });
    this.regions.addRegion(region);
    try {
      await this.settled(patience);
      const g = tiles.group.matrixWorld, far = this.#first(top.clone().applyMatrix4(g), up.clone().negate().transformDirection(g));
      return far === null ? null : from - far;
    } finally { this.regions.removeRegion(region); }
  }

  // ------------------------------------------------ solid things

  #take(mesh) {
    mesh.geometry.computeBoundingSphere();
    this.solids.set(mesh, { mesh, sees: true, tile: mesh.userData.tile, tree: null, inverse: null });
  }

  /** Own models and the steel of the Albany map can be hit, too. The sensors only see what is thick enough, never a wire. */
  addSolid(mesh, tree, sees = true) { this.solids.set(mesh, { mesh, sees, tile: null, tree, inverse: null, big: true }); }

  setTint(color) {
    this.tint.copy(color);
    this.batch.material.color.copy(color);
    this.batch.batchedMesh?.material.color.copy(color);
  }

  /** Picks what is close to the drone or under it, and orders the search trees that are missing. */
  #lookAround({ pos, vel }) {
    const live = this.tiles.activeTiles, reach = AHEAD + 10 + vel.length();
    this.near.length = 0;
    let missing = 0;
    for (const s of this.solids.values()) {
      if (s.tile ? !live.has(s.tile) : !s.mesh.visible || !s.mesh.parent?.visible) continue;
      _s.copy(s.mesh.geometry.boundingSphere).applyMatrix4(s.mesh.matrixWorld);
      if (Math.hypot(_s.center.x - pos.x, _s.center.z - pos.z) > _s.radius + reach) continue;
      if (!s.tree) {
        missing++;
        if (!s.asked) {
          s.asked = true;
          const g = s.mesh.geometry, position = Float32Array.from(plain(g.attributes.position)), index = g.index ? Uint32Array.from(g.index.array) : null;
          this.work({ position, index }, [position.buffer, ...(index ? [index.buffer] : [])])
            .then(({ tree }) => { s.tree = MeshBVH.deserialize({ ...tree, index: null }, g, { setIndex: false }); }, (err) => { this.error = err; });
        }
        continue;
      }
      if (!s.inverse) this.settle(s);
      this.near.push(s);
    }
    this.ready = missing === 0 && this.near.length > 0;
  }

  /** Where a look from here meets the world, for putting models down. */
  hit(from, dir, far = 1000) { const h = this.#first(from, dir, far); return h === null ? null : from.clone().addScaledVector(dir, h); }

  /** Distance to the first thing on a line, near or far. For single questions: too slow for every picture. */
  #first(from, dir, far = Infinity) {
    const { group, activeTiles } = this.tiles, ray = new Ray(from.clone(), dir.clone()).applyMatrix4(group.matrixWorldInverse), caster = new Raycaster(from, dir, 0, far), hits = [];
    for (const { engineData: e } of activeTiles) if (e.scene && e.boundingVolume.intersectsRay(ray)) caster.intersectObject(e.scene, true, hits);
    for (const s of this.solids.values()) if (!s.tile && s.mesh.visible) caster.intersectObject(s.mesh, false, hits);
    return hits.length ? Math.min(...hits.map((h) => h.distance)) : null;
  }
}

/** Positions as plain numbers, also when the file packs them together with other data. */
export function plain(a) {
  if (!a.isInterleavedBufferAttribute && !a.normalized && a.itemSize === 3) return a.array;
  const out = new Float32Array(a.count * 3);
  for (let i = 0; i < a.count; i++) { out[3 * i] = a.getX(i); out[3 * i + 1] = a.getY(i); out[3 * i + 2] = a.getZ(i); }
  return out;
}
