// Gets Google's tiles without holding up the picture. Downloading, reading, working out which way everything faces, unpacking the photo: all of it happens in the workers
// (glb.js), and here only the finished parts are put together. With the usual loader the thread that also draws was 91 % busy in a fast turn.
import { BufferAttribute, BufferGeometry, Group, LinearFilter, Mesh, MeshBasicMaterial, SRGBColorSpace, Sphere, Texture, Vector3 } from 'three';

const MAGIC = Uint8Array.of(0x67, 0x6c, 0x54, 0x46, 2, 0, 0, 0); // "glTF"

export class Fetcher {
  name = 'FETCHER';
  priority = -2; // it is asked first
  #asked = new Map(); // address -> tile

  /** auth: knows the key and the session. work(job, transfer, signal): has a worker do it. other: the usual loader, for files that are packed in another way. */
  constructor(auth, work, other) { Object.assign(this, { auth, work, other }); }

  init(tiles) { this.tiles = tiles; tiles.manager.addHandler(/\.(gltf|glb)$/i, this); }

  preprocessURL(url, tile) { if (/\.glb(\?|$)/i.test(url)) this.#asked.set(url, tile); return url; }

  /** For the library this is a download. What it gets looks like the beginning of a file and carries the finished tile. */
  fetchData(url, { signal }) {
    const tile = this.#asked.get(url);
    if (!tile) return null;
    this.#asked.delete(url);
    return this.#fetch(url, tile, signal);
  }

  async #fetch(url, tile, signal) {
    const { auth, tiles } = this, u = new URL(url);
    await auth._tokenRefreshPromise;
    if (u.host === new URL(auth.authURL).host) { u.searchParams.set('key', auth.apiToken); if (auth.sessionToken) u.searchParams.set('session', auth.sessionToken); }
    const got = await this.work({ job: 'tile', url: u.href, turn: tile.engineData.transform.clone().multiply(tiles._upRotationMatrix).elements, deep: 0.5 * tile.geometricError }, [], signal);
    if (!got.parts) return got.buffer; // the usual loader has to read this one
    return this.token(got);
  }

  /** What stands for a finished tile until the library asks to have it read. */
  token(got) { const t = MAGIC.slice().buffer; t.got = got; return t; }

  // what the library calls on a loader
  setWithCredentials() { return this; }
  setRequestHeader() { return this; }
  setCrossOrigin() { return this; }

  async parseAsync(buffer, path) {
    const { got } = buffer;
    if (!got) return this.other().parseAsync(buffer, path);
    const scene = new Group();
    for (const { matrix, position, index, ball, packed, photo, tree, panes = null } of got.parts) {
      const g = new BufferGeometry(), map = new Texture(photo), m = new Mesh(g, new MeshBasicMaterial({ map }));
      g.setAttribute('position', new BufferAttribute(position, 3));
      g.setIndex(new BufferAttribute(index, 1));
      g.boundingSphere = new Sphere(new Vector3(ball[0], ball[1], ball[2]), ball[3]);
      g.userData.packed = packed;
      g.userData.tree = tree;
      m.userData.panes = panes; // which dots of the photo are windows, see facade.js
      map.colorSpace = SRGBColorSpace;
      map.flipY = map.generateMipmaps = false;
      map.minFilter = LinearFilter; // it is only copied from
      map.needsUpdate = true;
      m.matrixAutoUpdate = false;
      m.matrix.fromArray(matrix);
      m.matrixWorldNeedsUpdate = true;
      scene.add(m);
    }
    return { scene, asset: { copyright: got.copyright } };
  }
}
