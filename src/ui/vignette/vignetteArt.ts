// Procedural pixel art for the day/night transition vignettes. Every texture is built once per
// game (cached by key) in the same dithered 16/32-bit style as BootScene's backgrounds.
// Coordinates are in "vignette pixels": the scene renders a 240x135 world at camera zoom 2.
import Phaser from 'phaser';
import { PALETTE } from '../../config/gameConfig';
import { bayer, css, ditherGradient, fromRows, rgb, silhouette } from '../art';

export const VW = 240; // vignette world width (pixels), shown at 2x
export const VH = 135;
export const HZ = 70; // horizon line
export const WATER = 104; // boat waterline (y of BoatView origin)
export const DECK_Y = 92; // top of the dock planks (avatar feet)
export const DOCK_X = -4;
export const DOCK_W = 100;
export const DOCK_END = DOCK_X + DOCK_W;
export const PAN = 40; // morning camera pan, in world px
export const SKY_W = 256; // background layers are a bit wider than the view for parallax

const OUTLINE = 0x141020;

/** Shoreline of the evening beach: x of the water's edge for a world y (sand is to the right). */
export function shoreX(y: number): number {
  if (y < 84) return VW + 40;
  return 140 + (VH - y) * 0.69 + Math.sin(y * 0.6) * 1.5;
}

function seongsan(x: number, cx: number, halfW: number, h: number): number {
  const d = Math.abs(x - cx) / halfW;
  if (d > 1) return 0;
  const rim = 0.42;
  const base = d < rim ? 1 : Math.pow(1 - (d - rim) / (1 - rim), 0.7);
  const ridges = d > rim ? Math.sin(x * 1.3) * 1.1 : (Math.abs(x - cx) < halfW * rim * 0.7 ? -1 : 0);
  return Math.max(0, h * base + ridges);
}
function hallasan(x: number, cx: number, halfW: number, h: number): number {
  const d = (x - cx) / halfW;
  return Math.abs(d) > 1 ? 0 : h * Math.pow(Math.cos((d * Math.PI) / 2), 1.6);
}

function canvas(scene: Phaser.Scene, key: string, w: number, h: number): CanvasRenderingContext2D | null {
  if (scene.textures.exists(key)) return null;
  return scene.textures.createCanvas(key, w, h)!.getContext();
}
function done(scene: Phaser.Scene, key: string) { (scene.textures.get(key) as Phaser.Textures.CanvasTexture).refresh(); }
function px(ctx: CanvasRenderingContext2D, x: number, y: number, c: number, w = 1, h = 1, a = 1) {
  ctx.fillStyle = css(rgb(c), a);
  ctx.fillRect(x, y, w, h);
}
const hash = (n: number) => { const s = Math.sin(n * 127.1) * 43758.5453; return s - Math.floor(s); };

/** A disc with a bright core, used for the sunrise and sunset suns. */
function sun(scene: Phaser.Scene, key: string, r: number, core: number, rim: number, halo: number) {
  const s = r * 2 + 9;
  const ctx = canvas(scene, key, s, s);
  if (!ctx) return;
  const c = Math.floor(s / 2);
  for (let y = 0; y < s; y++) for (let x = 0; x < s; x++) {
    const d = Math.sqrt((x - c) ** 2 + (y - c) ** 2);
    if (d <= r - 3) px(ctx, x, y, core);
    else if (d <= r) px(ctx, x, y, rim);
    else if (d <= r + 4 && bayer(x, y) < (1 - (d - r) / 4) * 0.5) px(ctx, x, y, halo);
  }
  done(scene, key);
}

/** Soft dithered disc, blended additively for lamp and coal glows. The white one is tinted where it's used. */
function glow(scene: Phaser.Scene, key: string, color: number, w = 32, h = w) {
  const ctx = canvas(scene, key, w, h);
  if (!ctx) return;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const d = Math.hypot((x - w / 2 + 0.5) / (w / 2), (y - h / 2 + 0.5) / (h / 2));
    if (d < 1 && bayer(x, y) < Math.pow(1 - d, 1.4)) px(ctx, x, y, color);
  }
  done(scene, key);
}

function dawn(scene: Phaser.Scene) {
  let ctx = canvas(scene, 'vig-dawn-sky', SKY_W, HZ);
  if (ctx) {
    ditherGradient(ctx, 0, 0, SKY_W, HZ, [0x1d1b4a, 0x3e2f6a, 0x9a4a72, 0xe8785a, PALETTE.tangerine, 0xffd88a], 14);
    // A few last stars in the indigo, and thin sunlit cloud streaks.
    for (let i = 0; i < 18; i++) px(ctx, Math.floor(hash(i) * SKY_W), Math.floor(hash(i + 50) * 18), 0xeaf4ef, 1, 1, 0.5 + hash(i + 9) * 0.4);
    const cloud = (cx: number, cy: number, w: number) => {
      for (let x = 0; x < w; x++) {
        const t = x / w;
        const th = Math.round(Math.sin(t * Math.PI) * 2.2);
        px(ctx!, cx + x, cy - th, 0xffc49a, 1, th + 1);
        px(ctx!, cx + x, cy + 1, 0xc0607a);
      }
    };
    cloud(24, 30, 46); cloud(60, 36, 30); cloud(150, 22, 54); cloud(196, 44, 34);
    done(scene, 'vig-dawn-sky');
  }
  ctx = canvas(scene, 'vig-dawn-peaks', SKY_W, 32);
  if (ctx) {
    silhouette(ctx, 0, SKY_W, 32, (x) => hallasan(x, 40, 110, 17), css(rgb(0xb0687a)));
    silhouette(ctx, 0, SKY_W, 32, (x) => seongsan(x, 196, 40, 22), css(rgb(0x4a2c4e)));
    // Rim light on the crater's sunward edge.
    for (let x = 156; x < 236; x++) {
      const h = Math.round(seongsan(x, 196, 40, 22));
      if (h > 0 && bayer(x, 0) < 0.5) px(ctx, x, 32 - h, 0xe8785a);
    }
    done(scene, 'vig-dawn-peaks');
  }
  ctx = canvas(scene, 'vig-dawn-sea', SKY_W, VH - HZ);
  if (ctx) {
    ditherGradient(ctx, 0, 0, SKY_W, VH - HZ, [0xf0a060, 0x8a8aa0, 0x3a8aa8, 0x1d6a8a, 0x1d4a7a], 12);
    glitter(ctx, 150, [0xfff6d8, PALETTE.canola]);
    swells(ctx, 0x9ed4e0);
    done(scene, 'vig-dawn-sea');
  }
  sun(scene, 'vig-dawn-sun', 12, 0xfff6d8, 0xffe48a, 0xffc070);
  rows(scene, 'vig-gull-0', ['k.....k', '.kk.kk.', '...k...'], { k: 0x2a2036 });
  rows(scene, 'vig-gull-1', ['.......', 'kkk.kkk', '...k...'], { k: 0x2a2036 });
  dock(scene);
}

/** Sun-glitter column under a low sun: broken dashes that widen toward the viewer. */
function glitter(ctx: CanvasRenderingContext2D, cx: number, cols: number[]) {
  const H = VH - HZ;
  for (let y = 1; y < H; y += 2) {
    const wdt = 4 + y * 0.7;
    for (let x = Math.floor(cx - wdt); x < cx + wdt; x++) {
      const fall = 1 - Math.abs(x - cx) / wdt;
      if (bayer(x * 3, y) < 0.3 * fall + 0.05 && hash(x * 7 + y) > 0.35) px(ctx, x, y, cols[(x + y) % 3 === 0 ? 0 : 1]);
    }
  }
}

/** Faint horizontal swell lines, sparser near the horizon. */
function swells(ctx: CanvasRenderingContext2D, c: number) {
  for (let i = 0; i < 70; i++) {
    const y = Math.floor(Math.pow(hash(i + 3), 0.7) * (VH - HZ - 2)) + 2;
    const len = 2 + Math.floor(y / 6 + hash(i) * 5);
    px(ctx, Math.floor(hash(i + 77) * SKY_W), y, c, len, 1, 0.35);
  }
}

/** Wooden pier, front view: planked deck, posts into the water, bollard and a lantern. */
function dock(scene: Phaser.Scene) {
  const top = 16; // room above the deck for the lantern and bollard
  const H = top + (WATER - DECK_Y) + 10;
  const ctx = canvas(scene, 'vig-dock', DOCK_W, H);
  if (!ctx) return;
  const d = top; // deck top row
  // Posts first (behind the deck's front edge).
  for (const x of [6, 32, 58, 84, DOCK_W - 6]) {
    const yEnd = top + (WATER - DECK_Y) + 2;
    px(ctx, x - 1, d + 5, OUTLINE, 5, yEnd - d - 5);
    px(ctx, x, d + 5, 0x7a4e2c, 1, yEnd - d - 5);
    px(ctx, x + 1, d + 5, 0x5a3a24, 1, yEnd - d - 5);
    px(ctx, x + 2, d + 5, 0x3a2418, 1, yEnd - d - 5);
    // Submerged part, fading into the water.
    for (let k = 0; k < 7; k++) if (bayer(x, k) < 0.6 - k * 0.08) px(ctx, x, yEnd + k, 0x1d4a6a, 3, 1);
    px(ctx, x - 2, yEnd - 1, 0xeaf4ef, 7, 1, 0.8); // foam ring
  }
  // Diagonal braces between posts.
  for (let i = 0; i < 3; i++) {
    const x0 = 9 + i * 26;
    for (let k = 0; k < 22; k++) px(ctx, x0 + k, d + 6 + Math.floor(k * 0.3), 0x3a2418);
  }
  // Deck: outline, sunlit top edge, two plank rows with staggered seams.
  px(ctx, 0, d, OUTLINE, DOCK_W, 6);
  px(ctx, 0, d + 1, 0xd8a060, DOCK_W - 1, 1);
  px(ctx, 0, d + 2, 0x9a6438, DOCK_W - 1, 2);
  px(ctx, 0, d + 4, 0x6a4228, DOCK_W - 1, 1);
  for (let x = 3; x < DOCK_W - 1; x += 9) { px(ctx, x, d + 2, 0x4a2e1c); px(ctx, x + 4, d + 3, 0x4a2e1c); }
  px(ctx, DOCK_W - 1, d, OUTLINE, 1, 6);
  // Bollard with a coil of rope at the dock end.
  const bx = DOCK_W - 8;
  px(ctx, bx - 1, d - 5, OUTLINE, 5, 5);
  px(ctx, bx, d - 4, 0x4a4352, 3, 4);
  px(ctx, bx, d - 4, 0x6a6372, 1, 4);
  px(ctx, bx - 2, d - 2, 0xc8a870, 7, 1);
  // Lantern post near the shore end, still lit at dawn.
  const lx = 14;
  px(ctx, lx, d - 13, OUTLINE, 1, 13);
  px(ctx, lx - 2, d - 16, OUTLINE, 5, 4);
  px(ctx, lx - 1, d - 15, 0xffd070, 3, 2);
  done(scene, 'vig-dock');
}

function dusk(scene: Phaser.Scene) {
  let ctx = canvas(scene, 'vig-sunset-sky', SKY_W, HZ);
  if (ctx) {
    ditherGradient(ctx, 0, 0, SKY_W, HZ, [0x3e2a5e, 0x7a3a66, 0xc8505a, 0xe8703a, PALETTE.tangerine, 0xffc860], 14);
    const cloud = (cx: number, cy: number, w: number) => {
      for (let x = 0; x < w; x++) {
        const th = Math.round(Math.sin((x / w) * Math.PI) * 2);
        px(ctx!, cx + x, cy - th, 0x5a2a52, 1, th + 1);
        px(ctx!, cx + x, cy + 1, 0xffa060);
      }
    };
    cloud(70, 26, 60); cloud(120, 34, 40); cloud(10, 40, 34); cloud(176, 18, 50);
    done(scene, 'vig-sunset-sky');
  }
  ctx = canvas(scene, 'vig-dusk-sky', SKY_W, HZ);
  if (ctx) {
    ditherGradient(ctx, 0, 0, SKY_W, HZ, [0x07061a, 0x14123a, PALETTE.indigo, 0x3e2f6a, 0x8a4a6a], 12);
    for (let i = 0; i < 40; i++) {
      const y = Math.floor(hash(i + 300) * 44);
      px(ctx, Math.floor(hash(i + 200) * SKY_W), y, i % 7 === 0 ? PALETTE.canola : 0xeaf4ef, 1, 1, 0.9 - y / 60);
    }
    done(scene, 'vig-dusk-sky');
  }
  ctx = canvas(scene, 'vig-dusk-peaks', SKY_W, 30);
  if (ctx) {
    silhouette(ctx, 0, SKY_W, 30, (x) => hallasan(x, 150, 120, 20), css(rgb(0x4a2a4e)));
    silhouette(ctx, 0, SKY_W, 30, (x) => hallasan(x, 230, 40, 9), css(rgb(0x3a2040)));
    done(scene, 'vig-dusk-peaks');
  }
  ctx = canvas(scene, 'vig-sunset-sea', SKY_W, VH - HZ);
  if (ctx) {
    ditherGradient(ctx, 0, 0, SKY_W, VH - HZ, [0xe8904a, 0xa04a5a, 0x4a3060, 0x2a2a5a, PALETTE.indigo], 12);
    glitter(ctx, 50, [0xffe48a, PALETTE.tangerine]);
    swells(ctx, 0xffb070);
    done(scene, 'vig-sunset-sea');
  }
  ctx = canvas(scene, 'vig-dusk-sea', SKY_W, VH - HZ);
  if (ctx) {
    ditherGradient(ctx, 0, 0, SKY_W, VH - HZ, [0x5a3a6a, 0x24285a, 0x14204a, 0x0c1430], 10);
    swells(ctx, 0x6a6aa0);
    done(scene, 'vig-dusk-sea');
  }
  sun(scene, 'vig-sunset-sun', 11, 0xffe8a0, 0xffb050, 0xf37a2b);
  beach(scene);
  stall(scene);
  grill(scene);
  foodTruck(scene);
  truckWindow(scene);
  sushiHouse(scene);
  sushiRooms(scene);
  sushiLantern(scene, 'vig-lantern-off', [0x4a4048, 0x5e5054, 0x3a3240]);
  sushiLantern(scene, 'vig-lantern-on', [0xffd68a, 0xfff2c8, 0xf2a048]);
}

/** Sand to the right of the shoreline, wet band at the water's edge, a few basalt rocks. */
function beach(scene: Phaser.Scene) {
  const ctx = canvas(scene, 'vig-beach', VW, VH - HZ);
  if (!ctx) return;
  const stops = [0xd8a070, 0xc08860, 0x9a6a50, 0x6a4a44].map(rgb);
  for (let yy = 0; yy < VH - HZ; yy++) {
    const y = yy + HZ;
    const sx = Math.round(shoreX(y));
    const t = yy / (VH - HZ);
    const f = t * (stops.length - 1);
    const lo = Math.min(stops.length - 2, Math.floor(f));
    for (let x = Math.max(0, sx); x < VW; x++) {
      const c = f - lo > bayer(x, y) ? stops[lo + 1] : stops[lo];
      const wet = x - sx < 3;
      ctx.fillStyle = wet ? css([Math.round(c[0] * 0.7), Math.round(c[1] * 0.68), Math.round(c[2] * 0.75)]) : css(c);
      ctx.fillRect(x, yy, 1, 1);
      if (!wet && hash(x * 13 + y * 7) > 0.985) px(ctx, x, yy, 0xf0d0a0);
    }
  }
  // Basalt rocks half-buried in the sand.
  const rock = (cx: number, cy: number, r: number) => {
    for (let y = -r; y <= 0; y++) for (let x = -r - 1; x <= r + 1; x++) {
      if ((x * x) / ((r + 1) * (r + 1)) + (y * y) / (r * r) > 1) continue;
      px(ctx, cx + x, cy + y - HZ, y === -r || Math.abs(x) === r + 1 ? OUTLINE : (x < 0 && y < -r / 2 ? PALETTE.basaltLight : PALETTE.basalt));
    }
  };
  rock(232, 124, 3); rock(170, 130, 2); rock(226, 96, 2);
  done(scene, 'vig-beach');
}

/** The Beach Grill stand: striped Hallabong awning on two posts over a plank counter. */
export const STALL = { x: 174, y: 106, w: 62, h: 46 }; // x,y = bottom-left in world
function stall(scene: Phaser.Scene) {
  const { w, h } = STALL;
  const ctx = canvas(scene, 'vig-stall', w, h);
  if (!ctx) return;
  // Back counter.
  px(ctx, 4, 28, OUTLINE, w - 8, h - 28);
  px(ctx, 5, 29, 0xb07a48, w - 10, 1);
  for (let y = 30; y < h - 1; y++) px(ctx, 5, y, (y - 30) % 4 === 3 ? 0x5a3a24 : 0x8a5a34, w - 10, 1);
  // Counter props: a turquoise cooler and two bottles.
  px(ctx, 10, 22, OUTLINE, 10, 7); px(ctx, 11, 23, PALETTE.turquoise, 8, 5); px(ctx, 11, 23, 0xeaf4ef, 8, 1);
  px(ctx, 44, 22, OUTLINE, 3, 7); px(ctx, 45, 23, 0x3a8a5a, 1, 5);
  px(ctx, 48, 24, OUTLINE, 3, 5); px(ctx, 49, 25, 0xc8a050, 1, 3);
  // Posts.
  for (const x of [1, w - 4]) { px(ctx, x, 6, OUTLINE, 3, h - 6); px(ctx, x + 1, 6, 0x7a4e2c, 1, h - 7); }
  // Awning: alternating tangerine / foam stripes with a scalloped hem.
  px(ctx, 0, 2, OUTLINE, w, 9);
  for (let x = 1; x < w - 1; x++) {
    const stripe = Math.floor((x - 1) / 5) % 2 === 0;
    const c = stripe ? PALETTE.tangerine : 0xf4e8d8;
    const sh = stripe ? PALETTE.tangerineDark : 0xc8b8a8;
    px(ctx, x, 3, c, 1, 6);
    px(ctx, x, 8, sh);
    const s = (x - 1) % 5;
    if (s >= 1 && s <= 3) { px(ctx, x, 9, c); px(ctx, x, 10, OUTLINE); } else px(ctx, x, 9, OUTLINE);
  }
  px(ctx, 1, 3, 0xffffff, w - 2, 1, 0.35);
  // Sign board on the roof.
  px(ctx, 14, -2 + 2, OUTLINE, w - 28, 3);
  done(scene, 'vig-stall');
}

/** Basalt-black kettle grill on three legs with its tangerine lid propped open behind it. */
function grill(scene: Phaser.Scene) {
  const ctx = canvas(scene, 'vig-grill', 20, 22);
  if (!ctx) return;
  // Open lid behind, tilted back.
  for (let y = 0; y < 9; y++) {
    const half = Math.round(Math.sqrt(1 - ((y - 4.5) / 5) ** 2) * 4);
    px(ctx, 13 - half, y, OUTLINE, half * 2 + 2, 1);
    if (y > 0 && y < 8) px(ctx, 14 - half, y, y < 3 ? 0xffb04a : PALETTE.tangerine, half * 2, 1);
  }
  px(ctx, 13, 0, OUTLINE, 2, 1);
  // Grate line + bowl.
  px(ctx, 1, 8, OUTLINE, 18, 1);
  px(ctx, 2, 9, 0x6a6372, 16, 1);
  for (let y = 0; y < 6; y++) {
    const half = Math.round(Math.sqrt(1 - (y / 6) ** 2) * 8);
    px(ctx, 10 - half - 1, 10 + y, OUTLINE, half * 2 + 2, 1);
    px(ctx, 10 - half, 10 + y, y === 0 ? 0x4a4352 : PALETTE.basalt, half * 2, 1);
    if (y < 3) px(ctx, 10 - half, 10 + y, PALETTE.basaltLight, 2, 1);
  }
  // Legs.
  px(ctx, 4, 16, OUTLINE, 1, 6); px(ctx, 15, 16, OUTLINE, 1, 6); px(ctx, 10, 16, OUTLINE, 1, 5);
  px(ctx, 5, 19, OUTLINE, 10, 1);
  done(scene, 'vig-grill');
}

/** The Food Truck parked on the sand, cab toward the right edge: x,y = bottom-left in world. */
export const FOOD_TRUCK = { x: 169, y: 113, w: 70, h: 50 };
/** In truck pixels: the serving window, and the awning hem the string lights hang from. */
export const TRUCK_WINDOW = { x: 11, y: 17, w: 33, h: 10 };
export const TRUCK_HEM = { x0: 8, x1: 46, y: 15 };
/** In truck pixels: the roof vent the steam leaves by. */
export const TRUCK_VENT = { x: 50, y: 8 };
const TRUCK_TEAL = PALETTE.turquoise;
const TRUCK_TEAL_DARK = 0x1d8a8a;
const TRUCK_CREAM = 0xf4e8d8;

/** Side view: a cream-and-teal box truck with its awning propped over the serving window, cab on the right. */
function foodTruck(scene: Phaser.Scene) {
  const { w, h } = FOOD_TRUCK;
  const ctx = canvas(scene, 'vig-truck', w, h);
  if (!ctx) return;
  const ground = h - 1;
  // Body (box) and cab, outlined, then cream over a tangerine stripe over teal.
  px(ctx, 2, 12, OUTLINE, 51, ground - 6 - 12);
  for (let y = 22; y <= ground - 7; y++) px(ctx, 52, y, OUTLINE, Math.min(16, 9 + Math.max(0, y - 22)), 1);
  const fill = (x0: number, x1: number, y: number) => {
    const c = y <= 28 ? TRUCK_CREAM : y <= 30 ? PALETTE.tangerine : y >= ground - 9 ? TRUCK_TEAL_DARK : TRUCK_TEAL;
    px(ctx, x0, y, c, x1 - x0 + 1, 1);
  };
  for (let y = 13; y <= ground - 8; y++) fill(3, 51, y);
  for (let y = 23; y <= ground - 8; y++) fill(53, Math.min(66, 59 + (y - 22)), y);
  px(ctx, 3, 13, 0xffffff, 49, 1, 0.45); // roof catches the last light
  // Windshield on the slanted cab front, a headlight and a bumper.
  for (let y = 24; y <= 28; y++) px(ctx, 54, y, 0x4a6a8a, 3 + (y - 22), 1);
  px(ctx, 55, 24, 0x9ac8e0, 2, 1);
  px(ctx, 65, 33, 0xffe48a, 2, 2);
  px(ctx, 52, ground - 7, OUTLINE, 17, 2);
  // Rear door seam and its handle, and a step under it.
  px(ctx, 9, 31, TRUCK_TEAL_DARK, 1, ground - 9 - 31);
  px(ctx, 6, 34, OUTLINE, 2, 1);
  px(ctx, 0, ground - 6, OUTLINE, 6, 2);
  px(ctx, 1, ground - 6, 0xb07a48, 4, 1);
  // Serving window, dark until the lights come on (see truckWindow), with a wooden ledge.
  const W = TRUCK_WINDOW;
  px(ctx, W.x - 1, W.y - 1, OUTLINE, W.w + 2, W.h + 2);
  px(ctx, W.x, W.y, 0x2a2238, W.w, W.h);
  px(ctx, W.x - 3, W.y + W.h + 1, OUTLINE, W.w + 6, 2);
  px(ctx, W.x - 3, W.y + W.h + 1, 0xd8a060, W.w + 6, 1);
  // Awning flap propped over the window: stripes and a scalloped hem, like the Beach Grill's.
  const hem = TRUCK_HEM;
  px(ctx, hem.x0 - 1, 8, OUTLINE, hem.x1 - hem.x0 + 3, 6);
  for (let x = hem.x0; x <= hem.x1; x++) {
    const stripe = Math.floor((x - hem.x0) / 4) % 2 === 0;
    const c = stripe ? PALETTE.tangerine : 0xf4e8d8;
    px(ctx, x, 9, c, 1, 4);
    px(ctx, x, 12, stripe ? PALETTE.tangerineDark : 0xc8b8a8);
    const sc = (x - hem.x0) % 4;
    if (sc >= 1 && sc <= 2) { px(ctx, x, 13, c); px(ctx, x, 14, OUTLINE); } else px(ctx, x, 13, OUTLINE);
  }
  px(ctx, hem.x0, 9, 0xffffff, hem.x1 - hem.x0 + 1, 1, 0.35);
  px(ctx, hem.x0 - 1, 14, OUTLINE, 1, W.y - 14); // props
  px(ctx, hem.x1 + 1, 14, OUTLINE, 1, W.y - 14);
  // Roof sign: a golden roll on a plank board, on two short posts.
  px(ctx, 16, 0, OUTLINE, 22, 6);
  px(ctx, 17, 1, 0x5a3a24, 20, 4);
  px(ctx, 21, 2, 0xc8802e, 12, 2);
  px(ctx, 22, 2, 0xf4c878, 10, 1);
  for (const x of [24, 27, 30]) px(ctx, x, 3, 0x8a5020);
  px(ctx, 19, 6, OUTLINE, 1, 2); px(ctx, 34, 6, OUTLINE, 1, 2);
  // Roof vent.
  px(ctx, TRUCK_VENT.x - 1, TRUCK_VENT.y, OUTLINE, 4, 4);
  px(ctx, TRUCK_VENT.x, TRUCK_VENT.y + 1, 0x6a6372, 2, 3);
  // Wheel arches, then the wheels.
  for (const cx of [16, 54]) {
    const cy = ground - 5;
    for (let y = cy - 7; y <= ground - 7; y++) for (let x = cx - 7; x <= cx + 7; x++) {
      if ((x - cx) ** 2 + (y - cy) ** 2 <= 49) px(ctx, x, y, 0x141a24);
    }
    for (let y = cy - 5; y <= cy + 5; y++) for (let x = cx - 5; x <= cx + 5; x++) {
      const d2 = (x - cx) ** 2 + (y - cy) ** 2;
      if (d2 <= 27) px(ctx, x, y, d2 <= 5 ? 0x9a9aaa : d2 <= 8 ? 0x4a4352 : 0x2a2036);
    }
    px(ctx, cx - 1, cy - 1, 0xd8d8e0);
  }
  done(scene, 'vig-truck');
}

/** The serving window lit from inside: warm light, a shelf of jars and the oven's glow. Faded in over the dark window. */
function truckWindow(scene: Phaser.Scene) {
  const { w, h } = TRUCK_WINDOW;
  const ctx = canvas(scene, 'vig-truck-window', w, h);
  if (!ctx) return;
  ditherGradient(ctx, 0, 0, w, h, [0xffe8a8, 0xffc864, 0xf39a2b], 4);
  px(ctx, 0, 3, 0x8a5a34, w, 1); // shelf
  for (let x = 2; x < w - 2; x += 4) { px(ctx, x, 1, [0xe8603a, 0x6a9a3a, 0xf4ecd8][(x >> 2) % 3], 2, 2); }
  px(ctx, w - 9, 5, OUTLINE, 7, 5); // oven door
  px(ctx, w - 8, 6, 0xff8a3a, 5, 3);
  px(ctx, w - 8, 6, 0xffd070, 5, 1);
  done(scene, 'vig-truck-window');
}

/** The Pier Sunset Restaurant on its low cypress pier, at the top of the sand: x,y = bottom-left in world. */
export const SUSHI_HOUSE = { x: 165, y: 117, w: 75, h: 62 };
/** In house pixels: the deck's top row, where the avatar stands on it, the lit rooms, and the lanterns' top middles. */
export const SUSHI_DECK_Y = 55;
export const SUSHI_STAND_X = 9;
export const SUSHI_ROOMS = { x: 22, y: 31, w: 45, h: 22 };
export const SUSHI_LANTERNS = [{ x: 19, y: 28 }, { x: 34, y: 28 }, { x: 56, y: 28 }, { x: 70, y: 28 }] as const;
const HINOKI = 0xe6c795, HINOKI_MID = 0xc99a62, HINOKI_DARK = 0x8a5f38, NOREN = 0x27356b;
/** In house pixels: the doorway, and the noren across the top of it. */
const DOORWAY = { x: 37, y: 31, w: 17, h: 24 };
const NOREN_H = 9;

/** Front view: a wide dark tiled roof with lifted eaves over pale cypress, paper windows either side of an indigo noren. */
function sushiHouse(scene: Phaser.Scene) {
  const { w, h } = SUSHI_HOUSE;
  const ctx = canvas(scene, 'vig-sushi-house', w, h);
  if (!ctx) return;
  // Pier: posts, then the planked deck with a sunlit edge.
  for (const x of [4, 26, 48, 69]) { px(ctx, x - 1, SUSHI_DECK_Y + 4, OUTLINE, 4, h - SUSHI_DECK_Y - 4); px(ctx, x, SUSHI_DECK_Y + 4, HINOKI_DARK, 1, h - SUSHI_DECK_Y - 5); }
  px(ctx, 0, SUSHI_DECK_Y, OUTLINE, w, 5);
  px(ctx, 1, SUSHI_DECK_Y, HINOKI, w - 2, 1);
  px(ctx, 1, SUSHI_DECK_Y + 1, HINOKI_MID, w - 2, 2);
  px(ctx, 1, SUSHI_DECK_Y + 3, HINOKI_DARK, w - 2, 1);
  for (let x = 6; x < w - 2; x += 8) { px(ctx, x, SUSHI_DECK_Y + 1, HINOKI_DARK, 1, 2); }
  // Walls: cypress boards on a basalt footing, framed by posts.
  px(ctx, 19, 25, OUTLINE, 51, SUSHI_DECK_Y - 25);
  px(ctx, 20, 25, HINOKI_MID, 49, SUSHI_DECK_Y - 25);
  for (let y = 27; y < SUSHI_DECK_Y - 2; y += 3) px(ctx, 20, y, 0xb58550, 49, 1);
  px(ctx, 20, 25, HINOKI_DARK, 49, 3); // the eaves' shadow
  px(ctx, 20, SUSHI_DECK_Y - 2, 0x2a2632, 49, 2);
  for (let x = 21; x < 68; x += 5) px(ctx, x, SUSHI_DECK_Y - 2, 0x4a4556, 2, 1);
  for (const x of [20, 36, 54, 68]) { px(ctx, x, 28, HINOKI, 1, SUSHI_DECK_Y - 30); }
  // Rooms, dark until the lanterns light (see sushiRooms).
  paintRooms(ctx, 0, 0, [0x3a3044, 0x3a3044], 0x2a2238);
  // Noren: four indigo panels, a row of white crests along the top.
  const n = DOORWAY;
  px(ctx, n.x - 1, n.y - 1, OUTLINE, n.w + 2, 1);
  for (let i = 0; i < n.w; i++) {
    const slit = i % 4 === 0 && i > 0 && i < n.w - 1;
    px(ctx, n.x + i, n.y, NOREN, 1, slit ? 4 : NOREN_H);
    if (!slit) px(ctx, n.x + i, n.y + NOREN_H - 1, 0x1a244e);
    px(ctx, n.x + i, n.y + [2, 1, 2, 3][i % 4], 0xf4ecd8);
  }
  // The house crest: a coral sun going down.
  px(ctx, n.x + 7, n.y + 4, 0xf08060, 3, 1); px(ctx, n.x + 6, n.y + 5, 0xf08060, 5, 2);
  // Roof: a short upper gable on a wide lower skirt whose eaves lift at the corners.
  const mid = 44.5;
  for (let y = 4; y <= 23; y++) {
    const k = (y - 4) / 19, half = Math.round(13 + 17.5 * Math.pow(k, 1.5));
    const x0 = Math.round(mid - half), n2 = half * 2;
    px(ctx, x0 - 1, y, OUTLINE, n2 + 2, 1);
    for (let x = x0; x < x0 + n2; x++) {
      const rib = (x - Math.round(mid)) % 3 === 0;
      const base = y < 7 ? 0x6e6a86 : y > 19 ? 0x3a3650 : bayer(x, y) < 1 - k ? 0x56526e : 0x464260;
      px(ctx, x, y, rib && y > 6 ? 0x34304a : base);
    }
  }
  px(ctx, 31, 2, OUTLINE, 28, 3); // ridge
  px(ctx, 32, 3, 0x8a86a2, 26, 1);
  for (const x of [30, 58]) { px(ctx, x, 0, OUTLINE, 2, 4); px(ctx, x, 1, 0xe8b45a, 2, 1); }
  // Eave: a thin cypress fascia, its tips turned up.
  px(ctx, 13, 23, OUTLINE, 62, 4);
  px(ctx, 14, 24, HINOKI, 60, 1);
  px(ctx, 14, 25, HINOKI_DARK, 60, 1);
  for (const [x, d] of [[12, -1], [74, 1]] as const) { px(ctx, x, 21, OUTLINE, 1, 4); px(ctx, x - d, 22, HINOKI, 1, 2); }
  // The last sun catches the west slope.
  for (let y = 6; y < 22; y++) { const half = Math.round(13 + 17.5 * Math.pow((y - 4) / 19, 1.5)); px(ctx, Math.round(mid - half), y, 0xa06a86); }
  done(scene, 'vig-sushi-house');
}

/** Paper windows and the doorway below the noren. (ox, oy) moves house pixels into the texture being painted. */
function paintRooms(ctx: CanvasRenderingContext2D, ox: number, oy: number, paper: [number, number], room: number) {
  for (const x of [23, 57]) {
    px(ctx, x - 1 - ox, 32 - oy, HINOKI_DARK, 11, 15);
    for (let yy = 0; yy < 13; yy++) for (let xx = 0; xx < 9; xx++) px(ctx, x + xx - ox, 33 + yy - oy, bayer(xx, yy) < yy / 13 ? paper[1] : paper[0]);
    for (const k of [3, 6]) px(ctx, x + k - ox, 33 - oy, HINOKI_DARK, 1, 13);
    for (const k of [4, 8]) px(ctx, x - ox, 33 + k - oy, HINOKI_DARK, 9, 1);
  }
  px(ctx, DOORWAY.x - ox, DOORWAY.y + 4 - oy, room, DOORWAY.w, DOORWAY.h - 6);
}

/** The rooms lit from inside: glowing paper, and the counter seen under the noren. Faded in over the dark house. */
function sushiRooms(scene: Phaser.Scene) {
  const { x: ox, y: oy, w, h } = SUSHI_ROOMS;
  const ctx = canvas(scene, 'vig-sushi-rooms', w, h);
  if (!ctx) return;
  paintRooms(ctx, ox, oy, [0xffe6b0, 0xffc068], 0xffcf80);
  const x = DOORWAY.x - ox, top = DOORWAY.y + NOREN_H - oy, foot = DOORWAY.y + DOORWAY.h - 2 - oy;
  ditherGradient(ctx, x, top, DOORWAY.w, foot - top, [0xffe0a0, 0xffbc60, 0xe88a3c], 3);
  px(ctx, x + 1, foot - 6, HINOKI_DARK, 15, 6); // counter with two plates on it
  px(ctx, x + 1, foot - 6, HINOKI, 15, 1);
  px(ctx, x + 3, foot - 7, 0xf08060, 3, 1); px(ctx, x + 10, foot - 7, 0xf4ecd8, 3, 1);
  for (const sx of [2, 7, 12]) px(ctx, x + sx, foot - 3, 0x2a2632, 3, 1); // stools
  for (const sx of [3, 8, 13]) px(ctx, x + sx, foot - 2, 0x2a2632, 1, 2);
  // Clear what the noren covers, so it keeps its indigo in front of the light.
  ctx.clearRect(x, 0, DOORWAY.w, top);
  done(scene, 'vig-sushi-rooms');
}

/** A round paper lantern on a short cord. `tones`: paper, highlight, shade. */
function sushiLantern(scene: Phaser.Scene, key: string, [paper, hi, low]: [number, number, number]) {
  rows(scene, key, ['..k..', '.kkk.', 'pphpl', 'phhpl', 'pphpl', 'ppppl', '.kkk.', '..r..'], { k: 0x2a2036, p: paper, h: hi, l: low, r: 0xb04838 });
}

function rows(scene: Phaser.Scene, key: string, r: string[], pal: Record<string, number>) {
  if (!scene.textures.exists(key)) fromRows(scene, key, r, pal);
}

export function ensureVignetteArt(scene: Phaser.Scene, kind: 'morning' | 'evening'): void {
  glow(scene, 'vig-glow', 0xffffff);
  // Phaser's Canvas renderer ignores tints, so the restaurant's lantern light has its colour painted in.
  glow(scene, 'vig-lantern-glow', 0xb86430, 20);
  glow(scene, 'vig-sushi-pool', 0xc07038, 68, 16);
  rows(scene, 'vig-glint', ['.w.', 'wyw', '.w.'], { w: 0xffffff, y: 0xfff6d8 });
  if (kind === 'morning') dawn(scene); else dusk(scene);
}
