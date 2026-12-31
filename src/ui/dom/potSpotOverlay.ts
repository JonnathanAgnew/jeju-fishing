// HUD for placing crab pots, in HTML glass (theme-nautical): one message line and the way out on top,
// the pots and the sonar reading along the bottom, a stamp where each pot lands, and two cards (all
// down, leave early). PotPlacement owns all state; this only paints it.
import type Phaser from 'phaser';
import { GRADE_NAME, SPOT, type SpotGrade } from '../../config/trapData';
import { badgedButton, sayIn, type Words } from './pierPad';
import { glassButton, h, mountSceneUi } from './UiOverlay';
import './potSpotOverlay.css';

const GRADE_NOTE: Record<SpotGrade, string> = { low: 'a thin catch', good: 'a fair catch', perfect: 'a full pot, better odds of lobster' };
const pct = (v: number) => `${(100 * v).toFixed(1)}%`;

export interface PotSpotHooks { onLeave(): void; onLeaveSure(): void; onStay(): void; onUndo(): void; onConfirm(): void; }

export class PotSpotOverlay {
  /** Which card is up, if any. */
  cardOpen: 'done' | 'leave' | null = null;
  private layer: HTMLElement;
  private hud: HTMLElement;
  private slots: HTMLElement[];
  private undoBtn: HTMLButtonElement;
  private msg: HTMLElement;
  private meter: HTMLElement;
  private fill: HTMLElement;
  private word: HTMLElement;
  private card: HTMLElement | null = null;
  private potSrc: string;
  private last = { v: -1, word: '', msg: '' };

  constructor(scene: Phaser.Scene, total: number, private hooks: PotSpotHooks) {
    this.layer = mountSceneUi(scene, 'nautical', 'spot-ui');
    this.potSrc = (scene.textures.get('spot-pot').getSourceImage() as HTMLCanvasElement).toDataURL();
    this.msg = h('p', { class: 'glass sp-msg', 'aria-live': 'polite' });
    this.slots = Array.from({ length: total }, () => h('span', { class: 'sp-slot' }));
    this.undoBtn = glassButton('Take back the last pot', hooks.onUndo, { class: 'sp-undo' });
    badgedButton(this.undoBtn, 'pots.place/undo', 'right');
    const leave = glassButton('Back to the harbor', hooks.onLeave, { class: 'sp-leave' });
    badgedButton(leave, 'pots.place/leave', 'right');
    this.fill = h('span', { class: 'sp-fill' });
    this.word = h('span', { class: 'sp-word' });
    const mark = (at: number) => { const el = h('span', { class: 'sp-mark' }); el.style.left = pct(at); return el; };
    this.meter = h('div', { class: 'glass sp-sonar', role: 'meter', 'aria-label': 'Sonar', 'aria-valuemin': '0', 'aria-valuemax': '100' },
      h('span', { class: 'sp-label' }, 'Sonar'), h('span', { class: 'sp-bar' }, this.fill, mark(SPOT.good), mark(SPOT.perfect)), this.word);
    this.hud = h('div', { class: 'sp-hud' },
      h('div', { class: 'sp-top' }, this.msg, leave),
      h('div', { class: 'sp-bottom' }, h('div', { class: 'glass sp-pots', 'aria-label': 'Pots' }, ...this.slots), this.meter, this.undoBtn));
    this.layer.append(this.hud);
    this.pots([], 0);
  }

  private potImg(): HTMLElement { return h('img', { src: this.potSrc, alt: '', class: 'sp-pot', draggable: 'false' }); }

  /** Pots that have landed, in order, and how many have left the skiff. */
  pots(grades: SpotGrade[], away: number): void {
    this.slots.forEach((el, i) => {
      const g = grades[i];
      el.dataset.grade = g ?? (i < away ? 'sinking' : 'aboard');
      el.replaceChildren(this.potImg(), g ? h('span', { class: 'sp-grade' }, GRADE_NAME[g]) : '');
    });
    this.undoBtn.hidden = !grades.length || grades.length < away;
  }

  sonar(v: number, grade: SpotGrade): void {
    const at = Math.round(v * 100);
    if (at !== this.last.v) {
      this.last.v = at;
      this.fill.style.width = `${at}%`;
      this.meter.dataset.grade = grade;
      this.meter.setAttribute('aria-valuenow', String(at));
    }
    const word = grade === 'perfect' ? 'Teeming' : grade === 'good' ? 'Busy' : v > 0.2 ? 'Some life' : 'Quiet';
    if (word !== this.last.word) { this.last.word = word; this.word.textContent = word; }
  }

  /** `pad` is the same hint for a gamepad. */
  message(text: string, tone: 'hint' | 'good' | 'warn' = 'hint', pad?: Words): void {
    if (text === this.last.msg) return;
    this.last.msg = text;
    if (text) { sayIn(this.msg, text, pad); this.msg.dataset.tone = tone; }
    this.msg.classList.toggle('is-off', !text);
  }

  /** The verdict, pressed onto the map over a pot (world units). */
  stamp(x: number, y: number, grade: SpotGrade): void {
    const el = h('span', { class: 'sp-stamp', role: 'status' }, GRADE_NAME[grade]);
    el.dataset.grade = grade;
    el.style.left = pct(x / 480);
    el.style.top = pct(Math.min(y + 8, 212) / 270); // clear of the bottom row
    el.addEventListener('animationend', () => el.remove());
    this.layer.append(el);
  }

  // ---------------------------------------------------------------- cards

  showDone(grades: SpotGrade[]): void {
    this.open('done', 'Pots are down',
      h('ul', { class: 'sp-rows' }, ...grades.map((g) => { const li = h('li', {}, this.potImg(), h('b', {}, GRADE_NAME[g]), h('span', {}, GRADE_NOTE[g])); li.dataset.grade = g; return li; })),
      glassButton('Leave them to soak', this.hooks.onConfirm, { variant: 'primary', class: 'sp-main' }),
      glassButton('Take back the last pot', this.hooks.onUndo));
  }

  showLeave(down: number): void {
    this.open('leave', 'Head back now?',
      h('p', {}, down ? 'The pots you dropped come back aboard, and nothing soaks tonight. This ground will look the same if you return today.'
        : 'Nothing has been dropped, so nothing soaks tonight. This ground will look the same if you return today.'),
      glassButton('Keep looking', this.hooks.onStay, { variant: 'primary', class: 'sp-main' }),
      glassButton('Back to the harbor', this.hooks.onLeaveSure));
  }

  private open(kind: 'done' | 'leave', title: string, body: HTMLElement, ...buttons: HTMLElement[]): void {
    this.closeCard();
    this.cardOpen = kind;
    this.hud.inert = true;
    this.hud.classList.add('is-back');
    this.card = h('section', { class: 'glass sp-card', role: 'dialog', 'aria-label': title }, h('h2', {}, title), body, h('div', { class: 'sp-actions' }, ...buttons));
    this.layer.append(this.card);
    this.main()?.focus({ preventScroll: true });
  }

  closeCard(): void {
    this.card?.remove();
    this.card = null;
    this.cardOpen = null;
    this.hud.inert = false;
    this.hud.classList.remove('is-back');
  }

  private main(): HTMLButtonElement | null { return this.card?.querySelector<HTMLButtonElement>('.sp-main') ?? null; }

  /** Space on a card: press the focused button, or the main one. */
  pressFocused(): void {
    const at = document.activeElement;
    (this.card?.contains(at) && at instanceof HTMLButtonElement ? at : this.main())?.click();
  }
}
