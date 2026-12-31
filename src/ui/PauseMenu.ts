// Pause overlay for Day, Night and the Harbor: Esc / P / HUD button. Freezes the scene clock and tweens.
// Holds the settings too: sound, music, UI scale, plus the Fish Journal, Photo Mode, the cutscenes and Return to title.
// Drawn in HTML Liquid Glass over the canvas (themed per scene); the DOM layer hides itself while the
// Fish Journal or a replayed cutscene is on top and is removed when the scene shuts down. While open, the layer stacks
// above every other DOM layer (.is-open in glass.css) and the rest of the UI is inert.
import Phaser from 'phaser';
import { audio } from '../systems/AudioManager';
import { setUiScaleIndex, uiScaleIndex, uiScaleLabel } from './uiScale';
import { COPY } from '../config/copy';
import { titleQuestion } from '../systems/LeavingDay';
import { state } from '../state/GameState';
import { goTo } from './widgets';
import { replayList } from './dom/replayList';
import { graphicsRow } from './dom/graphicsRow';
import { openPhotoMode } from './photo/photoMode';
import { openControlsGuide } from './dom/controlsGuide';
import { padRows } from './dom/padRows';
import { prompt } from './dom/prompts';
import { askFirst } from './dom/askFirst';
import { sheetFoot } from './dom/sheetFoot';
import { device, openSheet, stepOf } from './actions';
import { glassButton, glassSwitch, h, mountSceneUi, uiRoot, type GlassTheme } from './dom/UiOverlay';

const THEMES: Record<string, GlassTheme> = { Cooking: 'ember', UpgradeShop: 'boathouse' };

function pauseIcon(): SVGSVGElement {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('fill', 'currentColor');
  for (const x of ['6.5', '13.5']) {
    const r = document.createElementNS(ns, 'rect');
    r.setAttribute('x', x); r.setAttribute('y', '5'); r.setAttribute('width', '4'); r.setAttribute('height', '14'); r.setAttribute('rx', '1.4');
    svg.append(r);
  }
  return svg;
}

export class PauseMenu {
  paused = false;
  /** The replay list is up in place of the menu. */
  private listing = false;
  private layer: HTMLElement;
  private scrim: HTMLElement | null = null;
  private giveBack: (() => void) | null = null;
  private replaysBtn: HTMLButtonElement | null = null;
  private readonly theme: GlassTheme;

  /**
   * canPause: return false to ignore the toggle (e.g. during the briefing or a scene transition).
   * buttonHost: put the pause button in this element (e.g. a header) instead of the bottom-left corner.
   */
  constructor(private scene: Phaser.Scene, private canPause: () => boolean = () => true, buttonHost?: HTMLElement) {
    this.theme = THEMES[scene.scene.key] ?? 'nautical';
    this.layer = mountSceneUi(scene, this.theme, 'pause-ui');
    const hud = glassButton(pauseIcon(), () => this.toggle(), { variant: 'icon', class: 'pause-hud', ariaLabel: 'Pause (Esc or P)' });
    (buttonHost ?? this.layer).append(hud);
  }

  toggle(): void {
    if (this.listing) this.closeReplays();
    else if (this.paused) this.resume();
    else if (this.canPause()) this.pause();
  }

  private pause(): void {
    const s = this.scene;
    this.paused = true;
    s.time.paused = true;
    s.tweens.pauseAll();
    audio.stopLoops();
    this.giveBack = openSheet({
      scene: s,
      step: () => (this.listing ? 'replays.list' : 'pause.menu'), el: this.layer,
      on: (e) => { if (e.id === 'back' && e.down) this.toggle(); },
    });
    this.build();
    this.cover(true);
  }

  /** Lift the menu over every other DOM layer and make those layers inert (no clicks, no Tab stops). */
  private cover(on: boolean): void {
    this.layer.classList.toggle('is-open', on);
    for (const el of uiRoot().children) if (el !== this.layer) el.toggleAttribute('inert', on);
  }

  private build(): void {
    this.listing = false;
    this.scrim?.remove();
    const scaleBtn = h('button', { type: 'button', class: 'g-cycle', 'aria-label': 'UI scale' }, uiScaleLabel());
    scaleBtn.addEventListener('click', (e) => {
      if (e.detail > 0) scaleBtn.blur();
      setUiScaleIndex(uiScaleIndex() + 1);
      scaleBtn.textContent = uiScaleLabel();
    });
    this.replaysBtn = glassButton('Replay cutscenes', () => this.openReplays());
    const resumeBtn = glassButton(['Resume', prompt('pause.menu/back')], () => this.resume(), { variant: 'primary', ariaLabel: 'Resume' });
    const titleBtn = glassButton('Return to Title', () => this.leave(titleBtn));
    const sheet = h('div', { class: 'glass sheet', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Paused' },
      h('h2', {}, 'Paused'),
      h('div', { class: 'pair' }, glassButton(COPY.journal, () => this.openJournal()), glassButton('Photo Mode', () => openPhotoMode())),
      h('div', { class: 'pair' }, glassButton('Controls', () => openControlsGuide(this.layer, stepOf(this.scene))), this.replaysBtn),
      h('div', { class: 'g-divider' }),
      glassSwitch('Sound', () => !audio.sfxMuted, (on) => audio.setSfxMuted(!on)),
      glassSwitch('Music', () => !audio.musicMuted, (on) => audio.setMusicMuted(!on)),
      h('div', { class: 'g-row' }, h('span', { class: 'g-row__label' }, 'UI scale'), scaleBtn),
      graphicsRow(),
      ...padRows(),
      // The save buttons belong here, side by side in one `pair`: the sheet has room for that one row at every UI Scale.
      h('div', { class: 'g-divider' }),
      sheetFoot(titleBtn, resumeBtn));
    // The scrim swallows clicks so nothing in the paused scene underneath can be pressed.
    this.scrim = h('div', { class: 'scrim' }, sheet);
    this.layer.append(this.scrim);
    resumeBtn.focus({ preventScroll: true });
  }

  /** To the title, asking first where a day or a night would be lost. */
  private leave(from: HTMLButtonElement): void {
    const go = () => { this.resume(); audio.stopLoops(); goTo(this.scene, 'Title'); };
    const q = titleQuestion(this.scene.scene.key, state);
    if (q) askFirst(this.scene, this.theme, q, go, () => from.focus({ preventScroll: true })); else go();
  }

  /** Open the Fish Journal on top; this scene is paused for real until it closes (the layer hides meanwhile). */
  private openJournal(): void {
    const s = this.scene;
    s.scene.pause();
    s.scene.launch('FishJournal', { returnTo: s.scene.key, overlay: true });
  }

  private openReplays(): void {
    this.listing = true;
    const list = replayList(this.scene, () => this.closeReplays());
    this.scrim!.replaceChildren(list);
    list.querySelector('button')!.focus({ preventScroll: true });
  }

  /** Back to the menu. The pad's ring goes back to the button that opened the list. */
  private closeReplays(): void {
    this.build();
    if (device.now === 'pad') this.replaysBtn?.focus({ preventScroll: true });
  }

  resume(): void {
    if (!this.paused) return;
    this.paused = this.listing = false;
    this.cover(false);
    this.giveBack?.(); this.giveBack = null;
    this.scene.time.paused = false;
    this.scene.tweens.resumeAll();
    if (this.scrim?.contains(document.activeElement)) (document.activeElement as HTMLElement).blur();
    this.scrim?.remove();
    this.scrim = null;
  }
}
