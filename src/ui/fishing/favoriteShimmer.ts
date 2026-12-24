// The soft gold shimmer today's favorites (Taste of the Day) wear in the water: a gold rim that breathes, and a
// sparkle now and then. The rim is painted gold instead of tinted, since the Canvas renderer ignores tints.
import Phaser from 'phaser';
import { addHiResTexture, SPRITE_DENSITY } from '../hires';

const PAD = SPRITE_DENSITY * 2; // room round the fish for the rim, in texture px
const GOLD = '#ffd45a', GLOW = 'rgba(255, 196, 66, 0.45)';
const DEPTH = 9.6; // over the weather's fog (9.5), under the fish (10)
const TWINKLE_EVERY = 2.6, TWINKLE = 0.7; // s

/** Texture of the gold rim round one swimming frame, made on first use. */
function rimTexture(scene: Phaser.Scene, fishKey: string): string {
  const key = `${fishKey}+gold`;
  if (scene.textures.exists(key)) return key;
  const fish = scene.textures.get(fishKey).getSourceImage() as HTMLCanvasElement;
  const w = fish.width + PAD * 2, h = fish.height + PAD * 2;
  // The fish's shape grown by `grow` texture px on every side, in one color.
  const grown = (grow: number, color: string) => {
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    const g = c.getContext('2d')!;
    for (let y = -grow; y <= grow; y++) for (let x = -grow; x <= grow; x++) if (Math.abs(x) + Math.abs(y) <= grow * 1.5) g.drawImage(fish, PAD + x, PAD + y);
    g.globalCompositeOperation = 'source-in';
    g.fillStyle = color;
    g.fillRect(0, 0, w, h);
    return c;
  };
  const out = grown(PAD, GLOW);
  out.getContext('2d')!.globalCompositeOperation = 'source-over';
  out.getContext('2d')!.drawImage(grown(PAD / 2, GOLD), 0, 0);
  addHiResTexture(scene, key, out);
  return key;
}

export class FavoriteShimmer {
  private readonly rim: Phaser.GameObjects.Image;
  private readonly twinkle: Phaser.GameObjects.Image;

  /** `seed` keeps a shoal from pulsing in step. */
  constructor(private readonly scene: Phaser.Scene, private readonly fish: Phaser.GameObjects.Image, private readonly seed: number) {
    this.rim = scene.add.image(fish.x, fish.y, rimTexture(scene, fish.texture.key)).setDepth(DEPTH).setAlpha(0);
    this.twinkle = scene.add.image(fish.x, fish.y, 'sparkle').setDepth(fish.depth + 0.1).setVisible(false);
  }

  /** Follow the fish. `t` is the scene's clock in seconds. */
  update(t: number, reducedMotion: boolean): void {
    const f = this.fish, at = t + this.seed * 1.7;
    const key = rimTexture(this.scene, f.texture.key);
    if (this.rim.texture.key !== key) this.rim.setTexture(key);
    const pulse = reducedMotion ? 0.75 : 0.7 + 0.25 * Math.sin(at * 2.4);
    this.rim.setPosition(f.x, f.y).setFlipX(f.flipX).setAngle(f.angle).setScale(f.scaleX, f.scaleY).setAlpha(pulse * f.alpha);

    const beat = Math.floor(at / TWINKLE_EVERY), k = (at % TWINKLE_EVERY) / TWINKLE;
    this.twinkle.setVisible(!reducedMotion && k < 1);
    if (!this.twinkle.visible) return;
    // A new spot along the back each time.
    const along = ((beat * 0.37) % 1) - 0.5;
    this.twinkle.setPosition(Math.round(f.x + along * f.displayWidth * 0.7), Math.round(f.y - f.displayHeight * 0.25)).setAlpha(Math.sin(k * Math.PI) * f.alpha);
  }

  destroy(): void {
    this.rim.destroy();
    this.twinkle.destroy();
  }
}
