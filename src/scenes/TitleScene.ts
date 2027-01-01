import Phaser from 'phaser';
import { SaveSystem } from '../state/SaveSystem';
import { catLookOf } from '../systems/CatCare';
import { GameState, state } from '../state/GameState';
import { beginRun, continueTo } from '../systems/Cutscene';
import { audio } from '../systems/AudioManager';
import { openOldBox, withOldBox } from '../ui/oldBox';
import { sailedHome } from '../systems/GoldenRetirement';
import { goTo, money } from '../ui/widgets';
import { onAction, openSheet, setSteps } from '../ui/actions';
import { openControlsGuide } from '../ui/dom/controlsGuide';
import { padRows } from '../ui/dom/padRows';
import { prompt } from '../ui/dom/prompts';
import { VERSION_BADGE } from '../config/gameConfig';
import { boatLookOf } from '../ui/boat/boatLook';
import { createFloridaLake } from '../ui/lake/lakeArt';
import { graphicsRow } from '../ui/dom/graphicsRow';
import { glassButton, glassSwitch, h, mountSceneUi } from '../ui/dom/UiOverlay';
import { setUiScaleIndex, uiScaleIndex, uiScaleLabel } from '../ui/uiScale';
import { attachBackdrop, backdropModule, captureArt, showArt } from '../render3d/backdrop';
import type { HarborBackdrop3D, HarborState } from '../render3d/HarborBackdrop3D';

const TITLE_3D = backdropModule<HarborState>(() => import('../render3d/HarborBackdrop3D').then((m) => m.HarborBackdrop3D));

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

const depthOf = (o: Phaser.GameObjects.GameObject): number => (o as Phaser.GameObjects.Image).depth ?? 0;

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
    this.attach3d(captureArt(this, () => createFloridaLake(this)).objects);
    audio.setAmbient(null);
    audio.stopLoops();

    this.buildUi();
  }

  /**
   * The 3D harbor with your own boat, fisher and cat, over the 2D lake. The 3D code arrives a moment
   * after the first screen, so then a still of the lake fades out on top of the new set.
   */
  private attach3d(lake: Phaser.GameObjects.GameObject[]): void {
    const you = SaveSystem.peek() ?? Object.assign(new GameState(), { avatar: state.avatar });
    let opening = true;
    let still: Phaser.GameObjects.RenderTexture | null = null;
    attachBackdrop<HarborState, HarborBackdrop3D>(this, {
      module: TITLE_3D,
      state: () => ({
        mode: 'title', lanterns: you.keepsakes.lanterns, rodLevel: you.rodLevel, avatar: you.avatar, cat: catLookOf(you), surfboard: you.lastSurfboard, boards: you.savedSurfboards,
        boat: boatLookOf(you),
      }),
      on3d: (on) => {
        if (still) { this.tweens.killTweensOf(still); still.destroy(); still = null; }
        if (on && !opening) {
          const rt = still = this.add.renderTexture(0, 0, 480, 270).setOrigin(0).setDepth(100);
          rt.draw([...lake].sort((a, b) => depthOf(a) - depthOf(b)));
          // The delay lets the first 3D frames compile their shaders behind the still.
          this.tweens.add({ targets: rt, alpha: 0, delay: 250, duration: 900, ease: 'Sine.easeInOut', onComplete: () => { rt.destroy(); if (still === rt) still = null; } });
        }
        showArt(this, lake, !on);
      },
    });
    opening = false;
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
    const settings = this.buildSettings(() => openControlsGuide(layer, 'fishing.sea'));
    let giveBack: (() => void) | null = null;
    const gear = glassButton(h('span', { 'aria-hidden': 'true' }, gearIcon()), () => toggleSettings(), { variant: 'icon', class: 'gear', ariaLabel: 'Settings' });
    gear.setAttribute('aria-haspopup', 'dialog');
    gear.setAttribute('aria-expanded', 'false');
    const toggleSettings = (open = settings.hidden) => {
      settings.hidden = !open;
      gear.setAttribute('aria-expanded', String(open));
      if (open) giveBack ??= openSheet({ step: 'title.menu', el: settings, scene: this, on: (e) => { if (e.down && e.id === 'back') toggleSettings(false); } });
      else { giveBack?.(); giveBack = null; }
    };
    layer.append(h('div', { class: 'corner' }, gear, h('div', { class: 'glass glass-pill version' }, VERSION_BADGE)), settings);
    // Click anywhere else closes the popover.
    const outside = (e: PointerEvent) => {
      if (this.sys.isActive() && !settings.hidden && !settings.contains(e.target as Node) && !gear.contains(e.target as Node)) toggleSettings(false);
    };
    window.addEventListener('pointerdown', outside, true);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => window.removeEventListener('pointerdown', outside, true));

    // Left: floating pills, no card behind them.
    const hasSave = SaveSystem.hasSave();
    const probe = SaveSystem.peek();
    const summary = probe && `Day ${probe.day} · ${money(probe.money)} in the jar`;
    const menu = h('nav', { class: 'menu', 'aria-label': 'Main menu' });
    if (hasSave) {
      const go = glassButton([h('span', { class: 'tri', 'aria-hidden': 'true' }, '▶'), 'Continue'], () => this.continueGame(), { variant: 'primary' });
      menu.append(go);
      withOldBox(this, (box) => go.append(box.tinySun()), sailedHome(probe));
      if (summary) menu.append(h('div', { class: 'jar' }, summary));
    }
    // With a save, Continue is the main action; otherwise New Game is.
    menu.append(glassButton('New Game', () => this.newGame(), { variant: hasSave ? 'glass' : 'primary' }));
    layer.append(menu);

    // Bottom: controls hint (key names in gold) and the credit.
    layer.append(h('div', { class: 'foot' },
      h('div', { class: 'glass glass-pill hint' },
        'Hold ', prompt('fishing.sea/drop', { read: true }), ' to drop · Release to reel · ', prompt('fishing.sea/stick', { key: 'A/D', read: true }), ' steers'),
      h('div', { class: 'glass glass-pill credit' }, h('span', { class: 'spark', 'aria-hidden': 'true' }, '✦'), 'Vibe Coded by Jay Jay')));

    setSteps(this, () => 'title.menu');
    onAction(this, (e) => { if (e.down && e.id === 'continue' && hasSave && !(document.activeElement instanceof HTMLButtonElement)) this.continueGame(); });
  }

  /** The device's settings, right from the title. */
  private buildSettings(controls: () => void): HTMLElement {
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
      h('div', { class: 'g-row' }, h('span', { class: 'g-row__label' }, 'UI scale'), scaleBtn),
      graphicsRow(),
      h('div', { class: 'g-divider' }),
      ...padRows(),
      glassButton('Controls', controls));
    panel.hidden = true;
    return panel;
  }

  private newGame(): void {
    beginRun(state);
    SaveSystem.save();
    goTo(this, 'Cutscene', { id: 'intro' });
  }

  /** Continue picks up where you left: making your fisher, the cove or the Harbor if you quit from there, else the next morning. */
  private continueGame(): void {
    if (!SaveSystem.load()) return;
    // An older save keeps the trophies it was just given, so they are news only once.
    if (state.trophyNote) SaveSystem.save();
    if (state.resumeAt === 'shore') {
      const go = (key: string) => { if (this.sys.isActive()) goTo(this, key); };
      openOldBox(this).then((box) => go(box.SHORE), () => go('UpgradeShop'));
      return;
    }
    goTo(this, ...continueTo(state));
  }
}
