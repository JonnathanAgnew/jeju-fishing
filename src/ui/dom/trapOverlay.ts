// Crab-pot haul HUD in HTML glass (theme-nautical): pot counter and leave button on top, a brass
// spring-scale tension gauge on the right, haul so far and one message line along the bottom, then
// the summary card. The scene owns the haul; this only paints it, reading the Food Truck's pantry for the
// summary. Only buttons take the pointer, so holding the mouse anywhere on the water cranks the winch.
import type Phaser from 'phaser';
import { GRADE_NAME, HAUL, LOOT, LOOT_KINDS, type LootKind, type SpotGrade } from '../../config/trapData';
import { SHRIMP } from '../../config/truckData';
import type { Loot } from '../../systems/TrapHaul';
import { money } from '../widgets';
import { critterImage } from '../traps/critters';
import { badgedButton, sayIn, type Words } from './pierPad';
import { glassButton, h, mountSceneUi } from './UiOverlay';
import './trapOverlay.css';

export type MessageTone = 'hint' | 'good' | 'warn';

export interface HaulSummary {
  loot: Loot;
  bonus: number;
  snaps: number;
  /** Pots left on the seabed because the player stopped early. */
  left: number;
  total: number;
  /** The Food Truck's shrimp pantry once this haul is sold. */
  pantry: number;
}

export interface TrapUiHooks { onLeave(): void; onSell(): void; onDrop(): void; onHarbor(): void; }

const pct = (v: number) => `${(100 * v).toFixed(1)}%`;


export class TrapOverlay {
  private layer: HTMLElement;
  private hud: HTMLElement;
  private potEl: HTMLElement;
  private leaveBtn: ReturnType<typeof badgedButton>;
  private gauge: HTMLElement;
  private needle: HTMLElement;
  private fill: HTMLElement;
  private word: HTMLElement;
  private counts = {} as Record<LootKind, HTMLElement>;
  private chips = {} as Record<LootKind, HTMLElement>;
  private cashEl: HTMLElement;
  private msg: HTMLElement;
  private card: HTMLElement | null = null;
  private last = { y: -1, state: '', word: '', msg: '' };

  constructor(private scene: Phaser.Scene, private hooks: TrapUiHooks) {
    this.layer = mountSceneUi(scene, 'nautical', 'trap-ui');
    this.potEl = h('span', { class: 'glass glass-pill tr-pot' });
    const leave = glassButton('Back to the harbor', hooks.onLeave, { class: 'tr-leave' });
    this.leaveBtn = badgedButton(leave, 'pots.haul/leave', 'right');

    this.needle = h('span', { class: 'tr-needle' });
    this.fill = h('span', { class: 'tr-fill' });
    this.word = h('span', { class: 'tr-word' });
    const band = (cls: string, from: number, to: number) => {
      const el = h('span', { class: `tr-band ${cls}` });
      el.style.bottom = pct(from);
      el.style.height = pct(to - from);
      return el;
    };
    this.gauge = h('div', { class: 'tr-gauge', role: 'meter', 'aria-label': 'Rope tension', 'aria-valuemin': '0', 'aria-valuemax': '100' },
      h('span', { class: 'tr-gauge__name' }, 'Rope tension'),
      h('div', { class: 'tr-scale' }, h('div', { class: 'tr-slot' },
        this.fill, band('is-sweet', HAUL.sweet[0], HAUL.sweet[1]), band('is-danger', HAUL.danger, 1), this.needle)),
      this.word);

    this.cashEl = h('b', { class: 'tr-cash' }, money(0));
    const chips = LOOT_KINDS.map((k) => {
      this.counts[k] = h('span', { class: 'tr-chip__n' }, '0');
      return (this.chips[k] = h('span', { class: 'tr-chip is-none', title: LOOT[k].name }, this.sprite(k), this.counts[k]));
    });
    this.msg = h('p', { class: 'glass tr-msg', 'aria-live': 'polite' });
    this.hud = h('div', { class: 'tr-hud' },
      h('div', { class: 'tr-top' }, this.potEl, leave),
      this.gauge,
      h('div', { class: 'tr-bottom' },
        h('div', { class: 'glass tr-haul', 'aria-label': 'Haul so far' }, ...chips, this.cashEl),
        this.msg));
    this.layer.append(this.hud);
  }

  /** A critter sprite at whole canvas pixels, so it stays as crisp as the scene. */
  private sprite(k: LootKind): HTMLElement {
    const s = critterImage(this.scene, k);
    const img = h('img', { src: s.src, alt: '', class: 'tr-sprite', draggable: 'false' });
    img.style.setProperty('--w', String(s.w));
    img.style.setProperty('--h', String(s.h));
    return h('span', { class: 'tr-spritebox' }, img);
  }

  setPot(i: number, total: number): void { this.potEl.textContent = total > 1 ? `Pot ${i + 1} of ${total}` : 'Your pot'; }
  setStarted(): void { this.leaveBtn.say('Stop here'); }

  tension(v: number, state: 'slack' | 'sweet' | 'high' | 'danger' | 'idle', swell: boolean): void {
    const y = Math.round(v * 200) / 200;
    if (y !== this.last.y) {
      this.last.y = y;
      this.needle.style.bottom = pct(y);
      this.fill.style.height = pct(y);
      this.gauge.setAttribute('aria-valuenow', String(Math.round(v * 100)));
    }
    if (state !== this.last.state) { this.last.state = state; this.gauge.dataset.state = state; }
    const word = swell ? 'Swell!' : state === 'danger' ? 'Ease off!' : state === 'sweet' ? 'Sweet spot' : '';
    if (word !== this.last.word) {
      this.last.word = word;
      this.word.textContent = word;
      this.word.dataset.tone = swell ? 'swell' : state;
    }
  }

  /** `pad` is the same hint for a gamepad. */
  message(text: string, tone: MessageTone = 'hint', pad?: Words): void {
    if (text === this.last.msg) return;
    this.last.msg = text;
    sayIn(this.msg, text, pad);
    this.msg.dataset.tone = tone;
    this.msg.classList.toggle('is-off', !text);
  }

  tally(loot: Loot, cash: number, bump?: LootKind): void {
    for (const k of LOOT_KINDS) {
      this.counts[k].textContent = String(loot[k]);
      this.chips[k].classList.toggle('is-none', !loot[k]);
    }
    this.cashEl.textContent = money(cash);
    if (bump) {
      const el = this.chips[bump];
      el.classList.remove('is-bump');
      void el.offsetWidth;
      el.classList.add('is-bump');
    }
  }

  /** What kind of ground this pot soaked on, called out beside it as it surfaces (world units). */
  stamp(x: number, y: number, grade: SpotGrade): void {
    const el = h('span', { class: 'tr-stamp', role: 'status' }, `${GRADE_NAME[grade]} spot`);
    el.dataset.grade = grade;
    el.style.left = pct(x / 480);
    el.style.top = pct(y / 270);
    el.addEventListener('animationend', () => el.remove());
    this.layer.append(el);
  }

  // ------------------------------------------------------------------ summary

  showSummary(s: HaulSummary): void {
    this.hud.hidden = true;
    const empty = s.total <= 0;
    const snapLine = s.snaps ? h('p', { class: 'tr-note' },
      s.snaps === 1 ? 'One rope snapped. That catch swam off, but the pot is fine.' : `${s.snaps} ropes snapped. Those catches swam off, but the pots are fine.`) : null;
    const leftLine = s.left ? h('p', { class: 'tr-note' }, s.left === 1 ? 'You left one pot down, so its catch walked out.' : `You left ${s.left} pots down, so their catch walked out.`) : null;
    const body = empty
      ? h('div', { class: 'tr-empty' },
        h('p', {}, s.snaps ? 'The ropes gave out and the catch swam off. Every pot floated back up, so nothing is lost.' : 'You headed in before a pot came up. The pots are safe and ready to drop again.'),
        h('p', {}, 'Next time, crank in short pulls and let go while a swell passes.'))
      : h('div', {},
        h('ul', { class: 'tr-rows' }, ...LOOT_KINDS.map((k) => h('li', { class: s.loot[k] ? '' : 'is-none' },
          this.sprite(k), h('span', { class: 'tr-name' }, LOOT[k].name),
          h('span', { class: 'tr-count' }, `\u00d7 ${s.loot[k]}`), h('span', { class: 'tr-amt' }, money(s.loot[k] * LOOT[k].price))))),
        s.bonus ? h('p', { class: 'tr-line' }, h('span', {}, 'Smooth cranking bonus'), h('span', {}, `+${money(s.bonus)}`)) : null,
        h('p', { class: 'tr-line tr-total' }, h('span', {}, 'Total'), h('span', {}, money(s.total))),
        snapLine, leftLine,
        h('p', { class: 'tr-note tr-logged' }, "In the Food Truck's pantry: ", h('b', {}, `${s.pantry}/${SHRIMP.stockMax}`)));
    const actions = h('div', { class: 'tr-actions' });
    const card = this.card = h('section', { class: 'glass tr-card', role: 'dialog', 'aria-label': 'Haul summary' },
      h('h2', {}, empty ? 'Nothing this morning' : 'Morning haul'), body, actions);
    this.layer.append(card);
    if (empty) this.nextSteps(actions);
    else actions.append(glassButton(`Sell the haul for ${money(s.total)}`, this.hooks.onSell, { variant: 'primary', class: 'tr-main' }));
    this.focusMain();
  }

  /** After the sale: the total turns into the cash jar and the next steps appear. */
  sold(total: number): { jar: (n: number) => void } {
    const card = this.card!;
    card.querySelector('h2')!.textContent = `Sold for ${money(total)}`;
    const jar = h('span', {}, '');
    card.querySelector('.tr-total')!.replaceChildren(h('span', {}, 'In your jar'), jar);
    card.classList.add('is-sold');
    this.nextSteps(card.querySelector('.tr-actions')!);
    this.focusMain();
    return { jar: (n) => { jar.textContent = money(n); } };
  }

  private nextSteps(el: HTMLElement): void {
    el.replaceChildren(glassButton('Drop the pots again', this.hooks.onDrop, { variant: 'primary', class: 'tr-main' }), glassButton('Back to the harbor', this.hooks.onHarbor, { class: 'tr-second' }));
  }

  private focusMain(): void { this.card?.querySelector<HTMLButtonElement>('.tr-main')?.focus({ preventScroll: true }); }

  /** Space / Enter on the card: press the focused button, or the main one. */
  pressFocused(): void {
    const at = document.activeElement;
    const b = this.card?.contains(at) && at instanceof HTMLButtonElement ? at : this.card?.querySelector<HTMLButtonElement>('.tr-main');
    b?.click();
  }
}
