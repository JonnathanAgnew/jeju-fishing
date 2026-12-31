// The paint studio's HUD: the paint tray along the bottom, one line of help, and the footer.
import type Phaser from 'phaser';
import { COPY } from '../../config/copy';
import { STAMPS, type BrushId } from '../../config/surfboardData';
import { TRUCK_DECALS, type DecalId } from '../../config/truckStudioData';
import { decalThumb } from '../paint/patterns';
import { PaintTray, type PaintMode, type TrayHooks } from './paintTray';
import { sheetFoot } from './sheetFoot';
import { legend, StudioHud } from './studioHud';
import { glassButton, h } from './UiOverlay';
import './truckStudioOverlay.css';

export interface StudioHooks extends TrayHooks<DecalId> {
  onSand(): void; onRestore(): void; onSave(): void; onLeave(): void;
  /** The answers to "Leave without saving?". */
  onStay(): void; onSaveAndLeave(): void; onDrop(): void;
}

export class TruckStudioOverlay extends StudioHud<DecalId> {
  private help = h('p', { class: 'tp-help', 'aria-live': 'polite' }, 'Sand off the rust, or paint right over it.');
  readonly tray: PaintTray<DecalId>;
  private saveBtn: HTMLButtonElement;

  constructor(scene: Phaser.Scene, opacity: number, private hooks: StudioHooks) {
    super(scene, 'surf-ui truck-studio-ui');
    this.tray = new PaintTray<DecalId>({
      patterns: 'Patterns, whole truck', stampTitle: 'Decals', opacity,
      stamps: [...STAMPS, ...TRUCK_DECALS].map((d) => ({ ...d, art: decalThumb(d.id) })),
      sanding: { onSand: () => hooks.onSand(), onRestore: () => hooks.onRestore() },
    }, hooks);
    this.saveBtn = glassButton('Save look', () => hooks.onSave(), { variant: 'primary' });
    this.hud.append(this.help,
      h('section', { class: 'glass sf-box ui-interactive', 'data-tray': 'paint', 'aria-label': 'Paint' }, legend(), this.tray.root),
      this.foot(glassButton(COPY.toHarbor, () => hooks.onLeave()), this.saveBtn));
    this.layer.append(this.hud);
  }

  tool(brush: BrushId, decal: DecalId | null, mode: PaintMode, paint: number): void { this.tray.tool(brush, decal, mode, paint); this.settle(); }
  state(s: { canUndo: boolean; painted: boolean; worn: boolean; changed: boolean }): void { this.tray.history(s.canUndo, s.painted, s.worn); this.saveBtn.disabled = !s.changed; }
  say(text: string): void { this.help.textContent = text; }

  askLeave(): void {
    const card = h('section', { class: 'glass sf-card sf-card--ask', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Leave without saving?' },
      h('h2', {}, 'Leave without saving?'),
      h('p', {}, 'The truck will go back to the last look you saved.'),
      sheetFoot(glassButton('Keep painting', () => this.hooks.onStay()),
        glassButton('Save look', () => this.hooks.onSaveAndLeave(), { variant: 'primary', class: 'sf-main' }),
        glassButton('Leave', () => this.hooks.onDrop(), { variant: 'danger' })));
    this.showCard(card, () => this.hooks.onStay());
    card.querySelector<HTMLElement>('.sf-main')!.focus({ preventScroll: true });
  }
}
