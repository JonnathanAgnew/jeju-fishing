// The Harbor's pier buttons for the boardwalk strip, each with a live status pill: Special Orders opens
// its board, Crab & Shrimp Pots opens a small sheet with the pot shelf, and Pier Activities opens the
// sheet with the five side games. Rules come from systems/PierActivities.ts.
import { TRAP_COSTS } from '../../config/trapData';
import { state } from '../../state/GameState';
import { buyTrap, nextTrapCost, ordersActivity, pierActivities, pierHighlights, potsActivity, recallPots, trapsReady, type PierActivity } from '../../systems/PierActivities';
import { audio } from '../../systems/AudioManager';
import type Phaser from 'phaser';
import { openSheet } from '../actions';
import { lockIcon } from './icons';
import { padBadge } from './padHints';
import { money } from '../widgets';
import { glassButton, h } from './UiOverlay';
import './pierHub.css';

interface Sheet { readonly isOpen: boolean; open(): void; /** Returns true if it was open. */ close(): boolean; refresh(): void; }

export interface PierHub {
  buttons: HTMLButtonElement[];
  /** The five side games. */
  activities: Sheet;
  /** Buy, drop and haul crab & shrimp pots. */
  pots: Sheet;
  refresh(): void;
}

type Pill = Pick<PierActivity, 'status' | 'tone'>;

/** A two-line strip button: the name over its status pill. A locked pill shows a padlock and its day. */
function pierButton(name: string, onClick: () => void): { el: HTMLButtonElement; paint(pill: Pill, disabled?: boolean): void } {
  const pill = h('span', { class: 'pier-pill' });
  const el = glassButton([h('span', { class: 'pier-btn__name' }, name), pill], () => { audio.click(); onClick(); }, { variant: 'primary', class: 'pier-btn' });
  return {
    el,
    paint(p, disabled = false) {
      el.classList.toggle('is-locked', disabled);
      el.disabled = disabled;
      pill.className = `pier-pill pier-pill--${p.tone}`;
      if (p.tone === 'locked') pill.replaceChildren(lockIcon(), p.status.replace('DAY', 'Day'));
      else pill.textContent = p.status;
    },
  };
}

/** A glass dialog over the Harbor. Rebuilt on every refresh; keyboard focus stays on the same control. */
function createSheet(scene: Phaser.Scene, layer: HTMLElement, title: string, className: string, rows: () => HTMLElement[]): Sheet {
  const body = h('div', { class: 'pier-list' });
  const scrim = h('div', { class: 'pier-scrim ui-interactive', hidden: true },
    h('section', { class: `glass pier-sheet ${className}`.trim(), role: 'dialog', 'aria-modal': 'true', 'aria-label': title },
      h('header', { class: 'pier-head' },
        h('h2', {}, title),
        glassButton(['Close', padBadge('sheet.open/back')], () => { audio.click(); close(); }, { class: 'pier-close', ariaLabel: 'Close' })),
      body));
  scrim.addEventListener('click', (e) => { if (e.target === scrim) close(); });
  layer.append(scrim);
  let giveBack: (() => void) | null = null;

  const refresh = () => {
    if (scrim.hidden) return;
    const controls = () => [...body.querySelectorAll<HTMLButtonElement>('button')];
    const at = controls().indexOf(document.activeElement as HTMLButtonElement);
    body.replaceChildren(...rows());
    if (at >= 0) (controls()[at] ?? controls()[0])?.focus();
  };
  const close = () => {
    if (scrim.hidden) return false;
    if (scrim.contains(document.activeElement)) (document.activeElement as HTMLElement).blur();
    scrim.hidden = true;
    giveBack?.(); giveBack = null;
    return true;
  };
  return { get isOpen() { return !scrim.hidden; }, open() {
    scrim.hidden = false;
    giveBack ??= openSheet({ step: 'sheet.open', el: scrim, scene, on: (e) => { if (e.id === 'back' && e.down) close(); } });
    refresh();
  }, close, refresh };
}

export function createPierHub(scene: Phaser.Scene, layer: HTMLElement, act: { play(scene: string): void; bought(): void }): PierHub {
  const orders = pierButton('Special Orders', () => act.play(ordersActivity().scene));
  const potsBtn = pierButton('Crab & Shrimp Pots', () => pots.open());
  const games = pierButton('Pier Activities', () => activities.open());

  /** The pot shelf: pots owned, buy the next one, drop or pull in what you own. */
  const trapTools = (): HTMLElement => {
    const t = state.crabTraps;
    const cost = nextTrapCost();
    const tools = h('div', { class: 'pier-tools' });
    const shelf = h('span', { class: 'pier-pots', role: 'img', 'aria-label': `${t.owned} of ${TRAP_COSTS.length} pots owned` });
    TRAP_COSTS.forEach((_, i) => shelf.append(h('i', { class: i < t.owned ? 'on' : '' })));
    tools.append(shelf);
    if (cost !== null) {
      const short = cost - state.money;
      const label = trapsReady() ? 'Haul first, then buy' : short > 0 ? `Next pot ${money(cost)}, need ${money(short)} more` : `Buy a pot for ${money(cost)}`;
      const b = glassButton(label, () => {
        if (!buyTrap()) return;
        audio.coin();
        act.bought();
      }, { class: 'pier-buy' });
      b.disabled = short > 0 || trapsReady();
      tools.append(b);
    }
    if (t.deployed && !trapsReady()) tools.append(glassButton('Pull them back in', () => { recallPots(); audio.click(); refresh(); }, { class: 'pier-buy' }));
    return tools;
  };

  const row = (a: PierActivity): HTMLElement => h('article', { class: `pier-row pier-row--${a.tone}` },
    h('div', { class: 'pier-row__main' },
      h('div', { class: 'pier-row__top' }, h('h3', {}, a.name), h('span', { class: `pier-pill pier-pill--${a.tone}` }, a.status)),
      h('p', {}, a.blurb)),
    a.canOpen ? glassButton(a.action, () => act.play(a.scene), { variant: 'primary', class: 'pier-go' }) : null);

  const activities = createSheet(scene, layer, 'Pier Activities', '', () => pierActivities().map(row));
  const pots = createSheet(scene, layer, 'Crab & Shrimp Pots', 'pier-sheet--pots', () => {
    const a = potsActivity();
    return [
      h('div', { class: 'pier-row__top' }, h('span', { class: `pier-pill pier-pill--${a.tone}` }, a.status), h('p', {}, a.blurb)),
      ...(a.note ? [h('p', { class: 'pier-note' }, a.note)] : []),
      trapTools(),
      ...(a.canOpen ? [glassButton(a.action, () => act.play(a.scene), { variant: 'primary', class: 'pier-haul' })] : []),
    ];
  });

  function refresh(): void {
    const o = ordersActivity(), p = potsActivity();
    orders.paint(o, o.tone === 'locked');
    potsBtn.paint(p, p.tone === 'locked');
    // The sheet stays open to read before the first game unlocks, so its button is never locked.
    const hot = pierHighlights(), all = pierActivities();
    const open = all.filter((a) => a.tone === 'play').length;
    games.paint(hot[0] ?? (all.every((a) => a.tone === 'locked') ? all[0]
      : open ? { status: `${open} TO PLAY`, tone: 'play' } : { status: 'DONE TODAY', tone: 'done' }));
    activities.refresh();
    pots.refresh();
  }
  refresh();
  return { buttons: [orders.el, potsBtn.el, games.el], activities, pots, refresh };
}
