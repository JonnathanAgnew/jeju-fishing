// Marks the parts of the interface that Phaser draws, so a photo can leave them out. text(), button(), glassPanel(), stars()
// and warmCard() mark their own; anything else drawn for the player and not for the world (a marker, a meter, a tool
// under the pointer) goes through asHud().
import type Phaser from 'phaser';

const HUD = new WeakSet<Phaser.GameObjects.GameObject>();

/** Mark `o`, and with it everything inside a container. `on` false takes the mark off, for something that joins the world. */
export function asHud<T extends Phaser.GameObjects.GameObject>(o: T, on = true): T { if (on) HUD.add(o); else HUD.delete(o); return o; }
export const isHud = (o: Phaser.GameObjects.GameObject): boolean => HUD.has(o);

/** Leaves the marked objects of `scenes` out of the picture. Returns a function that puts them back exactly as they were. */
export function hideHud(scenes: readonly Phaser.Scene[]): () => void {
  const was = new Map<Phaser.GameObjects.GameObject, number>();
  const walk = (list: readonly Phaser.GameObjects.GameObject[]) => {
    for (const o of list) {
      // The camera filter, not `visible`: the game's own code switches `visible`, and a hidden zone would stop taking clicks.
      if (HUD.has(o)) { was.set(o, o.cameraFilter); o.cameraFilter = -1; } else if ('list' in o) walk(o.list as Phaser.GameObjects.GameObject[]);
    }
  };
  for (const s of scenes) walk(s.children.list);
  return () => { for (const [o, filter] of was) o.cameraFilter = filter; };
}
