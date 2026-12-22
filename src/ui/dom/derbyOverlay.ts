// Casting Derby HUD in HTML glass (theme-nautical): the wind, the score with the five bobbers, the
// power bar and arc dial by the angler, a pop where the bobber lands, and the results card. The scene
// owns every rule and number.
import type Phaser from 'phaser';
import { CAST, DERBY, MEDAL_COPY, PURSES, RINGS, type Medal, type Zone } from '../../config/derbyData';
import { nextPurse, type CastResult, type Wind } from '../../systems/DerbyCast';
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
const times = (m: number) => `\u00d7${m}`;
export const ZONE_NAME: Record<Zone, string> = { gold: 'Bullseye!', inner: 'Inner ring', outer: 'Outer ring', miss: 'Splash' };
const PIVOT = { x: 8, y: 66, r: 58 };
const at = (deg: number, r: number) => `${(PIVOT.x + Math.cos((deg * Math.PI) / 180) * r).toFixed(1)} ${(PIVOT.y - Math.sin((deg * Math.PI) / 180) * r).toFixed(1)}`;
const band = (a: number, b: number, r0: number, r1: number) => `M${at(a, r0)} L${at(a, r1)} A${r1} ${r1} 0 0 0 ${at(b, r1)} L${at(b, r0)} A${r0} ${r0} 0 0 1 ${at(a, r0)}Z`;

export type MeterStep = 'ready' | 'power' | 'arc' | 'off';
export interface DerbyCard { derby: boolean; medal: Medal; cash: number; score: number; best: number; newBest: boolean; results: CastResult[]; nextDay: number; still: boolean; }
export interface DerbyUiHooks { onLeave(): void; onMain(): void; onAgain(): void; }

export class DerbyOverlay {
  private layer: HTMLElement;
  private hud: HTMLElement;
  private arrow: HTMLElement;
  private knots: HTMLElement;
  private windWord: HTMLElement;
  private windTip: HTMLElement;
  private bobbers: HTMLElement[] = [];
  private scoreEl: HTMLElement;
  private combo: HTMLElement;
  private goal: HTMLElement;
  private meter: HTMLElement;
  private fill: HTMLElement;
  private tick: HTMLElement;
  private needle: SVGElement;
  private msg: HTMLElement;
  private leaveBtn: HTMLButtonElement;
  private card: HTMLElement | null = null;
  private podium: Podium | null = null;
  private last = { msg: '', step: '' };

  constructor(private scene: Phaser.Scene, private derby: boolean, private hooks: DerbyUiHooks) {
    this.layer = mountSceneUi(scene, 'nautical', 'derby-ui');
    this.arrow = h('span', { class: 'cd-arrow' });
    this.arrow.append(svg('svg', { viewBox: '0 0 48 48', 'aria-hidden': 'true' },
      svg('circle', { cx: 24, cy: 24, r: 22, class: 'cd-dial' }),
      ...Array.from({ length: 8 }, (_, i) => svg('path', { d: 'M24 4v3.4', transform: `rotate(${i * 45} 24 24)`, class: 'cd-tickmark' })),
      svg('path', { d: 'M41 24 L28.5 14.5 V20.4 H8 V27.6 H28.5 V33.5 Z', class: 'cd-ptr' })));
    this.knots = h('b', {}); this.windWord = h('span', { class: 'cd-word' }); this.windTip = h('span', { class: 'cd-soft' });
    for (let i = 0; i < DERBY.casts; i++) this.bobbers.push(h('i', { class: 'cd-bob' }));
    this.scoreEl = h('b', { class: 'cd-score' }, '0');
    this.combo = h('span', { class: 'cd-combo' });
    this.goal = h('span', { class: 'cd-soft' });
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
      h('div', { class: 'glass cd-board' },
        h('div', { class: 'cd-boardtop' }, h('span', { class: 'cd-bobs', 'aria-label': 'Casts' }, ...this.bobbers), derby ? null : h('span', { class: 'cd-practice' }, 'Practice')),
        h('div', { class: 'cd-scoreline' }, this.scoreEl, this.combo),
        this.goal,
        h('div', { class: 'cd-legend' }, h('span', { class: 'z-outer' }, '100'), h('span', { class: 'z-inner' }, '250'), h('span', { class: 'z-gold' }, '500'))),
      this.meter, this.leaveBtn);
    this.layer.append(this.hud);
    this.arc(0);
  }

  setStarted(): void { this.leaveBtn.textContent = this.derby ? 'Finish here' : 'Back to the harbor'; }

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

  board(results: CastResult[], live: number, score: number, mult: number): void {
    this.bobbers.forEach((b, i) => { b.dataset.zone = results[i]?.zone ?? ''; b.classList.toggle('is-live', i === live); });
    this.scoreEl.textContent = num(score);
    this.combo.textContent = mult > 1 ? `${times(mult)} next` : '';
    this.combo.classList.toggle('is-on', mult > 1);
    const next = nextPurse(score);
    this.goal.textContent = !this.derby ? 'Free casts, no purse' : next ? `${next.medal[0].toUpperCase()}${next.medal.slice(1)} at ${num(next.score)}` : 'Gold score reached';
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
    const el = h('div', { class: `cd-pop z-${r.zone}`, role: 'status' }, h('b', {}, r.points ? `+${num(r.points)}` : ZONE_NAME.miss),
      r.points ? h('span', {}, r.mult > 1 ? `${ZONE_NAME[r.zone]} ${r.base} ${times(r.mult)}` : ZONE_NAME[r.zone]) : null);
    el.style.left = `${(Math.max(60, Math.min(420, x)) / 480) * 100}%`;
    el.style.top = `${(y / 270) * 100}%`;
    this.layer.append(el);
    setTimeout(() => el.remove(), 1700);
  }

  // ------------------------------------------------------------------ results

  showCard(o: DerbyCard): void {
    this.hud.hidden = true;
    this.layer.querySelectorAll('.cd-pop').forEach((p) => p.remove());
    const hits = o.results.filter((r) => r.zone !== 'miss').length, copy = MEDAL_COPY[o.medal], next = nextPurse(o.score);
    const rows = Array.from({ length: DERBY.casts }, (_, i) => {
      const r = o.results[i];
      return h('li', { class: r ? `z-${r.zone}` : 'is-unused' }, h('i', { class: 'cd-bob', 'data-zone': r?.zone ?? '' }),
        h('span', { class: 'cd-where' }, !r ? 'Not cast' : r.zone === 'miss' ? 'Missed' : `${RINGS[r.ring].name}, ${r.zone === 'gold' ? 'gold' : r.zone}`),
        h('span', { class: 'cd-mult' }, r?.points ? `${r.base}${r.mult > 1 ? ` ${times(r.mult)}` : ''}` : ''), h('b', {}, r?.points ? num(r.points) : r ? '0' : ''));
    });
    const title = o.derby ? (o.medal === 'none' && !hits ? 'The fish are safe' : copy.title) : hits === DERBY.casts ? 'Five for five' : hits ? `${hits} of ${DERBY.casts} on target` : 'Good warm-up';
    const line = o.derby
      ? (o.medal === 'none' ? `${copy.line} ${num(PURSES[2].score - o.score)} more points wins bronze.` : next ? `${copy.line} ${num(next.score - o.score)} short of ${next.medal}.` : copy.line)
      : `Practice is free and never counts. The next derby is on day ${o.nextDay}.`;
    const total = h('div', { class: 'cd-total' }, h('span', { class: 'cd-soft' }, o.derby ? 'Score' : 'Practice score'), h('b', {}, num(o.score)),
      o.newBest ? h('span', { class: 'cd-newbest' }, 'New best!') : o.best ? h('span', { class: 'cd-soft' }, `Best ${num(o.best)}`) : null);
    const buttons = o.derby
      ? [glassButton(o.cash ? `Collect ${money(o.cash)}` : 'Back to the harbor', this.hooks.onMain, { variant: 'primary', class: 'cd-main' })]
      : [glassButton('Cast again', this.hooks.onAgain, { variant: 'primary', class: 'cd-main' }), glassButton('Back to the harbor', this.hooks.onMain, { class: 'cd-back' })];
    const body = h('div', { class: 'cd-result' }, h('h2', {}, title), h('p', { class: 'cd-line' }, line), total,
      h('ul', { class: 'cd-rows' }, ...rows),
      o.derby && o.cash ? h('p', { class: 'cd-purse' }, h('span', {}, 'Cash purse'), h('b', {}, money(o.cash))) : null,
      h('div', { class: 'cd-buttons' }, ...buttons));
    this.podium = o.derby ? new Podium(this.scene, o.medal, o.still) : null;
    this.card = h('section', { class: `glass cd-card m-${o.medal}${o.derby ? '' : ' is-practice'}`, role: 'dialog', 'aria-label': o.derby ? 'Derby results' : 'Practice results' },
      this.podium ? h('div', { class: 'cd-podium' }, this.podium.canvas) : null, body);
    this.layer.append(this.card);
    this.card.querySelector<HTMLButtonElement>('.cd-main')?.focus({ preventScroll: true });
  }

  animate(t: number, dt: number): void { this.podium?.draw(t, dt); }

  /** Paid: the purse line turns into the cash jar. */
  paid(): (n: number) => void {
    const row = this.card!.querySelector('.cd-purse')!, jar = h('b', {});
    row.replaceChildren(h('span', {}, 'In your jar'), jar);
    this.card!.querySelector('.cd-main')!.textContent = 'Back to the harbor';
    return (n) => { jar.textContent = money(n); };
  }

  /** "Cast again": the card goes, the HUD starts over. */
  restart(): void {
    if (this.card?.contains(document.activeElement)) (document.activeElement as HTMLElement).blur();
    this.card?.remove(); this.card = null; this.podium = null;
    this.hud.hidden = false;
    this.last.step = '';
  }

  /** Space on the card presses the focused button, or the main one. */
  pressMain(): void {
    const f = document.activeElement;
    if (f instanceof HTMLButtonElement && this.card?.contains(f)) f.click(); else this.card?.querySelector<HTMLButtonElement>('.cd-main')?.click();
  }
}
