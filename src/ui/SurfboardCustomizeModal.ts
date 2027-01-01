// The Surfboards sheet, from Customize at the Harbor: the three saved boards on their rack, close up. Look a board over,
// rename it, or put it on show. Rules live in systems/SurfboardRack.ts; the rack art in ui/surf/rackArt.ts.
import Phaser from 'phaser';
import { BASE_COLORS, DECALS, FINS, STRIPE_COLORS, shapeName, type PaintColor } from '../config/surfboardData';
import { BOARD_NAME_MAX, RACK_SLOTS, state, type CustomSurfboardData, type SurfboardDesign } from '../state/GameState';
import { audio } from '../systems/AudioManager';
import { isShowcased, rackBoard, renameRackBoard, saveBoardToRack, showcaseRackBoard, unrackedBoard } from '../systems/SurfboardRack';
import { padBadge } from './dom/padHints';
import { sheetFoot } from './dom/sheetFoot';
import { glassButton, h, mountSceneUi } from './dom/UiOverlay';
import { openSheet } from './actions';
import { paintRack } from './surf/rackArt';
import './dom/surfRack.css';

export interface SurfboardModal {
  readonly isOpen: boolean;
  open(): void;
  /** Returns true if it was open. */
  close(): boolean;
}

const nameOf = (list: { id: string; name: string }[], id: string): string => (list.find((o) => o.id === id) ?? list[0]).name;
const colorName = (list: PaintColor[], hex: string): string => list.find((c) => c.hex === hex)?.name ?? 'Custom color';
/** "Longboard, single fin" */
const build = (d: SurfboardDesign): string => `${shapeName(d.shape)}, ${nameOf(FINS, d.fins).toLowerCase()}`;

/** `changed` runs after any edit, so the Harbor can redraw its rack and showcase board. */
export function createSurfboardModal(scene: Phaser.Scene, on: { changed(): void }): SurfboardModal {
  const layer = mountSceneUi(scene, 'boathouse', 'surf-rack-ui');
  const art = h('canvas', { 'aria-hidden': 'true' });
  const stage = h('div', { class: 'srk-stage' }, art);
  const places = h('div', { class: 'srk-places' });
  const note = h('p', { class: 'srk-note' });
  const sheet = h('section', { class: 'glass srk-sheet', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Surfboards', tabindex: '-1' },
    h('h2', {}, 'Surfboards'), h('div', { class: 'srk-body' }, stage, places, note),
    sheetFoot(glassButton(['Close', padBadge('sheet.open/back')], () => { audio.click(); close(); }, { class: 'srk-close', ariaLabel: 'Close' })));
  const scrim = h('div', { class: 'srk-scrim ui-interactive', hidden: true }, sheet);
  scrim.addEventListener('pointerdown', (e) => { if (e.target === scrim) close(); });
  layer.append(scrim);

  let opener: HTMLElement | null = null, giveBack: (() => void) | null = null;
  scene.events.once('shutdown', () => giveBack?.());

  /** Draw the rack in whole screen pixels per art pixel, so it stays crisp at any size and display scale. */
  const paint = (): void => {
    const w = stage.clientWidth * devicePixelRatio, tall = stage.clientHeight * devicePixelRatio;
    if (scrim.hidden || w < 1 || tall < 1) return;
    const px = Math.max(1, Math.round(tall / 170)), aw = Math.floor(w / px), ah = Math.floor(tall / px);
    art.width = aw; art.height = ah;
    art.style.width = `${(aw * px) / devicePixelRatio}px`; art.style.height = `${(ah * px) / devicePixelRatio}px`;
    const len = Math.round(ah * 0.86);
    paintRack(art.getContext('2d')!, { x: 1, y: 2, w: aw - 2, h: ah - 2, len, half: len * 0.115 }, state.savedSurfboards.map((b) => b?.design ?? null), state.savedSurfboards.map((_, i) => isShowcased(i)));
  };
  new ResizeObserver(paint).observe(stage);

  /** Rebuild after an edit, with the keyboard back on a control of that place. */
  const update = (slot: number, focus: string): void => {
    refresh();
    places.children[slot].querySelector<HTMLElement>(focus)?.focus();
  };

  const swatch = (hex: string, label: string): HTMLElement => h('span', { class: 'srk-color' }, h('i', { style: `background:${hex}` }), label);
  const colors = (d: SurfboardDesign): HTMLElement => (d.art
    ? h('div', { class: 'srk-colors' }, h('span', { class: 'srk-color' }, 'Hand-painted'))
    : h('div', { class: 'srk-colors' }, swatch(d.baseColor, colorName(BASE_COLORS, d.baseColor)), swatch(d.stripeColor, `${colorName(STRIPE_COLORS, d.stripeColor)} ${nameOf(DECALS, d.decal).toLowerCase()}`)));

  /** The name is a button; pressing it swaps in a text field, in place so a click elsewhere still lands. */
  const nameTag = (slot: number, b: CustomSurfboardData): HTMLButtonElement => {
    const tag = h('button', { type: 'button', class: 'srk-name', 'aria-label': `Rename ${b.name}`, title: 'Rename' }, h('span', {}, b.name), h('i', { 'aria-hidden': 'true' }));
    tag.addEventListener('click', () => {
      audio.click();
      const input = nameField(slot, b);
      tag.replaceWith(input);
      input.focus(); input.select();
    });
    return tag;
  };
  const nameField = (slot: number, b: CustomSurfboardData): HTMLInputElement => {
    const input = h('input', { class: 'srk-input', type: 'text', maxlength: String(BOARD_NAME_MAX), 'aria-label': 'Board name', autocomplete: 'off', spellcheck: 'false' });
    input.value = b.name;
    let done = false;
    const finish = (keep: boolean, refocus: boolean): void => {
      if (done) return;
      done = true;
      const old = b.name;
      if (keep && renameRackBoard(slot, input.value) !== old) { audio.click(); on.changed(); }
      const tag = nameTag(slot, b);
      input.replaceWith(tag);
      if (refocus) tag.focus();
    };
    // The game listens for keys on the window, so nothing typed here may get that far.
    for (const type of ['keydown', 'keyup', 'keypress'] as const) input.addEventListener(type, (e) => e.stopPropagation());
    input.addEventListener('keydown', (e) => {
      if (e.isComposing) return;
      if (e.key === 'Enter') { e.preventDefault(); finish(true, true); }
      else if (e.key === 'Escape') finish(false, true);
    });
    input.addEventListener('blur', () => finish(true, false));
    return input;
  };

  const filled = (slot: number, b: CustomSurfboardData): HTMLElement => h('article', { class: 'srk-place' },
    nameTag(slot, b),
    h('p', {}, build(b.design)),
    colors(b.design),
    h('p', { class: 'srk-soft' }, `Saved on Day ${b.day}`),
    isShowcased(slot)
      ? h('div', { class: 'srk-shown srk-act', tabindex: '-1' }, 'On show')
      : glassButton('Put on show', () => { showcaseRackBoard(slot); audio.chime(); on.changed(); update(slot, '.srk-act'); }, { variant: 'primary', class: 'srk-act' }));

  const vacant = (slot: number): HTMLElement => {
    const latest = unrackedBoard();
    return h('article', { class: 'srk-place srk-place--empty' },
      h('h3', {}, 'Empty place'),
      h('p', { class: 'srk-soft' }, latest ? `Your latest board (${build(latest).toLowerCase()}) would fit here.` : 'Finish a board at the Surfboard Shop to fill it.'),
      latest ? glassButton('Keep your latest board', () => { saveBoardToRack(slot, latest); audio.stamp(); on.changed(); update(slot, '.srk-name'); }, { variant: 'primary', class: 'srk-act' }) : null);
  };

  function refresh(): void {
    places.replaceChildren(...Array.from({ length: RACK_SLOTS }, (_, i) => { const b = rackBoard(i); return b ? filled(i, b) : vacant(i); }));
    note.textContent = unrackedBoard()
      ? 'Your latest board is on show but not on the rack. Putting another one on show replaces it.'
      : state.lastSurfboard ? 'The board on show also stands beside your Beach Grill.' : 'You can keep three boards here and put one on show.';
    paint();
  }
  function open(): void {
    opener = document.activeElement as HTMLElement | null;
    scrim.hidden = false;
    giveBack = openSheet({
      step: 'sheet.open', el: sheet, scene,
      on: (e) => {
        if (e.id !== 'back' || !e.down) return;
        const at = document.activeElement;
        if (at instanceof HTMLInputElement) { const place = at.closest('.srk-place'); at.blur(); place?.querySelector<HTMLElement>('.srk-name')?.focus(); } else close();
      },
    });
    refresh();
    sheet.focus();
  }
  function close(): boolean {
    if (scrim.hidden) return false;
    if (scrim.contains(document.activeElement)) (document.activeElement as HTMLElement).blur(); // also keeps a half-typed name
    scrim.hidden = true;
    giveBack?.(); giveBack = null;
    if (opener?.isConnected) opener.focus();
    return true;
  }
  return { get isOpen() { return !scrim.hidden; }, open, close };
}
