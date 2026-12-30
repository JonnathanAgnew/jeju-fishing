// Every prop in the story scenes, painted once and used twice: the 2D stage lays these canvases flat, and the 3D set
// (render3d/screens/story.ts) stands them up or builds the real thing in their place. Sizes are in stage units (240x135),
// each prop stands on the middle of its canvas's bottom row, and frames are the words systems/Cutscene.ts uses.
import type { CatCosmetics } from '../../config/catCosmeticsData';
import type { CutsceneId } from '../../config/storyData';
import { TRUCK_PIC } from '../../config/truckStudioData';
import type { PropId } from '../../systems/Cutscene';
import type { AvatarSettings } from '../../state/GameState';
import type { TruckLook } from '../../systems/TruckLook';
import { FH, FW, type FramePose, renderFrame } from '../avatar/render';
import { paintStick } from '../boatArt';
import { clamp01, type Ctx, dither, hash, mixRgb, perPixel, rgb, stroke } from '../paint/pixels';
import { CAMPING_GRILL_PX, paintCampingGrill } from '../truck/campingGrill';
import { truckCanvas } from '../truck/truckPicture';
import type { TruckDress } from '../truck/truckPixels';
import { OLD_BOX_PX, paintOldBox } from '../shop/oldBoxArt';
import { CAT_DENSITY, CAT_H, CAT_W, playerCat } from '../cat/catCanvas';
import { paintHouse } from './houseArt';
import { paintPage, paintPhone } from './paperArt';

/** Whose story it is. */
export interface Skin { avatar: AvatarSettings; cat: CatCosmetics; truck: TruckLook | null }
/** The truck is always delivered as it was that day, rust and all, however it is painted since. */
export const skinFor = (id: CutsceneId, skin: Skin): Skin => (id === 'truck' ? { ...skin, truck: null } : skin);
export interface PropArt { w: number; h: number; /** Pixels per stage unit. */ density: number; draw(ctx: Ctx, frame: string, skin: Skin): void }

type Px = (c: string, x: number, y: number, w?: number, h?: number) => void;
const pen = (ctx: Ctx): Px => (c, x, y, w = 1, h = 1) => { ctx.fillStyle = c; ctx.fillRect(x, y, w, h); };
const art = (w: number, h: number, density: number, draw: (px: Px, ctx: Ctx, frame: string, skin: Skin) => void): PropArt => ({ w, h, density, draw: (ctx, frame, skin) => draw(pen(ctx), ctx, frame, skin) });
const rows = (px: Px, x: number, y: number, lines: string[], pal: Record<string, string>) => lines.forEach((l, j) => [...l].forEach((ch, i) => { if (pal[ch]) px(pal[ch], x + i, y + j); }));

/** Low sun behind everything: a bright edge on every pixel that has sky up and to its right. */
function backlight(ctx: Ctx, w: number, h: number, color: string, k: number): void {
  const img = ctx.getImageData(0, 0, w, h), d = img.data, c = rgb(color), solid = (x: number, y: number) => x < w && y >= 0 && d[(y * w + x) * 4 + 3] > 120, edge: number[] = [];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (solid(x, y) && (!solid(x + 1, y) || (!solid(x, y - 1) && !solid(x + 1, y - 1)))) edge.push((y * w + x) * 4);
  for (const i of edge) for (let n = 0; n < 3; n++) d[i + n] += (c[n] - d[i + n]) * k;
  ctx.putImageData(img, 0, 0);
}

// ---------- the beach ----------

const palm = art(58, 78, 2, (px, ctx) => {
  const trunk = (k: number) => 58 + Math.sin(k * 1.7) * 13 - 13 * k, W = 116, H = 156, top = 40;
  for (let y = H - 1; y > top; y--) {
    const k = (H - 1 - y) / (H - top), x = Math.round(trunk(k)), half = Math.round(4 - k * 1.8 + (k < 0.06 ? 2 : 0));
    px(y % 5 === 0 ? '#3a2440' : '#5a3848', x - half, y, half * 2); px('#8c5454', x + half - 1, y, 1); if (y % 5 === 0) px('#c47c5c', x + half - 1, y, 2);
  }
  const cx = Math.round(trunk(1)), cy = top + 2;
  const fronds: [number, number, number][] = [[-50, 6, 20], [-42, -20, 8], [-22, -34, -14], [6, -38, -22], [30, -28, -8], [50, -10, 8], [50, 14, 26], [-34, 26, 38], [30, 28, 42]];
  fronds.forEach(([dx, mid, end], i) => {
    const back = i % 2 === 0, dark = back ? '#1f3340' : '#2c4a48', lit = back ? '#38625a' : '#5a8a62';
    for (let t = 0; t <= 1; t += 0.02) {
      const u = 1 - t, x = cx + 2 * u * t * dx * 0.55 + t * t * dx, y = cy + 2 * u * t * (mid * 0.9) + t * t * end, leaf = Math.round(Math.sin(Math.min(1, t * 1.15 + 0.1) * Math.PI) * 11);
      px(dark, Math.round(x), Math.round(y), 2, 2 + leaf); if (Math.round(t * 50) % 3 === 0) px(lit, Math.round(x), Math.round(y) + 1, 1, Math.max(1, leaf - 2));
      px(lit, Math.round(x), Math.round(y), 2, 1);
    }
  });
  for (const [x, y] of [[-4, 4], [2, 6], [-1, 9]]) { px('#3a2430', cx + x, cy + y, 5, 5); px('#8c5a48', cx + x + 2, cy + y, 2, 2); }
  backlight(ctx, W, H, '#ffb07a', 0.35);
});

/** A pastel lifeguard tower on stilts, with a ramp down to the sand. */
const tower = art(54, 56, 2, (px, ctx) => {
  const wood = '#d88aa0', dark = '#6a3a68';
  for (const x of [28, 48, 68, 86]) { px(dark, x, 66, 4, 46); px(wood, x + 1, 66, 2, 46); }
  for (let i = 0; i < 24; i++) { px(dark, 30 + i, 70 + i, 3, 3); px(dark, 86 - i, 70 + i, 3, 3); }
  for (let i = 0; i < 30; i++) { px('#f4b8a8', 26 - i, 66 + Math.round(i * 1.5), 3, 3); px(dark, 26 - i, 69 + Math.round(i * 1.5), 3, 2); if (i % 5 === 0) px('#a0567c', 26 - i, 58 + Math.round(i * 1.5), 1, 9); }
  px(dark, 18, 62, 78, 6); px('#ffd0a8', 18, 62, 78, 2); px(wood, 18, 64, 78, 2);
  // Hut: candy stripes in aqua and shell pink, a shutter propped open, a dark doorway.
  px(dark, 29, 24, 56, 38);
  for (let x = 30; x < 84; x++) px(Math.floor((x - 30) / 6) % 2 ? '#7fd0cc' : '#f7c8cc', x, 25, 1, 37);
  px('#4a8c98', 78, 25, 6, 37); for (let y = 25; y < 62; y += 9) px('rgba(70,40,90,0.18)', 30, y, 54, 1);
  px(dark, 36, 32, 20, 16); px('#3a2848', 38, 34, 16, 12); px('#ffb27a', 38, 34, 16, 2); px('#ffe0b0', 34, 29, 24, 3); px('#e87a70', 34, 31, 24, 1);
  px(dark, 64, 34, 14, 28); px('#46305a', 66, 36, 10, 26);
  // A low roof with a deep overhang, and a rail round the deck.
  for (let y = 0; y < 9; y++) px(y === 0 ? '#ffd890' : y > 6 ? '#8a3c74' : '#f0787c', 26 - y * 1.1, 15 + y, 60 + y * 2.2, 1);
  for (let x = 18; x < 96; x += 8) px('#f4b8a8', x, 50, 2, 13); px('#ffd8b8', 18, 49, 78, 2);
  px(dark, 58, 2, 2, 14); px('#f5d94a', 60, 2, 12, 8); px('#e0a040', 60, 8, 12, 2);
  backlight(ctx, 108, 112, '#ffcf90', 0.45);
});

/** The long fishing pier, far enough off to be mostly shape. */
const jetty = art(150, 18, 2, (px) => {
  for (let x = 4; x < 296; x += 14) { px('#4a2c5a', x, 14, 3, 22); px('#7a4468', x + 2, 14, 1, 20); }
  px('#4a2c5a', 0, 10, 300, 5); px('#ffb080', 0, 10, 300, 1);
  for (let x = 2; x < 298; x += 6) px('#5a3462', x, 6, 1, 4); px('#7a4468', 0, 6, 300, 1);
  px('#4a2c5a', 270, 0, 22, 11); px('#ffcf80', 274, 4, 4, 4); px('#ffcf80', 283, 4, 4, 4); px('#f0787c', 268, 0, 26, 2);
  for (let x = 30; x < 260; x += 46) { px('#4a2c5a', x, 0, 1, 7); px('#ffe6a0', x - 1, 0, 3, 2); }
});

const gull = art(12, 8, 2, (px, _ctx, frame) => {
  const w = '#f8ece8', s = '#a892b0';
  if (frame === '1') rows(px, 2, 5, ['....ww......ww....', '..wwsswwwwwwsswww.', '.w.....wwwwo....s.', '........ss........'], { w, s, o: '#f0a040' });
  else rows(px, 2, 0, ['.w..............w.', '.ww............ww.', '..sww........wws..', '...sww......wws...', '....swwwwwwwws....', '.......wwwwo......', '........ss........'], { w, s, o: '#f0a040' });
});

/** Someone in a suit, with the sunset behind them. No face and no hair color: the player hasn't chosen theirs yet. */
const JACKET = '#322f52', FOLD = '#433f68', TROUSER = '#282546', SHOE = '#16142a', SKIN = '#4a2e42', HAIR = '#1d1629', SHIRT = '#b89aa4';
const suit = art(48, 40, 2, (px, ctx, frame) => {
  const f = frame.split(' '), pose = f[0], has = (w: string) => f.includes(w), step = Number(pose.at(-1)) || 0, foot = 79;
  const limb = (pts: [number, number][], a: number, b: number, c: string) => stroke(ctx, pts, a, b, c);
  const head = (x: number, y: number, back = false) => {
    for (let j = -8; j <= 7; j++) { const half = Math.round(Math.sqrt(Math.max(0, 1 - (j / 8) ** 2)) * 7); px(back || j < -1 ? HAIR : SKIN, x - half, y + j, half * 2); if (!back && j >= -1) px(HAIR, x - half, y + j, Math.max(2, half)); }
    if (!back) px(SKIN, x + 6, y + 1, 2, 2);
  };
  const legs = (x: number, hip: number, stride: number, lift: number) => {
    limb([[x, hip], [x - stride * 0.4, (hip + foot) / 2], [x - stride, foot - 3 - lift]], 8, 6, '#1f1c38'); px(SHOE, x - stride - 3, foot - 3 - lift, 9, 3);
    limb([[x, hip], [x + stride * 0.6, (hip + foot) / 2], [x + stride, foot - 3]], 8, 6, TROUSER); px(SHOE, x + stride - 2, foot - 2, 10, 3);
  };
  const paper = (x: number, y: number) => { px('#fff2dc', x, y, 9, 11); px('#d8b8b0', x + 1, y + 3, 6, 1); px('#d8b8b0', x + 1, y + 6, 5, 1); };
  const bag = (x: number, y: number) => { px('#241827', x - 1, y - 1, 24, 17); px('#6a3f34', x, y, 22, 15); px('#8a5844', x, y, 22, 3); px('#241827', x + 7, y - 4, 8, 2); px('#e0b060', x + 5, y + 4, 2, 3); px('#e0b060', x + 15, y + 4, 2, 3); };

  if (pose.startsWith('away')) {
    // From behind, walking off: one shoe leaves the sand at a time, and the coat tails swing.
    const x = 48, up = step === 0 ? [4, 0] : step === 2 ? [0, 4] : [1, 1], sway = step === 0 ? 1 : step === 2 ? -1 : 0;
    for (const s of [0, 1]) { px(s ? TROUSER : '#221f3c', x - 9 + s * 10, 48, 8, 29 - up[s]); px(SHOE, x - 10 + s * 10, 76 - up[s], 9, 3); }
    limb([[x - 11, 27], [x - 15, 38], [x - 13 + sway * 2, 49]], 6, 5, JACKET); px(SKIN, x - 16 + sway * 2, 49, 4, 4);
    for (let j = 0; j < 30; j++) { const half = j < 4 ? 8 + j : j < 20 ? 12 - Math.floor((j - 4) / 7) : 11 + Math.floor((j - 20) / 5); px(JACKET, x - half, 24 + j, half * 2); }
    px(FOLD, x, 30, 1, 22); px('#26233f', x - 1, 44, 2, 10); px(SHIRT, x - 4, 22, 8, 2);
    limb([[x + 11, 27], [x + 16, 34], [x + 13, 42]], 6, 5, FOLD);
    head(x, 14, true);
    if (has('stick')) { ctx.save(); ctx.scale(2, 2); paintStick(penFor(ctx), { x: 29, y: 23 }, { x: 46, y: 2 }); ctx.restore(); }
    px(SKIN, x + 11, 41, 5, 4);
  } else if (pose === 'stoop') {
    limb([[40, 52], [46, 60], [40, 76]], 8, 6, '#1f1c38'); px(SHOE, 36, 76, 9, 3); limb([[38, 52], [36, 64], [28, 76]], 8, 6, TROUSER); px(SHOE, 25, 76, 9, 3);
    limb([[38, 50], [46, 40], [57, 40]], 20, 19, JACKET); limb([[36, 46], [44, 36], [56, 34]], 4, 3, FOLD);
    head(69, 42);
    const hand: [number, number] = has('stick') ? [66, 66] : [64, 65];
    limb([[58, 44], [62, 54], hand], 7, 5, FOLD); px(SKIN, hand[0] - 2, hand[1], 5, 4);
    if (has('case')) bag(53, 64);
    if (has('stick')) { ctx.save(); ctx.scale(2, 2); paintStick(penFor(ctx), { x: 29, y: 36 }, { x: 47, y: 28 }); ctx.restore(); }
  } else {
    const walking = pose.startsWith('walk'), x = 46, bob = walking && step % 2 === 0 ? 1 : 0;
    legs(x, 50 + bob, walking ? [11, 4, 9, 3][step] : 4, walking ? [2, 0, 3, 1][step] : 0);
    const y = 24 + bob;
    if (has('case')) { limb([[x - 3, y + 4], [x - 10, y + 16], [x - 9, y + 27]], 7, 5, '#26233f'); bag(x - 20, y + 32); }
    else limb([[x - 2, y + 4], [x - (walking ? 8 : 5), y + 15], [x - (walking ? 6 : 6), y + 27]], 7, 5, '#26233f');
    for (let j = 0; j < 30; j++) { const half = j < 3 ? 6 + j : j < 20 ? 9 - Math.floor((j - 3) / 9) : 8 + Math.floor((j - 20) / 5); px(JACKET, x - half, y + j, half * 2 - 1); }
    px(FOLD, x + 5, y + 6, 2, 22); px(SHIRT, x + 2, y, 5, 3); px('#8a3c50', x + 6, y + 3, 2, 8);
    head(x + 1, y - 10);
    if (pose === 'reach') { limb([[x + 1, y + 5], [x + 14, y + 3], [x + 28, y - 3]], 7, 5, FOLD); px(SKIN, x + 28, y - 7, 5, 5); px(SKIN, x + 32, y - 9, 2, 3); if (has('paper')) paper(x + 31, y - 14); }
    else if (has('paper')) { limb([[x + 1, y + 5], [x + 6, y + 15], [x + 14, y + 13]], 7, 5, FOLD); px(SKIN, x + 14, y + 11, 4, 4); paper(x + 16, y + 4); }
    else limb([[x + 1, y + 5], [x + 6, y + 16], [x + (walking ? [12, 7, 9, 6][step] : 5), y + 26]], 7, 5, FOLD);
  }
  backlight(ctx, 96, 80, '#ffb070', 0.75);
});
/** The rod painter speaks Phaser's Graphics; this is the little of it that it uses. */
function penFor(ctx: Ctx): Parameters<typeof paintStick>[0] {
  const g = { fillStyle(c: number) { ctx.fillStyle = `#${c.toString(16).padStart(6, '0')}`; return g; }, fillRect(x: number, y: number, w: number, h: number) { ctx.fillRect(x, y, w, h); return g; } };
  return g as unknown as Parameters<typeof paintStick>[0];
}

const briefcase = art(16, 12, 2, (px, ctx) => {
  px('#241827', 1, 5, 30, 19); px('#6a3f34', 2, 6, 28, 17); px('#8a5844', 2, 6, 28, 4); px('#54302c', 2, 20, 28, 3);
  px('#241827', 10, 1, 12, 5); px('#8a5844', 11, 2, 10, 1); px('#6a3f34', 12, 3, 8, 2); px('#241827', 13, 4, 6, 2);
  px('#e0b060', 7, 9, 3, 4); px('#e0b060', 22, 9, 3, 4); px('#ffe0a0', 7, 9, 3, 1); px('#ffe0a0', 22, 9, 3, 1); px('#54302c', 2, 10, 28, 1);
  backlight(ctx, 32, 24, '#ffb070', 0.6);
});

/** The letter on the wind, tumbling, and then flat on the water. */
const sheet = art(14, 14, 2, (px, _ctx, frame) => {
  const a = '#fff4e0', b = '#e8c0b4', c = '#b888a0';
  if (frame === 'float') { px(a, 3, 24, 22, 2); px(b, 5, 26, 18, 1); px('rgba(255,240,220,0.5)', 0, 27, 28, 1); return; }
  const lean = [[0, 1], [5, 0], [0, -1], [-5, 0]][Number(frame) % 4], h = frame === '1' || frame === '3' ? 9 : 17, y0 = 14 - (h >> 1);
  for (let j = 0; j < h; j++) { const x = 7 + Math.round((lean[0] * j) / h + Math.sin(j / 5) * lean[1] * 2); px(j > h - 4 ? c : j % 4 === 2 && j < h - 5 ? b : a, x, y0 + j, 14); px(a, x, y0 + j, 1); }
});

/** The Lv.1 rod itself, lying on the sand with its string loose. */
const stick = art(112, 40, 0.5, (px, ctx) => {
  paintStick(penFor(ctx), { x: 3, y: 17 }, { x: 45, y: 6 });
  for (const [x, y] of [[46, 7], [47, 8], [48, 9], [48, 10], [47, 11], [45, 12], [43, 12], [41, 13], [40, 14], [41, 15], [43, 16], [46, 16], [49, 16], [51, 15], [53, 15]]) px('#f4ecd4', x, y);
  px('#d8c8a8', 44, 12); px('#d8c8a8', 42, 15);
});

const prop7 = art(OLD_BOX_PX.w / 2, OLD_BOX_PX.h / 2, 2, (_px, ctx) => { ctx.drawImage(paintOldBox(false), 0, 0); });

const shell = art(8, 6, 2, (px, _ctx, frame) => {
  if (frame === '0') { rows(px, 2, 2, ['....pp....', '..ppwwpp..', '.pwpwwpwp.', 'pwwpwwpwwp', 'pwwpwwpwwp', '.pwpwwpwp.', '..pppppp..', '...cccc...'], { p: '#e89a94', w: '#ffe4d4', c: '#b06a80' }); return; }
  rows(px, 2, 3, ['.......cc...', '....cccwwc..', '..ccwwcwwwc.', 'ccwwwwcwwwc.', '.ccwwwcwwcc.', '...cccccc...'], { c: '#c08a70', w: '#fff0d8' });
});
const weed = art(24, 12, 2, (px) => {
  for (let i = 0; i < 40; i++) { const y = 16 + Math.round(Math.sin(i * 0.35) * 4); px(i % 3 ? '#4a4a34' : '#6e6a40', 4 + i, y, 2, 3); if (i % 6 === 0) { px('#3a3a30', 4 + i, y - 4, 2, 4); px('#8a8248', 3 + i, y - 5, 3, 2); } if (i % 7 === 3) px('#3a3a30', 5 + i, y + 3, 2, 3); }
});
/** Shoe prints, coming in from the left. */
const steps = art(110, 40, 2, (px) => {
  for (let i = 0; i < 5; i++) { const x = 10 + i * 42, y = 58 - i * 9 + (i % 2) * 12; px('rgba(120,60,90,0.42)', x, y, 15, 5); px('rgba(120,60,90,0.42)', x + 2, y - 1, 11, 7); px('rgba(120,60,90,0.42)', x - 9, y + 1, 7, 5); px('rgba(255,220,180,0.5)', x, y + 6, 14, 1); }
});

// ---------- the player and the cat ----------

const POSES: Record<string, Partial<FramePose>> = {
  idle0: {}, idle1: { bob: 1 }, cheer: { bob: 0, swing: 0 }, sit0: { legs: 'sit' }, sit1: { legs: 'sit', bob: 1 }, 'sit-cheer': { legs: 'sit' },
  walk0: { legs: 'stepL', bob: 1, look: 1, swing: 1 }, walk1: { look: 1 }, walk2: { legs: 'stepR', bob: 1, look: 1, swing: -1 }, walk3: { look: 1 },
};
const me = art(FW, FH + 4, 1, (px, ctx, frame, skin) => {
  const img = ctx.createImageData(FW, FH);
  img.data.set(renderFrame(skin.avatar, { legs: 'stand', bob: 0, blink: false, look: 0, swing: 0, ...POSES[frame] }).subarray(0, img.data.length));
  ctx.putImageData(img, 0, 4);
  if (frame.endsWith('cheer')) for (const x of [1, 21]) { px('#ffe48a', x, 1, 2, 2); px('#fff8d8', x, 1); }
});
const CAT_STATES = { nap: { pose: 'nap' }, perk: { happy: true }, sit: {}, trot0: { pose: 'walk' }, trot1: { pose: 'walk', step: true } } as const;
const pal = art(CAT_W, CAT_H, CAT_DENSITY, (_px, ctx, frame, skin) => { ctx.drawImage(playerCat(skin.cat, CAT_STATES[frame as keyof typeof CAT_STATES] ?? {}), 0, 0); });

// ---------- the boathouse, the pier ----------

const crate = art(36, 24, 2, (px) => {
  px('#2a1a2a', 0, 4, 72, 44); px('#8a5a3c', 2, 6, 68, 41);
  for (const y of [6, 20, 34]) { px('#a8714a', 2, y, 68, 12); px('#c48c5c', 2, y, 68, 2); px('#5e3a2a', 2, y + 12, 68, 2); for (let x = 5; x < 66; x += 17) px('#94623f', x, y + 5, 9, 1); }
  px('#6e452f', 6, 6, 7, 41); px('#6e452f', 59, 6, 7, 41); px('#2a1a2a', 0, 2, 72, 4); px('#4e7a8a', 2, 0, 68, 5); px('#76a4ac', 2, 0, 68, 2);
});
const lantern = art(16, 24, 2, (px) => {
  px('#2a1a2a', 15, 0, 2, 12); px('#2a1a2a', 9, 11, 14, 4); px('#6a5a5a', 10, 11, 12, 1);
  for (let y = 15; y < 38; y++) { const half = 9 - Math.round(Math.abs(y - 26) / 5); px('#7a4a2c', 16 - half - 1, y, half * 2 + 2); px(y > 20 && y < 33 ? '#fff0b8' : '#ffc860', 16 - half, y, half * 2); if (y > 22 && y < 31) px('#ffffff', 13, y, 6); }
  px('#2a1a2a', 9, 38, 14, 4);
});
const truck = art(TRUCK_PIC.w, TRUCK_PIC.h, 1, (_px, ctx, frame, skin) => { ctx.drawImage(truckCanvas(skin.truck, { hatch: frame as TruckDress['hatch'] }), 0, 0); });
const puff = art(22, 20, 2, (_px, ctx, frame) => {
  const n = Number(frame), r = 7 + n * 4, a = rgb('#5e5468'), b = rgb('#a89cac');
  perPixel(ctx, 44, 40, (x, y) => { const d = Math.hypot(x - 22, y - 22) / r + (hash(x >> 2, y >> 2, n) - 0.5) * 0.35; return d > 1 || (n > 1 && dither(x, y) + 0.5 < (n - 1) * 0.3) ? null : mixRgb(b, a, clamp01((y - 22) / r + 0.5)); });
});
const flake = art(6, 4, 2, (px, _ctx, frame) => { const [a, b] = [['#3fc6c0', '#1d8a8a'], ['#f4e8d8', '#c8b0a0'], ['#b06a3c', '#7e3f28']][Number(frame)]; px(a, 3, 2, 6, 3); px(a, 5, 1, 4, 5); px(b, 4, 5, 5, 1); });

// ---------- opening day ----------

/** Four cooks, four kitchens: a raw-fish hut, a sunrise grill, a diver's kitchen and a peanut shack. The second forgot to take the apron off. */
const CHEFS = [
  { coat: '#e8ecf4', fold: '#aab4cc', hat: 'band', trim: '#2f5a9a', skin: '#e0a880', hair: '#2a2030', apron: '' },
  { coat: '#c8483c', fold: '#8c2c34', hat: 'toque', trim: '#f4ecd8', skin: '#c98c64', hair: '#4a2c24', apron: '#f4e4c0' },
  { coat: '#3c4c5c', fold: '#28343f', hat: 'scarf', trim: '#e87a90', skin: '#e8b48c', hair: '#b8b4bc', apron: '' },
  { coat: '#e0b45a', fold: '#a87a34', hat: 'cap', trim: '#6a4226', skin: '#d89c70', hair: '#2a2030', apron: '' },
];
const chef = art(20, 34, 2, (px, ctx, frame) => {
  const c = CHEFS[Number(frame[0])], clap = frame.endsWith('clap'), y = 14, ink = '#2a2036';
  for (const x of [13, 21]) { px(ink, x - 1, y + 38, 8, 16); px('#3a3450', x, y + 38, 6, 13); px(ink, x - 1, y + 50, 8, 4); }
  px(ink, 9, y + 16, 22, 25); px(c.coat, 10, y + 17, 20, 23); px(c.fold, 10, y + 36, 20, 4); px(c.fold, 25, y + 17, 5, 23);
  if (c.apron) { px(c.apron, 13, y + 21, 14, 21); px('#c8b080', 13, y + 32, 14, 2); px('#b85a4c', 16, y + 35, 4, 3); } else for (const k of [21, 26, 31]) px(c.trim, 19, y + k, 2, 2);
  // Head, then the hat that says which kitchen.
  px(ink, 11, y, 18, 17); px(c.skin, 12, y + 1, 16, 15); px(c.hair, 12, y + 1, 16, 5); px(c.hair, 12, y + 1, 2, 10); px(c.hair, 26, y + 1, 2, 10);
  px(ink, 16, y + 8, 2, 3); px(ink, 23, y + 8, 2, 3); px('#e88a78', 14, y + 11, 2, 1); px('#e88a78', 25, y + 11, 2, 1); px(clap ? ink : '#8a4a3c', 18, y + 12, 5, clap ? 2 : 1);
  if (c.hat === 'toque') { px(ink, 11, y - 13, 18, 15); px('#fffaf0', 12, y - 12, 16, 9); px('#fffaf0', 14, y - 4, 12, 5); px('#d8ccc8', 14, y - 1, 12, 2); px('#d8ccc8', 18, y - 11, 1, 7); px('#d8ccc8', 23, y - 11, 1, 7); }
  else if (c.hat === 'scarf') { px(ink, 10, y - 2, 20, 8); px(c.trim, 11, y - 1, 18, 6); px('#fff0f0', 14, y + 1, 2, 1); px('#fff0f0', 20, y, 2, 1); px('#fff0f0', 25, y + 2, 2, 1); px(c.trim, 7, y + 3, 4, 6); }
  else if (c.hat === 'cap') { px(ink, 11, y - 4, 18, 8); px(c.trim, 12, y - 3, 16, 6); px(ink, 25, y + 2, 9, 3); px('#e0b45a', 18, y - 1, 4, 3); }
  else { px(ink, 11, y - 1, 18, 6); px('#f4f4fa', 12, y, 16, 4); px('#e05a4a', 19, y + 1, 3, 2); }
  const hand = (x: number, h: number) => { px(ink, x - 1, h - 1, 6, 6); px(c.skin, x, h, 4, 4); };
  if (clap) { stroke(ctx, [[11, y + 20], [10, y + 27], [17, y + 24]], 5, 4, c.fold); stroke(ctx, [[29, y + 20], [30, y + 27], [23, y + 24]], 5, 4, c.coat); hand(17, y + 20); hand(20, y + 20); px('#fff0b0', 14, y + 16, 2, 2); px('#fff0b0', 26, y + 16, 2, 2); }
  else { stroke(ctx, [[10, y + 19], [8, y + 27], [10, y + 34]], 5, 4, c.fold); stroke(ctx, [[30, y + 19], [32, y + 27], [30, y + 34]], 5, 4, c.fold); hand(8, y + 34); hand(28, y + 34); }
});
/** As long as an arm. */
const scissors = art(28, 24, 2, (px, ctx, frame) => {
  const gap = frame === 'wide' ? 9 : 2, steel = '#e8ecf4', edge = '#8e98b0', ink = '#2a2036';
  for (const s of [-1, 1]) {
    stroke(ctx, [[20, 24], [36, 24 + s * gap * 0.5], [53, 24 + s * gap]], 7, 3, ink); stroke(ctx, [[20, 24], [36, 24 + s * gap * 0.5], [52, 24 + s * gap]], 4, 2, s < 0 ? steel : edge);
    const hx = 9, hy = 24 - s * (6 + gap * 0.5);
    for (let a = 0; a < 40; a++) { const x = hx + Math.cos(a / 6.4) * 6, y = hy + Math.sin(a / 6.4) * 5; px(ink, Math.round(x) - 1, Math.round(y) - 1, 4, 4); }
    for (let a = 0; a < 40; a++) { const x = hx + Math.cos(a / 6.4) * 6, y = hy + Math.sin(a / 6.4) * 5; px(a > 20 ? '#ff8a70' : '#d8402c', Math.round(x), Math.round(y), 2, 2); }
    stroke(ctx, [[14, hy], [20, 24]], 3, 3, '#d8402c');
  }
  px(ink, 18, 22, 5, 5); px('#ffe09a', 19, 23, 3, 3);
});
/** Across the doorway, with its bow; then two halves dropping from the posts. */
const ribbon = art(44, 34, 2, (px, ctx, frame) => {
  const red = '#d8262c', dark = '#96182c', lit = '#ff6a58';
  const band = (x0: number, x1: number, f: (x: number) => number) => { for (let x = x0; x < x1; x++) { const y = Math.round(f(x)); px(dark, x, y + 6, 1, 2); px(red, x, y + 1, 1, 6); px(lit, x, y, 1, 1); } };
  const bow = (x: number, y: number) => {
    for (const s of [-1, 1]) { stroke(ctx, [[x, y], [x + s * 10, y - 12], [x + s * 15, y - 2]], 5, 7, dark); stroke(ctx, [[x, y], [x + s * 10, y - 11], [x + s * 14, y - 3]], 3, 5, red); stroke(ctx, [[x, y], [x + s * 7, y + 9], [x + s * 9, y + 17]], 4, 5, red); px(lit, x + s * 9 - 1, y - 8, 3, 2); }
    px(dark, x - 4, y - 4, 8, 8); px(lit, x - 3, y - 3, 6, 6); px(red, x - 2, y - 1, 5, 4);
  };
  if (frame === 'whole') { band(2, 86, (x) => 24 + Math.sin(((x - 2) / 84) * Math.PI) * 3); bow(44, 28); return; }
  // Each half swings down from its own post, and the bow goes with the left one.
  const n = Number(frame.at(-1)), ang = [0.3, 0.75, 1.15, 1.42][n];
  for (const s of [-1, 1]) for (let i = 0; i < 42; i++) {
    const curl = Math.sin(i / 6 + n) * (1.4 + n * 0.7), x = Math.round(44 + s * (42 - Math.cos(ang) * i) + curl * (n > 1 ? 1 : 0)), y = Math.round(26 + Math.sin(ang) * i * 0.95 + (n > 1 ? 0 : curl));
    px(dark, x - 1, y + 1, 5, 6); px(red, x - 1, y, 5, 5); px(lit, x - 1, y, 2, 2);
  }
  bow(Math.round(44 - (42 - Math.cos(ang) * 38)), Math.round(26 + Math.sin(ang) * 36));
});
const grill = art(CAMPING_GRILL_PX.w / 2, CAMPING_GRILL_PX.h / 2, 2, (_px, ctx) => { ctx.drawImage(paintCampingGrill(), 0, 0); });

export const PROP_ART: Record<PropId, PropArt> = {
  palm, tower, jetty, gull, suit, case: briefcase, sheet, stick, prop7, shell, weed, steps, me, pal, crate, lantern, truck, puff, flake, chef, scissors, ribbon, grill,
  page: { w: 124, h: 118, density: 4, draw: (ctx) => paintPage(ctx) },
  phone: { w: 152, h: 132, density: 4, draw: (ctx, frame) => paintPhone(ctx, frame) },
  house: { w: 128, h: 80, density: 2, draw: (ctx, frame) => paintHouse(ctx, Number(frame) || 0) },
};
/** Paint a prop's frame onto a canvas of its own size. */
export function paintProp(id: PropId, frame: string, skin: Skin, into?: HTMLCanvasElement): HTMLCanvasElement {
  const a = PROP_ART[id], c = into ?? document.createElement('canvas');
  if (!into) { c.width = Math.round(a.w * a.density); c.height = Math.round(a.h * a.density); }
  const ctx = c.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;
  ctx.clearRect(0, 0, c.width, c.height);
  a.draw(ctx, frame, skin);
  return c;
}
