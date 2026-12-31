// The Batch Bake's card, over the back of the workbench: which step you're on, how each press landed, what to do next and
// one button that does the same as Space. When the tray is out it shows tonight's batch instead.
import type { BatchDef, BakeGrade } from '../../config/truckData';
import { BAKE } from '../../config/truckData';
import type { BakeStep, BatchBake } from '../../systems/BatchBake';
import { prompt, swap } from '../dom/prompts';
import { glassButton, h } from '../dom/UiOverlay';
import './bakeCard.css';

export interface BakeCardHandlers {
  /** The button went down, at this event time in ms. */
  press(stamp: number): void;
  release(): void;
  /** Quick bake, or null when it isn't offered. */
  quick: (() => void) | null;
}

const STEPS: { name: string; on: BakeStep[]; presses: number; got: (b: BatchBake) => readonly BakeGrade[] }[] = [
  { name: 'Knead', on: ['knead'], presses: BAKE.folds, got: (b) => b.folds },
  { name: 'Score', on: ['score'], presses: BAKE.cutMarks.length, got: (b) => b.cuts },
  { name: 'Bake', on: ['butter', 'bake'], presses: 1, got: (b) => b.pulls },
];

/** What the card says and what its button does, for a step waiting to start and once it's going. */
const COPY: Record<Exclude<BakeStep, 'done'>, [idle: [string, string], running: [string, string]]> = {
  knead: [['Tonight\'s bread comes first. Take your time.', 'Start kneading'], ['Press as the pin crosses the middle.', 'Fold']],
  score: [['Three loaves, one slash each.', 'Start scoring'], ['Press as the blade meets the dotted line.', 'Slash']],
  butter: [['Hold to brush until the tops shine.', 'Hold to brush'], ['Hold to brush until the tops shine.', 'Hold to brush']],
  bake: [['The oven is hot. Slide the tray in.', 'Slide it in'], ['Pull the tray out when it\'s golden brown.', 'Pull it out']],
};

export class BakeCard {
  readonly root: HTMLElement;
  private steps: { root: HTMLElement; pips: HTMLElement[] }[];
  private hint = h('p', { class: 'bake-hint', 'aria-live': 'polite' });
  private label = h('span');
  private button: HTMLButtonElement;
  private body: HTMLElement;
  private shown = '';

  constructor(on: BakeCardHandlers) {
    this.steps = STEPS.map((s) => {
      const pips = Array.from({ length: s.presses }, () => h('i', { class: 'bake-pip' }));
      return { pips, root: h('li', { class: 'bake-step' }, h('span', {}, s.name), h('span', { class: 'bake-pips' }, ...pips)) };
    });
    this.button = glassButton([this.label, prompt('truck.bake/bake')], () => undefined, { variant: 'primary', class: 'bake-press' });
    this.button.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return;
      e.preventDefault();
      this.button.setPointerCapture(e.pointerId);
      on.press(e.timeStamp);
    });
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) this.button.addEventListener(type, () => on.release());
    this.body = h('div', { class: 'bake-body' }, this.hint, on.quick ? glassButton(swap(['Quick bake'], ['Quick bake', prompt('truck.bake/quickBake', { key: '' })]), on.quick, { class: 'bake-quick' }) : null, this.button);
    this.root = h('section', { class: 'glass bake-card', 'aria-label': 'Batch Bake' }, h('ol', { class: 'bake-steps' }, ...this.steps.map((s) => s.root)), this.body);
  }

  show(b: BatchBake): void {
    if (b.step === 'done') return;
    const grades = STEPS.map((s) => s.got(b)), key = JSON.stringify([b.step, b.running, grades]);
    if (key === this.shown) return;
    this.shown = key;
    this.steps.forEach(({ root, pips }, i) => {
      const now = STEPS[i].on.includes(b.step);
      root.classList.toggle('is-now', now);
      if (now) root.setAttribute('aria-current', 'step'); else root.removeAttribute('aria-current');
      pips.forEach((p, k) => { p.dataset.grade = grades[i][k] ?? ''; });
    });
    const [hint, label] = COPY[b.step][b.running ? 1 : 0];
    this.hint.textContent = hint;
    this.label.textContent = label;
    this.button.setAttribute('aria-label', label);
  }

  /** Tonight's batch and what it earns, until service opens. */
  result(batch: BatchDef): void {
    this.root.classList.add('is-done');
    this.root.dataset.batch = batch.id;
    this.root.setAttribute('role', 'status');
    this.root.replaceChildren(
      h('h2', {}, batch.name),
      h('p', {}, 'Every paid Po\'Boy tonight earns a ', h('b', {}, `$${batch.tip}`), ' fresh-bread tip.'));
  }

  close(): void { this.root.remove(); }
}
