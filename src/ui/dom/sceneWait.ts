// The moment between two scenes while the next one's code is still on its way: a quiet line if it's slow, and a card with a
// second try if it doesn't come. The save is in storage, so reloading the page is always a safe way out.
import type Phaser from 'phaser';
import { SLOW_AFTER_MS } from '../../config/gameConfig';
import { fetchScene, LostScript } from '../../scenes/sceneLoader';
import { openSheet } from '../actions';
import { sheetFoot } from './sheetFoot';
import { glassButton, h, uiRoot } from './UiOverlay';
import './sceneWait.css';

const veil = (attrs: Record<string, string>, ...inside: HTMLElement[]) => h('div', { class: 'ui-layer theme-nautical scene-wait is-in', ...attrs }, ...inside);

/** Resolves when the player wants another try. */
function askAgain(): Promise<void> {
  return new Promise((ok) => {
    const again = glassButton('Try again', () => { giveBack(); card.remove(); ok(); }, { variant: 'primary' });
    const card = veil({ role: 'alertdialog', 'aria-label': 'The next scene did not load' }, h('div', { class: 'glass scene-wait__card' },
      h('h2', {}, 'The next scene did not load'),
      h('p', {}, 'Check your connection and try again. If the page reloads, you carry on from your last save.'),
      sheetFoot(glassButton('Reload the page', () => location.reload()), again)));
    card.classList.add('ui-interactive');
    uiRoot().append(card);
    // Escape must not throw the visit away, so nothing here answers to it.
    const giveBack = openSheet({ step: 'sheet.open', el: card, on: () => undefined });
    again.focus({ preventScroll: true });
  });
}

/** Is the site answering? Reloading without it would leave the player on the browser's own error page. */
const siteAnswers = (): Promise<boolean> => fetch(location.href, { cache: 'no-store' }).then((r) => r.ok, () => false);

/** True once the scene can start. False when `gaveUp` says nobody is waiting for it any more. */
export async function waitForScene(game: Phaser.Game, key: string, gaveUp: () => boolean): Promise<boolean> {
  for (let asked = false; ; asked = true) {
    const line = veil({ role: 'status' }), slow = setTimeout(() => { line.append(h('div', { class: 'glass glass-pill' }, 'Getting the next scene ready')); }, SLOW_AFTER_MS);
    uiRoot().append(line);
    try {
      await fetchScene(game, key);
      return true;
    } catch (err) {
      console.warn(`The ${key} scene did not load.`, err);
      // A second try can be refused on the spot, so only a fresh page is sure to get the script.
      if (asked && err instanceof LostScript && !gaveUp() && await siteAnswers()) location.reload();
    } finally {
      clearTimeout(slow);
      line.remove();
    }
    if (gaveUp()) return false;
    await askAgain();
    if (gaveUp()) return false;
  }
}
