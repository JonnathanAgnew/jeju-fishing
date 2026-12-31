// The cat beside tonight's station, at the grill, the truck and the restaurant: he naps on a ledge between two guests and
// plays along it. Phaser paints him in 2D Lite; in 3D the set paints the same picture on its own plane, in the same place.
// Guests who admire him smile, and a paw print floats up beside them.
import type Phaser from 'phaser';
import { NIGHT_HOME, NIGHT_QUEEN_X, NIGHT_STRIP } from '../../config/catCareData';
import { audio } from '../../systems/AudioManager';
import { type CatButtons, catButtons } from '../dom/catOverlay';
import { drawCat, idle, type Pen } from '../shop/catStyle';
import { CatPlay, type Rect } from './catPlay';
import { paintPaw } from './catProps';
import { paintCanvas } from './catCanvas';
import { QUEEN } from './paintCat';

/** What a 3D set needs to paint him: where, in world px, and how. */
export interface CatStage { area: Rect; paint(g: Pen): void; }

export interface NightCatOptions {
  /** World y of the ledge under his paws. */
  floor: number;
  /** Paint order among the scene's own art: behind plates, in front of guests. */
  depth: number;
  /** Food on show, which the laser dot keeps off. */
  food: () => readonly Rect[];
  /** Whether the player has the kitchen in hand: not paused, not up close at a station, not closing. */
  live: () => boolean;
  /** Whether a press on the cats is theirs. `live` when left out. */
  grab?: () => boolean;
  /** The black cat sits by the grill. */
  queen?: boolean;
}

interface Float { x: number; y: number; age: number; }
interface Admirer { guest: Phaser.GameObjects.Image; age: number; }
const PAW_SEC = 1.5, SMILE_SEC = 1, HAPPY_SEC = 2.2;
/** After a hitch or a hidden tab he picks up where he was. */
const MAX_FRAME = 0.25;
const PAW_KEY = 'cat-paw';

/** The paw print as a texture, for the tip that pops up by a guest. */
export function pawTexture(scene: Phaser.Scene): string {
  if (!scene.textures.exists(PAW_KEY)) scene.textures.addCanvas(PAW_KEY, paintCanvas(8, 8, (g) => paintPaw(g, 4, 4), 2));
  return PAW_KEY;
}

export class NightCat {
  readonly play: CatPlay;
  private readonly g: Phaser.GameObjects.Graphics;
  private readonly over: Phaser.GameObjects.Graphics;
  private readonly zones: Phaser.GameObjects.Zone[] = [];
  private buttons: CatButtons | null = null;
  private in3d = false;
  private t = 0;
  private queenHappy = 0;
  private paws: Float[] = [];
  private admirers: Admirer[] = [];

  constructor(private readonly scene: Phaser.Scene, private readonly o: NightCatOptions) {
    this.g = scene.add.graphics().setDepth(o.depth);
    this.over = scene.add.graphics().setDepth(34);
    this.play = new CatPlay(scene, {
      strip: NIGHT_STRIP, home: NIGHT_HOME, floor: o.floor, reach: { up: 44, down: 10 }, naps: true, food: o.food, changed: () => this.buttons?.refresh(),
    });
    this.zones.push(this.zone(() => this.play.press()));
    if (o.queen) this.zones.push(this.zone(() => this.petQueen()));
    this.moveZones();
    this.draw();
  }

  /** Room for him, his hearts and the black cat, in world px. */
  get stage(): CatStage {
    const x = (this.o.queen ? NIGHT_QUEEN_X : NIGHT_STRIP.x0) - 28;
    return { area: { x, y: this.o.floor - 58, w: NIGHT_STRIP.x1 + 28 - x, h: 64 }, paint: (g) => this.paint(g) };
  }

  /** The treat and laser buttons, for the scene's header. */
  mountButtons(host: HTMLElement): void {
    this.buttons = catButtons(this.scene, this.play, this.o.live);
    host.append(this.buttons.treat, this.buttons.laser);
  }

  /** The 3D set paints him while it is up. */
  set3d(on: boolean): void { this.in3d = on; this.draw(); }

  /** Where an admirer's tip pops up: over him, clear of the guests and the tips beside them. */
  get tipAt(): { x: number; y: number } { return { x: this.play.chase.x, y: this.o.floor - 30 }; }

  /** A paid guest stopped to admire him. */
  admire(guest: Phaser.GameObjects.Image): void {
    this.admirers.push({ guest, age: 0 });
    this.paws.push({ x: guest.x + 16, y: guest.y - 24, age: 0 });
  }

  /** `sec` is the frame's own time: a slow frame must not make a held press look short. */
  update(sec: number): void {
    const dt = Math.min(sec, MAX_FRAME);
    this.t += dt;
    this.queenHappy = Math.max(0, this.queenHappy - dt);
    this.play.update(dt);
    for (const p of this.paws) { p.age += dt; p.y -= 11 * dt; }
    for (const a of this.admirers) a.age += dt;
    this.paws = this.paws.filter((f) => f.age < PAW_SEC);
    this.admirers = this.admirers.filter((a) => a.age < SMILE_SEC);
    this.moveZones();
    this.draw();
  }

  private zone(press: () => void): Phaser.GameObjects.Zone {
    const z = this.scene.add.zone(0, 0, 10, 10).setOrigin(0).setDepth(this.o.depth).setInteractive({ useHandCursor: true });
    return z.on('pointerdown', (p: Phaser.Input.Pointer) => { if (p.leftButtonDown() && this.grab()) press(); });
  }

  private grab(): boolean { return (this.o.grab ?? this.o.live)(); }

  private moveZones(): void {
    const b = this.play.box(), [cat, queen] = this.zones, live = this.grab();
    cat.setPosition(b.x, b.y).setSize(b.w, b.h);
    queen?.setPosition(NIGHT_QUEEN_X - 9, this.o.floor - 20).setSize(18, 20);
    // While the kitchen is out of the player's hands, a press goes to whatever it did before he sat here.
    for (const z of this.zones) if (z.input) z.input.enabled = live;
  }

  private petQueen(): void {
    if (this.queenHappy < HAPPY_SEC - 1.1) audio.purr('queen');
    this.queenHappy = HAPPY_SEC;
    this.play.puff(2, NIGHT_QUEEN_X, this.o.floor - 21);
  }

  private paint(g: Pen): void {
    const { t, o } = this;
    if (o.queen) {
      const { dot } = this.play.chase, toward = dot ?? this.play.chase.x, happy = this.queenHappy > 0;
      const look = dot === null && !this.play.chase.busy ? 0 : toward < NIGHT_QUEEN_X ? -1 : 1, blink = (t + 2.3) % 5.7 < 0.14;
      drawCat(g, QUEEN, { ...idle(t + 1.7), eyes: happy ? 'happy' : blink ? 'shut' : dot === null ? 'open' : 'wide', look, blush: happy }, NIGHT_QUEEN_X, o.floor);
    }
    this.play.draw(g);
  }

  private draw(): void {
    this.g.clear();
    if (!this.in3d) this.paint(this.g);
    this.over.clear();
    for (const p of this.paws) paintPaw(this.over, p.x + Math.sin(p.age * 4) * 1.5, p.y, Math.min(1, (PAW_SEC - p.age) * 2));
    for (const { guest: s } of this.admirers) {
      if (!s.visible) continue;
      // Over the drawn mouth, two rows up from the chin.
      const x = s.x, y = s.y - 22, a = s.alpha;
      this.over.fillStyle(0x8a3a3a, a).fillRect(x - 4, y - 1, 1, 1).fillRect(x + 3, y - 1, 1, 1).fillRect(x - 3, y, 6, 1).fillRect(x - 2, y + 1, 4, 1);
      this.over.fillStyle(0xf08a80, a * 0.7).fillRect(x - 7, y - 2, 2, 2).fillRect(x + 5, y - 2, 2, 2);
    }
  }
}
