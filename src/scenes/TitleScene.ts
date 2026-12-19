import Phaser from 'phaser';
import { GAME_HEIGHT, GAME_WIDTH, GLASS, SAVE_KEY } from '../config/gameConfig';
import { SaveSystem } from '../state/SaveSystem';
import { GameState, state } from '../state/GameState';
import { audio } from '../systems/AudioManager';
import { button, glassPanel, glassPill, goTo, money, text } from '../ui/widgets';
import { createFloridaLake } from '../ui/lake/lakeArt';

// Menu card floats on the left over the cypress shore, so the sun, its path on the water and the
// boats stay clear in the middle and right of the lake.
const MENU_X = 28;
const MENU_W = 140;
const MENU_Y = 98;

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
    this.cameras.main.fadeIn(500, 12, 42, 68);
    createFloridaLake(this);
    audio.setAmbient(null);
    audio.stopLoops();

    this.makeTitle();
    this.makeBadge();
    this.makeMenu();
    this.makeFooter();
  }

  /** The one bold moment: big white type with an ocean-blue drop shadow, a glass tagline chip below. */
  private makeTitle(): void {
    const cx = GAME_WIDTH / 2;
    const title = this.add.container(0, 0).setDepth(10);
    const deep = text(this, cx, 41.5, 'Jeju Fishing', { scale: 5.25, color: GLASS.deep, origin: [0.5, 0.5], shadow: false, bold: true }).setAlpha(0.55);
    const main = text(this, cx, 39, 'Jeju Fishing', { scale: 5.25, color: GLASS.white, origin: [0.5, 0.5], bold: true });
    main.setShadow(0, 1, 'rgba(10,58,102,0.55)', 3, false, true);
    const tag = 'Catch it at dawn. Grill it by moonlight.';
    const sub = text(this, cx, 72, tag, { color: GLASS.navy, origin: [0.5, 0.5], shadow: false });
    const pw = Math.ceil(sub.width) + 20;
    const g = this.add.graphics();
    glassPill(g, cx - pw / 2, 64, pw, 16, { tone: 'ice', alpha: 0.95 });
    title.add([deep, main, g, sub]);
    title.y = 14; title.alpha = 0;
    this.tweens.add({ targets: title, y: 0, alpha: 1, duration: 1000, ease: 'Cubic.easeOut' });
  }

  /** Version badge: a sky-glass pill in the top-right corner with a teal status dot. */
  private makeBadge(): void {
    const t = text(this, 0, 15, 'v0.3 Alpha', { color: GLASS.navy, origin: [0, 0.5], shadow: false, bold: true, depth: 11 });
    const w = Math.ceil(t.width) + 20;
    const x = GAME_WIDTH - 8 - w;
    const g = this.add.graphics().setDepth(10);
    glassPill(g, x, 7, w, 16, { tone: 'sky' });
    g.fillStyle(GLASS.teal, 1).fillCircle(x + 8, 15, 2);
    g.fillStyle(0xffffff, 0.7).fillCircle(x + 7.5, 14.5, 0.75);
    t.x = x + 13;
  }

  private makeMenu(): void {
    const hasSave = SaveSystem.hasSave();
    let summary: string | null = null;
    if (hasSave) {
      const probe = new GameState();
      try {
        const raw = localStorage.getItem(SAVE_KEY);
        if (raw) probe.fromSave(JSON.parse(raw));
        summary = `Day ${probe.day}, ${money(probe.money)} in the jar`;
      } catch { /* ignore */ }
    }
    const h = hasSave ? (summary ? 80 : 64) : 64;
    const g = this.add.graphics().setDepth(10);
    glassPanel(g, MENU_X, MENU_Y, MENU_W, h, { tone: 'ice', radius: 10 });

    const bx = MENU_X + 12, bw = MENU_W - 24;
    // With a save, Continue is the main action; otherwise New game is.
    const newBtn = button(this, bx, MENU_Y + 12, bw, 18, 'New game', () => {
      state.newGame();
      SaveSystem.save();
      // New fishers start at the avatar screen, then the morning vignette.
      goTo(this, 'AvatarCustomize', { returnTo: 'Transition', returnData: { kind: 'morning', next: 'Fishing' }, newGame: true });
    }, { variant: hasSave ? 'secondary' : 'primary' });
    const cont = button(this, bx, MENU_Y + 36, bw, 18, 'Continue', () => this.continueGame(), { variant: 'primary' });
    newBtn.container.setDepth(11);
    cont.container.setDepth(11);
    if (summary) {
      g.lineStyle(0.5, GLASS.edge, 0.6).lineBetween(MENU_X + 14, MENU_Y + 61, MENU_X + MENU_W - 14, MENU_Y + 61);
      text(this, MENU_X + MENU_W / 2, MENU_Y + 70, summary, { color: GLASS.navySoft, origin: [0.5, 0.5], shadow: false, depth: 11 });
    }
    if (!hasSave) cont.setEnabled(false);
    this.input.keyboard?.once('keydown-ENTER', () => { if (hasSave) this.continueGame(); });
  }

  /** Controls hint on a deep glass pill along the bottom, and the credit tag in the bottom-right. */
  private makeFooter(): void {
    const y = GAME_HEIGHT - 14;
    const credit = text(this, 0, y, 'Vibe Coded by Jay Jay', { scale: 0.875, color: GLASS.navy, origin: [0, 0.5], shadow: false, depth: 11 });
    const cw = Math.ceil(credit.width) + 16;
    const cx = GAME_WIDTH - 8 - cw;
    credit.x = cx + 8;
    const g = this.add.graphics().setDepth(10);
    glassPill(g, cx, y - 7, cw, 14, { tone: 'ice', alpha: 0.95 });

    const hint = text(this, 0, y, 'Hold Space or the mouse to drop, let go to reel. A/D steers.', { scale: 0.875, color: GLASS.white, origin: [0, 0.5], depth: 11 });
    const hw = Math.ceil(hint.width) + 20;
    // Centered on screen unless that would run into the credit tag.
    const hx = Math.min(GAME_WIDTH / 2 - hw / 2, cx - 8 - hw);
    hint.x = hx + 10;
    glassPill(g, hx, y - 7, hw, 14, { tone: 'deep', alpha: 0.85 });
  }

  /** Continue picks up where you left: the Harbor Shop if you quit from there, else the next morning. */
  private continueGame(): void {
    if (!SaveSystem.load()) return;
    if (state.resumeAt === 'harbor') goTo(this, 'UpgradeShop');
    else goTo(this, 'Transition', { kind: 'morning', next: 'Fishing' });
  }
}
