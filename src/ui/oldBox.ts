// The door to what the old box holds. All of it (words, art and two more scenes) is one lazy chunk, fetched when the
// box is opened, so nothing in the files a new player downloads gives it away.
import type Phaser from 'phaser';

type OldBox = typeof import('./ending');
let loading: Promise<OldBox> | null = null;

/** Fetch it, once, and add its scenes to the game. A failed download is tried again on the next press. */
export async function openOldBox(scene: Phaser.Scene): Promise<OldBox> {
  try {
    const box = await (loading ??= import('./ending'));
    box.addScenes(scene);
    return box;
  } catch (err) {
    loading = null;
    throw err;
  }
}
