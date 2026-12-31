// Day fishing in 3D: the sea off Jeju cut open like an aquarium.
// Above the waterline: a shimmering sea running out to basalt cliffs, Seongsan and Hallasan.
// Below it: a canyon of hexagonal basalt that sinks from turquoise to a glowing abyss.
// The game plane is z = 0 and every fish, the hook, the line and the boat stay Phaser sprites in front of
// it, so nothing solid here ever comes closer than the plane.
import * as THREE from 'three';
import type { Reflector } from 'three/examples/jsm/objects/Reflector.js';
import { OCEAN } from '../config/fishData';
import { GAME_HEIGHT, GAME_WIDTH } from '../config/gameConfig';
import type { Backdrop3D, PhaserView } from './backdrop';
import { coral, grassTex, hallasan, kelp, seongsan } from './art/backdrops';
import { playerBoat } from './art/gameArt';
import { CAUSTIC, NOISE, SHAFTS } from './art/glsl';
import { type Canvas, fromRows, makeCanvas, pineTree, rng, speckle } from './art/sprites';
import { Billboard, boatHull, Embers, type Grade, ground, halo, hexGrid, makeWater, pixTex, setRim, skyDome, tex, U, waterTime } from './kit3d';
import { WindowCamera } from './windowCamera';
import { disposeTree } from './RenderCore';

export interface FishingState { seaId: string; boatX: number }
/** A legendary's place in Phaser world pixels, for the light it throws on the rocks. */
export interface LegendGlow { x: number; y: number; color: number }

const EYE_Z = 20;
const FRONT = 3;                                         // the sea is cut open a little in front of the boat
const BACK = -16.5;                                      // the wall of open water behind everything
const px = (x: number) => (x - GAME_WIDTH / 2) * U;      // Phaser px -> world units
const py = (y: number) => (OCEAN.surfaceY - y) * U;
const FLOOR = py(OCEAN.worldHeight - 21);
const BAND = OCEAN.bandHeight * U;
const HAZE = 0xa6d4ec;
const smooth = (x: number, a: number, b: number) => { const k = Math.min(1, Math.max(0, (x - a) / (b - a))); return k * k * (3 - 2 * k); };

/** How each weather event changes the set at full strength: light, grade, haze and water speed. */
interface Sky { sun: number; hemi: number; exposure: number; sat: number; fogNear: number; fogFar: number; fog: number; speed: number }
const SKIES: Record<string, Partial<Sky>> = {
  squall: { sun: 0.4, hemi: 0.65, exposure: -0.22, sat: -0.3, fogNear: 30, fogFar: 140, fog: 0x56667c, speed: 1.8 },
  fog: { sun: 0.6, hemi: 0.9, exposure: 0.05, sat: -0.35, fogNear: 6, fogFar: 60, fog: 0xdfe8ec },
  swell: { speed: 2.2 },
  sunbreak: { sun: 1.3, hemi: 1.1, exposure: 0.15, sat: 0.1 },
};
const CLEAR: Sky = { sun: 1, hemi: 1, exposure: 0, sat: 0, fogNear: 48, fogFar: 250, fog: HAZE, speed: 1 };

/** How each Sea Condition changes the set. */
interface Mood { speed: number; haze: number; beams: number; light: THREE.Color; clouds: number; streaks: boolean }
const MOODS: Record<string, Partial<Mood>> = {
  calm: { speed: 0.7, beams: 1.25 },
  current: { speed: 1.9, beams: 0.85, haze: 1.12, clouds: 2.2, streaks: true },
  tuna: { light: new THREE.Color(1.1, 1.0, 0.84), beams: 1.15 },
  clear: { haze: 0.62, beams: 1.35, light: new THREE.Color(0.96, 1.05, 1.06) },
};

/** The colour of open water at a height, shared by the back wall and the haze over the rocks so they melt together. */
const SEA = `
uniform float uTime, uHaze, uBeams; uniform vec3 uLight;
vec3 seaColor(vec2 w) {
  float d = max(0.0, -w.y);
  vec3 c = mix(vec3(0.055, 0.44, 0.46), vec3(0.020, 0.25, 0.37), smoothstep(0.0, 14.0, d));
  c = mix(c, vec3(0.013, 0.105, 0.27), smoothstep(12.0, 32.0, d));
  c = mix(c, vec3(0.009, 0.032, 0.125), smoothstep(29.0, 50.0, d));
  c = mix(c, vec3(0.0035, 0.005, 0.021), smoothstep(46.0, 64.0, d));
  c *= mix(uLight, vec3(1.0), smoothstep(10.0, 45.0, d));
  c *= 1.18 - 0.30 * smoothstep(3.0, 20.0, abs(w.x));
  c += vec3(0.004, 0.050, 0.075) * exp(-max(0.0, w.y - ${FLOOR.toFixed(2)}) / 4.5); // the glowing floor lights the water over it
  return c;
}`;

export class FishingBackdrop3D implements Backdrop3D<FishingState> {
  readonly scene = new THREE.Scene();
  readonly camera = new WindowCamera(GAME_WIDTH / 2, OCEAN.surfaceY, 1, 420);
  readonly grade: Grade = { focus: 0.6, blur: 0.7, exposure: 1.05, sat: 1.12, bloom: 0.45, tint: 0xffffff, cool: 0x748694, warm: 0x8a8472 };
  private t = 0;
  private mood: Mood = { speed: 1, haze: 1, beams: 1, light: new THREE.Color(1, 1, 1), clouds: 1, streaks: false };
  private sea = { uTime: { value: 0 }, uHaze: { value: 1 }, uBeams: { value: 1 }, uLight: { value: new THREE.Color(1, 1, 1) } };
  private water!: Reflector;
  private hemi = new THREE.HemisphereLight(0xe6f6ff, 0x3a7a90, 1.7);
  private sun = new THREE.DirectionalLight(0xfff0d0, 2.8);
  private above = new THREE.Group();   // only seen near the surface
  private beams: THREE.Mesh[] = [];
  private boat = new THREE.Group();
  private hull: THREE.Object3D | null = null;
  private clouds: { m: THREE.Mesh; v: number }[] = [];
  private gulls: { b: Billboard; v: number; y: number; ph: number }[] = [];
  private specks: Embers[] = [];
  /** Things that glow in the deep. The few real lights always sit at the ones nearest the view. */
  private glows: { at: THREE.Vector3; color: THREE.Color; power: number; reach: number; ph: number }[] = [];
  private lamps: THREE.PointLight[] = [];
  private legendLamp = new THREE.PointLight(0xffc23a, 0, 12, 1.5);
  private legendHalo = halo(0xffc23a, 7, 0);
  private drift = 0;
  private sky: Sky = { ...CLEAR };
  private readonly clearGrade = { exposure: this.grade.exposure, sat: this.grade.sat };
  private skyK = 0;
  private fog = new THREE.Fog(HAZE, 48, 250);
  private fogTo = new THREE.Color();

  mount(s: FishingState): void {
    Object.assign(this.mood, MOODS[s.seaId]);
    this.sea.uHaze.value = this.mood.haze; this.sea.uBeams.value = this.mood.beams; this.sea.uLight.value.copy(this.mood.light);
    const scene = this.scene;
    scene.fog = this.fog;
    setRim(scene, 0xffecc4, 0.5, [0.5, 0.85]);
    scene.add(this.hemi, this.sun, this.sun.target, this.above, this.boat);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048); this.sun.shadow.bias = -0.0006; this.sun.shadow.normalBias = 0.03;
    Object.assign(this.sun.shadow.camera, { left: -24, right: 24, top: 18, bottom: -18, near: 1, far: 70 });
    for (let i = 0; i < 3; i++) { const l = new THREE.PointLight(0xffffff, 0, 10, 1.6); this.lamps.push(l); scene.add(l); }
    scene.add(this.legendLamp, this.legendHalo);

    this.buildCoast();
    this.buildColumn();
    this.buildWalls();
    this.buildAbyss();
    this.syncState(s);
  }

  // ---------- above the waterline ----------
  private buildCoast(): void {
    const g = this.above;
    const sky = skyDome([0xd8ecee, 0xaed8ee, 0x7cbce6, 0x56a2da, 0x3f8ed0, 0x3480c6, 0x2c74ba, 0x2a6cb0, 0x2a6cb0], new THREE.Vector3(30, 60, -40), 0xfff0c8, 0.002, 0.25);
    g.add(sky);

    const far = (f: (x: number) => number, w: number, d: number, x: number, z: number, low: number, high: number, top: number) => {
      const geo = new THREE.PlaneGeometry(w, d, Math.round(w * 1.1), 18).rotateX(-Math.PI / 2).toNonIndexed(), p = geo.attributes.position as THREE.BufferAttribute;
      const col = new Float32Array(p.count * 3), a = new THREE.Color(low), b = new THREE.Color(high), c = new THREE.Color();
      for (let i = 0; i < p.count; i++) {
        const e = 1 - Math.pow(Math.abs(p.getZ(i)) / (d / 2), 2), h = f(p.getX(i)) * Math.max(0, e);
        p.setY(i, h - 0.3 + Math.sin(p.getX(i) * 2.1 + p.getZ(i) * 1.7) * 0.03 * h);
      }
      for (let i = 0; i < p.count; i++) { const k = p.getY(i - (i % 3)) / top; c.copy(a).lerp(b, smooth(k, 0.15, 0.85)).toArray(col, i * 3); }
      geo.setAttribute('color', new THREE.BufferAttribute(col, 3)); geo.computeVertexNormals();
      const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, flatShading: true }));
      m.position.set(x, 0, z); g.add(m);
    };
    far((x) => Math.max(hallasan(x, 0, 62, 15) - (Math.abs(x) < 3 ? 0.7 : 0), hallasan(x, -40, 9, 5), hallasan(x, 34, 8, 6.4), hallasan(x, 47, 7, 4)), 130, 40, -22, -112, 0x3a6e78, 0xe6eef6, 14);
    far((x) => Math.max(seongsan(x, 0, 11, 8.4), hallasan(x, -15, 12, 1.4)), 54, 16, 23, -62, 0x3f7e46, 0x9cb46e, 9);

    // Clouds and gulls
    const cloud = (w: number, h: number, seed: number) => makeCanvas(w, h, (ctx) => {
      const r = rng(seed), puffs = Array.from({ length: 7 }, (_, i) => ({ x: 8 + (i / 6) * (w - 16), y: h - 4 - Math.sin((i / 6) * Math.PI) * h * 0.4 * (0.6 + r() * 0.6), r: 4 + Math.sin((i / 6) * Math.PI) * h * 0.32 }));
      for (let y = 0; y < h - 1; y++) for (let x = 0; x < w; x++) {
        const hit = (dy: number) => puffs.some((q) => (x - q.x) ** 2 + (y + dy - q.y) ** 2 < q.r * q.r) || (y + dy > h - 4 && x > 5 && x < w - 5);
        if (!hit(0)) continue;
        ctx.fillStyle = !hit(-3) ? '#ffffff' : y > h - 5 ? '#c2dbea' : y > h * 0.62 ? '#dcebf3' : '#f2f8fb'; ctx.fillRect(x, y, 1, 1);
      }
    });
    const maps = [cloud(60, 20, 3), cloud(44, 15, 9), cloud(84, 22, 21)].map(pixTex);
    [[-52, 24, 2, 1], [6, 18, 0, 1.3], [44, 27, 1, 0.8], [78, 20, 2, 0.6], [-88, 17, 1, 1.5]].forEach(([x, y, k, v]) => {
      const img = maps[k].image as Canvas, m = new THREE.Mesh(new THREE.PlaneGeometry(img.width * 0.36, img.height * 0.36), new THREE.MeshBasicMaterial({ map: maps[k], alphaTest: 0.5, fog: false, color: new THREE.Color(0.93, 0.95, 0.97) }));
      m.position.set(x, y, -140); g.add(m); this.clouds.push({ m, v: -v * this.mood.clouds });
    });
    const pal = { k: 0x3a4658, w: 0xf6f6f2 };
    const up = fromRows(['k.....k', '.k...k.', '..kwk..', '.......'], pal), dn = fromRows(['.......', '..kwk..', '.k...k.', 'k.....k'], pal);
    for (let i = 0; i < 4; i++) {
      const b = new Billboard(up, -10 + i * 8, 4.2 + (i % 3) * 0.8, -16 - i * 3, 0.5, 1.5).add2('up', up).add2('dn', dn);
      b.castShadow = false; g.add(b); this.gulls.push({ b, v: (i % 2 ? -1 : 1) * (1.0 + i * 0.25), y: b.position.y, ph: i * 1.3 });
    }

    // Volcanic cliffs: columned headland with a grass top on the left, sea stacks on the right
    const inland = (x: number, z: number) => Math.hypot((x + 42) / 17, (z + 34) / 11);
    const hill = (x: number, z: number) => 3.6 + Math.max(0, 1 - inland(x, z)) * 4.2 + Math.sin(x * 0.8) * 0.2;
    const grass = ground(38, 26, -42, -34, (x, z) => (inland(x, z) < 1 ? hill(x, z) : -0.3), grassTex(), 1.2);
    (grass.material as THREE.MeshStandardMaterial).color.set(0xd4f0a8); g.add(grass);
    const cliffs: Spot[] = hexGrid(-60, -19, -46, -20, (x, z) => {
      const d = inland(x, z), n = Math.sin(x * 7.1 + z * 3.7);
      return d < 0.84 || d > 1.24 ? null : { top: Math.max(0.4, hill(x, z) - 0.2 - Math.max(0, d - 0.98) * 12 + n * 0.45), bottom: -0.3 };
    }, 0.95);
    const stack = (cx: number, cz: number, rx: number, rz: number, h: number, r = 0.6) => hexGrid(cx - rx, cx + rx, cz - rz, cz + rz, (x, z) => {
      const d = Math.hypot((x - cx) / rx, (z - cz) / rz);
      return d > 1 ? null : { top: h * (1 - d * d * 0.72) + Math.sin(x * 5 + z * 9) * 0.4, bottom: -0.3 };
    }, r);
    cliffs.push(...stack(20.5, -17, 2.7, 2.2, 4.7), ...stack(24.8, -15, 1.9, 1.8, 3.1), ...stack(16.2, -21, 1.3, 1.2, 2.3, 0.5), ...stack(-15.5, -17.5, 1.5, 1.4, 2.6, 0.5));
    // The canyon walls break the surface at both edges of the picture
    for (const side of [-1, 1]) cliffs.push(...hexGrid(13.4, 21, -8.6, -0.9, (x, z) => { const e = x - inner(0, z, side) - 1.3; return e < 0 ? null : { top: Math.min(1.9, 0.1 + e * 0.34) + Math.sin(x * 4 + z * 6) * 0.22, bottom: -0.6 }; }, 0.8).map((c) => ({ ...c, x: c.x * side })));
    const dry = (canvas: Canvas) => new THREE.MeshStandardMaterial({ map: tex(canvas), roughness: 0.95 });
    g.add(basalt(cliffs.map((c, i) => ({ ...c, tint: new THREE.Color(0xdcd6e2).multiplyScalar(0.84 + ((i * 37) % 29) / 90) })), [dry(basaltSide()), dry(capTex(true))]));
    ([[-30, -30, 1.3, 3], [-35, -28, 1.5, 7], [-41, -31, 1.4, 12], [-47, -29, 1.6, 5]] as const).forEach(([x, z, k, seed]) => g.add(new Billboard(pineTree(seed), x, hill(x, z) - 0.2, z, 0.3, k)));

    const posts: [number, number, number][] = [[20.5, -17, 2.6], [24.8, -15, 1.8], [16.2, -21, 1.2], [-15.5, -17.5, 1.4]];
    for (let i = 0; i < 5; i++) { const z = -1.4 - i * 1.7; for (const side of [-1, 1]) posts.push([side * (inner(0, z, side) + 2.4), z, 1.0]); }
    this.water = makeWater({ w: 520, d: 330, x: 0, z: FRONT - 165, deep: 0x0a6488, shallow: 0x2cb4b8, sun: new THREE.Vector3(9, 11, -34), sunColor: 0xffe6b0, alpha: 1, sky: HAZE, posts });
    g.add(this.water);

    // The bright, lapping edge where the surface is cut
    const lip = new THREE.Mesh(new THREE.PlaneGeometry(60, 1.6), new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, uniforms: { uTime: this.sea.uTime },
      vertexShader: 'varying vec2 vP; void main() { vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `uniform float uTime; varying vec2 vP; ${NOISE}
        void main() {
          float x = floor(vP.x * 18.0) / 18.0, y = floor((vP.y - 0.8) * 18.0) / 18.0;
          float w = -0.03 - 0.10 * vnoise(vec2(x * 0.9 + uTime * 0.5, uTime * 0.4)) - 0.05 * vnoise(vec2(x * 3.0 - uTime, 4.0));
          float line = step(w - 0.055, y), foam = step(0.70, vnoise(vec2(x * 2.2 + uTime * 0.7, 9.0))) * step(w - 0.12, y);
          float below = exp((y - w) * 3.2) * 0.34;
          gl_FragColor = vec4(mix(vec3(0.45, 0.95, 0.90), vec3(1.05, 1.2, 1.15), max(line * 0.6, foam)), max(line * 0.75, max(foam * 0.85, below)));
        }`,
    }));
    lip.position.set(0, -0.8, FRONT); lip.renderOrder = 6; g.add(lip);
  }

  // ---------- the open water ----------
  private buildColumn(): void {
    const sheet = (z: number, power: number) => {
      const back = power === 0, h = back ? -FLOOR + 14 : 46;
      const m = new THREE.ShaderMaterial({
        transparent: !back, depthWrite: back, blending: back ? THREE.NormalBlending : THREE.AdditiveBlending, uniforms: { ...this.sea, uP: { value: power }, uZ: { value: z } },
        vertexShader: 'varying vec3 vW; void main() { vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
        fragmentShader: `uniform float uP, uZ; varying vec3 vW; ${NOISE} ${CAUSTIC} ${SHAFTS} ${SEA}
          void main() {
            float d = max(0.0, -vW.y) * 16.0, x = vW.x * 16.0 + uZ * 23.0;
            float beam = shafts(x, d, uTime * 0.7) * exp(-d / 210.0) * uBeams;
            ${back ? `
            // Colour steps in art-sized, dithered pixels like the 2D water
            vec2 cell = floor(vW.xy * 9.0);
            vec3 c = seaColor(vec2(cell.x / 9.0, (cell.y + (hash21(cell) - 0.5) * 9.0) / 9.0));
            float net = d < 420.0 ? caustic(vec2(x, d) * 0.040, uTime * 0.6 + 20.0) * exp(-d / 120.0) : 0.0;
            c += (c * 0.9 + vec3(0.02, 0.06, 0.06)) * net * 0.7 + vec3(0.26, 0.56, 0.48) * uLight * beam * 0.34;
            gl_FragColor = vec4(c, 1.0);` : `
            gl_FragColor = vec4(vec3(0.34, 0.68, 0.56) * uLight * beam * uP * smoothstep(0.0, 26.0, d), 1.0);`}
          }`,
      });
      const p = new THREE.Mesh(new THREE.PlaneGeometry(back ? 90 : 60, h), m);
      p.position.set(0, -h / 2 - 0.02, z); p.renderOrder = back ? -1 : 4;
      this.scene.add(p);
      if (!back) this.beams.push(p);
    };
    sheet(BACK, 0); sheet(-9, 0.30); sheet(-4.6, 0.24); sheet(-0.6, 0.14);

    // Faint dotted ledges between the depth bands, exactly where the game draws the line
    const dots = tex(makeCanvas(6, 1, (c) => { c.fillStyle = '#fff'; c.fillRect(0, 0, 2, 1); }), { repeat: [GAME_WIDTH / 6 + 20, 1] }); dots.minFilter = THREE.NearestFilter; dots.generateMipmaps = false;
    for (let b = 1; b < 5; b++) { const m = new THREE.Mesh(new THREE.PlaneGeometry(GAME_WIDTH * U + 7.5, U), new THREE.MeshBasicMaterial({ map: dots, transparent: true, opacity: 0.11, depthWrite: false })); m.position.set(0, -BAND * b - U / 2, 0); m.renderOrder = 5; this.scene.add(m); }

    const E = (n: number, y: [number, number], colors: number[], rise: number, size: number, x: [number, number] = [-17, 17], z: [number, number] = [-9, 1]) => { const e = new Embers(n, { x, y, z }, colors, rise, size); this.specks.push(e); this.scene.add(e); };
    E(70, [-24, -0.6], [0x8accc4, 0x6ab0b0], 0.03, 0.035);
    E(60, [-52, -22], [0x5a9ac8, 0x4a7ab8], 0.02, 0.04);
    E(130, [FLOOR, -56], [0x30c8ff, 0x4a78ff, 0x9a5aff, 0x40ffd0], 0.018, 0.06);
    if (this.mood.streaks) this.scene.add(this.streaks());
  }

  /** Strong Current: thin streaks racing sideways through the shallows. */
  private streaks(): THREE.Mesh {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(60, 50), new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uTime: this.sea.uTime },
      vertexShader: 'varying vec3 vW; void main() { vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
      fragmentShader: `uniform float uTime; varying vec3 vW; ${NOISE}
        void main() {
          float row = floor(vW.y * 9.0), k = hash21(vec2(row, 3.0));
          float s = smoothstep(0.80, 0.95, vnoise(vec2(vW.x * 0.22 - uTime * (1.0 + k * 1.6), row * 7.3))) * step(0.80, k);
          gl_FragColor = vec4(vec3(0.25, 0.55, 0.55) * s * 0.30 * exp(vW.y / 22.0) * smoothstep(0.0, -1.5, vW.y), 1.0);
        }`,
    }));
    m.position.set(0, -25, -2.5); m.renderOrder = 5; return m;
  }

  /**
   * Make a lit material belong to the sea: a light net on what faces up, colour lost with distance, and
   * `sway` (0..1) bends sprites with the swell.
   */
  private wet<M extends THREE.MeshStandardMaterial | THREE.MeshLambertMaterial>(mat: M, sway = 0, extra = ''): M {
    mat.fog = false;
    mat.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, this.sea);
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWet; uniform float uTime;')
        .replace('#include <begin_vertex>', `#include <begin_vertex>
          ${sway ? `float ph = instanceMatrix[3].x * 1.7 + instanceMatrix[3].y; transformed.x += (sin(uTime * 0.9 + ph - position.y * 0.55) * 0.09 + sin(uTime * 0.37 + ph) * 0.05) * position.y * ${sway.toFixed(2)};` : ''}`)
        .replace('#include <project_vertex>', `#include <project_vertex>
          vec4 wet = vec4(transformed, 1.0);
          #ifdef USE_INSTANCING
            wet = instanceMatrix * wet;
          #endif
          vWet = (modelMatrix * wet).xyz;`);
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vWet; ${NOISE} ${CAUSTIC} ${SEA}`)
        .replace('#include <dithering_fragment>', `
          float dep = max(0.0, -vWet.y);
          vec3 up = normalize(cross(dFdx(vWet), dFdy(vWet)));
          float net = dep < 30.0 ? caustic(vWet.xz * 0.62 + vWet.y * 0.35, uTime * 0.6) * exp(-dep / 13.0) * (0.25 + 0.75 * max(0.0, up.y)) : 0.0;
          vec3 cw = gl_FragColor.rgb * mix(vec3(1.0), vec3(0.62, 0.92, 1.0), smoothstep(0.0, 14.0, dep));
          cw += (cw * 1.6 + vec3(0.02, 0.06, 0.05)) * net;
          ${extra}
          float haze = 1.0 - exp(min(0.0, vWet.z + 0.4) * 0.125 * uHaze);
          gl_FragColor.rgb = mix(cw, seaColor(vWet.xy), haze);`);
    };
    mat.customProgramCacheKey = () => `wet${sway}${extra}`;
    return mat;
  }

  // ---------- basalt canyon ----------
  private buildWalls(): void {
    const mats = [this.wet(new THREE.MeshStandardMaterial({ map: tex(basaltSide()), roughness: 0.95 })), this.wet(new THREE.MeshStandardMaterial({ map: tex(capTex(false)), roughness: 0.95 }))];
    const tint = (y: number, i: number) => new THREE.Color(0xc6dcc0).lerp(new THREE.Color(0xa8b8d4), smooth(-y, 4, 26)).lerp(new THREE.Color(0x8c80b8), smooth(-y, 34, 66)).multiplyScalar(0.8 + ((i * 37) % 29) / 72);
    const STEP = 4.8, LEVELS = Math.ceil((-FLOOR + 2) / STEP);
    const weeds: Spot2[] = [], corals: Spot2[] = [];
    const r = rng(17);
    for (let chunk = 0; chunk < LEVELS; chunk += 3) { // chunks, so what is off screen is not drawn
      const rocks: Spot[] = [];
      for (let level = chunk; level < Math.min(LEVELS, chunk + 3); level++) {
        const top = -0.9 - level * STEP, mid = top - STEP / 2;
        for (const side of [-1, 1]) {
          for (const c of hexGrid(6, 22, -9.4, -0.9, (x, z) => {
            const e = x - inner(mid, z, side);
            if (e < 0 || e > 5.4) return null;
            // The outermost columns are broken off lower, which leaves ledges
            const cut = e < 1.5 ? 1.6 + ((Math.sin(x * 5 + z * 3 + level * 4) + 1) * 0.9) : Math.sin(x * 5 + z * 3 + level * 4) * 0.35;
            return { top: top - cut, bottom: top - STEP - 0.5 - (e < 1.5 ? Math.sin(x * 9 + z * 5) * 0.5 : 0) };
          }, 0.8)) {
            rocks.push({ ...c, x: c.x * side, tint: tint(mid, rocks.length) });
            const e = c.x - inner(mid, c.z, side);
            if (e < 1.5 && c.z > -6.5 && r() < 0.5) {
              const at: Spot2 = { x: c.x * side, y: c.top, z: c.z, k: 0.9 + r() * 0.5, kind: Math.floor(r() * 3) };
              if (c.top > -34 && r() < 0.62) weeds.push(at); else if (c.top > -66 && c.top < -9) corals.push(at);
            }
          }
        }
        // The far side of the canyon closes in with depth
        for (const c of hexGrid(-23, 23, -14.4, -12.2, (x) => {
          const gap = 25 - smooth(-mid, 8, 60) * 18 + Math.sin(level * 1.9 + Math.sign(x)) * 1.6;
          return Math.abs(x) < gap ? null : { top: top - (Math.abs(x) - gap < 2.4 ? 2.2 + Math.sin(x * 3) : 0), bottom: top - STEP - 0.4 };
        }, 1.05)) rocks.push({ ...c, tint: tint(mid, rocks.length) });
      }
      this.scene.add(basalt(rocks, mats));
    }
    const wetSprite = (c: Canvas, sway: number, self: number) => { const map = pixTex(c); return this.wet(new THREE.MeshLambertMaterial({ map, alphaTest: 0.5, side: THREE.DoubleSide, emissive: 0xffffff, emissiveMap: map, emissiveIntensity: self }), sway); };
    for (let k = 0; k < 3; k++) {
      const w = kelp([56, 78, 96][k], k + 1), c = coral(k);
      this.scene.add(plants(w, weeds.filter((s) => s.kind === k), wetSprite(w, 1, 0.22)), plants(c, corals.filter((s) => s.kind === k), wetSprite(c, 0.25, 0.3)));
    }

    // The sunken stone lantern, still burning on its ledge above the trench
    const ly = -4 * BAND + 34 * U, lx = px(46), stone = this.wet(new THREE.MeshStandardMaterial({ map: tex(speckle(['#8f9c96', '#a8b4aa', '#76837f', '#6a8a62'], 32, 5, 0.4)), roughness: 1, flatShading: true }));
    const shelf: Spot[] = hexGrid(lx - 7, lx + 2.6, -4.6, -0.95, (x, z) => ({ top: ly - Math.abs(Math.sin(x * 3 + z * 5)) * 0.12 - Math.max(0, x - lx - 1) * 0.35, bottom: ly - 2.2 - Math.sin(x * 4 + z) * 0.7 + Math.max(0, x - lx) * 0.4 }), 0.8).map((c, i) => ({ ...c, tint: tint(ly, i) }));
    this.scene.add(basalt(shelf, mats));
    const lamp = new THREE.Group();
    const part = (r0: number, r1: number, h: number, y: number, n = 6, m: THREE.Material = stone) => { const p = new THREE.Mesh(new THREE.CylinderGeometry(r0, r1, h, n), m); p.position.y = y; p.castShadow = p.receiveShadow = true; lamp.add(p); };
    part(0.72, 0.85, 0.32, 0.16); part(0.26, 0.32, 1.0, 0.8, 8); part(0.66, 0.4, 0.26, 1.42); part(0.46, 0.46, 0.66, 1.88);
    const flame = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.4, 1.15, 0.36) });
    for (const a of [0, 1, 2, 3, 4, 5]) { const w = new THREE.Mesh(new THREE.PlaneGeometry(0.24, 0.4), flame), th = (a / 6) * Math.PI * 2 + Math.PI / 6; w.position.set(Math.sin(th) * 0.405, 1.9, Math.cos(th) * 0.405); w.rotation.y = th; lamp.add(w); }
    part(0.2, 1.0, 0.5, 2.45); part(0.1, 0.17, 0.36, 2.86);
    lamp.position.set(lx, ly, -2.3); lamp.rotation.y = 0.22; lamp.scale.setScalar(1.12); this.scene.add(lamp);
    const h = halo(0xffa040, 4.4, 0.42); h.position.set(lx, ly + 2.1, -1.7); this.scene.add(h);
    this.glow(lx + 0.4, ly + 2.4, -0.6, 0xff9c48, 13, 11);
  }

  private glow(x: number, y: number, z: number, color: number, power: number, reach: number): void { this.glows.push({ at: new THREE.Vector3(x, y, z), color: new THREE.Color(color), power, reach, ph: this.glows.length * 1.7 }); }

  // ---------- abyss ----------
  private buildAbyss(): void {
    const s = this.scene, r = rng(29);
    const bed = (x: number, z: number) => FLOOR + Math.sin(x * 0.55) * 0.28 + Math.sin(x * 1.3 + z * 1.1) * 0.16 + Math.max(0, -z - 7) * 0.12;
    const floor = ground(56, 20, 0, -7, bed, speckle(['#33295a', '#3d3268', '#261f48', '#4a3e7c'], 64, 8, 0.4), 1.6);
    floor.castShadow = false;
    // Mats of light-making life on the sand, with slow waves of brightness rolling through them
    this.wet(floor.material as THREE.MeshStandardMaterial, 0, `
      vec2 mp = floor(vWet.xz * vec2(9.0, 5.0)) / vec2(9.0, 5.0);
      float mat_ = smoothstep(0.50, 0.78, vnoise(mp * vec2(0.34, 0.6) + 7.0)) * step(0.60, hash21(mp * 3.7 + 1.0));
      float wave = 0.35 + 0.65 * smoothstep(0.25, 0.9, vnoise(vec2(mp.x * 0.22 - uTime * 0.22, mp.y * 0.3 + uTime * 0.06)));
      cw += mix(vec3(0.03, 0.75, 0.85), vec3(0.36, 0.18, 1.0), smoothstep(0.35, 0.65, vnoise(mp * 0.2 + 30.0))) * mat_ * wave * 1.1;`);
    s.add(floor);
    const under = new THREE.Mesh(new THREE.PlaneGeometry(56, 6), new THREE.MeshBasicMaterial({ color: 0x0b0918, fog: false })); under.position.set(0, FLOOR - 3.3, 3); s.add(under);

    // Vents: broken basalt chimneys breathing sparks and warm light
    const crust = this.wet(new THREE.MeshStandardMaterial({ map: tex(speckle(['#4a3e6a', '#3a305c', '#5c4e80', '#2c2446'], 32, 11, 0.5)), roughness: 1, flatShading: true }));
    const hot = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.6, 0.75, 0.16) });
    for (const [x, z, k] of [[px(150), -4.2, 1.15], [px(312), -5.6, 0.95], [px(356), -3.4, 1.25]]) {
      const y = bed(x, z), v = new THREE.Group();
      for (const [ox, oz, h, w] of [[0, 0, 2.5, 0.62], [0.62, 0.25, 1.4, 0.42], [-0.58, 0.3, 1.0, 0.4], [0.1, 0.62, 0.7, 0.42]]) {
        const c = new THREE.Mesh(new THREE.CylinderGeometry(w * 0.62, w * 1.15, h, 6, 3), crust); c.position.set(ox, h / 2 - 0.15, oz); c.rotation.set(oz * 0.1, ox * 3, -ox * 0.14); c.receiveShadow = true;
        const m = new THREE.Mesh(new THREE.CylinderGeometry(w * 0.46, w * 0.46, 0.06, 6), hot); m.position.set(ox * 1.1, h - 0.13, oz); v.add(c, m);
      }
      for (let i = 0; i < 7; i++) { const c = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.24 + r() * 0.3, 0.07), hot); c.position.set((r() - 0.5) * 0.7, 0.3 + i * 0.24, 0.68 - i * 0.075); c.rotation.z = (r() - 0.5) * 1.4; v.add(c); }
      v.position.set(x, y, z); v.scale.setScalar(k); s.add(v);
      const h = halo(0xff7a30, 4.6 * k, 0.5); h.position.set(x, y + 2.6 * k, z + 0.5); s.add(h);
      const e = new Embers(26, { x: [x - 0.35, x + 0.2], y: [y + 2.3 * k, y + 10], z: [z - 0.2, z + 0.3] }, [0xff7a30, 0xffb050, 0x8a5aff], 0.09, 0.07); this.specks.push(e); s.add(e);
      this.glow(x, y + 3.1 * k, z + 1.2, 0xff7434, 30, 11);
    }
    // Magma seams on the trench walls, and glowing polyps wherever there is rock to hold on to
    const polyps: { x: number; y: number; z: number; c: number }[] = [];
    const cols = [0x30e8ff, 0x30e8ff, 0x5a7aff, 0x5a7aff, 0xa060ff, 0x40ffc0];
    for (let i = 0; i < 74; i++) {
      const side = i % 2 ? 1 : -1, y = -3.1 * BAND - r() * (BAND * 1.85), z = -1.2 - r() * 6.5, x = side * (inner(y, z, side) + 0.35 + r() * 0.5), c = cols[Math.floor(r() * cols.length)];
      for (let k = 0, n = 5 + Math.floor(r() * 7); k < n; k++) polyps.push({ x: x + (r() - 0.7) * side * 0.9, y: y + (r() - 0.5) * 1.6, z: z + 0.75 + r() * 0.2, c });
    }
    for (let i = 0; i < 60; i++) { const x = (r() - 0.5) * 34, z = -1 - r() * 9, c = cols[Math.floor(r() * cols.length)]; for (let k = 0, n = 3 + Math.floor(r() * 4); k < n; k++) polyps.push({ x: x + (r() - 0.5) * 0.5, y: bed(x, z) + 0.1 + k * 0.16, z, c }); }
    const pm = new THREE.InstancedMesh(new THREE.BoxGeometry(U * 1.3, U * 1.3, U * 1.3), new THREE.ShaderMaterial({
      uniforms: { uTime: this.sea.uTime },
      vertexShader: 'uniform float uTime; varying vec3 vC; void main() { vec4 w = instanceMatrix * vec4(position, 1.0); vC = instanceColor * (0.35 + 1.25 * pow(0.5 + 0.5 * sin(uTime * 0.8 + instanceMatrix[3].x * 0.6 + instanceMatrix[3].y * 0.9), 2.0)); gl_Position = projectionMatrix * modelViewMatrix * w; }',
      fragmentShader: 'varying vec3 vC; void main() { gl_FragColor = vec4(vC, 1.0); }',
    }), polyps.length);
    const m4 = new THREE.Matrix4(), c3 = new THREE.Color();
    polyps.forEach((p, i) => { pm.setMatrixAt(i, m4.makeTranslation(p.x, p.y, p.z)); pm.setColorAt(i, c3.set(p.c)); });
    s.add(pm);
    for (const [side, y] of [[1, -3.35 * BAND], [-1, -4.3 * BAND], [1, -4.5 * BAND]]) this.glow(side * (inner(y, -3, side) - 1.4), y, -1.6, side > 0 ? 0x38c8ff : 0x8a68ff, 11, 10);

    // Sea-pen forest along the back of the floor
    const pen = makeCanvas(11, 34, (c) => { for (let y = 0; y < 34; y++) { const w = Math.round(Math.sin(Math.min(1, y / 26) * Math.PI) * 4.4); c.fillStyle = '#3a3a86'; c.fillRect(5, y, 1, 1); if (y < 27 && y % 3 !== 2) { c.fillStyle = y % 3 ? '#4a5ad0' : '#58c8f0'; c.fillRect(5 - w, y, w, 1); c.fillRect(6, y, w, 1); } } });
    const map = pixTex(pen), spots: Spot2[] = [];
    for (let i = 0; i < 26; i++) { const x = (i / 25 - 0.5) * 33 + (r() - 0.5), z = -2.4 - r() * 8.5; if (Math.abs(x - px(150)) > 1.3 && Math.abs(x - px(312)) > 1.3 && Math.abs(x - px(356)) > 1.3) spots.push({ x, y: bed(x, z) - 0.1, z, k: 0.7 + r() * 0.7, kind: 0 }); }
    s.add(plants(pen, spots, this.wet(new THREE.MeshLambertMaterial({ map, alphaTest: 0.5, side: THREE.DoubleSide, emissive: 0xffffff, emissiveMap: map, emissiveIntensity: 0.5 }), 0.7)));
  }

  // ---------- live ----------
  syncState(s: FishingState): void {
    if (this.hull) { this.boat.remove(this.hull); disposeTree(this.hull); }
    // The crisp Phaser boat rides on the game plane. This solid hull sits right behind it: it gives the
    // boat its far side, its shadow and its reflection. The flag stays with the sprite: a second one waves out of step.
    const hull = this.hull = boatHull({ ...playerBoat(), flag: undefined });
    hull.position.z = -0.55;
    this.boat.add(hull); this.boat.position.set(px(s.boatX), 0, 0);
  }

  /** Follow the Phaser scene: the boat's bob in px, and the legendary (if there is one). */
  follow(bobY: number, legend: LegendGlow | null): void {
    this.boat.position.y = -bobY * U;
    const l = this.legendLamp, h = this.legendHalo;
    l.intensity = legend ? 26 : 0; h.material.opacity = legend ? 0.26 : 0;
    if (!legend) return;
    h.position.set(px(legend.x), py(legend.y), -0.8); l.position.set(h.position.x, h.position.y, 0.4);
    h.material.color.set(legend.color); l.color.set(legend.color);
  }

  /** Today's weather event (or null) and how far it has turned the sky, 0-1. */
  weather(id: string | null, k: number): void {
    this.sky = { ...CLEAR, ...(id ? SKIES[id] : {}) };
    this.skyK = id ? k : 0;
  }

  update(dt: number, v: PhaserView): void {
    const t = (this.t += dt), y = v.y + (v.h - GAME_HEIGHT) / 2; // zoom punches don't move the eye
    const k = this.skyK, w = this.sky, mix = (a: number, b: number) => a + (b - a) * k;
    this.sea.uTime.value += dt * this.mood.speed * mix(1, w.speed);

    // Over the water the eye looks down on the sea; it sinks to the waterline with the view, then swings
    // level so the cross-section below stays straight. It leans in a little over the glowing floor.
    const mid = -(y + GAME_HEIGHT / 2 - OCEAN.surfaceY) * U, cut = 74;
    const over = THREE.MathUtils.lerp(2.0, 0.45, smooth(y, 0, cut)) - mid;
    this.camera.eye.y = over * (1 - smooth(y, cut, 430)) + 1.4 * smooth(y, 900, OCEAN.worldHeight - GAME_HEIGHT);
    this.drift += ((v.reducedMotion ? 0 : v.look.x * 0.8) - this.drift) * Math.min(1, dt * 4);
    this.camera.eye.x = this.drift; this.camera.eye.z = EYE_Z;
    this.camera.frame(v);

    const surface = y < OCEAN.surfaceY + 8, deep = smooth(y, 60, 900);
    this.above.visible = surface;
    for (const b of this.beams) b.visible = y < 640;
    this.hemi.intensity = THREE.MathUtils.lerp(1.8, 0.62, deep) * mix(1, w.hemi); this.sun.intensity = (2.8 * (1 - smooth(y, 40, 820)) + 0.12) * mix(1, w.sun);
    this.fog.near = mix(CLEAR.fogNear, w.fogNear); this.fog.far = mix(CLEAR.fogFar, w.fogFar);
    this.fog.color.set(HAZE).lerp(this.fogTo.set(w.fog), k);
    this.sun.target.position.set(0, mid, -5); this.sun.position.set(-9, mid + 22, 13);
    this.sun.shadow.autoUpdate = y < 820; // no sun, no moving shadows down there

    if (surface) {
      waterTime(this.water, this.sea.uTime.value);
      for (const c of this.clouds) { c.m.position.x += c.v * dt; if (c.m.position.x < -135) c.m.position.x = 135; }
      for (const g of this.gulls) {
        g.ph += dt; const p = g.b.position; p.x += g.v * dt; p.y = g.y + Math.sin(g.ph * 0.8) * 0.35;
        if (Math.abs(p.x) > 27) p.x = -27 * Math.sign(g.v);
        g.b.frame(Math.sin(g.ph * 5) > 0.2 ? 'up' : 'dn');
      }
    }
    this.light(mid, t);
    const g = this.grade;
    g.focus = THREE.MathUtils.lerp(0.62, 0.48, smooth(y, 0, 160)); g.blur = THREE.MathUtils.lerp(0.75, 0.55, smooth(y, 0, 160));
    g.bloom = THREE.MathUtils.lerp(0.4, 0.62, deep);
    g.exposure = this.clearGrade.exposure + w.exposure * k; g.sat = this.clearGrade.sat + w.sat * k;
  }

  /** Hand the three lamps to the glowing things nearest the view, faded so a swap is never seen. */
  private light(mid: number, t: number): void {
    const taken = this.lamps;
    for (let i = 0; i < taken.length; i++) {
      let best = -1, bd = 15;
      for (let k = 0; k < this.glows.length; k++) {
        const d = Math.abs(this.glows[k].at.y - mid);
        if (d < bd && !this.picked.includes(k)) { bd = d; best = k; }
      }
      const l = taken[i];
      if (best < 0) { l.intensity = 0; continue; }
      this.picked.push(best);
      const g = this.glows[best];
      l.position.copy(g.at); l.color.copy(g.color); l.distance = g.reach;
      l.intensity = g.power * smooth(15 - bd, 0, 4) * (0.88 + 0.12 * Math.sin(t * 2.3 + g.ph) * Math.sin(t * 5.1 + g.ph));
    }
    this.picked.length = 0;
  }
  private picked: number[] = [];

  tickPoints(pxSize: number): void { for (const e of this.specks) e.tick(this.t, pxSize); }
  dispose(): void { /* everything hangs off the scene */ }
}

// ---------- helpers ----------
interface Spot { x: number; z: number; top: number; bottom: number; r?: number; tint?: THREE.Color | number }
interface Spot2 { x: number; y: number; z: number; k: number; kind: number }

/** How far from the middle the canyon wall starts, at a height and distance back. Pinches into a trench. */
function inner(y: number, z: number, side: number): number {
  const d = -y / BAND; // in depth bands
  return 14.7 - z * 0.34 + Math.sin(y * 0.33 + side * 2.1) * 0.55 + Math.sin(y * 0.9 + side) * 0.35 - smooth(d, 1.7, 3.6) * 0.7 - Math.pow(smooth(d, 3.7, 5.2), 1.4) * 2.7;
}

/** Hexagonal columns as one draw per material: [sides, caps]. */
function basalt(spots: Spot[], [side, cap]: THREE.Material[]): THREE.InstancedMesh {
  const mesh = new THREE.InstancedMesh(new THREE.CylinderGeometry(1, 1, 1, 6), [side, cap, cap], spots.length);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), k = new THREE.Vector3(), c = new THREE.Color();
  spots.forEach((s, i) => {
    const h = s.top - s.bottom, r = s.r ?? 0.8;
    mesh.setMatrixAt(i, m.compose(p.set(s.x, s.bottom + h / 2, s.z), q, k.set(r, h, r)));
    mesh.setColorAt(i, c.set(s.tint ?? 0xffffff));
  });
  mesh.castShadow = mesh.receiveShadow = true;
  return mesh;
}

/** Six column faces side by side: a lit edge, a shaded edge, cross joints and pores. */
const basaltSide = (): Canvas => makeCanvas(96, 80, (c) => {
  const r = rng(9);
  for (let f = 0; f < 6; f++) {
    const x = f * 16;
    c.fillStyle = '#6b6478'; c.fillRect(x, 0, 16, 80);
    for (let i = 0; i < 190; i++) { c.fillStyle = r() < 0.5 ? '#5a5268' : '#7d768a'; c.fillRect(x + Math.floor(r() * 15), Math.floor(r() * 80), 1 + Math.floor(r() * 2), 1); }
    c.fillStyle = '#9c94a6'; c.fillRect(x, 0, 1, 80); c.fillStyle = '#453e54'; c.fillRect(x + 14, 0, 1, 80); c.fillStyle = '#2c263a'; c.fillRect(x + 15, 0, 1, 80);
    for (let y = 9 + (f * 7) % 13; y < 80; y += 17 + (f * 5) % 9) { c.fillStyle = '#2f293c'; c.fillRect(x, y, 16, 1); c.fillStyle = '#8a8296'; c.fillRect(x + 1, y + 1, 13, 1); }
  }
});
const capTex = (grass: boolean): Canvas => grass ? speckle(['#6f9a52', '#8ab85e', '#567f46', '#a8cc74'], 32, 6, 0.5) : speckle(['#8c8698', '#a09aac', '#746c84', '#7e9a80'], 32, 9, 0.45);

/** Upright pixel plants, one draw per kind. */
function plants(art: Canvas, spots: Spot2[], mat: THREE.Material): THREE.InstancedMesh {
  const g = new THREE.PlaneGeometry(art.width * U, art.height * U, 1, 10).translate(0, (art.height * U) / 2, 0);
  const mesh = new THREE.InstancedMesh(g, mat, spots.length), m = new THREE.Matrix4();
  spots.forEach((s, i) => { m.makeScale(s.k * (i % 2 ? 1 : -1), s.k, 1).setPosition(s.x, s.y - 0.08, s.z + 0.3); mesh.setMatrixAt(i, m); });
  return mesh;
}
