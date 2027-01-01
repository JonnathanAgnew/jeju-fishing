// The cat's toys at the Harbor: one small bar over the dock's left end, so the pier he plays on stays in view. Its heart pets him and
// fills with his bond. Its paw opens a sheet with the rest: his mood, what the next rank brings, the jar, the yarn and the shells he found.
import type Phaser from 'phaser';
import { SHELLS, TREAT, YARN } from '../../config/catCareData';
import { speciesById } from '../../config/fishData';
import { state } from '../../state/GameState';
import { audio } from '../../systems/AudioManager';
import { buyTreat, buyYarn, isFull, moodPerks, nextRank, rankInfo, snackFish } from '../../systems/CatCare';
import { paintCanvas } from '../cat/catCanvas';
import type { CatPlay } from '../cat/catPlay';
import { paintShell } from '../cat/catProps';
import { onAction, openSheet } from '../actions';
import { money } from '../widgets';
import { catButtons } from './catOverlay';
import { PICTURES } from './customizeSheet';
import { harborSheet, type HarborSheet } from './harborSheet';
import { fishIcon, heartMeter, pawIcon, yarnIcon } from './icons';
import { padBadge } from './padHints';
import { Tip, tipped } from './tip';
import { glassButton, h } from './UiOverlay';
import './catBar.css';

const SHELL_W = 9, SHELL_H = 8;
const shellArt = new Map<number, string>();
function shellImage(i: number): string {
  let src = shellArt.get(i);
  if (!src) shellArt.set(i, src = paintCanvas(SHELL_W, SHELL_H, (g) => paintShell(g, i, SHELL_W / 2, SHELL_H - 0.5), 2).toDataURL());
  return src;
}

export interface CatBar {
  el: HTMLElement;
  sheet: HarborSheet;
  refresh(): void;
  /** Whether the focus ring is on him, which is when the pad's buttons reach his toys. */
  near(on: boolean): void;
  /** The button that takes the yarn out. */
  yarn: HTMLElement;
  /** Whether the offer to fill the empty jar is up. */
  readonly offering: boolean;
}

export function mountCatBar(scene: Phaser.Scene, layer: HTMLElement, o: { play: CatPlay; live: () => boolean; spent: () => void }): CatBar {
  const { play, live } = o;
  const canTreat = () => state.catCare.treats < TREAT.max && state.money >= TREAT.cost;
  const buyOne = () => { if (buyTreat(state)) o.spent(); };
  const buyBall = () => { if (buyYarn(state)) o.spent(); };

  // With the jar empty the pad's treat button tosses him a fish, if there is one. Ahead of the jar's own listener, which opens the offer.
  let tossed = false;
  onAction(scene, (e) => { if (e.down && e.id === 'treat') { tossed = live() && state.catCare.treats < 1 && !isFull(state) && !fish.hidden; if (tossed) fish.click(); } });
  const { treat, laser, refresh: refreshButtons } = catButtons(scene, play, live, { name: tipped, empty: () => { if (tossed) tossed = false; else offer(); } });
  treat.append(padBadge('harbor.cat/treat', 'cat-pad'));
  const heart = heartMeter();
  const bond = glassButton(heart, () => { if (live()) { play.press(); play.letGo(); } }, { class: 'cat-bond', ariaLabel: 'Pet' });
  const about = glassButton(pawIcon(), () => { if (live()) { audio.click(); sheet.open(); } }, { class: 'cat-about', ariaLabel: 'How your cat is doing' });
  const price = h('span', {}, money(YARN.cost));
  const yarn = glassButton([yarnIcon(), price, padBadge('harbor.cat/yarn', 'cat-pad')], () => {
    if (!live()) return;
    if (state.catCare.yarn) { audio.click(); play.toggleYarn(); } else buyBall();
  }, { class: 'cat-yarn' });
  const fish = glassButton([fishIcon(), padBadge('harbor.cat/treat', 'cat-pad')], () => {
    const f = snackFish(state)[0];
    if (live() && f) { play.fish(f.id); refresh(); }
  }, { class: 'cat-fish' });
  const el = h('section', { class: 'glass cat-bar', 'aria-label': 'Cat toys' }, bond, treat, laser, yarn, fish, about);
  const tip = new Tip(layer, el);

  // ---------- an empty jar ----------
  const offerLine = h('p'), offerBuy = glassButton('', () => { const had = state.catCare.treats; buyOne(); if (state.catCare.treats > had) closeOffer(); }, { class: 'cat-offer__buy' });
  const offerBox = h('div', { class: 'cat-offer ui-interactive', role: 'dialog', 'aria-label': 'Out of treats', hidden: true }, offerLine, offerBuy);
  treat.after(offerBox);
  let giveBack: (() => void) | null = null;
  const away = (e: Event) => { if (![offerBox, treat].some((b) => b.contains(e.target as Node))) closeOffer(); };
  // A second click on the jar takes the offer back.
  treat.addEventListener('click', (e) => { if (!offerBox.hidden) { e.stopImmediatePropagation(); closeOffer(); } }, true);
  function closeOffer(): void {
    if (offerBox.hidden) return;
    offerBox.hidden = true;
    window.removeEventListener('pointerdown', away, true);
    giveBack?.(); giveBack = null;
    treat.focus({ preventScroll: true });
  }
  function offer(): void {
    audio.click();
    const can = canTreat();
    offerLine.textContent = 'The jar is empty.';
    offerBuy.textContent = can ? `Buy a treat for ${money(TREAT.cost)}` : `A treat is ${money(TREAT.cost)}`;
    offerBuy.disabled = !can;
    offerBox.hidden = false;
    giveBack = openSheet({ step: 'sheet.open', el: offerBox, scene, on: (e) => { if (e.down && e.id === 'back') closeOffer(); } });
    window.addEventListener('pointerdown', away, true);
    offerBuy.focus({ preventScroll: true });
  }
  scene.events.once('shutdown', () => { tip.stop(); window.removeEventListener('pointerdown', away, true); });

  const rows = (): HTMLElement[] => {
    const c = state.catCare, rank = rankInfo(state), up = nextRank(state);
    const fill = h('i');
    fill.style.width = `${up ? ((c.bond - rank.at) / (up.at - rank.at)) * 100 : 100}%`;
    const shop = (name: string, line: string, label: string, can: boolean, act: () => void) => {
      const b = glassButton(label, act, { variant: can ? 'primary' : 'glass', class: 'cat-shop__buy', ariaLabel: `${name}, ${label}` });
      b.disabled = !can;
      return h('div', { class: 'cat-shop' }, h('div', {}, h('h4', {}, name), h('p', {}, line)), b);
    };
    const art = PICTURES.cat();
    art.style.setProperty('--w', String(art.width)); art.style.setProperty('--h', String(art.height));
    return [
      h('div', { class: 'cat-who' },
        h('div', { class: 'cz-art cz-art--cat', 'aria-hidden': 'true' }, art),
        h('div', { class: 'cat-who__text' },
          h('h3', {}, rank.name), h('p', {}, `${moodPerks(state).name} today. ${rank.perk}`),
          h('span', { class: 'cat-bond-bar', 'aria-hidden': 'true' }, fill),
          h('p', { class: 'cat-next' }, up ? `${up.name} at ${up.at} bond points, ${up.at - c.bond} to go: ${up.perk.charAt(0).toLowerCase()}${up.perk.slice(1)}` : `${c.bond} bond points, as close as can be.`))),
      shop('Treats', `${c.treats} of ${TREAT.max} in the jar.`, c.treats >= TREAT.max ? 'Jar full' : `Buy for ${money(TREAT.cost)}`, canTreat(), buyOne),
      shop('Yarn ball', c.yarn ? 'Throw it down the pier and he brings it back.' : 'Throw it, and off he goes.', c.yarn ? 'Owned' : `Buy for ${money(YARN.cost)}`, !c.yarn && state.money >= YARN.cost, buyBall),
      h('div', { class: 'cat-shells' }, h('h4', {}, 'Shells he brought you'), h('ul', { class: 'cat-shelf' }, ...SHELLS.map((name, i) => {
        const got = c.shells.includes(i);
        return h('li', { class: got ? 'is-found' : '', title: got ? name : 'He may bring you one', 'aria-label': got ? name : 'Empty spot' }, h('img', { src: shellImage(i), alt: '', draggable: 'false' }));
      }))),
    ];
  };
  const sheet = harborSheet(scene, layer, { title: 'Your cat', className: 'pier-sheet--cat', opener: () => about, rows });

  function refresh(): void {
    const c = state.catCare, rank = rankInfo(state), up = nextRank(state), full = isFull(state), snack = snackFish(state)[0], out = play.yarnOut;
    heart.style.setProperty('--full', String(up ? (c.bond - rank.at) / (up.at - rank.at) : 1));
    tipped(bond, 'Pet');
    tipped(about, `${rank.name}, ${moodPerks(state).name.toLowerCase()} today`);
    price.hidden = c.yarn;
    yarn.disabled = !c.yarn && state.money < YARN.cost;
    tipped(yarn, out ? 'Put the yarn away' : c.yarn ? 'Roll yarn' : `Buy a yarn ball for ${money(YARN.cost)}`);
    yarn.setAttribute('aria-label', c.yarn ? 'Roll yarn' : `Buy a yarn ball ${money(YARN.cost)}`);
    if (c.yarn) yarn.setAttribute('aria-pressed', String(out));
    yarn.classList.toggle('is-next', c.yarn);
    fish.hidden = !snack;
    fish.classList.toggle('is-next', c.treats < 1);
    fish.classList.toggle('is-full', full);
    tipped(fish, snack ? (full ? 'He’s full for today' : `Toss him the ${speciesById(snack.species).name}`) : 'Toss a fish');
    fish.setAttribute('aria-label', 'Toss a fish');
    refreshButtons();
    sheet.refresh();
    tip.update();
  }
  refresh();
  return { el, sheet, refresh, yarn, get offering() { return !offerBox.hidden; }, near: (on) => { el.classList.toggle('is-near', on); } };
}
