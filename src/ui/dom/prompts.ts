// The key or button to press, drawn for whatever the player is holding. Both versions are always there, one on top of the other
// in the same spot, and CSS shows one of them, so nothing on screen moves when they swap.
import type Phaser from 'phaser';
import { bindingOf, keyName, type ActionId, type Binding, type StepId } from '../../config/controlsData';
import { device } from '../actions';
import { onGlyphSet } from '../padPrefs';
import { padGlyph, padName, redressGlyphs } from './padGlyphs';
import './prompts.css';

export type Prompt = `${StepId}/${ActionId}`;
const split = (p: Prompt): Binding => { const [step, id] = p.split('/') as [StepId, ActionId]; return bindingOf(step, id); };

export const keyText = (b: Binding): string | null => b.keyText ?? (b.keys ? keyName(b.keys[0]) : null);

function el(tag: string, className: string, ...inside: (Node | string)[]): HTMLElement {
  const e = document.createElement(tag);
  if (className) e.className = className;
  e.append(...inside);
  return e;
}

/** A key cap, for pages that list keys straight from the table. */
export const keyCap = (text: string): HTMLElement => el('kbd', '', text);

/** Two versions of the same words in the same spot: `keys` for the keyboard and mouse, `pad` for the gamepad. */
export function swap(keys: (Node | string)[], pad: (Node | string)[]): HTMLElement {
  return el('span', 'swap', el('span', 'swap__keys', ...keys), el('span', 'swap__pad', ...pad));
}

/**
 * A key cap that turns into the pad's button. `key` replaces the key's name, and '' leaves the cap out for controls only a mouse
 * has. `read` keeps it in what a screen reader says, for prompts inside a sentence; on a button it would only repeat the label.
 */
export function prompt(p: Prompt, o: { key?: string; class?: string; read?: boolean } = {}): HTMLElement {
  const b = split(p), key = o.key ?? keyText(b), pad = b.pad?.[0];
  const s = swap(key ? [el('kbd', o.class ?? '', key)] : [], pad ? [...(b.hold ? [el('small', 'swap__hold', 'Hold')] : []), padGlyph(pad)] : []);
  s.classList.add('prompt');
  s.dataset.action = p;
  if (!o.read) s.setAttribute('aria-hidden', 'true');
  return s;
}

/** The pad's button on the corner of a control that keys have no prompt for. The control has to be positioned. */
export function padTag(p: Prompt): HTMLElement {
  const tag = prompt(p, { key: '' });
  tag.classList.add('pad-tag');
  return tag;
}

/** The control's name in words, for text drawn by Phaser: 'Space' or 'A'. */
export function promptWord(p: Prompt): string {
  const b = split(p);
  return device.now === 'pad' && b.pad ? padName(b.pad[0]) : keyText(b) ?? b.mouse ?? '';
}
/** Call `fn` now and whenever the words of promptWord() change, for as long as the scene runs. */
export function onPrompts(scene: Phaser.Scene, fn: () => void): void {
  const offs = [device.onChange(fn), onGlyphSet(fn)];
  scene.events.once('shutdown', () => { for (const off of offs) off(); });
  fn();
}

onGlyphSet(redressGlyphs);
