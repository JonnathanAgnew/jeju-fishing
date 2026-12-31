// Reef dive HUD in HTML glass (theme-nautical, tinted to shallow Jeju water): the air bar, whose coral
// part is what the swim up needs from right here, the session clock, the net so far, one message line, and the start
// and sorting cards. The scene owns all state; this only paints it and reports the buttons.
import type Phaser from 'phaser';
import { COPY } from '../../config/copy';
import { BREATH, DIVE, GARNISH_PERCENT, LOOT, type ReefKind } from '../../config/reefData';
import { critterImage } from '../reef/critterArt';
import { money } from '../widgets';
import { cornerLeave, howTo, keyCap, padCap, sayIn, type Words } from './pierPad';
import { sheetFoot } from './sheetFoot';
import { glassButton, h, mountSceneUi } from './UiOverlay';
import './reefOverlay.css';

export interface ReefUiHooks { onLeave(): void; onStart(): void; onMain(): void; onKeep(kind: 'abalone' | 'uni', n: number): void; }
export interface Sorting { abalone: number; uni: number; pearls: number[]; keep: { abalone: number; uni: number }; pantry: { abalone: number; uni: number }; cash: number; }

const mmss = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
const CORNER = { up: 'Swim up', homing: 'Finish up top', finish: 'Finish the dive', skip: 'Skip' };
const KINDS: ReefKind[] = ['uni', 'abalone', 'pearl'];

export class ReefOverlay {
  private layer: HTMLElement;
  private bar: HTMLElement;
  private fill: HTMLElement;
  private need: HTMLElement;
  private secs: HTMLElement;
  private time: HTMLElement;
  private timeText: HTMLElement;
  private counts = {} as Record<ReefKind, HTMLElement>;
  private chips = {} as Record<ReefKind, HTMLElement>;
  private hud: HTMLElement;
  private leave: ReturnType<typeof cornerLeave>;
  private msg: HTMLElement;
  private card: HTMLElement | null = null;
  private last = { secs: -1, fill: -1, need: -1, state: '', msg: '', left: -1, corner: '' };

  constructor(private scene: Phaser.Scene, private hooks: ReefUiHooks) {
    this.layer = mountSceneUi(scene, 'nautical', 'reef-ui');
    this.fill = h('i', { class: 'rf-fill' });
    this.need = h('i', { class: 'rf-need' });
    this.secs = h('b', { class: 'rf-secs' }, String(BREATH.seconds));
    this.bar = h('div', { class: 'glass rf-breath', role: 'meter', 'aria-label': 'Air, seconds left', 'aria-valuemin': '0', 'aria-valuemax': String(BREATH.seconds) },
      h('span', { class: 'rf-label' }, 'Air'), h('span', { class: 'rf-track' }, this.fill, this.need), this.secs);
    this.timeText = h('b', { class: 'rf-secs' }, mmss(DIVE.seconds));
    this.time = h('div', { class: 'glass rf-time', role: 'timer', 'aria-label': 'Time left in the dive' }, h('span', { class: 'rf-label' }, 'Time'), h('i', { class: 'rf-clock' }), this.timeText);
    const net = h('div', { class: 'glass rf-net', 'aria-label': 'In your net' });
    for (const k of KINDS) {
      this.counts[k] = h('b', {}, '0');
      this.chips[k] = h('span', { class: 'rf-chip', title: LOOT[k].name }, this.sprite(k), this.counts[k]);
      net.append(this.chips[k]);
    }
    this.chips.pearl.hidden = true;
    this.hud = h('div', { class: 'rf-hud is-off' }, this.bar, this.time, net);
    this.leave = cornerLeave(COPY.toHarbor, hooks.onLeave, 'reef.dive/leave');
    this.leave.el.classList.add('rf-leave');
    this.msg = h('p', { class: 'rf-msg is-off', 'aria-live': 'polite' });
    this.layer.append(this.hud, this.leave.el, this.msg);
  }

  private sprite(kind: ReefKind): HTMLElement {
    const s = critterImage(this.scene, kind), img = h('img', { src: s.src, alt: '', class: 'rf-sprite', draggable: 'false' });
    img.style.setProperty('--w', String(s.w)); img.style.setProperty('--h', String(s.h));
    return img;
  }

  showStart(pantry: { abalone: number; uni: number }): void {
    const touch = window.matchMedia('(pointer: coarse)').matches, cap = (id: 'up' | 'left' | 'down' | 'right', key: string) => keyCap(`reef.dive/${id}`, key);
    const swim = touch ? ['Hold where you want to go'] : [cap('up', 'W'), cap('left', 'A'), cap('down', 'S'), cap('right', 'D'), ' or follow the mouse'];
    const pry = touch ? ['Hold a shell, let go on the gold'] : ['Hold ', keyCap('reef.dive/pry'), ' or click, let go on the gold'];
    this.setCard('Haenyeo reef dive', '', [
      h('p', { class: 'rf-lead' }, `No tank, just your breath. You have ${DIVE.seconds} seconds to fill the net, and you can come up for air whenever you like.`),
      h('dl', { class: 'rf-how' },
        h('dt', {}, 'Swim'), h('dd', {}, howTo(swim, [padCap('reef.dive/stick'), 'Left stick or D-pad'])),
        h('dt', {}, 'Pry'), h('dd', {}, howTo(pry, ['Hold', padCap('reef.dive/pry'), 'let go on the gold'])),
        h('dt', {}, 'Breathe'), h('dd', {}, 'Touch the surface to refill your air'),
        h('dt', {}, 'Avoid'), h('dd', {}, 'Jellyfish cost air. Run out below and the net is lost')),
      this.pantry(pantry),
      this.foot('Dive in', this.hooks.onStart)]);
  }
  private pantry(p: { abalone: number; uni: number }): HTMLElement | null {
    if (!p.abalone && !p.uni) return null;
    return h('p', { class: 'rf-note' }, `Already in your pantry: ${[p.abalone && `${p.abalone} abalone`, p.uni && `${p.uni} uni`].filter(Boolean).join(' and ')}.`);
  }

  started(): void {
    this.card?.remove(); this.card = null;
    this.hud.classList.remove('is-off');
  }
  /** What the corner button does right now. */
  corner(what: keyof typeof CORNER): void {
    if (what === this.last.corner) return;
    this.last.corner = what;
    this.leave.say(CORNER[what]);
    this.leave.badge(what === 'up' ? 'reef.dive/swimUp' : 'reef.dive/leave');
    this.leave.el.classList.toggle('is-finish', what === 'finish');
  }
  /** The dive is done; the way up to the card is short. */
  over(): void { this.leave.el.hidden = true; this.message(''); }

  air(left: number, need: number, st: '' | 'fill' | 'warn' | 'late'): void {
    const f = Math.round((left / BREATH.seconds) * 400) / 4, n = Math.round((Math.min(BREATH.seconds, need) / BREATH.seconds) * 400) / 4, s = Math.ceil(left);
    if (f !== this.last.fill) { this.last.fill = f; this.fill.style.width = `${f}%`; }
    if (n !== this.last.need) { this.last.need = n; this.need.style.width = `${n}%`; this.need.hidden = n <= 0; }
    if (s !== this.last.secs) { this.last.secs = s; this.secs.textContent = String(s); this.bar.setAttribute('aria-valuenow', String(s)); }
    if (st !== this.last.state) { this.last.state = st; this.bar.dataset.state = st; }
  }
  clock(left: number): void {
    const s = Math.ceil(left);
    if (s === this.last.left) return;
    this.last.left = s;
    this.timeText.textContent = mmss(s);
    this.time.style.setProperty('--gone', `${(1 - s / DIVE.seconds) * 360}deg`);
    this.time.classList.toggle('is-low', s <= DIVE.low);
  }
  /** A sting bites a chunk of air off. */
  sting(secs: number): void {
    const el = h('span', { class: 'rf-bite' }, `\u2212${secs} s`);
    this.bar.append(el);
    this.bar.classList.remove('is-hit'); void this.bar.offsetWidth; this.bar.classList.add('is-hit');
    setTimeout(() => el.remove(), 1200);
  }

  net(kind: ReefKind, n: number): void {
    this.counts[kind].textContent = String(n);
    const c = this.chips[kind];
    c.hidden = false;
    c.classList.toggle('is-got', n > 0);
    c.classList.remove('is-bump'); void c.offsetWidth; if (n) c.classList.add('is-bump');
  }

  /** `pad` is the same hint for a gamepad. */
  message(text: string, tone: 'hint' | 'good' | 'warn' = 'hint', pad?: Words): void {
    if (text === this.last.msg) return;
    this.last.msg = text;
    if (text) { sayIn(this.msg, text, pad); this.msg.dataset.tone = tone; }
    this.msg.classList.toggle('is-off', !text);
  }

  // ------------------------------------------------------------------ back at the surface

  showBlackout(lost: number, left: boolean): void {
    this.endHud();
    this.setCard('The float line pulled you in', left ? 'is-left' : '', [
      h('p', { class: 'rf-lead' }, lost ? `You ran out of air. You are safe, but the ${lost === 1 ? 'shell' : `${lost} shells`} in your net drifted back to the reef.` : 'You ran out of air, but you are safe.'),
      h('p', { class: 'rf-note' }, 'Next time, go up for a breath before your air shrinks to the coral part of the bar.'),
      this.foot(COPY.toHarbor, this.hooks.onMain)]);
  }
  showEmpty(left: boolean): void {
    this.endHud();
    this.setCard('An empty net today', left ? 'is-left' : '', [
      h('p', { class: 'rf-lead' }, 'Swim close to a shell until a ring shows, then hold and let go on the gold.'),
      h('p', { class: 'rf-note' }, 'Uni sits up in the shallows. Abalone and pearls hide deeper.'),
      this.foot(COPY.toHarbor, this.hooks.onMain)]);
  }

  private endHud(): void { this.hud.hidden = true; this.leave.el.hidden = true; this.message(''); }

  private rows: Partial<Record<'abalone' | 'uni', { keep: HTMLElement; amt: HTMLElement; less: HTMLButtonElement; more: HTMLButtonElement }>> = {};
  showSorting(s: Sorting, left: boolean): void {
    this.endHud();
    this.rows = {};
    const n = s.abalone + s.uni + s.pearls.length;
    const row = (k: 'abalone' | 'uni') => {
      if (!s[k]) return null;
      const keep = h('b', {}), amt = h('span', { class: 'rf-amt' }), label = k === 'uni' ? 'uni' : 'abalone';
      const less = glassButton('\u2212', () => this.hooks.onKeep(k, -1), { class: 'rf-step', ariaLabel: `Keep one ${label} less` }), more = glassButton('+', () => this.hooks.onKeep(k, 1), { class: 'rf-step', ariaLabel: `Keep one more ${label}` });
      this.rows[k] = { keep, amt, less, more };
      return h('li', {}, h('span', { class: 'rf-box' }, this.sprite(k)), h('span', { class: 'rf-what' }, h('b', {}, `${s[k]} ${k === 'uni' ? 'uni' : 'abalone'}`), h('small', {}, `${money(LOOT[k].cash[0])} each`)),
        h('span', { class: 'rf-keep', role: 'group', 'aria-label': `Keep ${label} for the grill` }, less, h('span', { class: 'rf-kept' }, 'Keep ', keep), more), amt);
    };
    this.setCard(n === 1 ? 'Up with one find' : `Up with ${n} finds`, `rf-sort ${left ? 'is-left' : ''}`, [
      h('ul', { class: 'rf-rows' },
        ...s.pearls.map((c) => h('li', { class: 'is-pearl' }, h('span', { class: 'rf-box' }, this.sprite('pearl')), h('span', { class: 'rf-what' }, h('b', {}, LOOT.pearl.name), h('small', {}, LOOT.pearl.note)), h('span', {}), h('span', { class: 'rf-amt' }, money(c)))),
        row('abalone'), row('uni')),
      s.abalone || s.uni ? h('p', { class: 'rf-note' }, `Sell for cash now, or keep some: each one adds +${GARNISH_PERCENT}% to a plate at the grill. `, h('span', { class: 'rf-pantry' })) : null,
      h('p', { class: 'rf-total' }, h('span', {}, 'You get'), h('span', { class: 'rf-sum' })),
      this.foot('', this.hooks.onMain)]);
    this.sorting(s);
  }
  sorting(s: Sorting): void {
    for (const k of ['abalone', 'uni'] as const) {
      const r = this.rows[k];
      if (!r) continue;
      r.keep.textContent = String(s.keep[k]);
      r.amt.textContent = money((s[k] - s.keep[k]) * LOOT[k].cash[0]);
      r.less.disabled = s.keep[k] <= 0; r.more.disabled = s.keep[k] >= s[k];
    }
    const kept = s.keep.abalone + s.keep.uni, q = (sel: string) => this.card?.querySelector(sel);
    const p = q('.rf-pantry'), sum = q('.rf-sum'), main = this.main;
    if (p) p.textContent = `In your pantry after this: ${s.pantry.abalone + s.keep.abalone} abalone, ${s.pantry.uni + s.keep.uni} uni.`;
    if (sum) sum.textContent = money(s.cash);
    if (main) main.textContent = !kept ? `Sell for ${money(s.cash)}` : s.cash ? `Sell for ${money(s.cash)}, keep ${kept}` : `Keep ${kept === 1 ? 'it' : `all ${kept}`} for the grill`;
  }
  /** Paid: lock the choices, turn the total into the cash jar and count it up. */
  paid(cash: number, kept: number): (n: number) => void {
    const c = this.card!, jar = h('span', {});
    c.classList.add('is-paid');
    c.querySelector('h2')!.textContent = cash ? `Sold for ${money(cash)}` : 'On ice for the grill';
    c.querySelectorAll<HTMLButtonElement>('.rf-step').forEach((b) => { b.disabled = true; });
    c.querySelector('.rf-total')!.replaceChildren(h('span', {}, 'In your jar'), jar);
    const note = c.querySelector<HTMLElement>('.rf-note'), pantry = c.querySelector('.rf-pantry')?.textContent ?? '';
    if (note) { note.style.minHeight = `${note.offsetHeight}px`; note.textContent = kept ? pantry.replace(' after this', '') : 'The reef grows back by tomorrow.'; }
    this.main!.textContent = COPY.toHarbor;
    this.main!.focus({ preventScroll: true });
    if (kept && cash) c.querySelector('h2')!.textContent += `, ${kept} kept`;
    return (n) => { jar.textContent = money(n); };
  }

  /** Every card here has one way on, so Escape does it too. */
  private foot(label: string, press: () => void): HTMLElement { return sheetFoot(null, glassButton(label, press, { variant: 'primary', class: 'rf-main' })); }
  private setCard(title: string, cls: string, body: (HTMLElement | null)[]): void {
    this.card?.remove();
    this.card = h('section', { class: `glass rf-card ${cls}`.trim(), role: 'dialog', 'aria-label': title }, h('h2', {}, title), ...body);
    this.layer.append(this.card);
    this.main?.focus({ preventScroll: true });
  }
  private get main(): HTMLButtonElement | null { return this.card?.querySelector<HTMLButtonElement>('.rf-main') ?? null; }
  /** Space: the focused stepper if there is one, else the card's main button. */
  press(): void { const a = document.activeElement; (a instanceof HTMLButtonElement && this.card?.contains(a) ? a : this.main)?.click(); }
}
