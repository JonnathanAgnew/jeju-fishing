// The door to what the old box holds. All of it (words, art and two more scenes) is one lazy chunk, fetched when the
// box is opened, so nothing in the files a new player downloads gives it away.
import type Phaser from 'phaser';
import { state } from '../state/GameState';
import { sailedHome } from '../systems/GoldenRetirement';

type OldBox = typeof import('./ending');
let loading: Promise<OldBox> | null = null, here: OldBox | null = null;

async function fetchBox(): Promise<OldBox> {
  try {
    return (here = await (loading ??= import('./ending')));
  } catch (err) {
    loading = null;
    throw err;
  }
}

/** Fetch it, once, and add its scenes to the game. A failed download is tried again on the next press. */
export async function openOldBox(scene: Phaser.Scene): Promise<OldBox> {
  const box = await fetchBox();
  box.addScenes(scene);
  return box;
}

/**
 * Let a screen use it once the player has sailed: at once when it is here, else when it arrives, unless the screen has
 * closed by then. Without the download the screen stays as every other player sees it. Before sailing nothing is fetched.
 */
export function withOldBox(scene: Phaser.Scene, use: (box: OldBox) => void, sailed = sailedHome(state)): void {
  if (!sailed) return;
  if (here) { use(here); return; }
  let gone = false;
  scene.events.once('shutdown', () => { gone = true; });
  void fetchBox().then((box) => { if (!gone) use(box); }, () => { /* tried again by the next screen */ });
}
