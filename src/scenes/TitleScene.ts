import Phaser from 'phaser';
import { GAME_WIDTH, PALETTE, SAVE_KEY } from '../config/gameConfig';
import { SaveSystem } from '../state/SaveSystem';
import { GameState, state } from '../state/GameState';
import { audio } from '../systems/AudioManager';
import { button, goTo, money, stonePanel, text } from '../ui/widgets';

// Menu sits left over Hallasan so the sunrise over Seongsan Ilchulbong stays clear.
const MENU_X = 140;

export class TitleScene extends Phaser.Scene {
  constructor() { super('Title'); }

  create(): void {
    // Clean slate: stop anything still running, paused or asleep behind the title (an overlay or a
    // paused Day/Night scene), so Continue always starts a fresh, responsive scene.
    for (const sc of this.scene.manager.getScenes(false)) {
      const key = sc.scene.key;
      if (key === 'Title' || key === 'Boot') continue;
      const st = sc.sys.settings.status;
      if (st >= Phaser.Scenes.START && st < Phaser.Scenes.SHUTDOWN) this.scene.stop(key);
    }
    this.cameras.main.fadeIn(400, 23, 20, 28);
    this.add.image(0, 0, 'title-bg').setOrigin(0);
    audio.setAmbient(null);
    audio.stopLoops();

    // The title is the one bold moment: big pixel type, rising with the sun once.
    const title = this.add.container(0, 0);
    const shadow = text(this, GAME_WIDTH / 2 + 2, 44, 'Jeju Fishing', { scale: 4, color: PALETTE.basaltDark, origin: [0.5, 0.5], shadow: false });
    const main = text(this, GAME_WIDTH / 2, 42, 'Jeju Fishing', { scale: 4, color: PALETTE.foam, origin: [0.5, 0.5], shadow: false });
    const sub = text(this, GAME_WIDTH / 2, 70, 'Catch it at dawn. Grill it by moonlight.', { color: PALETTE.canola, origin: [0.5, 0.5] });
    title.add([shadow, main, sub]);
    title.y = 20; title.alpha = 0;
    this.tweens.add({ targets: title, y: 0, alpha: 1, duration: 900, ease: 'Cubic.easeOut' });

    // Version badge: a small tangerine tag in the top-right corner.
    const vg = this.add.graphics();
    const vw = 62;
    vg.fillStyle(PALETTE.basaltDark).fillRect(GAME_WIDTH - vw - 6, 6, vw, 13);
    vg.fillStyle(PALETTE.tangerine).fillRect(GAME_WIDTH - vw - 5, 7, vw - 2, 11);
    vg.fillStyle(0xffc070).fillRect(GAME_WIDTH - vw - 5, 7, vw - 2, 1);
    text(this, GAME_WIDTH - 6 - vw / 2, 13, 'v0.3 Alpha', { color: PALETTE.basaltDark, origin: [0.5, 0.5], shadow: false });

    const hasSave = SaveSystem.hasSave();
    const g = this.add.graphics();
    stonePanel(g, MENU_X - 70, 96, 140, hasSave ? 70 : 52, PALETTE.basalt, 0.92);

    button(this, MENU_X - 60, 104, 120, 16, 'New game', () => {
      state.newGame();
      SaveSystem.save();
      // New fishers start at the avatar screen, then the morning vignette.
      goTo(this, 'AvatarCustomize', { returnTo: 'Transition', returnData: { kind: 'morning', next: 'Fishing' }, newGame: true });
    });
    const cont = button(this, MENU_X - 60, 126, 120, 16, 'Continue', () => this.continueGame());
    if (hasSave) {
      const probe = new GameState();
      try {
        const raw = localStorage.getItem(SAVE_KEY);
        if (raw) probe.fromSave(JSON.parse(raw));
        text(this, MENU_X, 152, `Day ${probe.day}, ${money(probe.money)} in the jar`, { color: PALETTE.foam, origin: [0.5, 0.5] });
      } catch { /* ignore */ }
    } else {
      cont.setEnabled(false);
    }

    text(this, GAME_WIDTH / 2, 258, 'Hold Space or the mouse to drop, let go to reel. A/D steers.', { color: PALETTE.foam, origin: [0.5, 0.5] });
    this.input.keyboard?.once('keydown-ENTER', () => { if (hasSave) this.continueGame(); });
  }

  /** Continue picks up where you left: the Harbor Shop if you quit from there, else the next morning. */
  private continueGame(): void {
    if (!SaveSystem.load()) return;
    if (state.resumeAt === 'harbor') goTo(this, 'UpgradeShop');
    else goTo(this, 'Transition', { kind: 'morning', next: 'Fishing' });
  }
}
