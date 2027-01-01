// The cat's toys at the Harbor: one small bar over the dock's left end, so the pier he plays on stays in view. Its heart fills with his
// bond and opens a sheet with the rest: his mood, what the next rank brings, the jar, the yarn and the shells he found.
import type Phaser from 'phaser';
import { SHELLS, TREAT, YARN } from '../../config/catCareData';
import { speciesById } from '../../config/fishData';
import { state } from '../../state/GameState';
import { audio } from '../../systems/AudioManager';
import { buyTreat, buyYarn, isFull, moodPerks, nextRank, rankInfo, snackFish } from '../../systems/CatCare';
import { paintCanvas } from '../cat/catCanvas';
import type { CatPlay } from '../cat/catPlay';
import { paintShell } from '../cat/catProps';
import { onAction } from '../actions';
import { money } from '../widgets';
import { catButtons } from './catOverlay';
import { PICTURES } from './customizeTiles';
import { harborSheet, type HarborSheet } from './harborSheet';
import { fishIcon, heartMeter, treatIcon, yarnIcon } from './icons';
import { padBadge } from './padHints';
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
}

export function mountCatBar(scene: Phaser.Scene, layer: HTMLElement, o: { play: CatPlay; live: () => boolean; spent: () => void }): CatBar {
  const { play, live } = o;
  const canTreat = () => state.catCare.treats < TREAT.max && state.money >= TREAT.cost;
  const buyOne = () => { if (buyTreat(state)) o.spent(); };
  const buyBall = () => { if (buyYarn(state)) o.spent(); };

  // Ahead of the jar's own button, which may empty the jar.
  onAction(scene, (e) => { if (e.down && e.id === 'treat' && state.catCare.treats < 1 && !isFull(state)) fish.click(); });
  const { treat, laser, refresh: refreshButtons } = catButtons(scene, play, live);
  treat.append(padBadge('harbor.cat/treat', 'cat-pad'));
  const heart = heartMeter();
  const bond = glassButton(heart, () => { if (live()) { audio.click(); sheet.open(); } }, { class: 'cat-bond', ariaLabel: 'How your cat is doing' });
  const buy = glassButton([treatIcon(), money(TREAT.cost)], () => { if (live()) buyOne(); }, { class: 'cat-buy', ariaLabel: `Buy a treat ${money(TREAT.cost)}` });
  const price = h('span', {}, money(YARN.cost));
  const yarn = glassButton([yarnIcon(), price, padBadge('harbor.cat/yarn', 'cat-pad')], () => {
    if (!live()) return;
    if (state.catCare.yarn) play.roll(); else buyBall();
  }, { class: 'cat-yarn' });
  const fish = glassButton([fishIcon(), padBadge('harbor.cat/treat', 'cat-pad')], () => {
    const f = snackFish(state)[0];
    if (live() && f) { play.fish(f.id); refresh(); }
  }, { class: 'cat-fish' });
  const el = h('section', { class: 'glass cat-bar', 'aria-label': 'Cat toys' }, bond, treat, buy, laser, yarn, fish);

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
      shop('Yarn ball', c.yarn ? 'His to chase down the pier.' : 'Roll it, and off he goes.', c.yarn ? 'Owned' : `Buy for ${money(YARN.cost)}`, !c.yarn && state.money >= YARN.cost, buyBall),
      h('div', { class: 'cat-shells' }, h('h4', {}, 'Shells he brought you'), h('ul', { class: 'cat-shelf' }, ...SHELLS.map((name, i) => {
        const got = c.shells.includes(i);
        return h('li', { class: got ? 'is-found' : '', title: got ? name : 'He may bring you one', 'aria-label': got ? name : 'Empty spot' }, h('img', { src: shellImage(i), alt: '', draggable: 'false' }));
      }))),
    ];
  };
  const sheet = harborSheet(scene, layer, { title: 'Your cat', className: 'pier-sheet--cat', opener: () => bond, rows });

  function refresh(): void {
    const c = state.catCare, rank = rankInfo(state), up = nextRank(state), full = isFull(state), snack = snackFish(state)[0], empty = c.treats < 1 && !full;
    heart.style.setProperty('--full', String(up ? (c.bond - rank.at) / (up.at - rank.at) : 1));
    bond.title = `${rank.name}, ${moodPerks(state).name.toLowerCase()} today`;
    treat.hidden = empty;
    buy.hidden = !empty;
    buy.disabled = !canTreat();
    buy.title = `Buy a treat for ${money(TREAT.cost)}`;
    price.hidden = c.yarn;
    yarn.disabled = !c.yarn && state.money < YARN.cost;
    yarn.title = c.yarn ? 'Roll the yarn' : `Buy a yarn ball for ${money(YARN.cost)}`;
    yarn.setAttribute('aria-label', c.yarn ? 'Roll yarn' : `Buy a yarn ball ${money(YARN.cost)}`);
    yarn.classList.toggle('is-next', c.yarn);
    fish.hidden = !snack;
    fish.classList.toggle('is-next', c.treats < 1);
    fish.classList.toggle('is-full', full);
    fish.title = snack ? (full ? 'He’s full for today' : `Toss him the ${speciesById(snack.species).name}`) : '';
    fish.setAttribute('aria-label', 'Toss a fish');
    refreshButtons();
    sheet.refresh();
  }
  refresh();
  return { el, sheet, refresh, near: (on) => { el.classList.toggle('is-near', on); } };
}
