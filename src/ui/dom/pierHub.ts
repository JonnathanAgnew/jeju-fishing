// The Harbor's Activities sheet: the week ahead on top, then Special Orders, the pots and the five side games, each with a live status
// pill. Rules come from systems/PierActivities.ts and systems/HarborCalls.ts.
import type Phaser from 'phaser';
import { TRAP_COSTS } from '../../config/trapData';
import { state } from '../../state/GameState';
import { audio } from '../../systems/AudioManager';
import { festivalOn } from '../../systems/Festivals';
import { weekAhead, type PierDay, type PierEvent } from '../../systems/HarborCalls';
import { buyTrap, nextTrapCost, ordersActivity, pierActivities, potsActivity, recallPots, trapsReady, type PierActivity } from '../../systems/PierActivities';
import { festivalBadge } from '../festival/badge';
import { ballIcon } from '../volleyball/ballArt';
import { money } from '../widgets';
import { harborSheet, type HarborSheet } from './harborSheet';
import { lockIcon } from './icons';
import { glassButton, h } from './UiOverlay';
import './pierHub.css';

/** The pot shelf: pots owned, buy the next one, or pull back in what was dropped today. `changed` runs after either. */
export function potTools(changed: (bought: boolean) => void): HTMLElement {
  const t = state.crabTraps, cost = nextTrapCost(), tools = h('div', { class: 'pier-tools' });
  const shelf = h('span', { class: 'pier-pots', role: 'img', 'aria-label': `${t.owned} of ${TRAP_COSTS.length} pots owned` });
  TRAP_COSTS.forEach((_, i) => shelf.append(h('i', { class: i < t.owned ? 'on' : '' })));
  tools.append(shelf);
  if (cost !== null) {
    const short = cost - state.money;
    const b = glassButton(trapsReady() ? 'Haul first, then buy' : short > 0 ? `Next pot ${money(cost)}, need ${money(short)} more` : `Buy a pot for ${money(cost)}`, () => { if (buyTrap()) changed(true); }, { class: 'pier-buy' });
    b.disabled = short > 0 || trapsReady();
    tools.append(b);
  }
  if (t.deployed && !trapsReady()) tools.append(glassButton('Pull them back in', () => { recallPots(); audio.click(); changed(false); }, { class: 'pier-buy' }));
  return tools;
}

const pill = (a: PierActivity): HTMLElement => h('span', { class: `pier-pill pier-pill--${a.tone}` }, a.tone === 'locked' ? lockIcon() : null, a.tone === 'locked' ? a.status.replace('DAY', 'Day') : a.status);

const signOf = (day: number, e: PierEvent): HTMLElement | null => {
  const f = e.kind === 'festival' ? festivalOn(day) : null;
  return f ? festivalBadge(f.def.id, f.season) : e.kind === 'cup' ? ballIcon(0) : null;
};
const dayCell = ({ day, events }: PierDay, i: number): HTMLElement => h('li', { class: `pier-day ${i ? '' : 'is-today'} ${events.length ? 'is-on' : ''}`.trim() },
  h('b', {}, i === 0 ? 'Today' : i === 1 ? 'Tomorrow' : `Day ${day}`), ...events.map((e) => h('span', { class: `pier-event pier-event--${e.kind}` }, signOf(day, e), h('span', {}, e.text))));

export function pierHub(scene: Phaser.Scene, layer: HTMLElement, o: { opener: () => HTMLElement; play(scene: string): void; potsChanged(bought: boolean): void }): HarborSheet {
  const row = (a: PierActivity): HTMLElement => h('article', { class: `pier-row pier-row--${a.tone}`, 'data-part': a.id },
    h('div', { class: 'pier-row__main' },
      h('div', { class: 'pier-row__top' }, h('h3', {}, a.name), pill(a)),
      h('p', {}, a.blurb),
      a.id === 'traps' && a.tone !== 'locked' ? potTools(o.potsChanged) : null),
    a.canOpen ? glassButton(a.action, () => { audio.click(); o.play(a.scene); }, { variant: 'primary', class: 'pier-go', ariaLabel: `${a.action}: ${a.name}` }) : null);

  return harborSheet(scene, layer, {
    title: 'Activities & Calendar', className: 'pier-sheet--games', opener: o.opener,
    rows: () => [h('ol', { class: 'pier-week', 'aria-label': 'The week ahead' }, ...weekAhead().map(dayCell)), ...[ordersActivity(), potsActivity(), ...pierActivities()].map(row)],
  });
}
