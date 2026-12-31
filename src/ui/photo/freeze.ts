// Stops the whole game between two frames and starts it again on the same one. Scenes are really paused, so nothing in
// them can move; ones that were already paused (under the Fish Journal, say) are left alone and stay that way.
import type Phaser from 'phaser';

type Tweens = { prevTime: number; startTime: number };

/** Returns a function that carries on from here, or null when no scene is running or one is about to change. */
export function freezeGame(game: Phaser.Game): (() => void) | null {
  const manager = game.scene as unknown as { _queue: unknown[] };
  if (manager._queue.length) return null;
  const running = game.scene.getScenes(true);
  if (!running.length) return null;
  const at = Date.now();
  for (const s of running) s.sys.pause();
  let frozen = true;
  return () => {
    if (!frozen) return;
    frozen = false;
    const away = Date.now() - at;
    for (const s of running) {
      if (!s.sys.isPaused()) continue;
      // Tweens run on the wall clock and would jump ahead by part of the time spent here.
      const t = s.tweens as unknown as Tweens;
      t.prevTime += away; t.startTime += away;
      s.sys.resume();
    }
  };
}
