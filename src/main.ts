import Phaser from 'phaser';
import { GAME_HEIGHT, GAME_WIDTH, RENDER_ZOOM } from './config/gameConfig';
import { BootScene } from './scenes/BootScene';
import { TitleScene } from './scenes/TitleScene';
import { allScenes } from './scenes/sceneLoader';
import { state } from './state/GameState';
import { SaveSystem } from './state/SaveSystem';
import { audio } from './systems/AudioManager';
import { initUiOverlay } from './ui/dom/UiOverlay';
import { initPhotoMode } from './ui/photo/photoMode';
import { initGamepad } from './ui/gamepad';
import { controlsNow } from './ui/actions';
import { setUiScaleIndex } from './ui/uiScale';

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
  scene: [BootScene, TitleScene], // the others arrive once the title is up (scenes/sceneLoader.ts)
});

initUiOverlay(game);
initPhotoMode(game);
initGamepad(game);

// Debug handles for the browser console (e.g. __state.money = 9999). __ready resolves once every scene can be started by hand.
Object.assign(window, { __game: game, __state: state, __audio: audio, __ready: allScenes, __ui: { setScale: setUiScaleIndex, controlsNow } });
