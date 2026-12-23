// Haenyeo reef dive: the basalt reef as a real one. The front row of columns stands exactly where the
// rules have it (systems/ReefDive COLUMNS); more rows climb away behind it into the haze. Diver, shells,
// jellyfish, float line, small fish and bubbles stay Phaser on the plane z = 0.
import * as THREE from 'three';
import type { Reflector } from 'three/examples/jsm/objects/Reflector.js';
import { REEF } from '../../config/reefData';
import { COLUMNS } from '../../systems/ReefDive';
import type { Backdrop3D, PhaserView } from '../backdrop';
import { coral, seongsan } from '../art/backdrops';
import { type Canvas, fromRows, rng, speckle } from '../art/sprites';
import { Embers, type Grade, lightRig, makeWater, pixTex, RIGS, skyDome, tex, U, waterTime } from '../kit3d';
import { WindowCamera } from '../windowCamera';
import { basalt, basaltSide, Clouds, CRUST, type Column, type Plant, plants, ridge, SeaLook, Shoal, smooth } from './shared';

/** The 2D reef's plants, so the 3D ones grow in the same places. `d` is their Phaser depth: under 5 is behind the front row. */
export interface ReefPlant { art: number; x: number; y: number; d: number; flip: boolean }
export interface ReefState { kelp: Canvas[]; fan: Canvas; plants: ReefPlant[]; fans: ReefPlant[] }

const OX = REEF.width / 2;
const px = (x: number) => (x - OX) * U, py = (y: number) => (REEF.water - y) * U;
const EYE_Z = 20, FLOOR = py(REEF.height) - 3;
const N = COLUMNS.length;
const at = (i: number) => COLUMNS[Math.max(0, Math.min(N - 1, i))];

export class ReefBackdrop3D implements Backdrop3D<ReefState> {
  readonly scene = new THREE.Scene();
  readonly camera = new WindowCamera(OX, REEF.water, 1, 420);
  readonly grade: Grade = { ...RIGS.underwater.grade, blur: 0.6, bloom: 0.4 };
  private sea = new SeaLook([[0, 0x4fdcc2], [5, 0x1fb4b0], [12, 0x118a9e], [21, 0x0c6484], [30, 0x083f5e]], 0.105, 17);
  private t = 0;
  private air = new THREE.Group();
  private ceiling!: THREE.Mesh;
  private water!: Reflector;
  private key!: THREE.DirectionalLight;
  private clouds!: Clouds;
  private specks: Embers[] = [];
  private shoals: Shoal[] = [];
  private drift = 0;

  mount(s: ReefState): void {
    const { scene, sea } = this;
    const rig = lightRig(scene, 'underwater', { area: 19, sky: false, fog: false });
    this.key = rig.key; rig.key.intensity = 3.3; rig.key.color.set(0xfff6dc); rig.hemi.intensity = 1.7; rig.hemi.color.set(0xc8f0ea); rig.hemi.groundColor.set(0x2a4c64);
    scene.add(this.air);
    this.buildAir();
    scene.add(sea.back(-19, 130, 40), sea.rays(-11, 0.34, 100, 34), sea.rays(-5.5, 0.26, 90, 34), sea.rays(-0.9, 0.12, 80, 30));
    this.ceiling = sea.ceiling(120, 19); scene.add(this.ceiling);
    this.buildRock();
    this.buildPlants(s);
    const E = (n: number, y: [number, number], colors: number[], size: number) => { const e = new Embers(n, { x: [-32, 32], y, z: [-9, 0.5] }, colors, 0.03, size); this.specks.push(e); scene.add(e); };
    E(110, [-26, -0.6], [0xa8f0d8, 0x7cd0c0], 0.035);
    const fish = fromRows(['..bb...', 'b.bbbb.', 'bbaaaab', 'b.aaaa.', '...a...'], { a: 0x7fd0d8, b: 0x2f7f98 });
    const map = pixTex(fish), mat = sea.wet(new THREE.MeshLambertMaterial({ map, alphaTest: 0.5, side: THREE.DoubleSide, emissive: 0xffffff, emissiveMap: map, emissiveIntensity: 0.25 }));
    for (const [n, x, y, z, rx, secs] of [[26, -14, -6, -7, 9, 46], [30, 10, -9, -8.5, 10, 58], [22, 16, -17, -7.5, 7, 40]]) { const o = new Shoal(fish, n, mat, { x, y, z, rx, ry: 0.8, secs }, 5, 1.1); this.shoals.push(o); scene.add(o); }
  }
  syncState(): void { /* nothing changes while the scene runs */ }

  private buildAir(): void {
    const g = this.air, p = RIGS.beach;
    g.add(skyDome([0xe0f2ea, 0x98d8f0, 0x68c0ec, 0x4cb0e6, 0x2e94d4, 0x2480c4], new THREE.Vector3(...p.sun), p.sunColor, p.sunSize, p.sunGlow));
    this.water = makeWater({ w: 460, d: 300, x: 0, z: -150, sun: new THREE.Vector3(...p.sun), ...p.water, sky: 0x9adcea, alpha: 1 });
    this.clouds = new Clouds([[-40, 24, 0.9], [18, 19, 1.2], [70, 26, 0.7]], -130, 110);
    g.add(this.water, this.clouds,
      ridge((x) => Math.max(seongsan(x, 6, 11, 8.6), 1.6 - Math.abs(x + 8) * 0.12), 46, 14, 16, -70, 0x5b9c78, 0xc4c8a4, 9));
    const lip = new THREE.Mesh(new THREE.PlaneGeometry(90, 0.5), new THREE.MeshBasicMaterial({ color: 0xb8fbe2, transparent: true, opacity: 0.3, depthWrite: false }));
    lip.position.set(0, -0.25, 0.02); lip.renderOrder = 6; g.add(lip);
  }

  private buildRock(): void {
    const { sea } = this, r = rng(5);
    const side = sea.wet(new THREE.MeshStandardMaterial({ map: tex(basaltSide(), { repeat: [1, 1] }), roughness: 0.95 }), { tall: 6, soak: 0.45, extra: CRUST });
    // Sunny caps carry pink coralline crust and green turf.
    const cap = sea.wet(new THREE.MeshStandardMaterial({ map: tex(speckle(['#a4a8a8', '#c0c4ba', '#8c9298', '#dd7f9f', '#8fbf6c'], 32, 9, 0.5)), roughness: 0.95 }), { soak: 0.5 });
    const tint = (y: number, i: number, k = 1) => new THREE.Color(0xe6efe2).lerp(new THREE.Color(0xa4c0d0), smooth(-y, 6, 26)).multiplyScalar((0.84 + ((i * 37) % 29) / 90) * k);
    const rocks: Column[] = [];
    // Front row: centre at -0.4 puts the flat face on the game plane and the joints between neighbours.
    for (let i = -14; i < N + 14; i++) rocks.push({ x: px((i + 0.5) * REEF.column), z: -0.41, top: py(at(i)), bottom: FLOOR, r: 0.455, tint: tint(py(at(i)), i + 40, 1.12) });
    // Behind it the reef climbs in steps, open here and there so the blue shows through.
    for (let row = 1; row <= 11; row++) for (let i = -22; i < N + 22; i++) {
      const x = i + (row % 2 ? 0.5 : 0), near = Math.max(at(i - 1), at(i), at(i + 1)), z = -0.41 - row * 0.74;
      const broad = (at(i - 5) + at(i) + at(i + 5) + at(i - 9) + at(i + 9)) / 5;
      const low = near * (1 - row / 11) + broad * (row / 11);
      const swell = Math.sin(i * 0.19 + row * 0.35) * 0.6 + Math.sin(i * 0.071 + 2 + row * 0.1) * 0.9 + Math.sin(i * 0.9 + row * 2.1) * 0.13;
      const top = py(low) - 0.35 + (row / 11) * (1.6 + swell * 2.6) + (r() - 0.5) * 0.7;
      rocks.push({ x: px((x + 0.5) * REEF.column), z, top: Math.min(top, -1.8), bottom: FLOOR, r: 0.47, tint: tint(top, i * 3 + row) });
    }
    // Far stacks, hardly more than shapes.
    for (let i = 0; i < 90; i++) { const x = -56 + i * 1.25, h = Math.sin(i * 0.23) * 3.4 + Math.sin(i * 0.61 + 1) * 1.8 + Math.sin(i * 2.3) * 0.7; rocks.push({ x, z: -14.5 - (i % 2) * 1.1, top: -10 + h - smooth(x, -10, 30) * 4, bottom: FLOOR, r: 0.8, tint: 0xffffff }); }
    this.scene.add(basalt(rocks, [side, cap]));

    // Soft corals on the ledges just behind the front row.
    const spots: Plant[][] = [[], [], []];
    for (let i = 3; i < N - 2; i++) if (r() < 0.36) { const row = r() < 0.5 ? 0.55 : 1.3; spots[i % 3].push({ x: px((i + 0.5) * REEF.column), y: py(at(i)) + (row > 1 ? -0.2 : 0), z: -row, k: 0.5 + r() * 0.45, flip: r() < 0.5 }); }
    spots.forEach((list, k) => { const c = coral(k); if (list.length) this.scene.add(plants(c, list, this.leaf(c, 0.2, 0.34))); });
  }
  private leaf(c: Canvas, sway: number, self: number): THREE.MeshLambertMaterial {
    const map = pixTex(c);
    return this.sea.wet(new THREE.MeshLambertMaterial({ map, alphaTest: 0.5, side: THREE.DoubleSide, emissive: 0xffffff, emissiveMap: map, emissiveIntensity: self }), { sway });
  }

  private buildPlants(s: ReefState): void {
    const r = rng(31);
    const place = (list: ReefPlant[]): Plant[] => list.map((p) => ({ x: px(p.x), y: py(p.y), z: p.d < 4 ? -0.95 : p.d < 5 ? -0.5 : 0.05, k: 1, flip: p.flip }));
    s.kelp.forEach((c, v) => {
      const list = place(s.plants.filter((p) => p.art === v));
      // A second forest further back, thinner and paler.
      for (let i = 0; i < 9; i++) { const x = r() * REEF.width, z = -3 - r() * 5; list.push({ x: px(x), y: py(at(Math.floor(x / REEF.column))) + 0.4 + r(), z, k: 0.8 + r() * 0.5, flip: r() < 0.5 }); }
      this.scene.add(plants(c, list.filter((p) => p.y > -24), this.leaf(c, 0.55, 0.3)));
    });
    this.scene.add(plants(s.fan, place(s.fans), this.leaf(s.fan, 0.3, 0.36)));
  }

  update(dt: number, v: PhaserView): void {
    this.t += dt; this.sea.tick(dt * (v.reducedMotion ? 0.35 : 1));
    // Above the water the eye looks down on it; as the view sinks it goes under, and the surface becomes a ceiling.
    const mid = -(v.y + v.h / 2 - REEF.water) * U, down = smooth(v.y, 4, 62);
    const eye = THREE.MathUtils.lerp(1.75, -3.4, down);
    this.camera.eye.y = v.y < 62 ? eye - mid : (-3.4 + (62 + v.h / 2 - REEF.water) * U) * (1 - smooth(v.y, 62, 220)) + 1.5 * smooth(v.y, 62, 290);
    this.drift += ((v.reducedMotion ? 0 : v.look.x * 0.8) - this.drift) * Math.min(1, dt * 4);
    this.camera.eye.x = this.drift; this.camera.eye.z = EYE_Z;
    this.camera.frame(v);
    this.air.visible = v.y < REEF.water + 4;
    this.ceiling.visible = v.y < 200 && eye < 0;
    if (this.air.visible) { waterTime(this.water, this.t); this.clouds.tick(dt); this.water.visible = eye > 0; }

    const cx = (v.x + v.w / 2 - OX) * U, step = 38 / 2048; // whole shadow texels, so edges don't crawl
    const tx = Math.round(cx / step) * step, ty = Math.round(mid / step) * step;
    this.key.target.position.set(tx, ty, -3); this.key.position.set(tx + 8, ty + 30, 9);
    for (const o of this.shoals) o.tick(this.t);
    this.grade.focus = THREE.MathUtils.lerp(0.58, 0.48, down);
  }
  tickPoints(size: number): void { for (const e of this.specks) e.tick(this.t, size); }
  dispose(): void { /* everything hangs off the scene */ }
}
