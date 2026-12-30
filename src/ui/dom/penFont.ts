// Handwriting for the pier's order notes and the letter in the intro: Gaegu, a Korean pen face. It loads without
// blocking, and Fredoka stands in until then.
import { h } from './UiOverlay';

const PEN_FONT_HREF = 'https://fonts.googleapis.com/css2?family=Gaegu:wght@700&display=swap';
export function loadPenFont(): void {
  if (document.querySelector(`link[href="${PEN_FONT_HREF}"]`)) return;
  document.head.append(h('link', { rel: 'stylesheet', href: PEN_FONT_HREF }));
}
const askForFace = (): Promise<boolean> => document.fonts.load('700 16px Gaegu').then((f) => f.length > 0).catch(() => false);
/**
 * Calls back each time it is known whether the face is there: at once, and again when its stylesheet arrives, because
 * until then the browser has never heard of it.
 */
export function onPenFont(then: (ready: boolean) => void): void {
  const ask = () => { void askForFace().then(then); };
  ask();
  document.querySelector(`link[href="${PEN_FONT_HREF}"]`)?.addEventListener('load', ask, { once: true });
}
