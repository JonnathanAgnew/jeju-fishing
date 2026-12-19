import Phaser from 'phaser';
import { GAME_HEIGHT, GAME_WIDTH, PALETTE } from './config/gameConfig';
import { BootScene } from './scenes/BootScene';
import { TitleScene } from './scenes/TitleScene';
import { FishingScene } from './scenes/FishingScene';
import { CoolerSelectScene } from './scenes/CoolerSelectScene';
import { CookingScene } from './scenes/CookingScene';
import { NightSummaryScene } from './scenes/NightSummaryScene';
import { UpgradeShopScene } from './scenes/UpgradeShopScene';
import { AvatarCustomizeScene } from './scenes/AvatarCustomizeScene';
import { BoatCustomizeScene } from './scenes/BoatCustomizeScene';
import { TransitionScene } from './scenes/TransitionScene';
import { FishJournalScene } from './scenes/FishJournalScene';
import { state } from './state/GameState';
import { SaveSystem } from './state/SaveSystem';
import { audio } from './systems/AudioManager';

audio.init();
SaveSystem.loadAvatar();

const game = new Phaser.Game({
  type: Phaser.AUTO,
  parent: 'game',
  width: GAME_WIDTH,
  height: GAME_HEIGHT,
  backgroundColor: PALETTE.basaltDark,
  pixelArt: true,
  antialias: false,
  roundPixels: true,
  scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
  physics: { default: 'arcade', arcade: { debug: false } },
  input: { activePointers: 1 },
  scene: [BootScene, TitleScene, FishingScene, CoolerSelectScene, CookingScene, NightSummaryScene, UpgradeShopScene,
    AvatarCustomizeScene, BoatCustomizeScene, TransitionScene, FishJournalScene],
});

// Debug handles for the browser console (e.g. __state.money = 9999).
Object.assign(window, { __game: game, __state: state, __audio: audio });
