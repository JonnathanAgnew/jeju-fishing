// What the morning Gazette carries after the voyage: a postcard, the slow tide switch and the album of cards kept.
import { cardById, type Card } from '../../config/quietData';
import { CARD_UI, CARD_WORDS, SLOW_UI } from '../../config/afterData';
import { regularById } from '../../config/regularsData';
import type { GameState } from '../../state/GameState';
import { sailedHome, setSlowTide, slowTideOn, todaysCard } from '../../systems/GoldenRetirement';
import { audio } from '../../systems/AudioManager';
import { openSheet } from '../actions';
import { padTag, prompt } from '../dom/prompts';
import { sheetFoot } from '../dom/sheetFoot';
import { glassButton, glassSwitch, h } from '../dom/UiOverlay';
import { portraitCanvas } from '../regulars/regularArt';
import './paper.css';

const PER_PAGE = 6;

/** One regular can have several cards on a page, so each gets a copy of the portrait. */
const stamp = (c: Card) => { const art = portraitCanvas(c.from).cloneNode() as HTMLCanvasElement; art.getContext('2d')!.drawImage(portraitCanvas(c.from), 0, 0); art.className = 'pc-stamp'; art.setAttribute('aria-hidden', 'true'); return art; };
const sender = (c: Card) => regularById(c.from).name;

/** Today's wish, for the corner of the screen at sea. */
export function wishPill(s: GameState): { el: HTMLElement; granted(): void } | null {
  const c = todaysCard(s);
  if (!c) return null;
  const mark = h('span', { class: 'fh-wish__mark', 'aria-hidden': 'true' }), text = h('span', {}, `${sender(c)}: ${CARD_WORDS[c.id].wish}`);
  const el = h('div', { class: 'glass glass-pill fh-sea fh-wish' }, mark, text);
  const granted = () => { el.classList.add('is-granted'); text.textContent = CARD_UI.granted; };
  if (s.postcards.granted) granted();
  return { el, granted };
}

/** What granting today's wish says, at sea and on the receipt. */
export function grantedLine(s: GameState): string {
  const c = cardById(s.postcards.wish);
  return c ? `${CARD_UI.granted}. ${CARD_UI.kept.replace('{name}', sender(c))}` : '';
}

function album(s: GameState, onClose: () => void): HTMLElement {
  const kept = [...s.postcards.album].reverse(), pages = Math.max(1, Math.ceil(kept.length / PER_PAGE));
  let page = 0;
  const sheet = h('ul', { class: 'pc-sheet' }), count = h('span', { class: 'pc-count', 'aria-live': 'polite' });
  const turn = (by: number) => { audio.click(); page += by; paint(); };
  const less = glassButton(CARD_UI.less, () => turn(-1)), more = glassButton(CARD_UI.more, () => turn(1));
  const paint = () => {
    sheet.replaceChildren(...kept.slice(page * PER_PAGE, (page + 1) * PER_PAGE).map(({ id, day }) => {
      const c = cardById(id)!;
      return h('li', { class: 'pc-card' }, stamp(c),
        h('b', {}, sender(c)), h('span', { class: 'pc-day' }, CARD_UI.day.replace('{day}', String(day))),
        h('p', { class: 'pc-note' }, CARD_WORDS[id].note));
    }));
    count.textContent = `${kept.length} / ${Object.keys(CARD_WORDS).length}`;
    less.disabled = page === 0; more.disabled = page >= pages - 1;
  };
  paint();
  less.hidden = more.hidden = pages < 2;
  return h('div', { class: 'pc-album', role: 'dialog', 'aria-label': CARD_UI.title },
    h('header', {}, h('h2', {}, CARD_UI.title), count),
    kept.length ? sheet : h('p', { class: 'pc-empty' }, CARD_UI.empty),
    sheetFoot(glassButton(CARD_UI.back, onClose, { class: 'pc-back' }), null, less, more));
}

export interface PaperExtras {
  /** Flip the slow tide switch. */
  slowTide(): void;
  /** Open the album. While it is open it hears the controls itself. */
  postcards(): void;
}

/** Adds the card, the switch and the album button to a printed paper. Nothing is added before the player has sailed. */
export function dressPaper(paper: HTMLElement, s: GameState, onTide: () => void): PaperExtras | null {
  const card = todaysCard(s), foot = paper.querySelector<HTMLElement>('.gz-foot');
  if (!sailedHome(s) || !card || !foot) return null;

  foot.before(h('aside', { class: 'pc-today' }, stamp(card),
    h('div', {}, h('h3', {}, CARD_UI.from.replace('{name}', sender(card))), h('p', { class: 'pc-note' }, CARD_WORDS[card.id].note))));

  const says = h('span', { class: 'gz-tide__says' }), say = () => { says.textContent = slowTideOn(s) ? SLOW_UI.on : SLOW_UI.off; };
  const flip = glassSwitch(SLOW_UI.label, () => slowTideOn(s), (on) => { audio.click(); setSlowTide(s, on); say(); onTide(); });
  flip.querySelector('.g-switch__label')!.append(prompt('fishing.paper/slowTide', { class: 'gz-key' }));
  say();

  let open: HTMLElement | null = null, giveBack: (() => void) | null = null;
  const cover = (on: boolean) => { for (const el of paper.children) if (el !== open) el.toggleAttribute('inert', on); };
  const close = () => { cover(false); open?.remove(); open = null; giveBack?.(); giveBack = null; audio.click(); opener.focus({ preventScroll: true }); };
  const opener = glassButton([CARD_UI.album, padTag('fishing.paper/postcards')], () => {
    audio.click();
    paper.append((open = album(s, close)));
    cover(true);
    giveBack = openSheet({ step: 'sheet.open', el: open, on: (e) => { if (e.id === 'back' && e.down) close(); } });
    open.querySelector<HTMLElement>('.pc-back')!.focus({ preventScroll: true });
  }, { class: 'gz-album' });
  foot.classList.add('is-full');
  foot.prepend(h('div', { class: 'gz-tide' }, flip, says));
  foot.append(opener);
  fit(paper);

  return { slowTide: () => flip.click(), postcards: () => opener.click() };
}

/** The card makes the paper taller than its own sizes allow for, so a long page is set in smaller type. */
function fit(paper: HTMLElement): void {
  const room = (paper.parentElement?.clientHeight ?? 0) * 0.96;
  for (let i = 0; i < 6 && room && paper.offsetHeight > room; i++) {
    paper.style.fontSize = `${parseFloat(getComputedStyle(paper).fontSize) * Math.max(0.9, room / paper.offsetHeight) * 0.995}px`;
  }
}
