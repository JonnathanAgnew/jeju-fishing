// The Coastal Food Truck in 3D: the view from inside the kitchen, out through the serving window onto a moonlit
// promenade, a basalt seawall, palms and the sea. Phaser still draws the guests, the window's sash, the
// dough and loaves, the crust bar, the prep boards, the Po'Boys and every popup on top, so the set is laid out in Phaser pixels from
// ui/truck/layout: the cabinet fronts and the oven are the plane z = 0, the counter runs back from them to the
// window wall, and everything outside is placed by where it must show up through the window. Colours and places
// follow the 2D Lite truck (ui/truck/truckArt), so a graphics switch keeps the same room.
import * as THREE from 'three';
import type { CatCosmetics } from '../config/catCosmeticsData';
import { fruitById, type FruitId } from '../config/fruitStandData';
import type { WallItem } from '../config/regularsData';
import { GARNISH_COLORS, GARNISHES, SAUCE_COLORS, SAUCES } from '../config/truckData';
import { fruitIcon } from '../ui/fruit/fruitArt';
import { WALL_AT, wallCanvas, wallKey } from '../ui/regulars/wallArt';
import { BENCH, BOARD, LEDGE, OVEN, OVEN_BAR, OVEN_MOUTH, SEAT_X, SMOOTHIE_AT, WINDOW, type TruckLive, type TruckSetState } from '../ui/truck/layout';
import { MIRROR, paintMirror } from '../ui/truck/mirrorArt';
import { truckKey } from '../ui/truck/truckPixels';
import type { FestivalDress } from '../ui/festival/state';
import type { TruckLook } from '../systems/TruckLook';
import type { Backdrop3D, PhaserView } from './backdrop';
import { label, seongsan } from './art/backdrops';
import { playerCat, swish } from './art/gameArt';
import { NOISE } from './art/glsl';
import { type Canvas, hex, makeCanvas, rng, speckle } from './art/sprites';
import { Festival3D } from './festival3d';
import { Billboard, box, darkWood, Embers, flat, type Grade, halo, Lantern, pixTex, setRim, skyDome, tex, U, wood } from './kit3d';
import { disposeTree } from './RenderCore';
import { WindowCamera } from './windowCamera';

// ---------- layout ----------
const OX = 240, OY = 135;
/** The eye at rest: high enough to look down onto the counter, and to put the horizon at Phaser y 63 as in 2D. */
const EYE = { up: 4.5, back: 18 };
/** How much bigger than at z = 0 something at depth z must be to cover the same Phaser pixels. */
const depthScale = (z: number): number => (EYE.back - z) / EYE.back;
/** The point at depth z that shows up at Phaser (px, py). */
const at = (px: number, py: number, z: number): THREE.Vector3 => {
  const k = depthScale(z);
  return new THREE.Vector3((px - OX) * U * k, EYE.up + ((OY - py) * U - EYE.up) * k, z);
};
/** The point on a level surface y that shows up at Phaser (px, py). */
const onLevel = (px: number, py: number, y: number): THREE.Vector3 => at(px, py, EYE.back - (EYE.back * (y - EYE.up)) / ((OY - py) * U - EYE.up));
const wx = (px: number): number => (px - OX) * U;
const wy = (py: number): number => (OY - py) * U;
/** Phaser y of a 3D point while the eye rests. */
const screenY = (p: THREE.Vector3): number => OY - (EYE.up + (p.y - EYE.up) / depthScale(p.z)) / U;

/** The counter top, level with the oven's top edge. Its back edge meets the wall where the 2D counter starts. */
const COUNTER = wy(OVEN.y), COUNTER_BACK = 140;
const WALL = onLevel(0, COUNTER_BACK, COUNTER).z;
const PROMENADE = -4.2, SEA = -6.5;
/** The seawall's foot and top, in Phaser y (2D: 80-90). */
const SEAWALL = onLevel(0, 90, PROMENADE).z, SEAWALL_TOP = at(0, 80, SEAWALL).y;
const PALMS = SEAWALL - 3;
const MOON = { x: 432, y: 40 };
const LAMP_X = 318, PALM_X = [30, 170];
const BULB_COLORS = [0xffd27a, 0xff9a5a, 0x8ae8ff, 0xffe8b0, 0xff7aa0];
const SKY = [0x3a3a7a, 0x262870, 0x161a4c, 0x0a0c2a];

/** A box whose front face covers the Phaser rectangle (px0, py0)-(px1, py1) at depth z, `d` deep behind it. */
function slab(px0: number, py0: number, px1: number, py1: number, z: number, d: number, mat: THREE.Material | THREE.Material[]): THREE.Mesh {
  const a = at(px0, py0, z), b = at(px1, py1, z);
  return box(b.x - a.x, a.y - b.y, d, mat, (a.x + b.x) / 2, (a.y + b.y) / 2, z - d / 2);
}
const tile = (c: Canvas, rx: number, ry: number): THREE.Texture => { const t = pixTex(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry); return t; };
let brushedArt: Canvas | null = null;
const steel = (color = 0xb8c0c8, rep: [number, number] = [1, 1]) => new THREE.MeshStandardMaterial({ map: tex(brushedArt ??= brushed(), { repeat: rep }), color, roughness: 0.42, metalness: 0.3 });
const glowing = (color: number, power: number) => new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(power) });

// ---------- textures ----------
function brushed(): Canvas {
  return makeCanvas(64, 32, (c) => {
    const r = rng(21);
    c.fillStyle = '#b4b8c0'; c.fillRect(0, 0, 64, 32);
    for (let i = 0; i < 260; i++) { c.fillStyle = r() < 0.5 ? '#c6cad2' : '#a0a4ae'; c.fillRect(Math.floor(r() * 64), Math.floor(r() * 32), 3 + Math.floor(r() * 14), 1); }
  });
}
/** Teal and cream, as the 2D valance. */
const STRIPE = ['#2fa8a0', '#f2eadc'], STRIPE_DARK = ['#1f7068', '#bfb6a4'];
const stripes = () => makeCanvas(16, 4, (c) => { for (let x = 0; x < 16; x++) { c.fillStyle = STRIPE[x < 8 ? 0 : 1]; c.fillRect(x, 0, 1, 4); } });
function valance(): Canvas {
  return makeCanvas(16, 8, (c) => {
    for (let x = 0; x < 16; x++) {
      const s = x < 8 ? 0 : 1, u = (x % 8) - 3.5, d = Math.round(3 * Math.sqrt(Math.max(0, 1 - (u / 4) ** 2)));
      c.fillStyle = STRIPE[s]; c.fillRect(x, 0, 1, 4 + d);
      c.fillStyle = STRIPE_DARK[s]; c.fillRect(x, 3 + d, 1, 1);
    }
  });
}
function pavers(): Canvas {
  return makeCanvas(32, 16, (c) => {
    const r = rng(9);
    c.fillStyle = '#2e2840'; c.fillRect(0, 0, 32, 16);
    for (let row = 0; row < 2; row++) for (let i = -1; i < 3; i++) {
      const x = i * 16 + (row ? 8 : 0);
      c.fillStyle = r() < 0.3 ? '#564c6a' : '#4a4260'; c.fillRect(x + 1, row * 8 + 1, 15, 7);
      c.fillStyle = '#5e5474'; c.fillRect(x + 1, row * 8 + 1, 15, 1);
    }
  });
}
function diamondPlate(): Canvas {
  return makeCanvas(8, 8, (c) => {
    c.fillStyle = '#4c5660'; c.fillRect(0, 0, 8, 8);
    for (const [x, y] of [[0, 1], [4, 5]]) { c.fillStyle = '#8a96a2'; c.fillRect(x, y, 3, 1); c.fillStyle = '#262e36'; c.fillRect(x + 1, y + 1, 1, 1); }
  });
}
/** The light box over the sauce corner: the truck's name and the four sauces in their colours. */
function menuBox(w: number, h: number): Canvas {
  return makeCanvas(w, h, (c) => {
    const rect = (x: number, y: number, rw: number, rh: number, col: string) => { c.fillStyle = col; c.fillRect(x, y, rw, rh); };
    rect(0, 0, w, h, '#10141a'); rect(1, 1, w - 2, h - 2, '#1a1c26');
    label(c, "PO'BOYS", 10, 3, '#ffd84a');
    rect(3, 4, 3, 3, '#ff7a5a'); rect(6, 5, 1, 1, '#ff7a5a');
    SAUCES.forEach((s, i) => { const x = 10 + i * 16; rect(x, 11, 3, 3, hex(SAUCE_COLORS[s])); rect(x + 4, 12, 8, 1, '#8ae8ff'); });
  });
}

/** A night palm against the sea, lit on its edge by the moon. Returns where its crown is on the canvas. */
function palm(seed: number, h: number): { canvas: Canvas; crown: { x: number; y: number } } {
  const w = 52, r = rng(seed), cx = Math.round(w / 2 + (r() - 0.5) * 10), cy = 12;
  const canvas = makeCanvas(w, h, (c) => {
    const dot = (x: number, y: number, col: string) => { c.fillStyle = col; c.fillRect(Math.round(x), Math.round(y), 1, 1); };
    for (let y = h - 1; y > cy; y--) {
      const q = (h - 1 - y) / (h - 1 - cy), x = w / 2 + (cx - w / 2) * q * q, half = Math.ceil(1.6 - q * 0.6);
      for (let i = -half; i <= half; i++) dot(x + i, y, i === half ? '#7c7090' : y % 3 === 0 ? '#2e2228' : '#4a3a36');
    }
    for (let f = 0; f < 8; f++) {
      const dir = f < 4 ? -1 : 1, spread = (f % 4) / 3, len = 13 + r() * 6, rise = 2 + (1 - spread) * 5, droop = 4 + spread * 9;
      for (let s = 0; s <= len; s++) {
        const t = s / len, x = cx + dir * s * (0.55 + spread * 0.45), y = cy - rise * Math.sin(t * Math.PI * 0.75) + droop * t * t;
        dot(x, y, '#1a4034');
        if (t < 0.9) dot(x, y - 1, r() < 0.5 ? '#5a947c' : '#3e7a62');
        for (let j = 1; j <= Math.round((1 - t) * 4 + 1); j++) dot(x - dir * j * 0.4, y + j, j % 2 ? '#2a6450' : '#21503f');
      }
    }
    for (const [x, y] of [[-1, 1], [1, 2], [0, 3]]) dot(cx + x, cy + y, '#3a2a22');
  });
  return { canvas, crown: { x: cx, y: cy } };
}

/** A drooping cable between two points, thick enough to read at its depth. */
function cable(a: THREE.Vector3, b: THREE.Vector3, sag: number, r: number): { mesh: THREE.Mesh; at(u: number): THREE.Vector3 } {
  const on = (u: number) => a.clone().lerp(b, u).add(new THREE.Vector3(0, -Math.sin(Math.PI * u) * sag, 0));
  const curve = new THREE.CatmullRomCurve3(Array.from({ length: 9 }, (_, i) => on(i / 8)));
  return { mesh: new THREE.Mesh(new THREE.TubeGeometry(curve, 24, r, 4), new THREE.MeshBasicMaterial({ color: 0x141018 })), at: on };
}

/** Dark water with the moon's glitter path; it fades into the sky's horizon colour so the two meet seamlessly. */
function sea(moon: THREE.Vector3): { mesh: THREE.Mesh; mat: THREE.ShaderMaterial } {
  const near = SEAWALL - 2, len = 310;
  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 }, uDeep: { value: new THREE.Color(0x081232) }, uShallow: { value: new THREE.Color(0x22306a) }, uFar: { value: new THREE.Color(SKY[0]) },
      uMoon: { value: moon.clone().normalize() }, uMoonC: { value: new THREE.Color(0xfff2c8) },
    },
    vertexShader: 'varying vec3 vW; void main() { vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: `
      uniform float uTime; uniform vec3 uDeep, uShallow, uFar, uMoon, uMoonC; varying vec3 vW;
      ${NOISE}
      float h(vec2 p) { return vnoise(p * vec2(0.3, 0.9) + vec2(uTime * 0.2, uTime * 0.35)) * 0.6 + vnoise(p * vec2(1.1, 2.6) - vec2(uTime * 0.4, -uTime * 0.25)) * 0.4; }
      void main() {
        vec2 p = (floor(vW.xz * 3.0) + 0.5) / 3.0;
        float e = 0.2, a = h(p);
        vec3 n = normalize(vec3((a - h(p + vec2(e, 0.0))) * 1.2, 1.0, (a - h(p + vec2(0.0, e))) * 1.6));
        vec3 v = normalize(cameraPosition - vW);
        float dist = length(cameraPosition - vW);
        vec3 c = mix(uDeep, uShallow, smoothstep(0.3, 0.85, a));
        c = mix(c, uFar, pow(1.0 - max(dot(n, v), 0.0), 3.0) * 0.55);
        float spec = pow(max(dot(reflect(-v, n), uMoon), 0.0), 70.0);
        float cell = hash21(floor(vW.xz * 1.5) + floor(uTime * 2.5));
        c += uMoonC * spec * (0.3 + step(0.72, cell) * 2.8);
        gl_FragColor = vec4(mix(c, uFar, smoothstep(90.0, 380.0, dist)), 1.0);
      }`,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(640, len).rotateX(-Math.PI / 2), mat);
  mesh.position.set(0, SEA, near - len / 2);
  return { mesh, mat };
}

/** A flat pixel sprite standing on its base. It owns every frame it was shown, so free() can release them all. */
class Card extends THREE.Mesh<THREE.PlaneGeometry, THREE.MeshLambertMaterial> {
  private maps: Map<string, THREE.Texture>;
  constructor(w: number, h: number, scale: number, selfLit: number, first: string, paint: () => Canvas) {
    super(new THREE.PlaneGeometry(w * U * scale, h * U * scale).translate(0, (h * U * scale) / 2, 0),
      new THREE.MeshLambertMaterial({ emissive: 0xffffff, emissiveIntensity: selfLit, alphaTest: 0.5, side: THREE.DoubleSide }));
    const map = pixTex(paint());
    this.material.map = this.material.emissiveMap = map;
    this.maps = new Map([[first, map]]);
  }
  show(key: string, paint: () => Canvas): void {
    if (!this.maps.has(key)) this.maps.set(key, pixTex(paint()));
    this.frame(key);
  }
  /** Switch to a frame already shown once. */
  frame(key: string): void {
    const m = this.maps.get(key);
    if (m && this.material.map !== m) { this.material.map = m; this.material.emissiveMap = m; }
  }
  /** disposeTree() only finds the frame on show. */
  free(): void { for (const m of this.maps.values()) m.dispose(); }
}

/** A blend of the two fruits, a little creamy: the same colour as the 2D station's jug. */
function smoothieColor(fruit: FruitId, second: FruitId | null): THREE.Color {
  const c = new THREE.Color(fruitById(fruit).tint);
  if (second) c.lerp(new THREE.Color(fruitById(second).tint), 0.45);
  return c.lerp(new THREE.Color(0xfff4e8), 0.15);
}

// ---------- the Smoothie Station ----------
/**
 * The mint cart in front of the cupboards, as the 2D station: steel top with the blender and tonight's jug,
 * a crate of fruit on its front. Built from the layout's pixels; the jug and blender are modelled in pixels too.
 */
class SmoothieStation extends THREE.Group {
  private juice: THREE.Mesh<THREE.CylinderGeometry, THREE.MeshStandardMaterial>;
  private surface: THREE.Mesh<THREE.CircleGeometry, THREE.MeshStandardMaterial>;
  private dregs: THREE.Mesh<THREE.CylinderGeometry, THREE.MeshStandardMaterial>;
  private crate: Card[] = [];
  private readonly jugFill = 26;

  constructor() {
    super();
    const S = SMOOTHIE_AT, x0 = S.x, x1 = S.x + S.w, front = 1.0, top = S.y + 40;
    const mint = new THREE.MeshStandardMaterial({ color: 0x7cd4c0, roughness: 0.55, emissive: 0x1a4a40, emissiveIntensity: 0.35 });
    const ink = flat(0x1c1a24, 0.6);
    this.add(slab(x0 + 1, top + 5, x1 - 1, S.y + S.h, front - 0.05, 2.0, mint), slab(x0, top, x1, top + 5, front, 2.2, steel(0xd8e0e6)));
    for (const x of [x0 + 6, x1 - 10]) this.add(slab(x, S.y + S.h, x + 4, S.y + S.h + 4, front - 0.2, 0.4, ink));
    const crate = slab(x0 + 8, top + 12, x1 - 8, top + 30, front + 0.08, 0.25, new THREE.MeshStandardMaterial({ color: 0x8a5a34, roughness: 0.85 }));
    this.add(crate, slab(x0 + 8, top + 20, x1 - 8, top + 21, front + 0.1, 0.05, flat(0x5a3422)));
    // The crate's fruit sits just behind its front board, so the board hides their bottoms.
    for (let i = 0; i < 4; i++) {
      const z = front - 0.02, k = depthScale(z), p = at(x0 + 16 + i * 14, top + 19, z);
      const c = new Card(24, 24, k * 0.5, 0.35, 'mango', () => fruitIcon('mango'));
      c.position.copy(p); this.crate.push(c); this.add(c);
    }

    // At this eye height a pixel of the top is about a sixth of a unit deep, so things stand 7 px above its front
    // edge to keep the jug's whole foot on the cart.
    const topY = at(0, top, front).y;
    const place = (px: number, py: number) => {
      const p = onLevel(px, py, topY), g = new THREE.Group();
      g.position.copy(p); g.scale.setScalar(U * depthScale(p.z)); this.add(g);
      return g;
    };
    const glass = new THREE.MeshStandardMaterial({ color: 0xbfe6ee, emissive: 0x7fb4c4, emissiveIntensity: 0.3, transparent: true, opacity: 0.3, roughness: 0.1, depthWrite: false, side: THREE.DoubleSide });
    const edge = new THREE.MeshStandardMaterial({ color: 0xe4fafc, emissive: 0x9accd6, emissiveIntensity: 0.4, roughness: 0.15 });
    const lid = flat(0x2a2a34, 0.5);

    // Blender: red base with a dial, a tapered jar and its lid.
    const bl = place(x0 + 18, top - 7);
    bl.add(box(20, 10, 14, new THREE.MeshStandardMaterial({ color: 0xd84a38, roughness: 0.4 }), 0, 5, 0));
    const dial = new THREE.Mesh(new THREE.CylinderGeometry(2.5, 2.5, 1, 12).rotateX(Math.PI / 2), flat(0xf4f0e8, 0.4)); dial.position.set(0, 5, 7.2); bl.add(dial);
    const jar = new THREE.Mesh(new THREE.CylinderGeometry(9, 7, 24, 20, 1, true), glass); jar.position.y = 22; jar.renderOrder = 4;
    this.dregs = new THREE.Mesh(new THREE.CylinderGeometry(7.6, 7, 7, 18), new THREE.MeshStandardMaterial({ roughness: 0.35 })); this.dregs.position.y = 13.5;
    bl.add(this.dregs, jar, box(20, 3, 20, lid, 0, 35.5, 0), box(6, 2, 6, lid, 0, 38, 0));

    // Tonight's jug: juice inside a glass shell, with a rim, a foot, a handle and two glints.
    const jug = place(x0 + 46, top - 7), R = 12, H = 30;
    this.juice = new THREE.Mesh(new THREE.CylinderGeometry(R - 1, R - 1, 1, 24).translate(0, 0.5, 0), new THREE.MeshStandardMaterial({ roughness: 0.35 }));
    this.juice.position.y = 1.5;
    this.surface = new THREE.Mesh(new THREE.CircleGeometry(R - 1, 24).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ roughness: 0.3 }));
    const shell = new THREE.Mesh(new THREE.CylinderGeometry(R - 1.5, R, H, 28, 1, true), glass); shell.position.y = H / 2; shell.renderOrder = 4;
    const ring = (r: number, tube: number, y: number) => { const o = new THREE.Mesh(new THREE.TorusGeometry(r, tube, 6, 28).rotateX(Math.PI / 2), edge); o.position.y = y; return o; };
    const handle = new THREE.Mesh(new THREE.TorusGeometry(7, 1.3, 8, 20, Math.PI).rotateZ(-Math.PI / 2), edge); handle.position.set(R - 1, H * 0.52, 0);
    const glint = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.7, depthWrite: false });
    for (const [x, w, h] of [[-7, 1.6, 20], [-4.4, 0.8, 12]]) { const g = new THREE.Mesh(new THREE.PlaneGeometry(w, h), glint); g.position.set(x, 6 + h / 2, R - 1); g.renderOrder = 5; jug.add(g); }
    jug.add(this.juice, this.surface, shell, ring(R - 1.4, 0.8, H), ring(R, 0.9, 1), handle);
  }

  set({ fruit, mix, level }: NonNullable<TruckSetState['smoothie']>): void {
    const c = smoothieColor(fruit, mix), l = THREE.MathUtils.clamp(level, 0, 1);
    this.juice.visible = this.surface.visible = l > 0;
    this.juice.scale.y = Math.max(0.01, l * this.jugFill);
    this.surface.position.y = this.juice.position.y + l * this.jugFill + 0.1;
    // Lit from within a little, so the smoothie keeps its colour in the warm kitchen light.
    for (const [m, k] of [[this.juice.material, 0], [this.surface.material, 0.45], [this.dregs.material, 0.2]] as const) { m.color.copy(c).lerp(new THREE.Color(0xffffff), k); m.emissive.copy(m.color); m.emissiveIntensity = 0.32; }
    this.dregs.visible = l > 0 && mix !== null;
    const shown: FruitId[] = [fruit, mix ?? 'mango', 'lime', 'strawberry'];
    this.crate.forEach((card, i) => card.show(shown[i], () => fruitIcon(shown[i])));
  }

  free(): void { for (const c of this.crate) c.free(); }
}

// ---------- the oven ----------
interface Oven {
  light: THREE.PointLight;
  halo: THREE.Sprite;
  brick: THREE.MeshStandardMaterial;
  coils: THREE.MeshBasicMaterial;
  pilot: THREE.MeshBasicMaterial;
}

function bricks(): Canvas {
  return makeCanvas(56, 20, (c) => {
    const r = rng(33);
    c.fillStyle = '#241612'; c.fillRect(0, 0, 56, 20);
    for (let row = 0; row < 4; row++) for (let i = -1; i < 4; i++) {
      c.fillStyle = ['#7a4838', '#6a3e30', '#845040'][Math.floor(r() * 3)]; c.fillRect(i * 14 + (row % 2) * 7 + 1, row * 5 + 1, 13, 4);
    }
  });
}

/** The deck oven under the counter: control strip on top, and an open brick mouth over a pale stone deck. */
function buildOven(root: THREE.Object3D): Oven {
  const o = OVEN, m = OVEN_MOUTH, F = 0.25;
  const body = steel(0x5a6672, [1, 1]), dark = flat(0x1c2228, 0.6), chrome = new THREE.MeshStandardMaterial({ color: 0xd4dee4, roughness: 0.25, metalness: 0.4 });
  // Housing round the mouth, proud of the cupboards.
  root.add(slab(o.x, o.y, o.x + o.w, m.y, F, 0.5, body), slab(o.x, m.y, m.x, m.y + m.h, F, 0.5, body),
    slab(m.x + m.w, m.y, o.x + o.w, m.y + m.h, F, 0.5, body), slab(o.x, m.y + m.h, o.x + o.w, o.y + o.h, F, 0.5, body));
  root.add(slab(o.x + 2, o.y + 1, o.x + o.w - 2, o.y + 8, F + 0.02, 0.04, dark));
  for (const x of [o.x + 14, o.x + 28]) {
    const d = new THREE.Mesh(new THREE.CylinderGeometry(1.8 * U, 1.8 * U, 0.12, 14).rotateX(Math.PI / 2), chrome); d.position.copy(at(x, o.y + 6.2, F + 0.08)); root.add(d);
  }
  const pilot = glowing(0xff8a2a, 1);
  root.add(slab(o.x + o.w - 12, o.y + 3, o.x + o.w - 8, o.y + 6, F + 0.05, 0.02, pilot));
  // A bright lip round the mouth, thickest along the bottom where the tray slides over it.
  root.add(slab(m.x - 2, m.y - 2, m.x + m.w + 2, m.y, F + 0.06, 0.1, chrome), slab(m.x - 2, m.y, m.x, m.y + m.h, F + 0.06, 0.1, chrome),
    slab(m.x + m.w, m.y, m.x + m.w + 2, m.y + m.h, F + 0.06, 0.1, chrome), slab(m.x - 2, m.y + m.h, m.x + m.w + 2, m.y + m.h + 2, F + 0.1, 0.14, chrome));
  root.add(slab(OVEN_BAR.x, OVEN_BAR.y + 1, OVEN_BAR.x + OVEN_BAR.w, OVEN_BAR.y + OVEN_BAR.h, F + 0.16, 0.12, chrome));

  // Built to real size, so the eye looks down onto the stone. Its walls meet the housing, so no sky shows through.
  const brick = new THREE.MeshStandardMaterial({ map: tex(bricks(), { repeat: [3, 1] }), roughness: 0.9, emissive: 0xff5a1a, emissiveIntensity: 0 });
  const stone = new THREE.MeshStandardMaterial({ map: tex(speckle(['#b89a7c', '#c8ac8c', '#a4866a', '#927458'], 32, 12, 0.6), { repeat: [4, 1] }), roughness: 0.95 });
  const xL = wx(m.x), xR = wx(m.x + m.w), yT = wy(m.y), yB = wy(m.y + m.h), z0 = -F, z1 = -2.8;
  const cw = xR - xL, ch = yT - yB, cd = z0 - z1, mx = (xL + xR) / 2, my = (yT + yB) / 2, mz = (z0 + z1) / 2;
  root.add(box(cw, ch, 0.1, brick, mx, my, z1), box(0.1, ch, cd, brick, xL, my, mz), box(0.1, ch, cd, brick, xR, my, mz), box(cw, 0.1, cd, brick, mx, yT, mz), box(cw, 0.1, cd, stone, mx, yB, mz));
  const coils = new THREE.MeshBasicMaterial({ color: 0x141010 });
  const coil = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.05, 0.05, cw - 0.4, 6).rotateZ(Math.PI / 2), coils, 3), m4 = new THREE.Matrix4();
  [-0.7, -1.4, -2.1].forEach((z, i) => coil.setMatrixAt(i, m4.makeTranslation(mx, yT - 0.15, z)));
  root.add(coil);
  const light = new THREE.PointLight(0xff8236, 0, 12, 1.4); light.position.set(mx, my + 0.4, -1.0); root.add(light);
  const glow = halo(0xff7a2a, 9, 0); glow.position.set(mx, my, 0.6); root.add(glow);
  return { light, halo: glow, brick, coils, pilot };
}

// ---------- the workbench ----------
/**
 * Floured maple boards on a stout frame, for the Batch Bake. Its top is level and covers the same pixels as the 2D bench,
 * so the dough and loaves Phaser draws lie on it; that puts its front edge well out in the kitchen.
 */
function buildBench(): THREE.Group {
  const g = new THREE.Group(), b = BENCH, back = 0.5, eyeDrop = (py: number) => EYE.up - wy(py);
  const front = EYE.back - (EYE.back - back) * (eyeDrop(b.y) / eyeDrop(b.y + b.h)), lip = b.y + b.h;
  const near = at(b.x, lip, front), top = near.y, right = wx(720) * depthScale(front), w = right - near.x, mid = near.x + w / 2;
  const boards = new THREE.MeshStandardMaterial({ map: tex(maple(), { repeat: [2, 1] }), roughness: 0.85 }), side = wood([3, 0.4]);
  g.add(box(w, 0.4, front - back, [side, side, boards, side, side, side], mid, top - 0.2, (front + back) / 2));
  g.add(slab(b.x, lip + 1, 720, lip + b.edge, front + 0.02, 0.2, side));
  const leg = darkWood([0.3, 1]);
  g.add(slab(b.x + 8, lip + b.edge, b.x + 22, 330, front - 0.1, 0.6, leg), slab(b.x + 150, lip + b.edge, b.x + 164, 330, front - 0.1, 0.6, leg));
  return g;
}
/** Long planks dusted with flour where the dough goes. */
function maple(): Canvas {
  return makeCanvas(128, 70, (c) => {
    const r = rng(45);
    for (let y = 0; y < 70; y++) { c.fillStyle = y % 14 === 13 ? '#8e6030' : y % 28 < 14 ? '#c08c50' : '#b88448'; c.fillRect(0, y, 128, 1); }
    for (let i = 0; i < 150; i++) { c.fillStyle = r() < 0.5 ? '#a87440' : '#cc9a5e'; c.fillRect(Math.floor(r() * 128), Math.floor(r() * 5) * 14 + Math.floor(r() * 13), 6 + Math.floor(r() * 18), 1); }
    for (let i = 0; i < 260; i++) { c.fillStyle = '#f0e2c4'; c.fillRect(Math.floor(r() * 128), Math.floor(r() * 70), 1, 1); }
  });
}

// ---------- the set ----------
export class TruckBackdrop3D implements Backdrop3D<TruckSetState> {
  readonly scene = new THREE.Scene();
  readonly camera = new WindowCamera(OX, OY);
  /** The sharp band covers the kitchen; the night through the window and the floor go soft. */
  readonly grade: Grade = { focus: 0.36, blur: 0.7, exposure: 0.84, sat: 1.1, bloom: 0.42, tint: 0xfff4ec, cool: 0x787c92, warm: 0x90806c };

  private t = 0;
  private live!: TruckLive;
  private glow = 0;
  private oven!: Oven;
  private bench!: THREE.Group;
  private lamp!: THREE.PointLight;
  private station: SmoothieStation | null = null;
  private cat: Card | null = null;
  private catKey = '';
  private palms: Billboard[] = [];
  private lamps: Lantern[] = [];
  private bulbs!: THREE.InstancedMesh<THREE.SphereGeometry, THREE.MeshBasicMaterial>;
  private bulbBase: THREE.Color[] = [];
  private water!: THREE.ShaderMaterial;
  private beacon!: THREE.Sprite;
  private boats: THREE.Sprite[] = [];
  private flies!: Embers;
  private wall: THREE.Group | null = null;
  private wallShown = '';
  private col = new THREE.Color();
  private festival: Festival3D | null = null;

  mount(s: TruckSetState): void {
    const bulbs: { p: THREE.Vector3; r: number }[] = [];
    this.buildNight(bulbs);
    this.buildMirror(s.truck);
    if (s.festival) this.buildFestival(s.festival);
    this.buildAwning(bulbs);
    this.buildKitchen();
    this.oven = buildOven(this.scene);
    this.bench = buildBench();
    this.scene.add(this.bench);
    this.buildBulbs(bulbs);
    this.live = s.live;
    this.glow = s.live.glow;
    this.syncState(s);
  }

  syncState(s: TruckSetState): void {
    if (s.smoothie) {
      if (!this.station) { this.station = new SmoothieStation(); this.scene.add(this.station); }
      this.station.visible = true;
      this.station.set(s.smoothie);
    } else if (this.station) this.station.visible = false;
    this.setCat(s.cat);
    this.setWall(s.wall);
  }

  /** Everything that changes from frame to frame. */
  setLive(l: TruckLive): void { this.live = l; }

  /** Magnets on the steel under the window ledge. */
  private setWall(items: WallItem[]): void {
    const key = wallKey('truck', items);
    if (key === this.wallShown) return;
    this.wallShown = key;
    if (this.wall) { this.scene.remove(this.wall); disposeTree(this.wall); }
    const { x, y, w, h } = WALL_AT.truck, z = WALL + 0.06, map = pixTex(wallCanvas('truck', items)); map.name = key;
    const k = U * depthScale(z), face = new THREE.Mesh(new THREE.PlaneGeometry(w * k, h * k), new THREE.MeshLambertMaterial({ map, emissive: 0xffffff, emissiveMap: map, emissiveIntensity: 0.3, transparent: true, alphaTest: 0.05 }));
    face.position.copy(at(x + w / 2, y + h / 2, z));
    this.wall = new THREE.Group().add(face);
    this.scene.add(this.wall);
  }

  /** Your cat sits at the far end of the counter, past the last prep board. */
  private setCat(look: CatCosmetics): void {
    const key = JSON.stringify(look);
    if (key === this.catKey) return;
    this.catKey = key;
    if (this.cat) { this.scene.remove(this.cat); this.cat.free(); disposeTree(this.cat); }
    const p = onLevel(SEAT_X[2] + BOARD.w / 2 + 16, OVEN.y - 5, COUNTER);
    this.cat = new Card(40, 28, depthScale(p.z), 0.42, 'blink', () => playerCat(look, { blink: true }));
    for (const [name, frame] of swish((i) => playerCat(look, { t: i / 5 + 0.01 }))) this.cat.show(name, () => frame);
    this.cat.position.copy(p); this.scene.add(this.cat);
  }

  private buildNight(bulbs: { p: THREE.Vector3; r: number }[]): void {
    const s = this.scene;
    s.fog = new THREE.Fog(0x26285e, 60, 260);
    const moon = at(MOON.x, MOON.y, -300).sub(new THREE.Vector3(0, EYE.up, EYE.back)).normalize();
    // Big enough for the sea to run out toward the horizon, and drawn first so it never hides what is out there.
    const sky = skyDome(SKY, moon, 0xfff2d0, 0.0007, 0.08); sky.scale.setScalar(2.15); sky.renderOrder = -1; s.add(sky);
    s.add(new THREE.HemisphereLight(0x6a78d0, 0x2c2434, 1.0));
    setRim(s, 0xa8c0ff, 0.5, [0.6, 0.8]);
    // The painted moon sits just over the horizon; its light comes from higher up so the wall tops and the paving catch it.
    const moonLight = new THREE.DirectionalLight(0xa8b8ff, 1.6); moonLight.position.set(25, 45, SEAWALL - 40); moonLight.target.position.set(0, PROMENADE, SEAWALL); s.add(moonLight, moonLight.target);

    // Sea, Seongsan Ilchulbong on the left of the horizon, squid boats, and a lighthouse on a far headland.
    const w = sea(moon); this.water = w.mat; s.add(w.mesh);
    const far = (shape: THREE.Shape, px: number, z: number, color: number) => {
      const m = new THREE.Mesh(new THREE.ShapeGeometry(shape), new THREE.MeshBasicMaterial({ color, fog: false }));
      m.position.set(at(px, 0, z).x, SEA, z); m.scale.setScalar(U * depthScale(z)); s.add(m); return m;
    };
    const ridge = (half: number, f: (x: number) => number) => { const sh = new THREE.Shape(); sh.moveTo(-half, -3); for (let x = -half; x <= half; x += 2) sh.lineTo(x, f(x)); sh.lineTo(half, -3); return sh; };
    far(ridge(50, (x) => seongsan(x, 0, 50, 11)), 92, -340, 0x1c1a40);
    far(ridge(26, (x) => 5 * Math.sqrt(Math.max(0, 1 - (x / 26) ** 2))), 466, -300, 0x1a1c3e);
    const lh = at(462, 0, -300), lk = U * depthScale(-300);
    const tower = new THREE.Mesh(new THREE.BoxGeometry(2.5 * lk, 9 * lk, 1), new THREE.MeshBasicMaterial({ color: 0x7a7ea6, fog: false }));
    tower.position.set(lh.x, SEA + 9.5 * lk, -300); s.add(tower);
    this.beacon = halo(0xfff2c0, 16, 0); this.beacon.material.fog = false; this.beacon.position.set(lh.x, SEA + 14.5 * lk, -299); s.add(this.beacon);
    for (const px of [196, 252, 286, 380]) {
      const b = at(px, 0, -330), h = halo(0xd8f4ff, 12, 0.7), hull = new THREE.Mesh(new THREE.BoxGeometry(7, 1.6, 1), new THREE.MeshBasicMaterial({ color: 0x0c0e24, fog: false }));
      h.material.fog = false; h.position.set(b.x, SEA + 3.2, b.z); hull.position.set(b.x, SEA + 0.8, b.z); s.add(h, hull); this.boats.push(h);
    }

    // The promenade the guests stand on, its curb, and a dry-stone basalt seawall (batdam) along the sea.
    const zNear = -30, zFar = SEAWALL - 1, len = zNear - zFar;
    const walk = new THREE.Mesh(new THREE.PlaneGeometry(220, len).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: tex(pavers(), { repeat: [220 / 3.2, len / 1.6] }), roughness: 0.95 }));
    walk.position.set(0, PROMENADE, (zNear + zFar) / 2); s.add(walk);
    s.add(box(220, 0.35, 1.2, flat(0x5e5a6c, 0.9), 0, PROMENADE + 0.17, SEAWALL + 1.8));
    const r = rng(17), cells: [number, number, number][] = [];
    for (let row = 0, y = PROMENADE + 0.5; y < SEAWALL_TOP - 0.3; row++, y += 0.78) for (let x = -95 + (row % 2) * 0.7; x < 95; x += 1.4) cells.push([x + (r() - 0.5) * 0.3, y + (r() - 0.5) * 0.15, SEAWALL + (r() - 0.5) * 0.5]);
    const rocks = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(1, 0), new THREE.MeshStandardMaterial({ color: 0x585466, roughness: 1, flatShading: true }), cells.length);
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
    cells.forEach(([x, y, z], i) => {
      q.setFromEuler(e.set(r() * 3, r() * 3, r() * 3));
      rocks.setMatrixAt(i, m4.compose(new THREE.Vector3(x, y, z), q, new THREE.Vector3(0.7 + r() * 0.3, 0.45 + r() * 0.2, 0.6 + r() * 0.25)));
      rocks.setColorAt(i, this.col.setScalar(0.65 + r() * 0.5));
    });
    s.add(rocks);

    // Palms and the promenade lamp behind the wall, string lights slung between them.
    const kP = depthScale(PALMS), baseY = screenY(new THREE.Vector3(0, PROMENADE, PALMS));
    const crowns = PALM_X.map((px, i) => {
      const { canvas, crown } = palm(5 + i * 7, i ? 60 : 54);
      const b = new Billboard(canvas, at(px, 0, PALMS).x, PROMENADE, PALMS, 0.3, kP); b.castShadow = false;
      this.palms.push(b); s.add(b);
      return at(px + crown.x - canvas.width / 2, baseY - canvas.height + crown.y, PALMS - 0.1);
    });
    const post = at(LAMP_X, 40, PALMS), lampK = U * kP, iron = flat(0x1c1a26, 0.6);
    s.add(box(3 * lampK, post.y - PROMENADE, 3 * lampK, iron, post.x, (post.y + PROMENADE) / 2, PALMS), box(13 * lampK, 4 * lampK, 6 * lampK, iron, post.x, post.y + 2 * lampK, PALMS));
    s.add(box(9 * lampK, 2 * lampK, 4 * lampK, glowing(0xffe2a0, 1.6), post.x, post.y - lampK, PALMS));
    const lampGlow = halo(0xffe2a0, 10 * kP, 0.35); lampGlow.position.set(post.x, post.y - 2 * lampK, PALMS + 0.5); s.add(lampGlow);
    const pool = new THREE.PointLight(0xffd690, 30, 34, 1.2); pool.position.set(post.x, post.y - 4 * lampK, PALMS + 2); s.add(pool);
    const lampTop = new THREE.Vector3(post.x, post.y + 3 * lampK, PALMS - 0.1);
    const left = cable(crowns[0], crowns[1], 1.6 * kP * 0.5, 0.5 * lampK);
    const mid = cable(crowns[1], lampTop, 2.0 * kP * 0.5, 0.5 * lampK);
    s.add(left.mesh, mid.mesh);
    for (let i = 0; i < 5; i++) bulbs.push({ p: left.at((i + 0.5) / 5).add(new THREE.Vector3(0, -1.2 * lampK, 0)), r: 1.3 * lampK });
    for (let i = 0; i < 3; i++) {
      const p = mid.at((i + 1) / 4), l = new Lantern(p.x, p.y, p.z, 0);
      l.scale.setScalar(kP * 0.75); this.lamps.push(l); s.add(l);
    }
    this.flies = new Embers(26, { x: [-70, 70], y: [PROMENADE, PROMENADE + 9], z: [PALMS - 2, SEAWALL + 10] }, [0xd8ff8a, 0xfff0a0], 0.015, 0.45);
    s.add(this.flies);
  }

  /** The road mirror on the lamp post. Its glass is lit by the truck it shows, so the night never dims it. */
  private buildMirror(look: TruckLook | null): void {
    const z = SEAWALL + 2.4, k = U * depthScale(z), { x, y, w, h } = MIRROR, map = tex(paintMirror(look));
    map.name = truckKey(look);
    const face = new THREE.Mesh(new THREE.PlaneGeometry(w * k, h * k), new THREE.MeshBasicMaterial({ map, alphaTest: 0.5, fog: false }));
    face.position.copy(at(x, y + h / 2, z)); this.scene.add(face);
    this.scene.add(slab(x - 5, y + h / 2 - 5, x + 5, y + h / 2 + 5, z - 0.1, 0.8, flat(0xa84c1c, 0.6)));
  }

  /** Along the promenade, in the gaps between the guests. Nothing stands or hangs before the road mirror. */
  private buildFestival(dress: FestivalDress): void {
    const f = this.festival = new Festival3D(dress, { tint: 0xb8acd4, power: 1.1, seed: 2 });
    const spot = (px: number, py: number) => onLevel(px, py, PROMENADE);
    for (const px of [38, 126, 440]) { const p = spot(px, 101); f.stall(p, 0.78 * depthScale(p.z)); }
    const mid = spot(192, 101); f.heart(mid, 0.8 * depthScale(mid.z));
    f.crowd([[262, 99, 1], [274, 101, 0], [364, 100, 0], [375, 98, 1], [415, 98, 0], [62, 98, 0], [160, 98, 0]].map(([px, py, stroll]) => { const at = spot(px, py); return { at, scale: 0.8 * depthScale(at.z), stroll: !!stroll }; }));
    const rack = spot(222, 97); f.boards(rack, 0.62 * depthScale(rack.z));
    const flowers = spot(266, 106); f.planter(flowers, 0.7 * depthScale(flowers.z), 3);
    const z = SEAWALL + 6, k = depthScale(z), poles = [-12, 236, 492].map((px) => { const top = at(px, 30, z); return f.mast(top.clone().setY(PROMENADE), top.y - PROMENADE, k * 0.7); });
    poles.slice(1).forEach((b, i) => f.string(poles[i], b, { count: 9, sag: 6 * U * k, scale: 0.6 * k }));
    f.petalsIn(at(240, 60, SEAWALL + 12), new THREE.Vector3(34 * k, 7 * k, 10), 44, k);
    f.lamp(at(170, 84, SEAWALL + 14), 90, 40).lamp(at(420, 84, SEAWALL + 14), 70, 36);
    this.scene.add(f.finish());
  }

  /** The striped awning outside, seen from under it: it slopes off the wall and ends in a scalloped valance. */
  private buildAwning(bulbs: { p: THREE.Vector3; r: number }[]): void {
    const zA = WALL - 2.2, kA = depthScale(zA), hem = 0.5;
    const a0 = new THREE.Vector3(0, at(0, WINDOW.y, WALL).y + 0.05, WALL - 0.3);
    const a1 = new THREE.Vector3(0, at(0, WINDOW.y + 12, zA).y + hem, zA);
    const reps = 70 / (16 * U * kA);
    const cloth = new THREE.MeshStandardMaterial({ map: tile(stripes(), reps, 1), roughness: 0.9, side: THREE.DoubleSide });
    cloth.emissiveMap = cloth.map; cloth.emissive.set(0xffffff); cloth.emissiveIntensity = 0.12;
    const roof = box(70, 0.08, a0.distanceTo(a1), cloth, 0, (a0.y + a1.y) / 2, (a0.z + a1.z) / 2);
    roof.rotation.x = -Math.atan2(a0.y - a1.y, a0.z - a1.z); this.scene.add(roof);
    const hemMat = new THREE.MeshStandardMaterial({ map: tile(valance(), reps, 1), alphaTest: 0.5, roughness: 0.9, side: THREE.DoubleSide, emissive: 0xffffff, emissiveIntensity: 0.12 });
    hemMat.emissiveMap = hemMat.map;
    const v = new THREE.Mesh(new THREE.PlaneGeometry(70, hem), hemMat); v.position.set(0, a1.y - hem / 2, zA); this.scene.add(v);
    // String lights along the valance, every 20 px like the 2D ones.
    const y = a1.y - hem - 0.12;
    for (let px = WINDOW.x + 8; px < WINDOW.x + WINDOW.w; px += 20) bulbs.push({ p: new THREE.Vector3(at(px, 0, zA + 0.08).x, y, zA + 0.08), r: 1.4 * U * kA });
  }

  private buildKitchen(): void {
    const s = this.scene, wall = steel(0x4a5662, [8, 1]), trim = steel(0xd0dae0, [12, 1]);
    // Warm kitchen light that dies out before the promenade, so the night outside stays moonlit.
    this.lamp = new THREE.PointLight(0xffd6a8, 60, 30, 1.2); this.lamp.position.set(0, 1, 6); s.add(this.lamp);

    // Window wall: steel round the opening, a warm strip light over it, the ledge under it.
    s.add(slab(-40, -40, 520, WINDOW.y, WALL, 0.3, wall), slab(-40, WINDOW.y, WINDOW.x, LEDGE.y + LEDGE.h, WALL, 0.3, wall), slab(WINDOW.x + WINDOW.w, WINDOW.y, 520, LEDGE.y + LEDGE.h, WALL, 0.3, wall));
    s.add(slab(WINDOW.x - 2, WINDOW.y - 2, WINDOW.x + WINDOW.w + 2, WINDOW.y, WALL + 0.1, 0.4, trim), slab(WINDOW.x - 2, WINDOW.y, WINDOW.x, LEDGE.y, WALL + 0.1, 0.4, trim), slab(WINDOW.x + WINDOW.w, WINDOW.y, WINDOW.x + WINDOW.w + 2, LEDGE.y, WALL + 0.1, 0.4, trim));
    s.add(slab(WINDOW.x + 4, 5, WINDOW.x + WINDOW.w - 4, 8, WALL + 0.5, 0.2, glowing(0xffe8c8, 1.5)));
    s.add(slab(-40, LEDGE.y, 520, LEDGE.y + LEDGE.h, WALL + 0.5, 1.7, steel(0xe4ecf0, [14, 1])));
    s.add(slab(-40, LEDGE.y + LEDGE.h, 520, COUNTER_BACK + 2, WALL, 0.3, steel(0x6a7682, [10, 1])));
    for (const x of [120, 204, 276, 360]) s.add(slab(x, LEDGE.y + LEDGE.h, x + 1, COUNTER_BACK, WALL + 0.02, 0.04, flat(0x2a323a)));

    // Menu light box over the sauce corner, between the second and third boards.
    const mx0 = SEAT_X[1] + BOARD.w / 2 + 5, mx1 = SEAT_X[2] - BOARD.w / 2 - 5, menu = menuBox(Math.round(mx1 - mx0), 18);
    const face = new THREE.MeshBasicMaterial({ map: pixTex(menu), color: new THREE.Color(1.25, 1.25, 1.25) }), frame = flat(0x10141a, 0.6);
    s.add(slab(mx0, LEDGE.y + LEDGE.h + 1, mx1, LEDGE.y + LEDGE.h + 19, WALL + 0.14, 0.12, [frame, frame, frame, frame, face, frame]));

    // Counter: steel top from the wall to a bright nosing over the cupboards.
    s.add(box(60, 0.3, -WALL, steel(0x8e9aa6, [14, 2]), 0, COUNTER - 0.15, WALL / 2));
    s.add(box(60, 5 * U, 0.3, steel(0xe8f0f4, [14, 1]), 0, COUNTER - 1.2 * U, 0.14));
    // Cold rail in the first gap: a steel well of crushed ice for the filling.
    const rx0 = SEAT_X[0] + BOARD.w / 2 + 5, rx1 = SEAT_X[1] - BOARD.w / 2 - 5;
    const ice = new THREE.MeshStandardMaterial({ map: tex(speckle(['#a8cce6', '#ffffff', '#d4ecfa', '#7ea4c4'], 16, 3, 0.7), { repeat: [4, 2] }), roughness: 0.3, emissive: 0x1a3a5a, emissiveIntensity: 0.4 });
    this.inset(rx0, rx1, BOARD.y - 6, OVEN.y, ice);
    // Sauce corner: squeeze bottles at the back, the garnishes in pans at the front.
    const rim = steel(0xc8d4dc);
    SAUCES.forEach((sauce, i) => {
      const px = mx0 + 10 + i * 18, p = onLevel(px, 164, COUNTER), k = U * depthScale(p.z), h = 16 * k;
      const bottle = new THREE.Mesh(new THREE.CylinderGeometry(4 * k, 4 * k, h, 12), new THREE.MeshStandardMaterial({ color: SAUCE_COLORS[sauce], roughness: 0.35 }));
      bottle.position.set(p.x, COUNTER + h / 2, p.z);
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.6 * k, 3 * k, 6 * k, 10), flat(0xe0e4e8, 0.4)); cap.position.set(p.x, COUNTER + h + 3 * k, p.z);
      s.add(bottle, cap);
    });
    GARNISHES.filter((g) => g !== 'None').forEach((g, i) => {
      const top = new THREE.MeshStandardMaterial({ map: tex(speckle([hex(GARNISH_COLORS[g]), '#f4f0dc', hex(GARNISH_COLORS[g]), '#2a3a2a'], 16, 7 + i, 0.6)), roughness: 0.8 });
      this.inset(mx0 + 4 + i * 24, mx0 + 26 + i * 24, OVEN.y - 10, OVEN.y, top, rim);
    });

    // Cupboards under the counter, with the oven's hole left open, and a diamond-plate kick plate.
    const front = steel(0x56626e, [6, 3]);
    s.add(slab(-40, OVEN.y, OVEN.x, 300, 0, 0.3, front), slab(OVEN.x, OVEN.y + OVEN.h, OVEN.x + OVEN.w, 300, 0, 0.3, front), slab(OVEN.x + OVEN.w, OVEN.y, 520, 300, 0, 0.3, front));
    const door = steel(0x6a7682), handle = steel(0xd4dee4);
    for (let x = OVEN.x + OVEN.w + 4; x + 60 <= 476; x += 64) s.add(slab(x, OVEN.y + 8, x + 60, 250, 0.12, 0.12, door), slab(x + 29, OVEN.y + 14, x + 31, OVEN.y + 26, 0.24, 0.12, handle));
    s.add(slab(-40, 254, 520, 300, 0.14, 0.14, new THREE.MeshStandardMaterial({ map: tile(diamondPlate(), 70, 6), roughness: 0.5, metalness: 0.3 })));
  }

  /** A pan set in the counter top, its filling just proud of the steel so it shows, covering Phaser x0-x1 and y0-y1 (y1 at the front edge). */
  private inset(x0: number, x1: number, y0: number, y1: number, fill: THREE.Material, rim: THREE.Material = steel(0x262e36)): void {
    const back = onLevel((x0 + x1) / 2, y0, COUNTER).z, fz = onLevel((x0 + x1) / 2, y1, COUNTER).z, mz = (back + fz) / 2, k = depthScale(mz);
    const w = (x1 - x0) * U * k, d = fz - back, x = at((x0 + x1) / 2, 0, mz).x, l = 1.5 * U * k;
    this.scene.add(box(w, 0.1, d, [rim, rim, fill, rim, rim, rim], x, COUNTER - 0.04, mz));
    for (const [bw, bd, bx, bz] of [[w, l, x, back], [w, l, x, fz], [l, d, x - w / 2, mz], [l, d, x + w / 2, mz]]) this.scene.add(box(bw, 0.05, bd, rim, bx, COUNTER + 0.01, bz));
  }

  private buildBulbs(list: { p: THREE.Vector3; r: number }[]): void {
    this.bulbs = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffffff }), list.length);
    const m4 = new THREE.Matrix4();
    list.forEach(({ p, r }, i) => {
      // Past 1.0 so the bloom picks them up.
      const c = new THREE.Color(BULB_COLORS[i % BULB_COLORS.length]).multiplyScalar(2.2);
      this.bulbBase.push(c); this.bulbs.setMatrixAt(i, m4.makeScale(r, r, r).setPosition(p)); this.bulbs.setColorAt(i, c);
    });
    this.bulbs.frustumCulled = false;
    this.scene.add(this.bulbs);
  }

  update(dt: number, view: PhaserView): void {
    this.t += dt;
    const t = this.t, still = view.reducedMotion, o = this.oven;
    // The eye drifts a little with the pointer: the night slides behind the window while the kitchen stays put.
    // It holds nearly still at the workbench, which stands so close that the dough would slide about on it.
    const { bench, glow } = this.live, sway = still ? 0 : 1 - 0.85 * bench;
    this.camera.eye.set(view.look.x * 0.45 * sway, EYE.up + view.look.y * 0.18 * sway, EYE.back);
    this.camera.frame(view);

    // The bench rolls away downward as the Smoothie Station it hid comes up.
    this.bench.visible = bench > 0;
    this.bench.position.y = -5 * (1 - bench);
    // At its usual height the kitchen light would burn a hole in boards this close to it.
    this.lamp.position.set(5 * bench, 1 + 4.5 * bench, 6);
    if (this.station) this.station.position.y = -7 * bench;
    this.glow += (glow - this.glow) * Math.min(1, dt * 3);
    const g = this.glow, flick = g > 0 ? 0.94 + Math.sin(t * 9) * 0.03 + Math.sin(t * 23) * 0.03 : 0;
    o.light.intensity = 24 * g * flick;
    o.brick.emissiveIntensity = 0.3 * g * flick;
    o.coils.color.setRGB(0.08 + 2.3 * g, 0.06 + 0.6 * g, 0.06 + 0.12 * g);
    o.halo.material.opacity = 0.16 * g * flick;
    o.pilot.color.setHex(glow > 0 ? 0xff8a2a : 0x3a2420).multiplyScalar(glow > 0 ? 1.8 : 1);

    this.cat?.frame(t % 6.1 < 0.15 ? 'blink' : `s${Math.floor(t * 5) % 8}`);
    if (!still) this.palms.forEach((p, i) => { p.rotation.z = Math.sin(t * 0.5 + i * 1.7) * 0.025; });
    this.lamps.forEach((l, i) => l.tick(t, i));
    this.festival?.tick(t, still);
    this.bulbBase.forEach((c, i) => this.bulbs.setColorAt(i, this.col.copy(c).multiplyScalar(0.86 + 0.14 * Math.sin(t * 2 + i * 1.9))));
    this.bulbs.instanceColor!.needsUpdate = true;
    const beat = t % 5;
    this.beacon.material.opacity = beat < 0.4 ? 0.9 * Math.sin((beat / 0.4) * Math.PI) : 0;
    this.boats.forEach((b, i) => { b.material.opacity = 0.62 + 0.08 * Math.sin(t * 1.3 + i * 2); });
    this.water.uniforms.uTime.value = t;
  }

  tickPoints(px: number): void { this.flies.tick(this.t, px); }
  dispose(): void { this.cat?.free(); this.station?.free(); }
}
