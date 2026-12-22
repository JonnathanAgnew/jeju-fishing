// Building blocks for the Option B dioramas. Scale: 16 art pixels = 1 world unit. Water sits at y = 0.
import * as THREE from 'three';
import { Reflector } from 'three/examples/jsm/objects/Reflector.js';
import type { DemoCtx, DemoEvent } from '../shared/stage';
import { DARKWOOD, signboard, WOOD } from '../shared/backdrops';
import { NOISE } from '../shared/glsl';
import { type Canvas, glow, lantern, makeCanvas, planks, puff, rng, speckle } from '../shared/sprites';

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

/** Upright pixel sprite standing on its base; turns only around Y to face the camera. */
export class Billboard extends THREE.Mesh<THREE.PlaneGeometry, THREE.MeshLambertMaterial> {
  private frames = new Map<string, THREE.Texture>();
  constructor(first: Canvas, x: number, y: number, z: number, selfLit = 0.4, scale = 1) {
    const g = new THREE.PlaneGeometry(first.width * U * scale, first.height * U * scale);
    g.translate(0, (first.height * U * scale) / 2, 0);
    const map = pixTex(first);
    super(g, new THREE.MeshLambertMaterial({ map, alphaTest: 0.5, side: THREE.DoubleSide, emissive: 0xffffff, emissiveMap: map, emissiveIntensity: selfLit }));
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
  tick(t: number, i: number): void {
    this.body.rotation.z = Math.sin(t * 1.3 + i) * 0.1;
    if (this.light) this.light.intensity = this.power * (0.94 + Math.sin(t * 9 + i * 4) * 0.03 + Math.sin(t * 23 + i) * 0.03);
  }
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

export interface WaterOpts { w: number; d: number; x: number; z: number; deep: number; shallow: number; sun: THREE.Vector3; sunColor: number; alpha: number; posts?: [number, number, number][]; sky: number }
const MAX_POSTS = 24;

/** Reflective, translucent, pixel-rippled sea. */
export function makeWater(o: WaterOpts): Reflector {
  const posts = Array.from({ length: MAX_POSTS }, (_, i) => new THREE.Vector3(...(o.posts?.[i] ?? [0, 0, -1])));
  const water = new Reflector(new THREE.PlaneGeometry(o.w, o.d), {
    textureWidth: 768, textureHeight: 512, multisample: 0, clipBias: 0.003,
    shader: {
      name: 'DemoWater',
      uniforms: {
        color: { value: null }, tDiffuse: { value: null }, textureMatrix: { value: null }, uTime: { value: 0 },
        uDeep: { value: new THREE.Color(o.deep) }, uShallow: { value: new THREE.Color(o.shallow) }, uSky: { value: new THREE.Color(o.sky) },
        uSun: { value: o.sun.clone().normalize() }, uSunColor: { value: new THREE.Color(o.sunColor) }, uAlpha: { value: o.alpha }, uPosts: { value: posts },
      },
      vertexShader: `
        uniform mat4 textureMatrix; varying vec4 vProj; varying vec3 vW;
        void main() { vProj = textureMatrix * vec4(position, 1.0); vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
      fragmentShader: `
        uniform sampler2D tDiffuse; uniform float uTime; uniform vec3 uDeep, uShallow, uSky, uSun, uSunColor; uniform float uAlpha; uniform vec3 uPosts[${MAX_POSTS}];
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
          vec3 c = mix(body, refl, clamp(fres * 1.25, 0.0, 0.92));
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

export interface Grade { focus: number; blur: number; exposure: number; sat: number; bloom: number; tint: number }
export interface Pick { id: string; box: THREE.Box3; hit(): void }

/** One diorama: its scene, camera rig, clickable volumes and per-frame logic. */
export abstract class Diorama {
  readonly scene = new THREE.Scene();
  readonly cam = new THREE.PerspectiveCamera(32, 16 / 9, 0.5, 420);
  picks: Pick[] = [];
  grade: Grade = { focus: 0.46, blur: 1, exposure: 1, sat: 1.1, bloom: 0.55, tint: 0xffffff };
  t = 0;
  /** 0..1 progress of the Option C camera dive. */
  diving = 0;
  constructor(protected ctx: DemoCtx) {}
  abstract update(dt: number): void;
  abstract anchor(id: string): THREE.Vector3 | null;
  onEvent(_e: DemoEvent): void { /* optional */ }
  onShow(): void { /* optional */ }
  private fogBase: [number, number] | null = null;
  /** Place the camera on a sphere around a target. Narrow windows pull back so the set still fits. */
  protected orbit(target: THREE.Vector3, dist: number, pitch: number, yaw: number): void {
    const fit = Math.min(2.1, Math.max(1, 1.5 / this.cam.aspect));
    const d = dist * fit, fog = this.scene.fog;
    if (fog instanceof THREE.Fog) { this.fogBase ??= [fog.near, fog.far]; fog.near = this.fogBase[0] + d - dist; fog.far = this.fogBase[1] + d - dist; }
    this.cam.position.set(target.x + Math.sin(yaw) * Math.cos(pitch) * d, target.y + Math.sin(pitch) * d, target.z + Math.cos(yaw) * Math.cos(pitch) * d);
    this.cam.lookAt(target);
  }
  protected sun(color: number, power: number, from: THREE.Vector3, span: number, size = 2048): THREE.DirectionalLight {
    const s = new THREE.DirectionalLight(color, power);
    s.position.copy(from); s.castShadow = true; s.shadow.mapSize.set(size, size);
    Object.assign(s.shadow.camera, { left: -span, right: span, top: span, bottom: -span, near: 1, far: 90 });
    s.shadow.bias = -0.0006; s.shadow.normalBias = 0.05; s.shadow.radius = 3;
    this.scene.add(s, s.target);
    return s;
  }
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
