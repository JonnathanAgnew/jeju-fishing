// "Pack the Cooler" summary panel in HTML Nautical Sea-Glass (theme-nautical), v0.4.
//
// Only a right-hand column of the canvas is covered (canvas x 676-944): the deck tray and the ice
// grid on the left stay pure Phaser, so drag and drop is never intercepted. Inside the panel only
// the buttons and the switch take the pointer (#ui-root is pointer-events: none).
//
// The scene owns all state and logic; update() repaints the panel from a plain view model.
import type Phaser from 'phaser';
import { glassButton, glassSwitch, h, mountSceneUi } from './UiOverlay';
import './coolerOverlay.css';

export interface CoolerView {
  value: string; // Est. Night Value, formatted
  packed: number; // fish in the cooler
  released: number; // fish left on the tray (go back to sea)
  tiles: number;
  usable: number;
  tight: boolean;
  confirmEmpty: boolean; // the Head out button is asking to confirm an empty cooler
}

export interface CoolerSetup {
  day: number;
  boatName: string;
  coolerName: string;
  cravings: string[]; // e.g. ['Tier 2', 'Tier 4'] (empty before Day 6)
  showAutoToggle: boolean;
  getAuto(): boolean;
  setAuto(v: boolean): void;
  onAutoPack(): void;
  onClear(): void;
  onLeave(): void;
}

export class CoolerOverlay {
  private layer: HTMLElement;
  private valueEl: HTMLElement;
  private countEl: HTMLElement;
  private tilesEl: HTMLElement;
  private fillEl: HTMLElement;
  private meterEl: HTMLElement;
  private tightEl: HTMLElement;
  private leaveBtn: HTMLButtonElement;
  private lastTight = false;

  constructor(scene: Phaser.Scene, setup: CoolerSetup) {
    this.layer = mountSceneUi(scene, 'nautical', 'cooler-ui');

    this.valueEl = h('span', { class: 'cl-value__num' });
    this.countEl = h('span', { class: 'cl-value__sub' });
    this.tilesEl = h('span', { class: 'cl-tiles__num' });
    this.fillEl = h('span', { class: 'cl-meter__fill' });
    this.meterEl = h('div', { class: 'cl-meter', role: 'progressbar', 'aria-label': 'Ice tiles filled' }, this.fillEl);
    this.tightEl = h('div', { class: 'cl-tight', 'aria-live': 'polite' });

    const autoIcon = h('span', { class: 'cl-auto__icon', 'aria-hidden': 'true' }, '\u2726');
    const autoBtn = glassButton([autoIcon, 'Auto-Pack'], setup.onAutoPack, { class: 'cl-auto' });
    const clearBtn = glassButton('Unpack all', setup.onClear, { class: 'cl-clear' });
    this.leaveBtn = glassButton('Head to Beach Grill \u2192', setup.onLeave, { variant: 'primary', class: 'cl-leave' });

    const cravings = setup.cravings.length
      ? h('div', { class: 'cl-cravings' }, h('span', { class: 'cl-cravings__label' }, 'Cravings 2\u00d7'),
        ...setup.cravings.map((c) => h('span', { class: 'cl-chip' }, c)))
      : null;

    const toggle = setup.showAutoToggle
      ? h('div', { class: 'cl-toggle' }, glassSwitch('Auto-Pack on arrival', setup.getAuto, setup.setAuto))
      : h('p', { class: 'cl-note cl-note--lock' }, 'Auto-Pack on arrival unlocks with Boat Lv.3');

    const panel = h('section', { class: 'glass cl-panel', 'aria-label': 'Cooler summary' },
      h('header', { class: 'cl-head' },
        h('span', { class: 'cl-eyebrow' }, `Day ${setup.day} \u00b7 Back at the dock`),
        h('h1', { class: 'cl-title' }, 'Pack the Cooler'),
        h('span', { class: 'cl-sub' }, `${setup.boatName} \u00b7 ${setup.coolerName}`)),
      h('div', { class: 'cl-value' },
        h('span', { class: 'cl-label' }, 'Est. Night Value'),
        this.valueEl, this.countEl),
      cravings,
      h('div', { class: 'cl-tiles' },
        h('div', { class: 'cl-tiles__row' }, h('span', { class: 'cl-label' }, 'Ice tiles'), this.tilesEl),
        this.meterEl,
        this.tightEl),
      h('div', { class: 'cl-actions' }, autoBtn, clearBtn),
      toggle,
      h('div', { class: 'cl-spacer' }),
      this.leaveBtn,
      h('p', { class: 'cl-note' }, 'Unpacked fish are released back to the sea.'));

    this.layer.append(panel);
  }

  update(v: CoolerView): void {
    this.valueEl.textContent = v.value;
    this.countEl.textContent = `${v.packed} fish packed${v.released ? ` \u00b7 ${v.released} back to sea` : ''}`;
    this.tilesEl.textContent = `${v.tiles} / ${v.usable}`;
    const pct = v.usable ? Math.min(100, (100 * v.tiles) / v.usable) : 0;
    this.fillEl.style.width = `${pct}%`;
    this.meterEl.setAttribute('aria-valuenow', String(Math.round(pct)));
    this.meterEl.classList.toggle('is-full', v.tight);
    this.tightEl.replaceChildren(...(v.tight
      ? [h('span', { class: 'cl-badge' }, h('span', { class: 'cl-badge__flake', 'aria-hidden': 'true' }, '\u2744'),
        h('span', { class: 'cl-badge__text' }, h('b', {}, 'Fresh-Packed!'), ' +10% tips tonight'))]
      : [h('span', { class: 'cl-tight__hint' }, `Fill every tile for `, h('b', {}, 'Fresh-Packed +10%'), ' tips')]));
    if (v.tight && !this.lastTight) {
      this.tightEl.classList.remove('is-pop');
      void this.tightEl.offsetWidth; // restart the pop animation
      this.tightEl.classList.add('is-pop');
    }
    this.lastTight = v.tight;
    this.leaveBtn.textContent = v.confirmEmpty ? 'Cooler is empty \u00b7 Head out?' : 'Head to Beach Grill \u2192';
    this.leaveBtn.classList.toggle('is-warn', v.confirmEmpty);
  }
}
