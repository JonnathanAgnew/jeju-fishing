// Hallabong Press HUD in leaf-green glass: a citrus-slice clock (one segment per second), the glass
// count, one short instruction, and the start and finish cards. The scene owns all state; this only
// paints it. Only buttons take the pointer, so slicing and pumping work right across the stall.
import type Phaser from 'phaser';
import { ADE_TIP } from '../../config/cookingData';
import { PRESS } from '../../config/hallabongData';
import { ADE_MAX_GLASSES } from '../../systems/PierActivities';
import { glassButton, h, mountSceneUi } from './UiOverlay';
import './hallabongOverlay.css';

export interface PressUiHooks { onLeave(): void; onStart(): void; onDone(): void; }

const NS = 'http://www.w3.org/2000/svg';
const svg = (tag: string, attrs: Record<string, string>) => { const e = document.createElementNS(NS, tag); for (const k in attrs) e.setAttribute(k, attrs[k]); return e; };
const glasses = (n: number) => `${n} glass${n === 1 ? '' : 'es'}`;

export class HallabongOverlay {
  private layer: HTMLElement;
  private leaveBtn: HTMLButtonElement;
  private clock: HTMLElement;
  private secs: HTMLElement;
  private wedges: Element[] = [];
  private count: HTMLElement;
  private msg: HTMLElement;
  private card: HTMLElement | null = null;
  private last = { sec: -1, count: -1, msg: '' };

  constructor(scene: Phaser.Scene, private hooks: PressUiHooks) {
    this.layer = mountSceneUi(scene, 'boathouse', 'hallabong-ui');
    const n = PRESS.seconds;
    const wheel = svg('svg', { viewBox: '-50 -50 100 100', 'aria-hidden': 'true' });
    wheel.append(svg('circle', { r: '49', class: 'hb-rind' }), svg('circle', { r: '43', class: 'hb-pith' }));
    for (let i = 0; i < n; i++) {
      // Clockwise from the top, each a rounded citrus segment.
      const p = (r: number, f: number) => { const a = ((i + f) / n) * Math.PI * 2 - Math.PI / 2; return `${(Math.cos(a) * r).toFixed(2)} ${(Math.sin(a) * r).toFixed(2)}`; };
      const w = svg('path', { d: `M${p(17, 0.5)} L${p(37, 0.12)} Q${p(41, 0.2)} ${p(41, 0.5)} Q${p(41, 0.8)} ${p(37, 0.88)} Z`, class: 'hb-wedge' });
      this.wedges.push(w);
      wheel.append(w);
    }
    wheel.append(svg('circle', { r: '18', class: 'hb-core' }));
    this.secs = h('b', {}, String(n));
    this.clock = h('div', { class: 'hb-clock', role: 'timer', 'aria-label': 'Seconds left' });
    this.clock.append(wheel, this.secs);
    this.count = h('b', {}, '0');
    this.leaveBtn = glassButton('Back to the harbor', hooks.onLeave, { class: 'hb-leave' });
    this.msg = h('p', { class: 'glass hb-msg is-off', 'aria-live': 'polite' });
    this.layer.append(
      h('div', { class: 'hb-top' }, this.clock, h('span', { class: 'glass glass-pill hb-count' }, this.count, ` of ${ADE_MAX_GLASSES} glasses`)),
      this.leaveBtn, this.msg);
    this.time(n);
  }

  showStart(): void {
    const key = (k: string) => h('kbd', {}, k);
    const go = glassButton('Start pressing', this.hooks.onStart, { variant: 'primary', class: 'hb-main' });
    this.setCard('Hallabong press', [
      h('p', { class: 'hb-lead' }, `Slice along the glowing line, then pump the lever. Fill up to ${ADE_MAX_GLASSES} glasses in ${PRESS.seconds} seconds.`),
      h('dl', { class: 'hb-how' },
        h('dt', {}, 'Mouse'), h('dd', {}, 'Drag to slice, click to pump'),
        h('dt', {}, 'Keys'), h('dd', {}, key('Space'), ' slices and pumps')),
      go]);
  }

  started(): void {
    this.card?.remove();
    this.card = null;
    this.leaveBtn.textContent = 'Stop here';
  }

  time(left: number): void {
    const n = this.wedges.length;
    const sec = Math.ceil(left);
    this.wedges.forEach((w, i) => { const f = Math.max(0, Math.min(1, left - (n - 1 - i))); (w as SVGElement).style.opacity = f.toFixed(2); });
    if (sec === this.last.sec) return;
    this.last.sec = sec;
    this.secs.textContent = String(sec);
    this.clock.classList.toggle('is-low', sec <= PRESS.warnSeconds);
  }

  glasses(n: number): void {
    if (n === this.last.count) return;
    const bump = this.last.count >= 0 && n > this.last.count;
    this.last.count = n;
    this.count.textContent = String(n);
    if (!bump) return;
    this.count.classList.remove('is-bump'); void this.count.offsetWidth; this.count.classList.add('is-bump');
  }

  message(text: string): void {
    if (text === this.last.msg) return;
    this.last.msg = text;
    if (text) this.msg.textContent = text;
    this.msg.classList.toggle('is-off', !text);
  }

  showDone(n: number): void {
    this.leaveBtn.hidden = true;
    this.message('');
    const back = glassButton('Back to the harbor', this.hooks.onDone, { variant: 'primary', class: 'hb-main' });
    this.setCard(n >= ADE_MAX_GLASSES ? `All ${n} glasses full` : n ? `${glasses(n)} on ice` : 'Not a glassful yet',
      n ? [h('p', { class: 'hb-lead' }, `Tonight's guests tip $${ADE_TIP.min} to $${ADE_TIP.max} a glass.`),
        h('p', { class: 'hb-note' }, 'One goes out with each plate you serve.'), back]
        : [h('p', { class: 'hb-lead' }, 'Follow the glowing line for more juice, then pump fast until the peel is flat.'),
          h('p', { class: 'hb-note' }, 'Fresh fruit comes in tomorrow.'), back]);
  }

  private setCard(title: string, body: HTMLElement[]): void {
    this.card?.remove();
    this.card = h('section', { class: 'glass hb-card', role: 'dialog', 'aria-label': title }, h('h2', {}, title), ...body);
    this.layer.append(this.card);
    this.card.querySelector<HTMLButtonElement>('.hb-main')?.focus({ preventScroll: true });
  }

  /** Space on a card presses its button (Enter does so natively). */
  pressFocused(): void { this.card?.querySelector<HTMLButtonElement>('.hb-main')?.click(); }
}
