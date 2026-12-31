// Framing the shot: the frozen moment on a Polaroid card, with its looks on the left, the camera's controls on the right and the way out at the bottom left.
import { CLICK_SLOP, LOOKS, NUDGE, PICTURE, STICK_PAN, STICK_SWING, SWING_MAX, SWING_STEP, ZOOMS, type Look } from '../../config/photoData';
import { clampSwing, FULL_FRAME, moveFrame, zoomFrame, type Frame } from '../../systems/PhotoFrame';
import { padStick, type ActionEvent } from '../actions';
import { padBadge } from '../dom/padHints';
import { prompt, swap } from '../dom/prompts';
import { sheetFoot } from '../dom/sheetFoot';
import { glassButton, h } from '../dom/UiOverlay';
import { makeCanvas, type Still } from './picture';
import { polaroid } from './polaroid';

const ARROWS: Record<string, [number, number]> = { left: [-1, 0], right: [1, 0], up: [0, -1], down: [0, 1] };

/** What was picked last, kept from one photo to the next. */
export interface Aim { frame: Frame; look: Look; swing: number }
export const freshAim = (): Aim => ({ frame: FULL_FRAME, look: LOOKS[0], swing: 0 });

export class Viewfinder {
  readonly el: HTMLElement;
  private readonly view = makeCanvas(PICTURE.w, PICTURE.h);
  private readonly thumbs = LOOKS.map(() => makeCanvas(96, 54));
  private readonly looks: HTMLButtonElement[];
  private readonly zoomText = h('output', { class: 'ph-zoom__at', 'aria-live': 'polite' });
  private readonly less: HTMLButtonElement;
  private readonly more: HTMLButtonElement;
  private readonly dial = h('input', { type: 'range', class: 'ph-swing__dial', min: String(-SWING_MAX), max: String(SWING_MAX), step: String(SWING_STEP), 'aria-label': 'Camera swing' });
  private asked = 0;
  private swungTo: number;
  private sticks = 0;
  /** Part pixels the stick has moved so far; the frame itself sits on whole ones. */
  private rest = { x: 0, y: 0 };

  constructor(private readonly still: Still, private readonly aim: Aim, words: string, private readonly on: { take(picture: HTMLCanvasElement): void; leave(): void }) {
    this.swungTo = aim.swing;
    this.looks = LOOKS.map((l, i) => glassButton([this.thumbs[i], h('span', {}, l.name)], () => this.wear(i), { class: 'ph-look', ariaLabel: `${l.name} look (key ${i + 1})` }));
    this.less = glassButton(['−', padBadge('photo.frame/zoomOut')], () => this.zoom(-1), { variant: 'icon', ariaLabel: 'Zoom out' });
    this.more = glassButton(['+', padBadge('photo.frame/zoomIn')], () => this.zoom(1), { variant: 'icon', ariaLabel: 'Zoom in' });
    this.dial.addEventListener('input', () => this.swing(Number(this.dial.value)));
    this.dial.addEventListener('pointerup', () => this.dial.blur());
    this.view.className = 'ph-view ui-interactive';
    this.aiming();
    const shutter = glassButton([h('span', { class: 'ph-shutter__cap', 'aria-hidden': 'true' }), padBadge('photo.frame/take')], () => this.take(), { variant: 'icon', class: 'ph-shutter', ariaLabel: 'Take the photo (Space)' });
    this.el = h('div', { class: 'ph-body' },
      h('div', { class: 'glass ph-side ph-looks', role: 'group', 'aria-label': 'Look' }, ...this.looks, padBadge('photo.frame/lookPrev'), padBadge('photo.frame/lookNext', 'pad-badge--right')),
      h('div', { class: 'ph-desk' }, polaroid(this.view, h('figcaption', {}, words))),
      h('div', { class: 'glass ph-side ph-camera' },
        h('div', { class: 'ph-zoom', role: 'group', 'aria-label': 'Zoom' }, this.less, this.zoomText, this.more),
        still.in3d && h('label', { class: 'ph-swing' }, h('span', {}, 'Swing'), this.dial, padBadge('photo.frame/swing')),
        shutter),
      sheetFoot(glassButton(['Leave', padBadge('photo.frame/back', 'pad-badge--right')], on.leave, { ariaLabel: 'Leave' }), null, h('p', { class: 'ph-foot' }, swap(
        [`Drag to move the frame and scroll to zoom. ${still.in3d ? 'Q and E swing the camera. ' : ''}Space takes the photo.`],
        [prompt('photo.frame/stick', { key: '' }), 'moves the frame.', prompt('photo.frame/take', { key: '' }), 'takes the photo.']))));
    this.show();
    this.follow(performance.now());
  }

  /** Drag to move, click to take, wheel to zoom. */
  private aiming(): void {
    const { view } = this;
    let from: { x: number; y: number; far: boolean; frame: Frame } | null = null;
    const at = (e: PointerEvent | WheelEvent) => { const r = view.getBoundingClientRect(); return { u: (e.clientX - r.left) / r.width, v: (e.clientY - r.top) / r.height, k: PICTURE.w / r.width }; };
    view.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return;
      view.setPointerCapture(e.pointerId);
      from = { x: e.clientX, y: e.clientY, far: false, frame: this.aim.frame };
    });
    view.addEventListener('pointermove', (e) => {
      if (!from) return;
      const dx = e.clientX - from.x, dy = e.clientY - from.y, { k } = at(e);
      from.far ||= Math.hypot(dx, dy) >= CLICK_SLOP;
      if (from.far) { this.aim.frame = moveFrame(from.frame, -dx * k, -dy * k); this.show(); }
    });
    view.addEventListener('pointerup', () => { const click = from && !from.far; from = null; if (click) this.take(); });
    view.addEventListener('pointercancel', () => { from = null; });
    view.addEventListener('wheel', (e) => { e.preventDefault(); const { u, v } = at(e); this.zoom(-Math.sign(e.deltaY), u, v); }, { passive: false });
  }

  act(e: ActionEvent): void {
    const arrow = ARROWS[e.id], { swing } = this.aim, at = document.activeElement;
    if (arrow) {
      if (at === this.dial && e.device === 'keys') return;
      e.prevent();
      this.move(arrow[0] * NUDGE, arrow[1] * NUDGE);
    } else if (e.id === 'zoomIn') this.zoom(1);
    else if (e.id === 'zoomOut') this.zoom(-1);
    else if (e.id === 'swingLeft') this.swing(swing - SWING_STEP);
    else if (e.id === 'swingRight') this.swing(swing + SWING_STEP);
    else if (e.id === 'look') this.wear(e.index);
    else if (e.id === 'lookPrev' || e.id === 'lookNext') this.wear((LOOKS.indexOf(this.aim.look) + (e.id === 'lookNext' ? 1 : LOOKS.length - 1)) % LOOKS.length);
    else if (e.id === 'take') {
      // Space belongs to the button the Tab key is on.
      if (e.device === 'keys' && at instanceof HTMLButtonElement && this.el.contains(at)) at.click(); else this.take();
    }
  }

  /** The gamepad's sticks, read every frame on the page's own clock because the game's is stopped. */
  private follow(was: number): void {
    this.sticks = requestAnimationFrame((now) => {
      const dt = Math.max(0, Math.min(now - was, 100)) / 1000, l = padStick(null, 'L'), r = padStick(null, 'R');
      if (l.x || l.y) {
        const { rest } = this, { zoom } = this.aim.frame;
        rest.x += l.x * STICK_PAN * dt; rest.y += l.y * STICK_PAN * dt;
        const x = Math.trunc(rest.x / zoom) * zoom, y = Math.trunc(rest.y / zoom) * zoom;
        rest.x -= x; rest.y -= y;
        if (x || y) this.move(x, y);
      }
      if (r.x) this.swing(this.aim.swing + r.x * STICK_SWING * dt);
      this.follow(now);
    });
  }

  private move(dx: number, dy: number): void { this.aim.frame = moveFrame(this.aim.frame, dx, dy); this.show(); }
  private wear(i: number): void { this.aim.look = LOOKS[i]; this.show(); }
  private zoom(steps: number, u?: number, v?: number): void { this.aim.frame = zoomFrame(this.aim.frame, steps, u, v); this.show(); }
  private swing(degrees: number): void { if (!this.still.in3d) return; this.aim.swing = clampSwing(degrees); this.show(); }

  private take(): void {
    this.paint();
    const picture = makeCanvas(PICTURE.w, PICTURE.h);
    picture.getContext('2d')!.drawImage(this.view, 0, 0);
    this.on.take(picture);
  }

  /** Redraw before the next frame, however many times the frame moved in this one. */
  private show(): void {
    if (!this.asked) this.asked = requestAnimationFrame(() => this.paint());
  }
  private paint(): void {
    cancelAnimationFrame(this.asked); this.asked = 0;
    const { frame, look, swing } = this.aim;
    if (swing !== this.swungTo) { this.swungTo = swing; this.still.swing(swing); }
    this.still.draw(this.view, frame, look);
    this.thumbs.forEach((t, i) => this.still.draw(t, frame, LOOKS[i]));
    this.looks.forEach((b, i) => b.setAttribute('aria-pressed', String(LOOKS[i] === look)));
    this.zoomText.textContent = `${frame.zoom}x`;
    this.less.disabled = frame.zoom === ZOOMS[0]; this.more.disabled = frame.zoom === ZOOMS[ZOOMS.length - 1];
    this.dial.value = String(swing);
    this.view.classList.toggle('is-loose', frame.zoom > 1);
  }

  stop(): void { cancelAnimationFrame(this.asked); cancelAnimationFrame(this.sticks); }
}
