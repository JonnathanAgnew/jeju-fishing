// The HUD for painting a boat's hull or flag: the tray both other studios use, one line of help, and the two ways out.
import type Phaser from 'phaser';
import { STAMPS, type BrushId } from '../../config/surfboardData';
import { TRUCK_DECALS, type DecalId } from '../../config/truckStudioData';
import { decalThumb } from '../paint/patterns';
import { PaintTray, type PaintMode, type TrayHooks } from './paintTray';
import { glassButton, h, mountSceneUi } from './UiOverlay';
import './boatStudio.css';

export interface BoatStudioHooks extends TrayHooks<DecalId> {
  onSource(i: number): void; onMatch(): void; onSave(): void; onLeave(): void;
  /** The answers to "Leave without saving?". */
  onStay(): void; onSaveAndLeave(): void; onDrop(): void;
}

export class BoatStudioOverlay {
  private layer: HTMLElement;
  private hud: HTMLElement;
  private help = h('p', { class: 'bs-help', 'aria-live': 'polite' });
  private tray: PaintTray<DecalId>;
  private saveBtn: HTMLButtonElement;
  private card: HTMLElement | null = null;

  constructor(scene: Phaser.Scene, o: { opacity: number; sources: { name: string; art: HTMLElement }[] }, private hooks: BoatStudioHooks) {
    this.layer = mountSceneUi(scene, 'boathouse', 'surf-ui boat-studio-ui');
    this.tray = new PaintTray<DecalId>({
      patterns: 'Patterns, all over', stampTitle: 'Decals', opacity: o.opacity,
      stamps: [...STAMPS, ...TRUCK_DECALS].map((d) => ({ ...d, art: decalThumb(d.id) })),
      match: { sources: o.sources, none: 'Buy the Food Truck or save a surfboard, and match it here.', onSource: (i) => hooks.onSource(i), onMatch: () => hooks.onMatch() },
    }, hooks);
    this.saveBtn = glassButton('Save look', () => hooks.onSave(), { variant: 'primary', class: 'bs-save' });
    this.hud = h('div', { class: 'sf-hud' }, this.help,
      h('div', { class: 'sf-exits' }, this.saveBtn, glassButton('Leave', () => hooks.onLeave(), { class: 'sf-leave' })),
      h('section', { class: 'glass sf-box ui-interactive', 'data-tray': 'paint', 'aria-label': 'Paint' }, this.tray.root));
    this.hud.hidden = true;
    this.layer.append(this.hud);
  }

  show(on: boolean): void { this.hud.hidden = !on; }
  tool(brush: BrushId, decal: DecalId | null, mode: PaintMode, paint: number): void { this.tray.tool(brush, decal, mode, paint); }
  state(s: { canUndo: boolean; painted: boolean; changed: boolean }): void { this.tray.history(s.canUndo, s.painted); this.saveBtn.disabled = !s.changed; }
  matched(source: number, front: number[]): void { this.tray.matched(source, front); }
  say(text: string): void { this.help.textContent = text; }

  pressBrush(i: number): void { this.tray.pressBrush(i); }
  pressEraser(): void { this.tray.pressEraser(); }
  stepOpacity(by: number): void { this.tray.stepOpacity(by); }
  dropFocus(): void { const at = document.activeElement; if (at instanceof HTMLElement && this.layer.contains(at)) at.blur(); }

  askLeave(): void {
    this.closeCard();
    this.hud.inert = true;
    this.card = h('section', { class: 'glass sf-card sf-card--ask', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Leave without saving?' },
      h('h2', {}, 'Leave without saving?'),
      h('p', {}, 'The hull and flag will go back to the last look you saved.'),
      h('div', { class: 'sf-actions' },
        glassButton('Save look', () => this.hooks.onSaveAndLeave(), { variant: 'primary', class: 'sf-main' }),
        glassButton('Keep painting', () => this.hooks.onStay()),
        glassButton('Leave', () => this.hooks.onDrop(), { variant: 'danger' })));
    this.layer.append(this.card);
    this.card.querySelector<HTMLElement>('.sf-main')!.focus({ preventScroll: true });
  }
  closeCard(): void { this.card?.remove(); this.card = null; this.hud.inert = false; }
}
