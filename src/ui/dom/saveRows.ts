// "Export save" and "Import save" for a settings sheet: a file the player keeps, and the way back from one. An import asks first,
// keeps the game it replaces on the device, and starts over at the title so that nothing still running can write over it.
import Phaser from 'phaser';
import { SAVE_FILE } from '../../config/saveFileData';
import type { GameState } from '../../state/GameState';
import { SaveSystem, type ImportCheck } from '../../state/SaveSystem';
import { openSheet } from '../actions';
import { goTo, money } from '../widgets';
import { sheetFoot } from './sheetFoot';
import { glassButton, h, uiRoot } from './UiOverlay';
import './saveRows.css';

const WHY: Record<Exclude<ImportCheck, { ok: true }>['why'], string> = {
  'not-a-save': 'That file is not a Jeju Fishing save. Your game has not changed.',
  newer: 'That save is from a newer version of the game. Reload the page to update, then import it again.',
  'too-big': 'That file is too big to be a Jeju Fishing save. Your game has not changed.',
};
const summary = (g: GameState): string => `Day ${g.day}, ${money(g.money)}`;

function download(name: string, text: string): void {
  const url = URL.createObjectURL(new Blob([text], { type: 'application/json' })), a = h('a', { href: url, download: name });
  a.click();
  // The browser reads the link after this task, so it has to live a little longer.
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Ask before `next` takes the place of the stored game. True for Replace. */
function confirmReplace(scene: Phaser.Scene, next: GameState): Promise<boolean> {
  return new Promise((answer) => {
    const now = SaveSystem.peek(), under = [...uiRoot().children].filter((el) => !el.hasAttribute('inert'));
    const done = (yes: boolean) => {
      for (const el of under) el.removeAttribute('inert');
      giveBack(); veil.remove(); answer(yes);
    };
    const keep = glassButton('Keep this game', () => done(false)), replace = glassButton('Replace', () => done(true), { variant: 'primary' });
    const veil = h('div', { class: 'ui-layer theme-nautical save-ask is-in ui-interactive' }, h('div', { class: 'glass save-ask__card', role: 'alertdialog', 'aria-modal': 'true', 'aria-label': 'Replace this game?' },
      h('h2', {}, now ? 'Replace this game?' : 'Start from this save?'),
      h('dl', {}, h('dt', {}, 'You will have'), h('dd', {}, summary(next)), now && h('dt', {}, 'You have now'), now && h('dd', {}, summary(now))),
      h('p', {}, now ? 'This game stays on this device, and you can bring it back until you import another save.' : 'You go back to the title screen, ready to continue.'),
      sheetFoot(keep, replace)));
    for (const el of under) el.setAttribute('inert', '');
    uiRoot().append(veil);
    const giveBack = openSheet({ step: 'sheet.open', el: veil, scene, on: (e) => { if (e.down && e.id === 'back') done(false); } });
    keep.focus({ preventScroll: true });
  });
}

/**
 * The rows, for a sheet that belongs to `scene`. `leaving` runs just before the title opens after an import, for a pause menu
 * to let go of the scene it froze.
 */
export function saveRows(scene: Phaser.Scene, leaving?: () => void): HTMLElement[] {
  const line = h('p', { class: 'g-note save-line', role: 'status' });
  const say = (words: string) => { line.textContent = words; line.hidden = !words; };
  say('');

  const take = async (next: GameState) => {
    if (!await confirmReplace(scene, next)) { say('Nothing has changed.'); return; }
    const release = SaveSystem.replaceWith(next);
    if (!release) { say('This browser would not store that save. Your game has not changed.'); return; }
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, release);
    leaving?.();
    goTo(scene, 'Title');
  };

  const file = h('input', { type: 'file', accept: '.json,application/json', hidden: true, 'aria-label': 'Save file' });
  file.addEventListener('change', async () => {
    const picked = file.files?.[0];
    if (!picked) return;
    const read: ImportCheck = picked.size > SAVE_FILE.maxBytes ? { ok: false, why: 'too-big' } : SaveSystem.readFile(await picked.text().catch(() => ''));
    // Picking the same file again should ask again.
    file.value = '';
    if (!scene.sys.isActive() || !line.isConnected) return;
    if (read.ok) await take(read.game); else say(WHY[read.why]);
  });

  const back = SaveSystem.replaced();
  return [
    h('div', { class: 'pair' },
      glassButton('Export save', () => {
        const out = SaveSystem.exportFile();
        if (!out) { say('There is no saved game to export yet.'); return; }
        download(out.name, out.text);
        say(`Downloaded ${out.name}.${out.behind && scene.scene.key !== 'Title' ? ' It holds your last save, so what you did since then is not in it.' : ''}`);
      }),
      glassButton('Import save', () => {
        // Browsers open files only for a press they saw themselves, which a gamepad's is not.
        if (navigator.userActivation && !navigator.userActivation.isActive) say('To choose a file, press Import save with a tap, a click or the Enter key.');
        else file.click();
      }), file),
    ...(back ? [glassButton(`Bring back ${summary(back)}`, () => { void take(back); })] : []),
    line,
  ];
}
