// Rival milestone cooler stickers: one small 9x9 badge per rival restaurant (RIVALS index).
import Phaser from 'phaser';
import { fromRows } from './art';

const STICKER_ROWS = [
  '..kkkkk..', '.kAAAAAk.', 'kAABBBAAk', 'kABBBBBAk', 'kABBBBBAk', 'kABBBBBAk', 'kAABBBAAk', '.kAAAAAk.', '..kkkkk..',
];
// [rim, center] per rival, matching rivalData order.
const STICKER_COLORS: [number, number][] = [
  [0xf5d94a, 0xe0402a], // Halla Hoe Hut
  [0xf39a2b, 0xfff2c0], // Seongsan Sunrise Grill
  [0x3fc6c0, 0x2c3a6a], // Grandma Kim Haenyeo Kitchen
  [0xe87aa0, 0xd8c49a], // Udo Peanut Fish Shack
];

/** [rim, center] colors of a rival's sticker. */
export const stickerColors = (rivalIndex: number): [number, number] => STICKER_COLORS[rivalIndex % STICKER_COLORS.length];

/** Texture key for a rival's sticker (built on first use). */
export function stickerTexture(scene: Phaser.Scene, rivalIndex: number): string {
  const key = `sticker-${rivalIndex}`;
  if (!scene.textures.exists(key)) {
    const [a, b] = stickerColors(rivalIndex);
    fromRows(scene, key, STICKER_ROWS, { k: 0x141020, A: a, B: b });
  }
  return key;
}
