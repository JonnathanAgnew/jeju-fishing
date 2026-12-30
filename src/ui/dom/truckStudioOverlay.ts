// The paint studio's HUD: the paint tray along the bottom, one line of help, and the two ways out.
import type Phaser from 'phaser';
import { STAMPS, type BrushId } from '../../config/surfboardData';
import { TRUCK_DECALS, type DecalId } from '../../config/truckStudioData';
import { decalThumb } from '../paint/patterns';
import { PaintTray, type PaintMode, type TrayHooks } from './paintTray';
import { glassButton, h, mountSceneUi } from './UiOverlay';
import './truckStudioOverlay.css';

export interface StudioHooks extends TrayHooks<DecalId> {
  onSand(): void; onRestore(): void; onSave(): void; onLeave(): void;
  /** The answers to "Leave without saving?". */
  onStay(): void; onSaveAndLeave(): void; onDrop(): void;
}

export class TruckStudioOverlay {
  private layer: HTMLElement;
  private hud: HTMLElement;
  private help = h('p', { class: 'tp-help', 'aria-live': 'polite' }, 'Sand off the rust, or paint right over it.');
  private tray: PaintTray<DecalId>;
  private saveBtn: HTMLButtonElement;
  private card: HTMLElement | null = null;

  constructor(scene: Phaser.Scene, opacity: number, private hooks: StudioHooks) {
    this.layer = mountSceneUi(scene, 'boathouse', 'surf-ui truck-studio-ui');
    this.tray = new PaintTray<DecalId>({
      patterns: 'Patterns, whole truck', stampTitle: 'Decals', opacity,
      stamps: [...STAMPS, ...TRUCK_DECALS].map((d) => ({ ...d, art: decalThumb(d.id) })),
      sanding: { onSand: () => hooks.onSand(), onRestore: () => hooks.onRestore() },
    }, hooks);
    this.saveBtn = glassButton('Save look', () => hooks.onSave(), { variant: 'primary', class: 'tp-save' });
    this.hud = h('div', { class: 'sf-hud' }, this.help,
      h('div', { class: 'sf-exits' }, this.saveBtn, glassButton('Leave', () => hooks.onLeave(), { class: 'sf-leave tp-leave' })),
      h('section', { class: 'glass sf-box ui-interactive', 'data-tray': 'paint', 'aria-label': 'Paint' }, this.tray.root));
    this.layer.append(this.hud);
  }

  tool(brush: BrushId, decal: DecalId | null, mode: PaintMode, paint: number): void { this.tray.tool(brush, decal, mode, paint); }
  state(s: { canUndo: boolean; painted: boolean; worn: boolean; changed: boolean }): void { this.tray.history(s.canUndo, s.painted, s.worn); this.saveBtn.disabled = !s.changed; }
  say(text: string): void { this.help.textContent = text; }

  pressBrush(i: number): void { this.tray.pressBrush(i); }
  pressEraser(): void { this.tray.pressEraser(); }
  pressSanding(): void { this.tray.pressSanding(); }
  stepOpacity(by: number): void { this.tray.stepOpacity(by); }
  /** Space on a focused button presses it. Returns false when no button of ours has focus. */
  pressFocused(): boolean {
    const at = document.activeElement;
    if (!(at instanceof HTMLButtonElement) || !this.layer.contains(at)) return false;
    at.click();
    return true;
  }
  dropFocus(): void { const at = document.activeElement; if (at instanceof HTMLElement && this.layer.contains(at)) at.blur(); }

  askLeave(): void {
    this.closeCard();
    this.hud.inert = true;
    this.card = h('section', { class: 'glass sf-card sf-card--ask', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Leave without saving?' },
      h('h2', {}, 'Leave without saving?'),
      h('p', {}, 'The truck will go back to the last look you saved.'),
      h('div', { class: 'sf-actions' },
        glassButton('Save look', () => this.hooks.onSaveAndLeave(), { variant: 'primary', class: 'sf-main' }),
        glassButton('Keep painting', () => this.hooks.onStay()),
        glassButton('Leave', () => this.hooks.onDrop(), { variant: 'danger', class: 'tp-drop' })));
    this.layer.append(this.card);
    this.card.querySelector<HTMLElement>('.sf-main')!.focus({ preventScroll: true });
  }
  closeCard(): void { this.card?.remove(); this.card = null; this.hud.inert = false; }
}
