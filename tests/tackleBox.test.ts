// Spec 04 (docs/specs/04-palawan-ending.md): the old box, what opens it, and what it never changes.
import { readFileSync } from 'node:fs';
import { beforeEach, describe, expect, it } from 'vitest';
import v12Save from './fixtures/save-v12.json';
import { secretsIn, stringsIn } from './secretWords';
import { COVE, CREDITS, INSCRIPTION, INSCRIPTION_LINES, PHOTO, PHOTO_VIEW, SKIP_HOLD_SEC, VOYAGE_SHOTS } from '../src/config/endingData';
import { SAVE_KEY } from '../src/config/gameConfig';
import { OLD_BOX } from '../src/config/oldBoxData';
import { SAVE_VERSION, state, type GameState } from '../src/state/GameState';
import { migrate, SaveSystem } from '../src/state/SaveSystem';
import { CoveWalk } from '../src/systems/CoveWalk';
import { PIER_UNLOCKS, pierActivities } from '../src/systems/PierActivities';
import { boxOpen, castOff, checkBox, goAshore } from '../src/systems/TackleBox';
import { HoldToSkip, VOYAGE_SEC, voyageAt } from '../src/systems/Voyage';

const FINISHED = { truckOwned: true, sushiOwned: true, boatLevel: 6, rodLevel: 6, rivalsPassed: [0, 1, 2, 3], rating: 4.5 };
const finish = (over: Partial<GameState> = {}) => Object.assign(state, FINISHED, over);
function loadSave(save: unknown): boolean {
  localStorage.setItem(SAVE_KEY, JSON.stringify(save));
  return SaveSystem.load();
}
/** Closing the page and pressing Continue. */
function reload(): void {
  SaveSystem.save();
  state.newGame();
  expect(SaveSystem.load()).toBe(true);
}
/** All of the save except where the box and Continue stand. */
function progress(): string {
  const { oldBox: _box, resumeAt: _at, ...rest } = state.toSave();
  return JSON.stringify(rest);
}

beforeEach(() => { localStorage.clear(); state.newGame(); });

describe('the inscription', () => {
  const EXACT = 'Let’s Retire here together… 20 Feb 2020';
  it('is exact, character by character', () => {
    expect([...INSCRIPTION]).toEqual([...EXACT]);
    expect(INSCRIPTION.codePointAt(3)).toBe(0x2019);
    expect(INSCRIPTION.codePointAt(26)).toBe(0x2026);
  });
  it('is the same text when it is written over two lines', () => {
    expect(INSCRIPTION_LINES.join(' ')).toBe(EXACT);
  });
});

describe('when the box opens', () => {
  it('is shut on Day 1', () => {
    checkBox(state);
    expect([state.day, state.oldBox, boxOpen(state)]).toEqual([1, 'shut', false]);
  });

  const missing: [string, Partial<GameState>][] = [
    ['no Food Truck', { truckOwned: false }],
    ['no restaurant', { sushiOwned: false }],
    ['Boat at Lv.5', { boatLevel: 5 }],
    ['Rod at Lv.5', { rodLevel: 5 }],
    ...[0, 1, 2, 3].map((i): [string, Partial<GameState>] => [`rival ${i + 1} not passed`, { rivalsPassed: [0, 1, 2, 3].filter((r) => r !== i) }]),
    ['a rating of 4.4', { rating: 4.4 }],
  ];
  it.each(missing)('stays shut with %s', (_, over) => {
    finish(over);
    checkBox(state);
    expect(state.oldBox).toBe('shut');
  });

  it('opens when everything is met, and stays open after the rating drops to 1', () => {
    finish();
    expect(state.oldBox).toBe('shut');
    checkBox(state);
    expect(state.oldBox).toBe('open');
    state.rating = 1;
    checkBox(state);
    reload();
    checkBox(state);
    expect([state.rating, state.oldBox]).toEqual([1, 'open']);
  });
});

describe('sailing', () => {
  it('changes no money, day, rating, journal or gear, however often you sail', () => {
    finish({ money: 4321, day: 52, rating: 4.8 });
    const before = progress();
    checkBox(state);
    for (let trip = 0; trip < 2; trip++) {
      castOff(state);
      expect(progress()).toBe(before);
      goAshore(state);
      expect([progress(), state.oldBox, state.resumeAt]).toEqual([before, 'sailed', 'shore']);
      state.resumeAt = 'harbor';
      checkBox(state);
      expect([progress(), state.oldBox]).toEqual([before, 'sailed']);
    }
  });

  it('quitting partway and continuing returns to the Harbor with the box open', () => {
    finish();
    checkBox(state);
    castOff(state);
    reload();
    expect([state.resumeAt, state.oldBox]).toEqual(['harbor', 'open']);
  });

  it('quitting at the far shore and continuing goes back there', () => {
    finish();
    checkBox(state);
    goAshore(state);
    reload();
    expect([state.resumeAt, state.oldBox]).toEqual(['shore', 'sailed']);
  });

  it('a save can only wake up on the shore after sailing there', () => {
    for (const oldBox of ['shut', 'open', undefined, 'ajar']) {
      expect(loadSave({ ...v12Save, version: SAVE_VERSION, oldBox, resumeAt: 'shore' })).toBe(true);
      expect(state.resumeAt).toBe('morning');
    }
  });

  it('runs dusk, window, night, dawn in order and ends when its time is up', () => {
    const seen: string[] = [];
    for (let t = 0; t < VOYAGE_SEC; t += 0.25) {
      const at = voyageAt(t);
      expect(at.k).toBeGreaterThanOrEqual(0);
      expect(at.k).toBeLessThanOrEqual(1);
      expect(at.done).toBe(false);
      if (seen.at(-1) !== at.shot) seen.push(at.shot);
    }
    expect(seen).toEqual(VOYAGE_SHOTS.map((s) => s.id));
    expect(voyageAt(VOYAGE_SEC).done).toBe(true);
    expect([voyageAt(0).veil, voyageAt(VOYAGE_SEC).veil]).toEqual([1, 1]);
  });

  it('skips only after an unbroken two-second hold', () => {
    expect(SKIP_HOLD_SEC).toBe(2);
    const hold = new HoldToSkip();
    for (let i = 0; i < 10; i++) { expect(hold.step(1.9, true)).toBe(false); hold.step(0.016, false); }
    expect(hold.step(1.0, true)).toBe(false);
    expect(hold.step(1.0, true)).toBe(true);
  });
});

describe('the secret', () => {
  it('no text in the Journal, reviews, pier unlocks, shop or any other game data gives it away', () => {
    const modules = import.meta.glob<Record<string, unknown>>('../src/config/*.ts', { eager: true });
    const checked = Object.keys(modules).filter((f) => !f.endsWith('/endingData.ts'));
    expect(checked.length).toBeGreaterThan(20);
    for (const file of checked) expect(stringsIn(modules[file]).flatMap(secretsIn), file).toEqual([]);
    for (const day of [1, 10, 30]) {
      finish({ day });
      expect(stringsIn([PIER_UNLOCKS, pierActivities()]).flatMap(secretsIn)).toEqual([]);
    }
  });

  it('the shut box says one plain line', () => {
    expect(OLD_BOX.shutLine).toBe('Rusted shut. Something slides around inside.');
    expect(secretsIn(OLD_BOX.shutLine)).toEqual([]);
  });

  it('a save file never gives it away', () => {
    expect(secretsIn(JSON.stringify(state.toSave()))).toEqual([]);
    finish();
    checkBox(state);
    expect(state.toSave().oldBox).toBe('open');
    expect(secretsIn(JSON.stringify(state.toSave()))).toEqual([]);
  });

  it('the word list catches what it should and lets "Retired" through', () => {
    for (const t of ['PALAWAN', 'Tackle box', 'a retirement', '20 Feb 2020', 'to retire here']) expect(secretsIn(t), t).toHaveLength(1);
    expect(secretsIn('Retired captain, tired of retiring')).toEqual([]);
  });

  it('the credits never say who the photo is from', () => {
    expect(stringsIn(CREDITS).join(' ')).not.toMatch(/polaroid|photo|necklace|2020/i);
  });
});

describe('saves', () => {
  it('a v12 save loads with its progress intact and the box shut', () => {
    expect(v12Save.version).toBe(12);
    expect(loadSave(v12Save)).toBe(true);
    for (const k of ['day', 'money', 'boatLevel', 'rodLevel', 'grillLevel', 'rating', 'truckOwned', 'sushiOwned', 'hasFullBar', 'tonightLocation', 'shrimpStock', 'resumeAt'] as const) {
      expect(state[k], k).toBe(v12Save[k]);
    }
    expect(state.rivalsPassed).toEqual(v12Save.rivalsPassed);
    checkBox(state);
    expect([state.oldBox, state.toSave().version]).toEqual(['shut', SAVE_VERSION]);
  });

  it('a v12 save that already meets every condition finds it open at the Harbor', () => {
    expect(loadSave({ ...v12Save, boatLevel: 6, rivalsPassed: [0, 1, 2, 3] })).toBe(true);
    expect(state.oldBox).toBe('shut');
    checkBox(state);
    expect(state.oldBox).toBe('open');
  });

  it('migrate() leaves an older save without a box of its own', () => {
    expect(migrate(v12Save).oldBox).toBeUndefined();
  });
});

describe('the cove', () => {
  it('walks between the jetty and the porch and never past them', () => {
    const w = new CoveWalk();
    for (let i = 0; i < 400; i++) w.step(0.05, -1);
    expect([w.x, w.y]).toEqual([COVE.walk.from, COVE.jetty.deck]);
    for (let i = 0; i < 400; i++) w.step(0.05, 1);
    expect([w.x, w.y]).toEqual([COVE.walk.to, COVE.house.floor]);
  });

  it('a click walks there first, then does it once', () => {
    const w = new CoveWalk();
    w.walkTo(COVE.spots.hammock, 'hammock');
    const reached: unknown[] = [];
    for (let i = 0; i < 400; i++) reached.push(w.step(0.05, 0));
    expect(reached.filter(Boolean)).toEqual(['hammock']);
    expect([w.x, w.near, w.mode]).toEqual([COVE.spots.hammock, 'hammock', 'stand']);
  });

  it('a fish waits on the line for as long as you like, and is never written down', () => {
    const before = progress(), w = new CoveWalk(() => 0);
    w.cast();
    expect(w.reel()).toBe(false);
    w.cast();
    for (let i = 0; i < 20000; i++) w.step(0.1, 0);
    expect([w.mode, w.bite]).toEqual(['fish', true]);
    expect(w.reel()).toBe(true);
    expect(progress()).toBe(before);
  });

  it('the photo is a piece of the view from the door, and you and the cat are out of the picture', () => {
    expect(PHOTO.x).toBeGreaterThanOrEqual(PHOTO_VIEW.x);
    expect(PHOTO.y).toBeGreaterThanOrEqual(PHOTO_VIEW.y);
    expect(PHOTO.x + PHOTO.w).toBeLessThanOrEqual(PHOTO_VIEW.x + PHOTO_VIEW.w);
    expect(PHOTO.y + PHOTO.h).toBeLessThanOrEqual(PHOTO_VIEW.y + PHOTO_VIEW.h);
    expect(COVE.spots.photo).toBeGreaterThan(PHOTO_VIEW.x + PHOTO_VIEW.w);
    expect(COVE.cat.foot - COVE.cat.nap, 'the sleeping cat is below the picture').toBeGreaterThanOrEqual(PHOTO.y + PHOTO.h);
  });
});

describe('the smoke run\'s search for the secret', () => {
  it('catches the words of the ending, and not a retired ferry captain', () => {
    const source = /const SECRET = \/(.+?)\/i;/.exec(readFileSync('scripts/verify-smoke.mjs', 'utf8'))![1], secret = new RegExp(source, 'i');
    for (const word of ['Palawan', 'retirement', 'Retire here', '20 Feb 2020']) expect(secret.test(word), `${word}. ROOT CAUSE: SECRET in verify-smoke.mjs was narrowed. FIX: put the word back.`).toBe(true);
    expect(secret.test('Retired ferry captain')).toBe(false);
  });
});
