// The Food Truck's Smoothie Station up close: pick two fruits, hold Blend and let go on the line. Short of the line you
// keep blending; on it or past it the jug fills for the night. Nothing can fail and there is no clock; the scene holds
// the oven still while this is open and drives update().
import Phaser from 'phaser';
import { SMOOTHIE_STATION } from '../../config/truckData';
import { FRUITS, fruitById, type FruitId } from '../../config/fruitStandData';
import { audio } from '../../systems/AudioManager';
import { blendStep, blendStop } from '../../systems/FoodTruck';
import { fruitIcon } from '../fruit/fruitArt';
import { BLENDER_H, BLENDER_W, drawBlender } from '../truck/smoothieArt';
import { glassButton, h, mountSceneUi } from './UiOverlay';
import './smoothieOverlay.css';

export interface SmoothieHooks {
  /** The first fruit was picked: it becomes the default for the next night. */
  picked(first: FruitId): void;
  /** Let go on or past the line: the jug is full of these two. */
  blended(first: FruitId, second: FruitId, stop: 'perfect' | 'over'): void;
  closed(): void;
}

export class SmoothieOverlay {
  private layer: HTMLElement;
  private ctx: CanvasRenderingContext2D;
  private tiles: HTMLButtonElement[] = [];
  private picked: HTMLElement;
  private hint: HTMLElement;
  private banner: HTMLElement;
  private blendBtn: HTMLButtonElement;
  private doneBtn: HTMLButtonElement;
  private shown = false;
  private picks: FruitId[] = [];
  private level = 0;
  private holding = false;
  private result: 'perfect' | 'over' | null = null;
  private t = 0;

  constructor(scene: Phaser.Scene, private hooks: SmoothieHooks) {
    this.layer = mountSceneUi(scene, 'ember', 'smoothie-ui');
    const cv = h('canvas', { class: 'sm-blender__art', width: String(BLENDER_W), height: String(BLENDER_H), 'aria-hidden': 'true' });
    this.ctx = cv.getContext('2d')!;
    this.ctx.imageSmoothingEnabled = false;
    const grid = h('div', { class: 'sm-fruits', role: 'group', 'aria-label': 'Fruit' });
    for (const f of FRUITS) {
      const b = h('button', { type: 'button', class: 'sm-fruit', 'aria-pressed': 'false', 'aria-label': f.name },
        h('img', { src: fruitIcon(f.id).toDataURL(), alt: '', draggable: 'false' }), h('span', {}, f.name));
      b.addEventListener('click', (e) => { if (e.detail > 0) b.blur(); this.pick(f.id); });
      this.tiles.push(b);
      grid.append(b);
    }
    this.picked = h('p', { class: 'sm-picked' });
    this.hint = h('p', { class: 'sm-hint', 'aria-live': 'polite' });
    this.banner = h('p', { class: 'sm-banner', role: 'status' });
    this.blendBtn = glassButton([h('span', {}, 'Hold to blend'), h('kbd', { 'aria-hidden': 'true' }, 'Space')], () => undefined, { variant: 'primary', class: 'sm-blend', ariaLabel: 'Blend' });
    this.blendBtn.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return;
      e.preventDefault();
      this.blendBtn.setPointerCapture(e.pointerId);
      this.start();
    });
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) this.blendBtn.addEventListener(type, () => this.stop());
    this.doneBtn = glassButton('Done', () => this.close(), { variant: 'primary', class: 'sm-done' });
    this.doneBtn.hidden = true;
    this.layer.append(h('div', { class: 'sm-scrim' }), h('div', { class: 'glass sm-sheet', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Smoothie station', tabindex: '-1' },
      h('div', { class: 'sm-head' },
        h('h2', { class: 'sm-title' }, 'Smoothie station'),
        glassButton(['Back to the truck', h('kbd', { 'aria-hidden': 'true' }, 'Esc')], () => this.close(), { class: 'sm-close', ariaLabel: 'Back to the truck' })),
      h('div', { class: 'sm-body' },
        h('div', { class: 'sm-blender' }, cv, this.picked),
        h('div', { class: 'sm-side' }, grid, this.hint, h('div', { class: 'sm-actions' }, this.blendBtn, this.doneBtn))),
      this.banner));
  }

  get open(): boolean { return this.shown; }

  show(): void {
    this.shown = true;
    this.picks = [];
    this.level = 0;
    this.holding = false;
    this.result = null;
    this.banner.classList.remove('is-on');
    this.banner.replaceChildren();
    this.blendBtn.hidden = false;
    this.doneBtn.hidden = true;
    this.refresh();
    this.draw();
    this.layer.classList.add('is-open');
    this.layer.querySelector<HTMLElement>('.sm-sheet')!.focus({ preventScroll: true });
    audio.click();
  }

  close(): void {
    if (!this.shown) return;
    this.holding = false;
    this.shown = false;
    this.layer.classList.remove('is-open');
    if (this.layer.contains(document.activeElement)) (document.activeElement as HTMLElement).blur();
    this.hooks.closed();
  }

  /** Keys while the station is open: Space held blends, Esc, P or S goes back to the truck. */
  key(code: string, down: boolean): void {
    if (code === 'Space') { if (down) this.start(); else this.stop(); return; }
    if (!down) return;
    if (code === 'Escape' || code === 'KeyP' || code === 'KeyS') this.close();
    else if (code === 'Enter' && this.result) this.close();
  }

  private pick(id: FruitId): void {
    if (this.level > 0 || this.result) return;
    const at = this.picks.indexOf(id);
    if (at >= 0) this.picks.splice(at, 1);
    else if (this.picks.length < SMOOTHIE_STATION.fruits) this.picks.push(id);
    else this.picks[SMOOTHIE_STATION.fruits - 1] = id;
    if (this.picks.length) this.hooks.picked(this.picks[0]);
    audio.click();
    this.refresh();
    this.draw();
  }

  private refresh(): void {
    const locked = this.holding || this.level > 0 || !!this.result;
    this.tiles.forEach((b, i) => { b.setAttribute('aria-pressed', String(this.picks.includes(FRUITS[i].id))); b.disabled = locked && !this.picks.includes(FRUITS[i].id); });
    this.picked.textContent = this.picks.length ? this.picks.map((id) => fruitById(id).name).join(' and ') : 'Pick two fruits';
    this.blendBtn.disabled = this.picks.length < SMOOTHIE_STATION.fruits;
    if (this.result) this.hint.textContent = '';
    else if (this.picks.length < SMOOTHIE_STATION.fruits) this.hint.textContent = `Pick ${SMOOTHIE_STATION.fruits - this.picks.length === 2 ? 'two fruits' : 'one more fruit'}`;
    else if (!this.level) this.hint.textContent = 'Hold Blend and let go on the line';
  }

  private start(): void {
    if (!this.shown || this.result || this.holding || this.picks.length < SMOOTHIE_STATION.fruits) return;
    this.holding = true;
    audio.whoosh(0.5);
    this.refresh();
  }

  private stop(): void {
    if (!this.holding) return;
    this.holding = false;
    const stop = blendStop(this.level);
    if (stop === 'short') {
      this.refresh();
      this.hint.textContent = 'Not yet. Keep blending up to the line.';
      audio.click();
      return;
    }
    this.result = stop;
    this.hooks.blended(this.picks[0], this.picks[1], stop);
    if (stop === 'perfect') audio.perfect(); else audio.pour(1);
    audio.clink();
    this.banner.replaceChildren(h('b', {}, stop === 'perfect' ? 'Right on the line' : 'Jug full'),
      h('span', {}, `Every paid plate goes out with a smoothie and a $${SMOOTHIE_STATION.tip.min} to $${SMOOTHIE_STATION.tip.max} tip`));
    this.banner.classList.add('is-on');
    this.blendBtn.hidden = true;
    this.doneBtn.hidden = false;
    this.doneBtn.focus({ preventScroll: true });
    this.refresh();
    this.draw();
  }

  update(dt: number): void {
    if (!this.shown) return;
    this.t += dt;
    if (this.holding) {
      this.level = blendStep(this.level, dt);
      if (this.level >= 1) this.stop();
    }
    this.draw();
  }

  private draw(): void {
    drawBlender(this.ctx, { fruits: this.picks, level: this.level, running: this.holding, t: this.t, done: !!this.result });
  }
}
