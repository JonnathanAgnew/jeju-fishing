// What a player is asked before a day or a night is cut short, and the one-time word about Photo Mode.
import Phaser from 'phaser';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { endDayQuestion, titleQuestion } from '../src/systems/LeavingDay';
import { askFirst } from '../src/ui/dom/askFirst';
import { openControlsGuide } from '../src/ui/dom/controlsGuide';
import { photoHint, photosKnown } from '../src/ui/photo/photoHint';

/** Only what an HTML overlay needs from its scene. */
function sceneOf(key: string): Phaser.Scene {
  return {
    scene: { key }, sys: { isActive: () => true, settings: { status: Phaser.Scenes.RUNNING } }, time: { delayedCall: () => ({ remove() {} }), addEvent: () => ({ remove() {} }) }, events: new Phaser.Events.EventEmitter(),
    cameras: { main: Object.assign(new Phaser.Events.EventEmitter(), { fadeEffect: { isRunning: false } }) },
  } as unknown as Phaser.Scene;
}
const one = (css: string) => document.querySelector<HTMLElement>(css);

describe('ending the day early', () => {
  it('asks while the clock has time left, and says how much', () => {
    expect(endDayQuestion({ open: false, over: false, left: 65 }, 2)?.text).toBe('You head in with 2 fish and 1:05 of daylight left.');
    expect(endDayQuestion({ open: false, over: false, left: 65 }, 0)?.text).toContain('an empty cooler');
  });
  it('asks nothing on slow tide, or once the time has run out', () => {
    expect(endDayQuestion({ open: true, over: false, left: 65 }, 2)).toBeNull();
    expect(endDayQuestion({ open: false, over: true, left: 0 }, 2)).toBeNull();
  });
});

describe('going back to the title', () => {
  const caught = [{}, {}] as never;
  it.each(['Fishing', 'Cooking', 'FoodTruck', 'Sushi'])('asks in %s, and says where Continue picks up', (key) => {
    expect(titleQuestion(key, { day: 4, caught, served: [] })?.text).toContain('Continue picks up on the morning of Day 4');
  });
  it('asks nothing at the Harbor, where everything is saved', () => {
    expect(titleQuestion('UpgradeShop', { day: 4, caught: [], served: [] })).toBeNull();
  });
});

describe('the question card', () => {
  const q = { title: 'Sure?', text: 'It ends here.', stay: 'Stay', go: 'Go' };
  let go: ReturnType<typeof vi.fn<() => void>>, stay: ReturnType<typeof vi.fn<() => void>>, scene: Phaser.Scene;
  beforeEach(() => { go = vi.fn(); stay = vi.fn(); scene = sceneOf('Fishing'); askFirst(scene, 'lake-dusk', q, go, stay); });

  it('starts on the safe answer, at the left, with the other at the right', () => {
    const [back, main] = [one('.ask-card [data-foot="back"]')!, one('.ask-card [data-foot="main"]')!];
    expect(document.activeElement).toBe(back);
    expect(back.compareDocumentPosition(main) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    main.click();
    expect([go.mock.calls.length, stay.mock.calls.length, one('.ask-card')]).toEqual([1, 0, null]);
  });
  it('stays on the safe answer', () => {
    one('.ask-card [data-foot="back"]')!.click();
    expect([go.mock.calls.length, stay.mock.calls.length, one('.ask-card')]).toEqual([0, 1, null]);
  });
  it('goes with its scene and answers nothing', () => {
    scene.events.emit('shutdown');
    expect([go.mock.calls.length, stay.mock.calls.length, one('.ask-card')]).toEqual([0, 0, null]);
  });
});

describe('the word about Photo Mode', () => {
  beforeEach(() => { localStorage.clear(); document.querySelectorAll('.photo-hint').forEach((e) => { e.remove(); }); });
  it('comes up once on a device', () => {
    photoHint(sceneOf('Fishing')); photoHint(sceneOf('Fishing'));
    expect(document.querySelectorAll('.photo-hint')).toHaveLength(1);
    expect(one('.photo-hint')!.classList.contains('toast'), 'ROOT CAUSE: the lane only sizes and places a .toast, and one without it never finds room. FIX: class toast in photoHint.ts.').toBe(true);
  });
  it('never comes up for someone who has used Photo Mode, or where it can\'t open', () => {
    photoHint(sceneOf('Boot'));
    expect(one('.photo-hint')).toBeNull();
    photosKnown();
    photoHint(sceneOf('Fishing'));
    expect(one('.photo-hint')).toBeNull();
  });
});

describe('the Controls guide', () => {
  it('lets the focus ring stop on every row, so the last ones of a long card can be reached', () => {
    openControlsGuide(document.body, 'grill.cook');
    const card = one('[data-step="grill.cook"]')!, rows = card.querySelectorAll('dl > *');
    expect(rows.length, 'The Beach Grill card has no rows.').toBeGreaterThan(5);
    expect([...rows].every((r) => r.hasAttribute('data-focus')), 'ROOT CAUSE: the ring walks whole cards, and one taller than the guide never shows its last rows. FIX: data-focus on each .cg-row in controlsGuide.ts.').toBe(true);
    one('.cg-back')!.click();
    expect(one('.cg-sheet')).toBeNull();
  });
});
