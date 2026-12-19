// LOCKED API (owner: Avatar agent). Player avatar art: 24x32 px frames generated at runtime from
// AvatarSettings, with idle (breathing bob + occasional blink), walk and sit animations.
import Phaser from 'phaser';
import { AVATAR_SIZE } from '../config/avatarData';
import { state, type AvatarSettings } from '../state/GameState';
import { renderFrame, type FramePose } from './avatar/render';

export type AvatarAnim = 'idle' | 'walk' | 'sit';

export interface AvatarKeys { texture: string; idle: string; walk: string; sit: string; }

/** Stable id for a look, used in texture/animation keys. */
export function avatarId(a: AvatarSettings): string {
  return `${a.body[0]}${a.hair}-${a.hairColor}-${a.skin}-${a.outfit}-${a.top}-${a.bottom}`;
}

// Sheet layout, one AVATAR_SIZE frame each.
const POSES: FramePose[] = [
  { legs: 'stand', bob: 0, blink: false, look: 0, swing: 0 }, // 0 idle up
  { legs: 'stand', bob: 1, blink: false, look: 0, swing: 0 }, // 1 idle down (breath out)
  { legs: 'stand', bob: 0, blink: true, look: 0, swing: 0 }, // 2 idle blink
  { legs: 'stepL', bob: 1, blink: false, look: 1, swing: 1 }, // 3 walk: left foot lifted
  { legs: 'stand', bob: 0, blink: false, look: 1, swing: 0 }, // 4 walk: passing
  { legs: 'stepR', bob: 1, blink: false, look: 1, swing: -1 }, // 5 walk: right foot lifted
  { legs: 'stand', bob: 0, blink: false, look: 1, swing: 0 }, // 6 walk: passing
  { legs: 'sit', bob: 0, blink: false, look: 0, swing: 0 }, // 7 sit up
  { legs: 'sit', bob: 1, blink: false, look: 0, swing: 0 }, // 8 sit down
  { legs: 'sit', bob: 0, blink: true, look: 0, swing: 0 }, // 9 sit blink
];

// A slow breath with one quick blink roughly every 3 seconds. [frame offset, ms]
const BREATH: [number, number][] = [[0, 520], [1, 520], [0, 520], [1, 520], [0, 380], [2, 130], [0, 90], [1, 520]];

/**
 * Build (once per look) the spritesheet texture and its animations. Frames are AVATAR_SIZE.
 * 'sit' frames show the avatar seated (for boats); 'walk' faces right.
 */
export function ensureAvatar(scene: Phaser.Scene, a: AvatarSettings = state.avatar): AvatarKeys {
  const id = avatarId(a);
  const keys: AvatarKeys = { texture: `avatar-${id}`, idle: `avatar-${id}-idle`, walk: `avatar-${id}-walk`, sit: `avatar-${id}-sit` };
  const { w, h } = AVATAR_SIZE;
  if (!scene.textures.exists(keys.texture)) {
    const tex = scene.textures.createCanvas(keys.texture, w * POSES.length, h)!;
    const ctx = tex.getContext();
    POSES.forEach((pose, f) => {
      const img = ctx.createImageData(w, h);
      img.data.set(renderFrame(a, pose));
      ctx.putImageData(img, f * w, 0);
      tex.add(f, 0, f * w, 0, w, h);
    });
    tex.refresh();
  }
  // Animations are global, so they survive scene changes; durations are exact (msPerFrame 0).
  const mk = (key: string, fr: [number, number][], repeat = -1) => {
    if (scene.anims.exists(key)) return;
    scene.anims.create({ key, frames: fr.map(([frame, duration]) => ({ key: keys.texture, frame, duration })), frameRate: 1000, repeat });
  };
  mk(keys.idle, BREATH);
  mk(keys.walk, [[3, 130], [4, 130], [5, 130], [6, 130]]);
  mk(keys.sit, BREATH.map(([f, d]) => [f + 7, d]));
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
