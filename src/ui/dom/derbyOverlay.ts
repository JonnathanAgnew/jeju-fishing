// Casting Derby HUD in HTML glass (theme-nautical): the start card with its two modes, the wind, the
// board with the three casts that count, the power bar and arc dial by the angler, a pop where the
// bobber lands, and the results card. The scene owns every rule and number.
import type Phaser from 'phaser';
import { CAST, DERBY, MEDAL_COPY, PURSES, RINGS, type Medal, type Zone } from '../../config/derbyData';
import { nextPurse, type CastResult, type DerbyRound, type Wind } from '../../systems/DerbyCast';
import { Podium } from '../derby/podiumArt';
import { money } from '../widgets';
import { glassButton, h, mountSceneUi } from './UiOverlay';
import './derbyOverlay.css';

const NS = 'http://www.w3.org/2000/svg';
const svg = (tag: string, attrs: Record<string, string | number>, ...kids: Element[]): SVGElement => {
  const e = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, String(v));
  e.append(...kids);
  return e;
};
const num = (n: number) => Math.round(n).toLocaleString('en-US');
export const ZONE_NAME: Record<Zone, string> = { gold: 'Bullseye!', inner: 'Inner ring', outer: 'Outer ring', miss: 'Splash' };
const PIVOT = { x: 8, y: 66, r: 58 };
const at = (deg: number, r: number) => `${(PIVOT.x + Math.cos((deg * Math.PI) / 180) * r).toFixed(1)} ${(PIVOT.y - Math.sin((deg * Math.PI) / 180) * r).toFixed(1)}`;
const band = (a: number, b: number, r0: number, r1: number) => `M${at(a, r0)} L${at(a, r1)} A${r1} ${r1} 0 0 0 ${at(b, r1)} L${at(b, r0)} A${r0} ${r0} 0 0 1 ${at(a, r0)}Z`;

const PLACE = ['', 'New best cast', 'New 2nd best', 'New 3rd best'];
const plural = (n: number, one: string) => `${num(n)} ${one}${n === 1 ? '' : 's'}`;
const title = (m: string) => m[0].toUpperCase() + m.slice(1);

export type DerbyMode = 'best3' | 'practice';
export type MeterStep = 'ready' | 'power' | 'arc' | 'off';
export interface DerbyCard { purse: boolean; medal: Medal; cash: number; round: DerbyRound; best: number; nextDay: number; still: boolean; }
export interface DerbyUiHooks { onMode(m: DerbyMode): void; onLeave(): void; onMain(): void; onAgain(): void; }

export class DerbyOverlay {
  private layer: HTMLElement;
  private hud: HTMLElement;
  private arrow: HTMLElement;
  private knots: HTMLElement;
  private windWord: HTMLElement;
  private windTip: HTMLElement;
  private boardEl: HTMLElement;
  private mode: DerbyMode = 'best3';
  private meter: HTMLElement;
  private fill: HTMLElement;
  private tick: HTMLElement;
  private needle: SVGElement;
  private msg: HTMLElement;
  private leaveBtn: HTMLButtonElement;
  private card: HTMLElement | null = null;
  private podium: Podium | null = null;
  private last = { msg: '', step: '' };

  constructor(private scene: Phaser.Scene, private hooks: DerbyUiHooks) {
    this.layer = mountSceneUi(scene, 'nautical', 'derby-ui');
    this.arrow = h('span', { class: 'cd-arrow' });
    this.arrow.append(svg('svg', { viewBox: '0 0 48 48', 'aria-hidden': 'true' },
      svg('circle', { cx: 24, cy: 24, r: 22, class: 'cd-dial' }),
      ...Array.from({ length: 8 }, (_, i) => svg('path', { d: 'M24 4v3.4', transform: `rotate(${i * 45} 24 24)`, class: 'cd-tickmark' })),
      svg('path', { d: 'M41 24 L28.5 14.5 V20.4 H8 V27.6 H28.5 V33.5 Z', class: 'cd-ptr' })));
    this.knots = h('b', {}); this.windWord = h('span', { class: 'cd-word' }); this.windTip = h('span', { class: 'cd-soft' });
    this.boardEl = h('div', { class: 'glass cd-board' });
    this.fill = h('span', { class: 'cd-fill' });
    this.tick = h('span', { class: 'cd-calm' }, h('i'), h('em', {}, 'no wind'));
    this.needle = svg('g', { class: 'cd-needle' }, svg('path', { d: `M${PIVOT.x} ${PIVOT.y - 2} L${PIVOT.x + PIVOT.r + 2} ${PIVOT.y} L${PIVOT.x} ${PIVOT.y + 2}Z` }), svg('circle', { cx: PIVOT.x, cy: PIVOT.y, r: 4.5 }));
    const dial = svg('svg', { viewBox: '0 0 78 76', class: 'cd-arcdial', role: 'img', 'aria-label': 'Arc, from flat to high' },
      svg('path', { d: band(CAST.arcMin, CAST.skipBelow, 40, PIVOT.r), class: 'is-flat' }),
      svg('path', { d: band(CAST.skipBelow, 54, 40, PIVOT.r), class: 'is-mid' }),
      svg('path', { d: band(54, CAST.arcMax, 40, PIVOT.r), class: 'is-high' }),
      svg('path', { d: `M${at(45, 38)} L${at(45, PIVOT.r + 4)}`, class: 'is-tick' }), this.needle);
    this.msg = h('p', { class: 'cd-msg', 'aria-live': 'polite' });
    this.meter = h('div', { class: 'glass cd-meter' }, this.msg,
      h('div', { class: 'cd-gauges' },
        h('div', { class: 'cd-power' }, h('span', { class: 'cd-label' }, 'Power'), h('div', { class: 'cd-track' }, this.fill, this.tick)),
        h('div', { class: 'cd-arc' }, h('div', { class: 'cd-arclabels' }, h('span', { class: 'cd-label' }, 'Arc'), h('span', { class: 'cd-soft' }, 'Flat skips'), h('span', { class: 'cd-soft' }, 'High drifts')), dial)));
    this.leaveBtn = glassButton('Back to the harbor', hooks.onLeave, { class: 'cd-leave' });
    this.hud = h('div', { class: 'cd-hud' },
      h('div', { class: 'glass cd-wind', role: 'img' }, this.arrow, h('div', { class: 'cd-windtext' }, h('span', { class: 'cd-kn' }, this.knots, ' knots'), this.windWord, this.windTip)),
      this.boardEl,
      this.meter, this.leaveBtn);
    this.layer.append(this.hud);
    this.arc(0);
  }

  /** The welcome card: how it works, and the two ways to play. */
  showStart(o: { purse: boolean; best: number; nextDay: number }): void {
    const touch = window.matchMedia('(pointer: coarse)').matches, key = (k: string) => h('kbd', {}, k);
    const mode = (m: DerbyMode, name: string, note: string, cls: string) => {
      const b = glassButton('', () => this.hooks.onMode(m), { variant: m === 'best3' ? 'primary' : 'glass', class: `cd-mode ${cls}` });
      b.append(h('b', {}, name), h('span', {}, note));
      return b;
    };
    const { points: pt, reach, skip } = DERBY;
    this.setCard(h('section', { class: 'glass cd-card cd-start', role: 'dialog', 'aria-label': 'Casting Derby' },
      h('div', { class: 'cd-result' },
        h('h2', {}, o.purse ? 'Derby day' : 'Casting Derby'),
        h('p', { class: 'cd-line' }, `Land the bobber in a floating ring. Cast as often as you like, and a miss costs nothing.${o.best ? ` Your best score is ${num(o.best)}.` : ''}`),
        h('dl', { class: 'cd-how' },
          h('dt', {}, 'Aim'), h('dd', {}, ...(touch ? ['Tap a ring'] : ['Point at a ring, or press ', key('A'), ' ', key('D')])),
          h('dt', {}, 'Power'), h('dd', {}, ...(touch ? ['Hold, then let go'] : ['Hold ', key('Space'), ' or the mouse, then let go'])),
          h('dt', {}, 'Arc'), h('dd', {}, 'Press once more. Low casts skip, high ones drift'),
          h('dt', {}, 'Points'), h('dd', {}, h('span', { class: 'cd-legend' }, h('span', { class: 'z-outer' }, String(pt.outer)), h('span', { class: 'z-inner' }, String(pt.inner)), h('span', { class: 'z-gold' }, String(pt.gold))),
            `Middle ring +${reach.mid}, far ring +${reach.far}, a skip +${skip}`)),
        h('div', { class: 'cd-modes' },
          mode('best3', 'Best of 3', o.purse ? `Your three best casts win up to ${money(PURSES[0].cash)}` : `Your three best casts make the score. Purses return on day ${o.nextDay}`, 'cd-main'),
          mode('practice', 'Practice', 'Just casting. Nothing is scored', '')))));
    this.leaveBtn.textContent = 'Back to the harbor';
  }

  /** A mode was picked, or it is played again: the card goes and the HUD starts over. */
  start(mode: DerbyMode): void {
    this.mode = mode;
    this.card?.remove(); this.card = null; this.podium = null;
    this.hud.classList.remove('is-card');
    this.leaveBtn.textContent = 'Change mode';
    this.leaveBtn.hidden = false;
    this.leaveBtn.classList.remove('is-finish');
    this.last.step = '';
  }
  /** The first scored cast is on the board. */
  setStarted(): void { this.leaveBtn.textContent = 'Finish'; this.leaveBtn.classList.add('is-finish'); }

  wind(w: Wind, dir: { x: number; y: number }): void {
    const along = Math.cos(w.angle), tail = along > 0, kn = Math.round(w.knots);
    this.arrow.style.setProperty('--turn', `${((Math.atan2(dir.y, dir.x) * 180) / Math.PI).toFixed(1)}deg`);
    this.arrow.style.setProperty('--gust', String((0.72 + (w.knots / 14) * 0.34).toFixed(2)));
    this.arrow.dataset.way = tail ? 'tail' : 'head';
    this.knots.textContent = String(kn);
    this.windWord.textContent = tail ? 'Tailwind' : 'Headwind';
    this.windTip.textContent = kn < 4 ? (tail ? 'Adds a little' : 'Costs a little') : tail ? 'Casts carry farther' : 'Casts fall short';
    this.arrow.parentElement!.setAttribute('aria-label', `${tail ? 'Tailwind' : 'Headwind'}, ${kn} knots`);
  }

  /** The board. `fresh` is the cast that just landed. */
  board(r: DerbyRound, fresh?: CastResult): void {
    const casts = h('span', { class: 'cd-soft' }, plural(r.casts, 'cast'));
    if (this.mode === 'practice') {
      this.boardEl.replaceChildren(h('div', { class: 'cd-boardtop' }, h('span', { class: 'cd-label' }, 'Practice'), casts),
        h('div', { class: 'cd-scoreline is-tally' }, h('b', { class: 'cd-score' }, num(r.hits)), h('span', { class: 'cd-soft' }, 'on target')));
      return;
    }
    const next = nextPurse(r.score), full = r.best.length === DERBY.best;
    const slots = Array.from({ length: DERBY.best }, (_, i) => {
      const c = r.best[i];
      return h('span', { class: `cd-slot${c && c === fresh ? ' is-new' : ''}${full && i === DERBY.best - 1 ? ' is-last' : ''}` }, h('i', { class: 'cd-bob', 'data-zone': c?.zone ?? 'none' }), h('b', {}, c ? num(c.points) : '\u2013'));
    });
    this.boardEl.replaceChildren(h('div', { class: 'cd-boardtop' }, h('span', { class: 'cd-label' }, 'Best 3'), casts),
      h('div', { class: 'cd-slots', 'aria-label': 'The casts that count' }, ...slots),
      h('div', { class: 'cd-scoreline' }, h('b', { class: 'cd-score' }, num(r.score)), h('span', { class: 'cd-goal' }, next ? `${title(next.medal)} at ${num(next.score)}` : 'Gold score!')),
      h('span', { class: 'cd-soft' }, full ? `Beat ${num(r.toBeat)} to replace your 3rd` : 'Your next hit counts'));
  }

  step(s: MeterStep): void {
    if (s === this.last.step) return;
    this.last.step = s;
    this.meter.dataset.step = s;
    if (s === 'ready') { this.power(0); this.arc(0); }
  }
  power(v: number): void { this.fill.style.transform = `scaleX(${v.toFixed(3)})`; }
  /** Where the bar should stop with no wind at a middle arc. */
  calm(v: number): void { this.tick.style.left = `${(v * 100).toFixed(1)}%`; }
  arc(u: number): void { this.needle.setAttribute('transform', `rotate(${-(CAST.arcMin + (CAST.arcMax - CAST.arcMin) * u)} ${PIVOT.x} ${PIVOT.y})`); }

  message(text: string, tone: 'hint' | 'good' | 'warn' = 'hint'): void {
    if (text === this.last.msg) return;
    this.last.msg = text;
    this.msg.textContent = text || '\u00a0';
    this.msg.dataset.tone = tone;
  }

  /** Score where the bobber landed (world px). */
  pop(x: number, y: number, r: CastResult): void {
    const extra = [DERBY.reach[RINGS[r.ring].id] && `${RINGS[r.ring].name.split(' ')[0].toLowerCase()} +${DERBY.reach[RINGS[r.ring].id]}`, r.skipped && `skip +${DERBY.skip}`].filter(Boolean).join(', ');
    const place = this.mode === 'practice' || !r.points ? '' : r.rank ? PLACE[r.rank] : 'Your best 3 stand';
    const el = h('div', { class: `cd-pop z-${r.zone}`, role: 'status' }, h('b', {}, r.points ? (this.mode === 'practice' ? ZONE_NAME[r.zone] : `+${num(r.points)}`) : ZONE_NAME.miss),
      r.points && this.mode === 'best3' ? h('span', {}, `${extra ? `${ZONE_NAME[r.zone].replace('!', '')}, ${extra}` : ZONE_NAME[r.zone]}`) : null, place ? h('span', { class: 'cd-place' }, place) : null);
    el.style.left = `${(Math.max(70, Math.min(410, x)) / 480) * 100}%`;
    el.style.top = `${(y / 270) * 100}%`;
    this.layer.append(el);
    setTimeout(() => el.remove(), 1500);
  }

  // ------------------------------------------------------------------ results

  showCard(o: DerbyCard): void {
    const r = o.round, copy = MEDAL_COPY[o.medal], next = nextPurse(r.score), cash = PURSES.find((p) => p.medal === o.medal)?.cash ?? 0;
    const rows = Array.from({ length: DERBY.best }, (_, i) => {
      const c = r.best[i];
      return h('li', { class: c ? `z-${c.zone}` : 'is-unused' }, h('i', { class: 'cd-bob', 'data-zone': c?.zone ?? 'none' }),
        h('span', { class: 'cd-where' }, c ? `${RINGS[c.ring].name}, ${c.zone === 'gold' ? 'gold' : c.zone}${c.skipped ? ', skipped' : ''}` : 'No hit'), h('b', {}, c ? num(c.points) : ''));
    });
    const head = !r.hits ? 'The fish are safe' : o.purse ? copy.title : o.medal === 'none' ? 'A good warm-up' : `A ${o.medal} score`;
    const gap = next ? `${num(next.score - r.score)} more points for ${next.medal}.` : '';
    const line = o.purse ? `${copy.line} ${gap}` : `${cash ? `That wins ${money(cash)} on a derby day. ` : ''}The next derby is on day ${o.nextDay}. ${gap}`;
    const total = h('div', { class: 'cd-total' }, h('span', { class: 'cd-soft' }, 'Best 3'), h('b', {}, num(r.score)),
      r.score > o.best ? h('span', { class: 'cd-newbest' }, 'New best!') : o.best ? h('span', { class: 'cd-soft' }, `Best ${num(o.best)}`) : null);
    const buttons = o.purse
      ? [glassButton(o.cash ? `Collect ${money(o.cash)}` : 'Back to the harbor', this.hooks.onMain, { variant: 'primary', class: 'cd-main' })]
      : [glassButton('Play again', this.hooks.onAgain, { variant: 'primary', class: 'cd-main' }), glassButton('Back to the harbor', this.hooks.onMain, {})];
    this.podium = o.purse ? new Podium(this.scene, o.medal, o.still) : null;
    this.setCard(h('section', { class: `glass cd-card m-${o.medal}`, role: 'dialog', 'aria-label': 'Derby results' },
      this.podium ? h('div', { class: 'cd-podium' }, this.podium.canvas) : null,
      h('div', { class: 'cd-result' }, h('h2', {}, head), h('p', { class: 'cd-line' }, line.trim()), total,
        h('ul', { class: 'cd-rows' }, ...rows), h('p', { class: 'cd-line' }, `${plural(r.casts, 'cast')}, ${num(r.hits)} on target`),
        o.cash ? h('p', { class: 'cd-purse' }, h('span', {}, 'Cash purse'), h('b', {}, money(o.cash))) : null,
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
    row.replaceChildren(h('span', {}, 'In your jar'), jar);
    this.card!.querySelector('.cd-main')!.textContent = 'Back to the harbor';
    return (n) => { jar.textContent = money(n); };
  }

  /** Space on the card presses the focused button, or the main one. */
  pressMain(): void {
    const f = document.activeElement;
    if (f instanceof HTMLButtonElement && this.card?.contains(f)) f.click(); else this.card?.querySelector<HTMLButtonElement>('.cd-main')?.click();
  }
}
