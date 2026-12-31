// The derby's glass selector: a thick tube that fills with tangerine for the power, and a curved tube with a glass
// bead for the angle, on one frosted panel. It shows what the scene tells it and decides nothing.
import { CAST } from '../../config/derbyData';
import { sayIn, type Words } from '../dom/pierPad';
import { h } from '../dom/UiOverlay';

const NS = 'http://www.w3.org/2000/svg';
export const svg = (tag: string, attrs: Record<string, string | number>, ...kids: (Element | string)[]): SVGElement => {
  const e = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, String(v));
  e.append(...kids);
  return e;
};

/** 'ready' and 'power' light the tube, 'arc' lights the dial, 'off' rests both. */
export type MeterStep = 'ready' | 'power' | 'arc' | 'off';

// The dial, in its own units: the needle's pivot, the radius of the tube's middle and the tube's width. It opens the
// casting angles out to a full quarter turn, so a degree is wide enough to aim at.
const PIVOT = { x: 34, y: 70 }, RADIUS = 56, BORE = 18, LOW = 3, HIGH = 95;
const turn = (deg: number) => LOW + ((deg - CAST.arcMin) / (CAST.arcMax - CAST.arcMin)) * (HIGH - LOW);
const MIDDLE = turn((CAST.arcMin + CAST.arcMax) / 2);
/** A point on the dial, by its own angle. */
const spot = (deg: number, r = RADIUS) => { const a = (deg * Math.PI) / 180; return { x: PIVOT.x + Math.cos(a) * r, y: PIVOT.y - Math.sin(a) * r }; };
const p2 = (deg: number, r?: number) => { const p = spot(deg, r); return `${p.x.toFixed(2)} ${p.y.toFixed(2)}`; };
const sweep = (a: number, b: number, r = RADIUS) => `M${p2(a, r)} A${r} ${r} 0 0 0 ${p2(b, r)}`;

const TAU = Math.PI * 2;
/** Gap between the tube's glass and the ends of the scale, as a share of the tube's height. The CSS places the tick by it. */
const INSET = 0.3;

export class GlassSelector {
  readonly el: HTMLElement;
  private msg = h('p', { class: 'cd-msg', 'aria-live': 'polite' });
  private tube = h('canvas', {});
  private tick = h('span', { class: 'cd-calm' }, h('i'), h('em', {}, 'no wind'));
  private juice: SVGElement;
  private needle: SVGElement;
  private bead: SVGElement;
  private fill = 0;
  private active: MeterStep | '' = '';
  private said = '';
  // The liquid's free surface: how far it leans, how fast that changes, and how choppy it is.
  private lean = 0;
  private swing = 0;
  private chop = 0;
  private was = 0;
  private bubbles = Array.from({ length: 9 }, (_, i) => ({ u: (i * 0.37) % 1, v: (i * 0.61) % 1, r: 0.045 + (i % 3) * 0.022 }));

  constructor(private still: boolean) {
    this.juice = svg('path', { d: sweep(LOW, HIGH), class: 'cd-juice', pathLength: 1 });
    this.needle = svg('path', { d: `M0 -1.7 L${RADIUS - BORE / 2 - 3} -0.6 V0.6 L0 1.7Z`, class: 'cd-rod' });
    this.bead = svg('g', { class: 'cd-bead' },
      svg('circle', { r: BORE * 0.62, class: 'is-glass' }), svg('circle', { r: BORE * 0.25, class: 'is-core' }),
      svg('ellipse', { cx: -BORE * 0.17, cy: -BORE * 0.27, rx: BORE * 0.24, ry: BORE * 0.13, class: 'is-glint' }));
    const stop = (offset: number, color: string, o = 1) => svg('stop', { offset, 'stop-color': color, 'stop-opacity': o });
    const dial = svg('svg', { viewBox: '-2 0 104 84', class: 'cd-arcdial', role: 'img', 'aria-label': 'Angle, from flat to high' },
      svg('defs', {},
        svg('linearGradient', { id: 'cd-juice', gradientUnits: 'userSpaceOnUse', x1: spot(LOW).x, y1: spot(LOW).y, x2: spot(HIGH).x, y2: spot(HIGH).y }, stop(0, '#ffe07a'), stop(0.5, '#ff9e2c'), stop(1, '#ee4f38')),
        svg('radialGradient', { id: 'cd-bead', cx: 0.5, cy: 0.72, r: 0.72 }, stop(0, '#ffffff', 0.85), stop(0.5, '#d6fbff', 0.32), stop(0.86, '#eafdff', 0.55), stop(1, '#ffffff', 0.95))),
      svg('path', { d: sweep(LOW, HIGH), class: 'cd-bore is-rim', 'stroke-width': BORE + 3 }),
      svg('path', { d: sweep(LOW, HIGH), class: 'cd-bore', 'stroke-width': BORE }),
      svg('path', { d: sweep(LOW, turn(CAST.skipBelow)), class: 'cd-zone is-flat', 'stroke-width': BORE - 3 }),
      this.juice,
      svg('path', { d: sweep(LOW, HIGH, RADIUS - BORE * 0.3), class: 'cd-lip' }),
      svg('path', { d: sweep(LOW, HIGH, RADIUS + BORE * 0.27), class: 'cd-shine' }),
      svg('path', { d: `M${p2(MIDDLE, RADIUS - BORE / 2)} L${p2(MIDDLE, RADIUS + BORE / 2 + 4)}`, class: 'cd-mid' }),
      this.needle, svg('circle', { cx: PIVOT.x, cy: PIVOT.y, r: 4.4, class: 'cd-hub' }), this.bead,
      svg('text', { x: 80, y: 83, 'text-anchor': 'end' }, 'Low skips'),
      svg('text', { x: 16, y: 13, 'text-anchor': 'end' }, 'High'),
      svg('text', { x: 16, y: 24, 'text-anchor': 'end' }, 'drifts'),
      svg('text', { x: 26, y: 74, 'text-anchor': 'end', class: 'is-name' }, 'Angle'));
    this.el = h('div', { class: 'glass cd-meter' },
      h('div', { class: 'cd-power' }, this.msg,
        h('div', { class: 'cd-tube' }, this.tube, this.tick),
        h('span', { class: 'cd-label' }, 'Power')),
      h('div', { class: 'cd-arc' }, dial));
    this.el.style.setProperty('--inset', String(INSET));
    this.arc(0);
  }

  step(s: MeterStep): void {
    if (s === this.active) return;
    if (this.active === 'power') { this.swing -= 5; this.chop = 1; } // the pump stops and the liquid runs on
    this.active = s;
    this.el.dataset.step = s;
    if (s === 'ready') { this.power(0); this.arc(0); }
  }
  power(fill: number): void { this.fill = fill; }
  /** Where the bar should stop with no wind at a middle angle. */
  calm(fill: number): void { this.tick.style.setProperty('--at', fill.toFixed(4)); }
  arc(u: number): void {
    const deg = LOW + (HIGH - LOW) * u, p = spot(deg);
    this.juice.setAttribute('stroke-dasharray', `${u.toFixed(4)} 2`);
    this.needle.setAttribute('transform', `translate(${PIVOT.x} ${PIVOT.y}) rotate(${-deg})`);
    this.bead.setAttribute('transform', `translate(${p.x.toFixed(2)} ${p.y.toFixed(2)})`);
  }
  message(text: string, tone: 'hint' | 'good' | 'warn', pad?: Words): void {
    if (text === this.said) return;
    this.said = text;
    sayIn(this.msg, text || '\u00a0', pad);
    this.msg.dataset.tone = tone;
  }

  update(t: number, dt: number): void {
    // The surface is a damped spring, pushed by how fast the tube fills or drains.
    const flow = dt > 0 ? (this.fill - this.was) / dt : 0;
    this.was = this.fill;
    const step = Math.min(dt, 0.03);
    this.swing += (Math.max(-2, Math.min(2, flow)) * 14 - this.lean * 150 - this.swing * 5) * step;
    this.lean += this.swing * step;
    this.chop += ((this.active === 'power' ? 0.7 : 0.12) - this.chop) * Math.min(1, dt * 2.2);
    this.paint(this.still ? 0 : t);
  }

  private paint(t: number): void {
    const cv = this.tube, dpr = window.devicePixelRatio || 1, W = Math.round(cv.clientWidth * dpr), H = Math.round(cv.clientHeight * dpr);
    if (!W || !H) return;
    if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
    const c = cv.getContext('2d')!, r = H / 2, inset = H * INSET, front = inset + this.fill * (W - inset * 2);
    const shade = (y0: number, y1: number, stops: [number, string][]) => { const g = c.createLinearGradient(0, y0, 0, y1); stops.forEach(([o, s]) => g.addColorStop(o, s)); return g; };
    c.clearRect(0, 0, W, H);
    c.save();
    c.beginPath(); c.roundRect(0, 0, W, H, r); c.clip();
    c.fillStyle = shade(0, H, [[0, 'rgba(1, 16, 28, 0.78)'], [0.45, 'rgba(5, 42, 62, 0.62)'], [1, 'rgba(44, 122, 142, 0.5)']]);
    c.fillRect(0, 0, W, H);

    if (this.fill > 0.004) {
      const lean = this.still ? 0 : Math.max(-0.5, Math.min(0.5, this.lean)), chop = this.still ? 0 : this.chop;
      // The surface leans, bulges in the middle and carries ripples; `late` draws the far side of it a beat behind.
      const edge = (y: number, late: number) => {
        const v = y / H - 0.5;
        return front + H * (lean * v * 1.8 + (0.25 - v * v) * 0.62 - 0.1 + chop * (Math.sin(v * 7 + t * 9 - late) * 0.055 + Math.sin(v * 13 - t * 13 + late * 2) * 0.03));
      };
      const body = (late: number, back: number) => {
        c.beginPath(); c.moveTo(0, 0);
        for (let i = 0; i <= 20; i++) c.lineTo(edge((i / 20) * H, late) - back, (i / 20) * H);
        c.lineTo(0, H); c.closePath();
      };
      const hue = c.createLinearGradient(0, 0, W, 0);
      ([[0, '#ffc93c'], [0.4, '#ff9a1f'], [0.72, '#f9661f'], [1, '#e2331f']] as const).forEach(([o, s]) => hue.addColorStop(o, s));
      // The liquid's glow, spilling into the empty glass ahead of it.
      const spill = c.createLinearGradient(front, 0, front + H * 1.6, 0);
      spill.addColorStop(0, 'rgba(255, 170, 60, 0.42)'); spill.addColorStop(1, 'rgba(255, 170, 60, 0)');
      c.fillStyle = spill; c.fillRect(front - H * 0.3, 0, H * 1.9, H);
      c.globalAlpha = 0.5; c.fillStyle = hue; body(1.6, -H * 0.1); c.fill(); // the far side of the surface
      c.globalAlpha = 1; body(0, 0); c.fill();
      c.save(); c.clip();
      c.fillStyle = shade(0, H, [[0, 'rgba(150, 30, 0, 0.5)'], [0.36, 'rgba(255, 120, 0, 0.12)'], [0.66, 'rgba(255, 246, 180, 0.3)'], [0.86, 'rgba(255, 240, 170, 0.12)'], [1, 'rgba(130, 24, 0, 0.45)']]);
      c.fillRect(0, 0, W, H);
      // Light wandering through the liquid.
      c.lineCap = 'round';
      for (let k = 0; k < 3; k++) {
        c.strokeStyle = `rgba(255, 252, 214, ${0.3 - k * 0.07})`; c.lineWidth = H * (0.055 - k * 0.012); c.beginPath();
        for (let x = 0; x <= front; x += H * 0.12) c.lineTo(x, H * (0.6 + k * 0.11) + Math.sin(x / H * (1.5 + k * 0.6) + t * (1.4 - k * 2.1) + k) * H * 0.065);
        c.stroke();
      }
      for (const b of this.bubbles) {
        const rise = (b.v + t * (0.16 + b.r * 2)) % 1, x = b.u * front + Math.sin(t * 2 + b.u * 9) * H * 0.06, y = H * (0.92 - rise * 0.74), a = Math.sin(rise * Math.PI);
        c.strokeStyle = `rgba(255, 255, 240, ${0.75 * a})`; c.lineWidth = Math.max(1, H * 0.022); c.beginPath(); c.arc(x, y, H * b.r, 0, TAU); c.stroke();
      }
      c.restore();
      c.strokeStyle = 'rgba(255, 253, 226, 0.95)'; c.lineWidth = Math.max(1.4, H * 0.055); c.beginPath();
      for (let i = 0; i <= 20; i++) c.lineTo(edge((i / 20) * H, 0), (i / 20) * H);
      c.stroke();
    }

    // The glass itself: a long window reflection on top, light pooled along the bottom, and thick round ends.
    c.fillStyle = shade(H * 0.09, H * 0.44, [[0, 'rgba(255, 255, 255, 0.62)'], [0.4, 'rgba(255, 255, 255, 0.16)'], [1, 'rgba(255, 255, 255, 0.02)']]);
    c.beginPath(); c.roundRect(r * 0.55, H * 0.09, W - r * 1.1, H * 0.33, H * 0.17); c.fill();
    c.strokeStyle = shade(0, H, [[0, 'rgba(0, 12, 22, 0.55)'], [0.5, 'rgba(180, 240, 248, 0.12)'], [1, 'rgba(214, 252, 255, 0.75)']]);
    c.lineWidth = H * 0.09; c.beginPath(); c.roundRect(H * 0.03, H * 0.03, W - H * 0.06, H * 0.94, r); c.stroke();
    c.lineCap = 'round'; c.strokeStyle = 'rgba(255, 255, 255, 0.6)'; c.lineWidth = H * 0.05;
    c.beginPath(); c.arc(W - r, r, r * 0.72, -0.15, 0.95); c.stroke();
    c.beginPath(); c.arc(r, r, r * 0.72, Math.PI * 0.86, Math.PI * 1.2); c.stroke();
    c.restore();
  }
}
