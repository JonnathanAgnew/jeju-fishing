import Phaser from 'phaser';
import { SAVE_KEY } from '../config/gameConfig';
import { SaveSystem } from '../state/SaveSystem';
import { GameState, state } from '../state/GameState';
import { audio } from '../systems/AudioManager';
import { goTo, money, onKey } from '../ui/widgets';
import { createFloridaLake } from '../ui/lake/lakeArt';
import { glassButton, glassSwitch, h, mountSceneUi } from '../ui/dom/UiOverlay';
import { setUiScaleIndex, uiScaleIndex, uiScaleLabel } from '../ui/uiScale';

/** Gear icon (inline SVG, so it stays sharp at any DPI). */
function gearIcon(): SVGSVGElement {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('fill', 'none');
  svg.setAttribute('stroke', 'currentColor');
  svg.setAttribute('stroke-width', '1.9');
  svg.setAttribute('stroke-linecap', 'round');
  svg.setAttribute('stroke-linejoin', 'round');
  const p = document.createElementNS(ns, 'path');
  p.setAttribute('d', 'M12 15.2a3.2 3.2 0 1 0 0-6.4 3.2 3.2 0 0 0 0 6.4Z M19.4 13.5a7.6 7.6 0 0 0 0-3l2-1.6-2-3.4-2.4 1a7.6 7.6 0 0 0-2.6-1.5L14 2.5h-4l-.4 2.5A7.6 7.6 0 0 0 7 6.5l-2.4-1-2 3.4 2 1.6a7.6 7.6 0 0 0 0 3l-2 1.6 2 3.4 2.4-1a7.6 7.6 0 0 0 2.6 1.5l.4 2.5h4l.4-2.5a7.6 7.6 0 0 0 2.6-1.5l2.4 1 2-3.4-2-1.6Z');
  svg.append(p);
  return svg;
}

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

    this.buildUi();
  }

  /**
   * Title UI in HTML glass (theme-lake-dusk) over the pixel-art lake. Nothing sits in the middle of
   * the frame, so the sunset, its reflection, the cypress skyline and the boats stay clear.
   */
  private buildUi(): void {
    const layer = mountSceneUi(this, 'lake-dusk', 'title-ui');

    // Top center: the wordmark and its tagline pill.
    layer.append(h('div', { class: 'title-head' },
      h('h1', { class: 'wordmark' }, 'Jeju Fishing'),
      h('div', { class: 'glass glass-pill tagline' }, 'Catch it at dawn. Grill it by moonlight.')));

    // Top right: settings gear (popover) and the version pill.
    const settings = this.buildSettings();
    const gear = glassButton(h('span', { 'aria-hidden': 'true' }, gearIcon()), () => toggleSettings(), { variant: 'icon', class: 'gear', ariaLabel: 'Settings' });
    gear.setAttribute('aria-haspopup', 'dialog');
    gear.setAttribute('aria-expanded', 'false');
    const toggleSettings = (open = settings.hidden) => {
      settings.hidden = !open;
      gear.setAttribute('aria-expanded', String(open));
    };
    layer.append(h('div', { class: 'corner' }, gear, h('div', { class: 'glass glass-pill version' }, 'v0.6 Alpha')), settings);
    // Click anywhere else closes the popover.
    const outside = (e: PointerEvent) => {
      if (!settings.hidden && !settings.contains(e.target as Node) && !gear.contains(e.target as Node)) toggleSettings(false);
    };
    window.addEventListener('pointerdown', outside, true);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => window.removeEventListener('pointerdown', outside, true));

    // Left: floating pills, no card behind them.
    const hasSave = SaveSystem.hasSave();
    let summary: string | null = null;
    if (hasSave) {
      const probe = new GameState();
      try {
        const raw = localStorage.getItem(SAVE_KEY);
        if (raw) probe.fromSave(JSON.parse(raw));
        summary = `Day ${probe.day} · ${money(probe.money)} in the jar`;
      } catch { /* ignore */ }
    }
    const menu = h('nav', { class: 'menu', 'aria-label': 'Main menu' });
    if (hasSave) {
      menu.append(glassButton([h('span', { class: 'tri', 'aria-hidden': 'true' }, '▶'), 'Continue'], () => this.continueGame(), { variant: 'primary' }));
      if (summary) menu.append(h('div', { class: 'jar' }, summary));
    }
    // With a save, Continue is the main action; otherwise New Game is.
    menu.append(glassButton('New Game', () => this.newGame(), { variant: hasSave ? 'glass' : 'primary' }));
    layer.append(menu);

    // Bottom: controls hint (key names in gold) and the credit.
    layer.append(h('div', { class: 'foot' },
      h('div', { class: 'glass glass-pill hint' },
        'Hold ', h('b', {}, 'Space'), ' or ', h('b', {}, 'click'), ' to drop · Release to reel · ', h('b', {}, 'A/D'), ' steers'),
      h('div', { class: 'glass glass-pill credit' }, h('span', { class: 'spark', 'aria-hidden': 'true' }, '✦'), 'Vibe Coded by Jay Jay')));

    onKey(this, (e) => {
      if (e.code === 'Escape') toggleSettings(false);
      else if ((e.code === 'Enter' || e.code === 'NumpadEnter') && hasSave && !(document.activeElement instanceof HTMLButtonElement)) this.continueGame();
    });
  }

  /** Sound / Music / UI Scale, right from the title. */
  private buildSettings(): HTMLElement {
    const scaleBtn = h('button', { type: 'button', class: 'g-cycle', 'aria-label': 'UI scale' }, uiScaleLabel());
    scaleBtn.addEventListener('click', (e) => {
      if (e.detail > 0) scaleBtn.blur();
      setUiScaleIndex(uiScaleIndex() + 1);
      scaleBtn.textContent = uiScaleLabel();
    });
    const panel = h('div', { class: 'glass settings', role: 'dialog', 'aria-label': 'Settings' },
      h('h2', {}, 'Settings'),
      glassSwitch('Sound', () => !audio.sfxMuted, (on) => audio.setSfxMuted(!on)),
      glassSwitch('Music', () => !audio.musicMuted, (on) => audio.setMusicMuted(!on)),
      h('div', { class: 'g-divider' }),
      h('div', { class: 'g-row' }, h('span', { class: 'g-row__label' }, 'UI scale'), scaleBtn));
    panel.hidden = true;
    return panel;
  }

  private newGame(): void {
    state.newGame();
    SaveSystem.save();
    // New fishers start at the avatar screen, then the morning vignette.
    goTo(this, 'AvatarCustomize', { returnTo: 'Transition', returnData: { kind: 'morning', next: 'Fishing' }, newGame: true });
  }

  /** Continue picks up where you left: the Harbor Shop if you quit from there, else the next morning. */
  private continueGame(): void {
    if (!SaveSystem.load()) return;
    if (state.resumeAt === 'harbor') goTo(this, 'UpgradeShop');
    else goTo(this, 'Transition', { kind: 'morning', next: 'Fishing' });
  }
}
