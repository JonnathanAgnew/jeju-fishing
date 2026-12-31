// Spec 09, part 2 (docs/specs/09-photo-mode-trophy-wall-and-boat-customizer.md): the wall of Legendaries at the restaurant.
import { beforeEach, describe, expect, it } from 'vitest';
import v16Save from './fixtures/save-v16.json';
import { fakeScene, texturesIn } from './fakeScene';
import { LEGENDARIES } from '../src/config/fishData';
import { GameState, state } from '../src/state/GameState';
import { migrate } from '../src/state/SaveSystem';
import { recordCatch, statsOf } from '../src/systems/JournalSystem';
import { legendMounts, mountWords, recordLegend } from '../src/systems/LegendWall';
import { SushiBackdrop3D } from '../src/render3d/SushiBackdrop3D';
import { SushiCounterArt } from '../src/ui/sushi/counterArt';
import { BAR_AT, mountAt, OPENING, PLATE, SEAT_X, SHELF, SIDE_WINDOW, SUN, TROPHY_WALL } from '../src/ui/sushi/layout';
import { mountKey } from '../src/ui/sushi/trophyWallArt';

const GROUPER = 'goliath-grouper', SHARK = 'tiger-shark';
const names = LEGENDARIES.flatMap((l) => [l.name, l.shortName, l.id, ...l.id.split('-')]);
const wall = () => legendMounts(state.legendRecords);
const shown = (id: string) => wall()[LEGENDARIES.findIndex((l) => l.id === id)];

beforeEach(() => { state.newGame(); state.truckOwned = state.sushiOwned = true; });

describe('a record on the wall', () => {
  it('is replaced, with its day, by a heavier catch only', () => {
    const records = {};
    expect(recordLegend(records, GROUPER, 210, 12)).toBe(true);
    for (const [kg, day] of [[209.9, 13], [210, 14]]) expect(recordLegend(records, GROUPER, kg, day)).toBe(false);
    expect(records).toEqual({ [GROUPER]: { weight: 210, day: 12 } });
    expect(recordLegend(records, GROUPER, 210.1, 23)).toBe(true);
    expect(records).toEqual({ [GROUPER]: { weight: 210.1, day: 23 } });
  });

  it('is written by landing the fish, and always agrees with the logbook', () => {
    for (const [day, weightKg] of [[12, 305.4], [15, 290], [19, 305.4], [23, 412.7]]) {
      state.day = day;
      recordCatch(GROUPER, { weightKg });
      expect(state.legendRecords[GROUPER].weight).toBe(statsOf(GROUPER).maxWeightKg);
    }
    expect(shown(GROUPER)).toMatchObject({ weight: '412.7 kg', day: 'Day 23' });
  });

  it('is only kept for Legendaries, and only with a weight', () => {
    recordCatch('grouper', { weightKg: 30 });
    recordCatch(SHARK);
    expect(state.legendRecords).toEqual({});
  });

  it('survives a save and load', () => {
    state.day = 23;
    recordCatch(SHARK, { weightKg: 401.2 });
    const back = new GameState();
    back.fromSave(migrate(JSON.parse(JSON.stringify(state.toSave()))));
    expect(back.legendRecords).toEqual({ [SHARK]: { weight: 401.2, day: 23 } });
  });
});

describe('a save from the version before', () => {
  it('shows its 210 kg record and "Before the wall", until a heavier one is landed', () => {
    state.fromSave(migrate(JSON.parse(JSON.stringify(v16Save))));
    expect(shown(GROUPER)).toMatchObject({ name: 'Goliath Grouper', weight: '210 kg', day: 'Before the wall' });
    recordCatch(GROUPER, { weightKg: 200 });
    expect(shown(GROUPER)).toMatchObject({ weight: '210 kg', day: 'Before the wall' });
    recordCatch(GROUPER, { weightKg: 260.5 });
    expect(shown(GROUPER)).toMatchObject({ weight: '260.5 kg', day: `Day ${v16Save.day}` });
  });
});

describe('a Legendary that was never landed', () => {
  it('is a bare board with no name or hint', () => {
    expect(wall()).toEqual([null, null, null, null]);
    state.legendRecords = { [GROUPER]: { weight: 210, day: 12 } };
    expect(wall().filter(Boolean)).toHaveLength(1);
    expect(wall()).toHaveLength(LEGENDARIES.length);
    const said = `${JSON.stringify(mountWords(null))} ${mountKey(null)}`.toLowerCase();
    for (const n of names) expect(said).not.toContain(n.toLowerCase());
    expect(said).not.toMatch(/legend|catch|caught|land|\?\?\?|day \d|kg/);
  });
});

/** The named pictures each graphics mode hangs on its wall. */
const SETS: Record<string, () => string[]> = {
  '2D Lite': () => { const f = fakeScene(); new SushiCounterArt(f.scene, { fullBar: true, truck: null, trophies: wall() }); return f.textures; },
  '3D': () => { const s = new SushiBackdrop3D(); s.mount({ live: { dusk: 0 }, cat: { area: { x: 240, y: 60, w: 120, h: 60 }, paint: () => {} }, festival: null, fullBar: true, truck: null, wall: [], trophies: wall() }); return texturesIn(s.scene); },
};
describe.each(Object.keys(SETS))('the wall in %s', (mode) => {
  const hung = () => SETS[mode]().filter((k) => k.startsWith('trophy-mount'));

  it('holds four boards, bare until a Legendary is landed', () => {
    expect(hung()).toEqual(Array(4).fill(mountKey(null)));
    state.legendRecords = { [SHARK]: { weight: 388, day: 31 }, [GROUPER]: { weight: 210, day: null } };
    expect(hung().sort()).toEqual([mountKey(null), mountKey(null), mountKey(shown(GROUPER)), mountKey(shown(SHARK))].sort());
    for (const id of [GROUPER, SHARK]) expect(hung().some((k) => k.includes(id))).toBe(true);
  });

  it('hangs a heavier catch in place of the last one', () => {
    state.legendRecords = { [SHARK]: { weight: 388, day: 31 } };
    const before = hung();
    recordCatch(SHARK, { weightKg: 440 });
    expect(hung()).not.toEqual(before);
    expect(hung()).toHaveLength(4);
  });
});

describe('where the wall hangs', () => {
  /** World px. At Extra large the first guest's order tag, picked and with a drink, ends at 74. */
  const TAG_BOTTOM = 74, GUEST_HALF = 11;
  const { x, y, w, h } = TROPHY_WALL;

  it('is clear of the order tags, the guests, their plates, the side window, the bar and the sun', () => {
    expect(x).toBeGreaterThanOrEqual(OPENING.x);
    expect(y).toBeGreaterThan(TAG_BOTTOM);
    expect(y + h).toBeLessThanOrEqual(SHELF.y);
    expect(y + h).toBeLessThanOrEqual(PLATE.y - PLATE.h / 2 - 2);
    for (const s of SEAT_X) expect(s + GUEST_HALF <= x || s - GUEST_HALF >= x + w).toBe(true);
    for (const o of [SIDE_WINDOW, BAR_AT, { x: SUN.x - SUN.r, y: 0, w: SUN.r * 2, h: SHELF.y }]) {
      expect(o.x >= x + w || o.x + o.w <= x || o.y >= y + h || o.y + o.h <= y).toBe(true);
    }
  });

  it('keeps every board inside it, and none over another', () => {
    const at = LEGENDARIES.map((_, i) => mountAt(i));
    at.forEach((a, i) => {
      expect(a.x >= x && a.y >= y && a.x + a.w <= x + w && a.y + a.h <= y + h).toBe(true);
      for (const b of at.slice(i + 1)) expect(a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y).toBe(true);
    });
  });
});
