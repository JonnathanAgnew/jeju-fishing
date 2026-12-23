// The contract between the switcher shell and the two renderers.
import type { FishEvent, FishingSim, GrillEvent, GrillSim, SceneId } from './sims';

export interface Gear { boat: number; rod: number }
export type DemoEvent = FishEvent | GrillEvent | { type: 'pet'; cat: 'tom' | 'queen' } | { type: 'gear' };

export interface DemoCtx {
  gear: Gear;
  fishing: FishingSim;
  grill: GrillSim;
  /** Smoothed mouse position over the stage, -1..1 on both axes (0,0 = middle, +y = up). */
  look: { x: number; y: number };
  reducedMotion: boolean;
  /** Called once per rendered frame by the active renderer: steps the rules and the HUD. */
  tick(dt: number): void;
  emit(e: DemoEvent): void;
  go(scene: SceneId): void;
}

export interface StageView {
  readonly el: HTMLElement;
  show(scene: SceneId): void;
  setRunning(on: boolean): void;
  /** Click at client coordinates. */
  tap(cx: number, cy: number): void;
  /** Whether something clickable is under the cursor. */
  hot(cx: number, cy: number): boolean;
  /** Sea x (FishingSim units) under the cursor. */
  aim(cx: number, cy: number): number;
  /** Client position of a named spot: 'slot0'..'slot2', 'boat', 'hook'. */
  anchor(id: string): { x: number; y: number } | null;
  event(e: DemoEvent): void;
  /** Camera move out of the current scene (Option C); resolves when it is done. */
  dive?(to: SceneId): Promise<void>;
}
