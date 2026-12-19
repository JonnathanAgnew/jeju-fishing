// LOCKED (owner: Boat agent). Harbor > Boat Customization: kayak paints and upgraded-boat decals.
// STUB: replace the internals; keep the class name, scene key 'BoatCustomize' and init data shape.
import Phaser from 'phaser';
import { GAME_WIDTH, PALETTE } from '../config/gameConfig';
import { button, goTo, text } from '../ui/widgets';

export interface BoatCustomizeData { returnTo?: string; }

export class BoatCustomizeScene extends Phaser.Scene {
  private data0: BoatCustomizeData = {} as BoatCustomizeData;
  constructor() { super('BoatCustomize'); }
  init(data: BoatCustomizeData): void { this.data0 = data ?? ({} as BoatCustomizeData); }
  create(): void {
    text(this, GAME_WIDTH / 2, 40, 'BoatCustomize (stub)', { origin: [0.5, 0.5], color: PALETTE.foam, scale: 2 });
    button(this, GAME_WIDTH / 2 - 50, 200, 100, 18, 'Continue', () => goTo(this, this.data0.returnTo ?? 'UpgradeShop'));
  }
}
