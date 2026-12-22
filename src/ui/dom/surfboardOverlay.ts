// Surfboard Shop HUD in HTML glass (theme-boathouse): the surfer's order pinned up on the left, their
// speech bubble by the window, the current job with its meter on the right, and the part and paint racks
// along the bottom. The scene owns all state; this only paints it and reports picks.
import type Phaser from 'phaser';
import {
  BASE_COLORS, DECALS, FINS, SHAPES, STRIPE_COLORS, type BoardOrder, type BoardResult, type DecalId, type FinId, type OrderMatch, type ShapeId,
} from '../../config/surfboardData';
import type { SurfboardDesign } from '../../state/GameState';
import { boardThumb, finThumb } from '../surf/boardArt';
import { money } from '../widgets';
import { glassButton, h, mountSceneUi } from './UiOverlay';
import './surfboardOverlay.css';

export type Tone = 'talk' | 'hint' | 'good' | 'warn';
export interface SurfUiHooks {
  onShape(s: ShapeId): void; onFins(f: FinId): void; onBase(hex: string): void; onDecal(d: DecalId): void; onStripe(hex: string): void;
  onNext(): void; onLeave(): void; onKeep(): void; onStop(): void; onPay(): void;
}
export type RackId = 'parts' | 'base' | 'decal' | 'none';

const nameOf = <T extends { name: string }>(l: T[], f: (t: T) => boolean) => l.find(f)?.name ?? '';
const baseName = (hex: string) => nameOf(BASE_COLORS, (c) => c.hex === hex);
const stripeName = (hex: string) => nameOf(STRIPE_COLORS, (c) => c.hex === hex);
const swatch = (hex: string) => { const s = h('i', { class: 'sf-swatch' }); s.style.setProperty('--c', hex); return s; };

export class SurfboardOverlay {
  private layer: HTMLElement;
  private hud: HTMLElement;
  private bubble: HTMLElement;
  private steps: HTMLElement[];
  private jobEl: HTMLElement;
  private pctEl: HTMLElement;
  private fill: HTMLElement;
  private meterEl: HTMLElement;
  private nextBtn: HTMLButtonElement;
  private leaveBtn: HTMLButtonElement;
  private rack: HTMLElement;
  private help: HTMLElement;
  private card: HTMLElement | null = null;
  private last = { pct: -1, said: '', next: '' };

  constructor(scene: Phaser.Scene, private order: BoardOrder, private hooks: SurfUiHooks) {
    this.layer = mountSceneUi(scene, 'boathouse', 'surf-ui');
    this.bubble = h('p', { class: 'sf-bubble', 'aria-live': 'polite' });
    this.steps = [1, 2, 3].map(() => h('i', { class: 'sf-step' }));
    this.jobEl = h('h2', {});
    this.pctEl = h('b', { class: 'sf-pct' });
    this.fill = h('span', { class: 'sf-fill' });
    this.meterEl = h('div', { class: 'sf-meter', role: 'meter', 'aria-valuemin': '0', 'aria-valuemax': '100' }, this.fill);
    this.nextBtn = glassButton('Next', () => hooks.onNext(), { variant: 'primary', class: 'sf-next' });
    this.leaveBtn = glassButton('Back to the harbor', () => hooks.onLeave(), { class: 'sf-leave' });
    this.rack = h('div', { class: 'sf-groups' });
    this.help = h('p', { class: 'sf-help' });
    this.hud = h('div', { class: 'sf-hud' },
      this.ticket(),
      this.bubble,
      this.leaveBtn,
      h('section', { class: 'glass sf-job', 'aria-label': 'Current job' },
        h('div', { class: 'sf-steps', 'aria-hidden': 'true' }, ...this.steps), this.jobEl,
        h('div', { class: 'sf-meterrow' }, this.meterEl, this.pctEl), this.nextBtn),
      h('section', { class: 'glass sf-rack' }, this.rack, this.help));
    this.layer.append(this.hud);
  }

  /** The order, on a card pinned to the shack wall. Stays up for the whole build. */
  private ticket(): HTMLElement {
    const d = this.order.design;
    const row = (k: string, ...v: (Node | string)[]) => h('div', {}, h('dt', {}, k), h('dd', {}, ...v));
    const shape = SHAPES.find((s) => s.id === d.shape)!;
    return h('section', { class: 'sf-ticket', 'aria-label': 'Order' },
      h('h2', {}, `${this.order.surfer.name}'s board`),
      h('dl', {},
        row('Shape', shape.name),
        row('Fins', nameOf(FINS, (f) => f.id === d.fins)),
        row('Base', swatch(d.baseColor), baseName(d.baseColor)),
        row('Design', nameOf(DECALS, (x) => x.id === d.decal)),
        row('Color', swatch(d.stripeColor), stripeName(d.stripeColor))));
  }

  say(text: string, tone: Tone = 'hint'): void {
    if (text === this.last.said) return;
    this.last.said = text;
    this.bubble.textContent = text;
    this.bubble.dataset.tone = tone;
    this.bubble.classList.toggle('is-off', !text);
  }

  job(step: number, title: string, meterLabel: string, help: string): void {
    this.steps.forEach((el, i) => { el.className = `sf-step${i < step ? ' is-done' : i === step ? ' is-now' : ''}`; });
    this.jobEl.textContent = title;
    this.meterEl.setAttribute('aria-label', meterLabel);
    this.help.textContent = help;
    this.last.pct = -1;
    this.meter(0);
  }

  meter(v: number): void {
    const p = Math.floor(v * 100 + 0.001);
    if (p === this.last.pct) return;
    this.last.pct = p;
    this.pctEl.textContent = `${p}%`;
    this.fill.style.width = `${p}%`;
    this.meterEl.setAttribute('aria-valuenow', String(p));
    this.meterEl.classList.toggle('is-ready', p >= 60);
  }

  next(label: string, enabled: boolean): void {
    const key = `${label}|${enabled}`;
    if (key === this.last.next) return;
    this.last.next = key;
    this.nextBtn.textContent = label;
    this.nextBtn.disabled = !enabled;
  }

  setStarted(): void { this.leaveBtn.textContent = 'Stop here'; }

  // ------------------------------------------------------------------ racks

  showRack(id: RackId): void {
    this.hud.dataset.rack = id;
    let n = 0;
    const option = (name: string, art: Node, pick: () => void, cls = ''): HTMLButtonElement => {
      const key = ++n;
      const b = h('button', { type: 'button', class: `sf-opt ${cls}`.trim(), 'aria-pressed': 'false', title: `${name} (key ${key})`, 'aria-label': name }, art);
      if (!cls) b.append(h('span', {}, name));
      b.addEventListener('click', (e) => {
        if (e.detail > 0) b.blur();
        b.parentElement!.querySelectorAll('.sf-opt').forEach((o) => o.setAttribute('aria-pressed', String(o === b)));
        const v = b.closest('.sf-group')!.querySelector('.sf-picked');
        if (v) v.textContent = name;
        pick();
      });
      return b;
    };
    const group = (label: string, showName: boolean, ...opts: HTMLElement[]) => h('div', { class: 'sf-group', role: 'group', 'aria-label': label },
      h('p', {}, label, showName ? h('b', { class: 'sf-picked' }, '') : null), h('div', { class: 'sf-opts' }, ...opts));
    const bare = (shape: string): SurfboardDesign => ({ shape, baseColor: '', stripeColor: '', decal: '', fins: '' });
    if (id === 'parts') {
      this.rack.replaceChildren(
        group('Foam blank', false, ...SHAPES.map((s) => option(s.name, boardThumb(bare(s.id), Math.round(s.len / 7), true), () => this.hooks.onShape(s.id)))),
        group('Fins', false, ...FINS.map((f) => option(f.name, finThumb(f.id), () => this.hooks.onFins(f.id)))));
    } else if (id === 'base') {
      this.rack.replaceChildren(group('Base coat', true, ...BASE_COLORS.map((c) => option(c.name, swatch(c.hex), () => this.hooks.onBase(c.hex), 'sf-opt--paint'))));
    } else if (id === 'decal') {
      this.rack.replaceChildren(
        group('Design', false, ...DECALS.map((d) => option(d.name, h('i', { class: `sf-decal is-${d.id}` }), () => this.hooks.onDecal(d.id)))),
        group('Color', true, ...STRIPE_COLORS.map((c) => option(c.name, swatch(c.hex), () => this.hooks.onStripe(c.hex), 'sf-opt--paint'))));
    } else this.rack.replaceChildren();
  }

  /** Number keys pick from the rack. */
  pressOption(n: number): void { this.rack.querySelectorAll<HTMLButtonElement>('.sf-opt')[n - 1]?.click(); }

  /** Space on a focused control presses it. Returns false when nothing of ours has focus. */
  pressFocused(): boolean {
    const at = document.activeElement;
    if (at instanceof HTMLButtonElement && this.layer.contains(at)) { at.click(); return true; }
    const main = this.card?.querySelector<HTMLButtonElement>('.sf-main');
    main?.click();
    return !!main;
  }
  get buttonFocused(): boolean { return document.activeElement instanceof HTMLButtonElement && this.layer.contains(document.activeElement); }

  // ------------------------------------------------------------------ cards

  confirmStop(asIs: number): void {
    this.closeCard();
    this.hud.inert = true;
    this.card = h('section', { class: 'glass sf-card sf-card--ask', role: 'dialog', 'aria-label': 'Stop building?' },
      h('h2', {}, 'Stop building?'),
      h('p', {}, asIs
        ? `${this.order.surfer.name} takes the board unfinished for ${money(asIs)}. A finished one pays at least $40.`
        : 'The blank is not sanded yet, so there is nothing to sell. The next surfer comes tomorrow.'),
      h('div', { class: 'sf-actions' },
        glassButton('Keep building', () => this.hooks.onKeep(), { variant: 'primary', class: 'sf-main' }),
        glassButton(asIs ? `Sell it for ${money(asIs)}` : 'Leave without a sale', () => this.hooks.onStop(), {})));
    this.layer.append(this.card);
    this.focusMain();
  }

  closeCard(): void { this.card?.remove(); this.card = null; this.hud.inert = false; }

  showResult(r: BoardResult, made: SurfboardDesign): void {
    this.closeCard();
    this.hud.hidden = true;
    const s = this.order.surfer, want = this.order.design;
    const bar = (name: string, v: number) => {
      const f = h('i', {}); f.style.width = `${v}%`;
      return h('li', {}, h('span', {}, name), h('span', { class: 'sf-bar' }, f), h('b', {}, String(v)));
    };
    const shapeName = (id: string) => nameOf(SHAPES, (x) => x.id === id), finName = (id: string) => nameOf(FINS, (x) => x.id === id), decalName = (id: string) => nameOf(DECALS, (x) => x.id === id);
    const detail = (k: keyof OrderMatch, got: string, asked: string) => h('li', { class: r.match[k] ? 'is-ok' : 'is-miss' },
      h('i', { 'aria-hidden': 'true' }), h('span', {}, r.match[k] ? got : `${got}, not ${asked.toLowerCase()}`), h('span', { class: 'sf-sr' }, r.match[k] ? 'matched' : 'missed'));
    this.card = h('section', { class: 'glass sf-card sf-card--result', role: 'dialog', 'aria-label': 'Board finished', 'data-grade': r.grade },
      h('div', { class: 'sf-verdict' },
        h('h2', {}, r.grade === 'Perfect' ? 'Perfect!' : r.grade),
        h('p', { class: 'sf-quote' }, `\u201c${r.grade === 'Good' ? s.fine : s.happy}\u201d ${s.name}`),
        h('dl', { class: 'sf-money' },
          h('div', {}, h('dt', {}, 'Board'), h('dd', {}, money(r.pay))),
          h('div', { class: r.tip ? '' : 'is-none' }, h('dt', {}, r.tip ? 'Tip, order spot on' : 'No tip, order missed'), h('dd', {}, r.tip ? `+${money(r.tip)}` : money(0)))),
        glassButton(`Take the ${money(r.total)}`, () => this.hooks.onPay(), { variant: 'primary', class: 'sf-main' })),
      h('div', { class: 'sf-report' },
        h('ul', { class: 'sf-bars' }, bar('Sanding', r.scores.sand), bar('Paint', r.scores.paint), bar('Polish', r.scores.polish)),
        h('ul', { class: 'sf-details', 'aria-label': `${r.matched} of 5 order details right` },
          detail('shape', shapeName(made.shape), shapeName(want.shape)),
          detail('fins', finName(made.fins), finName(want.fins)),
          detail('base', `${baseName(made.baseColor)} base`, baseName(want.baseColor)),
          detail('decal', decalName(made.decal), decalName(want.decal)),
          detail('stripe', `${stripeName(made.stripeColor)} design`, stripeName(want.stripeColor)))));
    this.layer.append(this.card);
    this.focusMain();
  }

  showUnfinished(cash: number): void {
    this.closeCard();
    this.hud.hidden = true;
    const s = this.order.surfer;
    this.card = h('section', { class: 'glass sf-card sf-card--ask', role: 'dialog', 'aria-label': 'Sold unfinished' },
      h('h2', {}, 'Sold unfinished'),
      h('p', { class: 'sf-quote' }, `\u201c${s.unfinished}\u201d ${s.name}`),
      h('div', { class: 'sf-actions' }, glassButton(`Take the ${money(cash)}`, () => this.hooks.onPay(), { variant: 'primary', class: 'sf-main' })));
    this.layer.append(this.card);
    this.focusMain();
  }

  private focusMain(): void { this.card?.querySelector<HTMLButtonElement>('.sf-main')?.focus({ preventScroll: true }); }
}
