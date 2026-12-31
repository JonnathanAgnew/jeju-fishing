// The photo just taken: it slides out of the camera, develops, and can be written on, saved or followed by another.
import { DEVELOP_SEC } from '../../config/photoData';
import { glassButton, h } from '../dom/UiOverlay';
import { captionBox, polaroid } from './polaroid';

export const TAKEN = 'Photo taken. Click the words to change them.';

export class Developed {
  readonly el: HTMLElement;
  private readonly note = h('p', { class: 'ph-foot ph-note', role: 'status' });
  private readonly words: HTMLInputElement;

  constructor(picture: HTMLCanvasElement, words: string, private readonly on: { reword(words: string): void; save(): void; again(): void; leave(): void }) {
    this.words = captionBox(words, (w) => on.reword(w));
    picture.style.setProperty('--develop', `${DEVELOP_SEC}s`);
    this.el = h('div', { class: 'ph-body is-developed' },
      h('div', { class: 'ph-desk' },
        h('div', { class: 'ph-out' }, h('div', { class: 'ph-lip', 'aria-hidden': 'true' }), h('div', { class: 'ph-slide' }, polaroid(picture, this.words)))),
      h('div', { class: 'glass ph-side ph-done' },
        glassButton('Save as PNG', on.save, { variant: 'primary' }),
        glassButton('Take another', on.again),
        glassButton('Done', on.leave)),
      this.note);
    this.say(TAKEN);
  }
  say(text: string): void { this.note.textContent = text; }
  /** Words still being typed count too. */
  commit(): void { this.on.reword(this.words.value); }
}
