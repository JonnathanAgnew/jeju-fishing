// The card that asks before something can't be undone. The scene under it stands still, the safe answer has the focus, and
// Esc or the pad's B takes it.
import type Phaser from 'phaser';
import type { Question } from '../../systems/LeavingDay';
import { openSheet } from '../actions';
import { prompt } from './prompts';
import { sheetFoot } from './sheetFoot';
import { glassButton, h, mountSceneUi, uiRoot, type GlassTheme } from './UiOverlay';
import './askFirst.css';

/** Ask `q` over `scene`. Exactly one of `go` and `stay` runs, unless the scene ends first. */
export function askFirst(scene: Phaser.Scene, theme: GlassTheme, q: Question, go: () => void, stay: () => void = () => undefined): void {
  const layer = mountSceneUi(scene, theme, 'ask-ui');
  const under = [...uiRoot().children].filter((el) => el !== layer && !el.hasAttribute('inert'));
  const close = () => {
    scene.events.off('shutdown', close);
    for (const el of under) el.removeAttribute('inert');
    // Focus left on a removed button would swallow the next Space meant for the game.
    if (layer.contains(document.activeElement)) (document.activeElement as HTMLElement).blur();
    layer.remove();
    giveBack();
  };
  const answer = (then: () => void) => () => { close(); then(); };
  const keep = glassButton([q.stay, prompt('sheet.open/back')], answer(stay), { class: 'ask-stay', ariaLabel: q.stay });
  keep.setAttribute('data-focus-first', '');
  layer.append(h('div', { class: 'ask-scrim ui-interactive' }, h('section', { class: 'glass ask-card', role: 'dialog', 'aria-modal': 'true', 'aria-label': q.title },
    h('h2', {}, q.title), h('p', {}, q.text), sheetFoot(keep, glassButton(q.go, answer(go), { variant: 'primary' })))));
  for (const el of under) el.setAttribute('inert', '');
  const giveBack = openSheet({ step: 'sheet.open', el: layer, scene, on: (e) => { if (e.down && e.id === 'back') answer(stay)(); } });
  scene.events.once('shutdown', close);
  keep.focus({ preventScroll: true });
}
