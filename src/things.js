// Everything that is not Google's: the Albany map from osm_power, Dave's own models, the sky, and the drone itself.
import { BackSide, BoxGeometry, BufferAttribute, CapsuleGeometry, CylinderGeometry, DirectionalLight, FogExp2, Group, Mesh, MeshBasicMaterial, MeshStandardMaterial,
  RingGeometry, ShaderMaterial, SphereGeometry, Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshBVH } from 'three-mesh-bvh';
import { AIR_PARS } from './air.js';
import { DEVELOP } from './light.js';
import { plain } from './world.js';
import grid from './geoid_albany.json';

const loader = new GLTFLoader();
const LINEAR = Uint16Array.from({ length: 256 }, (_, i) => { const c = i / 255; return Math.round(65535 * (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)); });

/** Dave's Albany map (osm_power\build_scope.py): towers, trains, traffic, lights, beams, moved onto Google's ground. */
export class Scope {
  static FILES = ['3D steel', '3D trains', '3D Selkirk Yard', '3D traffic', '3D lights', '3D airplanes and radio beams'];
  static AT = { lat: 42.7492, lon: -73.8019 };
  group = new Group();
  loaded = false;

  constructor(world) {
    this.world = world;
    this.group.matrixAutoUpdate = false;
    this.group.visible = false;
    world.geo.add(this.group);
  }

  async show(on) {
    this.group.visible = on;
    if (!on || this.loaded) return;
    this.loaded = true;
    this.world.frame(Scope.AT.lat, Scope.AT.lon, 0, 0, this.group.matrix);
    this.group.updateMatrixWorld(true);
    await Promise.all(Scope.FILES.map(async (name) => {
      const { scene } = await loader.loadAsync(`scope/${encodeURIComponent(name)}.glb`), meshes = [];
      scene.traverse((m) => m.isMesh && meshes.push(m));
      await Promise.all(meshes.map((m) => this.#place(m, name)));
    }));
  }

  async #place(m, name) {
    const solid = name === '3D steel', g = m.geometry, position = Float32Array.from(plain(g.attributes.position)), index = g.index ? Uint32Array.from(g.index.array) : null;
    const done = await this.world.work({ position, index: solid ? index : null, bend: { ...Scope.AT, grid }, tree: solid ? undefined : false }, [position.buffer, ...(solid && index ? [index.buffer] : [])]);
    g.setAttribute('position', new BufferAttribute(done.position, 3));
    const c = g.attributes.color;
    if (c?.array instanceof Uint8Array && c.itemSize === 4) { // written for Google Earth, which shows them without a gamma step
      const out = new Uint16Array(c.array.length);
      for (let i = 0; i < out.length; i++) out[i] = i % 4 === 3 ? c.array[i] * 257 : LINEAR[c.array[i]];
      g.setAttribute('color', new BufferAttribute(out, 4, true));
    }
    g.computeBoundingSphere();
    const mesh = new Mesh(g, m.material);
    mesh.material.fog = true;
    if (mesh.material.transparent) mesh.material.depthWrite = false;
    if (mesh.material.transparent && name.includes('beams')) mesh.material.opacity *= 0.3; // from the ground they would bar the whole sky
    this.group.add(mesh);
    mesh.updateMatrixWorld(true);
    if (solid) this.world.addSolid(mesh, MeshBVH.deserialize({ ...done.tree, index: null }, g, { setIndex: false }), false);
  }
}

/** Dave's own .glb files, standing where he put them. */
export class Models {
  group = new Group();
  list = [];
  lost = [];
  #run = 0;

  constructor(world) { this.world = world; world.geo.add(this.group); }

  clear() {
    this.#run++;
    this.group.traverse((m) => { if (m.isMesh) { this.world.solids.delete(m); m.geometry.dispose(); } });
    this.group.clear();
    this.list = [];
    this.lost = [];
  }

  async set(all) {
    this.clear();
    const run = this.#run, missing = [];
    for (const m of all) { try { await this.add(m, run); } catch { missing.push(m.file); if (run === this.#run) this.lost.push(m); } }
    return missing;
  }

  /** m: file, lat, lon, h, turn (degrees), scale. New files get a size that makes sense: the longest side shown in meters. */
  async add(m, run = this.#run) {
    const { scene } = await loader.loadAsync(`models/${encodeURIComponent(m.file)}`);
    if (run !== this.#run) return null;
    const holder = new Group(), item = { ...m, holder, scene };
    holder.matrixAutoUpdate = false;
    holder.add(scene);
    scene.updateMatrixWorld(true);
    scene.traverse((x) => {
      if (!x.isMesh) return;
      x.geometry.computeBoundingSphere();
      for (const m of [x.material].flat()) this.world.light.dress(m);
      this.world.addSolid(x, null, true); // its search tree is built the first time the drone comes close
    });
    this.group.add(holder);
    this.list.push(item);
    this.place(item);
    return item;
  }

  place(item) {
    this.world.frame(item.lat, item.lon, item.h, item.turn ?? 0, item.holder.matrix);
    item.scene.scale.setScalar(item.scale ?? 1);
    item.holder.updateMatrixWorld(true);
    item.scene.traverse((x) => { const s = this.world.solids.get(x); if (s) s.inverse = null; });
  }

  remove(item) {
    item.scene.traverse((x) => this.world.solids.delete(x));
    this.group.remove(item.holder);
    this.list = this.list.filter((x) => x !== item);
  }

  /** For saving. What could not be loaded today stays in the area. */
  get plain() { return [...this.list.map(({ holder, scene, ...m }) => m), ...this.lost]; }
}

/** The sky as the air makes it, the sun in it, the stars at night, and the same light for everything that is not Google's. */
export class Sky {
  constructor(scene, air) {
    this.scene = scene;
    this.air = air;
    this.dome = new Mesh(new SphereGeometry(1, 32, 16), new ShaderMaterial({
      side: BackSide, depthWrite: false, depthTest: false, uniforms: air.uniforms,
      vertexShader: 'varying vec3 d;void main(){d=position;gl_Position=projectionMatrix*vec4(mat3(modelViewMatrix)*position*10.,1.);}',
      fragmentShader: `varying vec3 d;uniform vec3 sunLight;${AIR_PARS}${DEVELOP}
        float h(vec3 p){p=fract(p*.3183099+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
        void main(){
          vec3 n=normalize(d),c=airColor(n);
          float a=degrees(2.*asin(min(1.,length(n-airSun)*.5)));
          vec3 glow=mix(sunLight,vec3(dot(sunLight,vec3(.3,.6,.1))),.55); // light that went through a little less air than the sun itself
          c+=(sunLight*smoothstep(.29,.25,a)*40.+glow*(.5*exp(-a*1.5)+.022*exp(-a*.3)))*smoothstep(-.012,.004,n.y);
          if(airNight>0.){vec3 g=n*260.,i=floor(g);float s=h(i),r=length(fract(g)-.5);c+=airNight*step(.9965,s)*smoothstep(.32,.05,r)*smoothstep(.02,.3,n.y)*vec3(.8,.88,1.)*fract(s*913.);}
          c=develop(c);
          float e=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))-.5; // a trace of grain, so the smooth sky shows no steps
          gl_FragColor=vec4(c,1.);
          #include <colorspace_fragment>
          gl_FragColor.rgb+=e/255.;
        }`,
    }));
    this.dome.frustumCulled = false;
    this.dome.renderOrder = -10;
    this.sun = new DirectionalLight(0xffffff, 1);
    scene.fog = new FogExp2(0, 0);
    scene.add(this.dome, this.sun, this.sun.target);
  }

  /** After the sun moved. */
  follow(expose = 1) {
    const { air, sun, scene } = this, l = air.uniforms.sunLight.value;
    sun.position.copy(air.uniforms.airSun.value);
    sun.color.setRGB(l.x, l.y, l.z);
    sun.intensity = scene.environmentIntensity = expose;
    scene.environment = air.reflections.texture;
    scene.fog.color.setRGB(...air.horizon);
    scene.fog.density = 0.00004;
  }
}

/** A Mini 4 Pro in its real size (298 x 373 x 101 mm with propellers), seen from behind or from the ground. */
export class Body extends Group {
  props = [];

  constructor(light) {
    super();
    const gray = new MeshStandardMaterial({ color: 0xb9bec4, roughness: 0.55 }), dark = new MeshStandardMaterial({ color: 0x23272c, roughness: 0.4 });
    light.dress(gray);
    light.dress(dark);
    const blur = new MeshBasicMaterial({ color: 0x9aa3ad, transparent: true, opacity: 0.28, side: 2, depthWrite: false }), tilt = this.tilt = new Group();
    const put = (geometry, material, x, y, z, turn) => { const m = new Mesh(geometry, material); m.position.set(x, y, z); if (turn) m.rotation.set(...turn); tilt.add(m); return m; };
    put(new CapsuleGeometry(0.036, 0.09, 6, 14), gray, 0, 0, 0, [Math.PI / 2, 0, 0]).scale.set(1.15, 1, 0.8);
    put(new BoxGeometry(0.052, 0.018, 0.1), dark, 0, 0.026, 0.01);
    this.eye = put(new SphereGeometry(0.017, 14, 10), dark, 0, -0.012, -0.088);
    for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
      put(new BoxGeometry(0.018, 0.014, 0.11), gray, x * 0.06, 0.004, z * 0.062, [0, x * z * 0.9, 0]);
      put(new CylinderGeometry(0.013, 0.013, 0.03, 14), dark, x * 0.105, 0.016, z * 0.09);
      put(new CylinderGeometry(0.006, 0.004, 0.04, 8), gray, x * 0.105, -0.018, z * 0.09);
      const p = put(new RingGeometry(0.012, 0.076, 28), blur, x * 0.105, 0.034, z * 0.09, [-Math.PI / 2, 0, 0]);
      const blade = new Mesh(new BoxGeometry(0.15, 0.012, 0.002), dark);
      p.add(blade);
      this.props.push(blade);
    }
    this.lamp = put(new SphereGeometry(0.006, 8, 6), new MeshBasicMaterial({ color: 0x4dff88 }), 0, 0.004, 0.082);
    this.add(tilt);
  }

  follow(drone, t) {
    this.position.copy(drone.pos);
    this.rotation.set(0, -drone.yaw, 0);
    const c = drone.crashed;
    if (c && !c.down) this.tilt.rotation.set(c.t * 9, 0, c.t * 7);
    else this.tilt.rotation.set(-drone.lean.pitch, 0, -drone.lean.roll);
    this.eye.rotation.x = drone.gimbal * Math.PI / 180;
    if (!drone.landed && !c) for (const [i, b] of this.props.entries()) b.rotation.z = t * (i % 3 ? 47 : -47);
    this.lamp.visible = t % 1 < 0.5;
  }
}
export { Vector3 };
