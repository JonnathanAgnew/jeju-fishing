// Shared pieces of the side games' 3D sets: water you look into (colour by depth, haze, light net, god
// rays), basalt, swaying pixel plants, far land and textures that only these sets use.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { NOISE, SHAFTS } from '../art/glsl';
import { type Canvas, makeCanvas, rng } from '../art/sprites';
import { tex, U } from '../kit3d';

/** Sunlight net on the bottom, the same strength wherever you look (art/glsl's caustic() fades from its origin). Needs NOISE. */
export const NET = `
float net2(vec2 p, float t) {
  vec2 q = p + 0.55 * vec2(vnoise(p * 1.3 + t * 0.4), vnoise(p * 1.3 + vec2(7.0, 3.0) - t * 0.35));
  float a = abs(vnoise(q * 1.15 + vec2(t * 0.25, -t * 0.2)) - 0.5), b = abs(vnoise(q * 1.9 + vec2(11.0 - t * 0.3, t * 0.22)) - 0.5);
  return smoothstep(0.11, 0.0, a) * 0.75 + smoothstep(0.08, 0.0, b) * 0.5;
}`;
export const smooth = (x: number, a: number, b: number): number => { const k = Math.min(1, Math.max(0, (x - a) / (b - a))); return k * k * (3 - 2 * k); };
const f = (n: number) => n.toFixed(4);
const vec = (hex: number) => { const c = new THREE.Color(hex); return `vec3(${f(c.r)}, ${f(c.g)}, ${f(c.b)})`; };
const WORLD = 'varying vec3 vW; void main() { vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }';

export interface WetOpts {
  /** 0..1: how much a plant bends with the swell. */
  sway?: number;
  /** Tile the texture up tall columns by world height (texture repeats every this many units). */
  tall?: number;
  extra?: string;
  /** How much the water's colour soaks into the thing with depth (default 1). */
  soak?: number;
}

/** Water seen side on: surface at y = 0, colours by depth, everything behind z = 0 melting into it. */
export class SeaLook {
  readonly u = { uTime: { value: 0 }, uHaze: { value: 1 }, uBeams: { value: 1 } };
  private color: string;
  /** `stops`: [depth in units, colour]. `haze` is per unit of distance behind the game plane; `net` how deep the light net reaches. */
  constructor(stops: [number, number][], private haze: number, private net: number, private ray = 0xbdf5d8) {
    let c = `vec3 c = ${vec(stops[0][1])};`;
    for (let i = 1; i < stops.length; i++) c += `c = mix(c, ${vec(stops[i][1])}, smoothstep(${f(stops[i - 1][0])}, ${f(stops[i][0])}, d));`;
    this.color = `uniform float uTime, uHaze, uBeams; vec3 seaColor(vec2 w) { float d = max(0.0, -w.y); ${c} return c; }`;
  }
  tick(dt: number): void { this.u.uTime.value += dt; }

  /** Make a lit material belong to this water. */
  wet<M extends THREE.MeshStandardMaterial | THREE.MeshLambertMaterial>(mat: M, o: WetOpts = {}): M {
    const { sway = 0, tall = 0, soak = 1, extra = '' } = o;
    mat.fog = false;
    mat.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, this.u);
      sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>\nvarying vec3 vWet; uniform float uTime; ${tall ? 'varying float vDrop;' : ''}`)
        .replace('#include <begin_vertex>', `#include <begin_vertex>
          ${sway ? `float ph = instanceMatrix[3].x * 1.7 + instanceMatrix[3].y; transformed.x += (sin(uTime * 0.9 + ph - position.y * 0.55) * 0.09 + sin(uTime * 0.37 + ph) * 0.05) * position.y * ${f(sway)};` : ''}`)
        .replace('#include <project_vertex>', `#include <project_vertex>
          vec4 wet = vec4(transformed, 1.0);
          #ifdef USE_INSTANCING
            wet = instanceMatrix * wet;
          #endif
          vWet = (modelMatrix * wet).xyz;
          ${tall ? `vMapUv.y = vWet.y / ${f(tall)}; vDrop = (0.5 - position.y) * length(instanceMatrix[1].xyz);` : ''}`);
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vWet; ${tall ? 'varying float vDrop;' : ''} ${NOISE} ${NET} ${this.color}`)
        .replace('#include <dithering_fragment>', `
          float dep = max(0.0, -vWet.y);
          vec3 up = normalize(cross(dFdx(vWet), dFdy(vWet)));
          float net = net2(vWet.xz * 0.62 + vWet.y * 0.35, uTime * 0.6) * exp(-dep / ${f(this.net)}) * (0.22 + 0.78 * max(0.0, up.y)) * step(vWet.y, 0.0);
          vec3 cw = gl_FragColor.rgb * mix(vec3(1.0), vec3(0.66, 0.94, 1.0), smoothstep(0.0, 14.0, dep) * ${f(soak)});
          cw += (cw * 1.5 + vec3(0.02, 0.05, 0.045)) * net;
          ${extra}
          float haze = 1.0 - exp(min(0.0, vWet.z + 0.4) * ${f(this.haze)} * uHaze);
          gl_FragColor.rgb = mix(cw, seaColor(vWet.xy), haze * step(vWet.y, 0.05));`);
    };
    mat.customProgramCacheKey = () => `wet${sway}/${tall}/${extra}/${soak}/${this.haze}/${this.color.length}${this.color.slice(90, 160)}`;
    return mat;
  }

  /** The wall of open water behind everything, in dithered art-sized pixels, with faint shafts and a light net. */
  back(z: number, w: number, h: number, x = 0): THREE.Mesh {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.ShaderMaterial({
      uniforms: this.u, vertexShader: WORLD,
      fragmentShader: `varying vec3 vW; ${NOISE} ${NET} ${SHAFTS} ${this.color}
        void main() {
          float d = max(0.0, -vW.y) * 16.0, x = vW.x * 16.0;
          vec2 cell = floor(vW.xy * 9.0);
          vec3 c = seaColor(vec2(cell.x / 9.0, (cell.y + (hash21(cell) - 0.5) * 9.0) / 9.0));
          float net = net2(vec2(x, d) * 0.040, uTime * 0.6 + 20.0) * exp(-d / 110.0);
          c += c * net * 0.5 + ${vec(this.ray)} * shafts(x, d, uTime * 0.7) * exp(-d / 200.0) * uBeams * 0.22;
          gl_FragColor = vec4(c, 1.0);
        }`,
    }));
    m.position.set(x, -h / 2, z); m.renderOrder = -1;
    return m;
  }
  /** God rays: one additive sheet of slanting shafts standing at depth z. */
  rays(z: number, power: number, w: number, h: number, x = 0): THREE.Mesh {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { ...this.u, uP: { value: power }, uZ: { value: z } }, vertexShader: WORLD,
      fragmentShader: `uniform float uTime, uBeams, uP, uZ; varying vec3 vW; ${NOISE} ${SHAFTS}
        void main() {
          float d = max(0.0, -vW.y) * 16.0, x = vW.x * 16.0 + uZ * 23.0;
          float s = shafts(x, d, uTime * 0.7) * exp(-d / ${f(this.net * 15)}) * uBeams;
          gl_FragColor = vec4(${vec(this.ray)} * s * uP * smoothstep(0.0, 26.0, d), 1.0);
        }`,
    }));
    m.position.set(x, -h / 2 - 0.02, z); m.renderOrder = 4;
    return m;
  }
  /** The surface from below: a bright, wobbling ceiling with the sky breaking through. */
  ceiling(w: number, d: number, x = 0): THREE.Mesh {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d).rotateX(Math.PI / 2), new THREE.ShaderMaterial({
      uniforms: this.u, vertexShader: WORLD,
      fragmentShader: `varying vec3 vW; ${NOISE} ${NET} ${this.color}
        void main() {
          vec2 p = floor(vW.xz * 9.0) / 9.0;
          float a = vnoise(p * vec2(0.55, 1.2) + vec2(uTime * 0.3, uTime * 0.45)) * 0.6 + vnoise(p * vec2(1.6, 3.2) - uTime * 0.5) * 0.4;
          vec3 c = mix(seaColor(vec2(0.0)) * 0.85, vec3(0.66, 0.98, 0.90), smoothstep(0.42, 0.72, a));
          c += vec3(0.7, 0.9, 0.8) * smoothstep(0.70, 0.78, a);
          gl_FragColor = vec4(mix(c, seaColor(vec2(0.0)), 1.0 - exp(min(0.0, vW.z) * ${f(this.haze)})), 1.0);
        }`,
    }));
    m.position.set(x, -0.03, -d / 2);
    return m;
  }
}

export interface Column { x: number; z: number; top: number; bottom: number; r?: number; tint?: THREE.Color | number }
/** Hexagonal columns as one draw per material: [sides, caps]. A flat face looks at the viewer. */
export function basalt(spots: Column[], [side, cap]: THREE.Material[]): THREE.InstancedMesh {
  const mesh = new THREE.InstancedMesh(new THREE.CylinderGeometry(1, 1, 1, 6).rotateY(Math.PI / 6), [side, cap, cap], spots.length);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), k = new THREE.Vector3(), c = new THREE.Color();
  spots.forEach((s, i) => {
    const h = s.top - s.bottom, r = s.r ?? 0.8;
    mesh.setMatrixAt(i, m.compose(p.set(s.x, s.bottom + h / 2, s.z), q, k.set(r, h, r)));
    mesh.setColorAt(i, c.set(s.tint ?? 0xffffff));
  });
  mesh.castShadow = mesh.receiveShadow = true;
  return mesh;
}
/** Six column faces side by side: a lit edge, a shaded edge, cooling joints and pores. */
export const basaltSide = (): Canvas => makeCanvas(96, 96, (c) => {
  const r = rng(9);
  for (let k = 0; k < 6; k++) {
    const x = k * 16;
    c.fillStyle = '#6b6478'; c.fillRect(x, 0, 16, 96);
    for (let i = 0; i < 220; i++) { c.fillStyle = r() < 0.5 ? '#5a5268' : '#7d768a'; c.fillRect(x + Math.floor(r() * 15), Math.floor(r() * 96), 1 + Math.floor(r() * 2), 1); }
    c.fillStyle = '#9c94a6'; c.fillRect(x, 0, 1, 96); c.fillStyle = '#453e54'; c.fillRect(x + 14, 0, 1, 96); c.fillStyle = '#2c263a'; c.fillRect(x + 15, 0, 1, 96);
    for (let y = 9 + (k * 7) % 13; y < 90; y += 17 + (k * 5) % 9) { c.fillStyle = '#2f293c'; c.fillRect(x, y, 16, 1); c.fillStyle = '#8a8296'; c.fillRect(x + 1, y + 1, 13, 1); }
  }
});

export interface Plant { x: number; y: number; z: number; k: number; flip?: boolean }
/** GLSL for SeaLook.wet on tall columns: pink and green crust round the top, shade gathering down the face. */
export const CRUST = `
          vec2 cp = floor(vec2(vWet.x + vWet.z * 0.7, vWet.y) * 16.0) / 16.0;
          float cn = vnoise(cp * 3.1) * 0.65 + hash21(cp * 7.7) * 0.35;
          vec3 lit = vec3(dot(cw, vec3(0.34)));
          cw *= mix(1.25, 0.50, smoothstep(0.2, 7.0, vDrop));
          cw = mix(cw, lit * vec3(2.1, 0.88, 1.32), step(0.56 + vDrop * 0.16, cn) * 0.85);
          cw = mix(cw, lit * vec3(1.05, 1.75, 0.72), step(0.60 + vDrop * 0.30, vnoise(cp * 2.3 + 40.0)) * 0.8);`;

/** Upright pixel plants, one draw per kind. The material usually comes from SeaLook.wet with sway. */
export function plants(art: Canvas, spots: Plant[], mat: THREE.Material): THREE.InstancedMesh {
  const g = new THREE.PlaneGeometry(art.width * U, art.height * U, 1, 10).translate(0, (art.height * U) / 2, 0);
  const mesh = new THREE.InstancedMesh(g, mat, spots.length), m = new THREE.Matrix4();
  spots.forEach((s, i) => { m.makeScale(s.k * (s.flip ? -1 : 1), s.k, 1).setPosition(s.x, s.y - 0.08, s.z); mesh.setMatrixAt(i, m); });
  mesh.castShadow = true;
  return mesh;
}

/** A shoal of small fish as crossing pixel sprites far behind the play plane. */
export class Shoal extends THREE.InstancedMesh<THREE.PlaneGeometry, THREE.Material> {
  private m = new THREE.Matrix4();
  private off: [number, number, number][];
  private dir = 1;
  constructor(art: Canvas, n: number, mat: THREE.Material, private path: { x: number; y: number; z: number; rx: number; ry: number; secs: number }, spread: number, private size = 1) {
    super(new THREE.PlaneGeometry(art.width * U, art.height * U), mat, n);
    const r = rng(n * 7 + Math.round(path.x * 3));
    this.off = Array.from({ length: n }, () => [(r() - 0.5) * spread, (r() - 0.5) * spread * 0.5, (r() - 0.5) * 2]);
    this.frustumCulled = false;
  }
  tick(t: number): void {
    const p = this.path, a = (t / p.secs) * Math.PI * 2 + p.x;
    this.dir = Math.cos(a) > 0 ? 1 : -1;
    this.off.forEach(([x, y, z], i) => {
      const lag = a - x * 0.06 * this.dir;
      this.m.makeScale(this.size * this.dir, this.size, 1).setPosition(p.x + Math.sin(lag) * p.rx + x, p.y + Math.sin(lag * 2.3) * p.ry + y + Math.sin(t * 1.7 + i) * 0.08, p.z + z);
      this.setMatrixAt(i, this.m);
    });
    this.instanceMatrix.needsUpdate = true;
  }
}

/** Faceted far land: a ridge of height f(x), dark at the foot and light on the crest. */
export function ridge(h: (x: number) => number, w: number, d: number, x: number, z: number, low: number, high: number, top: number): THREE.Mesh {
  const geo = new THREE.PlaneGeometry(w, d, Math.round(w * 1.1), 14).rotateX(-Math.PI / 2).toNonIndexed(), p = geo.attributes.position as THREE.BufferAttribute;
  const col = new Float32Array(p.count * 3), a = new THREE.Color(low), b = new THREE.Color(high), c = new THREE.Color();
  for (let i = 0; i < p.count; i++) {
    const e = 1 - Math.pow(Math.abs(p.getZ(i)) / (d / 2), 2), y = h(p.getX(i)) * Math.max(0, e);
    p.setY(i, y - 0.3 + Math.sin(p.getX(i) * 2.1 + p.getZ(i) * 1.7) * 0.03 * y);
  }
  for (let i = 0; i < p.count; i++) c.copy(a).lerp(b, smooth(p.getY(i - (i % 3)) / top, 0.15, 0.85)).toArray(col, i * 3);
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3)); geo.computeVertexNormals();
  const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, flatShading: true }));
  m.position.set(x, 0, z);
  return m;
}

/** Fair-weather clouds as big soft pixel sprites that drift. */
export class Clouds extends THREE.Group {
  private v: number[] = [];
  constructor(spots: [x: number, y: number, speed: number][], z: number, private span: number, k = 0.36, tint = 0xf4f7fa) {
    super();
    const art = (w: number, h: number, seed: number) => makeCanvas(w, h, (ctx) => {
      const r = rng(seed), puffs = Array.from({ length: 7 }, (_, i) => ({ x: 8 + (i / 6) * (w - 16), y: h - 4 - Math.sin((i / 6) * Math.PI) * h * 0.4 * (0.6 + r() * 0.6), r: 4 + Math.sin((i / 6) * Math.PI) * h * 0.32 }));
      for (let y = 0; y < h - 1; y++) for (let x = 0; x < w; x++) {
        const hit = (dy: number) => puffs.some((q) => (x - q.x) ** 2 + (y + dy - q.y) ** 2 < q.r * q.r) || (y + dy > h - 4 && x > 5 && x < w - 5);
        if (hit(0)) { ctx.fillStyle = !hit(-3) ? '#ffffff' : y > h - 5 ? '#c2dbea' : y > h * 0.62 ? '#dcebf3' : '#f2f8fb'; ctx.fillRect(x, y, 1, 1); }
      }
    });
    const maps = [art(60, 20, 3), art(44, 15, 9), art(84, 22, 21)].map((c) => { const t = tex(c); t.generateMipmaps = false; t.minFilter = THREE.NearestFilter; return t; });
    spots.forEach(([x, y, v], i) => {
      const img = maps[i % 3].image as Canvas;
      const m = new THREE.Mesh(new THREE.PlaneGeometry(img.width * k, img.height * k), new THREE.MeshBasicMaterial({ map: maps[i % 3], alphaTest: 0.5, fog: false, color: tint }));
      m.position.set(x, y, z); this.add(m); this.v.push(v);
    });
  }
  tick(dt: number): void { this.children.forEach((m, i) => { m.position.x -= this.v[i] * dt; if (m.position.x < -this.span) m.position.x = this.span; }); }
}

/** Draws nothing itself but throws a shadow: stands in for a Phaser sprite's body. */
export const shadowOnly = (): THREE.MeshBasicMaterial => new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false, side: THREE.DoubleSide });

/** Many plain coloured boxes in one draw. */
export class Boxes {
  private m: THREE.Matrix4[] = [];
  private c: THREE.Color[] = [];
  add(x: number, y: number, z: number, w: number, h: number, d: number, color: number, rot: [number, number, number] = [0, 0, 0], power = 1): this {
    this.m.push(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot)), new THREE.Vector3(w, h, d)));
    this.c.push(new THREE.Color(color).multiplyScalar(power));
    return this;
  }
  mesh(mat: THREE.Material = new THREE.MeshStandardMaterial({ roughness: 0.85 }), geo: THREE.BufferGeometry = new THREE.BoxGeometry(1, 1, 1)): THREE.InstancedMesh {
    const o = new THREE.InstancedMesh(geo, mat, this.m.length);
    this.m.forEach((m, i) => { o.setMatrixAt(i, m); o.setColorAt(i, this.c[i]); });
    o.castShadow = o.receiveShadow = true;
    return o;
  }
}
/** Move a geometry into place, for merging. */
export const put = (g: THREE.BufferGeometry, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0): THREE.BufferGeometry => g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(1, 1, 1)));
export const merged = (list: THREE.BufferGeometry[]): THREE.BufferGeometry => mergeGeometries(list.map((g) => (g.index ? g.toNonIndexed() : g)))!;
