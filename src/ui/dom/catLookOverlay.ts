// Your Cat screen in HTML "Boathouse Lantern" glass (theme-boathouse), v0.5 Pass 2.
//
//   top      title (size + breed) and the coat line (left) · "Free to change" pill (right)
//   right    glass panel with 5 section tabs: Breed (10), Size (4), Coat (7 swatches),
//            Pattern (6) and Pattern Color (7 swatches), over a row of his five expressions that
//            shows whatever tab is open. Every pick applies and saves at once.
//   left     the pier and the big live cat stay on the canvas; pose chips (Sit / Stroll / Nap),
//            Randomize, Classic tom and Back sit under him.
//
// The scene owns all state and logic; render() redraws from a plain view model.
import type Phaser from 'phaser';
import { BREEDS, EXPRESSIONS, type CatCosmetics } from '../../config/catCosmeticsData';
import { buildCat, paintCat, REST } from '../cat/paintCat';
import type { CatPose } from '../shop/harborArt';
import { padBadge } from './padHints';
import { prompt, swap } from './prompts';
import { glassButton, glassSwitch, h, mountSceneUi } from './UiOverlay';
import './catLook.css';

export type CatLookSection = 'breed' | 'size' | 'coat' | 'pattern' | 'patternColor';

/** Everything a pick can change: a tab's options, or the always-open row of faces. */
export type CatLookPart = CatLookSection | 'expression';

export interface CatLookOption { label: string; note?: string; color?: number; selected: boolean; }

export interface CatLookView {
  section: CatLookSection;
  pose: CatPose;
  title: string;
  sub: string;
  breeds: CatLookOption[];
  sizes: CatLookOption[];
  coats: CatLookOption[];
  patterns: CatLookOption[];
  patternColors: CatLookOption[];
  patternColorMuted: boolean; // Solid pattern: the pattern color has nothing to tint
  look: CatCosmetics; // the faces are painted on his own coat
  collar: boolean | null; // null until he has earned it
}

export interface CatLookSetup {
  onSection(s: CatLookSection): void;
  onPick(s: CatLookPart, index: number): void;
  onPose(p: CatPose): void;
  onRandom(): void;
  onReset(): void;
  onCollar(on: boolean): void;
  onBack(): void;
}

const hex = (c: number) => `#${c.toString(16).padStart(6, '0')}`;
const SECTIONS: [CatLookSection, string][] = [['breed', 'Breed'], ['size', 'Size'], ['coat', 'Coat'], ['pattern', 'Pattern'], ['patternColor', 'Pattern color']];
const POSES: [CatPose, string][] = [['sit', 'Sit'], ['walk', 'Stroll'], ['nap', 'Nap']];

/** Sprite pixels around his head, down to the chin; the tallest ears lose their tips. */
const FACE_W = 26, FACE_H = 24;
function paintFace(canvas: HTMLCanvasElement, look: CatCosmetics): void {
  const cat = buildCat(look), { px, ox, oy } = paintCat(cat, REST), ctx = canvas.getContext('2d')!, chin = Math.round(-14 * cat.scale);
  ctx.clearRect(0, 0, FACE_W, FACE_H);
  ctx.putImageData(new ImageData(new Uint8ClampedArray(px.data), px.w, px.h), FACE_W / 2 + ox, FACE_H + oy - chin);
}

export class CatLookOverlay {
  private layer: HTMLElement;
  private title: HTMLElement;
  private sub: HTMLElement;
  private tabs = new Map<CatLookSection, HTMLButtonElement>();
  private poses = new Map<CatPose, HTMLButtonElement>();
  private faces: { button: HTMLButtonElement; canvas: HTMLCanvasElement }[];
  private body: HTMLElement;
  private note: HTMLElement;
  private collar: HTMLButtonElement;
  private collarBox: HTMLElement;
  private collarOn = false;
  private toastEl: HTMLElement;
  private toastTimer = 0;

  constructor(scene: Phaser.Scene, private setup: CatLookSetup) {
    this.layer = mountSceneUi(scene, 'boathouse', 'catlook-ui');
    this.title = h('h1', { class: 'cl-title' });
    this.sub = h('span', { class: 'cl-sub' });
    const head = h('header', { class: 'glass cl-head' },
      h('div', { class: 'cl-head__titles' }, h('span', { class: 'cl-kicker' }, 'Your dock cat'), this.title, this.sub),
      h('span', { class: 'cl-free' }, 'Free to change · saves as you pick'));

    const click = (b: HTMLButtonElement, fn: () => void) => b.addEventListener('click', (e) => { if (e.detail > 0) b.blur(); fn(); });
    for (const [s, label] of SECTIONS) {
      const b = h('button', { type: 'button', role: 'tab', class: 'cl-tab' }, label);
      click(b, () => setup.onSection(s));
      this.tabs.set(s, b);
    }
    this.body = h('div', { class: 'cl-body', role: 'tabpanel' });
    this.note = h('p', { class: 'cl-note' });
    this.faces = EXPRESSIONS.map((x, i) => {
      const canvas = h('canvas', { class: 'cl-face__art', width: String(FACE_W), height: String(FACE_H), 'aria-hidden': 'true' });
      const button = h('button', { type: 'button', class: 'cl-face' }, canvas, h('span', { class: 'cl-face__name' }, x.name));
      click(button, () => setup.onPick('expression', i));
      return { button, canvas };
    });
    const panel = h('section', { class: 'glass cl-panel ui-interactive', 'aria-label': 'Cat options' },
      h('div', { class: 'cl-tabs', role: 'tablist' }, ...this.tabs.values(), padBadge('cat.look/tabPrev'), padBadge('cat.look/tabNext', 'pad-badge--right')), this.body,
      h('div', { class: 'cl-faces', role: 'group', 'aria-label': 'Expression' }, ...this.faces.map((f) => f.button)));

    for (const [p, label] of POSES) {
      const b = h('button', { type: 'button', class: 'cl-pose' }, label);
      click(b, () => setup.onPose(p));
      this.poses.set(p, b);
    }
    const poseBar = h('div', { class: 'glass glass-pill cl-poses ui-interactive', role: 'group', 'aria-label': 'Preview pose' }, ...this.poses.values());
    this.collar = glassSwitch('Red collar', () => this.collarOn, setup.onCollar);
    this.collarBox = h('div', { class: 'glass glass-pill cl-collar ui-interactive' }, this.collar);
    const tip = h('span', { class: 'cl-tip' }, swap(['Click him for a pet'], [prompt('cat.look/petCat', { key: '' }), 'Pet him']));
    this.toastEl = h('div', { class: 'cl-toast', role: 'status', 'aria-live': 'polite' });
    const foot = h('footer', { class: 'cl-foot' },
      glassButton(['Back to harbor', padBadge('cat.look/back')], setup.onBack, { ariaLabel: 'Back to harbor' }),
      glassButton('Randomize', setup.onRandom),
      glassButton('Classic tom', setup.onReset));
    this.layer.append(head, panel, h('div', { class: 'cl-stage' }, poseBar, this.collarBox, tip), this.toastEl, foot);
  }

  /** Open the next or the previous tab. */
  turnTab(by: 1 | -1): void {
    const at = SECTIONS.findIndex(([s]) => this.tabs.get(s)!.classList.contains('is-on')), [to] = SECTIONS[(at + by + SECTIONS.length) % SECTIONS.length];
    this.setup.onSection(to);
    this.tabs.get(to)!.focus({ preventScroll: true });
  }

  render(v: CatLookView): void {
    this.title.textContent = v.title;
    this.sub.textContent = v.sub;
    this.collarBox.hidden = v.collar === null;
    this.collarOn = !!v.collar;
    this.collar.setAttribute('aria-checked', String(this.collarOn));
    for (const [s, b] of this.tabs) { b.classList.toggle('is-on', s === v.section); b.setAttribute('aria-selected', String(s === v.section)); }
    for (const [p, b] of this.poses) b.classList.toggle('is-on', p === v.pose);
    this.faces.forEach(({ button, canvas }, expression) => {
      const on = expression === v.look.expression;
      button.classList.toggle('is-selected', on);
      button.setAttribute('aria-pressed', String(on));
      paintFace(canvas, { ...v.look, expression });
    });
    if (this.body.contains(document.activeElement)) (document.activeElement as HTMLElement).blur();

    const s = v.section;
    if (s === 'breed') {
      this.body.replaceChildren(h('div', { class: 'cl-list' }, ...v.breeds.map((o, i) => this.tile(s, o, i, true))), this.note);
      this.note.textContent = 'Each breed has its own ears, tail and face, and dresses him in its signature colors.';
    } else if (s === 'size') {
      this.body.replaceChildren(h('div', { class: 'cl-list' }, ...v.sizes.map((o, i) => this.tile(s, o, i, true))), this.note);
      this.note.textContent = 'Chonk is a gloriously wide round unit. You have been warned.';
    } else if (s === 'pattern') {
      this.body.replaceChildren(h('div', { class: 'cl-grid' }, ...v.patterns.map((o, i) => this.tile(s, o, i, false))), this.note);
      this.note.textContent = BREEDS[v.look.breed].hairless ? 'On a Sphynx the pattern shows as skin markings.' : 'Pick the pattern, then tint it on the Pattern color tab.';
    } else {
      const opts = s === 'coat' ? v.coats : v.patternColors;
      this.body.replaceChildren(h('div', { class: 'cl-swatches' }, ...opts.map((o, i) => this.swatch(s, o, i))), this.note);
      this.note.textContent = s === 'coat'
        ? 'The base coat. The pattern is painted over it.'
        : v.patternColorMuted ? 'He is Solid right now: pick a pattern to see this color.' : 'Stripes, bib, patches, spots or points take this color.';
    }
  }

  private tile(s: CatLookSection, o: CatLookOption, i: number, withNote: boolean): HTMLElement {
    const b = h('button', { type: 'button', class: `cl-tile${o.selected ? ' is-selected' : ''}`, 'aria-pressed': String(o.selected) },
      h('span', { class: 'cl-tile__name' }, o.label),
      withNote && o.note ? h('span', { class: 'cl-tile__note' }, o.note) : null);
    b.addEventListener('click', (e) => { if (e.detail > 0) b.blur(); this.setup.onPick(s, i); });
    return b;
  }

  private swatch(s: CatLookSection, o: CatLookOption, i: number): HTMLElement {
    const b = h('button', { type: 'button', class: `cl-swatch${o.selected ? ' is-selected' : ''}`, 'aria-pressed': String(o.selected) },
      h('span', { class: 'cl-swatch__chip', 'aria-hidden': 'true' }),
      h('span', { class: 'cl-swatch__name' }, o.label));
    (b.querySelector('.cl-swatch__chip') as HTMLElement).style.setProperty('--sw', hex(o.color ?? 0));
    b.addEventListener('click', (e) => { if (e.detail > 0) b.blur(); this.setup.onPick(s, i); });
    return b;
  }

  toast(msg: string): void {
    this.toastEl.textContent = msg;
    this.toastEl.classList.remove('is-on');
    void this.toastEl.offsetWidth;
    this.toastEl.classList.add('is-on');
    window.clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => this.toastEl.classList.remove('is-on'), 2000);
  }
}
