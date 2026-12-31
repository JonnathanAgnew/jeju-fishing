// A rival restaurant's boat on race days: its own hull and skipper on the far side, a name tag with the
// catch so far, its line dropping toward the fish it's after and a ring round that fish. Decoration only: the
// rules, including which fish it may take, are in systems/RivalBoat.ts.
import Phaser from 'phaser';
import { OCEAN } from '../../config/fishData';
import { GAME_WIDTH, GLASS } from '../../config/gameConfig';
import { RIVAL_RACE, type RivalBoatDef } from '../../config/rivalBoatData';
import type { AvatarSettings } from '../../state/GameState';
import { makeAvatar } from '../avatarArt';
import { BoatView } from '../boatArt';
import { asHud } from '../hud';
import { glassPill, money, text } from '../widgets';

/** Room kept free on the right for the HUD's depth finder (world px). */
const TAG_RIGHT_MARGIN = 36;

/** Each skipper's look, in race order. */
const SKIPPERS: AvatarSettings[] = [
  { body: 'male', hair: 3, hairColor: 1, skin: 2, outfit: 2, top: 3, bottom: 1 },
  { body: 'female', hair: 5, hairColor: 0, skin: 1, outfit: 1, top: 4, bottom: 2 },
  { body: 'male', hair: 6, hairColor: 2, skin: 3, outfit: 3, top: 1, bottom: 0 },
  { body: 'female', hair: 8, hairColor: 2, skin: 2, outfit: 4, top: 2, bottom: 3 },
];

export class RivalBoatView {
  readonly boat: BoatView;
  private readonly line: Phaser.GameObjects.Graphics;
  private readonly marker: Phaser.GameObjects.Graphics;
  private readonly tagBg: Phaser.GameObjects.Graphics;
  private readonly tagName: Phaser.GameObjects.Text;
  private readonly tagScore: Phaser.GameObjects.Text;
  private hookX: number;
  private hookY = OCEAN.surfaceY + 4;
  private t = 0;

  constructor(scene: Phaser.Scene, private readonly def: RivalBoatDef, race: number) {
    const { level, paint } = def.boat;
    // Mirrored, so it faces the player's boat from the far side.
    this.boat = new BoatView(scene, RIVAL_RACE.boatX, OCEAN.surfaceY, {
      level, cosmetics: { ownedPaints: [paint], paints: { [level]: paint }, decals: {} }, stickers: [], hullArt: null, flag: null,
    }).setDepth(20).setScale(-1, 1);
    this.boat.attachRider(makeAvatar(scene, 0, 0, { anim: 'sit', settings: SKIPPERS[race % SKIPPERS.length] }));
    this.hookX = this.tipX;
    this.line = scene.add.graphics().setDepth(19);
    this.marker = asHud(scene.add.graphics().setDepth(11));
    this.tagBg = scene.add.graphics().setDepth(25);
    this.tagName = text(scene, 0, 0, def.name, { color: def.color, bold: true, origin: [0.5, 0], shadow: false }).setDepth(25);
    this.tagScore = text(scene, 0, 0, '', { color: GLASS.inkSoft, origin: [0.5, 0], shadow: false, scale: 0.85 }).setDepth(25);
  }

  get tipX(): number { return this.boat.x - this.boat.anchors.rodTip.x; }
  get tipY(): number { return this.boat.y + this.boat.anchors.rodTip.y + this.boat.bobY; }
  /** Where a fish it lands flies to. */
  get landing(): { x: number; y: number } { return { x: this.boat.x - this.boat.anchors.landing.x, y: this.boat.y + this.boat.anchors.landing.y }; }

  /** Homeward bound: it turns about and sails off to the right, with its line in and its tag down. */
  leave(dt: number): void {
    if (!this.boat.visible) return;
    for (const o of [this.line, this.marker, this.tagBg, this.tagName, this.tagScore]) o.setVisible(false);
    this.boat.setScale(1, 1).setX(this.boat.x + RIVAL_RACE.homeSpeed * dt);
    if (this.boat.x > GAME_WIDTH + 80) this.boat.setVisible(false);
  }

  /** One frame: the hook follows the target fish (or rests under the boat), and the tag shows both catches. */
  update(dt: number, target: { x: number; y: number } | null, theirs: number, yours: number): void {
    this.t += dt;
    const wantX = target ? target.x : this.tipX;
    const wantY = target ? target.y - 4 : OCEAN.surfaceY + 10;
    const k = Math.min(1, dt * 1.6);
    this.hookX += (wantX - this.hookX) * k;
    this.hookY += (wantY - this.hookY) * k;

    this.line.clear().lineStyle(1, 0xf0e6d8, 0.65).lineBetween(this.tipX, this.tipY, Math.round(this.hookX), Math.round(this.hookY));
    this.line.fillStyle(0xd8dde4, 1).fillRect(Math.round(this.hookX) - 1, Math.round(this.hookY), 2, 3);

    this.marker.clear();
    if (target) {
      const r = 11 + Math.sin(this.t * 5) * 1.5;
      this.marker.lineStyle(1, this.def.color, 0.9).strokeCircle(Math.round(target.x), Math.round(target.y), r);
      for (let i = 0; i < 4; i++) {
        const a = this.t * 1.5 + (i * Math.PI) / 2;
        this.marker.fillStyle(this.def.color, 1).fillRect(Math.round(target.x + Math.cos(a) * (r + 3)) - 1, Math.round(target.y + Math.sin(a) * (r + 3)) - 1, 2, 2);
      }
    }

    this.tagScore.setText(`${money(theirs)} caught · yours ${money(yours)}`);
    // Just under the waterline, in the gap kept clear of fish (OCEAN.surfaceSpawnGap), and clear of the HUD's depth finder.
    const w = Math.max(this.tagName.width, this.tagScore.width) + 12;
    const cx = Phaser.Math.Clamp(this.boat.x, w / 2 + 2, GAME_WIDTH - TAG_RIGHT_MARGIN - w / 2);
    const top = OCEAN.surfaceY + 10;
    this.tagBg.clear();
    glassPill(this.tagBg, Math.round(cx - w / 2), top, Math.round(w), 22, { tone: 'night', shadow: false });
    this.tagName.setPosition(Math.round(cx), top + 3);
    this.tagScore.setPosition(Math.round(cx), top + 12);
  }
}
