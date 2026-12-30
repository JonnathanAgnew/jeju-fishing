// A story scene in 2D Lite: the shot's scenery with every prop laid over it where systems/Cutscene.ts says it stands.
import type Phaser from 'phaser';
import type { CutsceneId, StoryShot } from '../../config/storyData';
import { type Prop, type Stage, STAGE } from '../../systems/Cutscene';
import { addHiResTexture } from '../hires';
import { truckKey } from '../truck/truckPixels';
import { paintProp, PROP_ART, skinFor, type Skin } from './propArt';
import { HORIZON, paintShot, SUN } from './sceneryArt';

interface Card { img: Phaser.GameObjects.Image; tex: Phaser.Textures.CanvasTexture; frame: string | null }

export class StoryStage {
  readonly root: Phaser.GameObjects.Container;
  private shots = new Map<StoryShot, Phaser.GameObjects.Image>();
  private cards = new Map<string, Card>();
  private glints: Phaser.GameObjects.Graphics;
  private keys: string[] = [];

  private skin: Skin;

  constructor(private scene: Phaser.Scene, private id: CutsceneId, skin: Skin) {
    this.skin = skinFor(id, skin);
    this.root = scene.add.container(0, 0);
    this.glints = scene.add.graphics();
    this.root.add(this.glints);
  }

  show(s: Stage): void {
    if (!this.shots.has(s.shot)) {
      const key = `story-shot-${s.shot}`;
      this.keys.push(key); addHiResTexture(this.scene, key, paintShot(s.shot));
      const img = this.scene.add.image(0, 0, key).setOrigin(0);
      this.root.addAt(img, 0); this.shots.set(s.shot, img);
    }
    for (const [shot, img] of this.shots) img.setVisible(shot === s.shot);
    this.root.setX(-Math.round(s.pan * 4) / 4);
    this.sparkle(s);
    const seen = new Set<string>();
    [...s.props].sort((a, b) => Number(a.close) - Number(b.close) || a.y - b.y).forEach((p) => { seen.add(p.key); this.root.bringToTop(this.place(p)); });
    for (const [key, c] of this.cards) if (!seen.has(key)) c.img.setVisible(false);
  }

  private place(p: Prop): Phaser.GameObjects.Image {
    const art = PROP_ART[p.id], frame = p.frame;
    let c = this.cards.get(p.key);
    if (!c) {
      const key = `story-${this.id}-${p.key}${p.id === 'truck' ? `-${truckKey(this.skin.truck)}` : ''}`;
      this.keys.push(key);
      const tex = addHiResTexture(this.scene, key, paintProp(p.id, frame, this.skin), art.density);
      c = { tex, frame, img: this.scene.add.image(0, 0, key) };
      this.root.add(c.img); this.cards.set(p.key, c);
    }
    if (c.frame !== frame) { paintProp(p.id, frame, this.skin, c.tex.getSourceImage() as HTMLCanvasElement); c.tex.refresh(); c.frame = frame; }
    const y = p.y - p.up - (art.h * p.scale) / 2;
    return c.img.setVisible(true).setPosition(Math.round(p.x * 4) / 4, Math.round(y * 4) / 4).setScale(p.scale).setFlipX(p.flip).setRotation(p.turn).setAlpha(p.alpha);
  }

  /** The sun's path keeps moving on the water. */
  private sparkle(s: Stage): void {
    const g = this.glints.clear(), sun = SUN[s.shot], top = HORIZON[s.shot] + 2;
    if (!sun || s.shot === 'letter') return;
    for (let i = 0; i < 16; i++) {
      const d = ((i * 0.618) % 1), w = 2 + d * 7, a = Math.max(0, Math.sin(s.t * (2.2 + d) + i * 2.4));
      g.fillStyle(0xfff6d0, a * 0.8).fillRect(sun.x + Math.sin(i * 5.1) * sun.r * (0.4 + d) - w / 2, top + d * (Math.min(shotFoot(s.shot), STAGE.h) - top), w, 0.5);
    }
  }

  /** Paint every prop again the next time it shows. */
  repaint(): void { for (const c of this.cards.values()) c.frame = null; }

  destroy(): void {
    this.root.destroy();
    for (const k of this.keys) if (this.scene.textures.exists(k)) this.scene.textures.remove(k);
  }
}
/** The last row of open water. */
const shotFoot = (shot: StoryShot): number => ({ beach: 84, letter: 0, wind: 116, sand: 0, tide: 96, room: 0, pier: 100, house: 100 })[shot];
