// The photo just taken: it slides out of the camera, develops, and can be written on, saved or followed by another.
import { DEVELOP_SEC } from '../../config/photoData';
import { sheetFoot } from '../dom/sheetFoot';
import { glassButton, h } from '../dom/UiOverlay';
import { device } from '../actions';
import { padBadge } from '../dom/padHints';
import { promptWord } from '../dom/prompts';
import { captionBox, polaroid } from './polaroid';

export const TAKEN = 'Photo taken. Click the words to change them.';

export class Developed {
  readonly el: HTMLElement;
  private readonly note = h('p', { class: 'ph-foot ph-note', role: 'status' });
  private readonly words: HTMLInputElement;
  private said = TAKEN;

  constructor(picture: HTMLCanvasElement, words: string, private readonly on: { reword(words: string): void; save(): void; again(): void; leave(): void }) {
    this.words = captionBox(words, (w) => on.reword(w));
    picture.style.setProperty('--develop', `${DEVELOP_SEC}s`);
    this.el = h('div', { class: 'ph-body is-developed' },
      h('div', { class: 'ph-desk' },
        h('div', { class: 'ph-out' }, h('div', { class: 'ph-lip', 'aria-hidden': 'true' }), h('div', { class: 'ph-slide' }, this.card(picture)))),
      this.note,
      sheetFoot(glassButton(['Done', padBadge('photo.print/back', 'pad-badge--right')], on.leave, { ariaLabel: 'Done' }),
        glassButton(['Save as PNG', padBadge('photo.print/savePng')], on.save, { variant: 'primary', ariaLabel: 'Save as PNG' }),
        glassButton('Take another', on.again)));
    this.paint();
    const off = device.onChange(() => { if (this.el.isConnected) this.paint(); else off(); });
  }
  private card(picture: HTMLCanvasElement): HTMLElement {
    const card = polaroid(picture, this.words);
    card.append(padBadge('photo.print/caption', 'ph-write'));
    return card;
  }
  say(text: string): void { this.said = text; this.paint(); }
  private paint(): void { this.note.textContent = this.said === TAKEN && device.now === 'pad' ? `Photo taken. ${promptWord('photo.print/caption')} changes the words.` : this.said; }
  /** Put the cursor in the words. */
  write(): void { this.words.focus({ preventScroll: true }); this.words.select(); }
  /** Words still being typed count too. */
  commit(): void { this.on.reword(this.words.value); }
}
