// Night Beach Grill in 3D: a boardwalk tilting back to moonlit water, paper lanterns, the cats on their
// crates, and one real grill per upgrade tier. Phaser still draws the chef, guests, fillets, cook bars and
// every popup on top, so the set is laid out in Phaser pixels: the fillets lie on the plane z = 0, and the
// grate, the terrace and the props are placed by where they must show up on screen.
import * as THREE from 'three';
import type { Reflector } from 'three/examples/jsm/objects/Reflector.js';
import { SEASONING_COLORS, TOPPING_COLORS } from '../config/cookingData';
import type { CatCosmetics } from '../config/catCosmeticsData';
import { FRUITS, fruitById, type FruitId } from '../config/fruitStandData';
import type { WallItem } from '../config/regularsData';
import type { GrillLevel } from '../config/upgradeData';
import type { SurfboardDesign } from '../state/GameState';
import { GRATE_Y, GRILL_LAYOUTS } from '../ui/cooking/grillTierArt';
import { STAND_AT } from '../ui/cooking/juicerStand';
import { fruitIcon } from '../ui/fruit/fruitArt';
import { paintStand } from '../ui/fruit/standArt';
import { WALL_AT, wallCanvas, wallKey } from '../ui/regulars/wallArt';
import { drawBoard, shapeOf } from '../ui/surf/boardArt';
import type { FestivalDress } from '../ui/festival/state';
import type { Backdrop3D, PhaserView } from './backdrop';
import { coals, WOOD } from './art/backdrops';
import { CAT_DENSITY, playerCat, queenCat, swish } from './art/gameArt';
import { type Canvas, fromRows, glow, makeCanvas, planks, puff, rng, speckle } from './art/sprites';
import { Festival3D } from './festival3d';
import { Billboard, box, columns, darkWood, Embers, flat, type Grade, halo, hexGrid, Lantern, makeWater, pixTex, setRim, skyDome, tex, U, voxels, waterTime, wire, wood } from './kit3d';
import { disposeTree } from './RenderCore';
import { WindowCamera } from './windowCamera';

/** How hard the coals glow against the HD-2D demo (1 = demo). Kept low so the fillets' cook colours stay true. */
export const COAL_GLOW = 0.8;

export interface GrillSetState {
  level: GrillLevel;
  /** False on an empty night: the grill stays cold and shut. */
  lit: boolean;
  /** Where the lid is when the set appears (it must not swing on a graphics switch). */
  lidClosed: boolean;
  cat: CatCosmetics;
  surfboard: SurfboardDesign | null;
  /** The fruit squeezing stand and how full its jug is (0-1), or null without one. */
  juicer: { fruit: FruitId; level: number } | null;
  neon: HTMLCanvasElement | null;
  /** Tonight's festival, set up along the back of the terrace, or null on an ordinary night. */
  festival: FestivalDress | null;
  /** What the regulars gave you, in the order it hangs. */
  wall: WallItem[];
}
/** What the scene hands over every frame. */
export interface GrillLive {
  /** 0 at the open-lid floor, 1 at full heat. */
  heat: number;
  lidClosed: boolean;
  /** Seconds left on the locked-lid rattle. */
  rattle: number;
  /** A fillet is lying on slot i (never how far it has cooked). */
  loaded: boolean[];
  /** How visible the guest in seat i is, 0..1. */
  guests: number[];
}

// ---------- layout ----------
const OX = 248, OY = GRATE_Y + 3; // the fillets' centre line
/** The eye at rest: 17 units in front of the fillets, high enough to put the horizon at Phaser y 38. */
const EYE = { up: 6.1, back: 17 };
const EX = (240 - OX) * U, EY = (OY - 135) * U + EYE.up;
const FLOOR = -3.6, TERRACE = -2.7, SEA = -6;
/** The point at depth z that shows up at Phaser (px, py). */
const at = (px: number, py: number, z: number): THREE.Vector3 => {
  const k = (EYE.back - z) / EYE.back;
  return new THREE.Vector3(EX + ((px - OX) * U - EX) * k, EY + ((OY - py) * U - EY) * k, z);
};
/** The point on a level surface y that shows up at Phaser (px, py). */
const onLevel = (px: number, py: number, y: number): THREE.Vector3 => at(px, py, EYE.back - (EYE.back * (y - EY)) / ((OY - py) * U - EY));

const TERRACE_FRONT = onLevel(0, 122, TERRACE).z, TERRACE_BACK = onLevel(0, 100, TERRACE).z;
const SEATS = [84, 240, 396], CHEF = { x: 162, y: 116 };

const IRON = 0x35313c;
const iron = () => new THREE.MeshStandardMaterial({ color: IRON, roughness: 0.55, metalness: 0.3 });
const steel = () => new THREE.MeshStandardMaterial({ color: 0xb8b2c0, roughness: 0.4, metalness: 0.35 });
const glowing = () => new THREE.MeshBasicMaterial({ color: 0xffffff });

/** Boards running away from the viewer, laid in staggered lengths. */
function planking(x0: number, x1: number, z0: number, z1: number, y: number, seed: number): THREE.InstancedMesh {
  const r = rng(seed), bw = 0.92, len = 5.4;
  const cells: [number, number, number][] = [];
  for (let i = 0, x = x0 + bw / 2; x < x1; x += bw, i++) {
    for (let a = z0 - r() * len; a < z1; a += len) { const s = Math.max(a, z0), e = Math.min(a + len, z1); if (e - s > 0.2) cells.push([x, (s + e) / 2, e - s - 0.05]); }
  }
  const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(bw * 0.94, 0.2, 1), new THREE.MeshStandardMaterial({ map: tex(planks(WOOD, 16, 64, 64, seed)), roughness: 0.82 }), cells.length);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), c = new THREE.Color();
  cells.forEach(([x, z, l], i) => {
    q.setFromEuler(e.set(0, 0, (r() - 0.5) * 0.025));
    m.compose(new THREE.Vector3(x, y - 0.1 + (r() - 0.5) * 0.04, z), q, new THREE.Vector3(1, 1, l));
    mesh.setMatrixAt(i, m); mesh.setColorAt(i, c.setHSL(0.09 + r() * 0.03, 0.34, 0.62 + r() * 0.3));
  });
  mesh.castShadow = mesh.receiveShadow = true;
  return mesh;
}

/** Soft dark patch that grounds a Phaser sprite on the set. */
function contact(map: THREE.Texture, w: number, d: number): THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial> {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map, color: 0x000000, transparent: true, opacity: 0, depthWrite: false }));
  m.renderOrder = 6;
  return m;
}

/**
 * The fruit squeezing stand, built in Phaser px: x from its middle, y up from the deck, z toward the viewer.
 * Same parts and places as the pixel stand (ui/fruit/standArt).
 */
class JuiceStand extends THREE.Group {
  private juice: THREE.Mesh<THREE.CylinderGeometry, THREE.MeshStandardMaterial>;
  private top: THREE.Mesh<THREE.CircleGeometry, THREE.MeshStandardMaterial>;
  private fruit: Billboard[] = [];

  constructor() {
    super();
    const art = paintStand({ tint: null, fill: 0 });
    const cut = (x: number, y: number, w: number, h: number) => pixTex(makeCanvas(w, h, (c) => c.drawImage(art, -x, -y)));
    // Cart: planked front with its chalkboard, counter, feet.
    const side = darkWood([0.4, 0.3]), front = new THREE.MeshStandardMaterial({ map: cut(5, 65, 66, 15), roughness: 0.85 });
    this.add(box(66, 16, 24, [side, side, side, side, front, side], 0, 11, 0), box(74, 4, 30, wood([1.4, 0.4]), 0, 21, 0));
    for (const x of [-28, 28]) this.add(box(6, 3, 22, side, x, 1.5, 0));
    // Awning: striped cloth sloping to a scalloped edge, on four posts.
    for (const x of [-31, 31]) for (const z of [-12, 5]) this.add(box(3, z > 0 ? 52 : 55, 3, wood([0.1, 1]), x, z > 0 ? 49 : 50.5, z));
    const cloth = new THREE.MeshStandardMaterial({ map: cut(2, 4, 72, 5), roughness: 0.9 });
    const roof = box(74, 1.5, 24, cloth, 0, 77, -4); roof.rotation.x = 0.16; this.add(roof);
    const hem = new THREE.Mesh(new THREE.PlaneGeometry(74, 7), new THREE.MeshStandardMaterial({ map: cut(2, 7, 72, 8), alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.9 }));
    hem.position.set(0, 72, 8); this.add(hem);
    // Lever press.
    const drum = (r0: number, r1: number, h: number, m: THREE.Material, x: number, y: number, z = 0) => { const o = new THREE.Mesh(new THREE.CylinderGeometry(r0, r1, h, 16), m); o.position.set(x, y, z); o.castShadow = true; this.add(o); return o; };
    const metal = steel(), dark = flat(0x5c6880, 0.5);
    this.add(box(20, 3, 14, dark, -19, 24.5, 0), box(3, 33, 3, metal, -12, 40, -2), box(15, 3, 4, dark, -18, 55, -2));
    drum(6.5, 5, 7, metal, -20, 33); drum(1.6, 1.6, 10, metal, -20, 47); drum(4.5, 4.5, 2, dark, -20, 42);
    const arm = rod(v3(-25, 55, -1), v3(-31, 65, 7), 1, metal); this.add(arm, rod(v3(-31, 65, 7), v3(-33, 69, 10), 1.8, flat(0xe0503c, 0.5)));
    // Fruit waiting beside it.
    for (const [x, z] of [[-3, 6], [-10, 11]]) {
      const b = new Billboard(fruitIcon(FRUITS[0].id), x, 23, z, 0.35, 8);
      for (const f of FRUITS) b.add2(f.id, fruitIcon(f.id));
      this.fruit.push(b); this.add(b);
    }
    // The giant jug: juice inside a glass shell, with a rim, a foot, a handle and two glints.
    const X = 14, R = 12, Y = 23, H = 37, Z = 1;
    this.juice = new THREE.Mesh(new THREE.CylinderGeometry(R - 1, R - 1, 1, 24).translate(0, 0.5, 0), new THREE.MeshStandardMaterial({ roughness: 0.35 }));
    this.juice.position.set(X, Y + 1.5, Z); this.juice.castShadow = true;
    this.top = new THREE.Mesh(new THREE.CircleGeometry(R - 1, 24).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ roughness: 0.3 }));
    const glass = new THREE.MeshStandardMaterial({ color: 0xbfe6ee, emissive: 0x7fb4c4, emissiveIntensity: 0.3, transparent: true, opacity: 0.3, roughness: 0.1, depthWrite: false, side: THREE.DoubleSide });
    const edge = new THREE.MeshStandardMaterial({ color: 0xe4fafc, emissive: 0x9accd6, emissiveIntensity: 0.45, roughness: 0.15 });
    const shell = new THREE.Mesh(new THREE.CylinderGeometry(R - 1.5, R, H, 28, 1, true), glass); shell.position.set(X, Y + H / 2, Z); shell.renderOrder = 4;
    const ring = (r: number, tube: number, y: number) => { const o = new THREE.Mesh(new THREE.TorusGeometry(r, tube, 6, 28).rotateX(Math.PI / 2), edge); o.position.set(X, y, Z); return o; };
    const handle = new THREE.Mesh(new THREE.TorusGeometry(8, 1.3, 8, 20, Math.PI).rotateZ(-Math.PI / 2), edge); handle.position.set(X + R - 1, Y + H * 0.52, Z);
    const glint = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.75, depthWrite: false });
    for (const [x, w, h] of [[-7, 1.6, 26], [-4.4, 0.8, 16]]) { const g = new THREE.Mesh(new THREE.PlaneGeometry(w, h), glint); g.position.set(X + x, Y + 6 + h / 2, Z + R - 1); g.renderOrder = 5; this.add(g); }
    this.add(this.juice, this.top, shell, ring(R - 1.4, 0.8, Y + H), ring(R, 0.9, Y + 1), handle);
  }

  set({ fruit, level }: { fruit: FruitId; level: number }): void {
    const tint = fruitById(fruit).tint;
    this.juice.visible = this.top.visible = level > 0;
    this.juice.scale.y = Math.max(0.01, level * 32);
    this.top.position.set(this.juice.position.x, this.juice.position.y + level * 32 + 0.1, this.juice.position.z);
    // Lit from within a little, so the juice keeps its colour under the moon.
    for (const [m, k] of [[this.juice.material, 0], [this.top.material, 0.45]] as const) { m.color.setHex(tint).lerp(new THREE.Color(0xffffff), k); m.emissive.copy(m.color); m.emissiveIntensity = 0.32; }
    this.fruit.forEach((b) => b.frame(fruit));
  }
}

// ---------- the three grills ----------
interface GrillModel {
  root: THREE.Group;
  /** k: 0 open, 1 closed. */
  lid(k: number): void;
  lidRoot: THREE.Object3D;
  beds: THREE.MeshBasicMaterial[];
  vents: THREE.MeshBasicMaterial[];
  lumps: THREE.MeshStandardMaterial;
  flames: THREE.InstancedMesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
  flameAt: { x: number; z: number; phase: number }[];
  shades: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>[];
  /** Where smoke seeps out while the lid is shut. */
  seeps: THREE.Vector3[];
  /** Thermometer needle on the lid. */
  needle: THREE.Object3D | null;
}

/** Half depth of the fire at x, for each grill's outline (0 = outside). */
type Outline = (x: number) => number;

/** Coals, grate, flames and slot shade shared by every tier. */
function fire(root: THREE.Group, level: GrillLevel, half: number, depth: number, outline: Outline, round: boolean): Pick<GrillModel, 'beds' | 'lumps' | 'flames' | 'flameAt' | 'shades'> {
  const slots = GRILL_LAYOUTS[level].slotX.map((x) => (x - OX) * U);
  const beds: THREE.MeshBasicMaterial[] = [];
  const bedY = level === 1 ? -0.46 : -0.78; // the camping grill is shallow
  for (let i = 0; i < 4; i++) {
    const m = new THREE.MeshBasicMaterial({ map: pixTex(coals(Math.round(half * 28), Math.round(depth * 28), i)), transparent: true, depthWrite: i === 0 });
    const g = round ? new THREE.CircleGeometry(1, 40) : new THREE.PlaneGeometry(2, 2);
    const p = new THREE.Mesh(g.rotateX(-Math.PI / 2).scale(half, 1, depth), m);
    p.position.y = bedY + i * 0.012; p.renderOrder = i; root.add(p); beds.push(m);
  }
  // Loose lumps on top of the bed.
  const r = rng(level * 11 + 3), n = 16 * slots.length + 8;
  const lumps = new THREE.MeshStandardMaterial({ color: 0x2a1c1e, roughness: 1, emissive: 0xff4a10, emissiveIntensity: 0.4 });
  const pile = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(0.2, 0), lumps, n);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
  for (let i = 0; i < n; i++) {
    const x = (r() * 2 - 1) * (half - 0.35), s = 0.6 + r() * 0.6;
    q.setFromEuler(e.set(i, i * 2, i * 3));
    m4.compose(new THREE.Vector3(x, bedY + 0.03, (r() * 2 - 1) * Math.max(0, outline(x) - 0.3)), q, new THREE.Vector3(s, s * 0.75, s)); pile.setMatrixAt(i, m4);
  }
  root.add(pile);
  // Grate: bars front to back, two cross rods, all just under the fillets.
  const bar = new THREE.MeshStandardMaterial({ color: 0x7c7486, roughness: 0.5, metalness: 0.3 }), count = Math.floor((half * 2 - 0.2) / 0.44);
  const bars = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.04, 0.04, 1, 6).rotateX(Math.PI / 2), bar, count);
  for (let i = 0; i < count; i++) { const x = -half + 0.28 + (i * (half * 2 - 0.56)) / (count - 1); bars.setMatrixAt(i, m4.makeScale(1, 1, Math.max(0.05, outline(x) * 2)).setPosition(x, -0.14, 0)); }
  bars.castShadow = true; root.add(bars);
  for (const z of [-depth * 0.55, depth * 0.55]) { const w = round ? half * 2 * Math.sqrt(1 - 0.55 * 0.55) : half * 2; root.add(box(w, 0.06, 0.07, bar, 0, -0.2, z)); }

  const flameTex = pixTex(fromRows(['...y...', '..yy...', '..ywy..', '.ywwy..', '.ywwwy.', 'ywwwwwy', 'ywWWWwy', '.yWWWy.'], { y: 0xff6a1a, w: 0xffb040, W: 0xfff0b0 }));
  const flameAt = Array.from({ length: slots.length * 4 }, (_, i) => { const x = slots[i % slots.length] + (r() * 2 - 1) * Math.min(2.2, half - 0.6); return { x, z: (r() * 2 - 1) * outline(x) * 0.7, phase: r() * 6.28 }; });
  const flames = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.42, 0.5).translate(0, 0.25, 0), new THREE.MeshBasicMaterial({ map: flameTex, alphaTest: 0.4, side: THREE.DoubleSide }), flameAt.length);
  flames.frustumCulled = false; root.add(flames);

  // A cooking fillet blocks the glare right under it, which also keeps its colour readable.
  const soft = tex(glow(64, 0.9), { smooth: true });
  const shades = slots.map((x) => { const m = contact(soft, 4.4, Math.min(2.5, depth * 2)); m.position.set(x, -0.06, 0); root.add(m); return m; });
  return { beds, lumps, flames, flameAt, shades };
}

/** Rounded profile extruded front to back, resting on y = 0 and centred on z. */
function rounded(w: number, h: number, d: number, rTop: number, rBot: number, mat: THREE.Material): THREE.Mesh {
  const s = new THREE.Shape(), x = w / 2, a = Math.min(rTop, h), b = Math.min(rBot, h);
  s.moveTo(-x + b, 0); s.lineTo(x - b, 0); s.quadraticCurveTo(x, 0, x, b); s.lineTo(x, h - a); s.quadraticCurveTo(x, h, x - a, h); s.lineTo(-x + a, h); s.quadraticCurveTo(-x, h, -x, h - a); s.lineTo(-x, b); s.quadraticCurveTo(-x, 0, -x + b, 0);
  const g = new THREE.ExtrudeGeometry(s, { depth: d - 0.12, bevelEnabled: true, bevelSize: 0.06, bevelThickness: 0.06, bevelOffset: -0.06, bevelSegments: 1, curveSegments: 5 }).translate(0, 0, -d / 2 + 0.06);
  const m = new THREE.Mesh(g, mat); m.castShadow = m.receiveShadow = true;
  return m;
}
function rod(a: THREE.Vector3, b: THREE.Vector3, r: number, mat: THREE.Material): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, a.distanceTo(b), 7), mat);
  m.position.copy(a).add(b).multiplyScalar(0.5); m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize()); m.castShadow = true;
  return m;
}
const v3 = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
/** Wooden grip on two steel posts. */
function grip(w: number, mat: THREE.Material): THREE.Group {
  const g = new THREE.Group();
  g.add(box(w, 0.24, 0.26, mat, 0, 0.34, 0)); for (const s of [-1, 1]) g.add(box(0.14, 0.3, 0.14, steel(), s * w * 0.36, 0.12, 0));
  return g;
}
/** Dial thermometer facing the viewer; the needle turns with the coals. */
function dial(): { root: THREE.Group; needle: THREE.Object3D } {
  const root = new THREE.Group();
  const face = tex(makeCanvas(64, 64, (c) => {
    c.fillStyle = '#8a8496'; c.fillRect(0, 0, 64, 64);
    c.fillStyle = '#f4ecd8'; c.beginPath(); c.arc(32, 32, 26, 0, 7); c.fill();
    c.lineWidth = 7; c.strokeStyle = '#7ab0c8'; c.beginPath(); c.arc(32, 32, 20, 2.5, 4.4); c.stroke();
    c.strokeStyle = '#e0402a'; c.beginPath(); c.arc(32, 32, 20, 5, 6.9); c.stroke();
  }), { smooth: true });
  const m = new THREE.Mesh(new THREE.CircleGeometry(0.42, 20), new THREE.MeshLambertMaterial({ map: face, emissive: 0xffffff, emissiveMap: face, emissiveIntensity: 0.22 }));
  const needle = new THREE.Group(); needle.position.z = 0.03;
  needle.add(new THREE.Mesh(new THREE.PlaneGeometry(0.06, 0.3).translate(0, 0.12, 0), new THREE.MeshBasicMaterial({ color: 0x1a1218 })));
  root.add(m, needle);
  return { root, needle };
}

/** Lv.1: red enamel camping grill on wire legs, set on a low wooden table. */
function campGrill(): GrillModel {
  const root = new THREE.Group(), W = 5.7, D = 2.0;
  const red = new THREE.MeshStandardMaterial({ color: 0xd8543a, roughness: 0.38, metalness: 0.1 }), wire0 = steel();
  const tub = rounded(W, 1.32, D + 0.14, 0.02, 0.5, red); tub.position.y = -2.18; root.add(tub);
  for (const s of [-1, 1]) {
    root.add(box(W + 0.16, 0.62, 0.12, red, 0, -0.52, s * (D / 2 + 0.05)), box(0.12, 0.62, D, red, s * (W / 2 + 0.01), -0.52, 0));
    // Carry handles, then folding wire legs with a cross brace.
    const x = s * (W / 2 + 0.05), o = s * 0.42;
    root.add(rod(v3(x, -0.95, 0.4), v3(x + o, -0.95, 0.4), 0.06, wire0), rod(v3(x, -0.95, -0.4), v3(x + o, -0.95, -0.4), 0.06, wire0), rod(v3(x + o, -0.95, -0.45), v3(x + o, -0.95, 0.45), 0.09, wood()));
    for (const z of [-0.75, 0.85]) root.add(rod(v3(s * 1.7, -2.0, z), v3(s * 1.3, -2.72, z), 0.055, wire0), rod(v3(s * 2.0, -2.0, z), v3(s * 2.55, -2.72, z), 0.055, wire0));
    root.add(rod(v3(s * 1.3, -2.68, 0.85), v3(s * 2.55, -2.68, 0.85), 0.045, wire0));
  }
  root.add(box(W + 0.26, 0.09, 0.09, wire0, 0, -0.19, D / 2 + 0.1)); // bright lip
  const vents: THREE.MeshBasicMaterial[] = [];
  for (let k = -1; k <= 1; k++) { root.add(box(0.72, 0.24, 0.05, flat(0x1a0c0c), k * 1.1, -1.72, D / 2 + 0.08)); const m = glowing(), v = new THREE.Mesh(new THREE.PlaneGeometry(0.56, 0.11), m); v.position.set(k * 1.1, -1.72, D / 2 + 0.12); root.add(v); vents.push(m); }
  // The table: planked top, aprons, legs.
  const top = wood([1.6, 0.5]), leg = darkWood([0.2, 0.4]);
  root.add(box(8.6, 0.24, 3.6, top, 0, -2.86, 0.1), box(8, 0.3, 0.12, darkWood([2, 0.1]), 0, -3.12, 1.6));
  for (const s of [-1, 1]) for (const z of [-1.4, 1.6]) root.add(box(0.36, 0.7, 0.36, leg, s * 3.8, -3.28, z));
  // A paper sack of charcoal and a tangerine wait on the table.
  const sack = box(0.8, 0.95, 0.6, flat(0xc8a878, 1), -3.7, -2.28, 0.2); sack.rotation.y = 0.2; root.add(sack, box(0.5, 0.3, 0.02, flat(0x2a2024), -3.66, -2.3, 0.53));
  const f = fire(root, 1, W / 2 - 0.06, D / 2, () => D / 2, false);

  const lidRoot = new THREE.Group(); lidRoot.position.set(0, -0.42, -D / 2 - 0.08);
  const shell = rounded(W + 0.24, 1.62, D + 0.2, 0.85, 0.02, red); shell.position.set(0, 0, D / 2 + 0.08); lidRoot.add(shell);
  // Underside: a rolled red rim round a sooty inside, seen when the lid stands open.
  const soot = tex(makeCanvas(48, 20, (c) => { const r = rng(4); for (let y = 0; y < 20; y++) for (let x = 0; x < 48; x++) { c.fillStyle = x < 1 || x > 46 || y < 1 || y > 18 ? '#0c0608' : r() < 0.1 + (y / 20) * 0.45 ? '#4a2018' : '#24141a'; c.fillRect(x, y, 1, 1); } }));
  const inside = new THREE.Mesh(new THREE.PlaneGeometry(W - 0.4, D - 0.34).rotateX(Math.PI / 2), new THREE.MeshStandardMaterial({ map: soot, roughness: 1 })); inside.position.set(0, -0.02, D / 2 + 0.08); lidRoot.add(inside);
  const hand = grip(2.1, wood([0.4, 0.1])); hand.position.set(0, 1.58, D * 0.62); lidRoot.add(hand);
  for (const s of [-1, 1]) lidRoot.add(box(0.36, 0.42, 0.08, wire0, s * 2.45, 0.2, D + 0.2));
  for (let k = -1; k <= 1; k++) { const m = glowing(), v = new THREE.Mesh(new THREE.PlaneGeometry(0.6, 0.1), m); v.position.set(k * 0.95, 0.42, D + 0.2); lidRoot.add(v, box(0.76, 0.24, 0.02, flat(0x1a0c0c), k * 0.95, 0.42, D + 0.17)); vents.push(m); }
  root.add(lidRoot);
  return { root, ...f, vents, lidRoot, needle: null, lid: (k) => { lidRoot.rotation.x = -(1 - k) * 1.72; }, seeps: [v3(-2.6, 0.2, D / 2), v3(2.6, 0.2, D / 2), v3(0, 1.1, 0)] };
}

/** Lv.2: the standing black kettle on three legs and two wheels. The lid hangs off the left rim when open. */
function kettleGrill(): GrillModel {
  const root = new THREE.Group(), R = 5.0, D = 2.55;
  const black = new THREE.MeshStandardMaterial({ color: 0x24202c, roughness: 0.28, metalness: 0.35 }), chrome = steel();
  const bowl = new THREE.Mesh(new THREE.SphereGeometry(1, 40, 12, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), black); bowl.scale.set(R + 0.1, 2.0, D + 0.1); bowl.position.y = -0.55; bowl.castShadow = bowl.receiveShadow = true; root.add(bowl);
  const ring = (r: number, y: number, h: number, mat: THREE.Material) => { const m = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, h, 48, 1, true), mat); m.scale.set(r, 1, r * (D / R)); m.position.y = y; m.castShadow = true; return m; };
  const both = black.clone(); both.side = THREE.DoubleSide;
  root.add(ring(R + 0.12, -0.42, 0.42, both));
  const rim = new THREE.Mesh(new THREE.TorusGeometry(1, 0.016, 6, 56).rotateX(Math.PI / 2), chrome); rim.scale.set(R + 0.16, 4, D + 0.16); rim.position.y = -0.2; root.add(rim);
  // Vents low on the bowl.
  const vents: THREE.MeshBasicMaterial[] = [];
  for (let k = -1; k <= 1; k++) { const m = glowing(), v = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.13), m); v.position.set(k * 0.8, -1.55, D * 0.87 + 0.08); v.rotation.x = 0.7; root.add(v); vents.push(m); }
  // Ash catcher on its neck, then legs, shelf wire and wheels.
  const pan = new THREE.Mesh(new THREE.CylinderGeometry(1.25, 1.0, 0.5, 20), chrome); pan.position.set(0, -2.95, 0.3); pan.castShadow = true;
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.5, 10), iron()); neck.position.set(0, -2.6, 0.3); root.add(pan, neck);
  const foot = [v3(-3.5, FLOOR + 0.35, 1.5), v3(3.5, FLOOR + 0.35, 1.5), v3(0.6, FLOOR, -1.9)];
  root.add(rod(v3(-2.3, -1.9, 0.9), foot[0], 0.11, chrome), rod(v3(2.3, -1.9, 0.9), foot[1], 0.11, chrome), rod(v3(0.4, -2.2, -0.7), foot[2], 0.11, chrome), rod(foot[0], foot[1], 0.05, chrome));
  const tyre = new THREE.MeshStandardMaterial({ color: 0x1c181f, roughness: 0.9 });
  for (const s of [-1, 1]) {
    const w = new THREE.Group(); w.position.set(s * 3.62, FLOOR + 0.5, 1.6); w.rotation.y = s * 0.35;
    const t = new THREE.Mesh(new THREE.TorusGeometry(0.4, 0.13, 8, 18), tyre); t.castShadow = true;
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.12, 14).rotateX(Math.PI / 2), chrome); w.add(t, hub, box(0.12, 0.12, 0.2, tyre, 0, 0, 0)); root.add(w);
  }
  root.add(box(0.95, 0.24, 0.5, wood([0.2, 0.1]), R + 0.55, -0.5, 0.2)); // side handle
  const f = fire(root, 2, R - 0.05, D - 0.05, (x) => D * Math.sqrt(Math.max(0, 1 - (x / R) ** 2)), true);

  const lidRoot = new THREE.Group(), dome = new THREE.Group(); lidRoot.add(dome);
  const cap = new THREE.Mesh(new THREE.SphereGeometry(1, 40, 14, 0, Math.PI * 2, 0, Math.PI / 2), both); cap.castShadow = cap.receiveShadow = true; dome.add(cap);
  const lip = new THREE.Mesh(new THREE.TorusGeometry(1, 0.02, 6, 48).rotateX(Math.PI / 2), chrome); dome.add(lip);
  // Two bands of window-light on the enamel.
  const shine = (a: number, b: number, y: number, p: number) => { const m = new THREE.Mesh(new THREE.SphereGeometry(1.006, 14, 2, a, b, y, 0.09), new THREE.MeshBasicMaterial({ color: new THREE.Color(0x9a94b8).multiplyScalar(p), transparent: true, opacity: 0.75 })); dome.add(m); };
  shine(0.55, 0.75, 0.62, 0.9); shine(1.42, 0.16, 0.64, 0.9);
  const damper = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 0.1, 16), chrome); lidRoot.add(damper);
  for (const [x, z] of [[-0.45, 0], [0, 0.45], [0.45, 0], [0, -0.45]]) { const m = glowing(), v = new THREE.Mesh(new THREE.CircleGeometry(0.17, 8).rotateX(-Math.PI / 2), m); v.position.set(x, 0.07, z); damper.add(v); vents.push(m); }
  const hand = grip(2.0, wood([0.4, 0.1])); lidRoot.add(hand);
  const d = dial(); lidRoot.add(d.root);
  root.add(lidRoot);
  // Hung up it is a plain round lid seen half side on; the shape eases over while it flies across.
  const hung = at(156, 187, 1.2), lift = 2.4;
  const lid = (k: number) => {
    const o = 1 - k, r = THREE.MathUtils.lerp;
    const sx = r(2.1, R + 0.2, k), sy = r(1.05, 1.95, k), sz = r(2.1, D + 0.2, k);
    dome.scale.set(sx, sy, sz);
    lidRoot.position.set(hung.x * o, r(-0.18, hung.y, o) + Math.sin(o * Math.PI) * lift, hung.z * o);
    lidRoot.rotation.set(1.3 * o, 0, 0.95 * o);
    hand.position.set(0, sy - 0.06, 0); hand.scale.setScalar(r(0.62, 1, k));
    const n = Math.sqrt(1 - 0.5 * 0.5 - 0.3 * 0.3);
    damper.position.set(sx * 0.5, sy * n + 0.03, sz * 0.3); damper.rotation.set(0.35, 0, -0.32); damper.scale.setScalar(r(0.3, 0.55, k));
    d.root.position.set(-sx * 0.02, sy * 0.52, sz * 0.86 + 0.06); d.root.rotation.x = -0.5; d.root.scale.setScalar(r(0.5, 0.9, k));
  };
  return { root, ...f, vents, lidRoot, needle: d.needle, lid, seeps: [v3(2.6, 1.7, 0.7), v3(-R, -0.1, 0.4), v3(R, -0.1, 0.4)] };
}

/** Lv.3: the basalt charcoal station with a long roll-top lid, firewood niche and a side shelf of tools. */
function stationGrill(): GrillModel {
  const root = new THREE.Group(), W = 15.5, D = 3.3, RAD = 1.92, H = -FLOOR - 0.2;
  const blocks = tex(makeCanvas(96, 48, (c) => {
    c.drawImage(speckle(['#4a4458', '#3e384a', '#5c566a', '#322c3e', '#6c667a'], 96, 9, 0.35), 0, 0);
    for (let row = 0; row < 4; row++) { const y = row * 12; c.fillStyle = '#1a1622'; c.fillRect(0, y + 11, 96, 1); c.fillStyle = '#7a748a'; c.fillRect(0, y, 96, 1); for (let x = (row % 2) * 10; x < 96; x += 20 + ((row * 7) % 5)) { c.fillStyle = '#1a1622'; c.fillRect(x, y, 1, 12); c.fillStyle = '#6e6880'; c.fillRect(x + 1, y + 1, 1, 10); } }
  }), { repeat: [2.6, 1.1] });
  const stone = new THREE.MeshStandardMaterial({ map: blocks, roughness: 0.95 }), ir = iron(), st = steel();
  // Two stone piers and a back wall leave a firewood niche in the middle left.
  const base = (x0: number, x1: number, y0: number, y1: number) => box(x1 - x0, y1 - y0, D + 0.3, stone, (x0 + x1) / 2, (y0 + y1) / 2, 0);
  root.add(base(-W / 2, W / 2, -2.15, -0.95), base(-W / 2, -W / 2 + 1.5, FLOOR, -2.15), base(-1.6, W / 2, FLOOR, -2.15), box(W, H - 1.9, 0.2, flat(0x120c14), 0, -2.8, -D / 2));
  const log = new THREE.CylinderGeometry(0.24, 0.24, 2.4, 8).rotateX(Math.PI / 2), ends = [flat(0xc89a62, 1), flat(0x6a4630, 1)];
  const r = rng(8);
  for (let row = 0; row < 2; row++) for (let i = 0; i < 8 - row; i++) { const m = new THREE.Mesh(log, [ends[1], ends[0], ends[0]]); m.position.set(-5.85 + i * 0.52 + row * 0.26, FLOOR + 0.28 + row * 0.44, 0.2 + r() * 0.4); m.receiveShadow = m.castShadow = true; root.add(m); }
  // Iron firebox rim round the coals.
  for (const s of [-1, 1]) root.add(box(W + 0.2, 0.8, 0.16, ir, 0, -0.58, s * (D / 2 + 0.06)), box(0.22, 0.8, D, ir, s * (W / 2), -0.58, 0));
  root.add(box(W + 0.3, 0.1, 0.12, st, 0, -0.16, D / 2 + 0.12));
  const vents: THREE.MeshBasicMaterial[] = [];
  for (const sx of GRILL_LAYOUTS[3].slotX) {
    const x = (sx - OX) * U; root.add(box(2.3, 0.56, 0.06, ir, x, -1.62, D / 2 + 0.17));
    for (let k = -1; k <= 1; k++) { const m = glowing(), v = new THREE.Mesh(new THREE.PlaneGeometry(0.44, 0.15), m); v.position.set(x + k * 0.64, -1.62, D / 2 + 0.21); root.add(v); vents.push(m); }
  }
  // Side shelf with the tools hung on its front rail.
  const shelf = W / 2 + 1.15;
  root.add(box(2.2, 0.16, 2.6, wood([0.4, 0.5]), shelf, -0.62, 0), box(0.16, 2.9, 0.16, darkWood([0.1, 0.6]), shelf + 0.85, -2.1, 1.1));
  for (let i = 0; i < 3; i++) { const x = shelf - 0.5 + i * 0.5; root.add(rod(v3(x, -0.75, 1.42), v3(x, -1.75, 1.42), 0.045, i === 1 ? wood() : st), box(i === 1 ? 0.24 : 0.3, 0.36, 0.05, i === 1 ? flat(0xd8b878) : st, x, -1.88, 1.42)); }
  const f = fire(root, 3, W / 2 - 0.12, D / 2, () => D / 2, false);

  // Roll-top: a half barrel turning on its own axis, so when open only its back edge shows over the grate.
  const lidRoot = new THREE.Group(); lidRoot.position.y = -0.24;
  const enamel = new THREE.MeshStandardMaterial({ color: 0xb8521c, roughness: 0.42, metalness: 0.15, side: THREE.FrontSide });
  const sooty = new THREE.MeshStandardMaterial({ color: 0x3a2024, roughness: 1, side: THREE.BackSide });
  const LW = W - 0.5, barrel = new THREE.Mesh(new THREE.CylinderGeometry(RAD, RAD, LW, 22, 1, true, 0, Math.PI).rotateZ(Math.PI / 2), enamel); barrel.castShadow = barrel.receiveShadow = true;
  const roll = new THREE.Group(); lidRoot.add(roll); roll.add(barrel, new THREE.Mesh(barrel.geometry, sooty));
  for (const s of [-1, 1]) { const e = new THREE.Mesh(new THREE.CircleGeometry(RAD, 20, 0, Math.PI).rotateY((s * Math.PI) / 2), enamel); e.position.x = (s * LW) / 2; roll.add(e); }
  for (const x of [-LW / 2 + 0.05, -LW / 6, LW / 6, LW / 2 - 0.05]) { const b = new THREE.Mesh(new THREE.TorusGeometry(RAD + 0.01, 0.07, 6, 24, Math.PI).rotateY(Math.PI / 2), ir); b.position.x = x; roll.add(b); }
  const hand = grip(3.4, wood([0.6, 0.1])); hand.position.set(0, RAD * Math.sin(0.55), RAD * Math.cos(0.55)); hand.rotation.x = Math.PI / 2 - 0.55; roll.add(hand);
  const d = dial(); d.root.position.set(LW / 3, RAD * Math.sin(0.75) + 0.05, RAD * Math.cos(0.75) + 0.05); d.root.rotation.x = -0.75; d.root.scale.setScalar(0.95); roll.add(d.root);
  for (const sx of GRILL_LAYOUTS[3].slotX) for (let k = 0; k < 2; k++) {
    const a = 1.05 + k * 0.2, x = (sx - OX) * U, m = glowing();
    const v = new THREE.Mesh(new THREE.PlaneGeometry(0.8, 0.12), m); v.position.set(x, Math.sin(a) * (RAD + 0.03), Math.cos(a) * (RAD + 0.03)); v.rotation.x = -a; roll.add(v); vents.push(m);
  }
  root.add(lidRoot);
  return { root, ...f, vents, lidRoot, needle: d.needle, lid: (k) => { roll.rotation.x = -(1 - k) * 2.62; }, seeps: [v3(-5, 1.5, 0.6), v3(0, 1.5, 0.6), v3(5, 1.5, 0.6)] };
}
const MODELS: Record<GrillLevel, () => GrillModel> = { 1: campGrill, 2: kettleGrill, 3: stationGrill };

// ---------- smoke ----------
/** Soft smoke that keeps the shade it is given, so the doneness cue reads the same as the pixel puffs. */
class CueSmoke extends THREE.Group {
  private pool: { s: THREE.Sprite; vx: number; vy: number; life: number; max: number; a: number; size: number }[] = [];
  private n = 0;
  constructor(count: number) {
    super();
    const maps = [puff(5), puff(11), puff(23)].map((c) => tex(c, { smooth: true }));
    for (let i = 0; i < count; i++) {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: maps[i % 3], transparent: true, depthWrite: false, opacity: 0, rotation: i * 1.7 }));
      s.visible = false; this.add(s); this.pool.push({ s, vx: 0, vy: 0, life: 0, max: 1, a: 0, size: 1 });
    }
  }
  puff(x: number, y: number, z: number, shade: number, a: number, size: number): void {
    const p = this.pool[this.n++ % this.pool.length];
    p.s.position.set(x, y, z); p.s.visible = true; p.s.material.color.set(shade).multiplyScalar(0.72);
    p.vx = (Math.random() - 0.4) * 0.5; p.vy = 1.1 + Math.random() * 0.6; p.life = p.max = 2.2 + Math.random() * 1.2; p.a = a; p.size = size;
  }
  tick(dt: number): void {
    for (const p of this.pool) {
      if (p.life <= 0) continue;
      p.life -= dt;
      if (p.life <= 0) { p.s.visible = false; continue; }
      const k = 1 - p.life / p.max;
      p.s.position.x += p.vx * dt; p.s.position.y += p.vy * dt;
      p.s.scale.setScalar(p.size * (0.7 + k * 2.4)); p.s.material.rotation += dt * 0.2;
      p.s.material.opacity = p.a * Math.min(1, k * 7) * Math.pow(1 - k, 1.3);
    }
  }
}

// ---------- the set ----------
export class GrillBackdrop3D implements Backdrop3D<GrillSetState> {
  readonly scene = new THREE.Scene();
  readonly camera = new WindowCamera(OX, OY);
  readonly grade: Grade = { focus: 0.52, blur: 0.75, exposure: 0.64, sat: 1.12, bloom: 0.42, tint: 0xfff6f0, cool: 0x787c92, warm: 0x90806c };

  private t = 0;
  private heat = 0.35;
  private flare = 0;
  private live: GrillLive = { heat: 0.35, lidClosed: false, rattle: 0, loaded: [], guests: [] };
  private lit = true;
  private level: GrillLevel | 0 = 0;
  private model!: GrillModel;
  private lidK = 0;
  private coal = new THREE.PointLight(0xff7230, 0, 13, 1.6);
  private coalHalo = halo(0xff5a1c, 9, 0);
  private lamps: Lantern[] = [];
  private water!: Reflector;
  private foam!: THREE.Texture;
  private smoke = new CueSmoke(44);
  private wisp = 0;
  private embers: Embers[] = [];
  private coalEmbers: Embers | null = null;
  private cats: { b: Billboard; phase: number }[] = [];
  private shadows: { m: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>; px: number; py: number }[] = [];
  private juicer: JuiceStand | null = null;
  private neon: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial> | null = null;
  private neonHalo: THREE.Sprite | null = null;
  private wall: THREE.Group | null = null;
  private wallShown = '';
  private neonNext = 5;
  private neonBurst = 0;
  private crab!: Billboard;
  private crabRun = { on: false, x: 0, dir: 1, wait: 6, pause: 0 };
  private crabZ = 0;
  private tail!: THREE.Object3D;
  private tailWait = 7;
  private tailT = 0;
  private speaker!: THREE.MeshBasicMaterial;
  private notes: { b: Billboard; life: number }[] = [];
  private noteWait = 1;
  private noteFrom = new THREE.Vector3();
  private m4 = new THREE.Matrix4();
  private col = new THREE.Color();
  private festival: Festival3D | null = null;

  mount(s: GrillSetState): void {
    this.live.lidClosed = s.lidClosed || !s.lit;
    this.lit = s.lit;
    this.buildWorld();
    this.buildProps(s);
    if (s.festival) this.buildFestival(s.festival);
    this.scene.add(this.coal, this.coalHalo, this.smoke);
    this.syncState(s);
    this.lidK = this.live.lidClosed ? 1 : 0;
    this.model.lid(this.lidK);
  }

  syncState(s: GrillSetState): void {
    this.lit = s.lit;
    if (s.juicer) this.juicer?.set(s.juicer);
    this.setWall(s.wall);
    if (s.level === this.level) return;
    if (this.level) { this.scene.remove(this.model.root, this.coalEmbers!); disposeTree(this.model.root); disposeTree(this.coalEmbers!); }
    this.level = s.level;
    this.model = MODELS[s.level]();
    this.model.lid(this.lidK);
    const L = GRILL_LAYOUTS[s.level], half = ((L.right - L.left) / 2) * U;
    this.coalEmbers = new Embers(14 + s.level * 14, { x: [-half + 0.6, half - 0.6], y: [-0.3, 6], z: [-1, 0.8] }, [0xff7a20, 0xffb040, 0xff5a1a], 0.18, 0.075);
    this.coal.distance = 8 + half; this.coalHalo.scale.set(half * 2.3, 4.6, 1);
    this.scene.add(this.model.root, this.coalEmbers);
  }

  /** The cork board on its two posts between the first guest and the cook. */
  private setWall(items: WallItem[]): void {
    const key = wallKey('grill', items);
    if (key === this.wallShown) return;
    this.wallShown = key;
    if (this.wall) { this.scene.remove(this.wall); disposeTree(this.wall); }
    const { x, y, w, h } = WALL_AT.grill, z = onLevel(0, WALL_AT.grill.y + WALL_AT.grill.h, TERRACE).z, map = pixTex(wallCanvas('grill', items)); map.name = key;
    const k = (U * (EYE.back - z)) / EYE.back, p = at(x + w / 2, y + h / 2, z), post = darkWood([0.1, 1]);
    const face = new THREE.Mesh(new THREE.PlaneGeometry(w * k, h * k), new THREE.MeshLambertMaterial({ map, emissive: 0xffffff, emissiveMap: map, emissiveIntensity: 0.3, alphaTest: 0.5 }));
    face.position.copy(p); face.receiveShadow = true;
    // The posts stand behind the painted legs, which end where the terrace starts.
    this.wall = new THREE.Group().add(face, box((w - 1) * k, (h - 4) * k, 0.24, wood([1, 0.6]), p.x, p.y + 2 * k, z - 0.14));
    for (const s of [6.5, w - 6.5]) this.wall.add(box(2.4 * k, h * k, 0.3, post, p.x + (s - w / 2) * k, p.y, z - 0.2));
    this.scene.add(this.wall);
  }

  /** Everything that changes from frame to frame. */
  setLive(l: GrillLive): void { this.live = l; }
  /** The bamboo fan: coals flare and throw sparks. */
  fanned(): void { this.flare = 1; }
  /** One puff of the doneness smoke, at a Phaser point and in the same shade as the pixel puff. */
  cue(px: number, py: number, shade: number): void {
    const p = this.live.lidClosed;
    this.smoke.puff((px - OX) * U, (OY - py) * U, -0.6, shade, p ? 0.42 : 0.2, p ? 1.15 : 0.75);
  }

  private buildWorld(): void {
    const s = this.scene;
    s.fog = new THREE.Fog(0x1c2454, 60, 190);
    const moon = new THREE.Vector3((323 - 240) * U, (135 - 24) * U - EYE.up, -EYE.back);
    s.add(skyDome([0x34306c, 0x20205a, 0x12143e, 0x080a22], moon, 0x8a94bc, 0.00055, 0.05));
    s.add(new THREE.HemisphereLight(0x7488e4, 0x3a2c48, 1.5));
    setRim(s, 0xa8c0ff, 0.5, [0.6, 0.8]);
    // Moonlight, the only light that throws shadows: long ones, toward the viewer.
    const sun = new THREE.DirectionalLight(0xa4b8ff, 2.4); sun.position.set(12, 17, -17); sun.target.position.set(0, FLOOR, -5);
    sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0008; sun.shadow.normalBias = 0.05;
    // Warm lamplight from the shack behind the viewer, so wood and enamel keep their own colours.
    const lamp = new THREE.DirectionalLight(0xffc284, 2.1); lamp.position.set(-7, 12, 16); lamp.target.position.set(0, FLOOR, -4); s.add(lamp, lamp.target);
    Object.assign(sun.shadow.camera, { left: -26, right: 26, top: 22, bottom: -22, near: 1, far: 70 }); s.add(sun, sun.target);

    // Lower deck, one step up to the terrace the guests stand on.
    s.add(planking(-31, 31, TERRACE_FRONT, 7, FLOOR, 4), planking(-34, 34, TERRACE_BACK, TERRACE_FRONT, TERRACE, 9));
    s.add(box(68, 0.34, 0.5, wood([12, 0.12]), 0, TERRACE - 0.12, TERRACE_FRONT + 0.12), box(68, 0.8, 0.2, darkWood([14, 0.4]), 0, (FLOOR + TERRACE) / 2 - 0.1, TERRACE_FRONT));
    // Nothing but dark under the boards, so the seams stay seams.
    const under = new THREE.Mesh(new THREE.PlaneGeometry(68, 7.5 - TERRACE_BACK).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x0a0710 })); under.position.set(0, FLOOR - 0.3, (7.5 + TERRACE_BACK) / 2); s.add(under);
    // Bamboo fascia on the step.
    const cane = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.17, 0.17, 0.66, 6), flat(0xb8964e), 150);
    for (let i = 0; i < 150; i++) { cane.setMatrixAt(i, this.m4.identity().setPosition(-30 + i * 0.4, FLOOR + 0.33, TERRACE_FRONT + 0.2)); cane.setColorAt(i, this.col.setScalar(0.75 + ((i * 37) % 10) / 34)); }
    cane.receiveShadow = true; s.add(cane);

    // Sand, tide line, sea.
    const shore = onLevel(0, 92, SEA).z;
    const sand = new THREE.Mesh(new THREE.PlaneGeometry(190, 40, 60, 14).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: tex(speckle(['#8d8296', '#9a90a4', '#7c7288', '#aaa0b2', '#6e6480'], 64, 4, 0.35), { repeat: [44, 9] }), roughness: 1 }));
    const p = sand.geometry.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i) - 20; p.setY(i, SEA + 0.05 + (z + 20) * 0.045 + Math.sin(x * 0.16) * 0.25 + Math.sin(x * 0.43 + z * 0.5) * 0.12); }
    sand.geometry.computeVertexNormals(); sand.position.z = shore + 20; sand.receiveShadow = true; s.add(sand);
    this.foam = pixTex(makeCanvas(128, 16, (c) => { const r = rng(6); for (let x = 0; x < 128; x++) { const y = 6 + Math.sin(x * 0.147) * 2.4 + Math.sin(x * 0.49) * 1.2; for (let j = 0; j < 9; j++) { const a = j === 0 ? 0.95 : 0.5 - j * 0.055; if (j < 2 || r() < 0.4) { c.fillStyle = `rgba(226,238,255,${a})`; c.fillRect(x, Math.round(y) - j + 4, 1, 1); } } } }));
    this.foam.wrapS = THREE.RepeatWrapping; this.foam.repeat.set(7, 1);
    const wash = new THREE.Mesh(new THREE.PlaneGeometry(190, 7).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: this.foam, transparent: true, depthWrite: false, opacity: 0.8 })); wash.position.set(0, SEA + 0.75, shore - 0.5); wash.name = 'wash'; s.add(wash);
    this.water = makeWater({ w: 420, d: 330, x: 0, z: -190, deep: 0x0c1c48, shallow: 0x1e5288, sun: moon.clone().setY(2.4), sunColor: 0x9aa4c8, alpha: 1, sky: 0x20285e });
    this.water.position.y = SEA; s.add(this.water);

    // Basalt stacks in the shallows either side, and squid boats working the horizon.
    const rock = onLevel(462, 88, SEA), rock2 = onLevel(4, 84, SEA);
    s.add(columns(hexGrid(rock.x - 9, rock.x + 14, rock.z - 9, rock.z + 6, (x, z) => { const d = Math.hypot((x - rock.x - 3) / 11, (z - rock.z) / 8); return d > 1 ? null : { top: SEA - 0.4 + (1 - d) * 9 + Math.sin(x * 5 + z * 9) * 0.7, bottom: SEA - 2, tint: 0x9a96c0 }; }, 1.15)));
    s.add(columns(hexGrid(rock2.x - 9, rock2.x + 5, rock2.z - 6, rock2.z + 5, (x, z) => { const d = Math.hypot((x - rock2.x + 3) / 7, (z - rock2.z) / 5); return d > 1 ? null : { top: SEA - 0.4 + (1 - d) * 5 + Math.sin(x * 3 + z * 7) * 0.6, bottom: SEA - 2, tint: 0x9a96c0 }; }, 1.15)));
    for (const px of [20, 152, 181, 309, 338, 465]) {
      const b = at(px, 47, -330), h = halo(0xd8f4ff, 15, 0.8), hull = new THREE.Mesh(new THREE.BoxGeometry(7, 1.6, 1), new THREE.MeshBasicMaterial({ color: 0x0c0e24, fog: false }));
      h.material.fog = false; h.position.set(b.x, SEA + 3.2, b.z); hull.position.set(b.x, SEA + 0.8, b.z); s.add(h, hull);
    }

    // Lantern strings: one along the back of the terrace, two running forward down the sides.
    const backZ = TERRACE_BACK + 1.2;
    const mast = (px: number, topPy: number, z: number, y: number) => { const top = at(px, topPy, z); s.add(box(0.42, top.y - y, 0.42, darkWood([0.2, 2]), top.x, (top.y + y) / 2, z)); return top; };
    const a = mast(6, 50, backZ, TERRACE), b = mast(474, 50, backZ, TERRACE), m = mast(318, 60, backZ, TERRACE);
    const front = [mast(3, 20, -4, FLOOR), mast(477, 20, -4, FLOOR)];
    const lightAt = new Set([2, 7]);
    let n = 0;
    for (const [from, to, count, sag] of [[a, m, 8, 1.7], [m, b, 4, 1.1], [a, front[0], 2, 0.8], [b, front[1], 2, 0.8]] as const) {
      const w = wire(from, to, sag); s.add(w.mesh);
      for (let i = 0; i < count; i++) {
        const q = w.at((i + 0.5) / count), side = count === 2;
        const l = new Lantern(q.x, q.y, q.z, side && i === 1 ? 26 : !side && lightAt.has(n) ? 60 : 0, side ? 16 : 24);
        l.scale.setScalar(side ? 1.25 : 1.7); this.lamps.push(l); s.add(l); n++;
      }
    }
    this.embers.push(new Embers(40, { x: [-24, 24], y: [-3, 7], z: [-20, 2] }, [0xffc060, 0xd8ff8a], 0.03, 0.09));
    s.add(...this.embers);

    // Thatched eave over the top edge, like the 2D shack.
    const straw = pixTex(makeCanvas(240, 14, (c) => { for (let x = 0; x < 240; x++) { const len = 6 + Math.floor(((Math.sin(x * 1.7) + Math.sin(x * 0.37)) * 0.5 + 1) * 3); c.fillStyle = ['#6a5024', '#544018', '#42300f'][x % 3]; c.fillRect(x, 0, 1, len); c.fillStyle = '#8a6a34'; if (x % 4 === 0) c.fillRect(x, 1, 1, len - 3); } }));
    const eave = new THREE.Mesh(new THREE.PlaneGeometry(31, 14 * 2 * U), new THREE.MeshLambertMaterial({ map: straw, alphaTest: 0.5, emissive: 0x302010 })); eave.position.copy(at(240, 6, 0)); s.add(eave);
  }

  /** Behind the guests and the cook, in the gaps between them. Sized in Phaser px, so the crowd is a little smaller than a guest. */
  private buildFestival(dress: FestivalDress): void {
    const f = this.festival = new Festival3D(dress, { tint: 0xc8b8d8, power: 1.25 });
    const spot = (px: number, py: number) => onLevel(px, py, TERRACE), size = (p: THREE.Vector3, k: number) => (k * (EYE.back - p.z)) / EYE.back;
    for (const [px, k] of [[30, 0.72], [290, 0.8], [452, 0.72]]) { const p = spot(px, 105); f.stall(p, size(p, k)); }
    const mid = spot(123, 105); f.heart(mid, size(mid, 0.72));
    f.crowd([[196, 102, 1], [210, 103, 0], [342, 102, 1], [356, 104, 0], [370, 102, 0], [62, 102, 0], [420, 102, 1]].map(([px, py, stroll]) => { const at = spot(px, py); return { at, scale: size(at, 0.78), stroll: !!stroll }; }));
    const rack = spot(195, 101); f.boards(rack, size(rack, 0.62));
    for (const px of [12, 468]) { const p = spot(px, 119); f.planter(p, size(p, 0.8)); }
    const z = TERRACE_BACK - 3, poles = [-14, 206, 372, 494].map((px) => { const top = at(px, 64, z); return f.mast(top.clone().setY(SEA), top.y - SEA, 1.6); });
    poles.slice(1).forEach((b, i) => f.string(poles[i], b, { count: [9, 7, 5][i], sag: 1.1, scale: size(b, 0.62) }));
    f.petalsIn(v3(0, 3, -12), v3(56, 16, 14), 46);
    f.lamp(at(290, 84, TERRACE_BACK + 4), 40, 18).lamp(at(123, 84, TERRACE_BACK + 5), 34, 16);
    this.scene.add(f.finish());
  }

  private buildProps(st: GrillSetState): void {
    const s = this.scene, crate = wood([0.5, 0.25]);
    const soft = tex(glow(64, 1.1), { smooth: true });
    for (const [px, py] of [...SEATS.map((x) => [x, 112]), [CHEF.x, CHEF.y]]) { const m = contact(soft, 4.6, 2.2); s.add(m); this.shadows.push({ m, px, py }); }

    // A slatted crate whose top sits under Phaser (px, py).
    const perch = (px: number, py: number, w: number, h: number) => {
      const p = onLevel(px, py, FLOOR + h);
      s.add(box(w, h - 0.1, w * 0.72, darkWood([0.5, 0.4]), p.x, FLOOR + h / 2 - 0.05, p.z));
      for (let i = 0; i < 3; i++) s.add(box(w + 0.1, h / 3 - 0.1, 0.08, crate, p.x, FLOOR + (h / 3) * (i + 0.5), p.z + w * 0.36 + 0.04));
      for (const e of [-1, 1]) s.add(box(0.22, h, 0.1, wood([0.1, 0.4]), p.x + e * (w / 2 - 0.08), FLOOR + h / 2, p.z + w * 0.36 + 0.1));
      s.add(box(w + 0.16, 0.12, w * 0.78, wood([0.7, 0.4]), p.x, FLOOR + h - 0.02, p.z));
      return p;
    };
    const stand = (c: Canvas, p: THREE.Vector3, scale: number, self: number) => { const b = new Billboard(c, p.x, p.y, p.z, self, scale); s.add(b); return b; };

    // The player's cat on the left, the black queen on the right, both looking at the fish.
    const tomAt = perch(62, 190, 3.0, 1.5), look = st.cat;
    const tom = stand(playerCat(look), tomAt, 1.45 / CAT_DENSITY, 0.42); tom.position.y += 0.05;
    tom.add2('blink', playerCat(look, { blink: true })); for (const [n, c] of swish((i) => playerCat(look, { t: i / 5 + 0.01 }))) tom.add2(n, c);
    const queenAt = st.juicer ? perch(24, 190, 2.4, 1.5) : perch(446, 188, 2.6, 1.7); // the juicer stand takes her corner
    const queen = stand(queenCat(), queenAt, 1.45 / CAT_DENSITY, 0.6); queen.scale.x = -1; queen.position.y += 0.05;
    queen.add2('blink', queenCat({ eyes: 'shut' })); for (const [n, c] of swish((i) => queenCat({ tail: i }))) queen.add2(n, c);
    this.cats.push({ b: tom, phase: 0 }, { b: queen, phase: 2.3 });

    // Yeti-style cooler, with the tail that flicks out of it.
    const cool = onLevel(27, 162, FLOOR), cz = cool.z;
    s.add(box(3, 1.5, 1.9, flat(0xdce8ec, 0.5), cool.x, FLOOR + 0.75, cz), box(3.14, 0.42, 2.02, flat(0x3fc6c0, 0.5), cool.x, FLOOR + 1.68, cz), box(0.5, 0.5, 0.04, flat(0xf39a2b), cool.x - 0.8, FLOOR + 0.85, cz + 0.97), box(0.5, 0.2, 0.08, flat(0x8a96a0), cool.x + 0.9, FLOOR + 1.36, cz + 0.98));
    const fin = voxels(fromRows(['oo.oo', 'olblo', 'obbbo', '.obo.', '.obo.'], { o: 0x16283a, b: 0x5aa0c8, l: 0x9ad0e8 }), () => 2, 2.5, 5);
    this.tail = fin; fin.scale.setScalar(1.6); fin.position.set(cool.x + 1, FLOOR + 1.85, cz + 0.6); fin.visible = false; s.add(fin);

    // Boombox on a stump.
    const bb = onLevel(72, 158, FLOOR + 0.9);
    s.add(box(2.2, 0.9, 1.2, darkWood([0.4, 0.3]), bb.x, FLOOR + 0.45, bb.z));
    const face = pixTex(makeCanvas(34, 17, (c) => {
      const px = (x: number, y: number, w: number, h: number, f: string) => { c.fillStyle = f; c.fillRect(x, y, w, h); };
      px(0, 0, 34, 17, '#4a4458'); px(0, 0, 34, 1, '#8a829c'); px(0, 16, 34, 1, '#1a1620');
      for (const ox of [7, 27]) for (let y = -5; y <= 5; y++) for (let x = -5; x <= 5; x++) { const d = x * x + y * y; if (d <= 27) px(ox + x, 9 + y, 1, 1, d > 19 ? '#8a829c' : d > 5 ? '#18141e' : '#6a6278'); }
      px(13, 4, 8, 4, '#6ad0c8'); px(13, 11, 8, 2, '#1a1620'); px(14, 11, 2, 1, '#ff6ab4');
    }));
    const dark = flat(0x3a3446, 0.6), fm = new THREE.MeshLambertMaterial({ map: face, emissive: 0xffffff, emissiveMap: face, emissiveIntensity: 0.25 });
    const box0 = box(2.7, 1.35, 0.8, [dark, dark, dark, dark, fm, dark], bb.x, FLOOR + 1.58, bb.z); s.add(box0, box(1.6, 0.1, 0.1, dark, bb.x, FLOOR + 2.52, bb.z), rod(v3(bb.x + 1.1, FLOOR + 2.2, bb.z), v3(bb.x + 1.6, FLOOR + 3.4, bb.z), 0.03, steel()));
    for (const e of [-0.75, 0.75]) s.add(box(0.1, 0.3, 0.1, dark, bb.x + e, FLOOR + 2.38, bb.z));
    this.speaker = new THREE.MeshBasicMaterial({ color: 0xff6ab4 });
    const led = new THREE.Mesh(new THREE.PlaneGeometry(0.2, 0.09), this.speaker); led.position.set(bb.x + 0.05, FLOOR + 2.15, bb.z + 0.42); s.add(led);
    this.noteFrom.set(bb.x + 0.2, FLOOR + 2.6, bb.z + 0.2);
    const note = fromRows(['..oo', '..o.', '..o.', 'ooo.', 'ooo.'], { o: 0xffd27a });
    for (let i = 0; i < 3; i++) { const b = new Billboard(note, 0, 0, 0, 1.1, 1.1); b.visible = false; b.castShadow = false; s.add(b); this.notes.push({ b, life: 0 }); }

    // Your latest custom board, propped on the terrace step.
    if (st.surfboard) {
      const z = -2.6, k = (EYE.back - z) / EYE.back, len = Math.round(62 * (shapeOf(st.surfboard.shape).id === 'fish' ? 0.86 : 1)), foot = at(97, 184, z);
      const art = makeCanvas(26, len + 6, (c) => drawBoard(c, st.surfboard!, { cx: 13, cy: (len + 6) / 2, len }));
      const board = voxels(art, () => 2.4, 13, len + 6); board.scale.setScalar(k); board.position.set(foot.x, FLOOR + 0.02, z); board.rotation.set(-0.16, 0, -0.12);
      // Its stand: a low sawhorse.
      s.add(board, box(1.9, 0.18, 0.2, wood([0.3, 0.1]), foot.x + 0.3, FLOOR + 1.9, z - 0.75), box(0.16, 1.9, 0.16, darkWood([0.1, 0.4]), foot.x - 0.5, FLOOR + 0.95, z - 0.8), box(0.16, 1.9, 0.16, darkWood([0.1, 0.4]), foot.x + 1.1, FLOOR + 0.95, z - 0.8));
    }

    // Right of the grill: the fruit squeezing stand, or the prep table until you own one.
    if (st.juicer) {
      const p = onLevel(STAND_AT.x + STAND_AT.w / 2, STAND_AT.y + STAND_AT.h - 1, FLOOR);
      this.juicer = new JuiceStand(); this.juicer.position.copy(p); this.juicer.scale.setScalar((U * (EYE.back - p.z)) / EYE.back); s.add(this.juicer);
      // Lined up by its front edge, so the near corner stays inside the frame.
      this.juicer.position.z -= 15 * this.juicer.scale.z;
    } else this.prepTable();

    // Neon fish sign on two posts behind the cook, in the gap between tickets.
    if (st.neon) {
      const z = TERRACE_BACK + 2, k = (EYE.back - z) / EYE.back, p = at(163, 41, z), w = st.neon.width * U * k, h = st.neon.height * U * k;
      const src = st.neon, map = pixTex(makeCanvas(src.width, src.height, (c) => c.drawImage(src, 0, 0)));
      this.neon = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map, alphaTest: 0.3, fog: false })); this.neon.position.copy(p);
      this.neonHalo = halo(0x4ae0ff, 9, 0.2); this.neonHalo.position.copy(p); this.neonHalo.position.z += 0.2; s.add(this.neon, this.neonHalo);
      for (const e of [-1, 1]) s.add(box(0.24, p.y + h / 2 - TERRACE, 0.24, darkWood([0.1, 2]), p.x + e * w * 0.42, (p.y + h / 2 + TERRACE) / 2, z - 0.2));
    }

    // Sand crab that wanders along the foot of the step.
    const crab = (up: boolean) => fromRows([up ? 'c.......c' : '.........', up ? 'cc.k.k.cc' : 'cc.k.k.cc', '.crhhhrc.', '.rrrrrrr.', up ? 'r.r...r.r' : '.r.r.r.r.'], { c: 0xf07a4a, r: 0xd0482a, h: 0xffa070, k: 0x141018 });
    this.crabZ = TERRACE_FRONT + 1.6;
    this.crab = stand(crab(false), v3(0, FLOOR, this.crabZ), 1.7, 0.4).add2('a', crab(false)).add2('b', crab(true)); this.crab.visible = false;

    // The fan leans on a bucket of spare charcoal beside each grill.
    const L = GRILL_LAYOUTS[st.level], bk = onLevel(L.fan.x + 3, L.fan.y - 6, FLOOR);
    const pail = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.48, 1.0, 14), steel()); pail.position.set(bk.x, FLOOR + 0.5, bk.z - 0.6); pail.castShadow = true; s.add(pail);
    for (let i = 0; i < 6; i++) { const c = new THREE.Mesh(new THREE.DodecahedronGeometry(0.24, 0), flat(0x1c171c, 1)); c.position.set(bk.x + Math.cos(i) * 0.3, FLOOR + 1.02, bk.z - 0.6 + Math.sin(i) * 0.3); s.add(c); }
  }

  /** Spice jars above, sauce bottles below. */
  private prepTable(): void {
    const s = this.scene;
    const tb = onLevel(433, 166, FLOOR), tz = tb.z, tx = tb.x;
    const topY = FLOOR + 1.4, upY = FLOOR + 2.5, tw = 7.4;
    s.add(box(tw, 0.18, 2, wood([2, 0.4]), tx, topY, tz), box(tw, 0.16, 0.9, wood([2, 0.2]), tx, upY, tz - 0.8));
    for (const e of [-1, 1]) s.add(box(0.24, 1.4, 0.24, darkWood([0.1, 0.4]), tx + e * (tw / 2 - 0.3), FLOOR + 0.7, tz + 0.7), box(0.24, 2.6, 0.24, darkWood([0.1, 0.8]), tx + e * (tw / 2 - 0.3), FLOOR + 1.3, tz - 1.1));
    const drum = (r0: number, r1: number, h: number, c: number, x: number, y: number, z: number, rough = 0.5) => { const o = new THREE.Mesh(new THREE.CylinderGeometry(r0, r1, h, 12), flat(c, rough)); o.position.set(x, y + h / 2, z); o.castShadow = true; s.add(o); };
    // Same colours as the tray buttons: spice jars, then the sauces.
    Object.values(SEASONING_COLORS).forEach((c, i) => {
      const x = tx - 2.9 + i * 1.42, y = upY + 0.08, z = tz - 0.8;
      drum(0.42, 0.42, 0.72, c, x, y, z); drum(0.43, 0.43, 0.26, 0xf6ecd0, x, y + 0.2, z, 0.9); drum(0.42, 0.42, 0.14, 0xdfeef4, x, y + 0.72, z, 0.2); drum(0.36, 0.4, 0.22, 0xb08a50, x, y + 0.86, z, 0.9);
    });
    const caps = [0xd03a2a, 0xf0c030, 0x5ab06a, 0x2a8a50];
    Object.values(TOPPING_COLORS).slice(1).forEach((c, i) => {
      const x = tx - 3.1 + i * 0.95, y = topY + 0.09, z = tz + 0.2;
      drum(0.27, 0.3, 0.8, c, x, y, z); drum(0.305, 0.305, 0.22, 0xf6ecd0, x, y + 0.26, z, 0.9); drum(0.05, 0.24, 0.34, caps[i], x, y + 0.8, z);
    });
  }

  update(dt: number, view: PhaserView): void {
    this.t += dt;
    const t = this.t, L = this.live, m = this.model;
    // The eye drifts a little with the pointer; much more would slide the guests along the boards.
    this.camera.eye.set(view.reducedMotion ? 0 : view.look.x * 0.45, EYE.up + (view.reducedMotion ? 0 : view.look.y * 0.18), EYE.back);
    this.camera.frame(view);

    const target = this.lit ? L.heat : 0, on = this.lit ? 1 : 0;
    this.heat += (target - this.heat) * Math.min(1, dt * 6);
    this.flare = Math.max(0, this.flare - dt * 1.4);
    const h = this.heat, fl = this.flare;

    // Lid
    const want = L.lidClosed || !this.lit ? 1 : 0;
    this.lidK += THREE.MathUtils.clamp(want - this.lidK, -dt * 5, dt * 5);
    const k = this.lidK * this.lidK * (3 - 2 * this.lidK);
    m.lid(k);
    if (L.rattle > 0 && want) { m.lidRoot.position.x += Math.sin(L.rattle * 70) * 0.09; m.lidRoot.position.y += Math.max(0, Math.sin(L.rattle * 55)) * 0.07; }
    else if (m.lidRoot.position.x && this.level !== 2) m.lidRoot.position.x = 0;
    if (m.needle) m.needle.rotation.z = 2.0 - h * 4.0;

    // Coals
    const shut = 1 - k * 0.8, flick = Math.sin(t * 8) * 1.2 + Math.sin(t * 19) * 0.5;
    this.coal.position.set(0, 0.9 - k * 3.6, 0.8 + k * 4.4);
    this.coal.intensity = COAL_GLOW * on * (13 + h * 9 + fl * 20 + flick) * shut;
    this.coalHalo.position.set(0, -0.5, -0.4);
    this.coalHalo.material.opacity = COAL_GLOW * on * (0.05 + h * 0.03 + fl * 0.08) * shut;
    const ph = (t * 1.4) % 4;
    m.beds.forEach((b, i) => { const d = Math.min(Math.abs(ph - i), 4 - Math.abs(ph - i)); b.opacity = i === 0 ? 1 : Math.max(0, 1 - d); b.color.setScalar(on ? COAL_GLOW * (1.15 + h * 0.35 + fl * 0.7) : 0.16); });
    m.lumps.emissiveIntensity = on * COAL_GLOW * (0.15 + h * 0.4 + fl * 0.4);
    m.vents.forEach((v, i) => v.color.setRGB(2.0, 0.42 + h * 0.4, 0.1 + h * 0.16).multiplyScalar(on ? COAL_GLOW * (0.7 + h * 0.75 + fl * 0.5 + Math.sin(t * 7 + i * 2) * 0.05) : 0.03));
    m.flameAt.forEach((f, i) => {
      const up = on && k < 0.5 && i < m.flameAt.length * (0.3 + h * 0.6 + fl) ? 0.35 + h * 0.75 + fl * 0.6 : 0;
      this.m4.makeScale(up ? 0.9 : 0, up * (0.75 + Math.abs(Math.sin(t * 7 + f.phase)) * 0.5), 1).setPosition(f.x + Math.sin(Math.floor(t * 1.6 + f.phase) * 12.3) * 0.5, this.level === 1 ? -0.46 : -0.76, f.z);
      m.flames.setMatrixAt(i, this.m4);
    });
    m.flames.instanceMatrix.needsUpdate = true; m.flames.material.color.setScalar(COAL_GLOW * (1.3 + fl * 0.5));
    m.shades.forEach((s, i) => { const o = L.loaded[i] && !L.lidClosed ? 0.72 : 0; s.material.opacity += (o - s.material.opacity) * Math.min(1, dt * 10); });
    if (this.coalEmbers) this.coalEmbers.visible = on > 0 && k < 0.6;

    // Thin charcoal smoke, coming out round the lid while it is shut.
    this.wisp += dt * on * (0.7 + h * 1.6);
    if (this.wisp >= 1) {
      this.wisp = 0;
      const p = want ? m.seeps[Math.floor(Math.random() * m.seeps.length)] : null;
      const w = (GRILL_LAYOUTS[this.level || 1].right - OX) * U - 0.8;
      if (p) this.smoke.puff(p.x, p.y, p.z, 0xa8a2b4, 0.16, 0.7); else this.smoke.puff((Math.random() * 2 - 1) * w, 0.3, -0.9, 0xa8a2b4, 0.09, 0.8);
    }
    this.smoke.tick(dt);

    // Sprites on the terrace keep their shadow under their feet wherever the eye drifts.
    const e = this.camera.position;
    this.shadows.forEach((s, i) => {
      const sy = (OY - s.py) * U, kk = (sy - e.y) / (TERRACE + 0.03 - e.y);
      s.m.position.set(e.x + ((s.px - OX) * U - e.x) / kk, TERRACE + 0.03, e.z - e.z / kk);
      s.m.material.opacity = 0.62 * (i < SEATS.length ? L.guests[i] ?? 0 : on);
    });

    this.cats.forEach((c) => { const p = (t + c.phase) % 6.1; c.b.frame(p < 0.15 || (p > 0.4 && p < 0.52) ? 'blink' : `s${Math.floor((t + c.phase) * 5) % 8}`); });
    this.lamps.forEach((l, i) => l.tick(t, i));
    this.festival?.tick(t, view.reducedMotion);
    this.tickExtras(dt);
    this.foam.offset.x = t * 0.004;
    const wash = this.scene.getObjectByName('wash')!; wash.position.z = onLevel(0, 92, SEA).z - 0.5 + Math.sin(t * 0.7) * 1.1;
    waterTime(this.water, t);
  }

  /** Small life around the grill: neon flicker, crab, cooler tail, boombox. */
  private tickExtras(dt: number): void {
    const t = this.t;
    if (this.neon && this.neonHalo) {
      this.neonNext -= dt;
      if (this.neonNext <= 0) { this.neonBurst = 0.45; this.neonNext = 4 + Math.random() * 6; }
      let a = 0.94 + 0.06 * Math.sin(t * 9);
      if (this.neonBurst > 0) { this.neonBurst -= dt; a = Math.sin(this.neonBurst * 60) > 0.1 ? 1 : 0.35; }
      this.neon.material.color.setScalar(a * 1.5); this.neonHalo.material.opacity = a * 0.2;
    }
    const c = this.crabRun;
    if (!c.on) { c.wait -= dt; if (c.wait <= 0) { c.on = true; c.dir = Math.random() < 0.5 ? 1 : -1; c.x = -c.dir * 27; } }
    else if (c.pause > 0) c.pause -= dt;
    else { c.x += c.dir * 1.6 * dt; if (Math.random() < dt * 0.25) c.pause = 0.6 + Math.random() * 1.2; if (Math.abs(c.x) > 28) { c.on = false; c.wait = 14 + Math.random() * 18; } }
    this.crab.visible = c.on; this.crab.position.x = c.x; this.crab.frame(Math.floor(t * (c.pause > 0 ? 3 : 9)) % 2 ? 'a' : 'b');

    if (this.tailT > 0) { this.tailT -= dt; this.tail.rotation.z = Math.sin(this.tailT * 30) * 0.35; if (this.tailT <= 0) this.tailWait = 10 + Math.random() * 14; }
    else { this.tailWait -= dt; if (this.tailWait <= 0) this.tailT = 0.9; }
    this.tail.visible = this.tailT > 0;

    const beat = Math.floor(t * 2.2) % 2 === 0;
    this.speaker.color.setHex(beat ? 0xff6ab4 : 0x6a3050);
    this.noteWait -= dt;
    if (this.noteWait <= 0) { const n = this.notes.find((q) => q.life <= 0); if (n) { n.life = 2.4; n.b.position.copy(this.noteFrom); n.b.position.x += Math.random() - 0.5; } this.noteWait = 1 + Math.random() * 0.6; }
    for (const n of this.notes) { n.life -= dt; n.b.visible = n.life > 0; if (n.life > 0) { n.b.position.y += dt * 0.9; n.b.position.x += Math.sin(t * 3 + n.life) * dt * 0.5; n.b.scale.setScalar(Math.min(1, n.life * 1.5)); } }
  }

  tickPoints(px: number): void { for (const e of this.embers) e.tick(this.t, px); this.coalEmbers?.tick(this.t, px); }
  dispose(): void { /* everything hangs off `scene` */ }
}
