// @vitest-environment happy-dom
// What the title downloads, and what waits. The sizes of the built files are checked by scripts/smoke/startup.mjs.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join, normalize } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type Phaser from 'phaser';
import { AT_ONCE, FIRST, keyOf, REST, SCENES } from './sceneList';

/** The files a module pulls in with plain imports, so the ones that download with it. */
function closure(entry: string): Set<string> {
  const seen = new Set<string>(), go = (file: string) => {
    if (seen.has(file)) return;
    seen.add(file);
    for (const [, types, names, from] of readFileSync(file, 'utf8').matchAll(/^(?:import|export)\s+(type\s+)?([^;]*?from\s+)?'(\.[^']+)'/gm)) {
      if (types || /^\{(?:\s*type\s+\w+\s*,?)+\s*\}\s*from\s*$/.test(names ?? '')) continue;
      const path = normalize(join(dirname(file), from)), ts = [`${path}.ts`, `${path}/index.ts`].find((p) => existsSync(p));
      if (ts) go(ts);
    }
  };
  go(entry);
  return seen;
}

describe('what downloads before the title', () => {
  const early = closure('src/main.ts');
  it('is Boot and Title, and no other scene', () => {
    expect(AT_ONCE).toEqual(['Boot', 'Title']);
    expect([...early].filter((f) => /src\/scenes\/\w+Scene\.ts$/.test(f)).sort(), 'ROOT CAUSE: something the title needs imports a scene. FIX: load it in src/scenes/parts/.')
      .toEqual(['src/scenes/BootScene.ts', 'src/scenes/TitleScene.ts']);
  });
  it('no boat painters', () => {
    expect([...early].filter((f) => /ui\/(boatArt|boat\/(boatModels|decals|flagArt))\.ts$/.test(f)), "ROOT CAUSE: a boat's look was read through its painter. FIX: import it from src/ui/boat/boatLook.ts.").toEqual([]);
    expect(early).toContain('src/ui/boat/boatLook.ts');
  });
});

describe('the people painter', () => {
  it('stays behind the title', () => {
    expect([...closure('src/main.ts')].filter((f) => f.startsWith('src/ui/people/')), 'ROOT CAUSE: the title waits for the painter and the whole cast. FIX: import() it, like src/ui/lake/anglers.ts.').toEqual([]);
  });
});

describe('the scenes that come later', () => {
  it('are each in one part, and none is forgotten', async () => {
    const files = readdirSync('src/scenes').flatMap((f) => /^(\w+)Scene\.ts$/.exec(f)?.[1] ?? []), known = new Set(SCENES);
    expect(known.size).toBe(SCENES.length);
    // What the old box holds adds its own scenes.
    const box = readFileSync('src/ui/ending/index.ts', 'utf8');
    expect(files.filter((n) => !known.has(n) && !box.includes(`${n}Scene`)), 'ROOT CAUSE: a scene is in neither part, so goTo() waits for it for ever. FIX: add it to src/scenes/parts/rest.ts.').toEqual([]);
    const { FIRST_KEYS } = await import('../src/scenes/sceneLoader');
    expect([...FIRST_KEYS].sort()).toEqual(FIRST.map(keyOf).sort());
    expect(REST.map(keyOf)).toContain('Fishing');
  });
});

describe('fetching them', () => {
  const first = vi.fn(), rest = vi.fn();
  const scene = (key: string) => Object.assign(class {}, { key });
  const list = (names: string[]) => ({ scenes: names.map(keyOf).map(scene) });
  /** The scene list of a Phaser game, in drawing order. */
  const fakeGame = () => {
    const order: string[] = [], keys: Record<string, object> = {};
    return { order, game: { scene: { keys, add: (_: string, s: { key: string }) => { expect(keys[s.key]).toBeUndefined(); keys[s.key] = s; order.push(s.key); }, bringToTop: (k: string) => { order.splice(order.indexOf(k), 1); order.push(k); } } } as unknown as Phaser.Game };
  };
  beforeEach(() => {
    vi.resetModules();
    first.mockReset().mockImplementation(() => list(FIRST)); rest.mockReset().mockImplementation(() => list(REST));
    vi.doMock('../src/scenes/parts/first', () => first()); vi.doMock('../src/scenes/parts/rest', () => rest());
  });
  afterEach(() => { vi.doUnmock('../src/scenes/parts/first'); vi.doUnmock('../src/scenes/parts/rest'); document.head.replaceChildren(); });

  it('brings only what the scene needs, and the ones that open over it', async () => {
    const { fetchScene, sceneHere } = await import('../src/scenes/sceneLoader'), { game, order } = fakeGame();
    await fetchScene(game, 'UpgradeShop');
    expect([sceneHere(game, 'UpgradeShop'), sceneHere(game, 'FishJournal'), sceneHere(game, 'Fishing')]).toEqual([true, true, false]);
    expect(rest).not.toHaveBeenCalled();
    await Promise.all([fetchScene(game, 'Fishing'), fetchScene(game, 'Cooking')]);
    expect(order.length).toBe(FIRST.length + REST.length);
    expect(order.slice(-2), 'ROOT CAUSE: the logbook and replays open over other scenes and would be drawn under them. FIX: ON_TOP in sceneLoader.ts.').toEqual(['FishJournal', 'Cutscene']);
  });
  it('says when all of them can be started', async () => {
    const { allScenes, fetchAllScenes } = await import('../src/scenes/sceneLoader'), { game, order } = fakeGame();
    await fetchAllScenes(game); await allScenes;
    expect(order.length).toBe(FIRST.length + REST.length);
  });
  it.each([['answers', true, 1], ['is out of reach', false, 0]])('a script lost again after "Try again" reloads the page only when the site %s', async (_, ok, reloads) => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const reload = vi.spyOn(location, 'reload').mockImplementation(() => undefined), site = vi.fn(async () => ({ ok }));
    vi.stubGlobal('fetch', site);
    first.mockImplementation(() => { throw new Error('refused'); });
    const { waitForScene } = await import('../src/ui/dom/sceneWait'), { game } = fakeGame();
    const again = async () => { await vi.waitFor(() => expect(document.querySelector('[role="alertdialog"]')).toBeTruthy()); [...document.querySelectorAll('button')].find((b) => b.textContent === 'Try again')!.click(); };
    let over = false;
    const waiting = waitForScene(game, 'UpgradeShop', () => over);
    await vi.waitFor(() => expect(document.querySelector('[role="alertdialog"]')).toBeTruthy());
    expect([site, reload].map((f) => f.mock.calls.length)).toEqual([0, 0]);
    await again();
    await vi.waitFor(() => expect(site).toHaveBeenCalledOnce());
    await vi.waitFor(() => expect(document.querySelector('[role="alertdialog"]')).toBeTruthy());
    expect(reload).toHaveBeenCalledTimes(reloads);
    over = true;
    await again();
    expect(await waiting).toBe(false);
    vi.unstubAllGlobals(); vi.restoreAllMocks();
  });
  it('asks again after a failure, for the stylesheet too', async () => {
    const { settings } = (window as unknown as { happyDOM: { settings: { handleDisabledFileLoadingAsSuccess: boolean } } }).happyDOM;
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const { fetchAllScenes, fetchScene, sceneHere } = await import('../src/scenes/sceneLoader'), { game } = fakeGame();
    const failed = Object.assign(document.createElement('link'), { rel: 'stylesheet', href: `${location.origin}/assets/first.css` });
    const lost = new Promise((ok) => failed.addEventListener('error', ok));
    document.head.append(failed);
    await lost;
    await expect(fetchScene(game, 'Transition')).rejects.toThrow('did not arrive');
    expect([sceneHere(game, 'Transition'), document.querySelectorAll('link').length]).toEqual([false, 1]);
    settings.handleDisabledFileLoadingAsSuccess = true;
    await fetchAllScenes(game);
    settings.handleDisabledFileLoadingAsSuccess = false;
    expect([sceneHere(game, 'Transition'), sceneHere(game, 'Fishing'), document.querySelectorAll('link').length]).toEqual([true, true, 1]);
    vi.restoreAllMocks();
  });
});
