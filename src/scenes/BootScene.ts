// Generates every placeholder texture procedurally so the game runs with zero art files.
// Drop real Aseprite/LDtk exports into public/assets later and load them in preload().
import Phaser from 'phaser';
import { preloadBackdrops } from '../render3d/backdrop';
import { getGraphicsMode } from '../render3d/graphicsMode';
import { ALL_FISH, CLASSIC_SPECIES, FISH_TIERS, OCEAN, fishTexture, speciesById } from '../config/fishData';
import { GAME_HEIGHT, GAME_WIDTH, PALETTE } from '../config/gameConfig';
import { fetchAllScenes } from './sceneLoader';
import { registerPixelFont } from '../ui/pixelFont';
import { bayer, css, ditherGradient, fromRows, makeFish, rgb, silhouette } from '../ui/art';

const W = GAME_WIDTH;
const SLICE_MS = 22; // texture work per frame, so the loading screen keeps moving
const FONT_MS = 700, SET_MS = 1500; // the longest fonts and the 3D code may hold the title back

/** The loading screen drawn by index.html before the game's code arrives. */
interface BootScreen { step(k: number): void; done(): void }
const screen = (): BootScreen | undefined => (window as unknown as { __boot?: BootScreen }).__boot;
const within = (ms: number, p: Promise<unknown>): Promise<unknown> => Promise.race([p.catch(() => undefined), new Promise((r) => setTimeout(r, ms))]);

/** Seongsan Ilchulbong: steep ridged sides with a broad flat crater rim. */
function seongsan(x: number, cx: number, halfW: number, h: number): number {
  const d = Math.abs(x - cx) / halfW;
  if (d > 1) return 0;
  const rim = 0.42;
  const base = d < rim ? 1 : Math.pow(1 - (d - rim) / (1 - rim), 0.7);
  const ridges = d > rim ? Math.sin(x * 1.3) * 1.2 : (Math.abs(x - cx) < halfW * rim * 0.75 ? -1.5 : 0);
  return Math.max(0, h * base + ridges);
}
/** Hallasan: a wide, gentle shield volcano. */
function hallasan(x: number, cx: number, halfW: number, h: number): number {
  const d = (x - cx) / halfW;
  return Math.abs(d) > 1 ? 0 : h * Math.pow(Math.cos((d * Math.PI) / 2), 1.6);
}

export class BootScene extends Phaser.Scene {
  constructor() { super('Boot'); }

  private jobs: (() => void)[] = [];
  private total = 1;
  private rest: Promise<unknown>[] = [];
  private ready = false;

  create(): void {
    const fish = ALL_FISH.map((sp) => () => makeFish(this, fishTexture(sp.id), sp.art));
    this.jobs = [() => registerPixelFont(this), () => this.makeBasics(), ...fish, () => this.makeTierFish(), () => this.makeCustomers(),
      () => this.makeOcean(), () => this.makeFarCliffs(), () => this.makeNight(), () => this.makeTitle()];
    this.total = this.jobs.length;
    // These load alongside the textures. None of them may stop the game from opening.
    this.rest = [within(FONT_MS, Promise.all(['700 16px Fredoka', '600 16px "Plus Jakarta Sans"'].map((f) => document.fonts.load(f))))];
    if (getGraphicsMode() === '3d') {
      preloadBackdrops();
      this.rest.push(within(SET_MS, Promise.all([import('../render3d/Stage3D'), import('../render3d/HarborBackdrop3D')])));
    }
  }

  update(): void {
    if (this.ready) return;
    const t0 = performance.now();
    while (this.jobs.length && performance.now() - t0 < SLICE_MS) this.jobs.shift()!();
    screen()?.step(0.5 + 0.4 * (1 - this.jobs.length / this.total));
    if (this.jobs.length) return;
    this.ready = true;
    void Promise.all(this.rest).then(() => { this.toTitle(); });
  }

  private toTitle(): void {
    screen()?.done();
    this.scene.start('Title');
    // Their 3D sets are known only once the scenes are here.
    void fetchAllScenes(this.game).then(preloadBackdrops);
  }

  private canvas(key: string, w: number, h: number): CanvasRenderingContext2D {
    return this.textures.createCanvas(key, w, h)!.getContext();
  }
  private refresh(key: string) { (this.textures.get(key) as Phaser.Textures.CanvasTexture).refresh(); }

  private makeBasics() {
    const g = this.add.graphics();
    g.fillStyle(0xffffff).fillRect(0, 0, 1, 1);
    g.generateTexture('px', 1, 1);
    g.destroy();
    fromRows(this, 'hook', ['..w', '..w', '..w', 'w.w', 'w.w', '.w.'], { w: 0xd8dde6 });
    fromRows(this, 'smoke', ['.www.', 'wwwww', 'wwwww', 'wwwww', '.www.'], { w: 0xffffff });
    fromRows(this, 'bubble', ['.w.', 'w.w', '.w.'], { w: 0xcff6ff });
    fromRows(this, 'kelp', [
      '..gg..', '.gGg..', '.gG...', '..gG..', '...gg.', '..gGg.', '..Gg..', '.gG...',
      '.gGg..', '..gg..', '..gGg.', '...Gg.', '..gG..', '.gGg..', '.gG...', '..gg..',
    ], { g: 0x2f7a4e, G: 0x4fae5e });
    this.makeStars();
    fromRows(this, 'coin', ['.ooo.', 'oyyyo', 'oywyo', 'oyyyo', '.ooo.'], { o: PALETTE.tangerineDark, y: PALETTE.canola, w: 0xfff6c0 });
    fromRows(this, 'sparkle', ['..w..', '..w..', 'wwyww', '..w..', '..w..'], { w: 0xffffff, y: PALETTE.canola });
    fromRows(this, 'droplet', ['.w.', 'wcw', '.c.'], { w: 0xeaf4ef, c: 0x9fe6f0 });
    fromRows(this, 'flame', ['..y..', '.yoy.', 'yoroy', '.ooo.'], { y: PALETTE.canola, o: PALETTE.tangerine, r: 0xe0402a });
  }

  /** 9x9 pixel stars for ratings: full, half (left lit), empty. */
  private makeStars() {
    const mask = [
      '....y....',
      '...yyy...',
      '...ywy...',
      'yyyywyyyy',
      '.yyyyyyy.',
      '..yyyyy..',
      '..yyyyy..',
      '.yyy.yyy.',
      '.yy...yy.',
    ];
    const pal = { o: PALETTE.basaltDark, y: PALETTE.canola, w: 0xfff6c0, e: PALETTE.basaltLight };
    fromRows(this, 'star-full', mask, pal);
    fromRows(this, 'star-empty', mask.map((r) => r.replace(/[yw]/g, 'e')), pal);
    fromRows(this, 'star-half', mask.map((r) => r.split('').map((ch, i) => (i > 4 && (ch === 'y' || ch === 'w') ? 'e' : ch)).join('')), pal);
  }

  /** One texture per species (fish-<id>) is made in create(); these are the fish-1..fish-5 tier icons. */
  private makeTierFish() {
    for (const t of FISH_TIERS) makeFish(this, `fish-${t}`, speciesById(CLASSIC_SPECIES[t]).art);
  }

  private makeCustomers() {
    const rows = [
      '...kkkkk...', '..kHHHHHk..', '.kHHHHHHHk.', '.kHSSSSSHk.', '.kSSeSSeSk.', '.kSSSSSSSk.',
      '..kSSmSSk..', '...kkkkk...', '..kTTTTTk..', '.kTTTTTTTk.', 'kSkTTTTTkSk', 'kSkTTTTTkSk',
      '.k.TTTTT.k.', '..kPPPPPk..', '..kPPkPPk..', '..kPPkPPk..', '..kkk.kkk..',
    ];
    const skins = [0xf0c8a0, 0xd8a878, 0xb07850, 0xe8b890, 0x8a5a3a, 0xf4d0b0];
    const hairs = [0x2a1a14, 0x5a3a1a, 0x141018, 0xc8a050, 0x6a6a7a, 0x8a2a1a];
    const shirts = [PALETTE.turquoise, PALETTE.tangerine, 0xe86a8a, PALETTE.canola, 0x7a6ad0, 0x5ab06a];
    const pants = [0x2a3a5a, 0x4a4352, 0x5a4a3a, 0x2a2630, 0x3a5a6a, 0x6a5a4a];
    for (let i = 0; i < 6; i++) {
      fromRows(this, `cust-${i}`, rows, {
        k: 0x141020, H: hairs[i], S: skins[(i * 2) % 6], e: 0x141020, m: 0x8a3a3a, T: shirts[i], P: pants[(i + 3) % 6],
      });
    }
  }

  private makeOcean() {
    const H = OCEAN.worldHeight;
    const sY = OCEAN.surfaceY;
    const ctx = this.canvas('ocean', W, H);
    // Morning sky.
    ditherGradient(ctx, 0, 0, W, sY, [0x5fb4e0, 0x9ed4ec, 0xfde6b8], 9);
    silhouette(ctx, 0, W, sY, (x) => hallasan(x, 110, 170, 26), css(rgb(0x9fb4cc)));
    silhouette(ctx, 0, W, sY, (x) => seongsan(x, 400, 46, 18), css(rgb(0x6a7d98)));
    // Water column: turquoise shallows down to the abyss.
    ditherGradient(ctx, 0, sY, W, H - sY, [0x5ad8cc, 0x3fc6c0, 0x2392a8, 0x1d5f8a, 0x223a78, PALETTE.indigo, 0x0d0b24, 0x06050f], 22);
    // Surface foam line.
    ctx.fillStyle = css(rgb(PALETTE.foam));
    for (let x = 0; x < W; x++) if ((x + Math.round(Math.sin(x * 0.2) * 3)) % 7 < 4) ctx.fillRect(x, sY, 1, 1);
    ctx.fillStyle = css(rgb(0x9ef0ea));
    ctx.fillRect(0, sY + 1, W, 1);
    // Depth band markers: faint dotted ledges.
    for (let b = 1; b < 5; b++) {
      const y = sY + b * OCEAN.bandHeight;
      ctx.fillStyle = 'rgba(255,255,255,0.08)';
      for (let x = 0; x < W; x += 4) ctx.fillRect(x, y, 2, 1);
    }
    // Sea floor: sand with basalt rocks.
    const floorY = H - 26;
    silhouette(ctx, 0, W, H, (x) => 26 + Math.sin(x * 0.05) * 4 + Math.sin(x * 0.17) * 2, css(rgb(0x3a3448)));
    silhouette(ctx, 0, W, H, (x) => 16 + Math.sin(x * 0.07 + 1) * 3, css(rgb(0x241f30)));
    ctx.fillStyle = css(rgb(0x14101c));
    for (let i = 0; i < 160; i++) {
      const x = Math.floor((Math.sin(i * 91.7) * 0.5 + 0.5) * W);
      const y = floorY + 6 + Math.floor((Math.sin(i * 17.3) * 0.5 + 0.5) * 18);
      ctx.fillRect(x, y, 1 + (i % 2), 1);
    }
    this.refresh('ocean');
  }

  private makeFarCliffs() {
    // Jusangjeolli-style basalt columns along both edges, for the slow parallax layer.
    const H = Math.ceil(GAME_HEIGHT + (OCEAN.worldHeight - GAME_HEIGHT) * 0.5) + 20;
    const ctx = this.canvas('cliffs', W, H);
    const draw = (x0: number, dir: 1 | -1) => {
      for (let col = 0; col < 9; col++) {
        const cw = 6 + (col % 3);
        const x = dir === 1 ? x0 + col * 7 : x0 - col * 7 - cw;
        const top = 30 + Math.floor((Math.sin(col * 2.3) * 0.5 + 0.5) * 60) + col * 24;
        for (let y = top; y < H; y++) {
          const depthT = y / H;
          const c = depthT < 0.5 ? 0x1f5f78 : 0x18284e;
          ctx.fillStyle = css(rgb(c), 0.55);
          ctx.fillRect(x, y, cw, 1);
          if ((y - top) % 23 === 0) { ctx.fillStyle = 'rgba(10,8,30,0.5)'; ctx.fillRect(x, y, cw, 1); }
        }
        ctx.fillStyle = 'rgba(10,8,30,0.45)';
        ctx.fillRect(x + cw - 1, top, 1, H - top);
      }
    };
    draw(0, 1);
    draw(W, -1);
    this.refresh('cliffs');
  }

  private makeNight() {
    const ctx = this.canvas('night', W, GAME_HEIGHT);
    const horizon = 92;
    ditherGradient(ctx, 0, 0, W, horizon, [0x07061a, 0x14123a, PALETTE.indigo, 0x3e2f6a], 10);
    for (let i = 0; i < 90; i++) {
      const x = Math.floor((Math.sin(i * 12.9898) * 0.5 + 0.5) * W);
      const y = Math.floor((Math.sin(i * 78.233) * 0.5 + 0.5) * (horizon - 20));
      ctx.fillStyle = i % 9 === 0 ? css(rgb(PALETTE.canola)) : 'rgba(234,244,239,0.8)';
      ctx.fillRect(x, y, 1, 1);
    }
    // Moon
    ctx.fillStyle = css(rgb(0xfff4d0));
    for (let y = -9; y <= 9; y++) for (let x = -9; x <= 9; x++) if (x * x + y * y <= 81) ctx.fillRect(444 + x, 74 + y, 1, 1);
    ctx.fillStyle = css(rgb(0xe8dcb0));
    [[441, 71, 3], [448, 78, 2], [445, 79, 1]].forEach(([x, y, s]) => ctx.fillRect(x, y, s, s));
    silhouette(ctx, 0, W, horizon, (x) => hallasan(x, 140, 200, 22), css(rgb(0x221c44)));
    silhouette(ctx, 0, W, horizon, (x) => seongsan(x, 360, 44, 17), css(rgb(0x17142e)));
    // Sea with moon glitter
    ditherGradient(ctx, 0, horizon, W, 28, [0x14204a, 0x0c1430], 5);
    for (let y = horizon + 1; y < horizon + 28; y += 2) {
      const wdt = 3 + (y - horizon) / 2;
      for (let x = Math.floor(444 - wdt); x < 444 + wdt; x++) if (bayer(x, y) < 0.35) { ctx.fillStyle = 'rgba(255,244,208,0.8)'; ctx.fillRect(x, y, 1, 1); }
    }
    // Sand
    ditherGradient(ctx, 0, horizon + 28, W, GAME_HEIGHT - horizon - 28, [0x8a7458, 0x5a4a3c, 0x2e2630], 8);
    this.refresh('night');
  }

  private makeTitle() {
    const ctx = this.canvas('title-bg', W, GAME_HEIGHT);
    const horizon = 160;
    ditherGradient(ctx, 0, 0, W, horizon, [0x14123a, 0x3e2a5e, 0x9a4a62, PALETTE.tangerine, PALETTE.canola], 14);
    // Sun rising behind Seongsan Ilchulbong ("sunrise peak").
    const sunX = 330, sunY = horizon - 56;
    for (let y = -30; y <= 30; y++) for (let x = -30; x <= 30; x++) {
      const d = x * x + y * y;
      if (d <= 900) { ctx.fillStyle = d < 520 ? '#fff6d8' : css(rgb(0xffe48a)); ctx.fillRect(sunX + x, sunY + y, 1, 1); }
    }
    silhouette(ctx, 0, W, horizon, (x) => hallasan(x, 70, 150, 30), css(rgb(0x6a3a5a)));
    silhouette(ctx, 0, W, horizon, (x) => seongsan(x, 330, 70, 48), css(rgb(PALETTE.basalt)));
    // Sea + glitter
    ditherGradient(ctx, 0, horizon, W, 40, [0x6a3a5a, 0x2a2a5a, 0x1d1b4a], 6);
    for (let y = horizon + 1; y < horizon + 40; y++) {
      const wdt = 6 + (y - horizon) * 0.9;
      for (let x = Math.floor(sunX - wdt); x < sunX + wdt; x++) if (bayer(x * 3, y) < 0.22 && (y % 2 === 0)) { ctx.fillStyle = css(rgb(PALETTE.canola)); ctx.fillRect(x, y, 1, 1); }
    }
    // Batdam basalt stone wall.
    const wallY = horizon + 40;
    for (let x = 0; x < W; x += 1) {
      const h = 9 + Math.round(Math.sin(x * 0.45) * 1.5 + Math.sin(x * 1.7));
      ctx.fillStyle = css(rgb(PALETTE.basalt));
      ctx.fillRect(x, wallY - h + 9, 1, h);
    }
    ctx.fillStyle = css(rgb(PALETTE.basaltDark));
    for (let i = 0; i < 240; i++) ctx.fillRect(Math.floor((Math.sin(i * 33.1) * 0.5 + 0.5) * W), wallY + Math.floor((Math.sin(i * 7.7) * 0.5 + 0.5) * 8), 2, 1);
    // Canola field foreground.
    ditherGradient(ctx, 0, wallY + 9, W, GAME_HEIGHT - wallY - 9, [0x5a8a3a, 0x3a6a2a, 0x24401e], 6);
    for (let y = wallY + 10; y < GAME_HEIGHT; y++) for (let x = 0; x < W; x++) {
      const density = 0.55 - (y - wallY) / 200;
      if (bayer(x + y * 2, y) < density && Math.sin(x * 12.3 + y * 4.1) > 0.1) {
        ctx.fillStyle = (x + y) % 5 === 0 ? css(rgb(0xfff08a)) : css(rgb(PALETTE.canola));
        ctx.fillRect(x, y, 1, 1);
      }
    }
    this.refresh('title-bg');
  }
}
