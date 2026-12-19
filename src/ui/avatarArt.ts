// LOCKED API (owner: Avatar agent). Player avatar art: 24x32 px frames generated at runtime from
// AvatarSettings, with idle (breathing bob + occasional blink), walk and sit animations.
// STUB: replace the internals; keep every exported name and signature.
import Phaser from 'phaser';
import { AVATAR_SIZE, CLOTH_COLORS, HAIR_COLORS, SKIN_TONES } from '../config/avatarData';
import { state, type AvatarSettings } from '../state/GameState';

export type AvatarAnim = 'idle' | 'walk' | 'sit';

export interface AvatarKeys { texture: string; idle: string; walk: string; sit: string; }

/** Stable id for a look, used in texture/animation keys. */
export function avatarId(a: AvatarSettings): string {
  return `${a.body[0]}${a.hair}-${a.hairColor}-${a.skin}-${a.outfit}-${a.top}-${a.bottom}`;
}

/**
 * Build (once per look) the spritesheet texture and its animations. Frames are AVATAR_SIZE.
 * 'sit' frames show the avatar seated (for boats); 'walk' faces right.
 */
export function ensureAvatar(scene: Phaser.Scene, a: AvatarSettings = state.avatar): AvatarKeys {
  const id = avatarId(a);
  const keys: AvatarKeys = { texture: `avatar-${id}`, idle: `avatar-${id}-idle`, walk: `avatar-${id}-walk`, sit: `avatar-${id}-sit` };
  if (scene.textures.exists(keys.texture)) return keys;
  const { w, h } = AVATAR_SIZE;
  const frames = 4;
  const tex = scene.textures.createCanvas(keys.texture, w * frames, h)!;
  const ctx = tex.getContext();
  const hex = (c: number) => `#${c.toString(16).padStart(6, '0')}`;
  for (let f = 0; f < frames; f++) {
    const ox = f * w;
    ctx.fillStyle = hex(SKIN_TONES[a.skin].color); ctx.fillRect(ox + 8, 4, 8, 8);
    ctx.fillStyle = hex(HAIR_COLORS[a.hairColor].color); ctx.fillRect(ox + 7, 2, 10, 4);
    ctx.fillStyle = hex(CLOTH_COLORS[a.top].color); ctx.fillRect(ox + 6, 12, 12, 10);
    ctx.fillStyle = hex(CLOTH_COLORS[a.bottom].color); ctx.fillRect(ox + 7, 22, 10, f === 3 ? 4 : 10);
  }
  for (let f = 0; f < frames; f++) tex.add(f, 0, f * w, 0, w, h);
  tex.refresh();
  const mk = (key: string, fr: number[], rate: number) => {
    if (!scene.anims.exists(key)) scene.anims.create({ key, frames: fr.map((frame) => ({ key: keys.texture, frame })), frameRate: rate, repeat: -1 });
  };
  mk(keys.idle, [0, 1], 2);
  mk(keys.walk, [1, 2], 6);
  mk(keys.sit, [3], 1);
  return keys;
}

/** Avatar sprite, origin bottom-center (feet on y), playing the given animation (default idle). */
export function makeAvatar(scene: Phaser.Scene, x: number, y: number,
  opts: { settings?: AvatarSettings; scale?: number; anim?: AvatarAnim; flipX?: boolean } = {}): Phaser.GameObjects.Sprite {
  const keys = ensureAvatar(scene, opts.settings ?? state.avatar);
  const s = scene.add.sprite(Math.round(x), Math.round(y), keys.texture, 0).setOrigin(0.5, 1).setScale(opts.scale ?? 1);
  if (opts.flipX) s.setFlipX(true);
  playAvatar(s, opts.anim ?? 'idle', opts.settings);
  return s;
}

/** Switch an avatar sprite made by makeAvatar to another animation. */
export function playAvatar(sprite: Phaser.GameObjects.Sprite, anim: AvatarAnim, settings: AvatarSettings = state.avatar): void {
  const keys = ensureAvatar(sprite.scene, settings);
  sprite.play(keys[anim], true);
}
