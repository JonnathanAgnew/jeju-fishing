// The two cat buttons every screen with him shares: a treat from the jar (with its count) and the laser pointer, also on V.
import type Phaser from 'phaser';
import { TREAT } from '../../config/catCareData';
import { state } from '../../state/GameState';
import { audio } from '../../systems/AudioManager';
import { isFull } from '../../systems/CatCare';
import type { CatPlay } from '../cat/catPlay';
import { onAction } from '../actions';
import './catOverlay.css';
import { laserIcon, treatIcon } from './icons';
import { prompt } from './prompts';
import { glassButton, h } from './UiOverlay';

export interface CatButtons { treat: HTMLButtonElement; laser: HTMLButtonElement; refresh(): void; }

/** `live` says whether the scene is taking input now. */
export function catButtons(scene: Phaser.Scene, play: CatPlay, live: () => boolean = () => true): CatButtons {
  const count = h('span', { class: 'cat-btn__count' });
  const treat = glassButton([treatIcon(), count], () => { if (live()) { play.treat(); refresh(); } }, { class: 'cat-btn cat-btn--treat' });
  const toggle = () => { if (!live()) return; audio.click(); play.setLaser(!play.laser); refresh(); };
  const laser = glassButton([laserIcon(), prompt('grill.cook/laser', { class: 'cat-btn__key' })], toggle, { class: 'cat-btn cat-btn--laser', ariaLabel: 'Laser pointer' });
  onAction(scene, (e) => {
    if (e.id === 'rubCat') { if (!e.down) play.letGo(); else if (live()) play.press(); return; }
    if (!e.down) return;
    if (e.id === 'laser') toggle();
    else if (e.id === 'treat') treat.click();
    else if (e.id === 'petCat' && live()) { play.press(); play.letGo(); }
    else if (e.id === 'yarn' && live()) play.roll();
  });
  function refresh(): void {
    const { treats } = state.catCare, full = isFull(state);
    count.textContent = String(treats);
    treat.disabled = treats < 1 && !full;
    treat.classList.toggle('is-full', full);
    treat.setAttribute('aria-label', full ? 'He is full for today' : `Give a treat, ${treats} of ${TREAT.max} left`);
    treat.title = full ? 'He’s full for today' : 'Give him a treat';
    laser.title = 'Laser pointer (V)';
    laser.setAttribute('aria-pressed', String(play.laser));
  }
  refresh();
  return { treat, laser, refresh };
}
