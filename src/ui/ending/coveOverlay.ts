// The cove's HTML: one quiet button for whatever is in reach, the photo held up to the view, and the credits.
import type Phaser from 'phaser';
import { AFTER_CREDITS, CREDITS, PHOTO, PHOTO_VIEW } from '../../config/endingData';
import { prompt, swap } from '../dom/prompts';
import { glassButton, h, mountSceneUi } from '../dom/UiOverlay';
import { polaroid } from './keepsakes';
import { clamp01, smooth } from '../paint/pixels';
import './ending.css';

export interface CoveOverlay {
  /** The action in reach, or null for none. */
  offer(label: string | null): void;
  /** A line at the foot of the screen, or null. `pad` is the same line for a gamepad. */
  say(line: string | null, pad?: string): void;
  /** The photo in your hand: 0..1 raised, 0..1 melted into the real view behind it. */
  photo(raised: number, melted: number): void;
  /** The credits, 0..1 rolled. Null puts them away. */
  credits(k: number | null): void;
  choice(on: boolean): void;
  /** Keyboard focus on the choice, once the key that skipped the credits is up again. */
  focusChoice(): void;
}

export function mountCove(scene: Phaser.Scene, hooks: { act(): void; stay(): void; home(): void }): CoveOverlay {
  const layer = mountSceneUi(scene, 'nautical', 'cove-ui');
  const label = h('span', {}), action = glassButton([label, prompt('far.shore/use')], hooks.act, { class: 'cove-act' });
  const line = h('p', { class: 'cove-line', role: 'status' });
  action.hidden = line.hidden = true;

  const held = polaroid(), hand = h('div', { class: 'cove-photo' }, held.el);
  hand.hidden = true;
  hand.style.setProperty('--x', String(((PHOTO.x - PHOTO_VIEW.x) / PHOTO_VIEW.w) * 960));
  hand.style.setProperty('--y', String(((PHOTO.y - PHOTO_VIEW.y) / PHOTO_VIEW.h) * 540));
  hand.style.setProperty('--w', String((PHOTO.w / PHOTO_VIEW.w) * 960));

  const blocks = CREDITS.map((b) => h('section', {}, b.title && h('h3', {}, b.title), ...b.lines.map((l) => h('p', {}, l))));
  const roll = h('div', { class: 'cove-roll' }, ...blocks);
  const stay = glassButton(AFTER_CREDITS.stay, hooks.stay), home = glassButton(AFTER_CREDITS.home, hooks.home, { variant: 'primary' });
  const pick = h('div', { class: 'cove-choice' }, stay, home), credits = h('div', { class: 'cove-credits' }, roll, pick);
  credits.hidden = pick.hidden = true;
  layer.append(hand, credits, line, action);

  return {
    offer(text) {
      const gone = text === null;
      if (action.hidden !== gone) { if (gone && document.activeElement === action) action.blur(); action.hidden = gone; }
      if (text !== null && label.textContent !== text) label.textContent = text;
    },
    say(text, pad = text ?? '') {
      line.hidden = text === null;
      if (text === null || line.dataset.says === text) return;
      line.dataset.says = text;
      line.replaceChildren(pad === text ? text : swap([text], [pad]));
    },
    photo(raised, melted) {
      hand.hidden = raised <= 0;
      hand.style.transform = `translateY(${((1 - smooth(raised)) * 112).toFixed(2)}%) rotate(${((1 - smooth(raised)) * 7).toFixed(2)}deg)`;
      held.picture.style.opacity = (1 - smooth(melted)).toFixed(3);
    },
    credits(k) {
      credits.hidden = k === null;
      if (k === null) return;
      // The last block comes to rest in the middle of the screen.
      const last = blocks[blocks.length - 1].lastElementChild as HTMLElement, room = layer.clientHeight, rest = last.offsetTop + last.offsetHeight / 2 - room * 0.42;
      roll.style.transform = `translateY(${(room + (-rest - room) * k).toFixed(2)}px)`;
      credits.style.setProperty('--dim', smooth(clamp01(k * 14)).toFixed(3));
    },
    choice(on) { pick.hidden = !on; },
    focusChoice() { home.focus({ preventScroll: true }); },
  };
}
