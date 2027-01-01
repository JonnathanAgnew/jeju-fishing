// The Harbor Shop and Title set: a pier, a shack and a basalt headland at sunset, with the player's own
// boat, fisher, cat and surfboard. One world, two camera framings (FRAMES).
//
// Harbor: the whole set is in view between a slim header and the dock of buttons. The fisher stands at the pier's end, the cats have
// the planks beside them to run on, the surfboard rack is behind them and the boat floats in front.
import * as THREE from 'three';
import type { Reflector } from 'three/examples/jsm/objects/Reflector.js';
import type { CatCosmetics } from '../config/catCosmeticsData';
import { OLD_BOX as OLD_BOX_RATTLE } from '../config/oldBoxData';
import type { AvatarSettings, CustomSurfboardData, SurfboardDesign } from '../state/GameState';
import type { BoatLook } from '../ui/boatArt';
import type { FestivalDress } from '../ui/festival/state';
import type { CatKind, HarborCats, HarborDoor } from '../ui/shop/harborArt';
import { grassTex, hallasan, label, labelWidth, seongsan } from './art/backdrops';
import { CAT_DENSITY, playerBoat, playerCat, swish } from './art/gameArt';
import { SPRITE_DENSITY } from '../ui/hires';
import { type BoatArt, type Canvas, citrusTree, DIVER, fromRows, makeCanvas, person, pineTree, rng, rod, stoneGrandfather } from './art/sprites';
import type { Backdrop3D, PhaserView } from './backdrop';
import { Festival3D } from './festival3d';
import { Billboard, Bits, boatHull, box, columns, contactShadow, darkWood, deck, Embers, flat, type Grade, ground, halo, hexGrid, Lantern, type LightRig, lightRig, PaperString, piling, pixTex, rimLit, type RigPreset, RIGS, rigWater, setRim, shack, Smoke, tex, U, waterTime, wire, wood } from './kit3d';
import { bannerCanvas, COUNTER_TALL, counterCanvas, type HarborCup } from '../ui/volleyball/harborCup';
import { paintOldBox } from '../ui/shop/oldBoxArt';
import { Dusk } from './screens/base';
import { disposeTree } from './RenderCore';
import { SurfRack3D } from './surfRack3d';
import { toPhaser } from './windowCamera';

interface Common { boat: BoatLook; rodLevel: number; avatar: AvatarSettings; surfboard: SurfboardDesign | null; /** The rack outside the shop. */ boards: (CustomSurfboardData | null)[]; /** Paper lanterns along the pier. */ lanterns?: boolean }
/** Another hour, brought by a screen that has one: its light, and what hangs in the boathouse window. */
export interface HarborEvening { light: Omit<RigPreset, 'sun' | 'sunSize' | 'sunGlow'>; pane: HTMLCanvasElement }
export type HarborState = Common & (
  /** `cats`: the live 2D pier cats. They keep their routine, sounds and pets; the set only shows them. */
  | { mode: 'harbor'; evening?: HarborEvening | null; cats: HarborCats; /** The old box's latch hangs loose. */ boxOpen: boolean; /** Today's festival being set up, or null on an ordinary day. */ festival: FestivalDress | null; cup: HarborCup }
  | { mode: 'title'; cat: CatCosmetics });

const DECK_Y = 1.8;
const BOAT_Z = 4.1;
/** Eye position, look-at point and lens per screen. Parallax orbits the eye around the look-at point. */
export const FRAMES = {
  harbor: { eye: new THREE.Vector3(0, 8.2, 26), at: new THREE.Vector3(0, 3.7, 0), fov: 38, sway: 0.07, nod: 0.03, focus: 0.35 },
  title: { eye: new THREE.Vector3(-4.6, 7.4, 24.5), at: new THREE.Vector3(0.7, 4.0, 0), fov: 40, sway: 0.09, nod: 0.03, focus: 0.33 },
};

// The cats are painted by the Harbor's own 2D painter into one small canvas that stands on the pier's
// front edge, so every pose, heart, note and the fishing line match the 2D dock exactly.
const CATS = { x: 150, y: 116, w: 262, h: 92, deck: 176, mid: 281, scale: 1.3 };
const CATS_X = 0.75, CATS_Z = 2.02;
const CUP_COUNTER = { x: 2.2, z: 0.2, scale: 0.75 };
export const CUP_BANNER = { y: 3.9, /** Clear of the boathouse window. */ low: 1.75, z: -1.2, scale: 0.62 };
/** The old box, on a crate at the back of the pier between the fisher and the surfboard rack. */
const OLD_BOX = { x: -0.55, z: -0.8, crate: 0.86 };

/** The end of the boathouse, behind the fisher: its front corner, and where the window is along the wall. */
const HOUSE = { x: -2.9, z: -2.5, win: 0.85 };
/** The boathouse's lit window, from its foot on the deck. */
const WINDOW = { x: HOUSE.win, y: 2.72, w: 2.1, h: 1.575 };
/** World height of the window's frame at the bottom, and how far back it is. */
export const WINDOW_FOOT = { y: DECK_Y + WINDOW.y - WINDOW.h / 2 - 0.14, z: HOUSE.z };

const css = new Map<number, string>();
const rgba = (c: number, a: number): string => {
  const k = c * 256 + Math.round(a * 255);
  let s = css.get(k);
  if (!s) css.set(k, s = `rgba(${(c >> 16) & 255},${(c >> 8) & 255},${c & 255},${a})`);
  return s;
};

function chalkSign(): Canvas {
  const lines = ["JAY'S BAIT", '& TACKLE'], w = labelWidth(lines[0]) + 10;
  return makeCanvas(w, 21, (ctx) => {
    ctx.fillStyle = '#1c1218'; ctx.fillRect(0, 0, w, 21);
    ctx.fillStyle = '#9a6440'; ctx.fillRect(1, 1, w - 2, 19);
    ctx.fillStyle = '#21353a'; ctx.fillRect(3, 3, w - 6, 15);
    lines.forEach((s, i) => label(ctx, s, Math.round((w - labelWidth(s)) / 2), 5 + i * 7, '#ffe9a8'));
  });
}
const GULL = ['..ww.....', '.wkww....', 'ooww.....', '..wwwwgg.', '..wwggggk', '...wwwww.', '....o.o..'];
const GULL_PAL = { w: 0xf4f0f4, k: 0x1a1a22, o: 0xf0a030, g: 0x8a90a8 };
const FLOWER = ['.y.y.', 'yYyYy', '.gyg.', '..g..', '.gg..'];

export class HarborBackdrop3D implements Backdrop3D<HarborState> {
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(38, 16 / 9, 0.5, 420);
  readonly grade: Grade = { ...RIGS.sunset.grade };

  private frame: typeof FRAMES.harbor = FRAMES.harbor;
  private arm = new THREE.Vector3();
  private aim = new THREE.Spherical();
  private view: PhaserView | null = null;
  private t = 0;

  private water!: Reflector;
  private lamps: Lantern[] = [];
  private papers: PaperString[] = [];
  private rig!: LightRig;
  private worn = false;
  private embers!: Embers;
  private smoke = new Smoke(18);
  private bits = new Bits(90);
  private faces: THREE.Object3D[] = [];
  private player!: Billboard;
  private diver = new THREE.Group();
  private gulls: { b: Billboard; phase: number }[] = [];

  /** The rack stands at the back of the pier; the board on show leans on the mid mast, tail on the planks. */
  private surf = new SurfRack3D(new THREE.Vector3(0.82, DECK_Y, -1.05), new THREE.Vector3(2.5, DECK_Y - 0.05, 1.0), -0.16);
  private boatG = new THREE.Group();
  private rodG = new THREE.Group();
  private boatKey = '';
  private hop = 0;
  private bow = new THREE.Vector3();
  private rope!: THREE.Line<THREE.BufferGeometry, THREE.LineBasicMaterial>;

  private cats: HarborCats | null = null;
  private catG = new THREE.Group();
  private catCtx: CanvasRenderingContext2D | null = null;
  private catTex: THREE.CanvasTexture | null = null;
  private catStep = -1;
  private catPen: Parameters<HarborCats['draw']>[0] | null = null;
  private titleCat: Billboard | null = null;
  private oldBox: Billboard | null = null;
  private shake = 0;
  private sign!: THREE.Object3D;
  private span = new THREE.Box3();
  private corner = new THREE.Vector3();
  private festival: Festival3D | null = null;

  mount(s: HarborState): void {
    this.frame = FRAMES[s.mode];
    this.camera.fov = this.frame.fov;
    this.grade.focus = this.frame.focus;
    this.buildLight();
    this.buildLand();
    this.buildPier();
    this.buildProps(s);
    this.rodG.position.set(-2.72, DECK_Y + 0.1, 1.42);
    this.scene.add(this.boatG, this.rodG, this.surf, this.bits);
    // Where the fisher and the cats stand.
    this.scene.add(contactShadow(1.7, 0.75, -1.75, DECK_Y + 0.02, 1.0, 0.5), contactShadow(2.4, 0.7, s.mode === 'title' ? 0.55 : CATS_X, DECK_Y + 0.02, s.mode === 'title' ? 1.4 : CATS_Z - 0.35, 0.4));
    this.refit(s);
    this.dress(s);
    if (s.mode === 'harbor') { this.buildCats(s.cats); this.buildOldBox(s.boxOpen); if (s.festival) this.buildFestival(s.festival); this.buildCup(s.cup); }
    else {
      const cat = this.titleCat = new Billboard(playerCat(s.cat), 0.55, DECK_Y, 1.35, 0.45, 1.05 / CAT_DENSITY); this.scene.add(cat); this.faces.push(cat);
      for (const [name, c] of swish((i) => playerCat(s.cat, { t: i / 5 + 0.01 }))) cat.add2(name, c);
      cat.add2('blink', playerCat(s.cat, { blink: true }));
      this.haenyeo();
    }
  }

  syncState(s: HarborState): void {
    const boats = JSON.stringify(s.boat), same = this.boatKey.startsWith(boats, 1);
    this.refit(s);
    this.dress(s);
    if (same) return;
    this.hop = 1;
    for (let i = 0; i < 44; i++) this.bits.emit((Math.random() - 0.5) * 5, 0.1, BOAT_Z + (Math.random() - 0.5) * 2, (Math.random() - 0.5) * 3, 2 + Math.random() * 4, (Math.random() - 0.5) * 3, { g: 11, life: 0.9, size: 1 + Math.random(), color: i % 3 ? 0xffe6b0 : 0xa8f0f0, power: 1.4 });
  }

  // ---------- the set ----------
  private buildLight(): void {
    const s = this.scene;
    this.rig = lightRig(s, 'sunset', { area: 22 });
    this.water = rigWater('sunset', { w: 300, d: 230, z: -70, posts: POSTS });
    const bed = new THREE.Mesh(new THREE.PlaneGeometry(110, 70), flat(0x1a3044, 1)); bed.rotation.x = -Math.PI / 2; bed.position.set(0, -3, -10);
    s.add(this.water, bed);
    this.embers = new Embers(70, { x: [-13, 15], y: [0.4, 9], z: [-12, 8] }, [0xffa040, 0xffd27a, 0xff7a3a], 0.045, 0.08);
    s.add(this.embers);
  }

  private stand(c: Canvas, x: number, z: number, y: number, scale = 1, self = 0.34): Billboard {
    const b = new Billboard(c, x, y, z, self, scale);
    this.faces.push(b); this.scene.add(b);
    return b;
  }

  private buildLand(): void {
    const s = this.scene;
    // Headland: grass and tangerine trees on hexagonal basalt columns.
    const CX = -7.4, CZ = -13.4;
    const inland = (x: number, z: number) => Math.hypot((x - CX) / 9.4, (z - CZ) / 6.8);
    const hills = (x: number, z: number) => 1.7 + Math.max(0, 1 - inland(x, z)) * 2.5 + Math.sin(x * 0.8) * 0.12 + Math.sin(z * 1.1) * 0.12;
    s.add(ground(21, 16, CX, CZ, (x, z) => (inland(x, z) < 1 ? hills(x, z) : -2.5), grassTex(), 2.2));
    s.add(columns(hexGrid(CX - 12.5, CX + 12.5, CZ - 9, CZ + 9, (x, z) => {
      const d = inland(x, z);
      if (d < 0.86 || d > 1.27) return null;
      return { top: Math.max(-0.4, (1.27 - d) * 5.6 + Math.sin(x * 7.1 + z * 3.7) * 0.4), bottom: -3, tint: 0xf0e4ee };
    })));
    s.add(columns(hexGrid(14, 28, -16, 1, (x, z) => { const d = Math.hypot((x - 21) / 7, (z + 8) / 7); return d > 1 ? null : { top: 0.4 + (1 - d) * 3.4 + Math.sin(x * 5 + z * 9) * 0.35, bottom: -3 }; })));
    const plant = (c: Canvas, x: number, z: number, k: number, self = 0.34) => this.stand(c, x, z, hills(x, z) - 0.12, k, self);
    plant(pineTree(), -9.6, -17.6, 1.35); plant(pineTree(7), -14, -14, 1.25);
    plant(citrusTree(2), -2.9, -13.0, 1.15); plant(citrusTree(5), -6.2, -11.6, 1.05); plant(citrusTree(9), -0.6, -15.4, 0.95); plant(citrusTree(4), -10.8, -10.8, 1.05);
    plant(stoneGrandfather(), -0.7, -11.4, 1.3, 0.42);
    this.stand(pineTree(12), 18.5, -9, 2.8, 1.3); this.stand(citrusTree(3), 21.5, -6.5, 3.2, 1.05);
    const r = rng(12), flower = fromRows(FLOWER, { y: 0xf5d94a, Y: 0xfff0a0, g: 0x3f7a40 });
    for (let i = 0; i < 44; i++) { const a = r() * 6.28, d = 0.2 + r() * 0.66; plant(flower, CX + Math.cos(a) * 9.4 * d, CZ + Math.sin(a) * 6.8 * d, 1.1, 0.45).castShadow = false; }
    // Batdam: a low dry-stone wall.
    const stones = new THREE.InstancedMesh(new THREE.BoxGeometry(0.56, 0.36, 0.42), flat(0x6a6276, 1), 44), m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), one = new THREE.Vector3(1, 1, 1);
    for (let i = 0; i < 44; i++) {
      const u = i % 22, x = -13.8 + u * 0.55 + r() * 0.1, z = -8.9 - Math.sin(u * 0.3) * 0.5;
      stones.setMatrixAt(i, m.compose(new THREE.Vector3(x, hills(x, z) + (i > 21 ? 0.46 : 0.12), z), q.setFromAxisAngle(up, r() * 0.5), one));
    }
    stones.castShadow = stones.receiveShadow = true; s.add(stones);

    // Distant Hallasan and Seongsan, left soft by the tilt-shift.
    const far = (f: (x: number) => number, w: number, d: number, x: number, z: number, color: number) => {
      const g = new THREE.PlaneGeometry(w, d, 72, 24).rotateX(-Math.PI / 2), p = g.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < p.count; i++) { const e = 1 - Math.pow(Math.abs(p.getZ(i)) / (d / 2), 2); p.setY(i, f(p.getX(i)) * Math.max(0, e) - 0.3 + Math.sin(p.getX(i) * 2.1 + p.getZ(i) * 1.7) * 0.25 * e); }
      g.computeVertexNormals();
      const o = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color, roughness: 1, flatShading: true, fog: false })); o.position.set(x, 0, z); s.add(o);
    };
    far((x) => hallasan(x, 0, 38, 15), 76, 26, -12.5, -84, 0xb27a86);
    far((x) => seongsan(x, 0, 9, 5), 19, 12, 25, -62, 0x9a6678);
  }

  private buildPier(): void {
    const s = this.scene;
    s.add(deck(-3.5, 16, -1.6, 1.9, DECK_Y, 3), deck(4.4, 16, -8.6, -1.6, DECK_Y - 0.01, 5));
    const slip = deck(-3.4, 3.4, -1.05, 1.05, DECK_Y - 0.35, 8); slip.rotation.y = -Math.PI / 2; slip.position.set(7.4, 0, 5.0); s.add(slip);
    for (const [x, z, , top] of PILES) s.add(piling(x, z, top));

    const house = shack(); house.position.set(9.6, DECK_Y, -5.6); s.add(house);
    this.smoke.position.set(12.7, DECK_Y + 5.4, -6.9);
    s.add(box(0.7, 1.5, 0.7, flat(0x6a6070), 12.7, DECK_Y + 4.8, -6.9), this.smoke);

    // Lantern line: pier end to the mid mast, on to the shack and out along the slip.
    const post = darkWood([0.2, 1]);
    const mast = (x: number, z: number, h: number) => { s.add(box(0.2, h, 0.2, post, x, DECK_Y + h / 2, z), box(0.34, 0.12, 0.34, post, x, DECK_Y + h, z)); return new THREE.Vector3(x, DECK_Y + h, z); };
    const a = mast(-3.15, 1.2, 5.3), b = mast(3.25, 1.2, 5.3), c = new THREE.Vector3(5.6, DECK_Y + 4.2, -2.8), e = mast(8.5, 8.0, 3.7);
    const runs: [THREE.Vector3, THREE.Vector3, number[], number][] = [[a, b, [16, 0, 0, 18], 0.75], [b, c, [], 0.2], [b, e, [0, 14], 0.7]];
    for (const [p, q, power, sag] of runs) {
      const w = wire(p, q, sag); s.add(w.mesh);
      power.forEach((lum, i) => { const at = w.at((i + 0.42) / power.length); this.lamp(at.x, at.y, at.z, lum); });
    }
    for (let i = 0; i < 5; i++) this.lamp(5.7 + i * 1.95, DECK_Y + 3.05, -2.05);
  }
  private lamp(x: number, y: number, z: number, power = 0): void { const l = new Lantern(x, y, z, power); this.lamps.push(l); this.scene.add(l); }

  /**
   * Change the hour: another light over the same set, and the end of the boathouse behind the pier with `pane` in its
   * lit window. Once.
   */
  private wear(e: HarborEvening): void {
    if (this.worn) return;
    this.worn = true;
    const to = { ...RIGS.sunset, ...e.light };
    Object.assign(this.grade, to.grade, { focus: this.frame.focus });
    new Dusk(this.rig, this.water, this.grade, this.scene.fog as THREE.Fog, RIGS.sunset, to).set(1);
    setRim(this.scene, to.rim.color, to.rim.power, to.rim.dir);
    const s = new THREE.Group(), wall = wood([2, 1.4]), dark = darkWood([1, 1]), W = 5.6, H = 5.4, D = 3.2, win = WINDOW;
    const left = win.x - win.w / 2 + W / 2, right = W / 2 - win.x - win.w / 2, over = H - win.y - win.h / 2, under = win.y - win.h / 2;
    s.add(box(left, H, 0.2, wall, -W / 2 + left / 2, H / 2, 0), box(right, H, 0.2, wall, W / 2 - right / 2, H / 2, 0), box(win.w, over, 0.2, wall, win.x, H - over / 2, 0), box(win.w, under, 0.2, wall, win.x, under / 2, 0));
    s.add(box(0.2, H, D, wall, W / 2, H / 2, -D / 2), box(W + 0.5, 0.3, D + 0.9, dark, 0, H + 0.1, -D / 2 + 0.2), box(0.26, H, 0.3, dark, W / 2, H / 2, 0.04), box(W, 0.3, 0.5, dark, 0, -0.1, 0.1));
    for (const x of [-W / 2 + 0.6, 0, W / 2 - 0.5]) s.add(piling(x, 0, 0.1, -4.4));
    const map = pixTex(e.pane), pane = new THREE.Mesh(new THREE.PlaneGeometry(win.w, win.h), new THREE.MeshBasicMaterial({ map, color: new THREE.Color(0.9, 0.9, 0.9), fog: false }));
    pane.position.set(win.x, win.y, -0.02);
    const glow = halo(0xffb050, 4.4, 0.34), lamp = new THREE.PointLight(0xffb060, 7, 7, 1.7); glow.position.set(win.x, win.y, 0.3); lamp.position.set(win.x, win.y - 0.2, 1.1);
    for (const e2 of [-1, 1]) s.add(box(0.14, win.h + 0.34, 0.3, dark, win.x + e2 * (win.w / 2 + 0.05), win.y, 0.06), box(win.w + 0.24, 0.14, e2 < 0 ? 0.5 : 0.3, dark, win.x, win.y + e2 * (win.h / 2 + 0.07), 0.06));
    s.add(pane, glow, lamp);
    s.position.set(HOUSE.x, DECK_Y, HOUSE.z); s.rotation.y = 0.05;
    this.scene.add(s);
  }

  private dress(s: HarborState): void {
    this.hang(s);
    if (s.mode === 'harbor' && s.evening) this.wear(s.evening);
  }
  /** The bought lanterns, once: from the pier's end past the shack, at the back of the planks. */
  private hang(s: Common): void {
    if (!s.lanterns || this.papers.length) return;
    const post = darkWood([0.2, 1]), y = DECK_Y + 3.85, at = [-0.62, 4.2, 15.6].map((x) => { this.scene.add(box(0.16, 3.9, 0.16, post, x, DECK_Y + 1.95, -1.5)); return new THREE.Vector3(x, y, -1.5); });
    this.papers = [new PaperString(at[0], at[1], 5, 0.6), new PaperString(at[1], at[2], 10, 0.9)];
    this.scene.add(...this.papers);
  }

  private buildProps(st: HarborState): void {
    const s = this.scene, crate = wood([0.5, 0.25]);
    s.add(box(1, 0.9, 1, crate, 12.4, DECK_Y + 0.45, -0.6), box(0.8, 0.7, 0.8, crate, 12.2, DECK_Y + 1.25, -0.7), box(1, 0.9, 1, crate, 13.5, DECK_Y + 0.45, -0.3), box(0.9, 0.8, 0.9, crate, 4.7, DECK_Y + 0.4, -0.7));
    for (const [x, z, c] of [[-3.0, -0.9, 0xf39a2b], [-2.45, -1.2, 0xe0402a], [-2.6, -0.6, 0xf5d94a], [5.5, -0.9, 0xe0402a], [5.9, -0.5, 0xf39a2b]]) { const b = new THREE.Mesh(new THREE.IcosahedronGeometry(0.32, 1), flat(c)); b.position.set(x, DECK_Y + 0.3, z); b.castShadow = true; s.add(b); }
    const net = new THREE.Mesh(new THREE.PlaneGeometry(1.8, 1.5), new THREE.MeshLambertMaterial({ side: THREE.DoubleSide, alphaTest: 0.5, color: 0xd8c8a0, map: tex(makeCanvas(32, 32, (c) => { c.fillStyle = '#fff'; for (let i = 0; i < 32; i += 8) { c.fillRect(i, 0, 1, 32); c.fillRect(0, i, 32, 1); } }), { repeat: [1, 1] }) }));
    net.position.set(-2.1, DECK_Y + 0.6, -1.65); net.castShadow = true; s.add(net);
    // Mooring rope coil and cleat at the pier's edge.
    const hemp = flat(0xd8b478);
    for (let i = 0; i < 3; i++) { const o = new THREE.Mesh(new THREE.TorusGeometry(0.34 - i * 0.05, 0.06, 6, 14), hemp); o.rotation.x = Math.PI / 2; o.position.set(-2.75, DECK_Y + 0.07 + i * 0.1, 1.45); o.castShadow = true; s.add(o); }
    s.add(box(0.5, 0.12, 0.14, flat(0x3a3444), CLEAT.x, DECK_Y + 0.18, CLEAT.z), box(0.16, 0.16, 0.12, flat(0x3a3444), CLEAT.x, DECK_Y + 0.08, CLEAT.z));

    const sign = chalkSign(), sm = pixTex(sign), dark = flat(0x3a2424);
    const board = new THREE.Mesh(new THREE.BoxGeometry(sign.width * U * 0.95, sign.height * U * 0.95, 0.12), [0, 0, 0, 0, 1, 0].map((f) => (f ? new THREE.MeshStandardMaterial({ map: sm, emissiveMap: sm, emissive: 0xffffff, emissiveIntensity: 0.5 }) : dark)));
    board.position.set(4.75, DECK_Y + 2.1, 1.2); board.castShadow = true; s.add(this.sign = board);
    s.add(box(0.12, 2.9, 0.12, dark, 6.1, DECK_Y + 1.45, 1.12), box(2.9, 0.12, 0.12, dark, 4.7, DECK_Y + 2.85, 1.12));

    const pose = (p: string) => person(st.avatar, p);
    this.player = this.stand(pose('idle0'), -1.75, 0.95, DECK_Y, 1.3 / SPRITE_DENSITY, 0.42).add2('idle0', pose('idle0')).add2('idle1', pose('idle1')).add2('blink', pose('blink'));

    const gull = fromRows(GULL, GULL_PAL);
    for (const [x, y, z] of [[-3.15, DECK_Y + 5.36, 1.25], [8.5, DECK_Y + 3.76, 8.0]]) this.gulls.push({ b: this.stand(gull, x, z, y, 1.15, 0.4), phase: x });
  }

  /** Title only: a haenyeo resting on her tewak float. */
  private haenyeo(): void {
    this.diver.position.set(-8.6, 0, 4.4);
    const her = new Billboard(person(DIVER, 'idle0'), 0, -1.0, 0, 0.42, 0.95 / SPRITE_DENSITY); her.castShadow = false; this.faces.push(her);
    const float = new THREE.Mesh(new THREE.IcosahedronGeometry(0.32, 1), new THREE.MeshStandardMaterial({ color: 0xff7a2a, emissive: 0x7a2a08, flatShading: true })); float.position.set(0.8, 0.1, 0.25);
    this.diver.add(her, float); this.scene.add(this.diver);
  }

  /** Rebuild what changed: the surfboards, or the moored boat and the rod. */
  private refit(s: Common): void {
    this.surf.sync(s.boards, s.surfboard);
    const key = JSON.stringify([s.boat, s.rodLevel]); // boat first: syncState compares that part
    if (key === this.boatKey) return;
    this.boatKey = key;
    disposeTree(this.boatG); this.boatG.clear();
    const art: BoatArt = playerBoat(s.boat), hull = boatHull(art);
    this.boatG.add(hull);
    // The rod leans on the lantern mast beside the fisher, line reeled in.
    if (this.rodG.children.length === 0) this.faces.push(this.rodG);
    disposeTree(this.rodG); this.rodG.clear();
    const c = rod(s.rodLevel); c.getContext('2d')!.clearRect(55, 0, 9, 26);
    const m = pixTex(c), g = new THREE.PlaneGeometry(c.width * U, c.height * U); g.translate((c.width / 2 - 4) * U, (22 - c.height / 2) * U, 0);
    const pole = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ map: m, alphaTest: 0.5, side: THREE.DoubleSide, emissive: 0xffffff, emissiveMap: m, emissiveIntensity: 0.4 }));
    pole.scale.setScalar(1.05); pole.rotation.z = 1.42; pole.castShadow = true;
    this.rodG.add(pole);
    this.bow.set((art.w / 2 - 4) * U, 0.55, 0);
    if (!this.rope) {
      this.rope = new THREE.Line(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(13 * 3), 3)), new THREE.LineBasicMaterial({ color: 0xe8c88c }));
      this.rope.frustumCulled = false; this.scene.add(this.rope);
    }
  }

  // ---------- cats ----------
  private buildCats(cats: HarborCats): void {
    this.cats = cats;
    const c = makeCanvas(CATS.w * CAT_DENSITY, CATS.h * CAT_DENSITY), ctx = this.catCtx = c.getContext('2d')!, k = U * CATS.scale;
    ctx.scale(CAT_DENSITY, CAT_DENSITY);
    const pen = {
      fillStyle(col: number, a = 1) { ctx.fillStyle = rgba(col, a); return pen; },
      fillRect(x: number, y: number, w: number, h: number) { ctx.fillRect(x - CATS.x, y - CATS.y, w, h); return pen; },
    };
    this.catPen = pen as unknown as typeof this.catPen;
    const map = this.catTex = pixTex(c);
    const g = new THREE.PlaneGeometry(CATS.w * k, CATS.h * k);
    g.translate((CATS.x + CATS.w / 2 - CATS.mid) * k, (CATS.deck - CATS.y - CATS.h / 2) * k, 0);
    const plane = new THREE.Mesh(g, rimLit(new THREE.MeshLambertMaterial({ map, transparent: true, alphaTest: 0.1, side: THREE.DoubleSide, emissive: 0xffffff, emissiveMap: map, emissiveIntensity: 0.55 })));
    plane.castShadow = true;
    // The painter draws the cooler's front; a solid box behind it gives it a lid and sides.
    const at = ((cats.mode === 1 || cats.mode === 3 ? 296 : 273) + 8 - CATS.mid) * k;
    const chest = box(15.6 * k, 8 * k, 0.8, flat(0xdfe6ea), at, 4 * k, -0.43), lid = box(15.8 * k, 2.6 * k, 0.86, flat(0x3aa6b0), at, 9.2 * k, -0.45);
    this.catG.add(plane, chest, lid);
    this.catG.position.set(CATS_X, DECK_Y, CATS_Z);
    // On fishing days he fishes off the side the boat leaves open.
    if (cats.mode === 2) this.catG.scale.x = -1;
    this.scene.add(this.catG); this.faces.push(this.catG);
    this.paintCats();
  }
  private paintCats(): void {
    this.catCtx!.clearRect(0, 0, CATS.w, CATS.h);
    this.cats!.draw(this.catPen!, this.t);
    this.catTex!.needsUpdate = true;
  }

  /** Where a point of the 2D dock's cat strip shows up on screen, in Phaser world pixels. */
  fromStrip(x: number, y: number): { x: number; y: number } {
    const k = U * CATS.scale;
    return this.view ? toPhaser(this.catG.localToWorld(new THREE.Vector3((x - CATS.mid) * k, (CATS.deck - y) * k, 0)), this.camera, this.view) : { x, y };
  }
  /** The other way: what a Phaser world point points at, on the cats' plane. */
  toStrip(px: number, py: number): { x: number; y: number } {
    if (!this.view) return { x: px, y: py };
    const v = this.view, k = U * CATS.scale, eye = this.catG.worldToLocal(this.camera.position.clone());
    const far = this.catG.worldToLocal(new THREE.Vector3(((px - v.x) / v.w) * 2 - 1, 1 - ((py - v.y) / v.h) * 2, 0.5).unproject(this.camera));
    const p = eye.lerp(far, eye.z / (eye.z - far.z));
    return { x: CATS.mid + p.x / k, y: CATS.deck - p.y / k };
  }

  /** The cat under a Phaser world point, if any (with a little slack for small paws). */
  catAt(px: number, py: number): CatKind | null {
    if (!this.cats || !this.view) return null;
    const boxes = this.cats.info().hitboxes;
    for (const kind of ['queen', 'tom'] as const) {
      const r = boxes[kind];
      if (!r) continue;
      const a = this.fromStrip(r.x, r.y), b = this.fromStrip(r.x + r.w, r.y + r.h);
      if (px >= Math.min(a.x, b.x) - 1 && px <= Math.max(a.x, b.x) + 1 && py >= a.y - 1 && py <= b.y + 1) return kind;
    }
    return null;
  }

  // ---------- the old box ----------
  private buildOldBox(open: boolean): void {
    const { x, z, crate } = OLD_BOX, y = DECK_Y + crate, art = paintOldBox(open), k = 0.62, w = art.width * U * k, h = art.height * U * k;
    const stand = box(1.3, crate, 0.95, wood([0.5, 0.25]), x, DECK_Y + crate / 2, z);
    stand.rotation.y = 0.12;
    this.oldBox = this.stand(art, x, z + 0.24, y, k, 0.34);
    // A tin body behind the painted front gives it a top and a side.
    this.scene.add(stand, box(w * 0.9, h * 0.82, 0.42, flat(0x46543f), x, y + h * 0.41, z), contactShadow(w * 1.2, 0.8, x, y + 0.01, z, 0.5));
  }
  /** The champions' cup on its counter, and the tournament's banner over the pier. */
  private buildCup(cup: HarborCup): void {
    if (cup.titles) {
      const { x, z, scale } = CUP_COUNTER;
      this.stand(counterCanvas(cup.titles, COUNTER_TALL), x, z, DECK_Y, scale, 0.4);
      this.scene.add(contactShadow(1.3, 0.6, x, DECK_Y + 0.02, z, 0.5));
    }
    if (cup.banner) this.stand(bannerCanvas(), 0, CUP_BANNER.z, cup.low ? CUP_BANNER.low : CUP_BANNER.y, CUP_BANNER.scale, 0.5);
  }
  // ---------- festival ----------
  /** The morning of a festival, around the pier's end: strings overhead, and a stall going up behind the pier. */
  private buildFestival(dress: FestivalDress): void {
    const f = this.festival = new Festival3D(dress, { tint: 0xf0c8b0, power: 0.85, seed: 4 }), p = (x: number, z: number, y = DECK_Y) => new THREE.Vector3(x, y, z);
    f.floor([-4.4, 4.4], [-6.4, -1.7], DECK_Y - 0.02);
    f.stall(p(-2.3, -4), 0.95).heart(p(2.6, -5), 0.8).planter(p(3.4, -2.1), 0.8).boards(p(0.2, -5.2), 0.8);
    f.crowd([{ at: p(2.95, -3), scale: 0.95 }]);
    const poles = [f.mast(p(-4.2, -2.2), 7), f.mast(p(4.3, -2.2), 7), f.mast(p(-4.3, -6.1), 7.4), f.mast(p(4.3, -6.1), 7.4)];
    f.string(poles[0], poles[1], { count: 9, sag: 0.8, scale: 0.8 }).string(poles[2], poles[3], { count: 9, sag: 0.9, scale: 0.8 });
    f.petalsIn(p(0, -1, 6), new THREE.Vector3(12, 9, 8), 34);
    this.scene.add(f.finish());
  }

  /** Where the boat, the shop's sign and the surfboards are on the screen, in Phaser's world. */
  doors(): Record<HarborDoor, { x: number; y: number; w: number; h: number }> | null {
    return this.view ? { boat: this.onScreen(this.boatG), shop: this.onScreen(this.sign), rack: this.onScreen(this.surf) } : null;
  }
  private onScreen(o: THREE.Object3D): { x: number; y: number; w: number; h: number } {
    const { min, max } = this.span.setFromObject(o), at = [0, 1, 2, 3, 4, 5, 6, 7].map((i) => toPhaser(this.corner.set(i & 1 ? max.x : min.x, i & 2 ? max.y : min.y, i & 4 ? max.z : min.z), this.camera, this.view!));
    const xs = at.map((p) => p.x), ys = at.map((p) => p.y), x = Math.min(...xs), y = Math.min(...ys);
    return { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y };
  }

  rattleBox(): void { this.shake = OLD_BOX_RATTLE.rattleSec; }
  /** Where the old box is on the screen, in Phaser's world. */
  boxRect(): { x: number; y: number; w: number; h: number } | null {
    if (!this.oldBox || !this.view) return null;
    const g = this.oldBox.geometry.parameters, at = (x: number, y: number) => toPhaser(this.oldBox!.localToWorld(new THREE.Vector3(x, y, 0)), this.camera, this.view!);
    const a = at(-g.width / 2, g.height), b = at(g.width / 2, 0);
    return { x: a.x - 1, y: a.y - 1, w: b.x - a.x + 2, h: b.y - a.y + 2 };
  }
  boxAt(px: number, py: number): boolean {
    const r = this.boxRect();
    return !!r && px >= r.x && px <= r.x + r.w && py >= r.y && py <= r.y + r.h;
  }

  // ---------- every frame ----------
  update(dt: number, v: PhaserView): void {
    this.view = v;
    this.t += dt;
    const t = this.t, f = this.frame, cam = this.camera;
    const drift = v.reducedMotion ? 0 : Math.sin(t * 0.16) * 0.012;
    this.aim.setFromVector3(this.arm.subVectors(f.eye, f.at));
    this.aim.theta += v.look.x * f.sway + drift; this.aim.phi += v.look.y * f.nod;
    cam.position.setFromSpherical(this.aim).add(f.at);
    cam.lookAt(f.at);
    const aspect = v.w / v.h;
    if (cam.aspect !== aspect) { cam.aspect = aspect; cam.updateProjectionMatrix(); }
    cam.updateMatrixWorld();

    const yaw = Math.atan2(cam.position.x - f.at.x, cam.position.z - f.at.z);
    for (const o of this.faces) o.rotation.y = yaw;
    this.player.frame(t % 3.7 < 0.13 ? 'blink' : Math.floor(t * 1.8) % 2 ? 'idle1' : 'idle0');
    if (this.oldBox) {
      this.shake = Math.max(0, this.shake - dt);
      this.oldBox.position.x = OLD_BOX.x + (this.shake > 0 ? Math.sin(this.shake * 60) * 0.03 : 0);
    }
    this.titleCat?.frame(t % 4.9 < 0.14 ? 'blink' : `s${Math.floor(t * 5) % 8}`);
    const step = Math.floor(t * (this.cats?.lively() ? 30 : 12));
    if (this.cats && step !== this.catStep) { this.catStep = step; this.paintCats(); }
    for (const g of this.gulls) g.b.scale.x = Math.sin(t * 0.31 + g.phase * 2) > 0.2 ? -1 : 1;

    this.diver.position.y = Math.sin(t * 1.2 + 2) * 0.09;

    this.hop = Math.max(0, this.hop - dt * 1.6);
    const b = this.boatG;
    b.position.set(-0.55 + Math.sin(t * 0.5) * 0.1, Math.sin(t * 1.4) * 0.07 + Math.sin(this.hop * Math.PI) * 0.6, BOAT_Z);
    b.rotation.set(Math.sin(t * 0.9) * 0.03, 0.06, Math.sin(t * 1.1) * 0.025);
    b.updateMatrixWorld();
    this.moor();

    for (let i = 0; i < this.lamps.length; i++) this.lamps[i].tick(t, i);
    for (const p of this.papers) p.tick(v.reducedMotion ? 0 : t);
    this.festival?.tick(t, v.reducedMotion);
    if (Math.random() < dt * 2.4) this.smoke.puff(0, 0, 0, 0.32, 0.6);
    this.smoke.tick(dt, t); this.bits.tick(dt);
    waterTime(this.water, t);
  }
  private tie = new THREE.Vector3();
  private moor(): void {
    const from = this.boatG.localToWorld(this.tie.copy(this.bow)), p = this.rope.geometry.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i <= 12; i++) { const k = i / 12; p.setXYZ(i, from.x + (CLEAT.x - from.x) * k, from.y + (DECK_Y + 0.22 - from.y) * k - Math.sin(k * Math.PI) * 0.3, from.z + (CLEAT.z - from.z) * k); }
    p.needsUpdate = true;
  }
  tickPoints(px: number): void { this.embers.tick(this.t, px); }
  dispose(): void { this.cats = null; }
}

const CLEAT = new THREE.Vector3(2.5, 0, 1.6);
/** Pier pilings: x, z, radius, top. The first ones also ring with foam. */
const PILES: [number, number, number, number][] = [
  ...[-3.2, 0.9, 5.2, 9.7, 14.2].flatMap((x): [number, number, number, number][] => [[x, 1.95, 0.24, DECK_Y + (x < 0 ? 0.75 : -0.1)], [x, -1.65, 0.24, DECK_Y + 0.25]]),
  [6.2, 8.4, 0.24, DECK_Y + 0.2], [8.6, 8.4, 0.24, DECK_Y + 0.2], [6.2, 5.0, 0.24, DECK_Y + 0.2], [8.6, 5.0, 0.24, DECK_Y + 0.2],
  [4.8, -8.5, 0.24, DECK_Y], [10, -8.5, 0.24, DECK_Y], [15.6, -8.5, 0.24, DECK_Y],
];
const POSTS = PILES.map(([x, z, r]): [number, number, number] => [x, z, r]);
