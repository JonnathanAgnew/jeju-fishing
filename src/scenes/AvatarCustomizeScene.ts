// LOCKED (owner: Avatar agent). Avatar customization: body, hairstyle, hair color, skin, outfit, top/bottom colors.
// STUB: replace the internals; keep the class name, scene key 'AvatarCustomize' and init data shape.
import Phaser from 'phaser';
import { GAME_WIDTH, PALETTE } from '../config/gameConfig';
import { button, goTo, text } from '../ui/widgets';

export interface AvatarCustomizeData { returnTo: string; returnData?: object; newGame?: boolean; }

export class AvatarCustomizeScene extends Phaser.Scene {
  private data0: AvatarCustomizeData = {} as AvatarCustomizeData;
  constructor() { super('AvatarCustomize'); }
  init(data: AvatarCustomizeData): void { this.data0 = data ?? ({} as AvatarCustomizeData); }
  create(): void {
    text(this, GAME_WIDTH / 2, 40, 'AvatarCustomize (stub)', { origin: [0.5, 0.5], color: PALETTE.foam, scale: 2 });
    button(this, GAME_WIDTH / 2 - 50, 200, 100, 18, 'Continue', () => goTo(this, this.data0.returnTo ?? 'UpgradeShop', this.data0.returnData));
  }
}
