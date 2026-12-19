// Harbor Shop gear previews: small pixel-art windows showing a boat (with its real paint, decals and
// stickers) or a fishing rod, used for the side-by-side Current -> Next comparison on upgrade cards.
import Phaser from 'phaser';
import { PALETTE } from '../config/gameConfig';
import { BoatView, ROD_COLORS, boatDims, type BoatLook } from './boatArt';

const INK = 0x141020;

/** Recessed preview window: sky over a strip of sea (boats) or a plain backdrop (rods). */
export function previewWindow(g: Phaser.GameObjects.Graphics, x: number, y: number, w: number, h: number, kind: 'sea' | 'rack'): void {
  g.fillStyle(PALETTE.basaltDark).fillRect(x, y, w, h);
  if (kind === 'sea') {
    const water = y + h - 9;
    const sky = [0x7ec8e8, 0x96d4ec, 0xb4e0f0];
    for (let i = 0; i < 3; i++) g.fillStyle(sky[i]).fillRect(x + 1, y + 1 + Math.round(((water - y - 1) * i) / 3), w - 2, Math.ceil((water - y - 1) / 3));
    g.fillStyle(0x2a8ab0).fillRect(x + 1, water, w - 2, y + h - 1 - water);
    g.fillStyle(0x3fc6c0).fillRect(x + 1, water, w - 2, 1);
  } else {
    g.fillStyle(0x3a2a22).fillRect(x + 1, y + 1, w - 2, h - 2);
    for (let yy = y + 5; yy < y + h - 2; yy += 6) g.fillStyle(0x4a362a).fillRect(x + 1, yy, w - 2, 1); // plank lines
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
 * Pixel-art fishing rod for a rod level (1-5), laid diagonally across a preview window. Higher
 * levels get longer, darker blanks, more line guides, a bigger reel and gold trim on the top rod.
 */
export function drawRodPreview(g: Phaser.GameObjects.Graphics, x: number, y: number, w: number, h: number, level: number): void {
  const lv = Phaser.Math.Clamp(level, 1, 5);
  const col = ROD_COLORS[lv - 1];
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
  for (let k = 1; k < lineLen; k++) if (ey + k < y + h - 4) g.fillStyle(0xeaf4ef, 0.8).fillRect(ex, ey + k, 1, 1);
  const hy = Math.min(y + h - 5, ey + lineLen);
  g.fillStyle(0xd8dce0).fillRect(ex, hy, 1, 2).fillRect(ex - 2, hy + 2, 3, 1).fillRect(ex - 2, hy + 1, 1, 1);
}

/** The ">" arrow between the Now and Next windows. */
export function drawArrow(g: Phaser.GameObjects.Graphics, cx: number, cy: number, color: number): void {
  g.fillStyle(INK).fillRect(cx - 5, cy - 2, 7, 5);
  g.fillStyle(color).fillRect(cx - 4, cy - 1, 5, 3);
  for (let i = 0; i < 4; i++) {
    g.fillStyle(INK).fillRect(cx + 1 + i, cy - 4 + i, 2, 9 - i * 2);
  }
  for (let i = 0; i < 3; i++) g.fillStyle(color).fillRect(cx + 2 + i, cy - 2 + i, 1, 5 - i * 2);
}
