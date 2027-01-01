// The Keepsakes button on the Harbor's bottom row and the sheet it opens: three things to buy, for looks only.
import type Phaser from 'phaser';
import { KEEP_UI, KEEPSAKES } from '../../config/afterData';
import { state } from '../../state/GameState';
import { audio } from '../../systems/AudioManager';
import { catLookOf } from '../../systems/CatCare';
import { buyKeepsake, type Keepsakes } from '../../systems/GoldenRetirement';
import { boatDims, boatLayers, currentBoatLook } from '../boatArt';
import { CAT_H, CAT_W, paintCanvas, playerCat } from '../cat/catCanvas';
import { openSheet } from '../actions';
import { padBadge } from '../dom/padHints';
import { sheetFoot } from '../dom/sheetFoot';
import { glassButton, h, mountSceneUi } from '../dom/UiOverlay';
import { paintPierLights } from '../pierLights';
import { money } from '../widgets';
import './keepShop.css';

export interface KeepSheet { readonly isOpen: boolean; close(): boolean }

function plain(w: number, h: number, draw: (ctx: CanvasRenderingContext2D) => void): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d')!);
  return c;
}

/** Each one as it will look on what you own today. */
const PICTURES: Record<keyof Keepsakes, () => HTMLCanvasElement> = {
  trim() {
    const look = { ...currentBoatLook(), trim: true }, { back, front } = boatLayers(look), { w, h: tall } = boatDims(look.level), layer = (g: typeof back) => plain(w, tall, (ctx) => g.paint(ctx));
    return plain(w, tall, (ctx) => { ctx.drawImage(layer(back), 0, 0); ctx.drawImage(layer(front), 0, 0); });
  },
  hat() {
    // Without the empty room his widest pose needs.
    const cat = playerCat({ ...catLookOf(state), hat: true } as Parameters<typeof playerCat>[0]), k = cat.width / CAT_W;
    return plain(26 * k, CAT_H * k, (ctx) => { ctx.drawImage(cat, -(CAT_W - 26) / 2 * k, 0); });
  },
  lanterns: () => paintCanvas(80, 28, (g) => paintPierLights(g, [{ from: [0, 3], to: [80, 3], count: 5, sag: 7 }], 0), 2),
};

/** Adds the button to `row`. `bought` runs after each buy, to save and to redraw the dock. */
export function openKeepsakes(scene: Phaser.Scene, row: HTMLElement, bought: () => void): KeepSheet {
  const layer = mountSceneUi(scene, 'boathouse', 'keepshop-ui'), list = h('div', { class: 'ks-list' }), jar = h('span', { class: 'ks-jar' });
  const done = glassButton(['Close', padBadge('sheet.open/back')], () => { audio.click(); close(); }, { ariaLabel: 'Close' });
  const sheet = h('section', { class: 'glass ks-sheet', role: 'dialog', 'aria-modal': 'true', 'aria-label': KEEP_UI.open, tabindex: '-1' },
    h('header', {}, h('h2', {}, KEEP_UI.title), jar), list, sheetFoot(done));
  const scrim = h('div', { class: 'ks-scrim ui-interactive', hidden: true }, sheet);
  scrim.addEventListener('pointerdown', (e) => { if (e.target === scrim) close(); });
  layer.append(scrim);
  let giveBack: (() => void) | null = null;

  function refresh(): void {
    jar.textContent = money(state.money);
    list.replaceChildren(...KEEPSAKES.map((k) => {
      const mine = state.keepsakes[k.id], short = k.cost - state.money;
      const buy = glassButton(mine ? KEEP_UI.owned : money(k.cost), () => {
        if (!buyKeepsake(state, k.id, k.cost)) return;
        bought(); refresh();
        sheet.focus();
      }, { variant: mine ? 'glass' : 'primary', class: 'ks-buy' });
      buy.disabled = mine || short > 0;
      if (!mine) buy.setAttribute('aria-label', `${k.name}, ${money(k.cost)}`);
      return h('article', { class: `ks-item ks-item--${k.id}` }, h('div', { class: 'ks-art' }, PICTURES[k.id]()), h('h3', {}, k.name), h('p', {}, k.blurb), buy,
        !mine && short > 0 ? h('p', { class: 'ks-short' }, KEEP_UI.short.replace('{short}', money(short))) : null);
    }));
  }
  function close(): boolean {
    if (scrim.hidden) return false;
    scrim.hidden = true;
    giveBack?.(); giveBack = null;
    opener.focus({ preventScroll: true });
    return true;
  }
  const opener = glassButton(KEEP_UI.open, () => {
    audio.click(); refresh(); scrim.hidden = false;
    giveBack ??= openSheet({ step: 'sheet.open', el: scrim, scene, on: (e) => { if (e.id === 'back' && e.down) close(); } });
    sheet.focus();
  }, { class: 'ks-open' });
  row.append(opener);
  return { get isOpen() { return !scrim.hidden; }, close };
}
