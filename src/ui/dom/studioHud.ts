// What the three paint studios' HUDs have in common: the tray, the footer, the card that asks a question, and the gamepad's highlight,
// which the D-pad walks over everything the mouse could click while the left stick moves the brush.
import type Phaser from 'phaser';
import { prompt, type Prompt } from './prompts';
import { openSheet } from '../actions';
import { closestSpot, controlsIn, nextSpot, type Box, type Dir } from './focus';
import type { PaintTray } from './paintTray';
import { sheetFoot } from './sheetFoot';
import { Tip } from './tip';
import { h, mountSceneUi } from './UiOverlay';

const spot = (el: HTMLElement) => ({ box: el.getBoundingClientRect() as Box });

/** A gamepad glyph pinned to the corner of its button. It takes no room, so nothing moves when it shows. */
export function badge(p: Prompt): HTMLElement { const b = prompt(p, { key: '' }); b.classList.add('sf-badge'); return b; }
export function badged<T extends HTMLElement>(el: T, p: Prompt): T { el.append(badge(p)); return el; }

/** What the sticks and the trigger do, above the tray. Only a gamepad needs telling, and only with one is it shown. */
export const legend = (): HTMLElement => h('p', { class: 'sf-legend', 'aria-hidden': 'true' },
  ...([['stick', 'Brush'], ['paint', 'Paint, harder is thicker'], ['swatchUp', 'Pick'], ['usePaint', 'Use']] as const).map(([id, does]) => h('span', {}, prompt(`studio.paint/${id}`, { key: '' }), does)));

export abstract class StudioHud<S extends string> {
  protected readonly layer: HTMLElement;
  protected hud = h('div', { class: 'sf-hud' });
  abstract readonly tray: PaintTray<S>;
  protected card: HTMLElement | null = null;
  private giveBack: (() => void) | null = null;
  private lit: HTMLElement | null = null;
  private litBox: Box | null = null;
  private readonly tip: Tip;

  constructor(private scene: Phaser.Scene, className: string) {
    this.layer = mountSceneUi(scene, 'boathouse', className);
    this.tip = new Tip(this.layer, this.hud);
    scene.events.once('shutdown', () => { this.release(); this.tip.stop(); });
  }

  /** The way out, what the tray does to the whole picture, and the button that ends the job. */
  protected foot(back: HTMLElement, main: HTMLElement): HTMLElement {
    const foot = sheetFoot(badged(back, 'studio.paint/leave'), main, ...this.tray.wholes);
    foot.classList.add('sf-foot');
    return foot;
  }

  // ---------- the gamepad's highlight ----------

  /** Everything the highlight may land on. */
  protected reach(): HTMLElement[] { return controlsIn(this.hud); }

  /** Put the highlight on something that is showing: where it was, or near it, or on the paint in hand. */
  settle(): HTMLElement | null {
    if (this.lit?.isConnected && this.lit.checkVisibility()) return this.lit;
    const all = this.reach();
    if (!all.length) return null;
    const near = this.litBox && all[closestSpot(this.litBox, all.map(spot))];
    this.light(near ?? all.find((el) => el === this.tray.paintInHand) ?? all.find((el) => el.matches('.sf-opt[aria-pressed="true"]')) ?? all[0]);
    return this.lit;
  }
  protected light(el: HTMLElement): void {
    this.lit?.classList.remove('is-lit');
    this.lit = el;
    this.litBox = el.getBoundingClientRect();
    el.classList.add('is-lit');
    this.tip.light(el);
  }

  /** Move the highlight. A paint it lands on is in hand at once, and on the opacity slider left and right slide it. */
  walk(dir: Dir): void {
    const was = this.lit, at = this.settle();
    if (!at || at !== was) return;
    if (this.tray.isSlider(at) && (dir === 'left' || dir === 'right')) { this.tray.stepOpacity(dir === 'left' ? -1 : 1); return; }
    const all = this.reach().filter((el) => el !== at), to = all[nextSpot(at.getBoundingClientRect(), all.map(spot), dir)];
    if (!to) return;
    this.light(to);
    if (this.tray.isPaint(to)) to.click();
  }
  /** Press what is lit. False when it is already in hand, so the press is free to stamp. */
  use(): boolean {
    const at = this.settle();
    if (!at || this.tray.inHand(at)) return false;
    if (!at.matches(':disabled')) at.click();
    return true;
  }
  /** Y: Restore all or Paint to match. With nothing chosen to match, point at the choices. */
  big(): void {
    const first = this.tray.pressBig();
    if (first) this.light(first);
  }

  // ---------- keys ----------

  /** Space on a focused button presses it. Returns false when no button of ours has focus. */
  pressFocused(): boolean {
    const at = document.activeElement;
    if (!(at instanceof HTMLButtonElement) || !at.closest('.ui-layer[data-scene]')) return false;
    at.click();
    return true;
  }
  dropFocus(): void { const at = document.activeElement; if (at instanceof HTMLElement && this.layer.contains(at)) at.blur(); }

  // ---------- cards ----------

  /** Put a card up in front of everything, with the controls to itself. */
  protected showCard(card: HTMLElement, back: () => void): void {
    this.closeCard();
    this.hud.inert = true;
    this.card = card;
    this.layer.append(card);
    this.tip.update();
    this.giveBack = openSheet({ step: 'sheet.open', el: card, scene: this.scene, on: (e) => { if (e.id === 'back' && e.down) back(); } });
  }
  closeCard(): void { this.release(); this.card?.remove(); this.card = null; this.hud.inert = false; this.tip.update(); }
  private release(): void { this.giveBack?.(); this.giveBack = null; }
}
