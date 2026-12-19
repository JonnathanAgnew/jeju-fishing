// Pause overlay for Day and Night: Esc / P / HUD button. Freezes the scene clock and tweens.
import Phaser from 'phaser';
import { COLORS, GAME_HEIGHT, GAME_WIDTH, PALETTE } from '../config/gameConfig';
import { audio } from '../systems/AudioManager';
import { button, goTo, pinToCamera, stonePanel, text, type Button } from './widgets';

export class PauseMenu {
  paused = false;
  private layer: Phaser.GameObjects.GameObject[] = [];
  private sfxBtn: Button | null = null;
  private musicBtn: Button | null = null;

  /** canPause: return false to ignore the toggle (e.g. during the briefing or a scene transition). */
  constructor(private scene: Phaser.Scene, private canPause: () => boolean = () => true) {
    // Small HUD button, bottom-left corner.
    const b = button(scene, 4, GAME_HEIGHT - 20, 18, 16, 'II', () => this.toggle(), { color: PALETTE.foam });
    b.container.setDepth(45);
    pinToCamera(scene, b.container, 4, GAME_HEIGHT - 20);
  }

  toggle(): void {
    if (this.paused) this.resume();
    else if (this.canPause()) this.pause();
  }

  private pause(): void {
    const s = this.scene;
    this.paused = true;
    s.time.paused = true;
    s.tweens.pauseAll();
    audio.stopLoops();

    const blocker = s.add.zone(GAME_WIDTH / 2, GAME_HEIGHT / 2, GAME_WIDTH, GAME_HEIGHT)
      .setScrollFactor(0).setDepth(200).setInteractive();
    const g = s.add.graphics().setScrollFactor(0).setDepth(201);
    g.fillStyle(PALETTE.basaltDark, 0.65).fillRect(0, 0, GAME_WIDTH, GAME_HEIGHT);
    const w = 180, h = 126, x = (GAME_WIDTH - w) / 2, y = (GAME_HEIGHT - h) / 2;
    stonePanel(g, x, y, w, h);
    g.fillStyle(PALETTE.tangerine).fillRect(x + 1, y + 1, w - 2, 2);
    const title = text(s, GAME_WIDTH / 2, y + 16, 'Paused', { scale: 2, origin: [0.5, 0.5], depth: 202 }).setScrollFactor(0);
    const hint = text(s, GAME_WIDTH / 2, y + h - 9, 'Esc or P to resume', { color: COLORS.dim, origin: [0.5, 0.5], depth: 202 }).setScrollFactor(0);
    const bx = x + 20, bw = w - 40;
    const resume = button(s, bx, y + 32, bw, 16, 'Resume', () => this.resume());
    this.sfxBtn = button(s, bx, y + 52, bw, 16, '', () => { audio.setSfxMuted(!audio.sfxMuted); this.labels(); }, { color: PALETTE.foam });
    this.musicBtn = button(s, bx, y + 72, bw, 16, '', () => { audio.setMusicMuted(!audio.musicMuted); this.labels(); }, { color: PALETTE.foam });
    const quit = button(s, bx, y + 92, bw, 16, 'Return to title', () => {
      this.resume();
      audio.stopLoops();
      goTo(s, 'Title');
    }, { color: COLORS.red });
    for (const b of [resume, this.sfxBtn, this.musicBtn, quit]) {
      b.container.setDepth(203);
      pinToCamera(s, b.container, b.container.x, b.container.y);
    }
    this.labels();
    this.layer = [blocker, g, title, hint, resume.container, this.sfxBtn.container, this.musicBtn.container, quit.container];
  }

  private labels(): void {
    this.sfxBtn?.setLabel(`Sound: ${audio.sfxMuted ? 'off' : 'on'}`);
    this.musicBtn?.setLabel(`Music: ${audio.musicMuted ? 'off' : 'on'}`);
  }

  resume(): void {
    if (!this.paused) return;
    this.paused = false;
    this.scene.time.paused = false;
    this.scene.tweens.resumeAll();
    this.layer.forEach((o) => o.destroy());
    this.layer = [];
    this.sfxBtn = this.musicBtn = null;
  }
}
