// Handwriting for the pier's order notes and the letter in the intro: Gaegu, a Korean pen face. It loads without
// blocking, and Fredoka stands in until then.
import { h } from './UiOverlay';

export const PEN_FONT_HREF = 'https://fonts.googleapis.com/css2?family=Gaegu:wght@700&display=swap';
export function loadPenFont(): void {
  if (document.querySelector(`link[href="${PEN_FONT_HREF}"]`)) return;
  document.head.append(h('link', { rel: 'stylesheet', href: PEN_FONT_HREF }));
}
/** Asks for the face itself, which a canvas needs before it can write with it. Resolves to whether it is there. */
export const penFontReady = (): Promise<boolean> => document.fonts.load('700 16px Gaegu').then((f) => f.length > 0).catch(() => false);
