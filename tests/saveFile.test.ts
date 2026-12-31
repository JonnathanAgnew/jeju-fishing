// Saves as files: what goes out comes back the same, and a file that isn't a save changes nothing.
import { readdirSync, readFileSync } from 'node:fs';
import type Phaser from 'phaser';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SAVE_KEY } from '../src/config/gameConfig';
import { SAVE_FILE } from '../src/config/saveFileData';
import { GameState, SAVE_VERSION, state } from '../src/state/GameState';
import { SaveSystem } from '../src/state/SaveSystem';
import { goTo } from '../src/ui/widgets';
import { saveRows } from '../src/ui/dom/saveRows';
import { secretsIn } from './secretWords';

vi.mock('../src/ui/widgets', async (load) => ({ ...await load<object>(), goTo: vi.fn() }));

const FIXTURES = readdirSync('tests/fixtures').filter((f) => /^save-v\d+\.json$/.test(f));
const fixture = (name: string): string => JSON.stringify(JSON.parse(readFileSync(`tests/fixtures/${name}`, 'utf8')));
const stored = () => localStorage.getItem(SAVE_KEY);
const everything = () => JSON.stringify(Object.entries(localStorage).sort());
const good = (text: string): GameState => { const r = SaveSystem.readFile(text); if (!r.ok) throw new Error(r.why); return r.game; };

/** Empty the page, but keep the overlay's root, which is made once. */
const clear = () => { for (const el of [...document.body.children]) if (el.id === 'ui-root') el.replaceChildren(); else el.remove(); };

beforeEach(() => { localStorage.clear(); Object.assign(state, new GameState()); vi.spyOn(Math, 'random').mockReturnValue(0.4); });
afterEach(() => { vi.restoreAllMocks(); vi.mocked(goTo).mockClear(); clear(); });

describe('a save as a file', () => {
  it.each(FIXTURES)('%s goes out untouched and comes back as the same game', (name) => {
    localStorage.setItem(SAVE_KEY, fixture(name));
    const file = SaveSystem.exportFile(new Date('2026-05-01T08:00:00Z'))!, inside = JSON.parse(file.text);
    expect(inside).toMatchObject({ app: 'jeju-fishing', savedAt: '2026-05-01T08:00:00.000Z' });
    expect(JSON.stringify(inside.save)).toBe(fixture(name));
    expect(file.name).toBe(`jeju-fishing-day-${inside.save.day}.json`);

    const before = SaveSystem.peek()!.toSave();
    localStorage.clear();
    SaveSystem.replaceWith(good(file.text))!();
    expect(SaveSystem.peek()!.toSave()).toEqual(before);
    expect(state.toSave()).toEqual(before);
    expect(JSON.parse(stored()!).version).toBe(SAVE_VERSION);
  });
  it('a bare save is taken too, and one from before versions were kept', () => {
    expect(good(fixture('save-v6.json')).money).toBe(664);
    expect(good('{"day":3,"money":40,"boatLevel":1,"rodLevel":2}')).toMatchObject({ day: 3, boatLevel: 2, rodLevel: 3 });
  });
  it('there is nothing to export before the first save', () => { expect(SaveSystem.exportFile()).toBeNull(); });
  it('says when the running game has moved on', () => {
    state.day = 4; SaveSystem.save();
    expect(SaveSystem.exportFile()!.behind).toBe(false);
    state.money += 5;
    expect(SaveSystem.exportFile()!.behind).toBe(true);
  });
});

describe('a file that is not a save', () => {
  const v = (over: object) => JSON.stringify({ day: 3, money: 40, boatLevel: 1, rodLevel: 1, version: SAVE_VERSION, ...over });
  it.each([
    ['nothing', '', 'not-a-save'], ['words', 'hello', 'not-a-save'], ['null', 'null', 'not-a-save'], ['a number', '12', 'not-a-save'], ['a list', `[${v({})}]`, 'not-a-save'],
    ['other JSON', '{"name":"jeju","version":"1.0.0"}', 'not-a-save'], ['another app\'s file', `{"app":"other","save":${v({})}}`, 'not-a-save'], ['an empty one of ours', '{"app":"jeju-fishing"}', 'not-a-save'],
    ['a list inside ours', `{"app":"jeju-fishing","save":[${v({})}]}`, 'not-a-save'], ['words for money', v({ money: 'lots' }), 'not-a-save'], ['no such number', '{"day":1e999,"money":1,"boatLevel":1,"rodLevel":1}', 'not-a-save'],
    ['half a day', v({ day: 1.5 }), 'not-a-save'], ['a debt', v({ money: -5 }), 'not-a-save'], ['a broken rating', v({ rating: {} }), 'not-a-save'], ['a broken version', v({ version: 'x' }), 'not-a-save'],
    ['a later version', v({ version: SAVE_VERSION + 1 }), 'newer'], ['a later version in a file', `{"app":"jeju-fishing","save":${v({ version: SAVE_VERSION + 1 })}}`, 'newer'],
    ['a huge one', v({ junk: 'x'.repeat(SAVE_FILE.maxBytes) }), 'too-big'],
  ])('%s is refused, and nothing is written', (_, text, why) => {
    localStorage.setItem(SAVE_KEY, fixture('save-v12.json'));
    const before = everything(), live = JSON.stringify(state);
    expect(SaveSystem.readFile(text)).toEqual({ ok: false, why });
    expect([everything(), JSON.stringify(state)]).toEqual([before, live]);
  });
  it('values out of range are brought back into it', () => {
    const g = good(v({ boatLevel: 99, journal: 'none', boatArt: { 4: 'junk' }, regulars: 7, oldBox: 'half' }));
    expect(g).toMatchObject({ boatLevel: 6, boatArt: {}, regulars: {}, oldBox: 'shut' });
  });
});

describe('replacing the game', () => {
  const swap = () => { localStorage.setItem(SAVE_KEY, fixture('save-v6.json')); SaveSystem.load(); SaveSystem.save(); return good(fixture('save-v12.json')); };
  it('keeps the old one, and the running game can not write over the new one', () => {
    const next = swap(), old = stored();
    const release = SaveSystem.replaceWith(next)!;
    expect(localStorage.getItem(SAVE_FILE.replacedKey)).toBe(old);
    state.money = 1; SaveSystem.save();
    expect(stored()).toBe(JSON.stringify(next.toSave()));
    release();
    expect([state.day, state.money]).toEqual([next.day, next.money]);
    state.money += 1; SaveSystem.save();
    expect(JSON.parse(stored()!).money).toBe(next.money + 1);
    // And back again.
    SaveSystem.replaceWith(SaveSystem.replaced()!)!();
    expect(stored()).toBe(old);
    expect(SaveSystem.replaced()!.day).toBe(next.day);
  });
  it('a storage that refuses halfway leaves everything as it was', () => {
    const next = swap(), before = everything(), real = localStorage, old = stored();
    vi.stubGlobal('localStorage', {
      getItem: (k: string) => real.getItem(k), removeItem: (k: string) => real.removeItem(k),
      setItem: (k: string, val: string) => { if (k === SAVE_KEY && val !== old) throw new Error('full'); real.setItem(k, val); },
    });
    expect(SaveSystem.replaceWith(next)).toBeNull();
    vi.unstubAllGlobals();
    expect(everything()).toBe(before);
    state.money = 77; SaveSystem.save();
    expect(JSON.parse(stored()!).money).toBe(77);
  });
});

describe('the rows', () => {
  const settle = () => new Promise((ok) => { setTimeout(ok, 20); });
  const button = (name: string) => [...document.querySelectorAll('button')].find((b) => b.textContent === name)!;
  const open = () => {
    let shut = () => {};
    const scene = { scene: { key: 'UpgradeShop' }, sys: { isActive: () => true }, events: { once: (_: string, fn: () => void) => { shut = fn; } } } as unknown as Phaser.Scene;
    const leaving = vi.fn();
    document.body.append(...saveRows(scene, leaving));
    return { scene, leaving, shut: () => shut(), says: () => document.querySelector('.save-line')!.textContent! };
  };
  const pick = async (text: string) => {
    const input = document.querySelector<HTMLInputElement>('input[type=file]')!;
    Object.defineProperty(input, 'files', { configurable: true, value: [new File([text], 'save.json')] });
    input.dispatchEvent(new Event('change'));
    await settle();
  };

  it('a refused file says why, and asks nothing', async () => {
    localStorage.setItem(SAVE_KEY, fixture('save-v12.json'));
    const t = open(), before = everything();
    for (const [text, words] of [['[]', 'not a Jeju Fishing save'], [`{"version":${SAVE_VERSION + 1},"day":1}`, 'newer version'], ['x'.repeat(SAVE_FILE.maxBytes + 1), 'too big']]) {
      await pick(text);
      expect(t.says()).toContain(words);
      expect(secretsIn(t.says())).toEqual([]);
    }
    expect([document.querySelector('.save-ask'), everything()]).toEqual([null, before]);
  });
  it('asks first with both games, and Keep changes nothing', async () => {
    localStorage.setItem(SAVE_KEY, fixture('save-v6.json'));
    const t = open(), before = everything();
    await pick(fixture('save-v12.json'));
    const ask = document.querySelector<HTMLElement>('.save-ask')!, next = good(fixture('save-v12.json'));
    expect(ask.textContent).toContain('Day 12, $664');
    expect(ask.textContent).toContain(`Day ${next.day}, $${next.money.toLocaleString('en-US')}`);
    expect([...ask.querySelectorAll('[data-foot]')].map((b) => [b.getAttribute('data-foot'), b.textContent])).toEqual([['back', 'Keep this game'], ['main', 'Replace']]);
    button('Keep this game').click(); await settle();
    expect([document.querySelector('.save-ask'), everything()]).toEqual([null, before]);
    expect(goTo).not.toHaveBeenCalled();
    expect(t.leaving).not.toHaveBeenCalled();
  });
  it('Replace writes it and starts over at the title', async () => {
    localStorage.setItem(SAVE_KEY, fixture('save-v6.json'));
    const t = open();
    await pick(fixture('save-v12.json'));
    button('Replace').click(); await settle();
    expect(t.leaving).toHaveBeenCalledOnce();
    expect(goTo).toHaveBeenCalledWith(t.scene, 'Title');
    t.shut();
    expect(state.day).toBe(good(fixture('save-v12.json')).day);
    clear(); open();
    expect(button('Bring back Day 12, $664')).toBeTruthy();
  });
});
