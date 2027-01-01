// People on the beach: the player, seen from behind when walking up the sand, beachgoers in swimwear, sunbathers on their
// towels, and a small dog.
import type Phaser from 'phaser';
import { state } from '../../state/GameState';
import { ramp } from '../avatar/color';
import { avatarId } from '../avatarArt';
import { noise } from '../fish/raster';
import { Px, texture } from '../hallabong/px';
import { addHiResSheet, addHiResTexture, SPRITE_DENSITY } from '../hires';
import { BEACH_PEOPLE } from '../people/cast';
import { paintLying } from '../people/lying';
import { BODY_FRAME, type FramePose, paintPerson, type Person, personOf, type Pose, STAND } from '../people/person';
import { rasterCanvas, stripCanvas } from '../people/sprites';

const INK = 0x1a1830;

const pose = (legs: FramePose['legs'], bob: number, blink = false, look = 0, swing = 0): Pose => ({ legs, bob, blink, look, swing });
/** Breathing and blinking, the steps to the right, then both hands up for the ball. */
export const POSES: Pose[] = [
  pose('stand', 0), pose('stand', 1), pose('stand', 0, true), pose('stepL', 1, false, 1, 1), pose('stand', 0, false, 1), pose('stepR', 1, false, 1, -1),
  { ...STAND, mood: 'cheer', left: [[5.6, 11], [6, 4.6]], right: [[18.4, 11], [18, 4.6]] },
];
export type Move = 'idle' | 'walk' | 'reach';
const MOVES: Record<Move, [frame: number, ms: number][]> = {
  idle: [[0, 560], [1, 520], [0, 560], [1, 520], [0, 380], [2, 130], [1, 520]],
  walk: [[3, 130], [4, 130], [5, 130], [4, 130]],
  reach: [[6, 200]],
};
export interface Views { front?: Move[]; back?: Move[]; /** World rows from the top of the head, for someone standing behind or in something. */ rows?: number; density?: number }

/** One person's sheet, with only the sides and moves they will be seen in. */
export function beachSheet(scene: Phaser.Scene, key: string, p: Person, v: Views = { front: ['idle', 'walk'] }): string {
  if (scene.textures.exists(key)) return key;
  const h = v.rows ?? BODY_FRAME.h, density = v.density ?? SPRITE_DENSITY, cells: ReturnType<typeof paintPerson>[] = [], anims: [string, [number, number][]][] = [];
  for (const side of ['front', 'back'] as const) {
    const at = new Map<number, number>(), frame = (i: number) => {
      if (!at.has(i)) { at.set(i, cells.length); cells.push(paintPerson(p, { ...POSES[i], back: side === 'back' }, density, { ...BODY_FRAME, h })); }
      return at.get(i)!;
    };
    for (const m of v[side] ?? []) anims.push([`${key}-${side}-${m}`, MOVES[m].map(([i, ms]) => [frame(i), ms])]);
  }
  addHiResSheet(scene, key, stripCanvas(cells), BODY_FRAME.w, h, density);
  for (const [name, frames] of anims) if (!scene.anims.exists(name)) scene.anims.create({ key: name, frames: frames.map(([frame, duration]) => ({ key, frame, duration })), frameRate: 1000, repeat: -1 });
  return key;
}

/** The player: their own look from the front, and from behind for walking up the beach. */
export const playerSheet = (scene: Phaser.Scene): string => beachSheet(scene, `beach-me-${avatarId(state.avatar)}`, personOf(state.avatar), { front: ['idle', 'walk'], back: ['idle', 'walk'] });

export const playMove = (s: Phaser.GameObjects.Sprite, key: string, m: Move, back: boolean): void => { s.play(`${key}-${back ? 'back' : 'front'}-${m}`, true); };

// ------------------------------------------------------------------ sunbathers and the dog

const TOWELS: [number, number][] = [[0xff8fa8, 0xfff4ec], [0x4fc4c8, 0xfff4d8], [0xffc84a, 0xfff8e4], [0xa58ae0, 0xf4ecff], [0xff8a5c, 0xffeec8]];

/** Someone flat out on a striped towel, head to the left. */
export function sunbather(scene: Phaser.Scene, i: number): string {
  const key = `beach-sun-${i}`, D = SPRITE_DENSITY;
  if (scene.textures.exists(key)) return key;
  const p = new Px(40 * D, 20 * D), [a, b] = TOWELS[i % TOWELS.length].map(ramp);
  for (let y = 0; y < 14 * D; y++) for (let x = 0; x < 34 * D; x++) {
    const u = x / D, pale = u < 1.5 || u > 32.5 || Math.floor(u / 4) % 2 === 0, r = pale ? b : a, fold = noise(u * 0.35, y * 0.3, 8 + i);
    p.set(2 * D + x + (14 * D - y) * 0.2, 4 * D + y, r[y < 1 ? 3 : y > 14 * D - 3 ? 1 : fold > 0.68 ? 3 : fold < 0.3 ? 1 : 2]);
  }
  for (let y = 1; y < 14 * D; y += 2) for (const x of [0, 34 * D]) p.rect(2 * D + x + (14 * D - y) * 0.2 - (x ? 0 : 2), 4 * D + y, 2, 1, b[2]);
  const head: Pose = { ...STAND, mood: 'happy', ...(i % 2 ? { left: [[3.6, 11], [7.4, 6.4]] } : { right: [[20.4, 11], [16.6, 6.4]] }) };
  const c = p.canvas(), ctx = c.getContext('2d')!, lying = rasterCanvas(paintLying(BEACH_PEOPLE.sunbathers[i % BEACH_PEOPLE.sunbathers.length], head, 'left', D));
  ctx.globalAlpha = 0.28; ctx.fillStyle = '#4a1c48'; ctx.fillRect(8 * D, 14 * D, 26 * D, 2 * D); ctx.globalAlpha = 1;
  ctx.drawImage(lying, 4 * D, -2 * D);
  addHiResTexture(scene, key, c);
  return key;
}

/** Churro, a small caramel dog, in two trotting frames. */
export function dogFrame(scene: Phaser.Scene, f: 0 | 1): string {
  return texture(scene, `beach-dog-${f}`, () => {
    const p = new Px(19, 14), c = ramp(0xd08a48);
    p.rect(4, 5, 9, 4, c[2]); p.rect(4, 5, 9, 1, c[3]); p.rect(5, 8, 7, 1, 0xfff0d8);
    p.rect(11, 2, 5, 5, c[2]); p.rect(11, 2, 5, 1, c[3]); p.rect(15, 4, 2, 2, 0xfff0d8); p.set(17, 4, INK); p.set(14, 4, INK); p.rect(10, 2, 2, 4, c[1]);
    p.rect(11, 7, 3, 1, 0xe0405a);
    p.set(3, 4 - f, c[2]); p.set(2, 3 - f, c[2]); p.set(2, 2 - f, 0xfff0d8);
    for (const x of f ? [5, 7, 10, 12] : [4, 8, 9, 12]) p.rect(x, 9, 1, 3, c[x % 2 ? 2 : 1]);
    p.outline(INK);
    return p;
  });
}
