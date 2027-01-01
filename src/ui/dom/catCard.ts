// The Harbor's cat card: his bond and today's mood, the treat jar, leftovers, the laser, the yarn ball and the shell
// shelf. It hangs at the top of the clear middle column, above the chalkboard, the old box and the cats' own strip.
import Phaser from 'phaser';
import { SHELLS, TREAT, YARN } from '../../config/catCareData';
import { state } from '../../state/GameState';
import { buyTreat, buyYarn, isFull, moodPerks, nextRank, rankInfo, snackFish } from '../../systems/CatCare';
import { speciesById } from '../../config/fishData';
import { paintCanvas } from '../cat/catCanvas';
import type { CatPlay } from '../cat/catPlay';
import { paintShell } from '../cat/catProps';
import { onAction } from '../actions';
import { onUiScale } from '../uiScale';
import { money } from '../widgets';
import { catButtons } from './catOverlay';
import { padBadge } from './padHints';
import './catCard.css';
import { glassButton, h } from './UiOverlay';

/** World y the card must end above: the board on show over the chalkboard. */
const LOWEST = 119;
const SHELL_W = 9, SHELL_H = 8;

const shellArt = new Map<number, string>();
function shellImage(i: number): string {
  let src = shellArt.get(i);
  if (!src) shellArt.set(i, src = paintCanvas(SHELL_W, SHELL_H, (g) => paintShell(g, i, SHELL_W / 2, SHELL_H - 0.5), 2).toDataURL());
  return src;
}

export function mountCatCard(scene: Phaser.Scene, area: HTMLElement, o: { play: CatPlay; live: () => boolean; spent: () => void }): { refresh(): void; near(on: boolean): void } {
  const { play, live } = o;
  // Ahead of the jar's own button, which may empty the jar.
  onAction(scene, (e) => { if (e.down && e.id === 'treat' && state.catCare.treats < 1 && !isFull(state)) fish.click(); });
  const buttons = catButtons(scene, play, live);
  const rankName = h('b', { class: 'cat-card__rank' }), mood = h('span', { class: 'cat-card__mood' });
  const fill = h('i'), bar = h('span', { class: 'cat-card__bar', 'aria-hidden': 'true' }, fill), next = h('span', { class: 'cat-card__next' });
  // The pad reaches these only while the ring is on him, so near() shows their badges only then.
  buttons.treat.append(padBadge('harbor.cat/treat', 'cat-card__pad'));
  const jar = h('span', { class: 'cat-card__price' });
  const buy = glassButton([h('span', {}, 'Buy treat'), jar], () => { if (live() && buyTreat(state)) o.spent(); }, { class: 'cat-card__buy cat-card__buy--treat' });
  const yarnPrice = h('span', { class: 'cat-card__price' }), yarnName = h('span', {});
  const yarn = glassButton([yarnName, yarnPrice, padBadge('harbor.cat/yarn', 'cat-card__pad')], () => {
    if (!live()) return;
    if (state.catCare.yarn) play.roll();
    else if (buyYarn(state)) o.spent();
  }, { class: 'cat-card__buy cat-card__yarn' });
  const fish = glassButton(['Toss a fish', padBadge('harbor.cat/treat', 'cat-card__pad')], () => { const f = snackFish(state)[0]; if (live() && f) { play.fish(f.id); refresh(); } }, { class: 'cat-card__fish' });
  const shelf = h('ul', { class: 'cat-card__shelf', 'aria-label': 'Shell shelf' });
  const card = h('section', { class: 'glass cat-card', 'aria-label': 'Your cat' },
    h('div', { class: 'cat-card__head' }, rankName, mood),
    bar, next,
    h('div', { class: 'cat-card__row' }, buttons.treat, buttons.laser, buy),
    h('div', { class: 'cat-card__row' }, yarn, fish),
    shelf);
  area.append(card);

  /** The largest text, up to the chosen UI Scale, that keeps the card above the chalkboard. */
  const fit = () => {
    card.style.fontSize = '';
    const canvas = scene.game.canvas.getBoundingClientRect(), room = canvas.top + (LOWEST / 270) * canvas.height - card.getBoundingClientRect().top;
    if (!canvas.height || room <= 0) return;
    const rows = [...card.children, ...card.querySelectorAll('button')], fits = () => card.offsetHeight <= room && rows.every((r) => r.scrollWidth <= r.clientWidth + 1);
    if (fits()) return;
    let lo = 5, hi = parseFloat(getComputedStyle(card).fontSize);
    for (let i = 0; i < 7; i++) {
      const mid = (lo + hi) / 2;
      card.style.fontSize = `${mid}px`;
      if (fits()) lo = mid; else hi = mid;
    }
    card.style.fontSize = `${lo}px`;
  };

  function refresh(): void {
    const c = state.catCare, rank = rankInfo(state), up = nextRank(state), full = isFull(state), snack = snackFish(state)[0];
    rankName.textContent = rank.name;
    mood.textContent = `${moodPerks(state).name} today`;
    fill.style.width = `${up ? ((c.bond - rank.at) / (up.at - rank.at)) * 100 : 100}%`;
    next.textContent = up ? `${up.name} at ${up.at}: ${up.perk.charAt(0).toLowerCase()}${up.perk.slice(1, -1)}` : rank.perk.slice(0, -1);
    bar.title = up ? `${c.bond} of ${up.at} bond points` : `${c.bond} bond points`;
    jar.textContent = c.treats >= TREAT.max ? 'Jar full' : money(TREAT.cost);
    buy.disabled = c.treats >= TREAT.max || state.money < TREAT.cost;
    yarnName.textContent = c.yarn ? 'Roll yarn' : 'Yarn ball';
    yarnPrice.textContent = money(YARN.cost);
    yarnPrice.hidden = c.yarn;
    yarn.classList.toggle('is-next', c.yarn);
    yarn.disabled = !c.yarn && state.money < YARN.cost;
    fish.hidden = !snack;
    fish.classList.toggle('is-next', c.treats < 1);
    fish.title = snack ? (full ? 'He’s full for today' : `Toss him the ${speciesById(snack.species).name}`) : '';
    fish.classList.toggle('is-full', full);
    shelf.replaceChildren(...SHELLS.map((name, i) => {
      const got = c.shells.includes(i);
      return h('li', { class: got ? 'is-found' : '', title: got ? name : 'He may bring you one', 'aria-label': got ? name : 'Empty spot' }, h('img', { src: shellImage(i), alt: '', draggable: 'false' }));
    }));
    buttons.refresh();
    fit();
  }
  const ro = new ResizeObserver(fit);
  ro.observe(area);
  scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => ro.disconnect());
  onUiScale(scene, fit);
  void document.fonts.ready.then(fit);
  refresh();
  return { refresh, near: (on) => { card.classList.toggle('is-near', on); } };
}
