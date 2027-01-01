// The list behind "Replay cutscenes": every scene this save has unlocked, with a picture from it. The pause menu and the
// Fish Journal both open it. A replay runs on top of the paused game and comes back here.
import type Phaser from 'phaser';
import { CUTSCENES } from '../../config/storyData';
import { catLookOf } from '../../systems/CatCare';
import { state } from '../../state/GameState';
import { unlockedScenes } from '../../systems/Cutscene';
import { storyStill } from '../story/still';
import { padBadge } from './padHints';
import { sheetFoot } from './sheetFoot';
import { glassButton, h } from './UiOverlay';
import './replayList.css';

/** The sheet itself, to go inside a `.scrim`. Picking a scene pauses `scene` until the replay is over. */
export function replayList(scene: Phaser.Scene, back: () => void): HTMLElement {
  const skin = { avatar: state.avatar, cat: catLookOf(state), truck: state.truckLook };
  const rows = unlockedScenes(state).map((id) => {
    const b = glassButton([storyStill(id, skin), h('span', {}, CUTSCENES[id].title)], () => {
      scene.scene.pause();
      scene.scene.launch('Cutscene', { id, over: scene.scene.key });
    }, { class: 'replay__scene' });
    b.dataset.replay = id;
    return b;
  });
  return h('div', { class: 'glass sheet replay', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Replay cutscenes' },
    h('h2', {}, 'Replay cutscenes'),
    h('div', { class: 'replay__list' }, ...rows),
    sheetFoot(glassButton(['Back', padBadge('replays.list/back')], back, { ariaLabel: 'Back' })));
}
