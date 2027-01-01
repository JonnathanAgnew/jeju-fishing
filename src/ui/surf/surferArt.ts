// The customers: three Jungmun regulars at twice the usual size, leaning on the shack's window sill.
import type Phaser from 'phaser';
import type { SurferLook } from '../../config/surfboardData';
import { addHiResTexture, SPRITE_DENSITY } from '../hires';
import { SURFER_PEOPLE } from '../people/cast';
import { type Pose, STAND } from '../people/person';
import { personCanvas } from '../people/sprites';

const SCALE = 2;
/** Down to the sill, in the figure's own units. */
const BUST = { x: -2, y: -2, w: 28, h: 23.5 };
type Face = 'calm' | 'blink' | 'happy';
/** Arms folded on the sill. */
const LEAN: Pose = { ...STAND, left: [[5.2, 20.4], [14.2, 19.9]], right: [[18.8, 20.2], [10, 19]] };
const FACES: Record<Face, Partial<Pose>> = { calm: {}, blink: { blink: true }, happy: { mood: 'cheer' } };

/** The surfer at the window, elbows on the sill at (x, sillY). */
export class SurferBust {
  private img: Phaser.GameObjects.Image;
  private y: number;
  private blinkAt = 2;
  private mood: 'calm' | 'happy' = 'calm';

  constructor(scene: Phaser.Scene, private who: SurferLook, x: number, sillY: number, private still: boolean) {
    for (const face of Object.keys(FACES) as Face[]) if (!scene.textures.exists(this.key(face))) addHiResTexture(scene, this.key(face), personCanvas(SURFER_PEOPLE[who], { ...LEAN, ...FACES[face] }, SPRITE_DENSITY * SCALE, BUST), SPRITE_DENSITY);
    this.y = sillY - BUST.h * SCALE + 1;
    this.img = scene.add.image(Math.round(x - (BUST.w * SCALE) / 2), this.y, this.key('calm')).setOrigin(0).setDepth(3);
  }
  private key(f: Face): string { return `surfer-${this.who}-${f}`; }
  setMood(m: 'calm' | 'happy'): void { this.mood = m; }
  update(t: number): void {
    if (t > this.blinkAt + 0.14) this.blinkAt = t + 1.8 + Math.random() * 3;
    this.img.setTexture(this.key(this.mood === 'happy' ? 'happy' : t > this.blinkAt ? 'blink' : 'calm'));
    const hop = this.mood === 'happy' ? Math.round(Math.abs(Math.sin(t * 5)) * 2) : Math.sin(t * 1.6) > 0.2 ? 1 : 0;
    this.img.y = this.y + (this.still ? 1 : this.mood === 'happy' ? 2 - hop : hop);
  }
}
