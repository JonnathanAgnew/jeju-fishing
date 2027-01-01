// Light for the 2D Lite screens: soft glows, sun shimmer on water, vignettes and lantern strings.
// Everything moves off delta time and holds still when the player prefers reduced motion.
import Phaser from 'phaser';
import { PALETTE, RENDER_ZOOM } from '../../config/gameConfig';
import { asHud } from '../hud';

const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
type Img = Phaser.GameObjects.Image;

function paint(scene: Phaser.Scene, key: string, w: number, h: number, draw: (c: CanvasRenderingContext2D) => void): string {
  if (!scene.textures.exists(key)) {
    const t = scene.textures.createCanvas(key, w, h)!;
    draw(t.getContext()); t.refresh(); t.setFilter(Phaser.Textures.FilterMode.LINEAR);
  }
  return key;
}
/** A smooth pool of light, `r` world px across its radius. */
export function light(scene: Phaser.Scene, x: number, y: number, r: number, color: number, alpha: number, squash = 1): Img {
  const key = paint(scene, 'scr-light', 128, 128, (c) => {
    const g = c.createRadialGradient(64, 64, 0, 64, 64, 64);
    g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.18, 'rgba(255,255,255,0.62)'); g.addColorStop(0.5, 'rgba(255,255,255,0.18)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = g; c.fillRect(0, 0, 128, 128);
  });
  return scene.add.image(x, y, key).setDisplaySize(r * 2, r * 2 * squash).setTint(color).setAlpha(alpha).setBlendMode(Phaser.BlendModes.ADD);
}
/** Dark, slightly blue corners that hold the eye in the middle. */
export function vignette(scene: Phaser.Scene, alpha = 0.55): Img {
  const key = paint(scene, 'scr-vignette', 240, 135, (c) => {
    const g = c.createRadialGradient(120, 62, 50, 120, 68, 150);
    g.addColorStop(0, 'rgba(10,8,28,0)'); g.addColorStop(1, 'rgba(10,8,28,1)');
    c.fillStyle = g; c.fillRect(0, 0, 240, 135);
  });
  return scene.add.image(0, 0, key).setOrigin(0).setDisplaySize(480, 270).setAlpha(alpha);
}

/** Broken light on water below a low sun: a column of glints that widens toward the viewer, over drifting swell lines. */
export class Shimmer {
  readonly g: Phaser.GameObjects.Graphics;
  private t = 0;
  private step = -1;
  constructor(scene: Phaser.Scene, private o: { x: number; top: number; bottom: number; color: number; swell: number; k?: number; width?: number }) {
    this.g = scene.add.graphics().setBlendMode(Phaser.BlendModes.ADD);
  }
  update(dt: number): void {
    this.t += calm ? 0 : dt;
    const f = Math.floor(this.t * 12);
    if (f === this.step) return; // 12 fps, like the rest of the pixel animation
    this.step = f;
    const { x, top, bottom, color, swell, k = 1, width = 480 } = this.o, g = this.g.clear(), h = bottom - top, t = f / 12;
    for (let y = top + 2; y < bottom; y += 2) {
      const d = (y - top) / h, half = 5 + d * h * 0.55, n = 3 + Math.floor(d * 5);
      for (let i = 0; i < n; i++) {
        const s = Math.sin(y * 12.9 + i * 78.2), px = x + Math.sin(t * (0.7 + (i % 3) * 0.3) + y * 1.7 + i * 2.4) * half * (0.25 + 0.75 * Math.abs(s));
        const a = Math.max(0, Math.sin(t * (2 + (i % 4) * 0.6) + y * 0.9 + s * 9));
        if (a > 0.25) g.fillStyle(color, a * 0.85 * k * (1 - Math.abs(px - x) / (half * 1.4))).fillRect(Math.round(px * 2) / 2, y, 2 + d * 5, 1);
      }
    }
    for (let i = 0; i < 22; i++) {
      const d = Math.pow((i * 0.618) % 1, 0.8), y = Math.round(top + 3 + d * (h - 5)), w = 6 + d * 22;
      const px = ((i * 97 + t * (3 + d * 9)) % (width + 60)) - 30;
      g.fillStyle(swell, (0.1 + 0.14 * Math.sin(t * 1.3 + i * 1.7) ** 2) * k).fillRect(Math.round(px), y, w, 1);
    }
  }
}

/** A sagging string of lanterns, each with its own flicker. Returns every object it added. */
export function lanternString(scene: Phaser.Scene, a: [number, number], b: [number, number], n: number, sag: number, onTick?: (fn: (dt: number) => void) => void): Phaser.GameObjects.GameObject[] {
  const at = (u: number) => ({ x: a[0] + (b[0] - a[0]) * u, y: a[1] + (b[1] - a[1]) * u + Math.sin(u * Math.PI) * sag });
  const g = scene.add.graphics(), out: Phaser.GameObjects.GameObject[] = [g], glows: Img[] = [];
  g.fillStyle(0x140f1e);
  for (let i = 0; i <= 240; i++) { const p = at(i / 240); g.fillRect(Math.round(p.x * RENDER_ZOOM) / RENDER_ZOOM, Math.round(p.y * RENDER_ZOOM) / RENDER_ZOOM, 1, 0.5); }
  for (let i = 0; i < n; i++) {
    const p = at((i + 0.5) / n), x = Math.round(p.x), y = Math.round(p.y);
    glows.push(light(scene, x, y + 5, 26, 0xff9a40, 0.5));
    const l = scene.add.graphics(); out.push(l);
    l.fillStyle(0x2a1a1c).fillRect(x - 2, y, 4, 1).fillRect(x - 2, y + 9, 4, 1);
    l.fillStyle(0xd8622a).fillRect(x - 4, y + 1, 8, 8).fillStyle(PALETTE.tangerine).fillRect(x - 3, y + 1, 6, 8).fillStyle(0xffdf8a).fillRect(x - 2, y + 2, 4, 6).fillStyle(0xfff6d8).fillRect(x - 1, y + 3, 2, 4);
    l.fillStyle(0xb8501e, 0.7).fillRect(x - 4, y + 3, 8, 0.5).fillRect(x - 4, y + 6, 8, 0.5);
  }
  out.push(...glows);
  let t = 0;
  onTick?.((dt) => { t += calm ? 0 : dt; glows.forEach((q, i) => q.setAlpha(0.46 + Math.sin(t * 9 + i * 4) * 0.03 + Math.sin(t * 2.1 + i) * 0.04)); });
  return out;
}

// ---------- warm glass for the Phaser screens ----------
/**
 * A card that matches .glass in glass.css: tinted body, a soft top-to-bottom sheen, a warm hairline rim that
 * is brightest where the light hits, and a deep soft shadow. Painted once per size at canvas resolution.
 */
export function warmCard(scene: Phaser.Scene, x: number, y: number, w: number, h: number, r = 11, body = 'rgba(24,26,42,0.7)'): Img {
  const S = RENDER_ZOOM * 2, pad = 16, key = `scr-card-${w}x${h}-${r}-${body}`;
  paint(scene, key, (w + pad * 2) * S, (h + pad * 2) * S, (c) => {
    c.scale(S, S); c.translate(pad, pad);
    const path = (i = 0) => { c.beginPath(); c.roundRect(i, i, w - i * 2, h - i * 2, r - i); };
    // Shadow only outside the card, so the glass itself stays clear.
    c.save(); c.beginPath(); c.rect(-pad, -pad, w + pad * 2, h + pad * 2); c.roundRect(0, 0, w, h, r); c.clip('evenodd');
    c.shadowColor = 'rgba(8,6,20,0.62)'; c.shadowBlur = 9 * S; c.shadowOffsetY = 4 * S; c.fillStyle = '#000'; path(); c.fill(); c.restore();
    c.fillStyle = body; path(); c.fill();
    const g = c.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, 'rgba(255,214,160,0.17)'); g.addColorStop(0.3, 'rgba(255,214,160,0.055)'); g.addColorStop(0.68, 'rgba(255,255,255,0)'); g.addColorStop(1, 'rgba(8,6,20,0.2)');
    c.fillStyle = g; path(); c.fill();
    const rim = c.createLinearGradient(0, 0, 0, h);
    rim.addColorStop(0, 'rgba(255,222,170,0.85)'); rim.addColorStop(0.12, 'rgba(255,214,150,0.42)'); rim.addColorStop(1, 'rgba(255,205,140,0.26)');
    c.strokeStyle = rim; c.lineWidth = 0.5; path(0.25); c.stroke();
  });
  return asHud(scene.add.image(x - pad, y - pad, key).setOrigin(0).setDisplaySize(w + pad * 2, h + pad * 2));
}
/** The narrowest space between words, in em. Plus Jakarta Sans draws 0.175, which glues "Heading out at sunrise" together. */
export const WORD_SPACE = 0.25;
/** Open a font's space up to WORD_SPACE, on a context whose font is set. A font with a wide enough space keeps its own. */
export function openWords(c: CanvasRenderingContext2D, px: number): void {
  c.wordSpacing = '0px';
  const short = WORD_SPACE * px - c.measureText(' ').width;
  if (short > 0) c.wordSpacing = `${short.toFixed(3)}px`;
}
/** Give Phaser text the same typefaces as the HTML glass: Fredoka for titles, Plus Jakarta Sans for the rest. */
export function uiFont<T extends Phaser.GameObjects.GameObject>(o: T, title = false): T {
  if (o instanceof Phaser.GameObjects.Text) {
    // A redraw can resize the canvas, which clears its word spacing. Phaser sets the font again each time, so this goes along.
    const { style } = o;
    style.syncFont = (canvas, context) => {
      Phaser.GameObjects.TextStyle.prototype.syncFont.call(style, canvas, context);
      openWords(context, parseFloat(String(style.fontSize)));
    };
    o.setFontFamily(title ? '"Fredoka", "Plus Jakarta Sans", system-ui, sans-serif' : '"Plus Jakarta Sans", "Segoe UI", system-ui, sans-serif');
  } else if (o instanceof Phaser.GameObjects.Container) o.list.forEach((c) => uiFont(c, title));
  return o;
}
/** Real blurred glass behind the transparent Phaser canvas, for cards Phaser draws on top while the 3D set is up. */
export function frostBehind(scene: Phaser.Scene, rects: [x: number, y: number, w: number, h: number, r: number][]): { show(on: boolean): void } {
  const el = document.createElement('div');
  el.style.cssText = 'position:fixed;z-index:0;pointer-events:none;overflow:hidden;visibility:hidden';
  for (const [x, y, w, h, r] of rects) {
    const d = document.createElement('div');
    d.style.cssText = `position:absolute;left:${(x / 480) * 100}%;top:${(y / 270) * 100}%;width:${(w / 480) * 100}%;height:${(h / 270) * 100}%;border-radius:${(r / w) * 100}%/${(r / h) * 100}%;backdrop-filter:blur(14px) saturate(140%);-webkit-backdrop-filter:blur(14px) saturate(140%)`;
    el.append(d);
  }
  const fit = () => { const b = scene.game.canvas.getBoundingClientRect(); Object.assign(el.style, { left: `${b.left}px`, top: `${b.top}px`, width: `${b.width}px`, height: `${b.height}px` }); };
  const ro = new ResizeObserver(fit); ro.observe(scene.game.canvas); window.addEventListener('resize', fit); fit();
  document.getElementById('game')!.before(el);
  scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => { ro.disconnect(); window.removeEventListener('resize', fit); el.remove(); });
  return { show: (on) => { fit(); el.style.visibility = on ? 'visible' : 'hidden'; } };
}
