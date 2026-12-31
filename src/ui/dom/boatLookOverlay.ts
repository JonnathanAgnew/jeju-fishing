// Boat Look screen in HTML "Boathouse Lantern" glass (theme-boathouse).
//
//   top      title + boat name (left) · wallet (right)
//   right    four tabs. Paints (every boat; 11 swatch tiles) and Decals (boats Lv.3-6: No decal + 3 decals,
//            then 8 free decal colors) fill the glass panel under them, with the action button at its bottom.
//            Hull and Flag leave only the tabs here: boatStudioOverlay.ts has the rest of that screen.
//   left     the pixel-art harbor and your boat stay on the canvas; a sticker shelf and Back sit under it.
//
// The scene owns all state and logic; render() redraws the panel from a plain view model.
import type Phaser from 'phaser';
import { badge } from './studioHud';
import { glassButton, h, mountSceneUi } from './UiOverlay';
import './boatLook.css';

export type BoatLookTab = 'paint' | 'decal' | 'hull' | 'flag';

export interface BoatLookRow {
  index: number;
  label: string;
  swatch: number | null;
  status: string;
  kind: 'on' | 'owned' | 'price' | 'short';
  selected: boolean;
}

export interface BoatLookView {
  tab: BoatLookTab;
  wallet: string;
  paintRows: BoatLookRow[];
  decalRows: BoatLookRow[];
  hasDecals: boolean;
  decalColor: number;
  decalColors: { name: string; color: number }[];
  paintCost: string;
  decalCost: string;
  /** Paint by hand covers some of the coat. */
  hullPainted: boolean;
  action: { label: string; enabled: boolean; primary: boolean };
}

export interface BoatLookSetup {
  boatName: string;
  level: number;
  firstDecalBoat: string;
  stickers: string[]; // data URLs of earned rival stickers
  stickerNote: string;
  onTab(t: BoatLookTab): void;
  onPick(index: number): void;
  onColor(index: number): void;
  onAct(): void;
  onBack(): void;
}

const hex = (c: number) => `#${c.toString(16).padStart(6, '0')}`;

export class BoatLookOverlay {
  private layer: HTMLElement;
  private wallet: HTMLElement;
  private tabs: Record<BoatLookTab, HTMLButtonElement>;
  private body: HTMLElement;
  private note: HTMLElement;
  private actWrap: HTMLElement;
  private toastEl: HTMLElement;
  private tabRow: HTMLElement;
  private toastTimer = 0;

  constructor(scene: Phaser.Scene, private setup: BoatLookSetup) {
    this.layer = mountSceneUi(scene, 'boathouse', 'boatlook-ui');
    this.wallet = h('span', { class: 'bl-wallet__text' });
    const head = h('header', { class: 'glass bl-head' },
      h('div', { class: 'bl-head__titles' },
        h('h1', { class: 'bl-title' }, 'Boat Look'),
        h('span', { class: 'bl-sub' }, `${setup.boatName} · Lv.${setup.level}`)),
      h('div', { class: 'bl-wallet' }, h('span', { class: 'bl-wallet__coin', 'aria-hidden': 'true' }, '$'), this.wallet));

    const mkTab = (t: BoatLookTab, label: string) => {
      const b = h('button', { type: 'button', role: 'tab', class: 'bl-tab' }, label);
      b.addEventListener('click', (e) => { if (e.detail > 0) b.blur(); setup.onTab(t); });
      return b;
    };
    this.tabs = { paint: mkTab('paint', 'Paints'), decal: mkTab('decal', 'Decals'), hull: mkTab('hull', 'Hull'), flag: mkTab('flag', 'Flag') };
    this.tabs.hull.append(badge('studio.paint/hullOrFlag')); this.tabs.flag.append(badge('studio.paint/hullOrFlag'));
    this.tabs.paint.append(badge('boat.look/tabPrev')); this.tabs.flag.append(badge('boat.look/tabNext'));
    this.tabRow = h('div', { class: 'glass bl-tabs ui-interactive', role: 'tablist', 'aria-label': 'Boat look' }, ...Object.values(this.tabs));
    this.body = h('div', { class: 'bl-body', role: 'tabpanel' });
    this.note = h('p', { class: 'bl-note' });
    this.actWrap = h('div', { class: 'bl-act' });
    const panel = h('section', { class: 'glass bl-panel ui-interactive', 'aria-label': 'Boat look options' },
      this.body, this.note, this.actWrap);

    const shelf = h('div', { class: 'glass glass-pill bl-shelf' },
      ...setup.stickers.map((src) => h('img', { class: 'bl-sticker', src, alt: '' })),
      h('span', {}, setup.stickerNote));
    this.toastEl = h('div', { class: 'bl-toast', role: 'status', 'aria-live': 'polite' });
    const foot = h('footer', { class: 'bl-foot' }, glassButton('Back to harbor', setup.onBack), shelf);

    this.layer.append(head, this.tabRow, panel, this.toastEl, foot);
  }

  /** Put the keyboard or gamepad on what is picked in the open tab. */
  focusPick(): void { (this.body.querySelector<HTMLElement>('.is-selected') ?? this.body.querySelector('button'))?.focus({ preventScroll: true }); }

  /** Hull and Flag take the whole screen but the tabs. */
  paintingTab(tab: BoatLookTab): void { this.light(tab); this.layer.classList.add('is-painting'); }
  /** Take no clicks while a card in front asks something. */
  freeze(on: boolean): void { this.layer.inert = on; }
  private light(tab: BoatLookTab): void {
    for (const [t, b] of Object.entries(this.tabs)) { b.classList.toggle('is-on', t === tab); b.setAttribute('aria-selected', String(t === tab)); }
  }

  render(v: BoatLookView): void {
    this.wallet.textContent = v.wallet;
    this.light(v.tab);
    this.layer.classList.remove('is-painting');
    if (this.body.contains(document.activeElement)) (document.activeElement as HTMLElement).blur();

    if (v.tab === 'paint') {
      const grid = h('div', { class: 'bl-grid' }, ...v.paintRows.map((r) => this.tile(r)));
      this.body.replaceChildren(h('div', { class: 'bl-caption' }, h('b', {}, 'Hull paint'), h('span', {}, `${v.paintCost} each`)), grid);
      this.note.textContent = v.hullPainted ? 'Your hull painting covers this coat. Clear it in the Hull tab.' : 'Paints you own work on every boat, now and after upgrades.';
    } else if (!v.hasDecals) {
      this.body.replaceChildren(h('div', { class: 'bl-locked' },
        h('span', { class: 'bl-locked__icon', 'aria-hidden': 'true' }, '⚓'),
        h('b', {}, 'Decals start on bigger boats'),
        h('span', {}, `Upgrade to the ${this.setup.firstDecalBoat} (Lv.3) or better for 3 themed decals per boat.`)));
      this.note.textContent = 'Hull paint works on every boat, including this one.';
    } else {
      const list = h('div', { class: 'bl-list' }, ...v.decalRows.map((r) => this.tile(r)));
      const colors = h('div', { class: 'bl-colors' }, ...v.decalColors.map((c, i) => {
        const b = h('button', { type: 'button', class: `bl-color${i === v.decalColor ? ' is-on' : ''}`, title: c.name, 'aria-label': `${c.name} decal color` });
        b.style.setProperty('--sw', hex(c.color));
        b.addEventListener('click', (e) => { if (e.detail > 0) b.blur(); this.setup.onColor(i); });
        return b;
      }));
      this.body.replaceChildren(
        h('div', { class: 'bl-caption' }, h('b', {}, `${this.setup.boatName} decals`), h('span', {}, `${v.decalCost} each`)),
        list,
        h('div', { class: 'bl-caption bl-caption--colors' }, h('b', {}, 'Decal color'), h('span', {}, 'Free')),
        colors);
      this.note.textContent = 'Decals stay yours on each boat after upgrades.';
    }

    const btn = glassButton(v.action.label, () => { if (v.action.enabled) this.setup.onAct(); }, { variant: v.action.primary ? 'primary' : 'glass', class: 'bl-act__btn' });
    btn.disabled = !v.action.enabled;
    this.actWrap.replaceChildren(btn);
  }

  private tile(r: BoatLookRow): HTMLElement {
    const b = h('button', { type: 'button', class: `bl-tile${r.selected ? ' is-selected' : ''}${r.swatch === null ? ' bl-tile--decal' : ''}`, 'aria-pressed': String(r.selected) },
      r.swatch !== null ? h('span', { class: 'bl-swatch', 'aria-hidden': 'true' }) : null,
      h('span', { class: 'bl-tile__name' }, r.label),
      h('span', { class: `bl-tile__status is-${r.kind}` }, r.status));
    if (r.swatch !== null) (b.querySelector('.bl-swatch') as HTMLElement).style.setProperty('--sw', hex(r.swatch));
    b.addEventListener('click', (e) => { if (e.detail > 0) b.blur(); this.setup.onPick(r.index); });
    return b;
  }

  toast(msg: string): void {
    this.toastEl.textContent = msg;
    this.toastEl.classList.remove('is-on');
    void this.toastEl.offsetWidth;
    this.toastEl.classList.add('is-on');
    window.clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => this.toastEl.classList.remove('is-on'), 2000);
  }
}
