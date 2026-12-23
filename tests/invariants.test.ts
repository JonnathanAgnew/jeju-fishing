// The rules of the game that no feature may break. This file is locked: lines may be added, but changing or
// removing one needs the owner's approval (scripts/check-repo.mjs). If a test here fails, fix the game.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import v6Save from './fixtures/save-v6.json';
import {
  ACCURACY_WEIGHTS, CRISPY_FLIP_TIP, DONENESS_ADJACENT_CREDIT, JUICE_TIP, MAX_SEATED_CUSTOMERS, MIN_PAYOUT_FRACTION,
  REEF_GARNISH_TIP, STREAK_BONUS_PER_PLATE, TIGHT_PACK_TIP, type Doneness,
} from '../src/config/cookingData';
import { CRAVING_MULTIPLIER } from '../src/config/fishData';
import { SAVE_KEY } from '../src/config/gameConfig';
import { SAVE_VERSION, state } from '../src/state/GameState';
import { migrate, SaveSystem } from '../src/state/SaveSystem';
import { GrillMinigame } from '../src/systems/GrillMinigame';
import { accuracy, payout, platePay, type Order, type PlateFacts } from '../src/systems/RatingSystem';

/** Load a stored save the way Continue does. */
function loadSave(save: unknown): boolean {
  localStorage.setItem(SAVE_KEY, JSON.stringify(save));
  return SaveSystem.load();
}
const progress = () => ({ day: state.day, money: state.money, boatLevel: state.boatLevel, rodLevel: state.rodLevel, grillLevel: state.grillLevel });

beforeEach(() => { localStorage.clear(); state.newGame(); });

describe('saves from older versions', () => {
  it('v6 keeps day, money, boat and rod, and starts on the first grill', () => {
    const { hallabongStock: _retired, ...save } = v6Save;
    expect(loadSave(save)).toBe(true);
    expect(progress()).toEqual({ day: 12, money: 640, boatLevel: 4, rodLevel: 3, grillLevel: 1 });
  });

  it('v6 leftover Hallabong Ade is bought out at $8 a glass, on top of the money', () => {
    expect(loadSave(v6Save)).toBe(true);
    expect(state.money).toBe(640 + 3 * 8);
  });

  it.each([1, 2, 3])('v7 keeps grill level %i', (grillLevel) => {
    const { hallabongStock: _retired, ...save } = v6Save;
    expect(loadSave({ ...save, version: 7, grillLevel })).toBe(true);
    expect(progress()).toEqual({ day: 12, money: 640, boatLevel: 4, rodLevel: 3, grillLevel });
  });

  it('every version from v4 up reaches the latest format with its progress', () => {
    for (let version = 4; version <= SAVE_VERSION; version++) {
      const { hallabongStock: _retired, ...save } = v6Save;
      expect(migrate({ ...save, version, grillLevel: 2 }).version).toBe(SAVE_VERSION);
      expect(loadSave({ ...save, version, grillLevel: 2 }), `v${version}`).toBe(true);
      expect(progress(), `v${version}`).toEqual({ day: 12, money: 640, boatLevel: 4, rodLevel: 3, grillLevel: 2 });
    }
  });

  it('v0.3 saves (no version) move up one boat and rod level', () => {
    expect(loadSave({ day: 5, money: 90, boatLevel: 2, rodLevel: 1 })).toBe(true);
    expect(progress()).toEqual({ day: 5, money: 90, boatLevel: 3, rodLevel: 2, grillLevel: 1 });
  });

  it('a save survives a save and load round trip', () => {
    loadSave({ ...v6Save, version: 7, grillLevel: 3 });
    const before = progress();
    SaveSystem.save();
    state.newGame();
    expect(SaveSystem.load()).toBe(true);
    expect(progress()).toEqual(before);
  });

  it('a v6 save with any one field missing or broken never throws and keeps the rest', () => {
    const core = ['day', 'money', 'boatLevel', 'rodLevel'] as const;
    const { hallabongStock: _retired, ...save } = v6Save;
    for (const key of Object.keys(save).filter((k) => k !== 'version')) {
      for (const bad of [undefined, null, 'junk', [], {}]) {
        expect(loadSave({ ...save, [key]: bad }), `${key} = ${JSON.stringify(bad)}`).toBe(true);
        for (const c of core) if (c !== key) expect(state[c], `${c} with ${key} = ${JSON.stringify(bad)}`).toBe(save[c]);
      }
    }
  });
});

describe('cooking payouts', () => {
  const order: Order = { tier: 4, species: 'grouper', doneness: 'Medium', seasoning: 'Plain', topping: 'Mayo' };
  const plate = (p: Partial<PlateFacts> = {}) =>
    platePay({ species: 'grouper', acc: 1, craving: false, doneness: 'Medium', streak: 0, tightPack: false, crispy: false, ...p }).pay;

  it('keeps the multipliers', () => {
    expect({ CRAVING_MULTIPLIER, STREAK_BONUS_PER_PLATE, TIGHT_PACK_TIP, CRISPY_FLIP_TIP, REEF_GARNISH_TIP, JUICE_TIP, MIN_PAYOUT_FRACTION, DONENESS_ADJACENT_CREDIT }).toEqual({
      CRAVING_MULTIPLIER: 2, STREAK_BONUS_PER_PLATE: 0.1, TIGHT_PACK_TIP: 0.1, CRISPY_FLIP_TIP: 0.05, REEF_GARNISH_TIP: 0.25,
      JUICE_TIP: { min: 7, max: 12 }, MIN_PAYOUT_FRACTION: 0.1, DONENESS_ADJACENT_CREDIT: 0.45,
    });
    expect(ACCURACY_WEIGHTS).toEqual({ doneness: 0.5, seasoning: 0.25, topping: 0.25 });
  });

  it('scores doneness 50%, seasoning 25% and topping 25%', () => {
    expect(accuracy(order, order)).toBe(1);
    expect(accuracy({ ...order, seasoning: 'Garlic & Herb' }, order)).toBe(0.75);
    expect(accuracy({ ...order, topping: 'None' }, order)).toBe(0.75);
    expect(accuracy({ ...order, doneness: 'Light Sear' }, order)).toBeCloseTo(0.725);
    expect(accuracy({ ...order, doneness: 'Burnt' }, order)).toBe(0);
  });

  it('doubles a craving and never pays a cooked plate under 10%', () => {
    expect(payout('grouper', 1, false, 'Medium')).toBe(112);
    expect(payout('grouper', 1, true, 'Medium')).toBe(224);
    expect(payout('grouper', 0, false, 'Medium')).toBe(11);
  });

  it('adds streak, Fresh-Packed and Crispy Flip together before multiplying', () => {
    expect(plate({ streak: 1 })).toBe(112);
    expect(plate({ streak: 2 })).toBe(123);
    expect(plate({ streak: 3 })).toBe(134);
    expect(plate({ tightPack: true })).toBe(123);
    expect(plate({ crispy: true })).toBe(118);
    expect(plate({ craving: true, streak: 3, tightPack: true, crispy: true })).toBe(302);
  });

  it('pays nothing for a Burnt plate, whatever the bonuses', () => {
    const doneness: Doneness = 'Burnt';
    expect(plate({ doneness, craving: true, tightPack: true, crispy: true })).toBe(0);
  });
});

describe('no customer patience timers', () => {
  it('still seats three guests', () => { expect(MAX_SEATED_CUSTOMERS).toBe(3); });

  it('ten minutes at the grill changes nothing but the heat', () => {
    const grill = new GrillMinigame(3);
    const slots = structuredClone(grill.slots);
    for (let i = 0; i < 12000; i++) grill.update(0.05);
    expect(grill.slots).toEqual(slots);
  });

  it('nothing at the grill is named after patience or a guest countdown', () => {
    const files = import.meta.glob<string>(
      ['../src/scenes/CookingScene.ts', '../src/systems/GrillMinigame.ts', '../src/systems/RatingSystem.ts', '../src/config/cookingData.ts', '../src/ui/dom/cookingOverlay.ts'],
      { query: '?raw', import: 'default', eager: true });
    expect(Object.keys(files)).toHaveLength(5);
    for (const [file, source] of Object.entries(files)) {
      const code = source.replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '');
      expect(code, file).not.toMatch(/patience|impatient|countdown|timeLeft|waitTime|guestTimer|orderTimer/i);
    }
  });
});

describe('2D Lite fallback', () => {
  /** A fresh graphicsMode module on a browser whose WebGL 2 draws with `renderer` (null = no WebGL 2). */
  async function boot(renderer: string | null, saved?: '2d' | '3d') {
    if (saved) localStorage.setItem('jeju-fishing-graphics', saved);
    const gl = { RENDERER: 1, getParameter: () => renderer, getExtension: () => null };
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(((kind: string) => (kind === 'webgl2' && renderer ? gl : null)) as never);
    vi.resetModules();
    return import('../src/render3d/graphicsMode');
  }
  afterEach(() => { vi.restoreAllMocks(); });

  it.each([undefined, '3d'] as const)('no WebGL 2 always means Lite (saved choice: %s)', async (saved) => {
    const g = await boot(null, saved);
    expect([g.getGraphicsMode(), g.liteReason()]).toEqual(['2d', 'no-webgl']);
  });

  it('a context that throws counts as no WebGL 2', async () => {
    const g = await boot(null);
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(() => { throw new Error('blocked'); });
    expect([g.getGraphicsMode(), g.liteReason()]).toEqual(['2d', 'no-webgl']);
  });

  it.each(['Google SwiftShader', 'llvmpipe (LLVM 17.0, 256 bits)', 'Microsoft Basic Render Driver'])('%s starts in Lite', async (renderer) => {
    const g = await boot(renderer);
    expect([g.getGraphicsMode(), g.liteReason()]).toEqual(['2d', 'software']);
  });

  it('a graphics card starts in 3D, and dropping to Lite tells the open scene once', async () => {
    const g = await boot('NVIDIA GeForce RTX 3060');
    expect([g.getGraphicsMode(), g.liteReason()]).toEqual(['3d', null]);
    const heard: string[] = [];
    g.onGraphicsMode((m) => heard.push(m));
    g.dropToLite();
    g.dropToLite();
    expect(heard).toEqual(['2d']);
    expect([g.getGraphicsMode(), g.liteReason()]).toEqual(['2d', 'slow']);
  });
});
