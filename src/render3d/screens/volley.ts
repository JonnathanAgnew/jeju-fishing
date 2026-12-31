// The volleyball court's beach: the opening scene's own set, dressed with ui/volleyball/court.ts instead of the story. The
// view holds perfectly still, because Phaser's net, ropes, shadows and scorekeeping cat stand on this sand and this tower.
import type { Stage } from '../../systems/Cutscene';
import { state } from '../../state/GameState';
import { beachStage } from '../../ui/volleyball/court';
import { catLookOf } from '../../systems/CatCare';
import type { PhaserView } from '../backdrop';
import { StorySet } from './story';

const STRAIGHT_ON = { x: 0, y: 0 };

export class VolleySet extends StorySet {
  override mount(): void { super.mount({ id: 'intro', avatar: state.avatar, cat: catLookOf(state), truck: null }); }
  override syncState(): void { /* the beach never changes */ }
  protected override moment(): Stage { return beachStage(0); }
  override update(dt: number, v: PhaserView): void { super.update(v.reducedMotion ? dt * 0.3 : dt, { ...v, look: STRAIGHT_ON, reducedMotion: true }); }
}
