// A photo on its white card, as HTML. The words are always plain text.
import type { Photo } from '../../state/PhotoStore';
import { cutCaption } from '../../systems/PhotoFrame';
import { h } from '../dom/UiOverlay';

export interface Card { el: HTMLElement; free(): void }

export function polaroid(picture: HTMLElement, words: HTMLElement): HTMLElement {
  picture.classList.add('polaroid__pic'); words.classList.add('polaroid__words');
  return h('figure', { class: 'polaroid' }, picture, words);
}

/** A stored photo. Call free() once it is off the page. */
export function photoCard(photo: Photo, words: HTMLElement = h('figcaption', {}, photo.caption)): Card {
  const url = URL.createObjectURL(photo.picture);
  return { el: polaroid(h('img', { src: url, alt: '', draggable: 'false' }), words), free: () => URL.revokeObjectURL(url) };
}

/** The line under a photo, open for writing. `done` gets the new words when the player is finished with them. */
export function captionBox(words: string, done: (words: string) => void): HTMLInputElement {
  const box = h('input', { type: 'text', 'aria-label': 'Caption', spellcheck: 'false', autocomplete: 'off', placeholder: 'Write something' });
  box.value = words;
  box.addEventListener('input', (e) => {
    if ((e as InputEvent).isComposing) return;
    const cut = cutCaption(box.value);
    if (cut !== box.value) box.value = cut;
  });
  box.addEventListener('change', () => { box.value = cutCaption(box.value); done(box.value); });
  return box;
}

/** Is this key press meant for a text field? */
export function isTyping(target: EventTarget | null): boolean {
  if (target instanceof HTMLInputElement) return !/^(range|checkbox|radio|button)$/.test(target.type);
  return target instanceof HTMLTextAreaElement || (target instanceof HTMLElement && target.isContentEditable);
}
