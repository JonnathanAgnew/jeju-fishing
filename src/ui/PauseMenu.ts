// Pause overlay for Day and Night: Esc / P / HUD button. Freezes the scene clock and tweens.
// Holds the settings too: sound, music, UI scale, plus the Fish Journal and Return to title.
import Phaser from 'phaser';
import { GAME_HEIGHT, GAME_WIDTH, GLASS } from '../config/gameConfig';
import { audio } from '../systems/AudioManager';
import { onUiScale, setUiScaleIndex, uiScale, uiScaleIndex, uiScaleLabel } from './uiScale';
import { button, glassPanel, goTo, pinToCamera, text, type Button, type ButtonVariant } from './widgets';

export class PauseMenu {
  paused = false;
  private layer: Phaser.GameObjects.GameObject[] = [];
  private hudBtn: Button;
  private moveHudBtn: (x: number, y: number) => void;

  /** canPause: return false to ignore the toggle (e.g. during the briefing or a scene transition). */
  constructor(private scene: Phaser.Scene, private canPause: () => boolean = () => true) {
    // Small HUD button, bottom-left corner: a round frosted-ice glass button.
    this.hudBtn = button(scene, 4, GAME_HEIGHT - 20, 16, 16, 'II', () => this.toggle(), { variant: 'secondary' });
    this.hudBtn.container.setDepth(45);
    this.moveHudBtn = pinToCamera(scene, this.hudBtn.container, 4, GAME_HEIGHT - 20);
    onUiScale(scene, (s) => this.layoutButton(s));
  }

  /** UI Scale for the HUD pause button (anchored bottom-left). */
  layoutButton(s: number): void {
    this.hudBtn.container.setScale(s);
    this.moveHudBtn(4, GAME_HEIGHT - 4 - 16 * s);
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
    this.build();
  }

  /** Draw the menu at the current UI scale (rebuilt live when the scale changes). */
  private build(): void {
    const s = this.scene;
    this.clear();
    const k = Math.min(uiScale(), (GAME_HEIGHT - 8) / 170);
    const blocker = s.add.zone(GAME_WIDTH / 2, GAME_HEIGHT / 2, GAME_WIDTH, GAME_HEIGHT)
      .setScrollFactor(0).setDepth(200).setInteractive();
    // Pinned containers (not scrollFactor 0) so the dim and the sheet stay put in the scrolling Day camera.
    const dim = s.add.container(0, 0).setDepth(201);
    dim.add(s.add.graphics().fillStyle(GLASS.navy, 0.5).fillRect(0, 0, GAME_WIDTH, GAME_HEIGHT));
    pinToCamera(s, dim, 0, 0);
    this.layer.push(blocker, dim);

    // Panel content in local coordinates, scaled as one group around the screen center.
    const w = 180, h = 170;
    const ox = GAME_WIDTH / 2 - (w * k) / 2, oy = GAME_HEIGHT / 2 - (h * k) / 2;
    const panel = s.add.container(0, 0).setDepth(202);
    const g = s.add.graphics();
    // A denser frost under the glass so the busy scene behind can't bleed through the menu.
    g.fillStyle(GLASS.ice, 0.6).fillRoundedRect(0, 0, w, h, 12);
    glassPanel(g, 0, 0, w, h, { tone: 'ice', radius: 12 });
    // Divider above the settings group (sound, music, UI scale).
    g.fillStyle(GLASS.edge, 0.6).fillRect(24, 32 + 2 * 20 - 2.5, w - 48, 0.5);
    g.fillStyle(GLASS.edge, 0.6).fillRect(24, 32 + 5 * 20 - 2.5, w - 48, 0.5);
    panel.add([g, text(s, w / 2, 16, 'Paused', { scale: 2, origin: [0.5, 0.5], color: GLASS.navy }),
      text(s, w / 2, h - 9, 'Esc or P to resume', { color: GLASS.navySoft, origin: [0.5, 0.5], scale: 0.9 })]);
    panel.setScale(k);
    pinToCamera(s, panel, ox, oy);
    this.layer.push(panel);

    const bw = w - 40;
    const rows: [string, () => void, ButtonVariant][] = [
      ['Resume', () => this.resume(), 'primary'],
      ['Fish journal', () => this.openJournal(), 'secondary'],
      [`Sound: ${audio.sfxMuted ? 'off' : 'on'}`, () => { audio.setSfxMuted(!audio.sfxMuted); this.build(); }, 'secondary'],
      [`Music: ${audio.musicMuted ? 'off' : 'on'}`, () => { audio.setMusicMuted(!audio.musicMuted); this.build(); }, 'secondary'],
      [`UI scale: ${uiScaleLabel()}`, () => { setUiScaleIndex(uiScaleIndex() + 1); this.build(); }, 'secondary'],
      ['Return to title', () => { this.resume(); audio.stopLoops(); goTo(s, 'Title'); }, 'danger'],
    ];
    rows.forEach(([label, fn, variant], i) => {
      const b = button(s, 0, 0, bw, 16, label, fn, { variant });
      b.container.setDepth(203).setScale(k);
      pinToCamera(s, b.container, ox + 20 * k, oy + (32 + i * 20) * k);
      this.layer.push(b.container);
    });
  }

  /** Open the Fish Journal on top; this scene is paused for real until it closes. */
  private openJournal(): void {
    const s = this.scene;
    s.scene.pause();
    s.scene.launch('FishJournal', { returnTo: s.scene.key, overlay: true });
  }

  private clear(): void {
    this.layer.forEach((o) => o.destroy());
    this.layer = [];
  }

  resume(): void {
    if (!this.paused) return;
    this.paused = false;
    this.scene.time.paused = false;
    this.scene.tweens.resumeAll();
    this.clear();
  }
}
