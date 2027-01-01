// Trophy notes, in the toast lane. Won trophies are shown by the Night Summary alone;
// the one line about an older save comes up wherever that save picks up.
import type Phaser from 'phaser';
import { COPY } from '../../config/copy';
import { TROPHIES } from '../../config/trophyData';
import { state } from '../../state/GameState';
import { SaveSystem } from '../../state/SaveSystem';
import { nextTrophy } from '../../systems/Trophies';
import { showAwards } from '../milestonePopup';

/** Show every trophy still waiting for its note. One leaves the list as it comes up, so leaving early loses none. */
export function showTrophies(scene: Phaser.Scene): void {
  showAwards(scene, TROPHIES.filter((t) => state.trophyCounts.waiting.includes(t.id))
    .sort((a, b) => state.trophyCounts.waiting.indexOf(a.id) - state.trophyCounts.waiting.indexOf(b.id))
    .map((t) => ({
      id: `trophy-${t.id}`, title: t.name, detail: t.how, cash: 0, trophy: { group: t.group, label: 'Trophy won' },
      shown: () => { nextTrophy(state); SaveSystem.save(); },
    })));
}

/** "7 trophies already earned", once, for a save from before the shelf. */
export function showTrophyNote(scene: Phaser.Scene): void {
  const n = state.trophyNote;
  if (n) showAwards(scene, [{
    id: 'trophy-note', title: `${n} ${n === 1 ? 'trophy' : 'trophies'} already earned`, detail: `See them in your ${COPY.journal}`, cash: 0,
    trophy: { group: 'harbor', label: 'Trophy shelf', quiet: true }, shown: () => { state.trophyNote = 0; },
  }]);
}
