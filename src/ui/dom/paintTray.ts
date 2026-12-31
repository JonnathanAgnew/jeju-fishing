// The paint tray both studios share: every color, brush, pattern and stamp, the eraser, the opacity slider and undo.
// Styled by surfboardOverlay.css under .surf-ui, which both layers carry. The scene owns all state.
import { BRUSHES, OPACITIES, PAINTS, PATTERNS, type BrushId, type PatternId } from '../../config/surfboardData';
import { patternThumb } from '../paint/patterns';
import { glassButton, h } from './UiOverlay';
import './surfboardOverlay.css';

/** What the brush does: lay paint, take it off, or (on the truck) sand the rust away. */
export type PaintMode = 'paint' | 'erase' | 'sand';
export interface TrayHooks<S extends string> {
  onPaint(i: number): void; onBrush(b: BrushId): void; onEraser(): void; onOpacity(o: number): void;
  onPattern(p: PatternId): void; onStamp(s: S): void; onUndo(): void; onClear(): void;
}
export interface TrayOptions<S extends string> {
  patterns: string;
  stamps: { id: S; name: string; art: HTMLElement }[];
  stampTitle: string;
  opacity: number;
  /** The truck's sanding block, beside the eraser, and its Restore all button under Clear. */
  sanding?: { onSand(): void; onRestore(): void };
  /** Things of yours a boat can match, or a line saying how to get one, and the button that does it. */
  match?: { sources: { name: string; art: HTMLElement }[]; none: string; onSource(i: number): void; onMatch(): void };
}

export const swatch = (hex: string): HTMLElement => { const s = h('i', { class: 'sf-swatch' }); s.style.setProperty('--c', hex); return s; };
export const press = (list: HTMLElement[], on: number): void => list.forEach((b, i) => b.setAttribute('aria-pressed', String(i === on)));
/** A tool or a choice: its picture, with its name as the label, or in words beside it when `labelled`. */
export function trayOption(name: string, art: Node, pick: () => void, labelled = false): HTMLButtonElement {
  const b = h('button', { type: 'button', class: `sf-opt${labelled ? ' sf-opt--text' : ''}`, 'aria-label': name, title: labelled ? undefined : name }, art, labelled ? h('span', {}, name) : null);
  b.addEventListener('click', (e) => { if (e.detail > 0) b.blur(); pick(); });
  return b;
}

export class PaintTray<S extends string> {
  readonly root: HTMLElement;
  private paints: HTMLButtonElement[];
  private brushes: HTMLButtonElement[];
  private stamps: HTMLButtonElement[];
  private eraser: HTMLButtonElement;
  private sander: HTMLButtonElement | null = null;
  private restoreBtn: HTMLButtonElement | null = null;
  private sources: HTMLButtonElement[] = [];
  private matchBtn: HTMLButtonElement | null = null;
  private slider: HTMLInputElement;
  private undoBtn: HTMLButtonElement;
  private clearBtn: HTMLButtonElement;
  private names = { paint: h('b', {}), brush: h('b', {}), opacity: h('b', {}) };

  constructor(private o: TrayOptions<S>, private hooks: TrayHooks<S>) {
    this.paints = PAINTS.map((p, i) => trayOption(p.name, swatch(p.hex), () => hooks.onPaint(i)));
    this.brushes = BRUSHES.map((b, i) => trayOption(`${b.name} (key ${i + 1})`, h('i', { class: `sf-dab is-${b.id}` }), () => hooks.onBrush(b.id)));
    this.eraser = trayOption('Eraser (key E)', h('i', { class: 'sf-block' }), () => hooks.onEraser());
    this.slider = h('input', { type: 'range', class: 'sf-slider ui-interactive', min: '0', max: String(OPACITIES.length - 1), step: '1', 'aria-label': 'Opacity' });
    this.slider.value = String(OPACITIES.indexOf(o.opacity as (typeof OPACITIES)[number]));
    this.slider.addEventListener('input', () => this.opacityMoved());
    this.slider.addEventListener('pointerup', () => this.slider.blur());
    // Arrow keys on the slider move the slider, not the brush.
    this.slider.addEventListener('keydown', (e) => { if (e.key.startsWith('Arrow')) e.stopPropagation(); });
    this.stamps = o.stamps.map((s) => trayOption(s.name, s.art, () => hooks.onStamp(s.id)));
    this.undoBtn = glassButton('Undo', () => hooks.onUndo(), { class: 'sf-small' });
    this.undoBtn.title = 'Ctrl+Z';
    this.clearBtn = glassButton('Clear', () => hooks.onClear(), { class: 'sf-small' });
    if (o.sanding) {
      this.sander = trayOption('Sanding (key Q)', h('span', {}, 'Sand'), () => o.sanding!.onSand());
      this.sander.classList.add('sf-sand');
      this.restoreBtn = glassButton('Restore all', () => o.sanding!.onRestore(), { class: 'sf-small' });
      this.restoreBtn.title = 'Sands the whole truck. Your paint stays on.';
    }
    if (o.match) {
      this.sources = o.match.sources.map((s, i) => trayOption(s.name, s.art, () => o.match!.onSource(i)));
      this.matchBtn = glassButton('Paint to match', () => o.match!.onMatch(), { class: 'sf-small' });
      this.matchBtn.disabled = true;
    }
    this.root = h('div', { class: 'sf-tray' },
      h('div', { class: 'sf-group sf-group--paints', role: 'group', 'aria-label': 'Color' }, h('p', {}, 'Color', this.names.paint), h('div', { class: 'sf-opts' }, ...this.paints)),
      h('div', { class: 'sf-group sf-group--brush', role: 'group', 'aria-label': 'Brush' },
        h('p', {}, 'Brush', this.names.brush), h('div', { class: 'sf-opts' }, ...this.brushes, this.eraser, this.sander ?? ''),
        h('div', { class: 'sf-opacity' }, h('p', {}, 'Opacity', this.names.opacity), this.slider)),
      h('div', { class: 'sf-group sf-group--patterns', role: 'group', 'aria-label': 'Patterns' },
        h('p', {}, o.patterns), h('div', { class: 'sf-opts' }, ...PATTERNS.map((p) => trayOption(p.name, patternThumb(p.id), () => hooks.onPattern(p.id))))),
      h('div', { class: 'sf-group sf-group--stamps', role: 'group', 'aria-label': o.stampTitle }, h('p', {}, o.stampTitle), h('div', { class: 'sf-opts' }, ...this.stamps)),
      o.match ? h('div', { class: 'sf-group sf-group--match', role: 'group', 'aria-label': 'Match' }, h('p', {}, 'Match'),
        this.sources.length ? h('div', { class: 'sf-opts' }, ...this.sources) : h('span', { class: 'sf-none' }, o.match.none)) : '',
      h('div', { class: 'sf-undo' }, this.undoBtn, this.clearBtn, this.restoreBtn ?? this.matchBtn ?? ''));
    this.opacityMoved();
    this.history(false, false);
  }

  /** What is in hand. A stamp, the eraser or the sanding block shows instead of what it hides. */
  tool(brush: BrushId, stamp: S | null, mode: PaintMode, paint: number): void {
    const b = BRUSHES.findIndex((x) => x.id === brush), color = mode === 'paint' ? PAINTS[paint].hex : '#f4ead2';
    press(this.brushes, stamp ? -1 : b);
    press(this.stamps, this.o.stamps.findIndex((s) => s.id === stamp));
    press(this.paints, mode === 'paint' ? paint : -1);
    this.eraser.setAttribute('aria-pressed', String(mode === 'erase'));
    this.sander?.setAttribute('aria-pressed', String(mode === 'sand'));
    this.names.paint.textContent = mode === 'paint' ? PAINTS[paint].name : '';
    this.names.brush.textContent = stamp ? '' : mode === 'erase' ? `${BRUSHES[b].name} eraser` : mode === 'sand' ? `${BRUSHES[b].name} sanding` : BRUSHES[b].name;
    this.root.style.setProperty('--ink', color);
  }

  history(canUndo: boolean, painted: boolean, worn = false): void {
    this.undoBtn.disabled = !canUndo; this.clearBtn.disabled = !painted;
    if (this.restoreBtn) this.restoreBtn.disabled = !worn;
  }

  /** Match this source: its paints go to the front of the shelf, in order, and the rest follow as they were. */
  matched(source: number, front: number[]): void {
    press(this.sources, source);
    this.matchBtn!.disabled = false;
    this.paints[0].parentElement!.append(...front.map((i) => this.paints[i]), ...this.paints.filter((_, i) => !front.includes(i)));
  }

  pressBrush(i: number): void { this.brushes[i].click(); }
  pressEraser(): void { this.eraser.click(); }
  pressSanding(): void { this.sander?.click(); }
  stepOpacity(by: number): void { this.slider.value = String(Number(this.slider.value) + by); this.opacityMoved(); }
  private opacityMoved(): void {
    const o = OPACITIES[Number(this.slider.value)];
    this.slider.setAttribute('aria-valuetext', `${o}%`);
    this.names.opacity.textContent = `${o}%`;
    this.root.style.setProperty('--alpha', String(o / 100));
    this.hooks.onOpacity(o);
  }
}
