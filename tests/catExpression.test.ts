// Spec 02b, Part 4: the cat's five expressions.
import { beforeEach, describe, expect, it } from 'vitest';
import v10Save from './fixtures/save-v10.json';
import { BREEDS, DEFAULT_CAT, EXPRESSIONS, type CatCosmetics } from '../src/config/catCosmeticsData';
import { SAVE_KEY } from '../src/config/gameConfig';
import { state } from '../src/state/GameState';
import { SaveSystem } from '../src/state/SaveSystem';
import { buildCat, paintCat, QUEEN, REST, type CatView } from '../src/ui/cat/paintCat';

const faces = EXPRESSIONS.map((_, i) => i);
const picture = (look: Partial<CatCosmetics>, view: Partial<CatView> = {}) => {
  const s = paintCat(buildCat({ ...DEFAULT_CAT, ...look }), { ...REST, ...view });
  return `${s.ox},${s.oy},${s.px.w}:${Array.from(s.px.data).join()}`;
};

beforeEach(() => { localStorage.clear(); state.newGame(); });

describe('the five faces', () => {
  it('are Normal, Happy, Angry, Grumpy and Big Eyes', () => { expect(EXPRESSIONS.map((e) => e.name)).toEqual(['Normal', 'Happy', 'Angry', 'Grumpy', 'Big Eyes']); });

  it.each(BREEDS.map((b, breed) => [b.name, breed] as const))('each look different on a %s from the front', (_, breed) => {
    expect(new Set(faces.map((expression) => picture({ breed, expression }))).size).toBe(EXPRESSIONS.length);
  });

  it('are kept apart when cats are cached', () => {
    expect(new Set(faces.map((expression) => buildCat({ ...DEFAULT_CAT, expression }).key)).size).toBe(EXPRESSIONS.length);
  });

  it.each([
    ['a blink', { eyes: 'shut' }],
    ['the start of a blink', { eyes: 'half' }],
    ['sleep', { body: 'nap', eyes: 'shut' }],
    ['petting', { eyes: 'happy', blush: true }],
    ['a startle', { eyes: 'wide' }],
  ] as [string, Partial<CatView>][])('%s looks the same whatever the expression, which returns after', (_, view) => {
    const resting = faces.map((expression) => picture({ expression }));
    expect(new Set(faces.map((expression) => picture({ expression }, view))).size).toBe(1);
    expect(faces.map((expression) => picture({ expression }))).toEqual(resting);
  });

  it('Normal is the face the cat always had, and other cats have none', () => {
    const { expression: _none, ...before } = buildCat(DEFAULT_CAT) as ReturnType<typeof buildCat> & { expression?: unknown };
    expect(Array.from(paintCat(before, REST).px.data)).toEqual(Array.from(paintCat(buildCat(DEFAULT_CAT), REST).px.data));
    expect((QUEEN as { expression?: unknown }).expression).toBeUndefined();
  });
});

describe('saves', () => {
  const load = (save: unknown) => { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); expect(SaveSystem.load()).toBe(true); };

  it('a save from the version before keeps its progress and cat, with a Normal face', () => {
    load(v10Save);
    expect([state.day, state.money, state.boatLevel, state.rodLevel, state.grillLevel]).toEqual([v10Save.day, v10Save.money, v10Save.boatLevel, v10Save.rodLevel, v10Save.grillLevel]);
    expect(state.rivalRaces).toEqual(v10Save.rivalRaces);
    expect(state.catCosmetics).toEqual({ ...v10Save.catCosmetics, expression: 0 });
  });

  it('a picked face survives a save and a load, and a broken one becomes Normal', () => {
    load(v10Save);
    state.catCosmetics.expression = 3;
    SaveSystem.save();
    state.newGame();
    expect(SaveSystem.load()).toBe(true);
    expect(state.catCosmetics.expression).toBe(3);
    for (const bad of [-1, 5, 1.5, 'grumpy', null]) {
      load({ ...v10Save, version: 11, catCosmetics: { ...v10Save.catCosmetics, expression: bad } });
      expect(state.catCosmetics.expression).toBe(0);
    }
  });
});
