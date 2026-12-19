// Pause overlay for Day and Night: Esc / P / HUD button. Freezes the scene clock and tweens.
// Holds the settings too: sound, music, UI scale, plus the Fish Journal and Return to title.
import Phaser from 'phaser';
import { COLORS, GAME_HEIGHT, GAME_WIDTH, PALETTE } from '../config/gameConfig';
import { audio, VOLUME_STEP } from '../systems/AudioManager';
import { onUiScale, setUiScaleIndex, uiScale, uiScaleIndex, uiScaleLabel } from './uiScale';
import { button, goTo, pinToCamera, stonePanel, text, type Button } from './widgets';

export class PauseMenu {
  paused = false;
  private layer: Phaser.GameObjects.GameObject[] = [];
  private hudBtn: Button;
  private moveHudBtn: (x: number, y: number) => void;

  /** canPause: return false to ignore the toggle (e.g. during the briefing or a scene transition). */
  constructor(private scene: Phaser.Scene, private canPause: () => boolean = () => true) {
    // Small HUD button, bottom-left corner.
    this.hudBtn = button(scene, 4, GAME_HEIGHT - 20, 18, 16, 'II', () => this.toggle(), { color: PALETTE.foam });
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
    const dim = s.add.graphics().setScrollFactor(0).setDepth(201);
    dim.fillStyle(PALETTE.basaltDark, 0.65).fillRect(0, 0, GAME_WIDTH, GAME_HEIGHT);
    this.layer.push(blocker, dim);

    // Panel content in local coordinates, scaled as one group around the screen center.
    const w = 180, h = 170;
    const ox = GAME_WIDTH / 2 - (w * k) / 2, oy = GAME_HEIGHT / 2 - (h * k) / 2;
    const panel = s.add.container(0, 0).setScrollFactor(0, 0, true).setDepth(202);
    const g = s.add.graphics();
    stonePanel(g, 0, 0, w, h);
    g.fillStyle(PALETTE.tangerine).fillRect(1, 1, w - 2, 2);
    panel.add([g, text(s, w / 2, 16, 'Paused', { scale: 2, origin: [0.5, 0.5] }),
      text(s, w / 2, h - 9, 'Esc or P to resume', { color: COLORS.dim, origin: [0.5, 0.5] })]);
    panel.setScale(k);
    pinToCamera(s, panel, ox, oy);
    this.layer.push(panel);

    const bw = w - 40;
    const pct = (v: number) => `${Math.round(v * 100)}%`;
    // Sound and Music rows: the wide button mutes/unmutes, the small - / + buttons set the volume.
    type Row = { label: string; fn: () => void; color?: number; vol?: { get: () => number; set: (v: number) => void } };
    const rows: Row[] = [
      { label: 'Resume', fn: () => this.resume() },
      { label: 'Fish journal', fn: () => this.openJournal(), color: PALETTE.foam },
      {
        label: `Sound: ${audio.sfxMuted ? 'off' : pct(audio.sfxVolume)}`, color: PALETTE.foam,
        fn: () => { audio.setSfxMuted(!audio.sfxMuted); this.build(); },
        vol: { get: () => audio.sfxVolume, set: (v) => { audio.setSfxMuted(false); audio.setSfxVolume(v); } },
      },
      {
        label: `Music: ${audio.musicMuted ? 'off' : pct(audio.musicVolume)}`, color: PALETTE.foam,
        fn: () => { audio.setMusicMuted(!audio.musicMuted); this.build(); },
        vol: { get: () => audio.musicVolume, set: (v) => { audio.setMusicMuted(false); audio.setMusicVolume(v); } },
      },
      { label: `UI: ${uiScaleLabel()}`, fn: () => { setUiScaleIndex(uiScaleIndex() + 1); this.build(); }, color: PALETTE.canola },
      { label: 'Return to title', fn: () => { this.resume(); audio.stopLoops(); goTo(s, 'Title'); }, color: COLORS.red },
    ];
    const place = (b: Button, x: number, y: number) => {
      b.container.setDepth(203).setScale(k);
      pinToCamera(s, b.container, ox + x * k, oy + y * k);
      this.layer.push(b.container);
    };
    rows.forEach((r, i) => {
      const y = 32 + i * 20;
      const opts = r.color !== undefined ? { color: r.color } : {};
      if (!r.vol) { place(button(s, 0, 0, bw, 16, r.label, r.fn, opts), 20, y); return; }
      const vol = r.vol;
      const step = (d: number) => { vol.set(Math.max(0, Math.min(1, vol.get() + d))); this.build(); };
      place(button(s, 0, 0, bw - 40, 16, r.label, r.fn, opts), 20, y);
      const minus = button(s, 0, 0, 18, 16, '-', () => step(-VOLUME_STEP), opts);
      const plus = button(s, 0, 0, 18, 16, '+', () => step(VOLUME_STEP), opts);
      minus.setEnabled(vol.get() > 0);
      plus.setEnabled(vol.get() < 1);
      place(minus, 20 + bw - 38, y);
      place(plus, 20 + bw - 18, y);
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
