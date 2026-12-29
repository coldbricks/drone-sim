// Boards for the headset: lettering on a canvas, hung up in the room like a thing. It is only painted again when something on it changed.
import { CanvasTexture, CustomBlending, LinearMipmapLinearFilter, Mesh, OneFactor, OneMinusSrcAlphaFactor, PlaneGeometry, ShaderMaterial, Vector3, Vector4 } from 'three';

const _a = new Vector3(), _b = new Vector3(), FONT = '"Cascadia Mono",Consolas,monospace';

export class Board extends Mesh {
  #key = null;

  /** w, h: pixels. wide: meters. */
  constructor(w, h, wide, order = 10) {
    const canvas = Object.assign(document.createElement('canvas'), { width: w, height: h }), map = new CanvasTexture(canvas);
    Object.assign(map, { minFilter: LinearMipmapLinearFilter, anisotropy: 8, premultiplyAlpha: true });
    super(new PlaneGeometry(wide, wide * h / w), new ShaderMaterial({
      uniforms: { map: { value: map }, fade: { value: 1 }, live: { value: null }, frame: { value: new Vector4() } }, transparent: true, depthWrite: false, blending: CustomBlending, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor, // the colors go onto the picture as they are, like on a page
      vertexShader: 'varying vec2 at; void main() { at = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: `varying vec2 at; uniform sampler2D map, live; uniform vec4 frame; uniform float fade;
        void main() { vec4 c = texture2D(map, at); vec2 p = (at - frame.xy) / max(frame.zw, vec2(1e-5)); if (frame.z > 0. && min(p.x, p.y) > 0. && max(p.x, p.y) < 1.) c += vec4(texture2D(live, p).rgb, 1.) * (1. - c.a); gl_FragColor = c * fade; }` }));
    Object.assign(this, { canvas, map, wide, high: wide * h / w, visible: false, renderOrder: order });
    this.pen = canvas.getContext('2d');
  }

  set fade(x) { this.material.uniforms.fade.value = x; if (x < 0.01) this.visible = false; }

  /** A picture that shows wherever nothing is written, or null. x, y, w, h: where, in pixels from the top left. */
  under(texture, x = 0, y = 0, w = 0, h = 0) { const { live, frame } = this.material.uniforms, { width, height } = this.canvas; live.value = texture; frame.value.set(x / width, 1 - (y + h) / height, texture ? w / width : 0, h / height); }

  /** key: what is on it, as text. paint(pen, w, h): writes it. */
  show(key, paint) {
    if (key === this.#key) return;
    this.#key = key;
    const { pen, canvas: { width: w, height: h } } = this;
    pen.setTransform(1, 0, 0, 1, 0, 0);
    pen.clearRect(0, 0, w, h);
    pen.textBaseline = 'middle';
    paint(pen, w, h);
    this.map.needsUpdate = true;
  }

  /** Where a ray hits it: { x, y } in pixels and how far that is, or null. from, way: in the room. */
  hit(from, way) {
    if (!this.visible) return null;
    const n = _a.set(0, 0, 1).applyQuaternion(this.quaternion), down = n.dot(way), t = down < -1e-3 ? _b.copy(this.position).sub(from).dot(n) / down : -1;
    if (t <= 0) return null;
    const p = _b.copy(way).multiplyScalar(t).add(from).sub(this.position).applyQuaternion(this.quaternion.clone().invert()), u = p.x / this.wide + 0.5, v = 0.5 - p.y / this.high;
    return u < 0 || u > 1 || v < 0 || v > 1 ? null : { x: u * this.canvas.width, y: v * this.canvas.height, far: t };
  }
}

/** One line, made smaller until it fits. at: 'left', 'center', 'right'. */
export function write(pen, text, x, y, size, color, { at = 'left', bold = true, wide = Infinity } = {}) {
  pen.textAlign = at;
  pen.fillStyle = color;
  const font = (px) => { pen.font = `${bold ? 700 : 400} ${px}px ${FONT}`; };
  font(size);
  const w = pen.measureText(text).width;
  if (w > wide) font(Math.max(10, size * wide / w));
  pen.fillText(text, x, y);
}

export function box(pen, x, y, w, h, r, fill, line, thick = 3) {
  pen.beginPath();
  pen.roundRect(x, y, w, h, r);
  if (fill) { pen.fillStyle = fill; pen.fill(); }
  if (line) { pen.strokeStyle = line; pen.lineWidth = thick; pen.stroke(); }
}
