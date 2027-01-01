// The player's fisher as sprites: a sheet per saved look, painted by ui/people.
import type Phaser from 'phaser';
import { state, type AvatarSettings } from '../state/GameState';
import { RENDER_ZOOM } from '../config/gameConfig';
import { personOf } from './people/person';
import { addPerson, ensurePerson, ensureStill, type PersonKeys } from './people/sprites';

export type AvatarAnim = 'idle' | 'walk' | 'sit';

/** Stable id for a look, used in texture/animation keys. */
export function avatarId(a: AvatarSettings): string {
  return `${a.body[0]}${a.hair}-${a.hairColor}-${a.skin}-${a.outfit}-${a.top}-${a.bottom}`;
}
/** Shown at twice its size or more, a figure is painted that much finer. */
const densityAt = (scale: number): number => (scale >= 2 ? RENDER_ZOOM * 2 : RENDER_ZOOM);
const keyOf = (a: AvatarSettings, density: number): string => `avatar-${avatarId(a)}${density > RENDER_ZOOM ? '-large' : ''}`;

/** Build (once per look) the sheet and its animations: 'sit' is for boats, 'walk' faces right. */
export const ensureAvatar = (scene: Phaser.Scene, a: AvatarSettings = state.avatar, density = RENDER_ZOOM): PersonKeys => ensurePerson(scene, keyOf(a, density), personOf(a), density);

/** The Hair tab's picture: as wide as the biggest hair, painted for twice its size. */
export const HEAD_FRAME = { x: 0, y: 0, w: 24, h: 23 };
/** A still of a look from head to toe, or only its head. */
export const avatarStill = (scene: Phaser.Scene, a: AvatarSettings, head = false): string => ensureStill(scene, `avatar-${avatarId(a)}-${head ? 'head' : 'still'}`, personOf(a), undefined, head ? HEAD_FRAME : undefined, head ? RENDER_ZOOM * 2 : RENDER_ZOOM);

/** Avatar sprite, origin bottom-center (feet on y), playing the given animation (default idle). Large ones only stand. With `oneArm`, the scene draws the other one. */
export function makeAvatar(scene: Phaser.Scene, x: number, y: number,
  opts: { settings?: AvatarSettings; scale?: number; anim?: AvatarAnim; flipX?: boolean; oneArm?: boolean } = {}): Phaser.GameObjects.Sprite {
  const a = opts.settings ?? state.avatar, density = densityAt(opts.scale ?? 1);
  return addPerson(scene, x, y, keyOf(a, density) + (opts.oneArm ? '-cast' : ''), personOf(a), { ...opts, density });
}

/** Switch an avatar sprite made by makeAvatar to another animation. */
export function playAvatar(sprite: Phaser.GameObjects.Sprite, anim: AvatarAnim, settings: AvatarSettings = state.avatar): void {
  sprite.play(ensureAvatar(sprite.scene, settings, densityAt(sprite.scaleX))[anim], true);
}
