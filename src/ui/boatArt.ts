// Detailed boats with paint, decals, hand-painted hulls, a flag, rival stickers, wave bob and an animated foam waterline.
// Pixel painting lives in ./boat/ (models, decals, shading, the flag).
import Phaser from 'phaser';
import { DECAL_COLORS, FIRST_DECAL_LEVEL, HULL_PIC, PAINTS } from '../config/boatCosmeticsData';
import { state, type BoatCosmetics, type GameState } from '../state/GameState';
import { pictureKey, unpackPixels, type PaintPixels } from '../systems/BoatPaint';
import { addHiResTexture } from './hires';
import { stickerColors } from './stickers';
import { type BoatLayers, BOAT_MODELS, hullTones, hullUnder, paintBoat, waterlineSpan } from './boat/boatModels';
import { flagCanvases, FLAG_DENSITY, FLAG_FPS, FLAG_FRAMES, flagKey, flagOf, FLAG_SHEET, FLAG_STILL } from './boat/flagArt';

export interface BoatLook {
  level: number; // 1-6 (BOATS index + 1)
  cosmetics: BoatCosmetics;
  stickers: number[]; // RIVALS indices to show on the cooler
  /** Hand-painted pictures as the save keeps them (systems/BoatPaint.ts), or null for bare. */
  hullArt: string | null;
  flag: string | null;
  /** A gilded rail, whatever is painted below it. */
  trim?: boolean;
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

const clampLevel = (level: number) => Phaser.Math.Clamp(Math.round(level) || 1, 1, BOAT_MODELS.length);

/** A save's boat at a level, wearing everything its owner gave it. */
export function boatLookOf(s: Pick<GameState, 'boatLevel' | 'boatCosmetics' | 'rivalsPassed' | 'boatArt' | 'flag' | 'keepsakes'>, level = s.boatLevel): BoatLook {
  return { level, cosmetics: s.boatCosmetics, stickers: [...s.rivalsPassed], hullArt: s.boatArt[level] ?? null, flag: s.flag, trim: s.keepsakes.trim };
}
/** The look of the player's current boat, from state. */
export const currentBoatLook = (): BoatLook => boatLookOf(state);

/** Hull size in px for a boat level: 50x20 (raft) growing to 96x36 (level 6). */
export function boatDims(level: number): { w: number; h: number } {
  const m = BOAT_MODELS[clampLevel(level) - 1];
  return { w: m.w, h: m.h };
}

export function boatAnchors(level: number): BoatAnchors {
  const m = BOAT_MODELS[clampLevel(level) - 1];
  const cp = (p: Point) => ({ x: p.x, y: p.y });
  return { seat: cp(m.seat), rodBase: cp(m.rodBase), rodTip: cp(m.rodTip), cooler: cp(m.cooler), landing: cp(m.landing) };
}

/** The coat on a hull: that boat's paint if one is set, else its factory finish. Rails wear it whatever is painted below. */
export function hullColorOf(look: BoatLook): number {
  const level = clampLevel(look.level);
  const p = look.cosmetics.paints?.[level] ?? -1;
  return p >= 0 && p < PAINTS.length ? PAINTS[p].hull : BOAT_MODELS[level - 1].factoryHull;
}

/** A boat level's free factory hull color. */
export const factoryHullOf = (level: number): number => BOAT_MODELS[clampLevel(level) - 1].factoryHull;

function decalOf(look: BoatLook): [number, number] | null {
  const level = clampLevel(look.level);
  const d = look.cosmetics.decals?.[level];
  if (level < FIRST_DECAL_LEVEL || !d || d.active < 0) return null;
  return [d.active, DECAL_COLORS[d.color]?.color ?? DECAL_COLORS[0].color];
}

const stickersOf = (look: BoatLook): number[] => [...new Set(look.stickers)].filter((r) => r >= 0).sort((a, b) => a - b).slice(0, 4);

/** The color that covers most of the hull's side: the coat, unless paint has taken it over. */
export function hullSideOf(look: BoatLook): number {
  const coat = hullColorOf(look), px = unpackPixels(look.hullArt, HULL_PIC), many = new Map<number, number>();
  hullTones(clampLevel(look.level)).forEach((tone, i) => { if (tone) { const c = px && px[i] >= 0 ? px[i] : coat; many.set(c, (many.get(c) ?? 0) + 1); } });
  return [...many].reduce((a, b) => (b[1] > a[1] ? b : a))[0];
}

/** What shows on the hull's side where nobody has painted it. */
export const underPaint = (look: BoatLook): PaintPixels => hullUnder(clampLevel(look.level), hullColorOf(look), decalOf(look));

/** The painted pixel layers of a look (coat, decal, hull art, stickers), without any texture. */
export function boatLayers(look: BoatLook, art: PaintPixels | null = unpackPixels(look.hullArt, HULL_PIC)): BoatLayers {
  return paintBoat(clampLevel(look.level), hullColorOf(look), decalOf(look), stickersOf(look).map(stickerColors), art, look.trim);
}

/** The texture for each frame of a waving flag, painted once for each flag. */
function ensureFlagTextures(scene: Phaser.Scene, flag: string | null): string[] {
  const key = flagKey(flag), art = flagOf(flag);
  if (!key || !art) return [];
  const keys = Array.from({ length: FLAG_FRAMES }, (_, i) => `${key}-${i}`);
  if (!scene.textures.exists(keys[0])) flagCanvases(art).forEach((c, i) => addHiResTexture(scene, keys[i], c, FLAG_DENSITY));
  return keys;
}

/** Build (or reuse) the back/front textures for a look. */
function ensureBoatTextures(scene: Phaser.Scene, look: BoatLook): { back: string; front: string } {
  const level = clampLevel(look.level);
  const hull = hullColorOf(look);
  const decal = decalOf(look);
  const stickers = stickersOf(look);
  const id = `boat2-${level}-${hull.toString(16)}-${decal ? decal.join('.') : 'x'}-${stickers.join('') || 'x'}-${pictureKey(look.hullArt)}${look.trim ? '-trim' : ''}`;
  const keys = { back: `${id}-back`, front: `${id}-front` };
  if (scene.textures.exists(keys.front)) return keys;
  const layers = boatLayers(look);
  for (const [key, grid] of [[keys.back, layers.back], [keys.front, layers.front]] as const) {
    const tex = scene.textures.createCanvas(key, grid.w, grid.h)!;
    grid.paint(tex.getContext(), 2);
    tex.refresh();
  }
  return keys;
}

/** Blank color per rod level (1 = Stick & String's driftwood brown). */
export const ROD_COLORS = [0x8a6a3a, 0xc8a060, 0xe8e0c8, 0x4a4352, 0x2c3a6a, 0xd4a83a];

/** Stick & String, the Lv.1 rod: a crooked branch with a knotted string at the tip (no reel). */
export function paintStick(g: Phaser.GameObjects.Graphics, b: Point, tip: Point): void {
  const n = Math.max(Math.abs(tip.x - b.x), Math.abs(tip.y - b.y));
  for (let i = 0; i <= n; i++) {
    const s = i / n;
    const x = Math.round(b.x + (tip.x - b.x) * s);
    const y = Math.round(b.y + (tip.y - b.y) * s + Math.sin(s * Math.PI * 2) * 1.4 + (s > 0.4 && s < 0.85 ? 1 : 0)); // crooked, but ends on the tip
    g.fillStyle(i % 6 === 2 ? 0x5e4426 : i % 3 === 0 ? 0xa07c4a : 0x8a6a3a, 1).fillRect(x, y, 1, 1);
    if (i < n * 0.35) g.fillStyle(0x6e5232, 1).fillRect(x, y + 1, 1, 1);
    if (i === Math.round(n * 0.45)) g.fillStyle(0x8a6a3a, 1).fillRect(x, y - 2, 1, 2); // side twig
  }
  g.fillStyle(0xe8e0c8, 1).fillRect(tip.x - 1, tip.y, 2, 1); // knot of string at the tip
}

/**
 * A boat sitting on the water. Origin = hull center at the waterline. It bobs on its own (call
 * setBobbing(false) to freeze it), draws an animated foam line, and can carry the avatar.
 *
 * Layers inside the bobbing rig: back (cabin, coolers, motor) -> rider -> front (hull side, decal)
 * -> deck lights -> rod. The flag goes behind the back layer on a cabin, and in front of it at a stern. The foam line sits outside the rig so it stays on the water.
 */
export class BoatView extends Phaser.GameObjects.Container {
  look: BoatLook;
  /** Bobbing sub-container; children of the boat that should ride the waves go in here. */
  readonly rig: Phaser.GameObjects.Container;
  private flagImg: Phaser.GameObjects.Image;
  private flagKeys: string[] = [];
  private still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  private backImg: Phaser.GameObjects.Image;
  private frontImg: Phaser.GameObjects.Image;
  private lightsGfx: Phaser.GameObjects.Graphics;
  private rodGfx: Phaser.GameObjects.Graphics;
  private foam: Phaser.GameObjects.Graphics;
  private rider: Phaser.GameObjects.Sprite | null = null;
  private bobbing = true;
  private rodVisible = true;
  private t = Math.random() * 10;
  private foamStep = -1;
  private span: [number, number] = [0, 0];

  constructor(scene: Phaser.Scene, x: number, y: number, look: BoatLook = currentBoatLook()) {
    super(scene, x, y);
    this.look = look;
    this.rig = scene.add.container(0, 0);
    this.flagImg = scene.add.image(0, 0, '__DEFAULT').setOrigin(FLAG_SHEET.pole / FLAG_SHEET.w, 1);
    this.backImg = scene.add.image(0, 0, '__DEFAULT').setOrigin(0);
    this.frontImg = scene.add.image(0, 0, '__DEFAULT').setOrigin(0);
    this.lightsGfx = scene.add.graphics();
    this.rodGfx = scene.add.graphics();
    this.foam = scene.add.graphics();
    this.rig.add([this.flagImg, this.backImg, this.frontImg, this.lightsGfx, this.rodGfx]);
    this.add([this.rig, this.foam]);
    scene.add.existing(this);
    this.redraw();
    const tick = (_t: number, dms: number) => this.tick(Math.min(dms, 100) / 1000);
    scene.events.on(Phaser.Scenes.Events.UPDATE, tick);
    this.once(Phaser.GameObjects.Events.DESTROY, () => scene.events.off(Phaser.Scenes.Events.UPDATE, tick));
  }

  get anchors(): BoatAnchors { return boatAnchors(this.look.level); }

  /** Current wave-bob offset in px (the rig's y). Add it to anchors for exact world positions. */
  get bobY(): number { return this.rig.y; }

  setLook(look: BoatLook): this { this.look = look; this.redraw(); return this; }

  setBobbing(on: boolean): this { this.bobbing = on; if (!on) this.rig.y = 0; return this; }

  /** Show or hide the fishing rod (shown by default). */
  setRodVisible(on: boolean): this { this.rodVisible = on; this.rodGfx.setVisible(on); return this; }

  /** Seat an avatar sprite (origin bottom-center) on the boat so it bobs with it. */
  attachRider(sprite: Phaser.GameObjects.Sprite): this {
    if (this.rider && this.rider !== sprite) this.rig.remove(this.rider);
    const a = this.anchors.seat;
    sprite.setPosition(a.x, a.y);
    if (sprite.parentContainer && sprite.parentContainer !== this.rig) sprite.parentContainer.remove(sprite);
    if (sprite.parentContainer !== this.rig) this.rig.addAt(sprite, this.rig.getIndex(this.frontImg));
    this.rider = sprite;
    return this;
  }

  private tick(dt: number): void {
    this.t += dt;
    if (this.bobbing) this.rig.y = Math.round(Math.sin(this.t * 1.9) * 1.1 + Math.sin(this.t * 0.7) * 0.4);
    const step = Math.floor(this.t * 10);
    if (step !== this.foamStep) { this.foamStep = step; this.drawFoam(); this.drawLights(); }
    if (this.flagKeys.length && !this.still) this.flagImg.setTexture(this.flagKeys[Math.floor(this.t * FLAG_FPS) % FLAG_FRAMES]);
  }

  private drawFoam(): void {
    const g = this.foam;
    const [a, b] = this.span;
    const ph = this.foamStep;
    g.clear();
    for (let x = a; x <= b; x++) {
      const k = (((x + ph) % 7) + 7) % 7;
      if (k === 1 || k === 2 || k === 4) g.fillStyle(0xffffff, 1).fillRect(x, 0, 1, 1);
      else if (k === 5) g.fillStyle(0xbfeee8, 0.8).fillRect(x, 0, 1, 1);
      if (k === 3) g.fillStyle(0xbfeee8, 0.7).fillRect(x, 1, 1, 1);
    }
    // Bow spray flickers; a short wake trails off the stern.
    const flick = ph % 4;
    g.fillStyle(0xffffff, 1).fillRect(b + 1, flick < 2 ? -1 : 0, 1, 1);
    if (flick === 1 || flick === 2) g.fillRect(b + 2, 0, 1, 1);
    for (let i = 0; i < 4; i++) {
      const x = a - 2 - ((i * 4 + ph) % 14);
      g.fillStyle(0xeaf4ef, 0.9 - ((a - x) / 16) * 0.8).fillRect(x, (i % 2), i % 2 ? 1 : 2, 1);
    }
  }

  private drawLights(): void {
    const g = this.lightsGfx;
    g.clear();
    BOAT_MODELS[clampLevel(this.look.level) - 1].lights.forEach((l, i) => {
      const pulse = 0.5 + 0.5 * Math.sin(this.t * 2.2 + i * 1.7);
      g.fillStyle(l.color, 0.18 + 0.22 * pulse).fillRect(l.x - 1, l.y - 1, 3, 3);
      g.fillStyle(l.color, 1).fillRect(l.x, l.y, 1, 1);
    });
  }

  private drawRod(): void {
    const g = this.rodGfx;
    const { rodBase: b, rodTip: tip } = this.anchors;
    const col = ROD_COLORS[Phaser.Math.Clamp(state.rodLevel, 1, ROD_COLORS.length) - 1];
    g.clear();
    const n = Math.max(Math.abs(tip.x - b.x), Math.abs(tip.y - b.y));
    if (state.rodLevel <= 1) { paintStick(g, b, tip); g.setVisible(this.rodVisible); return; }
    for (let i = 0; i <= n; i++) {
      const s = i / n;
      const x = Math.round(b.x + (tip.x - b.x) * s);
      const y = Math.round(b.y + (tip.y - b.y) * s + Math.sin(s * Math.PI) * 2 * s); // a little flex near the tip
      g.fillStyle(i < 4 ? 0xb07a4a : i === n ? 0xeaf4ef : col, 1).fillRect(x, y, 1, 1);
      if (i < 3) g.fillStyle(0x141020, 1).fillRect(x - 1, y + 1, 1, 1); // butt cap shadow
    }
    // Reel
    g.fillStyle(0x141020, 1).fillRect(b.x + 2, b.y + 1, 3, 2);
    g.fillStyle(0xd8dce0, 1).fillRect(b.x + 3, b.y + 1, 1, 1);
    g.setVisible(this.rodVisible);
  }

  private redraw(): void {
    const level = clampLevel(this.look.level);
    const m = BOAT_MODELS[level - 1];
    const keys = ensureBoatTextures(this.scene, this.look);
    const ox = -m.w / 2, oy = -(m.h - m.below);
    this.backImg.setTexture(keys.back).setPosition(ox, oy);
    this.frontImg.setTexture(keys.front).setPosition(ox, oy);
    this.flagKeys = ensureFlagTextures(this.scene, this.look.flag);
    if (this.flagKeys.length) this.flagImg.setTexture(this.flagKeys[FLAG_STILL]).setPosition(m.flagPost.x, m.flagPost.y);
    this.flagImg.setVisible(this.flagKeys.length > 0);
    if (m.flagPost.roof) this.rig.sendToBack(this.flagImg); else this.rig.moveAbove(this.flagImg, this.backImg);
    this.span = waterlineSpan(level);
    if (this.rider) this.rider.setPosition(m.seat.x, m.seat.y);
    this.drawRod();
    this.foamStep = -1;
    this.drawFoam();
    this.drawLights();
  }
}
