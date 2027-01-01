// There is a mesh for every kind of furniture, car and street sign, and most of the time nobody needs most of them: then there is nothing in them. Handing one of those to the graphics card still takes as long as handing over a full one,
// and with two eyes that was more than half of all draws. So they are left out.

/** From now on this renderer leaves out what has nothing in it. Not the first few times, though: then the program for it is ready, and the card has its shape, before something breaks and needs both at once. */
export function sparing(renderer, first = 3) {
  const draw = renderer.renderBufferDirect, met = new WeakMap(); // met: mesh -> material -> how often it was drawn empty
  renderer.renderBufferDirect = (camera, scene, geometry, material, object, group) => {
    if ((object.isInstancedMesh ? object.count : geometry.isInstancedBufferGeometry ? geometry.instanceCount : 1) === 0 || geometry.drawRange.count === 0) {
      let m = met.get(object);
      if (!m) met.set(object, m = new WeakMap());
      const k = m.get(material) ?? 0;
      if (k >= first) return;
      m.set(material, k + 1);
    }
    draw(camera, scene, geometry, material, object, group);
  };
  return renderer;
}

/** What is drawn of a list of things, l.n of them: its mesh is only in the picture when there are any, so nobody has to sort it or work out where it is. The first few times it is there anyway, see above. */
export function shown(l) { const on = l.n > 0 || (l.idle = (l.idle ?? 0) + 1) < 6; for (const m of l.meshes ?? []) m.visible = on; }
