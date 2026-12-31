// Metal detector HUD in HTML glass (theme-nautical): the detector's own control box on top (battery and
// a bank of LEDs that climbs green, amber, red), the finds tray, one message line, a Dig button in the
// corner, and the cash-out card. The scene owns all state.
import type Phaser from 'phaser';
import { FIND_KINDS, FINDS, HUNT, RELICS } from '../../config/detectorData';
import type { Find } from '../../systems/DetectorHunt';
import { findImage } from '../detector/lootArt';
import { money } from '../widgets';
import { badgedButton, sayIn, type Words } from './pierPad';
import { prompt } from './prompts';
import { glassButton, h, mountSceneUi } from './UiOverlay';
import './detectorOverlay.css';

const COLS = 20, AMBER = 11, RED = 16, CELLS = 8;
const findName = (f: Find) => (f.relic ? RELICS[f.relic].name : FINDS[f.kind].name);

export interface DetectorUiHooks { onLeave(): void; onDig(): void; onMain(): void; }

export class DetectorOverlay {
  private layer: HTMLElement;
  private hud: HTMLElement;
  private meter: HTMLElement;
  private cols: HTMLElement[] = [];
  private word: HTMLElement;
  private battery: HTMLElement;
  private cells: HTMLElement[] = [];
  private secs: HTMLElement;
  private leaveBtn: HTMLButtonElement;
  private leaveWords: ReturnType<typeof badgedButton>;
  private digBtn: HTMLButtonElement;
  private slots: HTMLElement[];
  private cashEl: HTMLElement;
  private msg: HTMLElement;
  private pop: HTMLElement | null = null;
  private card: HTMLElement | null = null;
  private last = { lit: -1, word: '', cells: -1, secs: -1, msg: '', hot: false, busy: false };

  constructor(private scene: Phaser.Scene, targets: number, private hooks: DetectorUiHooks) {
    this.layer = mountSceneUi(scene, 'nautical', 'detector-ui');
    for (let i = 0; i < COLS; i++) {
      const col = h('span', { class: `md-col ${i >= RED ? 'is-red' : i >= AMBER ? 'is-amber' : 'is-green'}` });
      for (let n = 0; n < 2 + Math.round((i / (COLS - 1)) * 4); n++) col.append(h('i'));
      this.cols.push(col);
    }
    for (let i = 0; i < CELLS; i++) this.cells.push(h('i'));
    this.secs = h('span', { class: 'md-secs' });
    this.battery = h('div', { class: 'md-battery' }, h('span', { class: 'md-label' }, 'Battery'), h('span', { class: 'md-cells' }, ...this.cells), this.secs);
    this.word = h('span', { class: 'md-word' });
    this.meter = h('div', { class: 'md-meter', role: 'meter', 'aria-label': 'Signal strength', 'aria-valuemin': '0', 'aria-valuemax': '100' },
      h('div', { class: 'md-leds' }, ...this.cols));
    this.leaveBtn = glassButton('Back to the harbor', hooks.onLeave, { class: 'md-leave' });
    this.leaveWords = badgedButton(this.leaveBtn, 'beach.sweep/leave', 'right');
    this.digBtn = glassButton(['Dig', prompt('beach.sweep/dig')], hooks.onDig, { variant: 'primary', class: 'md-dig' });
    this.slots = Array.from({ length: targets }, () => h('span', { class: 'md-slot' }));
    this.cashEl = h('b', { class: 'md-cash' }, money(0));
    this.msg = h('p', { class: 'glass md-msg', 'aria-live': 'polite' });
    this.hud = h('div', { class: 'md-hud' },
      h('div', { class: 'glass md-console' }, this.battery, this.meter,
        h('div', { class: 'md-read' }, h('span', { class: 'md-label' }, 'Signal'), this.word)),
      this.leaveBtn,
      h('div', { class: 'md-bottom' }, h('div', { class: 'glass md-tray', 'aria-label': 'Finds so far' }, ...this.slots, this.cashEl), this.msg, this.digBtn));
    this.layer.append(this.hud);
  }

  private sprite(f: Find): HTMLElement {
    const s = findImage(this.scene, f);
    const img = h('img', { src: s.src, alt: '', class: 'md-sprite', draggable: 'false' });
    img.style.setProperty('--w', String(s.w));
    img.style.setProperty('--h', String(s.h));
    return img;
  }

  setStarted(): void { this.leaveWords.say('Stop here'); }

  signal(v: number): void {
    const lit = v < 0.03 ? 0 : Math.max(1, Math.round(v * COLS));
    if (lit !== this.last.lit) {
      this.last.lit = lit;
      this.cols.forEach((c, i) => c.classList.toggle('is-on', i < lit));
      this.meter.setAttribute('aria-valuenow', String(Math.round(v * 100)));
    }
    const word = v >= 0.99 ? 'Dig here!' : lit >= RED ? 'Hot' : lit >= AMBER ? 'Warmer' : lit ? 'Faint' : 'Quiet';
    if (word !== this.last.word) {
      this.last.word = word;
      this.word.textContent = word;
      this.word.dataset.tone = lit >= RED ? 'red' : lit >= AMBER ? 'amber' : lit ? 'green' : '';
    }
  }

  power(left: number): void {
    const cells = Math.ceil((left / HUNT.battery) * CELLS), secs = Math.ceil(left);
    if (cells !== this.last.cells) { this.last.cells = cells; this.cells.forEach((c, i) => c.classList.toggle('is-on', i < cells)); }
    if (secs !== this.last.secs) { this.last.secs = secs; this.secs.textContent = `${secs} s`; this.battery.classList.toggle('is-low', left <= HUNT.lowBattery); }
  }

  /** A wasted dig bites a chunk off the battery. */
  drain(secs: number): void {
    const el = h('span', { class: 'md-drain' }, `\u2212${secs} s`);
    this.battery.append(el);
    el.addEventListener('animationend', () => el.remove());
    setTimeout(() => el.remove(), 1200);
  }

  /** Where an element sits on the screen, in world units. */
  private box(el: Element): { x: number; y: number; w: number; h: number } {
    const o = this.layer.getBoundingClientRect(), r = el.getBoundingClientRect(), k = 480 / (o.width || 1);
    return { x: (r.left - o.left) * k, y: (r.top - o.top) * k, w: r.width * k, h: r.height * k };
  }
  /** The parts of the screen the HUD covers right now. */
  covered(): { x: number; y: number; w: number; h: number }[] {
    return [this.hud.querySelector('.md-console')!, this.leaveBtn, this.hud.querySelector('.md-bottom')!].map((e) => this.box(e));
  }
  slotAt(i: number): { x: number; y: number } { const b = this.box(this.slots[Math.min(i, this.slots.length - 1)]); return { x: b.x + b.w / 2, y: b.y + b.h / 2 }; }

  /** The Dig button glows when the coil is right on top of something. */
  digState(hot: boolean, busy: boolean): void {
    if (hot !== this.last.hot) { this.last.hot = hot; this.digBtn.classList.toggle('is-hot', hot); }
    if (busy !== this.last.busy) { this.last.busy = busy; this.digBtn.classList.toggle('is-busy', busy); }
  }

  /** `pad` is the same hint for a gamepad. */
  message(text: string, tone: 'hint' | 'good' | 'warn' = 'hint', pad?: Words): void {
    if (text === this.last.msg) return;
    this.last.msg = text;
    if (text) { sayIn(this.msg, text, pad); this.msg.dataset.tone = tone; }
    this.msg.classList.toggle('is-off', !text);
  }

  /** Name and value over a fresh find. */
  found(f: Find, x: number, y: number): void {
    this.pop?.remove();
    const relic = f.relic ? RELICS[f.relic] : null;
    this.pop = h('div', { class: `md-pop glass ${relic ? 'is-relic' : 'glass-pill'}`, role: 'status' },
      relic ? h('span', { class: 'md-pop__kind' }, FINDS.relic.name) : null,
      h('b', {}, findName(f)), h('span', { class: 'md-pop__cash' }, `+${money(f.cash)}`),
      relic ? h('span', { class: 'md-pop__note' }, relic.note) : null);
    if (!relic) this.pop.style.left = `${(Math.max(48, Math.min(432, x)) / 480) * 100}%`;
    this.pop.style.top = `${(y / 270) * 100}%`;
    this.layer.append(this.pop);
    this.hud.classList.toggle('is-quiet', !!relic); // a relic gets the screen to itself
  }
  clearFound(): void { this.hud.classList.remove('is-quiet'); const p = this.pop; this.pop = null; if (p) { p.classList.add('is-gone'); setTimeout(() => p.remove(), 240); } }

  tray(finds: Find[], cash: number): void {
    finds.forEach((f, i) => {
      const s = this.slots[i];
      if (!s || s.childElementCount) return;
      s.append(this.sprite(f));
      s.classList.add('is-full');
      s.title = findName(f);
    });
    this.cashEl.textContent = money(cash);
  }

  // ------------------------------------------------------------------ cash-out

  showSummary(finds: Find[], total: number, left: number, why: 'all' | 'battery' | 'stopped'): void {
    this.hud.hidden = true;
    this.pop?.remove();
    const empty = !finds.length;
    const rows = FIND_KINDS.map((k) => finds.filter((f) => f.kind === k)).filter((r) => r.length);
    const things = `${left === 1 ? 'One thing is' : `${left} things are`} still down there. The tide buries more by tomorrow.`;
    this.card = h('section', { class: 'glass md-card', role: 'dialog', 'aria-label': 'Beach finds' },
      h('h2', {}, empty ? 'Empty pockets today' : why === 'all' ? 'You cleared the beach' : 'Today\u2019s finds'),
      empty
        ? h('div', { class: 'md-empty' },
          h('p', {}, why === 'stopped' ? 'You packed up before anything turned up.' : 'The battery ran out before anything turned up.'),
          h('p', {}, 'Next time, walk until the lights turn red. If they drop back, take a step the other way, then dig.'))
        : h('div', {},
          h('ul', { class: 'md-rows' }, ...rows.map((same) => h('li', { class: same[0].relic ? 'is-relic' : '' },
            h('span', { class: 'md-spritebox' }, this.sprite(same[0])),
            h('span', { class: 'md-what' }, h('b', {}, same.length > 1 ? `${findName(same[0])} \u00d7${same.length}` : findName(same[0])), h('small', {}, same[0].relic ? RELICS[same[0].relic].note : FINDS[same[0].kind].note)),
            h('span', { class: 'md-amt' }, money(same.reduce((n, f) => n + f.cash, 0)))))),
          h('p', { class: 'md-total' }, h('span', {}, 'Total'), h('span', {}, money(total)))),
      !empty && left ? h('p', { class: 'md-note' }, things) : null,
      glassButton(empty ? 'Back to the harbor' : `Cash in for ${money(total)}`, this.hooks.onMain, { variant: 'primary', class: 'md-main' }));
    this.layer.append(this.card);
    this.main?.focus({ preventScroll: true });
  }

  /** Paid: the total turns into the cash jar and counts up. */
  paid(total: number): (n: number) => void {
    const card = this.card!, jar = h('span', {}, '');
    card.classList.add('is-paid');
    card.querySelector('h2')!.textContent = `Sold for ${money(total)}`;
    card.querySelector('.md-total')!.replaceChildren(h('span', {}, 'In your jar'), jar);
    this.main!.textContent = 'Back to the harbor';
    return (n) => { jar.textContent = money(n); };
  }

  private get main(): HTMLButtonElement | null { return this.card?.querySelector<HTMLButtonElement>('.md-main') ?? null; }
  pressMain(): void { this.main?.click(); }
}
