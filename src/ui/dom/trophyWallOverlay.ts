// The restaurant's trophy wall in HTML: a clear button over each mount, and the picked one up close on a card with its brass
// plate. The wall itself is scenery (ui/sushi/trophyWallArt.ts, render3d/SushiBackdrop3D.ts), so it stays in photos.
import type Phaser from 'phaser';
import { mountWords, type LegendMount } from '../../systems/LegendWall';
import { audio } from '../../systems/AudioManager';
import { mountAt } from '../sushi/layout';
import { CLOSE_UP, paintCloseUp } from '../sushi/trophyWallArt';
import { glassButton, h, mountSceneUi } from './UiOverlay';
import './trophyWallOverlay.css';

export interface TrophyWallHandlers {
  /** Whether the counter is free for a look at the wall. */
  canOpen(): boolean;
  /** The card went up or came down: the rest of the screen's HTML steps back while it is up. */
  shown(on: boolean): void;
}

export class TrophyWallOverlay {
  open = false;
  private layer: HTMLElement;
  private spots: HTMLElement;
  private veil: HTMLElement;
  private card: HTMLElement;
  private plate = h('div', { class: 'trophy-plate' });
  private closeBtn: HTMLButtonElement;
  private opener: HTMLElement | null = null;

  constructor(scene: Phaser.Scene, mounts: (LegendMount | null)[], private on: TrophyWallHandlers) {
    this.layer = mountSceneUi(scene, 'ember', 'trophy-ui');
    this.spots = h('div', { role: 'group', 'aria-label': 'Trophy wall' }, ...mounts.map((m, i) => {
      const { x, y, w, h: tall } = mountAt(i);
      const b = h('button', { type: 'button', class: 'trophy-spot', 'aria-label': mountWords(m).title, style: `--x:${x};--y:${y};--w:${w};--h:${tall}` });
      b.addEventListener('click', (e) => {
        if (e.detail > 0) b.blur();
        this.show(m, e.detail > 0 ? null : b);
      });
      return b;
    }));
    this.closeBtn = glassButton(['Close', h('kbd', { 'aria-hidden': 'true' }, 'Esc')], () => this.close(), { class: 'trophy-close', ariaLabel: 'Close' });
    this.card = h('div', { class: 'glass trophy-card', role: 'dialog', 'aria-modal': 'true' });
    this.veil = h('div', { class: 'trophy-veil ui-interactive', hidden: true }, this.card);
    this.veil.addEventListener('click', () => this.close());
    // Enter opens the card and lands on Close, so while it is still held its repeats must not press that.
    this.veil.addEventListener('keydown', (e) => { if (e.repeat && e.key === 'Enter') e.preventDefault(); });
    this.layer.append(this.spots, this.veil);
  }

  /** Off while something else has the screen. */
  setEnabled(on: boolean): void { this.spots.toggleAttribute('inert', !on); }

  private show(m: LegendMount | null, opener: HTMLElement | null): void {
    if (this.open || !this.on.canOpen()) return;
    this.open = true;
    this.opener = opener;
    const { title, lines } = mountWords(m), art = paintCloseUp(m);
    art.className = 'trophy-art';
    art.style.aspectRatio = `${CLOSE_UP.w} / ${CLOSE_UP.h}`;
    art.setAttribute('aria-hidden', 'true');
    this.plate.classList.toggle('is-bare', !m);
    this.plate.replaceChildren(h('h2', {}, title), h('p', {}, ...lines.map((l) => h('span', {}, l))));
    this.card.setAttribute('aria-label', [title, ...lines].join('. '));
    this.card.replaceChildren(art, this.plate, this.closeBtn);
    this.veil.hidden = false;
    this.layer.classList.add('is-open');
    this.setEnabled(false);
    this.on.shown(true);
    this.closeBtn.focus({ preventScroll: true });
    audio.click();
  }

  close(): void {
    if (!this.open) return;
    this.open = false;
    this.closeBtn.blur();
    this.veil.hidden = true;
    this.layer.classList.remove('is-open');
    this.setEnabled(true);
    this.on.shown(false);
    this.opener?.focus({ preventScroll: true });
  }

  /** A key from the scene's onKey(). True when the wall took it, so the counter must not. */
  key(code: string): boolean {
    const el = document.activeElement, mine = el instanceof HTMLButtonElement && this.layer.contains(el);
    if (this.open && code === 'Escape') { this.close(); return true; }
    if (!this.open && !(mine && (code === 'Space' || code === 'Enter'))) return false;
    // onKey() cancels Space, so a focused button never gets its own click from it. Enter still does.
    if (mine && code === 'Space') el.click();
    return true;
  }
}
