// Surfboard Shop HUD in HTML glass (theme-boathouse): the surfer's wish pinned up on the left, their speech
// bubble by the window, and one toolbox along the bottom with two trays (Board: blank and fins; Paint: every
// color, brush, pattern and stamp). The scene owns all state; this only paints it and reports picks.
import type Phaser from 'phaser';
import {
  BRUSHES, FINS, OPACITIES, PAINTS, PATTERNS, PAY, SHAPES, STAMPS, shapeName,
  type BoardSale, type BoardWish, type BrushId, type FinId, type PatternId, type ShapeId, type StampId,
} from '../../config/surfboardData';
import { BOARD_NAME_MAX, RACK_SLOTS, type SurfboardDesign } from '../../state/GameState';
import { rackBoard } from '../../systems/SurfboardRack';
import { boardThumb, finThumb } from '../surf/boardArt';
import { patternThumb, stampThumb } from '../surf/patterns';
import { money } from '../widgets';
import { glassButton, h, mountSceneUi } from './UiOverlay';
import './surfboardOverlay.css';

export interface SurfUiHooks {
  onShape(s: ShapeId): void; onFins(f: FinId): void;
  onPaint(i: number): void; onBrush(b: BrushId): void; onEraser(): void; onOpacity(o: number): void;
  onPattern(p: PatternId): void; onStamp(s: StampId): void; onUndo(): void; onClear(): void;
  onFinish(): void; onLeave(): void; onKeep(): void; onSell(): void; onSave(slot: number, name: string): void;
}
interface Start { shape: ShapeId; fins: FinId; paint: number; brush: BrushId; opacity: number; }

const swatch = (hex: string) => { const s = h('i', { class: 'sf-swatch' }); s.style.setProperty('--c', hex); return s; };
const press = (list: HTMLElement[], on: number) => list.forEach((b, i) => b.setAttribute('aria-pressed', String(i === on)));

export class SurfboardOverlay {
  private layer: HTMLElement;
  private hud: HTMLElement;
  private bubble: HTMLElement;
  private wishes: HTMLElement[];
  private leaveBtn: HTMLButtonElement;
  private toolbox: HTMLElement;
  private tag: HTMLElement;
  private shapes: HTMLButtonElement[];
  private finOpts: HTMLButtonElement[];
  private paints: HTMLButtonElement[];
  private brushes: HTMLButtonElement[];
  private stamps: HTMLButtonElement[];
  private eraser: HTMLButtonElement;
  private slider: HTMLInputElement;
  private undoBtn: HTMLButtonElement;
  private clearBtn: HTMLButtonElement;
  private names = { paint: h('b', {}), brush: h('b', {}), opacity: h('b', {}) };
  private card: HTMLElement | null = null;
  private places: HTMLElement | null = null;
  private replacing = false;

  constructor(scene: Phaser.Scene, private wish: BoardWish, start: Start, private hooks: SurfUiHooks) {
    this.layer = mountSceneUi(scene, 'boathouse', 'surf-ui');
    this.bubble = h('p', { class: 'sf-bubble', 'aria-live': 'polite' });
    this.leaveBtn = glassButton('Back to the harbor', () => hooks.onLeave(), { class: 'sf-leave' });
    this.tag = h('p', { class: 'sf-tag', hidden: true });

    const wishRow = (k: string, ...v: (Node | string)[]) => h('div', {}, h('dt', {}, k), h('dd', {}, ...v), h('i', { class: 'sf-tick', 'aria-hidden': 'true' }));
    this.wishes = [wishRow('Shape', shapeName(wish.shape)), wishRow('Fins', FINS.find((f) => f.id === wish.fins)!.name), wishRow('Color', swatch(wish.color.hex), wish.color.name)];
    const ticket = h('section', { class: 'sf-ticket', 'aria-label': 'Wish' },
      h('h2', {}, `${wish.surfer.name}'s wish`), h('dl', {}, ...this.wishes), h('p', {}, 'The rest is up to you.'));

    // Board tray
    this.shapes = SHAPES.map((s, i) => this.option(s.name, boardThumb({ shape: s.id, baseColor: '', stripeColor: '', decal: '', fins: '' }, Math.round(s.len / 6), true), () => { press(this.shapes, i); hooks.onShape(s.id); }, true));
    this.finOpts = FINS.map((f, i) => this.option(f.name, finThumb(f.id), () => { press(this.finOpts, i); hooks.onFins(f.id); }, true));
    press(this.shapes, SHAPES.findIndex((s) => s.id === start.shape));
    press(this.finOpts, FINS.findIndex((f) => f.id === start.fins));
    const boardTray = h('div', { class: 'sf-tray sf-tray--board' },
      this.group('Foam blank', ...this.shapes), this.group('Fins', ...this.finOpts),
      h('p', { class: 'sf-help' }, 'Swap them anytime. Your paint stays on.'));

    // Paint tray
    this.paints = PAINTS.map((p, i) => this.option(p.name, swatch(p.hex), () => hooks.onPaint(i)));
    this.brushes = BRUSHES.map((b, i) => this.option(`${b.name} (key ${i + 1})`, h('i', { class: `sf-dab is-${b.id}` }), () => hooks.onBrush(b.id)));
    this.eraser = this.option('Eraser (key E)', h('i', { class: 'sf-block' }), () => hooks.onEraser());
    this.slider = h('input', { type: 'range', class: 'sf-slider ui-interactive', min: '0', max: String(OPACITIES.length - 1), step: '1', 'aria-label': 'Opacity' });
    this.slider.value = String(OPACITIES.indexOf(start.opacity as (typeof OPACITIES)[number]));
    this.slider.addEventListener('input', () => this.opacityMoved());
    this.slider.addEventListener('pointerup', () => this.slider.blur());
    // Arrow keys on the slider move the slider, not the brush.
    this.slider.addEventListener('keydown', (e) => { if (e.key.startsWith('Arrow')) e.stopPropagation(); });
    this.stamps = STAMPS.map((s) => this.option(s.name, stampThumb(s.id), () => hooks.onStamp(s.id)));
    this.undoBtn = glassButton('Undo', () => hooks.onUndo(), { class: 'sf-small' });
    this.undoBtn.title = 'Ctrl+Z';
    this.clearBtn = glassButton('Clear', () => hooks.onClear(), { class: 'sf-small' });
    const paintTray = h('div', { class: 'sf-tray' },
      h('div', { class: 'sf-group sf-group--paints', role: 'group', 'aria-label': 'Color' }, h('p', {}, 'Color', this.names.paint), h('div', { class: 'sf-opts' }, ...this.paints)),
      h('div', { class: 'sf-group sf-group--brush', role: 'group', 'aria-label': 'Brush' },
        h('p', {}, 'Brush', this.names.brush), h('div', { class: 'sf-opts' }, ...this.brushes, this.eraser),
        h('div', { class: 'sf-opacity' }, h('p', {}, 'Opacity', this.names.opacity), this.slider)),
      h('div', { class: 'sf-group sf-group--patterns', role: 'group', 'aria-label': 'Patterns' },
        h('p', {}, 'Patterns, whole board'), h('div', { class: 'sf-opts' }, ...PATTERNS.map((p) => this.option(p.name, patternThumb(p.id), () => hooks.onPattern(p.id))))),
      h('div', { class: 'sf-group sf-group--stamps', role: 'group', 'aria-label': 'Stamps' }, h('p', {}, 'Stamps'), h('div', { class: 'sf-opts' }, ...this.stamps)),
      h('div', { class: 'sf-undo' }, this.undoBtn, this.clearBtn));

    const tabs = (['board', 'paint'] as const).map((id) => {
      const b = h('button', { type: 'button', class: 'sf-tab' }, id === 'board' ? 'Board' : 'Paint');
      b.addEventListener('click', (e) => { if (e.detail > 0) b.blur(); this.showTray(id); });
      return b;
    });
    this.toolbox = h('section', { class: 'glass sf-box ui-interactive', 'aria-label': 'Toolbox' }, h('div', { class: 'sf-tabs' }, ...tabs), boardTray, paintTray);
    this.hud = h('div', { class: 'sf-hud' }, ticket, this.bubble,
      h('div', { class: 'sf-exits' }, glassButton('Finish board', () => hooks.onFinish(), { variant: 'primary', class: 'sf-finish' }), this.leaveBtn),
      this.toolbox);
    this.layer.append(this.hud, this.tag);
    this.showTray('board');
    this.opacityMoved();
    this.history(false, false);
  }

  private option(name: string, art: Node, pick: () => void, labelled = false): HTMLButtonElement {
    const b = h('button', { type: 'button', class: `sf-opt${labelled ? ' sf-opt--text' : ''}`, 'aria-label': name, title: labelled ? undefined : name }, art, labelled ? h('span', {}, name) : null);
    b.addEventListener('click', (e) => { if (e.detail > 0) b.blur(); pick(); });
    return b;
  }
  private group(label: string, ...opts: HTMLElement[]): HTMLElement {
    return h('div', { class: 'sf-group', role: 'group', 'aria-label': label }, h('p', {}, label), h('div', { class: 'sf-opts' }, ...opts));
  }

  private showTray(id: 'board' | 'paint'): void {
    this.toolbox.dataset.tray = id;
    press([...this.toolbox.querySelectorAll<HTMLElement>('.sf-tab')], id === 'board' ? 0 : 1);
  }

  // ------------------------------------------------------------------ state from the scene

  /** What is in hand. A stamp or the eraser shows instead of the brush size it hides. */
  tool(brush: BrushId, stamp: StampId | null, erasing: boolean, paint: number): void {
    const b = BRUSHES.findIndex((x) => x.id === brush);
    press(this.brushes, stamp ? -1 : b);
    press(this.stamps, STAMPS.findIndex((s) => s.id === stamp));
    press(this.paints, erasing ? -1 : paint);
    this.eraser.setAttribute('aria-pressed', String(erasing));
    this.names.paint.textContent = erasing ? '' : PAINTS[paint].name;
    this.names.brush.textContent = stamp ? '' : erasing ? `${BRUSHES[b].name} eraser` : BRUSHES[b].name;
    this.toolbox.style.setProperty('--ink', erasing ? '#f4ead2' : PAINTS[paint].hex);
  }

  history(canUndo: boolean, painted: boolean): void { this.undoBtn.disabled = !canUndo; this.clearBtn.disabled = !painted; }
  matches(...ok: boolean[]): void { this.wishes.forEach((el, i) => el.classList.toggle('is-ok', ok[i])); }

  say(text: string, tone: 'talk' | 'good' = 'talk'): void { this.bubble.textContent = text; this.bubble.dataset.tone = tone; }

  /** The name of the rack board under the pointer. */
  rackTag(text: string): void {
    if (this.tag.textContent === text) return;
    this.tag.textContent = text;
    this.tag.hidden = !text;
  }

  /** The first paint is down: from here the way out is to finish. */
  setStarted(): void { this.leaveBtn.hidden = true; this.showTray('paint'); }

  // ------------------------------------------------------------------ keys

  pressBrush(i: number): void { this.showTray('paint'); this.brushes[i].click(); }
  pressEraser(): void { this.showTray('paint'); this.eraser.click(); }
  stepOpacity(by: number): void {
    this.showTray('paint');
    this.slider.value = String(Number(this.slider.value) + by);
    this.opacityMoved();
  }
  private opacityMoved(): void {
    const o = OPACITIES[Number(this.slider.value)];
    this.slider.setAttribute('aria-valuetext', `${o}%`);
    this.names.opacity.textContent = `${o}%`;
    this.toolbox.style.setProperty('--alpha', String(o / 100));
    this.hooks.onOpacity(o);
  }

  /** Space on a focused button presses it. Returns false when no button of ours has focus. */
  pressFocused(): boolean {
    const at = document.activeElement;
    if (!(at instanceof HTMLButtonElement) || !this.layer.contains(at)) return false;
    at.click();
    return true;
  }
  dropFocus(): void { const at = document.activeElement; if (at instanceof HTMLElement && this.layer.contains(at)) at.blur(); }

  // ------------------------------------------------------------------ cards

  confirmFinish(painted: boolean): void {
    this.closeCard();
    this.hud.inert = true;
    const who = this.wish.surfer.name;
    this.card = h('section', { class: 'glass sf-card sf-card--ask', role: 'dialog', 'aria-label': 'Finish the board?' },
      h('h2', {}, 'Finish the board?'),
      h('p', {}, painted ? `${who} takes it just the way it is.` : `There is no paint on it yet. ${who} is happy with bare foam too.`),
      h('div', { class: 'sf-actions' },
        glassButton('Keep painting', () => this.hooks.onKeep(), { variant: 'primary', class: 'sf-main' }),
        glassButton('Finish board', () => this.hooks.onSell())));
    this.layer.append(this.card);
    this.card.querySelector<HTMLElement>('.sf-main')!.focus({ preventScroll: true });
  }

  closeCard(): void { this.card?.remove(); this.card = null; this.hud.inert = false; }

  showResult(sale: BoardSale, made: SurfboardDesign, exit: () => void): void {
    this.closeCard();
    this.hud.hidden = true;
    const s = this.wish.surfer, line = (label: string, v: string, cls = '') => h('div', { class: cls }, h('dt', {}, label), h('dd', {}, v));
    const input = h('input', { class: 'sf-name ui-interactive', type: 'text', maxlength: String(BOARD_NAME_MAX), placeholder: 'Name your board', 'aria-label': 'Board name', autocomplete: 'off', spellcheck: 'false' });
    // The game listens for keys on the window, so nothing typed here may get that far.
    for (const type of ['keydown', 'keyup', 'keypress'] as const) input.addEventListener(type, (e) => { e.stopPropagation(); if (type === 'keydown' && !e.isComposing && (e.key === 'Enter' || e.key === 'Escape')) input.blur(); });
    this.places = h('div', { class: 'sf-places' });
    this.card = h('section', { class: 'glass sf-card sf-card--result', role: 'dialog', 'aria-label': 'Board finished', tabindex: '-1' },
      h('div', { class: 'sf-sale' },
        h('h2', {}, 'Sold!'),
        h('p', { class: 'sf-quote' }, `\u201c${sale.build || sale.color ? s.happy : s.fine}\u201d ${s.name}`),
        h('dl', { class: 'sf-money' },
          line('Custom board', money(PAY.board)),
          sale.build ? line('Shape and fins as wished', `+${money(sale.build)}`) : null,
          sale.color ? line(`${this.wish.color.name} on the board`, `+${money(sale.color)}`) : null,
          line('Total', money(sale.total), 'is-total')),
        glassButton('Back to the harbor', exit, { variant: 'primary', class: 'sf-main' })),
      h('div', { class: 'sf-keep' },
        h('header', {}, h('h3', {}, 'Keep a copy on your rack'), input),
        this.places));
    this.layer.append(this.card);
    this.fillPlaces(made, input, -1, -1);
    this.card.focus({ preventScroll: true });
  }

  /** The three places. `asking` shows the replace question there; `saved` is where the new board went. */
  private fillPlaces(made: SurfboardDesign, input: HTMLInputElement, asking: number, saved: number): void {
    this.replacing = asking >= 0;
    const redraw = (a: number, s: number, focus: number) => { this.fillPlaces(made, input, a, s); this.places!.children[focus].querySelector<HTMLElement>('button, .sf-saved')?.focus({ preventScroll: true }); };
    const save = (i: number) => { this.hooks.onSave(i, input.value); input.disabled = true; redraw(-1, i, i); };
    this.places!.replaceChildren(...Array.from({ length: RACK_SLOTS }, (_, i) => {
      const b = rackBoard(i);
      const act = saved >= 0
        ? i === saved ? [h('p', { class: 'sf-saved', tabindex: '-1', role: 'status' }, 'Saved')] : []
        : asking === i
          ? [h('p', { class: 'sf-ask' }, `Replace ${b!.name}?`), h('div', { class: 'sf-actions' },
            glassButton('Replace', () => save(i), { variant: 'danger', class: 'sf-small' }), glassButton('Cancel', () => redraw(-1, -1, i), { class: 'sf-small sf-cancel' }))]
          : [glassButton('Save here', () => { if (b) redraw(i, -1, i); else save(i); }, { class: 'sf-small', ariaLabel: `Save in place ${i + 1}` })];
      return h('article', { class: `sf-place${i === saved ? ' is-saved' : ''}` },
        b ? boardThumb(b.design, 84, false) : h('div', { class: 'sf-empty' }),
        asking === i ? null : h('h4', {}, b ? b.name : 'Empty place'), ...act);
    }));
  }

  /** Escape backs out of the replace question first. */
  cancelReplace(): boolean {
    if (this.replacing) this.places!.querySelector<HTMLButtonElement>('.sf-cancel')!.click();
    else return false;
    return true;
  }
}
