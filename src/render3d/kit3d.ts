// Shared 3D building blocks for the HD-2D dioramas (the game's backdrops and demo.html). Scale: 16 art pixels = 1 world unit. Water sits at y = 0.
import * as THREE from 'three';
import { PAPERS } from '../config/quietData';
import { Reflector } from 'three/examples/jsm/objects/Reflector.js';
import { DARKWOOD, signboard, WOOD } from './art/backdrops';
import { NOISE } from './art/glsl';
import { FLAG_DENSITY, FLAG_FPS, FLAG_FRAMES, FLAG_SHEET, FLAG_STILL } from '../ui/boat/flagArt';
import { type BoatArt, type Canvas, glow, lantern, makeCanvas, planks, puff, rng, speckle } from './art/sprites';

export const U = 1 / 16;

export function tex(c: Canvas, opts: { smooth?: boolean; repeat?: [number, number] } = {}): THREE.CanvasTexture {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.magFilter = opts.smooth ? THREE.LinearFilter : THREE.NearestFilter;
  t.minFilter = opts.smooth ? THREE.LinearFilter : THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = !opts.smooth;
  if (opts.repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(...opts.repeat); }
  return t;
}
/** Clear pixel sprite texture: no mipmaps, so alpha edges stay hard. */
export function pixTex(c: Canvas): THREE.CanvasTexture {
  const t = tex(c); t.generateMipmaps = false; t.minFilter = THREE.NearestFilter; return t;
}

export const wood = (rep: [number, number] = [1, 1]) => new THREE.MeshStandardMaterial({ map: tex(planks(WOOD, 64, 64, 8, 5), { repeat: rep }), roughness: 0.85 });
export const darkWood = (rep: [number, number] = [1, 1]) => new THREE.MeshStandardMaterial({ map: tex(planks(DARKWOOD, 64, 64, 8, 6), { repeat: rep }), roughness: 0.9 });
export const flat = (color: number, rough = 0.8) => new THREE.MeshStandardMaterial({ color, roughness: rough });
export const lit = (color: number, power: number) => new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(power) });

export function box(w: number, h: number, d: number, mat: THREE.Material | THREE.Material[], x: number, y: number, z: number): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z); m.castShadow = m.receiveShadow = true;
  return m;
}

/** Sun or moon light catching the edge of every Billboard. The stage loads it from the set being drawn. */
export const RIM = { uRimColor: { value: new THREE.Color(0, 0, 0) }, uRimDir: { value: new THREE.Vector2(0.7, 0.7) } };
/** Choose a set's rim light (lightRig does it for you). `dir` points toward the light on screen, +y up. */
export function setRim(scene: THREE.Scene, color: number, power: number, dir: [number, number] = [0.7, 0.7]): void { scene.userData.rim = { color, power, dir }; }
export function loadRim(scene: THREE.Scene): void {
  const r = scene.userData.rim as RigPreset['rim'] | undefined;
  RIM.uRimColor.value.set(r?.color ?? 0).multiplyScalar(r?.power ?? 0);
  if (r) RIM.uRimDir.value.set(...r.dir).normalize();
}
/** Give a sprite material (with an alpha-tested `map`) the shared rim light. */
export function rimLit<M extends THREE.MeshLambertMaterial | THREE.MeshStandardMaterial>(mat: M): M {
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, RIM);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform vec3 uRimColor; uniform vec2 uRimDir;')
      .replace('#include <opaque_fragment>', `
        vec2 rimAt = vMapUv + uRimDir * 1.1 / vec2(textureSize(map, 0));
        float rimOut = any(greaterThan(abs(rimAt - 0.5), vec2(0.5))) ? 1.0 : step(texture2D(map, rimAt).a, 0.5);
        outgoingLight += uRimColor * rimOut * (0.22 + diffuseColor.rgb);
        #include <opaque_fragment>`);
  };
  mat.customProgramCacheKey = () => 'rim';
  return mat;
}

/** Upright pixel sprite standing on its base; turns only around Y to face the camera. */
export class Billboard extends THREE.Mesh<THREE.PlaneGeometry, THREE.MeshLambertMaterial> {
  private frames = new Map<string, THREE.Texture>();
  constructor(first: Canvas, x: number, y: number, z: number, selfLit = 0.4, scale = 1) {
    const g = new THREE.PlaneGeometry(first.width * U * scale, first.height * U * scale);
    g.translate(0, (first.height * U * scale) / 2, 0);
    const map = pixTex(first);
    super(g, rimLit(new THREE.MeshLambertMaterial({ map, alphaTest: 0.5, side: THREE.DoubleSide, emissive: 0xffffff, emissiveMap: map, emissiveIntensity: selfLit })));
    this.position.set(x, y, z);
    this.castShadow = true;
  }
  add2(name: string, c: Canvas): this { this.frames.set(name, pixTex(c)); return this; }
  frame(name: string): void {
    const t = this.frames.get(name);
    if (t && this.material.map !== t) { this.material.map = t; this.material.emissiveMap = t; }
  }
}

/** Turn side-view pixel art into solid voxels, with a thickness for each pixel. */
export function voxels(c: Canvas, thick: (x: number, y: number) => number, originX: number, originY: number): THREE.InstancedMesh {
  const d = c.getContext('2d')!.getImageData(0, 0, c.width, c.height).data;
  const solid = (x: number, y: number) => y >= 0 && y < c.height && d[(y * c.width + x) * 4 + 3] > 100;
  const cells: [number, number, number][] = [];
  for (let y = 0; y < c.height; y++) for (let x = 0; x < c.width; x++) if (d[(y * c.width + x) * 4 + 3] > 100) {
    // The art's dark top outline would read as a black deck from above, so the top row takes the color under it.
    const cap = !solid(x, y - 1) && solid(x, y + 1);
    cells.push([x, y, ((cap ? y + 1 : y) * c.width + x) * 4]);
  }
  const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(U, U, U), new THREE.MeshStandardMaterial({ roughness: 0.75 }), cells.length);
  const m = new THREE.Matrix4(), col = new THREE.Color();
  cells.forEach(([x, y, i], n) => {
    m.makeScale(1, 1, Math.max(1, thick(x, y)));
    m.setPosition((x - originX + 0.5) * U, (originY - y - 0.5) * U, 0);
    mesh.setMatrixAt(n, m);
    mesh.setColorAt(n, col.setRGB(d[i] / 255, d[i + 1] / 255, d[i + 2] / 255, THREE.SRGBColorSpace));
  });
  mesh.castShadow = mesh.receiveShadow = true;
  return mesh;
}

/** A side-view boat built up into a solid hull: full beam amidships, tapered at both ends. Waterline at y = 0. */
export function boatHull(b: BoatArt): THREE.InstancedMesh {
  const beam = Math.min(30, 12 + b.w * 0.18);
  const hull = voxels(b.canvas, (x, y) => {
    const u = Math.abs((x + 0.5) / b.w - 0.46) * 2;
    const low = y > b.waterRow - 9;
    const w = beam * Math.sqrt(Math.max(0.03, 1 - Math.pow(u, 2.6)));
    return low ? w * (y > b.waterRow ? 0.75 : 1) : Math.min(w * 0.62, 12);
  }, b.w / 2, b.waterRow);
  hull.name = b.look ?? '';
  if (b.flag) hull.add(waving(b.flag));
  return hull;
}

/** Seconds of wind so far, for every flag in the set being drawn. The stage moves it, and holds it still for reduced motion. */
export const WIND = { t: FLAG_STILL / FLAG_FPS };
/** A flag on its pole, standing on (x, y) of the boat's own pixels. */
function waving(f: NonNullable<BoatArt['flag']>): THREE.Mesh {
  const { w, h, pole } = FLAG_SHEET, k = U / FLAG_DENSITY;
  const map = pixTex(makeCanvas(w * FLAG_FRAMES, h, (ctx) => f.frames.forEach((c, i) => ctx.drawImage(c, i * w, 0))));
  map.name = f.name; map.repeat.set(1 / FLAG_FRAMES, 1);
  const g = new THREE.PlaneGeometry(w * k, h * k); g.translate((w / 2 - pole) * k, (h / 2) * k, 0);
  const flag = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ map, alphaTest: 0.5, side: THREE.DoubleSide, emissive: 0xffffff, emissiveMap: map, emissiveIntensity: 0.3 }));
  flag.position.set(f.x * U, -f.y * U, f.roof ? 0 : 0.3); // clear of whatever is stowed at the stern
  flag.castShadow = true;
  flag.onBeforeRender = () => { map.offset.x = (Math.floor(WIND.t * FLAG_FPS) % FLAG_FRAMES) / FLAG_FRAMES; };
  return flag;
}

/** Jeju's hexagonal basalt columns. */
export function columns(spots: { x: number; z: number; top: number; bottom: number; r?: number; tint?: number }[]): THREE.InstancedMesh {
  const side = new THREE.MeshStandardMaterial({ map: tex(speckle(['#6a6276', '#544c60', '#7e768a', '#40394c'], 32, 9, 0.4)), roughness: 0.95 });
  const mesh = new THREE.InstancedMesh(new THREE.CylinderGeometry(1, 1, 1, 6), side, spots.length);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), c = new THREE.Color();
  spots.forEach((s, i) => {
    const h = s.top - s.bottom, r = s.r ?? 0.62;
    m.compose(new THREE.Vector3(s.x, s.bottom + h / 2, s.z), q, new THREE.Vector3(r, h, r));
    mesh.setMatrixAt(i, m);
    mesh.setColorAt(i, c.set(s.tint ?? 0xffffff).multiplyScalar(0.86 + ((i * 37) % 29) / 100));
  });
  mesh.castShadow = mesh.receiveShadow = true;
  return mesh;
}
/** Fill a region with a hex grid of column spots. */
export function hexGrid(x0: number, x1: number, z0: number, z1: number, f: (x: number, z: number) => { top: number; bottom: number; tint?: number } | null, r = 0.62): Parameters<typeof columns>[0] {
  const out: Parameters<typeof columns>[0] = [];
  const dx = r * Math.sqrt(3), dz = r * 1.5;
  for (let j = 0, z = z0; z <= z1; z += dz, j++) for (let x = x0 + (j % 2 ? dx / 2 : 0); x <= x1; x += dx) { const s = f(x, z); if (s) out.push({ x, z, r: r * 0.985, ...s }); }
  return out;
}

/** Heightfield ground with a tiled pixel texture. */
export function ground(w: number, d: number, cx: number, cz: number, height: (x: number, z: number) => number, c: Canvas, seg = 1.5): THREE.Mesh {
  const g = new THREE.PlaneGeometry(w, d, Math.round(w * seg), Math.round(d * seg)).rotateX(-Math.PI / 2);
  const p = g.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) p.setY(i, height(p.getX(i) + cx, p.getZ(i) + cz));
  g.computeVertexNormals();
  const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map: tex(c, { repeat: [w / 4, d / 4] }), roughness: 1 }));
  m.position.set(cx, 0, cz); m.receiveShadow = true; m.castShadow = true;
  return m;
}

/** A deck of separate planks, each a little different. Runs along x; boards lie across z. */
export function deck(x0: number, x1: number, z0: number, z1: number, y: number, seed = 1): THREE.Group {
  const g = new THREE.Group(), r = rng(seed), bw = 0.62;
  const n = Math.floor((x1 - x0) / bw);
  const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(bw * 0.92, 0.16, 1), new THREE.MeshStandardMaterial({ map: tex(planks(WOOD, 32, 64, 32, seed)), roughness: 0.85 }), n);
  const m = new THREE.Matrix4(), c = new THREE.Color(), q = new THREE.Quaternion(), e = new THREE.Euler();
  for (let i = 0; i < n; i++) {
    const over = r() * 0.22;
    q.setFromEuler(e.set(0, (r() - 0.5) * 0.02, (r() - 0.5) * 0.03));
    m.compose(new THREE.Vector3(x0 + (i + 0.5) * bw, y - 0.08 + (r() - 0.5) * 0.035, (z0 + z1) / 2 + (r() - 0.5) * 0.1), q, new THREE.Vector3(1, 1, z1 - z0 + over));
    mesh.setMatrixAt(i, m); mesh.setColorAt(i, c.setHSL(0.07 + r() * 0.02, 0.15, 0.72 + r() * 0.28));
  }
  mesh.castShadow = mesh.receiveShadow = true;
  g.add(mesh);
  const beam = darkWood([4, 0.2]);
  for (const z of [z0 + 0.3, z1 - 0.3]) g.add(box(x1 - x0, 0.28, 0.22, beam, (x0 + x1) / 2, y - 0.3, z));
  return g;
}

export function piling(x: number, z: number, top: number, bottom = -2.4): THREE.Group {
  const g = new THREE.Group();
  const p = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.24, top - bottom, 8), darkWood([1, 2]));
  p.position.set(x, (top + bottom) / 2, z); p.castShadow = p.receiveShadow = true;
  const rope = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.26, 0.22, 8), flat(0xd8b878));
  rope.position.set(x, top - 0.35, z);
  g.add(p, rope);
  return g;
}

let glowTex: THREE.Texture | null = null;
export function halo(color: number, size: number, alpha: number): THREE.Sprite {
  glowTex ??= tex(glow(128, 2.4), { smooth: true });
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color, opacity: alpha, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  s.scale.setScalar(size);
  return s;
}

/** A hanging paper lantern: solid glowing body, halo, and optionally a real light. */
export class Lantern extends THREE.Group {
  readonly light: THREE.PointLight | null = null;
  private body: THREE.Group;
  private power: number;
  constructor(x: number, y: number, z: number, power = 0, reach = 11) {
    super();
    this.position.set(x, y, z);
    this.body = new THREE.Group();
    const c = lantern();
    const paper = voxels(c, (px, py) => (py < 2 || py > 10 ? 4 : 10 - Math.abs(px - 4.5) * 0.9), 5, 0);
    paper.material = new THREE.MeshBasicMaterial();
    // Push the paper past 1.0 so the bloom picks it up.
    const col = new THREE.Color();
    for (let i = 0; i < paper.count; i++) { paper.getColorAt(i, col); paper.setColorAt(i, col.multiplyScalar(col.r > 0.5 ? 2.1 : 0.8)); }
    paper.castShadow = false;
    const h = halo(0xff9a3a, 2.6, 0.38); h.position.y = -0.42;
    this.body.add(paper, h);
    this.add(this.body);
    this.power = power;
    if (power) { this.light = new THREE.PointLight(0xff9c48, power, reach, 1.7); this.light.position.y = -0.55; this.body.add(this.light); }
  }
  /** Turn its glow up or down without touching the light count, which would rebuild every shader. */
  dim(k: number): void {
    const [paper, glow] = this.body.children as [THREE.InstancedMesh, THREE.Sprite];
    (paper.material as THREE.MeshBasicMaterial).color.setScalar(0.22 + 0.78 * k); glow.material.opacity = 0.38 * k;
    this.light?.color.set(0xff9c48).multiplyScalar(k);
  }
  tick(t: number, i: number): void {
    this.body.rotation.z = Math.sin(t * 1.3 + i) * 0.1;
    if (this.light) this.light.intensity = this.power * (0.94 + Math.sin(t * 9 + i * 4) * 0.03 + Math.sin(t * 23 + i) * 0.03);
  }
}

const PAPER_GEO = new THREE.SphereGeometry(0.34, 12, 8).scale(1, 0.92, 1);
/** Round paper lanterns on a line of their own, for looks: they glow and light nothing. */
export class PaperString extends THREE.Group {
  private hung: THREE.Group[] = [];
  constructor(a: THREE.Vector3, b: THREE.Vector3, count: number, sag: number, scale = 1) {
    super();
    const w = wire(a, b, sag);
    this.add(w.mesh);
    for (let i = 0; i < count; i++) {
      const g = new THREE.Group(), color = PAPERS[i % PAPERS.length], glow = halo(color, 1.7, 0.3);
      const paper = new THREE.Mesh(PAPER_GEO, new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(1.25) })), cap = box(0.2, 0.07, 0.2, flat(0x3a2424), 0, -0.06, 0), foot = box(0.2, 0.07, 0.2, flat(0x3a2424), 0, -0.72, 0);
      const ribs = [-0.27, -0.39, -0.51].map((y) => { const r = new THREE.Mesh(new THREE.TorusGeometry(y === -0.39 ? 0.345 : 0.325, 0.012, 4, 18).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(0.72) })); r.position.y = y; return r; });
      paper.position.y = glow.position.y = -0.39;
      g.add(paper, cap, foot, ...ribs, glow);
      g.position.copy(w.at((i + 0.5) / count)); g.scale.setScalar(scale);
      this.hung.push(g); this.add(g);
    }
  }
  tick(t: number): void { this.hung.forEach((g, i) => { g.rotation.z = Math.sin(t * 1.4 + i * 1.7) * 0.09; }); }
}

export function wire(a: THREE.Vector3, b: THREE.Vector3, sag: number): { mesh: THREE.Mesh; at(u: number): THREE.Vector3 } {
  const at = (u: number) => a.clone().lerp(b, u).add(new THREE.Vector3(0, -Math.sin(Math.PI * u) * sag, 0));
  const curve = new THREE.CatmullRomCurve3(Array.from({ length: 9 }, (_, i) => at(i / 8)));
  return { mesh: new THREE.Mesh(new THREE.TubeGeometry(curve, 24, 0.025, 4), new THREE.MeshBasicMaterial({ color: 0x1c1018 })), at };
}

/** The Beach Grill shack: walls with a real window opening, lit kitchen, thatched gable roof. Front faces +z. */
export function shack(): THREE.Group {
  const g = new THREE.Group();
  const wall = wood([2, 1]), dark = darkWood([1, 1]);
  const W = 8.4, H = 3.7, D = 4.6, z = D / 2;
  g.add(box(W, H, 0.22, wall, 0, H / 2, -z), box(0.22, H, D, wall, -W / 2, H / 2, 0), box(0.22, H, D, wall, W / 2, H / 2, 0));
  g.add(box(W, 1.35, 0.22, wall, 0, 0.675, z), box(W, 0.7, 0.22, wall, 0, H - 0.35, z));
  g.add(box(0.7, 1.7, 0.22, wall, -W / 2 + 0.35, 2.2, z), box(2.5, 1.7, 0.22, wall, W / 2 - 1.25, 2.2, z));
  // Kitchen glow, shelf and jars
  const inner = new THREE.Mesh(new THREE.PlaneGeometry(W - 0.4, 2.2), lit(0xff8a34, 0.75)); inner.position.set(0, 2.1, -z + 0.3); g.add(inner);
  g.add(box(5.2, 0.1, 0.5, dark, -1.1, 2.1, -z + 0.7));
  [0xe0402a, 0xf4f7fb, 0x7cc456, 0xf5d94a, 0x3fc6c0, 0xe86a8a].forEach((c, i) => g.add(box(0.36, 0.5, 0.36, flat(c), -3.3 + i * 0.85, 2.4, -z + 0.7)));
  g.add(box(5.8, 0.18, 1.0, wood([3, 0.4]), -0.9, 1.42, z + 0.35));
  for (let i = 0; i < 6; i++) { const n = box(0.8, 0.6, 0.04, flat(i % 2 ? 0xf0e8d4 : 0xd8432e), -3.2 + i * 0.87, 2.76, z + 0.16); n.rotation.x = -0.08; g.add(n); }
  // Door
  g.add(box(1.4, 2.7, 0.1, flat(0x3f8f8c), W / 2 - 1.25, 1.35, z + 0.12));
  const pane = new THREE.Mesh(new THREE.PlaneGeometry(0.8, 0.8), lit(0xffc070, 1.25)); pane.position.set(W / 2 - 1.25, 1.95, z + 0.19); g.add(pane);
  // Roof
  const straw = tex(makeCanvas(64, 64, (ctx) => {
    const r = rng(7);
    for (let y = 0; y < 64; y++) for (let x = 0; x < 64; x++) { const v = r() - (y % 11 > 8 ? 0.4 : 0); ctx.fillStyle = v < 0.1 ? '#6a4428' : v < 0.5 ? '#b07c3e' : v < 0.88 ? '#cfa050' : '#f0cc78'; ctx.fillRect(x, y, 1, 1 + (r() < 0.4 ? 1 : 0)); }
  }), { repeat: [2.6, 1] });
  const thatch = new THREE.MeshStandardMaterial({ map: straw, roughness: 1 });
  const slope = 3.75, pitch = 0.62;
  for (const s of [1, -1]) {
    for (let k = 0; k < 3; k++) { // three overlapping courses
      const len = slope - k * 1.05;
      const p = box(W + 1.7 - k * 0.16, 0.24, len, thatch, 0, 0, 0);
      p.position.set(0, H + 1.86 - Math.sin(pitch) * len / 2 + k * 0.13, s * (Math.cos(pitch) * len / 2));
      p.rotation.x = s * pitch; g.add(p);
    }
  }
  const ridge = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, W + 1.9, 7), flat(0x7a5030)); ridge.rotation.z = Math.PI / 2; ridge.position.y = H + 2.1; ridge.castShadow = true; g.add(ridge);
  for (const s of [-1, 1]) { const tri = new THREE.Shape([new THREE.Vector2(-z, 0), new THREE.Vector2(z, 0), new THREE.Vector2(0, 1.75)]); const m = new THREE.Mesh(new THREE.ShapeGeometry(tri), new THREE.MeshStandardMaterial({ color: 0x7a4e34, side: THREE.DoubleSide })); m.rotation.y = Math.PI / 2; m.position.set(s * W / 2, H, 0); g.add(m); }
  // Sign on the roof edge
  const s = signboard('BEACH GRILL', 1);
  const sm = pixTex(s);
  const board = new THREE.Mesh(new THREE.BoxGeometry(s.width * U * 1.35, s.height * U * 1.35, 0.14), [1, 1, 1, 1, 0, 1].map((e) => (e ? dark : new THREE.MeshStandardMaterial({ map: sm, emissiveMap: sm, emissive: 0xffffff, emissiveIntensity: 0.55 }))));
  board.position.set(-0.9, 3.55, z + 1.05); board.castShadow = true; g.add(board);
  const lamp = new THREE.PointLight(0xff9a40, 13, 10, 1.6); lamp.position.set(-0.9, 2.3, z + 0.7); g.add(lamp);
  return g;
}

export interface WaterOpts { w: number; d: number; x: number; z: number; deep: number; shallow: number; sun: THREE.Vector3; sunColor: number; alpha: number; posts?: [number, number, number][]; sky: number; /** How much of the sky the water gives back: 1 for open sea, less to keep a lagoon's own color. */ mirror?: number }
const MAX_POSTS = 24;

/** Reflective, translucent, pixel-rippled sea. */
export function makeWater(o: WaterOpts): Reflector {
  const posts = Array.from({ length: MAX_POSTS }, (_, i) => new THREE.Vector3(...(o.posts?.[i] ?? [0, 0, -1])));
  const water = new Reflector(new THREE.PlaneGeometry(o.w, o.d), {
    textureWidth: 768, textureHeight: 512, multisample: 0, clipBias: 0.003,
    shader: {
      name: 'DioramaWater',
      uniforms: {
        color: { value: null }, tDiffuse: { value: null }, textureMatrix: { value: null }, uTime: { value: 0 },
        uDeep: { value: new THREE.Color(o.deep) }, uShallow: { value: new THREE.Color(o.shallow) }, uSky: { value: new THREE.Color(o.sky) },
        uSun: { value: o.sun.clone().normalize() }, uSunColor: { value: new THREE.Color(o.sunColor) }, uAlpha: { value: o.alpha }, uMirror: { value: o.mirror ?? 1 }, uPosts: { value: posts },
      },
      vertexShader: `
        uniform mat4 textureMatrix; varying vec4 vProj; varying vec3 vW;
        void main() { vProj = textureMatrix * vec4(position, 1.0); vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
      fragmentShader: `
        uniform sampler2D tDiffuse; uniform float uTime; uniform vec3 uDeep, uShallow, uSky, uSun, uSunColor; uniform float uAlpha, uMirror; uniform vec3 uPosts[${MAX_POSTS}];
        varying vec4 vProj; varying vec3 vW;
        ${NOISE}
        float h(vec2 p) { return vnoise(p * vec2(0.55, 1.1) + vec2(uTime * 0.28, uTime * 0.5)) * 0.62 + vnoise(p * vec2(1.7, 3.1) - vec2(uTime * 0.55, -uTime * 0.35)) * 0.38; }
        void main() {
          vec2 p = (floor(vW.xz * 10.0) + 0.5) / 10.0;               // ripples step in art-sized pixels
          float e = 0.12, a = h(p);
          vec3 n = normalize(vec3((a - h(p + vec2(e, 0.0))) * 1.5, 1.0, (a - h(p + vec2(0.0, e))) * 1.9));
          vec3 v = normalize(cameraPosition - vW);
          float dist = length(cameraPosition - vW);
          float fres = 0.10 + 0.90 * pow(1.0 - max(dot(n, v), 0.0), 2.6);
          vec2 uv = vProj.xy / vProj.w + n.xz * vec2(0.055, 0.085);
          vec3 refl = texture2D(tDiffuse, clamp(uv, 0.001, 0.999)).rgb;
          vec3 body = mix(uDeep, uShallow, smoothstep(0.35, 0.8, a));
          vec3 c = mix(body, refl, clamp(fres * 1.25, 0.0, 0.92) * uMirror);
          float spec = pow(max(dot(reflect(-v, n), uSun), 0.0), 90.0);
          float cell = hash21(floor(vW.xz * 5.0) + floor(uTime * 3.0));
          c += uSunColor * spec * (0.12 + step(0.74, cell) * 2.4);
          c += uSky * smoothstep(0.74, 0.80, a) * 0.16;
          float foam = 0.0;
          for (int i = 0; i < ${MAX_POSTS}; i++) { if (uPosts[i].z < 0.0) break; float d = length(p - uPosts[i].xy) - uPosts[i].z; foam = max(foam, smoothstep(0.34, 0.06, abs(d - 0.12 - 0.10 * sin(uTime * 1.6 + float(i))))); }
          foam *= step(0.38, vnoise(p * 4.0 + uTime * 0.6));
          c = mix(c, vec3(1.0, 0.93, 0.88), foam * 0.75);
          c = mix(c, uSky, smoothstep(56.0, 130.0, dist));
          gl_FragColor = vec4(c, clamp(max(uAlpha + fres * 0.3, foam), 0.0, 1.0));
        }`,
    } as unknown as ConstructorParameters<typeof Reflector>[1] extends { shader?: infer S } ? S : never,
  });
  const mat = water.material as THREE.ShaderMaterial;
  mat.transparent = o.alpha < 1;
  water.rotation.x = -Math.PI / 2; water.position.set(o.x, 0, o.z);
  return water;
}
export const waterTime = (w: Reflector, t: number): void => { (w.material as THREE.ShaderMaterial).uniforms.uTime.value = t; };

/** Glowing embers / plankton drawn as square pixels. */
export class Embers extends THREE.Points<THREE.BufferGeometry, THREE.ShaderMaterial> {
  constructor(n: number, area: { x: [number, number]; y: [number, number]; z: [number, number] }, colors: number[], rise: number, size: number) {
    const r = rng(n + 3), g = new THREE.BufferGeometry();
    const pos = new Float32Array(n * 3), col = new Float32Array(n * 3), seed = new Float32Array(n);
    const c = new THREE.Color();
    for (let i = 0; i < n; i++) {
      pos.set([area.x[0] + r() * (area.x[1] - area.x[0]), r(), area.z[0] + r() * (area.z[1] - area.z[0])], i * 3);
      c.set(colors[Math.floor(r() * colors.length)]).multiplyScalar(2.6); col.set([c.r, c.g, c.b], i * 3); seed[i] = r();
    }
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setAttribute('seed', new THREE.BufferAttribute(seed, 1));
    super(g, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      uniforms: { uTime: { value: 0 }, uY: { value: new THREE.Vector2(...area.y) }, uRise: { value: rise }, uSize: { value: size }, uPx: { value: 1 } },
      vertexShader: `attribute vec3 color; attribute float seed; uniform float uTime, uRise, uSize, uPx; uniform vec2 uY; varying vec3 vC; varying float vA;
        void main() {
          float k = fract(position.y + uTime * uRise * (0.5 + seed));
          vec3 p = vec3(position.x + sin(uTime * 0.7 + seed * 40.0) * 0.7 + k * 1.2, mix(uY.x, uY.y, k), position.z + cos(uTime * 0.6 + seed * 70.0) * 0.6);
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          vC = color; vA = smoothstep(0.0, 0.12, k) * smoothstep(1.0, 0.55, k) * (0.55 + 0.45 * sin(uTime * 5.0 + seed * 90.0));
          gl_PointSize = max(1.5, uSize * (0.6 + seed * 0.8) * uPx / -mv.z); gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: 'varying vec3 vC; varying float vA; void main() { gl_FragColor = vec4(vC * vA, vA); }',
    }));
    this.frustumCulled = false;
  }
  tick(t: number, px: number): void { this.material.uniforms.uTime.value = t; this.material.uniforms.uPx.value = px; }
}

/** Pooled soft smoke, warm where it leaves the coals and cool as it climbs. */
export class Smoke extends THREE.Group {
  private pool: { s: THREE.Sprite; v: THREE.Vector3; life: number; max: number; a: number; size: number }[] = [];
  private next = 0;
  constructor(n = 46) {
    super();
    const maps = [puff(5), puff(11), puff(23)].map((c) => tex(c, { smooth: true }));
    for (let i = 0; i < n; i++) {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: maps[i % 3], transparent: true, depthWrite: false, opacity: 0, rotation: i * 1.7 }));
      s.visible = false; this.add(s);
      this.pool.push({ s, v: new THREE.Vector3(), life: 0, max: 1, a: 0, size: 1 });
    }
  }
  puff(x: number, y: number, z: number, a: number, size = 1): void {
    const p = this.pool[this.next++ % this.pool.length];
    p.s.position.set(x, y, z); p.s.visible = true;
    p.v.set((Math.random() - 0.3) * 0.5, 1.1 + Math.random() * 0.7, (Math.random() - 0.5) * 0.4);
    p.max = p.life = 3 + Math.random() * 1.6; p.a = a; p.size = size;
  }
  private warm = new THREE.Color(1.0, 0.5, 0.26);
  private cool = new THREE.Color(0.36, 0.34, 0.46);
  tick(dt: number, t: number): void {
    for (const p of this.pool) {
      if (p.life <= 0) continue;
      p.life -= dt;
      if (p.life <= 0) { p.s.visible = false; continue; }
      const k = 1 - p.life / p.max;
      p.s.position.addScaledVector(p.v, dt); p.s.position.x += Math.sin(t * 1.3 + p.max * 9) * dt * 0.35;
      p.s.scale.setScalar(p.size * (0.7 + k * 3.2));
      const m = p.s.material;
      m.rotation += dt * 0.18; m.opacity = p.a * Math.min(1, k * 7) * Math.pow(1 - k, 1.3);
      m.color.copy(this.warm).lerp(this.cool, Math.min(1, k * 2.4));
    }
  }
}

/** Short-lived solid pixels: splashes, sparks, seasoning, hearts of light. */
export class Bits extends THREE.InstancedMesh<THREE.BoxGeometry, THREE.MeshBasicMaterial> {
  private p: { x: THREE.Vector3; v: THREE.Vector3; g: number; life: number; max: number; s: number }[];
  private n = 0;
  private m = new THREE.Matrix4();
  constructor(count = 160) {
    super(new THREE.BoxGeometry(U, U, U), new THREE.MeshBasicMaterial(), count);
    this.p = Array.from({ length: count }, () => ({ x: new THREE.Vector3(), v: new THREE.Vector3(), g: 0, life: 0, max: 1, s: 1 }));
    this.m.makeScale(0, 0, 0);
    for (let i = 0; i < count; i++) { this.setMatrixAt(i, this.m); this.setColorAt(i, new THREE.Color(1, 1, 1)); }
    this.frustumCulled = false;
  }
  emit(x: number, y: number, z: number, vx: number, vy: number, vz: number, o: { g?: number; life: number; size?: number; color: number; power?: number }): void {
    const i = this.n++ % this.p.length, p = this.p[i];
    p.x.set(x, y, z); p.v.set(vx, vy, vz); p.g = o.g ?? 0; p.life = p.max = o.life; p.s = o.size ?? 1;
    this.setColorAt(i, new THREE.Color(o.color).multiplyScalar(o.power ?? 1)); this.instanceColor!.needsUpdate = true;
  }
  tick(dt: number): void {
    this.p.forEach((p, i) => {
      if (p.life <= 0) return;
      p.life -= dt; p.v.y -= p.g * dt; p.x.addScaledVector(p.v, dt);
      const s = p.life <= 0 ? 0 : p.s * Math.min(1, (p.life / p.max) * 2);
      this.m.makeScale(s, s, s).setPosition(p.x); this.setMatrixAt(i, this.m);
    });
    this.instanceMatrix.needsUpdate = true;
  }
}

/** Colour grade and lens settings for one set. `focus` is the sharp band's height on screen (0 bottom, 1 top). */
export interface Grade {
  focus: number; blur: number; exposure: number; sat: number; bloom: number; tint: number;
  /** Split toning: the colour pushed into the shadows and the highlights. 0x808080 changes nothing. */
  cool?: number; warm?: number;
}
/** Gradient sky dome with a painted sun or moon. */
export function skyDome(stops: number[], sunDir: THREE.Vector3, sunColor: number, sunSize: number, sunGlow = 0.55): THREE.Mesh {
  const cols = stops.map((c) => new THREE.Color(c));
  return new THREE.Mesh(new THREE.SphereGeometry(180, 32, 20), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { uC: { value: cols }, uSun: { value: sunDir.clone().normalize() }, uSunC: { value: new THREE.Color(sunColor) }, uSize: { value: sunSize }, uGlow: { value: sunGlow } },
    vertexShader: 'varying vec3 vD; void main() { vD = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform vec3 uC[${cols.length}]; uniform vec3 uSun, uSunC; uniform float uSize, uGlow; varying vec3 vD; ${NOISE}
      void main() {
        vec3 d = normalize(vD);
        float f = clamp(d.y * 1.9, 0.0, 0.999) * ${(cols.length - 1).toFixed(1)};
        f = floor(f * 5.0 + hash21(floor(gl_FragCoord.xy / 3.0)) * 0.9) / 5.0;
        vec3 c = uC[0];
        for (int i = 1; i < ${cols.length}; i++) c = mix(c, uC[i], clamp(f - float(i - 1), 0.0, 1.0));
        float s = dot(d, uSun);
        c += uSunC * (smoothstep(1.0 - uSize, 1.0 - uSize * 0.8, s) * 2.4 + pow(max(s, 0.0), 24.0) * uGlow);
        float cloud = smoothstep(0.58, 0.72, vnoise(vec2(atan(d.x, -d.z) * 5.0, d.y * 42.0)));
        c = mix(c, c * 1.25 + uSunC * 0.12, cloud * 0.55);
        gl_FragColor = vec4(c, 1.0);
      }`,
  }));
}

// ---------- lighting rigs ----------
export type RigName = 'morning' | 'sunset' | 'night' | 'underwater' | 'beach';
export interface RigPreset {
  /** Sky dome, horizon first. */
  sky: number[]; sun: [number, number, number]; sunColor: number; sunSize: number; sunGlow: number;
  hemi: [sky: number, ground: number, power: number];
  key: { color: number; power: number; from: [number, number, number] };
  fill: { color: number; power: number; from: [number, number, number] };
  fog: [color: number, near: number, far: number];
  rim: { color: number; power: number; dir: [number, number] };
  water: { deep: number; shallow: number; sunColor: number; sky: number; alpha: number };
  grade: Grade;
}
/** One look per time and place, so every screen set at sunset shares the same sunset. */
export const RIGS: Record<RigName, RigPreset> = {
  morning: {
    sky: [0xffe6c4, 0xf6d6cc, 0xb4dcee, 0x7cbce6, 0x4f98d4, 0x3a7cc0], sun: [16, 9, -60], sunColor: 0xffe2a0, sunSize: 0.0012, sunGlow: 0.42,
    hemi: [0xdcefff, 0x6a8a86, 1.5], key: { color: 0xffdca4, power: 3.0, from: [12, 15, -10] }, fill: { color: 0xc4e0f4, power: 1.15, from: [-8, 8, 16] },
    fog: [0xd6e2e8, 55, 230], rim: { color: 0xffe4b0, power: 0.55, dir: [0.7, 0.7] },
    water: { deep: 0x14607e, shallow: 0x3fb8b8, sunColor: 0xffe0a0, sky: 0xd4e8f0, alpha: 0.86 },
    grade: { focus: 0.42, blur: 0.9, exposure: 1.0, sat: 1.14, bloom: 0.36, tint: 0xfffaf2, cool: 0x7a8490, warm: 0x8a826e },
  },
  sunset: {
    sky: [0xffcf8a, 0xf89a68, 0xd86a78, 0x8c4c86, 0x453a7e, 0x2a2a5e], sun: [6.3, 3.6, -68], sunColor: 0xffd890, sunSize: 0.0011, sunGlow: 0.5,
    hemi: [0xc8a8e0, 0x86505c, 1.45], key: { color: 0xffa468, power: 3.3, from: [11, 12, -20] }, fill: { color: 0xdcd2ee, power: 1.45, from: [-6, 7, 18] },
    fog: [0xe08a80, 52, 210], rim: { color: 0xffb070, power: 0.8, dir: [0.6, 0.8] },
    water: { deep: 0x1c3a5c, shallow: 0x2f7a88, sunColor: 0xc8804e, sky: 0xf0a080, alpha: 0.82 },
    grade: { focus: 0.35, blur: 1, exposure: 1.0, sat: 1.16, bloom: 0.42, tint: 0xfff4ec, cool: 0x7c7a90, warm: 0x8e806c },
  },
  night: {
    sky: [0x4a4478, 0x2c2c60, 0x181c4a, 0x0e1236, 0x090b26, 0x070820], sun: [-22, 24, -60], sunColor: 0xe8ecff, sunSize: 0.0016, sunGlow: 0.16,
    hemi: [0x6a78c0, 0x2a2440, 1.15], key: { color: 0xa4b8ff, power: 1.7, from: [-12, 16, -10] }, fill: { color: 0xffb070, power: 0.7, from: [7, 5, 16] },
    fog: [0x1c1e48, 46, 200], rim: { color: 0xa8c0ff, power: 0.6, dir: [-0.6, 0.8] },
    water: { deep: 0x0c1838, shallow: 0x1c4468, sunColor: 0xc4d4ff, sky: 0x3a4078, alpha: 0.88 },
    grade: { focus: 0.4, blur: 0.9, exposure: 1.05, sat: 1.12, bloom: 0.55, tint: 0xf6f4ff, cool: 0x767c94, warm: 0x90806a },
  },
  underwater: {
    sky: [0x06243c, 0x0a3a56, 0x10566e, 0x1c8492, 0x4cc4bc, 0xa8f0dc], sun: [4, 60, -14], sunColor: 0xd8fff0, sunSize: 0.02, sunGlow: 0.5,
    hemi: [0xa0ece4, 0x163c50, 1.6], key: { color: 0xd4fff0, power: 2.2, from: [5, 22, 4] }, fill: { color: 0x5cb4d0, power: 0.9, from: [-8, 4, 16] },
    fog: [0x10506a, 14, 74], rim: { color: 0xb8fff0, power: 0.5, dir: [0.15, 1] },
    water: { deep: 0x0c5a74, shallow: 0x4cc4bc, sunColor: 0xe0fff4, sky: 0xa8f0dc, alpha: 0.9 },
    grade: { focus: 0.5, blur: 0.8, exposure: 1.05, sat: 1.12, bloom: 0.5, tint: 0xf0fffc, cool: 0x708690, warm: 0x86867a },
  },
  beach: {
    sky: [0xfff0d0, 0xc8ecf0, 0x86d4ee, 0x4cb4e4, 0x2e94d4, 0x2480c4], sun: [-14, 34, -40], sunColor: 0xfff4cc, sunSize: 0.0014, sunGlow: 0.3,
    hemi: [0xe8f8ff, 0xd8b488, 1.55], key: { color: 0xfff0cc, power: 3.3, from: [-10, 18, 6] }, fill: { color: 0xb8e4f4, power: 0.8, from: [10, 6, 14] },
    fog: [0xd8eef0, 60, 240], rim: { color: 0xfff4d4, power: 0.5, dir: [-0.6, 0.8] },
    water: { deep: 0x0f86a4, shallow: 0x54dcd0, sunColor: 0xfff0c8, sky: 0xdcf4f4, alpha: 0.8 },
    grade: { focus: 0.45, blur: 0.7, exposure: 0.98, sat: 1.16, bloom: 0.3, tint: 0xfffaf0, cool: 0x788492, warm: 0x8a826e },
  },
};

export interface LightRig { preset: RigPreset; hemi: THREE.HemisphereLight; key: THREE.DirectionalLight; fill: THREE.DirectionalLight; sky: THREE.Mesh | null; /** A fresh copy, safe to change. */ grade: Grade }
/**
 * Light a set: sky dome, fog, shadow-casting sun or moon, cool or warm fill, and the rim on sprites.
 * `area` is half the width the shadows cover, centred on `at` (keep it tight: that is what makes them crisp).
 */
export function lightRig(scene: THREE.Scene, name: RigName, o: { area?: number; at?: THREE.Vector3; shadowMap?: number; sky?: boolean; fog?: boolean } = {}): LightRig {
  const p = RIGS[name], area = o.area ?? 20, at = o.at ?? new THREE.Vector3();
  const sky = o.sky === false ? null : skyDome(p.sky, new THREE.Vector3(...p.sun), p.sunColor, p.sunSize, p.sunGlow);
  const hemi = new THREE.HemisphereLight(...p.hemi);
  const key = new THREE.DirectionalLight(p.key.color, p.key.power), fill = new THREE.DirectionalLight(p.fill.color, p.fill.power);
  // The light backs off with the area, so tall props never fall behind the shadow camera.
  const dir = new THREE.Vector3(...p.key.from).normalize();
  key.position.copy(at).addScaledVector(dir, area * 1.5 + 8); key.target.position.copy(at);
  fill.position.set(...p.fill.from);
  key.castShadow = true; key.shadow.mapSize.setScalar(o.shadowMap ?? 2048);
  Object.assign(key.shadow.camera, { left: -area, right: area, top: area, bottom: -area, near: 0.5, far: area * 3.4 + 18 });
  key.shadow.bias = -0.0006; key.shadow.normalBias = 0.04; key.shadow.radius = 3;
  if (o.fog !== false) scene.fog = new THREE.Fog(...p.fog);
  if (sky) scene.add(sky);
  scene.add(hemi, key, key.target, fill);
  setRim(scene, p.rim.color, p.rim.power, p.rim.dir);
  return { preset: p, hemi, key, fill, sky, grade: { ...p.grade } };
}

/** The reflective sea in a rig's colours. Drive it with waterTime(). */
export function rigWater(name: RigName, o: { w: number; d: number; x?: number; z?: number; alpha?: number; mirror?: number; posts?: [number, number, number][] }): Reflector {
  const p = RIGS[name];
  return makeWater({ w: o.w, d: o.d, x: o.x ?? 0, z: o.z ?? 0, posts: o.posts, sun: new THREE.Vector3(...p.sun), ...p.water, alpha: o.alpha ?? p.water.alpha, mirror: o.mirror });
}

let contactTex: THREE.Texture | null = null;
/** Soft dark pool where something touches the ground. Lay it a hair above the surface (y + 0.02). */
export function contactShadow(w: number, d: number, x: number, y: number, z: number, alpha = 0.45, color = 0x140c1c): THREE.Mesh {
  // Shared by every set: a clone survives disposeTree(), which frees each material's own texture.
  contactTex ??= tex(makeCanvas(64, 64, (c) => {
    const g = c.createRadialGradient(32, 32, 2, 32, 32, 32);
    g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.45, 'rgba(255,255,255,0.62)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = g; c.fillRect(0, 0, 64, 64);
  }), { smooth: true });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), new THREE.MeshBasicMaterial({ map: contactTex.clone(), color, transparent: true, opacity: alpha, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }));
  m.rotation.x = -Math.PI / 2; m.position.set(x, y, z); m.renderOrder = 1;
  return m;
}
