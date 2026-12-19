// LOCKED (owner: Vignette agent). ~2.5 s skippable day/night transition vignettes.
// STUB: replace the internals; keep the class name, scene key 'Transition' and init data shape.
import Phaser from 'phaser';
import { GAME_WIDTH, PALETTE } from '../config/gameConfig';
import { button, goTo, text } from '../ui/widgets';

export interface TransitionData { kind: 'morning' | 'evening'; next: string; nextData?: object; }

export class TransitionScene extends Phaser.Scene {
  private data0: TransitionData = {} as TransitionData;
  constructor() { super('Transition'); }
  init(data: TransitionData): void { this.data0 = data ?? ({} as TransitionData); }
  create(): void {
    text(this, GAME_WIDTH / 2, 40, 'Transition (stub)', { origin: [0.5, 0.5], color: PALETTE.foam, scale: 2 });
    button(this, GAME_WIDTH / 2 - 50, 200, 100, 18, 'Continue', () => goTo(this, this.data0.next ?? 'Fishing', this.data0.nextData));
  }
}
