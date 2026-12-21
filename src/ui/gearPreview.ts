// Harbor Shop gear previews: small pixel-art windows showing a boat (with its real paint, decals and
// stickers) or a fishing rod, used for the side-by-side Current -> Next comparison on upgrade cards.
import Phaser from 'phaser';
import { GLASS } from '../config/gameConfig';
import { BoatView, ROD_COLORS, boatDims, type BoatLook } from './boatArt';

const INK = 0x141020;

// ---------- small glass helpers shared by the Day and Harbor screens (v0.3 Pass 2) ----------

/** Accent inks that stay readable on light frosted glass. */
export const INKS = {
  amber: 0xa8650a, // "now" / money text on ice glass (GLASS.gold is too pale for small type)
  amberBar: 0xf2b632, // "now" bar fill
  green: GLASS.green, // "upgrade" text
  greenBar: 0x2fbf80, // "upgrade" bar fill
  teal: 0x0e7f93, // teal text on ice glass
};

/** A recessed well inside a glass card (bar tracks, insets): a soft navy tint with a darker top lip. */
export function well(g: Phaser.GameObjects.Graphics, x: number, y: number, w: number, h: number, r = Math.min(3, h / 2), alpha = 0.14): void {
  g.fillStyle(GLASS.navy, alpha).fillRoundedRect(x, y, w, h, r);
  g.fillStyle(GLASS.navy, alpha * 0.9).fillRect(x + r, y, Math.max(0, w - 2 * r), 0.5);
  g.fillStyle(0xffffff, 0.7).fillRect(x + r, y + h, Math.max(0, w - 2 * r), 0.5);
}

/** A rounded progress bar in a well. frac 0..1. */
export function meterBar(g: Phaser.GameObjects.Graphics, x: number, y: number, w: number, h: number, frac: number, color: number): void {
  well(g, x, y, w, h, h / 2);
  const fw = Math.max(0, Math.min(1, frac)) * w;
  if (fw <= 0) return;
  const r = Math.min(h / 2, fw / 2);
  g.fillStyle(color).fillRoundedRect(x, y, Math.max(fw, 1), h, r);
  g.fillStyle(0xffffff, 0.35).fillRoundedRect(x + 0.5, y + 0.5, Math.max(0, fw - 1), Math.max(0.5, h * 0.4), { tl: r, tr: r, bl: 0, br: 0 });
}

/** Rounded glass frame around a picture window (drawn after the picture). */
export function windowFrame(g: Phaser.GameObjects.Graphics, x: number, y: number, w: number, h: number, r = 4): void {
  // Mask the square picture corners back to the card colour, then a bright rim + specular line.
  g.lineStyle(2, GLASS.ice, 1).strokeRoundedRect(x - 1, y - 1, w + 2, h + 2, r + 1);
  g.lineStyle(0.5, GLASS.edge, 1).strokeRoundedRect(x - 0.25, y - 0.25, w + 0.5, h + 0.5, r);
  g.fillStyle(0xffffff, 0.5).fillRect(x + r, y + 0.5, w - 2 * r, 0.5);
}

/** Preview window: sky over a strip of sea (boats) or a pale driftwood rack (rods). Square; frame it with windowFrame. */
export function previewWindow(g: Phaser.GameObjects.Graphics, x: number, y: number, w: number, h: number, kind: 'sea' | 'rack'): void {
  if (kind === 'sea') {
    const water = y + h - 9;
    const sky = [0x9ad6f2, 0xb6e2f6, 0xd4eef9];
    for (let i = 0; i < 3; i++) g.fillStyle(sky[i]).fillRect(x, y + Math.round(((water - y) * i) / 3), w, Math.ceil((water - y) / 3));
    g.fillStyle(0x3a9cc4).fillRect(x, water, w, y + h - water);
    g.fillStyle(0x7fdcd6).fillRect(x, water, w, 1);
  } else {
    g.fillStyle(0xd9e9f2).fillRect(x, y, w, h);
    for (let yy = y + 5; yy < y + h - 2; yy += 6) g.fillStyle(0xc4d9e6).fillRect(x, yy, w, 1); // pale driftwood planks
  }
}

/** A bobbing boat centered in a preview window. Returns the view so the caller can destroy it. */
export function boatPreview(scene: Phaser.Scene, x: number, y: number, w: number, h: number, look: BoatLook): BoatView {
  const d = boatDims(look.level);
  const water = y + h - 9;
  const view = new BoatView(scene, Math.round(x + w / 2), water, look);
  view.setRodVisible(false);
  // Big boats are scaled down only if they would not fit the window.
  const s = Math.min(1, (w - 4) / d.w, (h - 4) / d.h);
  if (s < 1) view.setScale(s);
  return view;
}

/**
 * Level 1 "Stick & String": a crooked driftwood branch with a knotted string tied to the tip and a
 * bent-nail hook. No reel, no guides.
 */
function drawStickPreview(g: Phaser.GameObjects.Graphics, x: number, y: number, w: number, h: number): void {
  const bx = x + 12, by = y + h - 9;
  const ex = Math.round(bx + (w - 24) * 0.72), ey = Math.round(by - (h - 16) * 0.72);
  const n = Math.max(Math.abs(ex - bx), Math.abs(ey - by));
  // Crooked: two gentle kinks plus a small wobble along the length.
  const bend = (i: number) => Math.round(Math.sin((i / n) * Math.PI * 2.2) * 1.6 + (i > n * 0.55 ? 1 : 0));
  const px = (i: number) => [Math.round(bx + ((ex - bx) * i) / n), Math.round(by + ((ey - by) * i) / n) + bend(i)] as const;
  for (let i = 0; i <= n; i++) { const [cx, cy] = px(i); g.fillStyle(INK).fillRect(cx - 1, cy - 1, 3, i < n * 0.4 ? 4 : 3); }
  for (let i = 0; i <= n; i++) {
    const [cx, cy] = px(i);
    const c = i % 7 === 3 ? 0x5e4426 : i % 3 === 0 ? 0xa07c4a : 0x8a6a3a;
    g.fillStyle(c).fillRect(cx, cy, 1, 1);
    if (i < n * 0.4) g.fillStyle(0x6e5232).fillRect(cx, cy + 1, 1, 1); // thicker, darker butt end
  }
  // A side twig and a knot (bark knob) partway up.
  const [kx, ky] = px(Math.round(n * 0.45));
  g.fillStyle(INK).fillRect(kx - 1, ky - 4, 3, 4);
  g.fillStyle(0x8a6a3a).fillRect(kx, ky - 3, 1, 3);
  g.fillStyle(0x7fae4a).fillRect(kx + 1, ky - 4, 1, 1); // one stubborn leaf
  const [qx, qy] = px(Math.round(n * 0.25));
  g.fillStyle(0x5e4426).fillRect(qx, qy, 2, 1);
  // Knotted string wrapped round the tip, then hanging down with a couple of knots.
  g.fillStyle(0xe8e0c8).fillRect(ex - 1, ey - 1, 3, 1).fillRect(ex - 1, ey + 1, 3, 1);
  g.fillStyle(0xd8cfa8).fillRect(ex + 1, ey, 1, 1);
  const lineLen = Math.min(h - 12, Math.round(by - ey - 4));
  for (let k = 2; k < lineLen; k++) {
    const sx = ex + 1 + (k > lineLen * 0.5 ? 1 : 0);
    g.fillStyle(0xe8e0c8, 0.9).fillRect(sx, ey + k, 1, 1);
    if (k === Math.round(lineLen * 0.35) || k === Math.round(lineLen * 0.7)) g.fillStyle(0xc8bc90).fillRect(sx - 1, ey + k, 3, 1);
  }
  const hx = ex + 2, hy = Math.min(y + h - 6, ey + lineLen);
  g.fillStyle(0x7a7f88).fillRect(hx, hy, 1, 2).fillRect(hx - 2, hy + 2, 3, 1).fillRect(hx - 2, hy + 1, 1, 1);
}

/**
 * Pixel-art fishing rod for a rod level (1-6), laid diagonally across a preview window. Level 1 is a
 * crooked stick with a string; from level 2 up, higher levels get longer, darker blanks, more line
 * guides, a bigger reel and gold trim on the top rod.
 */
export function drawRodPreview(g: Phaser.GameObjects.Graphics, x: number, y: number, w: number, h: number, level: number): void {
  if (level <= 1) { drawStickPreview(g, x, y, w, h); return; }
  const col = ROD_COLORS[Phaser.Math.Clamp(level, 2, ROD_COLORS.length) - 1];
  const lv = Phaser.Math.Clamp(level - 1, 1, 5); // shape step 1-5 for the real rods (Bamboo .. Halla Master)
  const len = 0.7 + lv * 0.06; // fraction of the window diagonal
  const bx = x + 10, by = y + h - 8;
  const ex = Math.round(bx + (w - 20) * len), ey = Math.round(by - (h - 14) * len);
  const n = Math.max(Math.abs(ex - bx), Math.abs(ey - by));
  const handle = Math.round(n * 0.22);
  const px = (i: number) => [Math.round(bx + ((ex - bx) * i) / n), Math.round(by + ((ey - by) * i) / n)] as const;
  // Shadow + outline pass, then the blank itself.
  for (let i = 0; i <= n; i++) { const [cx, cy] = px(i); g.fillStyle(INK).fillRect(cx - 1, cy - 1, 3, 3); }
  for (let i = 0; i <= n; i++) {
    const [cx, cy] = px(i);
    const grip = i < handle;
    const c = grip ? (lv <= 2 ? 0xc8a060 : 0x2a2630) : i === n ? 0xeaf4ef : col;
    g.fillStyle(c).fillRect(cx, cy, 1, 1);
    if (grip || i < n * 0.5) g.fillStyle(c).fillRect(cx, cy - 1, 1, 1); // thicker butt section
  }
  // Gold winding check / trim on the master rod.
  if (lv === 5) { const [tx, ty] = px(handle); g.fillStyle(0xd4a83a).fillRect(tx - 1, ty - 2, 3, 3); }
  // Line guides: little rings under the blank.
  const guides = lv + 1;
  for (let k = 1; k <= guides; k++) {
    const [gx, gy] = px(Math.round(handle + ((n - handle) * k) / (guides + 0.5)));
    g.fillStyle(INK).fillRect(gx, gy + 1, 2, 2);
    g.fillStyle(0xd8dce0).fillRect(gx, gy + 1, 1, 1);
  }
  // Reel under the grip: grows with level.
  const [rx, ry] = px(Math.round(handle * 0.7));
  const rs = 2 + Math.ceil(lv / 2);
  g.fillStyle(INK).fillRect(rx - 1, ry + 1, rs + 2, rs + 2);
  g.fillStyle(lv >= 4 ? 0xd8dce0 : 0x9aa0aa).fillRect(rx, ry + 2, rs, rs);
  g.fillStyle(lv === 5 ? 0xd4a83a : 0x4a4352).fillRect(rx + Math.floor(rs / 2), ry + 2 + Math.floor(rs / 2), 1, 1);
  // Line hanging from the tip with a hook.
  const lineLen = Math.min(h - 10, Math.round(by - ey - 2));
  for (let k = 1; k < lineLen; k++) if (ey + k < y + h - 4) g.fillStyle(0x4d6a82, 0.7).fillRect(ex, ey + k, 1, 1);
  const hy = Math.min(y + h - 5, ey + lineLen);
  g.fillStyle(0x3c5d78).fillRect(ex, hy, 1, 2).fillRect(ex - 2, hy + 2, 3, 1).fillRect(ex - 2, hy + 1, 1, 1);
}

/** The arrow between the Now and Next windows: a small glass bubble with a chevron. */
export function drawArrow(g: Phaser.GameObjects.Graphics, cx: number, cy: number, color: number): void {
  g.fillStyle(GLASS.shadow, 0.18).fillCircle(cx, cy + 1, 6);
  g.fillStyle(color, 1).fillCircle(cx, cy, 6);
  g.fillStyle(0xffffff, 0.3).fillRoundedRect(cx - 4.5, cy - 5.5, 9, 4.5, { tl: 4, tr: 4, bl: 0, br: 0 });
  g.lineStyle(1.5, 0xffffff, 1);
  g.beginPath(); g.moveTo(cx - 1.5, cy - 3); g.lineTo(cx + 1.5, cy); g.lineTo(cx - 1.5, cy + 3); g.strokePath();
}

/**
 * Light harbor backdrop for the Harbor screens (shop, boat look): a bright morning sky over Jeju,
 * Hallasan and Seongsan as pale silhouettes, and calm turquoise water with drifting glints baked in.
 * Drawn once into a cached canvas texture.
 */
export function harborBackdrop(scene: Phaser.Scene): Phaser.GameObjects.Image {
  const key = 'harbor-glass-bg';
  if (!scene.textures.exists(key)) {
    const W = 480, H = 270, horizon = 150;
    const tex = scene.textures.createCanvas(key, W, H)!;
    const ctx = tex.getContext();
    const sky = ctx.createLinearGradient(0, 0, 0, horizon);
    sky.addColorStop(0, '#7cc6ec'); sky.addColorStop(0.65, '#bfe6f7'); sky.addColorStop(1, '#eaf8fc');
    ctx.fillStyle = sky; ctx.fillRect(0, 0, W, horizon);
    // Soft clouds: stacked pixel-rounded puffs.
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    for (const [cx, cy, s] of [[70, 40, 1], [300, 26, 1.3], [420, 64, 0.8], [190, 80, 0.7]] as const) {
      ctx.fillRect(cx - 18 * s, cy, 36 * s, 5 * s);
      ctx.fillRect(cx - 10 * s, cy - 4 * s, 18 * s, 4 * s);
      ctx.fillRect(cx - 2 * s, cy - 7 * s, 12 * s, 3 * s);
    }
    // Hallasan: a long gentle shield volcano; Seongsan's flat-topped cone on the right.
    ctx.fillStyle = '#a9d0e4';
    for (let x = 0; x < W; x++) {
      const d = (x - 170) / 210;
      const hgt = Math.max(0, 42 * (1 - d * d)) + (Math.abs(x - 170) < 14 ? 3 : 0);
      if (hgt > 0) ctx.fillRect(x, horizon - hgt, 1, hgt);
    }
    ctx.fillStyle = '#93c0d8';
    for (let x = 360; x < 460; x++) {
      const d = Math.abs(x - 410);
      const hgt = d < 18 ? 24 : Math.max(0, 24 - (d - 18) * 0.8);
      if (hgt > 0) ctx.fillRect(x, horizon - hgt, 1, hgt);
    }
    // Sea: turquoise near the horizon deepening toward the viewer, with sun glints.
    const sea = ctx.createLinearGradient(0, horizon, 0, H);
    sea.addColorStop(0, '#8fdde0'); sea.addColorStop(0.35, '#4fc0d2'); sea.addColorStop(1, '#2a8cb8');
    ctx.fillStyle = sea; ctx.fillRect(0, horizon, W, H - horizon);
    ctx.fillStyle = 'rgba(255,255,255,0.9)'; ctx.fillRect(0, horizon, W, 1);
    ctx.fillStyle = 'rgba(255,255,255,0.45)';
    for (let y = horizon + 5; y < H; y += 7) {
      const step = 26 + (y - horizon) * 0.3;
      for (let x = ((y * 13) % 31); x < W; x += step) ctx.fillRect(Math.round(x), y, 3 + ((x + y) % 5), 1);
    }
    tex.refresh();
  }
  return scene.add.image(0, 0, key).setOrigin(0);
}
