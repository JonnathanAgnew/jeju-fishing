// Pier Activities: the Harbor's one hub for v0.6 side games. A glass button for the boardwalk strip and
// the sheet it opens, with a live status pill per activity. Rules come from systems/PierActivities.ts.
import { TRAP_COSTS } from '../../config/trapData';
import { state } from '../../state/GameState';
import { buyTrap, nextTrapCost, pierActivities, pierHighlights, setTraps, trapsReady, type PierActivity } from '../../systems/PierActivities';
import { audio } from '../../systems/AudioManager';
import { money } from '../widgets';
import { glassButton, glassSwitch, h } from './UiOverlay';
import './pierHub.css';

export interface PierHub {
  button: HTMLButtonElement;
  open(): void;
  /** Returns true if the sheet was open. */
  close(): boolean;
  refresh(): void;
}

export function createPierHub(layer: HTMLElement, act: { play(scene: string): void; bought(): void }): PierHub {
  const badge = h('span', { class: 'pier-pill pier-pill--hot' });
  const btn = glassButton([h('span', {}, 'Pier Activities'), badge], () => { audio.click(); open(); }, { variant: 'primary', class: 'pier-btn' });

  const list = h('div', { class: 'pier-list' });
  const sheet = h('section', { class: 'glass pier-sheet', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Pier Activities' },
    h('header', { class: 'pier-head' },
      h('h2', {}, 'Pier Activities'),
      glassButton('Close', () => { audio.click(); close(); }, { class: 'pier-close' })),
    list);
  const scrim = h('div', { class: 'pier-scrim ui-interactive', hidden: true }, sheet);
  scrim.addEventListener('click', (e) => { if (e.target === scrim) close(); });
  layer.append(scrim);

  /** Trap owners also get the shop shelf: buy the next pot, drop or pull in what they own. */
  const trapTools = (): HTMLElement => {
    const t = state.crabTraps;
    const cost = nextTrapCost();
    const tools = h('div', { class: 'pier-tools' });
    const pots = h('span', { class: 'pier-pots', 'aria-label': `${t.owned} of ${TRAP_COSTS.length} pots owned` });
    TRAP_COSTS.forEach((_, i) => pots.append(h('i', { class: i < t.owned ? 'on' : '' })));
    tools.append(pots);
    if (cost !== null) {
      const short = cost - state.money;
      const label = trapsReady() ? 'Haul first, then buy' : short > 0 ? `Next pot ${money(cost)}, need ${money(short)} more` : `Buy a pot for ${money(cost)}`;
      const b = glassButton(label, () => {
        if (!buyTrap()) return;
        audio.coin();
        act.bought();
        refresh();
      }, { class: 'pier-buy' });
      b.disabled = short > 0 || trapsReady();
      tools.append(b);
    }
    if (t.owned && !trapsReady()) {
      tools.append(glassSwitch('Drop pots for tomorrow', () => state.crabTraps.deployed, (v) => {
        setTraps(v);
        if (v) audio.splash(0.5); else audio.click();
        refresh();
      }));
    }
    return tools;
  };

  const row = (a: PierActivity): HTMLElement => h('article', { class: `pier-row pier-row--${a.tone}` },
    h('div', { class: 'pier-row__main' },
      h('div', { class: 'pier-row__top' }, h('h3', {}, a.name), h('span', { class: `pier-pill pier-pill--${a.tone}` }, a.status)),
      h('p', {}, a.blurb),
      a.id === 'traps' ? trapTools() : null),
    a.canOpen ? glassButton(a.action, () => act.play(a.scene), { variant: 'primary', class: 'pier-go' }) : null);

  function refresh(): void {
    const hot = pierHighlights();
    const idle = pierActivities().some((a) => a.tone === 'play');
    badge.textContent = hot.length > 1 && hot[0].tone !== 'derby' ? `${hot.length} READY` : hot[0]?.status ?? 'PLAY';
    badge.hidden = !hot.length && !idle;
    badge.className = `pier-pill pier-pill--${hot[0]?.tone ?? 'play'}`;
    if (!scrim.hidden) {
      // Rebuilding drops focus: put it back on the matching control for keyboard players.
      const controls = () => [...list.querySelectorAll<HTMLButtonElement>('button')];
      const at = controls().indexOf(document.activeElement as HTMLButtonElement);
      list.replaceChildren(...pierActivities().map(row));
      if (at >= 0) (controls()[at] ?? controls()[0])?.focus();
    }
  }
  function open(): void { scrim.hidden = false; refresh(); }
  function close(): boolean {
    if (scrim.hidden) return false;
    if (scrim.contains(document.activeElement)) (document.activeElement as HTMLElement).blur();
    scrim.hidden = true;
    return true;
  }
  refresh();
  return { button: btn, open, close, refresh };
}
