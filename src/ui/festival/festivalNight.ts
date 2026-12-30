// A festival at one of the three night locations: its decorations, and the fireworks after the first finished platter.
// The closing show goes up over the Night Summary.
import type Phaser from 'phaser';
import { PLATTER } from '../../config/festivalData';
import type { Platter } from '../../systems/Platters';
import { money } from '../widgets';
import { FestivalDecor } from './decor';
import { FireworksView } from './fireworksView';
import type { FestivalPlace } from './place';
import type { FestivalDress } from './state';
import { festivalDress } from './state';

export class FestivalNight {
  private readonly decor: FestivalDecor;
  readonly fireworks: FireworksView;
  private shown = false;

  /** `scenery` builds 2D art that the 3D set replaces. */
  constructor(scene: Phaser.Scene, place: FestivalPlace, readonly dress: FestivalDress, scenery: <T>(build: () => T) => T) {
    this.decor = scenery(() => new FestivalDecor(scene, place, dress));
    this.fireworks = new FireworksView(scene, place);
  }

  update(dt: number, in3d: boolean): void {
    if (!in3d) this.decor.update(dt);
    this.fireworks.update(dt);
  }

  /** A platter went out with its last dish. Returns what to tell the player. */
  platterDone(bonus: number): string {
    if (!this.shown) this.fireworks.launch();
    this.shown = true;
    this.decor.cheer();
    return bonus > 0 ? `Platter complete! +${money(bonus)}` : 'Platter complete';
  }
}

export const FESTIVAL_HINT = 'Festival night! Some tables want a platter: pick a dish on their ticket, in any order.';

/** Tonight's festival at `place`, or null on an ordinary night. */
export function festivalNight(scene: Phaser.Scene, place: FestivalPlace, day: number, scenery: <T>(build: () => T) => T): FestivalNight | null {
  const dress = festivalDress(day);
  return dress && new FestivalNight(scene, place, dress, scenery);
}

/** One dish on a platter's ticket. */
export interface PlatterChip { name: string; icon: string; state: 'done' | 'started' | 'todo'; current: boolean; }

/** A platter's dishes for its ticket, or null for a guest with a single order. */
export function platterView<O, W>(p: Platter<O, W> | null | undefined, of: (d: Platter<O, W>['dishes'][number]) => { name: string; icon: string; started: boolean }): PlatterChip[] | null {
  return p ? p.dishes.map((d, i) => {
    const { name, icon, started } = of(d);
    return { name, icon, state: d.acc !== null ? 'done' : started ? 'started' : 'todo', current: i === p.current && d.acc === null };
  }) : null;
}

/** What finishing a platter of this many dishes adds, in words. */
export const platterTitle = (dishes: number): string => `Platter of ${dishes}: +${Math.round(PLATTER.bonus[dishes] * 100)}% of their list prices once every dish is out`;
