// LOCKED (owner: Journal agent). Fish Journal collection book. As an overlay (overlay: true) it is launched over a paused scene: close with this.scene.stop() then this.scene.resume(returnTo).
// STUB: replace the internals; keep the class name, scene key 'FishJournal' and init data shape.
import Phaser from 'phaser';
import { GAME_WIDTH, PALETTE } from '../config/gameConfig';
import { button, goTo, text } from '../ui/widgets';

export interface FishJournalData { returnTo?: string; overlay?: boolean; }

export class FishJournalScene extends Phaser.Scene {
  private data0: FishJournalData = {} as FishJournalData;
  constructor() { super('FishJournal'); }
  init(data: FishJournalData): void { this.data0 = data ?? ({} as FishJournalData); }
  create(): void {
    text(this, GAME_WIDTH / 2, 40, 'FishJournal (stub)', { origin: [0.5, 0.5], color: PALETTE.foam, scale: 2 });
    button(this, GAME_WIDTH / 2 - 50, 200, 100, 18, 'Continue', () => goTo(this, this.data0.returnTo ?? 'UpgradeShop'));
  }
}
