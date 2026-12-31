// The firework show over a location. systems/Fireworks.ts decides when, where and how big; this draws it in Phaser above
// whichever set is up, 2D or 3D, and keeps every spark inside the place's own piece of sky. Sparks are whole pixels and
// glows are dithered textures, one per color, because the Canvas renderer ignores tints.
import type Phaser from 'phaser';
import { FIREWORKS } from '../../config/festivalData';
import { audio } from '../../systems/AudioManager';
import { FireworkSky, type Burst, type SkyArea } from '../../systems/Fireworks';
import { hash, texture } from '../hallabong/px';
import { mix, paintGlow } from './festivalArt';
import { PLACES, type FestivalPlace } from './place';

const GLOW_R = 40;
/** Seconds a rocket takes to climb. */
const CLIMB = 0.6;
/** Pixels in a spark's tail, and how far apart in time they are. */
const TAIL = { px: 7, willow: 12, gap: 0.016 };

export class FireworksView {
  readonly sky: FireworkSky;
  private readonly clip: SkyArea;
  private readonly water: number;
  private readonly g: Phaser.GameObjects.Graphics;
  /** As many glows as can be up at once. */
  private readonly glows: Phaser.GameObjects.Image[];

  constructor(scene: Phaser.Scene, place: FestivalPlace, depth?: number) {
    const spec = PLACES[place].fireworks, at = depth ?? spec.depth, calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.sky = new FireworkSky(spec.sky, calm);
    this.clip = spec.clip;
    this.water = spec.water;
    for (const c of FIREWORKS.colors) texture(scene, glowKey(c), () => paintGlow(mix(c, 0xffffff, 0.12), GLOW_R));
    const most = Math.ceil((calm ? FIREWORKS.calmLife : FIREWORKS.life) / FIREWORKS.gap[0]) + 1;
    this.glows = Array.from({ length: most }, () => scene.add.image(0, 0, glowKey(FIREWORKS.colors[0])).setOrigin(0).setDepth(at).setVisible(false));
    this.g = scene.add.graphics().setDepth(at);
  }

  /** Send up one show. */
  launch(): void {
    this.sky.launch();
    audio.cheer(0.5);
  }

  update(dt: number): void {
    for (const b of this.sky.update(dt)) if (b.flash) audio.whoosh(0.2);
    this.g.clear();
    const { live, bursts, t, calm } = this.sky;
    this.glows.forEach((img, i) => { const l = live[i]; if (l) this.drawGlow(img, l.burst, l.k); else img.setVisible(false); });
    if (!calm) for (const b of bursts) if (b.at > t && b.at - t < CLIMB) this.drawRocket(b, 1 - (b.at - t) / CLIMB);
    for (const { burst, k } of live) {
      if (burst.flash) this.drawBurst(burst, k); else this.drawCalm(burst, k);
      this.drawWater(burst, k);
      if (burst.flash && t - burst.at < FIREWORKS.flash) this.pop(burst);
    }
  }

  /** One run of pixels, cut to the clip. */
  private px(x: number, y: number, w: number, h: number, c: number, a: number): void {
    const { clip } = this, x0 = Math.max(clip.x, Math.round(x)), y0 = Math.max(clip.y, Math.round(y));
    const x1 = Math.min(clip.x + clip.w, Math.round(x) + w), y1 = Math.min(clip.y + clip.h, Math.round(y) + h);
    if (x1 > x0 && y1 > y0 && a > 0.02) this.g.fillStyle(c, Math.min(1, a)).fillRect(x0, y0, x1 - x0, y1 - y0);
  }

  private drawGlow(img: Phaser.GameObjects.Image, b: Burst, k: number): void {
    const { clip } = this, x = Math.round(b.x) - GLOW_R, y = Math.round(b.y) - GLOW_R;
    const cx = Math.max(0, clip.x - x), cy = Math.max(0, clip.y - y);
    img.setTexture(glowKey(b.color)).setPosition(x, y).setVisible(true)
      .setCrop(cx, cy, Math.max(0, Math.min(GLOW_R * 2, clip.x + clip.w - x) - cx), Math.max(0, Math.min(GLOW_R * 2, clip.y + clip.h - y) - cy))
      .setAlpha(b.flash ? (1 - k) ** 1.1 : 0.9 * Math.sin(k * Math.PI) ** 2);
  }

  /** A rocket climbing on a thread of sparks. */
  private drawRocket(b: Burst, k: number): void {
    const from = this.clip.y + this.clip.h, y = from + (b.y - from) * (1 - (1 - k) ** 2);
    for (let i = 0; i < 7; i++) this.px(b.x + Math.sin(i * 1.7 + k * 9) * 0.7, y + i * 2, 1, i < 2 ? 2 : 1, i < 2 ? 0xfff6d8 : 0xffb060, 0.9 - i * 0.12);
  }

  /** The white pop that opens a burst: a small star well inside its radius. */
  private pop(b: Burst): void {
    const r = Math.round(b.r * 0.3);
    for (let y = -r; y <= r; y++) { const half = Math.round(Math.sqrt(r * r - y * y)); this.px(b.x - half, b.y + y, half * 2 + 1, 1, 0xffffff, 0.92); }
  }

  /** Sparks fly out fast, slow in the air and droop, each dragging a short tail. The seed picks one of three shells. */
  private drawBurst(b: Burst, k: number): void {
    const seed = Math.floor(b.at * 97), shell = seed % 3, rings = shell === 1 ? [1] : [1, 0.62, 0.3], willow = shell === 2;
    const pale = mix(b.color, 0xffffff, 0.7), deep = mix(b.color, 0x2a1050, 0.35), second = FIREWORKS.colors[(FIREWORKS.colors.indexOf(b.color) + 2) % FIREWORKS.colors.length];
    rings.forEach((ring, j) => {
      const n = shell === 1 ? 30 : [26, 16, 8][j];
      for (let i = 0; i < n; i++) {
        const ang = ((i + hash(i, seed + j) * 0.5) / n) * Math.PI * 2, reach = b.r * ring * (shell === 1 ? 0.92 : 0.8 + hash(seed, i + j * 31) * 0.2);
        const tail = willow ? TAIL.willow : TAIL.px;
        for (let q = tail - 1; q >= 0; q--) {
          const at = Math.max(0, k - q * TAIL.gap), out = 1 - (1 - at) ** 3.4, fall = (willow ? 15 : 8) * at * at;
          const x = b.x + Math.cos(ang) * reach * out, y = b.y + Math.sin(ang) * reach * out * 0.96 + fall;
          const fade = Math.min(1, (1 - k) * 2.2) * (1 - q / (tail + 1)), twinkle = k > 0.6 && hash(i + j * 40, Math.floor(this.sky.t * 11)) > 0.62 ? 0.2 : 1;
          const tone = q > tail * 0.55 ? deep : k < 0.22 ? pale : j === 1 && !willow ? second : willow ? mix(b.color, 0xffd890, 0.45) : b.color;
          this.px(x, y, q < 2 && k < 0.7 ? 2 : 1, q < 2 && k < 0.7 ? 2 : 1, tone, fade * twinkle);
        }
      }
    });
  }

  /** Reduced motion: the flower stands still, swells into view and fades. */
  private drawCalm(b: Burst, k: number): void {
    const a = Math.sin(k * Math.PI) ** 2;
    [0.95, 0.62, 0.3].forEach((ring, j) => {
      const n = [16, 10, 5][j];
      for (let i = 0; i < n; i++) { const ang = ((i + j * 0.5) / n) * Math.PI * 2; this.px(b.x + Math.cos(ang) * b.r * ring, b.y + Math.sin(ang) * b.r * ring, 2, 2, j ? mix(b.color, 0xffffff, j * 0.25) : b.color, a * 0.8); }
    });
  }

  /** Its light, broken up on the water below. */
  private drawWater(b: Burst, k: number): void {
    const a = (b.flash ? (1 - k) ** 1.4 : Math.sin(k * Math.PI) ** 2) * 0.75, end = this.clip.y + this.clip.h;
    for (let y = this.water, i = 0; y < end; y += 3, i++) {
      const w = 4 + Math.round(hash(i, Math.floor(b.x)) * 10), sway = this.sky.calm ? 0 : Math.sin(this.sky.t * 3 + i * 1.8) * 2;
      this.px(b.x - w / 2 + sway + (hash(Math.floor(b.x), i) - 0.5) * 12, y, w, 1, b.color, a * (1 - i * 0.07));
    }
  }
}

const glowKey = (color: number): string => `festival-burst-${color.toString(16)}`;
