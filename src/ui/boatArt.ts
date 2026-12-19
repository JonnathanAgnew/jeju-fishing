// LOCKED API (owner: Boat agent). Detailed boats with paint, decals, rival stickers, wave bob and
// animated foam waterline. STUB: replace the internals; keep every exported name and signature.
import Phaser from 'phaser';
import { FACTORY_KAYAK_HULL, PAINTS } from '../config/boatCosmeticsData';
import { state, type BoatCosmetics } from '../state/GameState';
import { stickerTexture } from './stickers';

export interface BoatLook {
  level: number; // 1-5 (BOATS index + 1)
  cosmetics: BoatCosmetics;
  stickers: number[]; // RIVALS indices to show on the cooler
}

export interface Point { x: number; y: number; }

/** Anchors are relative to the BoatView origin: horizontal center of the hull at the waterline (y = 0, up is negative). */
export interface BoatAnchors {
  seat: Point; // where the avatar's feet go (use makeAvatar(..., { anim: 'sit' }))
  rodBase: Point; // where the rod leaves the boat
  rodTip: Point; // end of the rod; the fishing line hangs from here
  cooler: Point; // center of the cooler (stickers go here)
  landing: Point; // where a landed fish flies to
}

/** The look of the player's current boat, from state. */
export function currentBoatLook(): BoatLook {
  return { level: state.boatLevel, cosmetics: state.boatCosmetics, stickers: [...state.rivalsPassed] };
}

/** Hull size in px for a boat level: 56x22 (kayak) growing to 96x36 (level 5). */
export function boatDims(level: number): { w: number; h: number } {
  const sizes = [[56, 22], [68, 28], [76, 30], [86, 33], [96, 36]];
  const [w, h] = sizes[Phaser.Math.Clamp(level, 1, 5) - 1];
  return { w, h };
}

export function boatAnchors(level: number): BoatAnchors {
  const { w, h } = boatDims(level);
  return {
    seat: { x: -w * 0.18, y: -6 },
    rodBase: { x: -w * 0.05, y: -14 },
    rodTip: { x: w * 0.42, y: -h + 2 },
    cooler: { x: w * 0.22, y: -9 },
    landing: { x: w * 0.22, y: -12 },
  };
}

/**
 * A boat sitting on the water. Origin = hull center at the waterline. It bobs on its own (call
 * setBobbing(false) to freeze it), draws an animated foam line, and can carry the avatar.
 */
export class BoatView extends Phaser.GameObjects.Container {
  look: BoatLook;
  private hull: Phaser.GameObjects.Graphics;
  private rider: Phaser.GameObjects.GameObject | null = null;
  private bobbing = true;
  private t = 0;
  private readonly baseY: number;

  constructor(scene: Phaser.Scene, x: number, y: number, look: BoatLook = currentBoatLook()) {
    super(scene, x, y);
    this.baseY = y;
    this.look = look;
    this.hull = scene.add.graphics();
    this.add(this.hull);
    scene.add.existing(this);
    this.redraw();
    const tick = (_t: number, dms: number) => {
      this.t += dms / 1000;
      if (this.bobbing) this.y = this.baseY + Math.round(Math.sin(this.t * 2) * 1);
    };
    scene.events.on(Phaser.Scenes.Events.UPDATE, tick);
    this.once(Phaser.GameObjects.Events.DESTROY, () => scene.events.off(Phaser.Scenes.Events.UPDATE, tick));
  }

  get anchors(): BoatAnchors { return boatAnchors(this.look.level); }

  setLook(look: BoatLook): this { this.look = look; this.redraw(); return this; }

  setBobbing(on: boolean): this { this.bobbing = on; if (!on) this.y = this.baseY; return this; }

  /** Seat an avatar sprite (origin bottom-center) on the boat so it bobs with it. */
  attachRider(sprite: Phaser.GameObjects.Sprite): this {
    if (this.rider) this.remove(this.rider);
    const a = this.anchors.seat;
    sprite.setPosition(a.x, a.y);
    this.addAt(sprite, 0);
    this.rider = sprite;
    return this;
  }

  private redraw(): void {
    const g = this.hull;
    const { w, h } = boatDims(this.look.level);
    const c = this.look.cosmetics;
    const hullColor = this.look.level === 1 && c.paint >= 0 ? PAINTS[c.paint].hull : FACTORY_KAYAK_HULL;
    g.clear();
    g.fillStyle(0x141020).fillRect(-w / 2, -h / 2, w, h / 2 + 3);
    g.fillStyle(hullColor).fillRect(-w / 2 + 1, -h / 2 + 1, w - 2, h / 2 + 1);
    this.list.filter((o) => o.getData?.('sticker')).forEach((o) => o.destroy());
    const cool = this.anchors.cooler;
    this.look.stickers.forEach((r, i) => {
      const s = this.scene.add.image(cool.x - 6 + i * 5, cool.y, stickerTexture(this.scene, r)).setScale(0.5).setData('sticker', true);
      this.add(s);
    });
  }
}
