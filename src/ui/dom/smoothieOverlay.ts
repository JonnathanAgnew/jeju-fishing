// The Food Truck's Smoothie Station up close: pick two fruits, hold Blend and let go on the line. Short of the line you
// keep blending; on it or past it the jug fills for the night. Nothing can fail and there is no clock; the scene drives
// update() while this is open.
import Phaser from 'phaser';
import { SMOOTHIE_STATION } from '../../config/truckData';
import { FRUITS, fruitById, type FruitId } from '../../config/fruitStandData';
import { audio } from '../../systems/AudioManager';
import { blendStep, blendStop } from '../../systems/FoodTruck';
import { fruitIcon } from '../fruit/fruitArt';
import { BLENDER_H, BLENDER_W, drawBlender } from '../truck/smoothieArt';
import { device, rumble, type ActionEvent } from '../actions';
import { prompt, swap } from './prompts';
import { sheetFoot } from './sheetFoot';
import { glassButton, h, mountSceneUi } from './UiOverlay';
import './smoothieOverlay.css';

export interface SmoothieHooks {
  /** The first fruit was picked: it becomes the default for the next night. */
  picked(first: FruitId): void;
  /** Let go on or past the line: the jug is full of these two. */
  blended(first: FruitId, second: FruitId, stop: 'perfect' | 'over'): void;
  closed(): void;
}

/** Fruits in a row, as in smoothieOverlay.css. */
const COLUMNS = 5;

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
  /** The fruit last highlighted, for when the focus was somewhere else. */
  private at = 0;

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
    this.blendBtn = glassButton([h('span', {}, 'Hold to blend'), prompt('truck.smoothie/blend')], () => undefined, { variant: 'primary', class: 'sm-blend', ariaLabel: 'Blend' });
    this.blendBtn.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return;
      e.preventDefault();
      this.blendBtn.setPointerCapture(e.pointerId);
      this.start();
    });
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) this.blendBtn.addEventListener(type, () => this.stop());
    this.doneBtn = glassButton(swap(['Done'], ['Done', prompt('truck.smoothie/fruit', { key: '' })]), () => this.close(), { variant: 'primary', class: 'sm-done' });
    this.doneBtn.hidden = true;
    this.layer.append(h('div', { class: 'sm-scrim' }), h('div', { class: 'glass sm-sheet', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Smoothie station', tabindex: '-1' },
      h('h2', { class: 'sm-title' }, 'Smoothie station'),
      h('div', { class: 'sm-body' },
        h('div', { class: 'sm-blender' }, cv, this.picked),
        h('div', { class: 'sm-side' }, grid, this.hint)),
      sheetFoot(glassButton(['Back to the truck', prompt('truck.smoothie/back')], () => this.close(), { class: 'sm-close', ariaLabel: 'Back to the truck' }), h('div', { class: 'sm-actions' }, this.blendBtn, this.doneBtn)),
      this.banner));
  }

  get open(): boolean { return this.shown; }

  show(): void {
    this.shown = true;
    this.picks = [];
    this.level = 0;
    this.holding = false;
    this.result = null;
    this.at = 0;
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

  /** The station's controls while it is open. */
  act(e: ActionEvent): void {
    if (e.id === 'blend') { if (e.down) this.start(); else this.stop(); return; }
    if (!e.down) return;
    if (e.id === 'back') this.close();
    else if (e.id === 'fruit') this.choose(e);
    else if (e.id === 'fruitPrev') this.walk(-1, 0);
    else if (e.id === 'fruitNext') this.walk(1, 0);
    else if (e.id === 'fruitUp') this.walk(0, -1);
    else if (e.id === 'fruitDown') this.walk(0, 1);
  }

  /** The highlight is the browser's own focus, so Tab, the arrows and the D-pad all move the same one. */
  private focused(): number { return this.tiles.findIndex((b) => b === document.activeElement); }

  private walk(dx: number, dy: number): void {
    if (this.level > 0 || this.result) return;
    const n = this.tiles.length, at = this.focused();
    this.at = at < 0 ? this.at : dy ? (at + dy * COLUMNS + n) % n : (at + dx + n) % n;
    this.tiles[this.at].focus({ preventScroll: true });
  }

  private choose(e: ActionEvent): void {
    if (this.result) { e.prevent(); this.close(); return; }
    // Enter already clicks the focused button by itself.
    if (e.device === 'pad') this.tiles[this.focused()]?.click();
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
    const fruit = () => prompt('truck.smoothie/fruit', { key: '', read: true }), blend = () => prompt('truck.smoothie/blend', { key: '', read: true });
    if (this.result) this.hint.replaceChildren();
    else if (this.picks.length < SMOOTHIE_STATION.fruits) {
      const want = `Pick ${SMOOTHIE_STATION.fruits - this.picks.length === 2 ? 'two fruits' : 'one more fruit'}`;
      this.hint.replaceChildren(swap([want], [`${want} with `, fruit()]));
    }
    else if (!this.level) this.hint.replaceChildren(swap(['Hold Blend and let go on the line'], ['Hold ', blend(), ' and let go on the line']));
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
    if (stop === 'perfect') { audio.perfect(); rumble('perfect'); } else audio.pour(1);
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
    // A pad has no pointer, so one fruit is always highlighted while there is one to pick.
    if (device.now === 'pad' && !this.level && !this.holding && !this.result && this.focused() < 0) this.walk(0, 0);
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
