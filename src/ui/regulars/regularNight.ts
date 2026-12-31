// A regular's night at any of the three locations: what they say, their extra tips, the guitar, and your wall with its
// reader. The rules are in systems/Regulars.ts; the scene says when a guest sits down and when a plate lands.
import type Phaser from 'phaser';
import { fishTexture } from '../../config/fishData';
import { REGULAR_VISITS, regularById, type RegularId, type WallItem } from '../../config/regularsData';
import { REGULAR_WORDS } from '../../config/regularsText';
import { state } from '../../state/GameState';
import { audio } from '../../systems/AudioManager';
import { trendingTonight } from '../../systems/Gazette';
import type { Award } from '../../systems/JournalSystem';
import { arrivalLine, rankAward, rankName, rankOf, wallOf, type Visit } from '../../systems/Regulars';
import { RegularBubble, WallNews, WallReader, type WallCard } from '../dom/regularsUi';
import { mountSceneUi } from '../dom/UiOverlay';
import { besideBubble, type Seat } from './bubbleSpot';
import { keepsakeCanvas, polaroidCanvas, portraitCanvas, regularTexture } from './regularArt';
import { WALL_AT, wallItemAt, wallTexture, type WallPlace } from './wallArt';

const WALL_DEPTH: Record<WallPlace, number> = { grill: -10, truck: 4.5, sushi: 4.5 };
/** A second flat tip waits this long, so the first can be read. */
const TIP_GAP_MS = 1250;
/** Ha-neul's tune: string pitches in Hz, one note a beat, 0 for a rest. */
const TUNE = [196, 293.7, 392, 493.9, 392, 293.7, 164.8, 246.9, 329.6, 392, 329.6, 246.9, 130.8, 261.6, 329.6, 392, 329.6, 261.6, 146.8, 293.7, 370, 440, 370, 0];
const BEAT_MS = 330;

/** The wall as 2D scenery. The grill's board always hangs; the others show once there is something on them. */
export class WallView {
  private readonly img: Phaser.GameObjects.Image;

  constructor(private readonly scene: Phaser.Scene, private readonly place: WallPlace) {
    this.img = scene.add.image(WALL_AT[place].x, WALL_AT[place].y, '__DEFAULT').setOrigin(0).setDepth(WALL_DEPTH[place]);
    this.refresh();
  }

  refresh(): void {
    const items = wallOf(state), bare = !items.length && this.place !== 'grill';
    if (!bare) this.img.setTexture(wallTexture(this.scene, this.place, items));
    this.img.setVisible(!bare);
  }
}

/** The texture for the guest at a seat: the regular themself, or an everyday guest. */
export const guestTexture = (scene: Phaser.Scene, regular: RegularId | undefined, everyday: string): string => (regular ? regularTexture(scene, regular) : everyday);

function faceTexture(scene: Phaser.Scene, id: RegularId): string {
  const key = `regular-face-${id}`;
  if (!scene.textures.exists(key)) scene.textures.addCanvas(key, portraitCanvas(id));
  return key;
}

function cardFor({ id, kind }: WallItem): WallCard {
  const { name, who } = regularById(id), w = REGULAR_WORDS[id];
  if (kind === 'note') return { kind, name, who, image: portraitCanvas(id).toDataURL(), title: `A note from ${name}`, text: w.note };
  if (kind === 'polaroid') return { kind, name, who, image: polaroidCanvas(id).toDataURL(), title: w.photo, text: w.story.text };
  return { kind, name, who, image: keepsakeCanvas(id).toDataURL(), title: w.keepsake.name, text: w.keepsake.text };
}

export interface RegularHost {
  /** The player's hands are free to read the wall. */
  free(): boolean;
  opened(): void;
  closed(): void;
  /** Something new hangs on the wall. */
  hung(): void;
  popTip(tip: number, key: string): void;
}

export class RegularNight {
  private readonly bubble: RegularBubble;
  private readonly news: WallNews;
  private readonly reader: WallReader;
  private guitar: Phaser.Time.TimerEvent | null = null;

  constructor(private readonly scene: Phaser.Scene, private readonly place: WallPlace, private readonly wall: WallView, private readonly host: RegularHost) {
    const layer = mountSceneUi(scene, 'ember', 'regulars-ui');
    this.bubble = new RegularBubble(layer);
    this.news = new WallNews(layer, place);
    this.reader = new WallReader(layer, host);
    const { x, y, w, h } = WALL_AT[place];
    scene.add.zone(x + w / 2, y + h / 2, w, h).setInteractive({ useHandCursor: true }).on('pointerdown', (_: Phaser.Input.Pointer, atX: number, atY: number) => this.read(atX, atY));
    scene.events.once('shutdown', () => { this.bubble.hide(); this.news.hide(); });
  }

  /** The reader is up, and the kitchen waits. */
  get reading(): boolean { return this.reader.open; }

  /** Opens the item at a point on the wall, or the first one. */
  private read(x?: number, y?: number): void {
    if (this.reading || !this.host.free()) return;
    const items = wallOf(state);
    audio.click();
    this.reader.show(items.map(cardFor), x === undefined || y === undefined ? 0 : wallItemAt(this.place, items, x, y));
  }

  /** Takes a KeyboardEvent.code. True when the kitchen should ignore it. */
  key(code: string): boolean {
    if (!this.reading) { if (code === 'KeyN') this.read(); return code === 'KeyN'; }
    // The scene's onKey() stops Space, so a focused button is pressed here.
    if (code === 'Space') (document.activeElement as HTMLElement | null)?.click();
    else this.reader.key(code);
    return true;
  }

  private say(seat: number, id: RegularId, text: string, ms?: number): void {
    this.bubble.say({
      seat: seat as Seat, name: regularById(id).name, portrait: portraitCanvas(id).toDataURL(), text, rank: rankName(rankOf(state.regulars[id]?.points ?? 0)), ms,
    });
  }

  arrived(seat: number, id: RegularId | undefined): void {
    if (id) this.say(seat, id, arrivalLine(state, id));
  }

  /** Where a tip `w` wide pops up for a guest at `x`: beside the speech bubble, never under it. */
  tipX(x: number, w: number): number { return besideBubble(this.bubble.seat, x, w); }

  /** The plate has landed. With `wait`, a tip the scene shows itself goes first. Returns the toast for a new rank. */
  served(seat: number, plate: { trending: number; regular: number; visit: (Visit & { says: string }) | null }, wait = false): Award[] {
    const { visit } = plate, tips: [number, string][] = [];
    if (plate.trending > 0) tips.push([plate.trending, fishTexture(trendingTonight(state)!)]);
    if (visit && plate.regular > 0) tips.push([plate.regular, faceTexture(this.scene, visit.id)]);
    tips.forEach(([tip, key], i) => this.scene.time.delayedCall((i + (wait ? 1 : 0)) * TIP_GAP_MS, () => this.host.popTip(tip, key)));
    if (!visit) return [];
    this.say(seat, visit.id, visit.says, 4500);
    if (visit.id === REGULAR_VISITS.lastGuest) this.play();
    if (visit.hung.length) {
      this.wall.refresh();
      this.host.hung();
      this.scene.time.delayedCall((tips.length + (wait ? 1 : 0)) * TIP_GAP_MS, () => this.news.show('Something new hangs on your wall. Press N to read it.'));
    }
    return rankAward(visit);
  }

  /** A soft guitar under the night's music until closing. */
  private play(): void {
    let beat = 0;
    this.guitar ??= this.scene.time.addEvent({ delay: BEAT_MS, loop: true, callback: () => { const hz = TUNE[beat++ % TUNE.length]; if (hz) audio.pluck(hz); } });
  }

  close(): void { this.reader.close(); this.bubble.hide(); this.news.hide(); this.guitar?.remove(); }
}
