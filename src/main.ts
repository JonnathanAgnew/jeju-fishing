import Phaser from 'phaser';
import { GAME_HEIGHT, GAME_WIDTH, RENDER_ZOOM } from './config/gameConfig';
import { BootScene } from './scenes/BootScene';
import { TitleScene } from './scenes/TitleScene';
import { FishingScene } from './scenes/FishingScene';
import { CoolerSelectScene } from './scenes/CoolerSelectScene';
import { CookingScene } from './scenes/CookingScene';
import { FoodTruckScene } from './scenes/FoodTruckScene';
import { SushiScene } from './scenes/SushiScene';
import { NightSummaryScene } from './scenes/NightSummaryScene';
import { UpgradeShopScene } from './scenes/UpgradeShopScene';
import { AvatarCustomizeScene } from './scenes/AvatarCustomizeScene';
import { BoatCustomizeScene } from './scenes/BoatCustomizeScene';
import { TransitionScene } from './scenes/TransitionScene';
import { FishJournalScene } from './scenes/FishJournalScene';
import { CatCustomizeScene } from './scenes/CatCustomizeScene';
import { SpecialOrdersScene } from './scenes/SpecialOrdersScene';
import { TrapHaulScene } from './scenes/TrapHaulScene';
import { MetalDetectorScene } from './scenes/MetalDetectorScene';
import { SurfboardShopScene } from './scenes/SurfboardShopScene';
import { ReefDiveScene } from './scenes/ReefDiveScene';
import { CutsceneScene } from './scenes/CutsceneScene';
import { TruckStudioScene } from './scenes/TruckStudioScene';
import { CastingDerbyScene } from './scenes/CastingDerbyScene';
import { state } from './state/GameState';
import { SaveSystem } from './state/SaveSystem';
import { audio } from './systems/AudioManager';
import { initUiOverlay } from './ui/dom/UiOverlay';

// Every scene's main camera shows the 480x270 world at RENDER_ZOOM (2x) from the top-left corner on a
// 960x540 canvas. Origin (0,0) keeps scrollFactor-0 HUD objects and input in world units.
const CamMgr = Phaser.Cameras.Scene2D.CameraManager.prototype as unknown as { start: () => void; main: Phaser.Cameras.Scene2D.Camera };
const camStart = CamMgr.start;
CamMgr.start = function (this: typeof CamMgr) {
  camStart.call(this);
  this.main?.setOrigin(0, 0).setZoom(RENDER_ZOOM);
};

audio.init();
SaveSystem.loadAvatar();

const game = new Phaser.Game({
  type: Phaser.AUTO,
  parent: 'game',
  width: GAME_WIDTH * RENDER_ZOOM,
  height: GAME_HEIGHT * RENDER_ZOOM,
  transparent: true, // the 3D stage shows through from behind; in 2D the page paints #game's basalt color
  pixelArt: true,
  antialias: false,
  roundPixels: true,
  scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
  physics: { default: 'arcade', arcade: { debug: false } },
  input: { activePointers: 1 },
  scene: [BootScene, TitleScene, FishingScene, CoolerSelectScene, CookingScene, FoodTruckScene, SushiScene, NightSummaryScene, UpgradeShopScene,
    AvatarCustomizeScene, BoatCustomizeScene, TransitionScene, FishJournalScene, CatCustomizeScene, SpecialOrdersScene, TrapHaulScene,
    MetalDetectorScene, SurfboardShopScene, ReefDiveScene, CastingDerbyScene, TruckStudioScene, CutsceneScene],
});

initUiOverlay(game);

// Scenes further down the list are drawn on top, so the last running one is what the player sees.
game.events.on(Phaser.Core.Events.STEP, (_time: number, delta: number) => {
  const front = game.scene.getScenes(true).at(-1);
  if (front) audio.update(delta / 1000, front.scene.key);
});

// Debug handles for the browser console (e.g. __state.money = 9999).
Object.assign(window, { __game: game, __state: state, __audio: audio });
