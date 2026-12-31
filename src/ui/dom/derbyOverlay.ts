// Casting Derby HUD in HTML glass (theme-nautical): the start card with its two modes, the wind, the live board
// with your three rings and all four scores, the glass selector by the angler, a pop where the bobber lands, and the
// results card. The scene owns every rule and number.
import type Phaser from 'phaser';
import { DERBY, DERBY_RIVALS, MEDAL_COPY, PURSES, RINGS, type Medal, type Zone } from '../../config/derbyData';
import { nextPurse, type CastResult, type DerbyMode, type DerbyRound, type Wind } from '../../systems/DerbyCast';
import type { Standing } from '../../systems/DerbyRivals';
import { GlassSelector, svg } from '../derby/glassSelector';
import { Podium } from '../derby/podiumArt';
import { money } from '../widgets';
import { badgedButton, howTo, keyCap, padCap, type Words } from './pierPad';
import { glassButton, h, mountSceneUi } from './UiOverlay';
import './derbyOverlay.css';

const num = (n: number) => Math.round(n).toLocaleString('en-US');
const ZONE_NAME: Record<Zone, string> = { gold: 'Bullseye!', inner: 'Inner ring', outer: 'Outer ring', miss: 'Splash' };
const PLACE = ['', '1st', '2nd', '3rd', '4th'];
const FINISH = ['', 'You win the derby!', 'Second place', 'Third place', 'Fourth place'];
const plural = (n: number, one: string) => `${num(n)} ${one}${n === 1 ? '' : 's'}`;
const title = (m: string) => m[0].toUpperCase() + m.slice(1);
const hex = (c: number) => `#${c.toString(16).padStart(6, '0')}`;

export interface DerbyCard { purse: boolean; medal: Medal; cash: number; round: DerbyRound; standings: Standing[]; best: number; nextDay: number; still: boolean; }
export interface DerbyUiHooks { onMode(m: DerbyMode): void; onLeave(): void; onMain(): void; onAgain(): void; onFreshWind(): void; }

/** One line of a standings list. */
function standingRow(s: Standing): HTMLElement {
  const row = h('li', { class: `cd-row${s.you ? ' is-you' : ''}` }, h('span', { class: 'cd-place' }, PLACE[s.place]), h('i', { class: 'cd-float' }), h('span', { class: 'cd-name' }, s.name), h('b', {}, num(s.score)));
  if (!s.you) row.style.setProperty('--c', hex(s.color));
  return row;
}

export class DerbyOverlay {
  /** The power and angle panel. */
  readonly selector: GlassSelector;
  private layer: HTMLElement;
  private hud: HTMLElement;
  private windEl: HTMLElement;
  private arrow: HTMLElement;
  private knots = h('b', {});
  private windWord = h('span', { class: 'cd-word' });
  private windTip = h('span', { class: 'cd-soft' });
  private boardEl = h('div', { class: 'glass cd-board' });
  private ringsEl = h('div', { class: 'cd-rings' });
  private list: HTMLElement | null = null;
  private rows = new Map<string, HTMLElement>();
  private mode: DerbyMode = 'best3';
  private leaveBtn: HTMLButtonElement;
  private leaveWords: ReturnType<typeof badgedButton>;
  private card: HTMLElement | null = null;
  private podium: Podium | null = null;

  constructor(private scene: Phaser.Scene, private hooks: DerbyUiHooks, still: boolean) {
    this.layer = mountSceneUi(scene, 'nautical', 'derby-ui');
    this.selector = new GlassSelector(still);
    this.arrow = h('span', { class: 'cd-arrow' });
    this.arrow.append(svg('svg', { viewBox: '0 0 48 48', 'aria-hidden': 'true' },
      svg('circle', { cx: 24, cy: 24, r: 22, class: 'cd-dial' }),
      ...Array.from({ length: 8 }, (_, i) => svg('path', { d: 'M24 4v3.4', transform: `rotate(${i * 45} 24 24)`, class: 'cd-tickmark' })),
      svg('path', { d: 'M41 24 L28.5 14.5 V20.4 H8 V27.6 H28.5 V33.5 Z', class: 'cd-ptr' })));
    this.windEl = h('div', { class: 'glass cd-wind', role: 'img' }, this.arrow, h('div', { class: 'cd-windtext' }, h('span', { class: 'cd-kn' }, this.knots, ' knots'), this.windWord, this.windTip));
    this.leaveBtn = glassButton('Back to the harbor', hooks.onLeave, { class: 'cd-leave' });
    this.leaveWords = badgedButton(this.leaveBtn, 'derby.cast/leave', 'left');
    const fresh = glassButton('New wind', hooks.onFreshWind, { class: 'cd-fresh' });
    badgedButton(fresh, 'derby.cast/newWind', 'left');
    this.hud = h('div', { class: 'cd-hud' },
      h('div', { class: 'cd-air' }, this.windEl, fresh),
      this.boardEl, this.selector.el, this.leaveBtn);
    this.layer.append(this.hud);
  }

  /** The welcome card: how it works, and the two ways to play. */
  showStart(o: { purse: boolean; best: number; nextDay: number }): void {
    const touch = window.matchMedia('(pointer: coarse)').matches;
    const hold = touch ? ['Hold'] : ['Hold ', keyCap('derby.cast/cast'), ' or the mouse'];
    const mode = (m: DerbyMode, name: string, note: string, cls: string) => {
      const b = glassButton('', () => this.hooks.onMode(m), { variant: m === 'best3' ? 'primary' : 'glass', class: `cd-mode ${cls}` });
      b.append(h('b', {}, name), h('span', {}, note));
      return b;
    };
    const { points: pt, reach, skip } = DERBY, names = DERBY_RIVALS.map((r) => r.name);
    const field = `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
    this.setCard(h('section', { class: 'glass cd-card cd-start', role: 'dialog', 'aria-label': 'Casting Derby' },
      h('div', { class: 'cd-result' },
        h('h2', {}, o.purse ? 'Derby day' : 'Casting Derby'),
        h('p', { class: 'cd-line' }, `Three rings, up to ${DERBY.chances} casts at each. Your best cast at a ring counts, and a gold center moves you on at once. A miss costs nothing.${o.best ? ` Your best score is ${num(o.best)}.` : ''}`),
        h('dl', { class: 'cd-how' },
          h('dt', {}, 'Power'), h('dd', {}, howTo([...hold, ', then let go'], ['Hold', padCap('derby.cast/cast'), 'then let go'])),
          h('dt', {}, 'Angle'), h('dd', {}, 'Press once more. Low casts skip, high ones drift'),
          h('dt', {}, 'Wind'), h('dd', {}, 'Stays the same at a ring, then changes for the next'),
          h('dt', {}, 'Points'), h('dd', {}, h('span', { class: 'cd-legend' }, h('span', { class: 'z-outer' }, String(pt.outer)), h('span', { class: 'z-inner' }, String(pt.inner)), h('span', { class: 'z-gold' }, String(pt.gold))),
            `Middle ring +${reach.mid}, far ring +${reach.far}, a skip +${skip}`)),
        h('div', { class: 'cd-modes' },
          mode('best3', 'Three rings', o.purse ? `Against ${field}. Your score wins up to ${money(PURSES[0].cash)}` : `Against ${field}. Purses return on day ${o.nextDay}`, 'cd-main'),
          mode('practice', 'Practice', 'Any ring, as long as you like. Nothing is scored', '')))));
    this.leaveWords.say('Back to the harbor');
  }

  /** A mode was picked, or it is played again: the card goes and the HUD starts over. */
  start(mode: DerbyMode): void {
    this.mode = mode;
    this.card?.remove(); this.card = null; this.podium = null;
    this.hud.classList.remove('is-card');
    this.hud.dataset.mode = mode;
    this.leaveWords.say('Change mode');
    this.leaveBtn.hidden = false;
    this.leaveBtn.classList.remove('is-finish');
    this.rows.clear();
    if (mode === 'practice') return;
    const list = h('ol', { class: 'cd-standings', 'aria-label': 'Standings' });
    this.boardEl.replaceChildren(this.ringsEl, list);
    this.list = list;
  }
  /** The first scored cast is in the air: leaving now ends the round. */
  setStarted(): void { this.leaveWords.say('Finish'); this.leaveBtn.classList.add('is-finish'); }

  /** Show the wind. `fresh` marks one that has just changed. */
  wind(w: Wind, dir: { x: number; y: number }, fresh = false): void {
    const along = Math.cos(w.angle), tail = along > 0, kn = Math.round(w.knots);
    this.arrow.style.setProperty('--turn', `${((Math.atan2(dir.y, dir.x) * 180) / Math.PI).toFixed(1)}deg`);
    this.arrow.style.setProperty('--gust', String((0.72 + (w.knots / 14) * 0.34).toFixed(2)));
    this.arrow.dataset.way = tail ? 'tail' : 'head';
    this.knots.textContent = String(kn);
    this.windWord.textContent = tail ? 'Tailwind' : 'Headwind';
    this.windTip.textContent = kn < 4 ? (tail ? 'Adds a little' : 'Costs a little') : tail ? 'Casts carry farther' : 'Casts fall short';
    this.windEl.setAttribute('aria-label', `${tail ? 'Tailwind' : 'Headwind'}, ${kn} knots`);
    this.windEl.classList.remove('is-new');
    if (!fresh) return;
    void this.windEl.offsetWidth; // restarts the glow
    this.windEl.classList.add('is-new');
  }

  /** Your side of the board: the three rings, or practice's tally. `fresh` is the cast that just landed. */
  board(r: DerbyRound, fresh?: CastResult): void {
    if (this.mode === 'practice') {
      this.boardEl.replaceChildren(h('div', { class: 'cd-boardtop' }, h('span', { class: 'cd-label' }, 'Practice'), h('span', { class: 'cd-soft' }, plural(r.casts, 'cast'))),
        h('div', { class: 'cd-tally' }, h('b', {}, num(r.hits)), h('span', { class: 'cd-soft' }, 'on target')));
      return;
    }
    const next = nextPurse(r.score);
    this.ringsEl.replaceChildren(
      h('div', { class: 'cd-boardtop' }, h('span', { class: 'cd-label' }, RINGS[r.aim].name),
        h('span', { class: 'cd-left', role: 'img', 'aria-label': `${plural(r.left, 'cast')} left` }, ...Array.from({ length: DERBY.chances }, (_, i) => h('i', { class: `cd-float${i < r.left && !r.ringDone ? '' : ' is-spent'}` })))),
      h('div', { class: 'cd-slots', 'aria-label': 'Your best cast at each ring' }, ...r.best.map((c, i) =>
        h('span', { class: `cd-slot${c && c === fresh ? ' is-new' : ''}${i === r.aim ? ' is-here' : ''}` }, h('i', { class: 'cd-bob', 'data-zone': c?.points ? c.zone : 'none' }), h('b', {}, c ? num(c.points) : '–')))),
      h('span', { class: 'cd-goal' }, next ? `${title(next.medal)} at ${num(next.score)}` : 'Gold score!'));
  }

  /** The four scores. Rows slide past each other as places change. */
  standings(all: Standing[]): void {
    for (const s of all) {
      const old = this.rows.get(s.name), row = standingRow(s);
      if (!old) { this.rows.set(s.name, row); this.list!.append(row); row.style.setProperty('--at', String(s.place - 1)); continue; }
      const jump = old.querySelector('b')!.textContent !== num(s.score);
      old.replaceChildren(...row.childNodes);
      old.style.setProperty('--at', String(s.place - 1));
      if (!jump) continue;
      old.classList.remove('is-new');
      void old.offsetWidth;
      old.classList.add('is-new');
    }
  }

  /** `pad` is the same hint for a gamepad. */
  message(text: string, tone: 'hint' | 'good' | 'warn' = 'hint', pad?: Words): void { this.selector.message(text, tone, pad); }

  /** Score where the bobber landed (world px); `kept` is your best at that ring. */
  pop(x: number, y: number, r: CastResult, kept: number): void {
    const scored = this.mode === 'best3' && r.points > 0, reach = DERBY.reach[RINGS[r.ring].id];
    const extra = [reach && `${RINGS[r.ring].name.split(' ')[0].toLowerCase()} +${reach}`, r.skipped && `skip +${DERBY.skip}`].filter(Boolean).join(', ');
    const note = !scored || r.gain === r.points ? '' : r.best ? 'Best at this ring' : `Your ${num(kept)} stands`;
    const el = h('div', { class: `cd-pop z-${r.zone}`, role: 'status' }, h('b', {}, scored ? num(r.points) : ZONE_NAME[r.zone]),
      scored && h('span', {}, extra ? `${ZONE_NAME[r.zone].replace('!', '')}, ${extra}` : ZONE_NAME[r.zone]), note && h('span', {}, note));
    el.style.left = `${(Math.max(70, Math.min(410, x)) / 480) * 100}%`;
    el.style.top = `${(y / 270) * 100}%`;
    this.layer.append(el);
    setTimeout(() => el.remove(), 1500);
  }

  // ------------------------------------------------------------------ results

  showCard(o: DerbyCard): void {
    const r = o.round, copy = MEDAL_COPY[o.medal], next = nextPurse(r.score), worth = PURSES.find((p) => p.medal === o.medal)?.cash ?? 0;
    const gap = next ? `${num(next.score - r.score)} more points for ${next.medal}.` : 'Nothing pays more.';
    const purse = o.purse
      ? [h('span', { class: 'cd-pursename' }, copy.title, h('small', {}, `Your own score sets the purse. ${gap}`)), h('b', {}, money(o.cash))]
      : [h('span', { class: 'cd-pursename' }, worth ? `A ${o.medal} score` : 'No purse today', h('small', {}, `${worth ? `Worth ${money(worth)} on a derby day` : 'Purses are for derby days'}. The next is day ${o.nextDay}`))];
    const list = h('ol', { class: 'cd-standings', 'aria-label': 'Final standings' }, ...o.standings.map(standingRow));
    if (r.score > o.best) list.querySelector('.is-you .cd-name')!.append(h('span', { class: 'cd-newbest' }, 'New best'));
    const buttons = o.purse
      ? [glassButton(o.cash ? `Collect ${money(o.cash)}` : 'Back to the harbor', this.hooks.onMain, { variant: 'primary', class: 'cd-main' })]
      : [glassButton('Play again', this.hooks.onAgain, { variant: 'primary', class: 'cd-main' }), glassButton('Back to the harbor', this.hooks.onMain, {})];
    this.podium = new Podium(this.scene, o.standings, o.still);
    const place = o.standings.find((s) => s.you)!.place;
    this.setCard(h('section', { class: `glass cd-card cd-final p-${place}`, role: 'dialog', 'aria-label': 'Derby results' },
      h('div', { class: 'cd-podium' }, this.podium.canvas),
      h('div', { class: 'cd-result' }, h('h2', {}, FINISH[place]), o.purse && h('p', { class: 'cd-line' }, copy.line), list,
        h('div', { class: 'cd-bests', 'aria-label': 'Your best cast at each ring' }, ...r.best.map((c, i) =>
          h('span', {}, h('small', {}, RINGS[i].name), h('span', {}, h('i', { class: 'cd-bob', 'data-zone': c?.points ? c.zone : 'none' }), h('b', {}, c ? num(c.points) : '–'))))),
        h('div', { class: 'cd-purse' }, ...purse),
        h('div', { class: 'cd-buttons' }, ...buttons))));
    this.leaveBtn.hidden = true;
  }
  private setCard(card: HTMLElement): void {
    this.layer.querySelectorAll('.cd-pop').forEach((p) => p.remove());
    this.card?.remove();
    this.card = card;
    this.hud.classList.add('is-card');
    this.layer.append(card);
    card.querySelector<HTMLButtonElement>('.cd-main')?.focus({ preventScroll: true });
  }

  animate(t: number, dt: number): void { this.podium?.draw(t, dt); }

  /** Paid: the purse line turns into the cash jar. */
  paid(): (n: number) => void {
    const row = this.card!.querySelector('.cd-purse')!, jar = h('b', {});
    row.replaceChildren(h('span', { class: 'cd-pursename' }, 'In your jar'), jar);
    this.card!.querySelector('.cd-main')!.textContent = 'Back to the harbor';
    return (n) => { jar.textContent = money(n); };
  }

  /** Space on the card presses the focused button, or the main one. */
  pressMain(): void {
    const f = document.activeElement;
    if (f instanceof HTMLButtonElement && this.card?.contains(f)) f.click(); else this.card?.querySelector<HTMLButtonElement>('.cd-main')?.click();
  }
}
