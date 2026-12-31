// The pictures on our models. An <img> is only unpacked in the moment the card wants it for the first time, and until that is done, up to forty milliseconds, everything stands still. So they are unpacked beside the page, before anybody has to wait for them.
import { LinearMipmapLinearFilter, Texture } from 'three';

/** One of them, for shapes out of a .glb: the first row is the upper one. color: is it a picture, or numbers like a normal map? more: what else three.js should know about it. */
export async function picture(url, color = true, more = {}) {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`${url} did not come: ${r.status}`);
  return Object.assign(new Texture(await createImageBitmap(await r.blob(), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' })), { flipY: false, anisotropy: 8, colorSpace: color ? 'srgb' : '', minFilter: LinearMipmapLinearFilter, needsUpdate: true }, more);
}
