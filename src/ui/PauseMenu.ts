// Pause overlay for Day and Night: Esc / P / HUD button. Freezes the scene clock and tweens.
// Holds the settings too: sound, music, UI scale, plus the Fish Journal and Return to title.
// Drawn in HTML Liquid Glass over the canvas (nautical by day, ember at the grill); the DOM layer
// hides itself while the Fish Journal is open on top and is removed when the scene shuts down.
import Phaser from 'phaser';
import { audio } from '../systems/AudioManager';
import { setUiScaleIndex, uiScaleIndex, uiScaleLabel } from './uiScale';
import { goTo } from './widgets';
import { graphicsRow } from './dom/graphicsRow';
import { glassButton, glassSwitch, h, mountSceneUi, type GlassTheme } from './dom/UiOverlay';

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
  private layer: HTMLElement;
  private scrim: HTMLElement | null = null;

  /** canPause: return false to ignore the toggle (e.g. during the briefing or a scene transition). */
  constructor(private scene: Phaser.Scene, private canPause: () => boolean = () => true) {
    const theme: GlassTheme = scene.scene.key === 'Cooking' ? 'ember' : 'nautical';
    this.layer = mountSceneUi(scene, theme, 'pause-ui');
    const hud = glassButton(pauseIcon(), () => this.toggle(), { variant: 'icon', class: 'pause-hud', ariaLabel: 'Pause (Esc or P)' });
    this.layer.append(hud);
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

  private build(): void {
    this.scrim?.remove();
    const scaleBtn = h('button', { type: 'button', class: 'g-cycle', 'aria-label': 'UI scale' }, uiScaleLabel());
    scaleBtn.addEventListener('click', (e) => {
      if (e.detail > 0) scaleBtn.blur();
      setUiScaleIndex(uiScaleIndex() + 1);
      scaleBtn.textContent = uiScaleLabel();
    });
    const resumeBtn = glassButton('Resume', () => this.resume(), { variant: 'primary' });
    const sheet = h('div', { class: 'glass sheet', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Paused' },
      h('h2', {}, 'Paused'),
      resumeBtn,
      glassButton('Fish Journal', () => this.openJournal()),
      h('div', { class: 'g-divider' }),
      glassSwitch('Sound', () => !audio.sfxMuted, (on) => audio.setSfxMuted(!on)),
      glassSwitch('Music', () => !audio.musicMuted, (on) => audio.setMusicMuted(!on)),
      h('div', { class: 'g-row' }, h('span', { class: 'g-row__label' }, 'UI scale'), scaleBtn),
      graphicsRow(),
      h('div', { class: 'g-divider' }),
      glassButton('Return to Title', () => { this.resume(); audio.stopLoops(); goTo(this.scene, 'Title'); }, { variant: 'danger' }),
      h('div', { class: 'foot' }, h('b', {}, 'Esc'), ' or ', h('b', {}, 'P'), ' to resume'));
    // The scrim swallows clicks so nothing in the paused scene underneath can be pressed.
    this.scrim = h('div', { class: 'scrim' }, sheet);
    this.layer.append(this.scrim);
    resumeBtn.focus({ preventScroll: true });
  }

  /** Open the Fish Journal on top; this scene is paused for real until it closes (the layer hides meanwhile). */
  private openJournal(): void {
    const s = this.scene;
    s.scene.pause();
    s.scene.launch('FishJournal', { returnTo: s.scene.key, overlay: true });
  }

  resume(): void {
    if (!this.paused) return;
    this.paused = false;
    this.scene.time.paused = false;
    this.scene.tweens.resumeAll();
    if (this.scrim?.contains(document.activeElement)) (document.activeElement as HTMLElement).blur();
    this.scrim?.remove();
    this.scrim = null;
  }
}
