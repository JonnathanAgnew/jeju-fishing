// The Full Bar up close: hold Pour to each line, shake or stir, then the garnish. Every rule is DrinkMix's and the scene
// runs its clock, so this only passes on presses and shows what changed. Nothing here is timed against the player.
import Phaser from 'phaser';
import { BAR_GARNISHES, MIX_METHODS, type BarGarnish, type MixMethod } from '../../config/barData';
import { drinkName, type DrinkMix, type DrinkStep } from '../../systems/Bar';
import { state } from '../../state/GameState';
import { countToward } from '../../systems/Trophies';
import { audio } from '../../systems/AudioManager';
import { BAR_ART, GLASS_AT, garnishIcon, paintGlass } from '../sushi/barArt';
import { device, type ActionEvent } from '../actions';
import { prompt, swap } from './prompts';
import { sheetFoot } from './sheetFoot';
import { glassButton, h, mountSceneUi } from './UiOverlay';
import './barOverlay.css';

export interface BarHandlers {
  /** The overlay closed, with the drink finished or not (it stays as it is). */
  closed(): void;
}

/** An art pixel is about this many canvas px, rounded to whole screen pixels so the art stays even. */
const ART_SCALE = 3;
const CANVAS_W = 960;
/** Seconds: a finished pour settling on its line, the bottle tipping, the garnish landing. */
const SETTLE = 0.25, TIP = 0.12, DROP = 0.28;
/** Seconds between the pour's and the spoon's sounds. */
const POUR_SOUND = 0.24, STIR_SOUND = 0.3;

const scoreWord = (score: number): { text: string; grade: string } =>
  (score >= 1 ? { text: 'On the line', grade: 'good' } : score >= 0.5 ? { text: 'Close', grade: 'near' } : { text: 'Off the line', grade: 'off' });
const DOING: Record<MixMethod, string> = { Shake: 'Shaking', Stir: 'Stirring' };
const DONE: Record<MixMethod, string> = { Shake: 'shaken', Stir: 'stirred' };
const isMine = (el: Element | null, layer: HTMLElement): el is HTMLButtonElement => el instanceof HTMLButtonElement && layer.contains(el) && !el.disabled;

export class BarOverlay {
  open = false;
  private layer: HTMLElement;
  private sheet: HTMLElement;
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private title = h('h2', { class: 'bar-title' });
  private zero = h('span', { class: 'bar-zero' }, 'Zero-proof');
  private parts = h('ol', { class: 'bar-parts', 'aria-label': 'What goes in' });
  private hint = h('p', { class: 'bar-hint', role: 'status' });
  private pourName = h('b');
  private pourSwatch = h('i', { class: 'bar-swatch', 'aria-hidden': 'true' });
  private pourBtn: HTMLButtonElement;
  private mixRow: HTMLElement;
  private mixBtns: HTMLButtonElement[];
  private tray: HTMLElement;
  private garnishBtns: HTMLButtonElement[];
  private tip = h('b', { class: 'bar-tip' });
  private doneRow: HTMLElement;
  private backBtn: HTMLButtonElement;
  private mix: DrinkMix | null = null;
  private step: DrinkStep = 'pour';
  private scored = 0;
  private wasMixing = false;
  private pointer: number | null = null;
  private t = 0;
  private level = 0;
  private settle = { from: 0, left: 0 };
  private tilt = 0;
  private drop = 1;
  private soundIn = 0;
  private artPx = 0;

  constructor(scene: Phaser.Scene, private on: BarHandlers) {
    this.layer = mountSceneUi(scene, 'ember', 'bar-ui');
    this.canvas = h('canvas', { class: 'bar-art', width: String(BAR_ART.w), height: String(BAR_ART.h), 'aria-hidden': 'true' });
    this.ctx = this.canvas.getContext('2d')!;

    this.pourBtn = glassButton([this.pourSwatch, h('span', { class: 'bar-pour__text' }, this.pourName, h('span', {}, 'Hold to pour')), prompt('sushi.bar/pour')],
      () => undefined, { variant: 'primary', class: 'bar-pour', ariaLabel: 'Pour' });
    this.pourBtn.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 || this.pointer !== null) return;
      e.preventDefault();
      this.pointer = e.pointerId;
      this.pourBtn.setPointerCapture(e.pointerId);
      this.startPour();
    });
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) this.pourBtn.addEventListener(type, (e) => {
      if (e.pointerId !== this.pointer) return;
      this.pointer = null;
      this.stopPour();
    });
    // A long press on a touch screen would open the browser's menu and end the hold.
    this.pourBtn.addEventListener('contextmenu', (e) => e.preventDefault());

    this.mixBtns = MIX_METHODS.map((m) => glassButton([m, prompt(m === 'Shake' ? 'sushi.bar/shake' : 'sushi.bar/stir')], () => this.tryMix(m), { variant: 'primary', class: 'bar-mix' }));
    this.mixRow = h('div', { class: 'bar-mixes' }, ...this.mixBtns);
    this.garnishBtns = BAR_GARNISHES.map((g) => {
      const b = h('button', { type: 'button', class: 'bar-garnish', 'aria-label': g }, h('img', { src: garnishIcon(g).toDataURL(), alt: '', draggable: 'false' }), h('span', {}, g));
      b.addEventListener('click', (e) => { if (e.detail > 0) b.blur(); this.tryGarnish(g); });
      return b;
    });
    this.tray = h('div', { class: 'bar-tray', role: 'group', 'aria-label': 'Garnishes' }, ...this.garnishBtns);
    this.doneRow = h('div', { class: 'bar-done' }, h('p', {}, this.tip, h('span', {}, 'tip')), glassButton(['Done', prompt('sushi.bar/hand')], () => this.close(), { variant: 'primary', class: 'bar-done__btn' }));
    this.backBtn = glassButton(['Back to the counter', prompt('sushi.bar/back')], () => this.close(), { class: 'bar-back', ariaLabel: 'Back to the counter' });

    this.sheet = h('div', { class: 'bar-sheet', role: 'dialog', 'aria-modal': 'true', tabindex: '-1' }, this.canvas,
      h('div', { class: 'bar-head' }, h('div', { class: 'bar-order' }, this.title, this.zero)),
      h('div', { class: 'glass bar-panel' }, this.parts, this.hint, h('div', { class: 'bar-actions' }, this.pourBtn, this.mixRow, this.doneRow), this.tray), sheetFoot(this.backBtn));
    this.layer.append(h('div', { class: 'bar-scrim' }), this.sheet);

    // Losing the window or pausing swallows the release, and a pour never carries on by itself.
    const letGo = () => this.stopPour();
    window.addEventListener('blur', letGo);
    scene.events.on(Phaser.Scenes.Events.PAUSE, letGo);
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      window.removeEventListener('blur', letGo);
      scene.events.off(Phaser.Scenes.Events.PAUSE, letGo);
      this.mix?.stop();
      this.open = false;
    });
  }

  /** Open on a guest's drink. `guest` is their name. */
  show(mix: DrinkMix, guest: string): void {
    this.mix = mix;
    this.open = true;
    this.scored = mix.scores.length;
    this.wasMixing = mix.mixing;
    this.level = mix.level;
    this.settle.left = 0;
    this.tilt = 0;
    this.drop = 1;
    this.pointer = null;
    this.title.textContent = `${guest}'s ${mix.def.name}`;
    this.zero.hidden = !mix.order.zeroProof;
    this.sheet.setAttribute('aria-label', `${guest}'s ${drinkName(mix.order)}`);
    this.refresh();
    this.say(...this.hints());
    this.fitArt();
    this.draw();
    this.layer.classList.add('is-open');
    this.sheet.focus({ preventScroll: true });
    audio.click();
  }

  close(): void {
    if (!this.open) return;
    this.stopPour();
    this.open = false;
    this.layer.classList.remove('is-open');
    if (this.layer.contains(document.activeElement)) (document.activeElement as HTMLElement).blur();
    this.on.closed();
  }

  /** The garnish under the ring, or -1. */
  private get picked(): number { return this.garnishBtns.findIndex((b) => b === document.activeElement); }

  /** The scene's actions while the bar is open. */
  act(e: ActionEvent): void {
    if (!this.open) return;
    if (!e.down) { if (e.id === 'pour' && this.pointer === null) this.stopPour(); return; }
    switch (e.id) {
      case 'back': this.close(); break;
      case 'pour': {
        const focused = document.activeElement;
        // The browser presses a focused button for Enter, but Space never gets to it.
        if (e.device === 'keys' && isMine(focused, this.layer) && focused !== this.pourBtn) { if (e.index === 0) focused.click(); break; }
        if (this.step === 'pour') this.startPour();
        else if (this.step === 'done' && e.device === 'keys') this.close();
        break;
      }
      case 'shake': this.tryMix('Shake'); break;
      case 'stir': this.tryMix('Stir'); break;
      case 'garnishPrev': this.walk(-1); break;
      case 'garnishNext': this.walk(1); break;
      case 'hand':
        if (this.step === 'garnish') this.tryGarnish(BAR_GARNISHES[Math.max(0, this.picked)]);
        else if (this.step === 'done') this.close();
        break;
    }
  }

  private walk(dir: number): void {
    if (this.step !== 'garnish') return;
    const n = this.garnishBtns.length;
    this.garnishBtns[(Math.max(0, this.picked) + dir + n) % n].focus({ preventScroll: true });
  }

  private startPour(): void {
    if (!this.open || !this.mix || this.mix.pouring || !this.mix.pour()) return;
    this.settle.left = 0;
    this.soundIn = 0;
    this.pourBtn.classList.add('is-held');
    this.say('Let go on the line');
  }

  private stopPour(): void {
    this.pourBtn.classList.remove('is-held');
    const { mix } = this;
    if (!mix?.pouring) return;
    this.level = mix.level;
    if (mix.stop() === null) this.say(...(mix.level > 0 ? ['Not there yet. Keep pouring up to the line.'] as [string] : this.hints()));
    else this.notice();
  }

  private tryMix(method: MixMethod): void {
    const { mix } = this;
    if (!mix || mix.step !== 'mix' || mix.mixing) return;
    if (!mix.mix(method)) { this.wobble(this.mixBtns[MIX_METHODS.indexOf(method)]); this.say(`This one is ${DONE[mix.def.method]}`); return; }
    this.soundIn = 0;
    this.notice();
  }

  private tryGarnish(g: BarGarnish): void {
    const { mix } = this;
    if (!mix || mix.step !== 'garnish') return;
    if (!mix.garnish(g)) { this.wobble(this.garnishBtns[BAR_GARNISHES.indexOf(g)]); this.say(`This one takes the ${mix.def.garnish.toLowerCase()}`); return; }
    this.drop = 0;
    this.notice();
  }

  /** Draw each frame. The scene runs the drink itself through SushiNight.update(). */
  update(dt: number): void {
    const { mix } = this;
    if (!this.open || !mix) return;
    this.t += dt;
    this.notice();
    this.settle.left = Math.max(0, this.settle.left - dt);
    if (!this.settle.left) this.level = mix.level;
    this.tilt = Math.max(0, Math.min(1, this.tilt + (mix.pouring ? dt : -dt) / TIP));
    this.drop = Math.min(1, this.drop + dt / DROP);
    if (mix.pouring || mix.mixing) {
      this.soundIn -= dt;
      if (this.soundIn <= 0) {
        this.soundIn = mix.pouring ? POUR_SOUND : STIR_SOUND;
        if (mix.pouring) audio.pour(mix.level);
        else if (mix.def.method === 'Shake') audio.shaker();
        else audio.clink();
      }
    }
    if (device.now === 'pad' && this.step === 'garnish' && this.picked < 0) this.garnishBtns[0].focus({ preventScroll: true });
    this.fitArt();
    this.draw();
  }

  /** Catch up with the drink: a pour that ended (let go, or brimmed over by itself), mixing that began or finished, the garnish. */
  private notice(): void {
    const mix = this.mix!;
    const { scores } = mix;
    if (scores.length > this.scored) {
      const score = scores[scores.length - 1], before = this.scored ? mix.parts[this.scored - 1].line : 0;
      // A pour that brimmed over was drawn just short of the top.
      const from = this.pourBtn.classList.contains('is-held') ? 1 : this.level;
      this.scored = scores.length;
      if (score >= 1) countToward(state, 'pours');
      this.settle = { from: Math.max(before, from), left: SETTLE };
      this.pourBtn.classList.remove('is-held');
      if (score >= 1) audio.chime(); else if (score >= 0.5) audio.clink(); else audio.click();
    } else if (mix.step === this.step && mix.mixing === this.wasMixing) return;
    if (mix.garnished && this.step !== 'done') { audio.clink(); audio.coin(); }
    this.wasMixing = mix.mixing;
    this.refresh();
    this.say(...this.hints());
  }

  /** What to do now, in the keyboard and mouse's words and, where they differ, the gamepad's. */
  private hints(): [string, (string | Node)[]?] {
    const mix = this.mix!;
    if (mix.step === 'pour') {
      const rt = prompt('sushi.bar/pour', { key: '', read: true });
      return this.scored ? ['Hold Pour again for the next part', ['Hold ', rt, ' again for the next part']] : ['Hold Pour and let go on the line', ['Hold ', rt, ' and let go on the line']];
    }
    if (mix.step === 'mix') return [mix.mixing ? DOING[mix.def.method] : 'Shake it or stir it?'];
    if (mix.step === 'done') return ['Ready to serve'];
    const pad = (id: 'garnishPrev' | 'garnishNext' | 'hand') => prompt(`sushi.bar/${id}`, { key: '', read: true });
    return ['Pick the garnish from the tray', [pad('garnishPrev'), pad('garnishNext'), ' Pick the garnish ', pad('hand'), ' Add']];
  }

  private say(text: string, pad?: (string | Node)[]): void {
    if (this.hint.dataset.says === text) return;
    this.hint.dataset.says = text;
    this.hint.replaceChildren(pad ? swap([text], pad) : text);
  }

  private wobble(b: HTMLElement): void {
    b.classList.remove('is-wrong');
    void b.offsetWidth; // Restarts the animation when the same button is pressed twice.
    b.classList.add('is-wrong');
    audio.squish(0.3);
  }

  /** Bring every control in line with the drink's step. */
  private refresh(): void {
    const mix = this.mix!;
    this.step = mix.step;
    this.parts.replaceChildren(...mix.parts.map((p, i) => {
      const score = mix.scores[i], word = score === undefined ? null : scoreWord(score);
      const swatch = h('i', { class: 'bar-swatch', 'aria-hidden': 'true' });
      swatch.style.setProperty('--c', `#${p.color.toString(16).padStart(6, '0')}`);
      return h('li', { class: word ? 'is-in' : i === mix.scores.length ? 'is-now' : '', 'aria-current': !word && i === mix.scores.length ? 'step' : undefined },
        swatch, h('span', {}, p.name), word && h('em', { class: `is-${word.grade}` }, word.text));
    }));
    if (mix.part) {
      this.pourName.textContent = mix.part.name;
      this.pourSwatch.style.setProperty('--c', `#${mix.part.color.toString(16).padStart(6, '0')}`);
    }
    const had = document.activeElement;
    this.pourBtn.hidden = this.step !== 'pour';
    this.mixRow.hidden = this.step !== 'mix';
    this.doneRow.hidden = this.step !== 'done';
    this.backBtn.hidden = this.step === 'done';
    this.mixBtns.forEach((b) => { b.disabled = mix.mixing; b.classList.remove('is-wrong'); });
    this.tray.classList.toggle('is-ready', this.step === 'garnish');
    this.garnishBtns.forEach((b, i) => { b.disabled = this.step !== 'garnish'; b.classList.remove('is-wrong'); b.classList.toggle('is-used', mix.garnished && BAR_GARNISHES[i] === mix.def.garnish); });
    this.tip.textContent = `+$${mix.tip}`;
    // A control that just went away hands focus to the sheet, so Tab carries on from inside the bar.
    if (this.open && had instanceof HTMLButtonElement && this.layer.contains(had) && (had.disabled || !had.offsetParent)) this.sheet.focus({ preventScroll: true });
  }

  /** Keep every art pixel a whole number of screen pixels, with the glass where the layout expects it. */
  private fitArt(): void {
    const dpr = window.devicePixelRatio || 1, px = Math.max(1, Math.round((this.layer.clientWidth / CANVAS_W) * ART_SCALE * dpr)) / dpr;
    if (px === this.artPx || !this.layer.clientWidth) return;
    this.artPx = px;
    this.layer.style.setProperty('--art', `${px}px`);
    this.layer.style.setProperty('--glass-x', String(GLASS_AT.x));
    this.layer.style.setProperty('--glass-y', String(GLASS_AT.y));
    this.canvas.style.width = `${BAR_ART.w * px}px`;
    this.canvas.style.height = `${BAR_ART.h * px}px`;
  }

  private draw(): void {
    const mix = this.mix!, k = this.settle.left / SETTLE;
    paintGlass(this.ctx, mix, this.t, { level: k > 0 ? mix.level + (this.settle.from - mix.level) * k * k : mix.level, tilt: this.tilt, drop: this.drop });
  }
}
