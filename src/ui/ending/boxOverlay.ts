// The open box over the dimmed Harbor. Two things lie on the cloth and either can be picked up;
// the photo turns over. Then set sail, or not yet.
import type Phaser from 'phaser';
import { INSCRIPTION, LID_SEC, SAIL_LABEL, STAY_LABEL, TURN_LABEL } from '../../config/endingData';
import { SaveSystem } from '../../state/SaveSystem';
import { state } from '../../state/GameState';
import { audio } from '../../systems/AudioManager';
import { castOff } from '../../systems/TackleBox';
import { glassButton, h, mountSceneUi, uiRoot } from '../dom/UiOverlay';
import { openSheet } from '../actions';
import { goTo } from '../widgets';
import { paintOpenBox } from './boxArt';
import { HAND, paintNecklace, polaroid, polaroidBack } from './keepsakes';
import './ending.css';

/** Shows the box. Returns a function that closes the lid. */
export function openBox(scene: Phaser.Scene, hooks: { closed(): void }): () => void {
  const before = document.activeElement as HTMLElement | null;
  const layer = mountSceneUi(scene, 'boathouse', 'keepbox-ui');
  audio.setAmbient(null);
  audio.hinge(true);

  const keep = (name: string, label: string, ...art: Node[]) => {
    const b = h('button', { type: 'button', class: `keep keep--${name}`, 'aria-pressed': 'false', 'aria-label': label, 'data-focus-first': name === 'photo' }, ...art);
    b.addEventListener('click', (e) => { if (e.detail > 0) b.blur(); press(b); });
    return b;
  };
  const lying = paintNecklace(false), held = paintNecklace(true);
  lying.className = 'keep-lying'; held.className = 'keep-hanging';
  const things = [
    keep('photo', 'Photo', h('div', { class: 'keep-card' }, polaroid().el, polaroidBack())),
    keep('necklace', 'Necklace', lying, held),
  ];
  const [photo] = things;
  /** Picks a thing up, then puts it down. The photo shows you its back in between. */
  function press(b: HTMLElement): void {
    const held = b.classList.contains('is-held');
    if (held && b === photo && !photo.classList.contains('is-turned')) face(true);
    else hold(held ? null : b);
  }
  function face(back: boolean): void {
    if (photo.classList.toggle('is-turned', back)) audio.clink();
    photo.querySelector('.keep-back')!.setAttribute('aria-hidden', String(!back));
    photo.setAttribute('aria-label', back ? `Back of the photo. ${INSCRIPTION}` : 'Photo');
  }
  /** Only one thing is in your hand at a time. */
  function hold(b: HTMLElement | null): void {
    if (things.some((t) => t === b || t.classList.contains('is-held'))) audio.clink();
    for (const t of things) { t.classList.toggle('is-held', t === b); t.setAttribute('aria-pressed', String(t === b)); }
    stage.classList.toggle('is-holding', b !== null);
    face(false);
    if (b !== photo && document.activeElement === turn) photo.focus({ preventScroll: true });
    turn.hidden = b !== photo;
  }

  let gone = false;
  const close = () => {
    if (gone) return;
    gone = true;
    audio.hinge(false);
    layer.style.setProperty('--lid', `${LID_SEC}s`);
    layer.classList.add('is-shutting');
    scene.time.delayedCall(LID_SEC * 1000, () => {
      cover(false);
      giveBack();
      window.removeEventListener('keydown', keepTab);
      layer.remove();
      before?.focus?.({ preventScroll: true });
      hooks.closed();
    });
  };
  const sail = () => {
    if (gone) return;
    gone = true;
    castOff(state);
    SaveSystem.save();
    goTo(scene, 'Voyage');
  };
  const box = paintOpenBox();
  box.className = 'keepbox-tin';
  const turn = glassButton(TURN_LABEL, () => face(!photo.classList.contains('is-turned')), { class: 'keep-turn' });
  turn.hidden = true;
  const stage = h('div', { class: 'keepbox-stage' }, box, ...things, turn);
  const later = glassButton(STAY_LABEL, close), go = glassButton(SAIL_LABEL, sail, { variant: 'primary' });
  layer.append(h('div', { class: 'keepbox', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Open box' }, stage, h('div', { class: 'keepbox-actions' }, later, go)));
  stage.addEventListener('click', (e) => { if (!(e.target as Element).closest('.keep, .keep-turn')) hold(null); });

  function cover(on: boolean): void { for (const el of uiRoot().children) if (el !== layer) el.toggleAttribute('inert', on); }
  cover(true);
  const giveBack = openSheet({ step: 'sheet.open', el: layer, scene, on: (e) => { if (e.id === 'back' && e.down) close(); } });
  window.addEventListener('keydown', keepTab);
  scene.events.once('shutdown', () => { cover(false); giveBack(); window.removeEventListener('keydown', keepTab); });
  /** Tab goes around inside the box. */
  function keepTab(e: KeyboardEvent): void {
    if (gone || e.key !== 'Tab') return;
    const stops = [photo, ...(turn.hidden ? [] : [turn]), ...things.slice(1), later, go] as HTMLElement[], at = stops.indexOf(document.activeElement as HTMLElement);
    e.preventDefault();
    stops[(at + (e.shiftKey ? stops.length - 1 : 1) + (at < 0 && e.shiftKey ? 1 : 0)) % stops.length].focus({ preventScroll: true });
  }
  void document.fonts.load(`24px "${HAND}"`);
  return close;
}
