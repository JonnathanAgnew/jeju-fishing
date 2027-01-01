// Every scene after the title arrives in two downloads, which start once the title is up. goTo() (ui/widgets.ts) asks for the
// one it needs and waits for it. Types and import() only: a plain import of a scene here would put it back in front of the title.
import type Phaser from 'phaser';

type SceneClass = new () => Phaser.Scene;
interface Part { load(): Promise<{ scenes: SceneClass[] }>; coming: Promise<void> | null; here: boolean }
const part = (load: Part['load']): Part => ({ load, coming: null, here: false });
const FIRST = part(() => import('./parts/first')), REST = part(() => import('./parts/rest'));

/** The keys in parts/first.ts. */
export const FIRST_KEYS: readonly string[] = ['UpgradeShop', 'Transition', 'AvatarCustomize', 'FishJournal', 'Cutscene'];
/** They open over a paused scene, so they draw last, in this order. */
const ON_TOP = ['FishJournal', 'Cutscene'];

/** The game's own stylesheets that didn't arrive. Vite asks for each one only once, so without this a second try would open the scene undressed. */
const deadStyles = new Set<HTMLLinkElement>();
if (typeof window !== 'undefined') {
  window.addEventListener('error', ({ target: el }) => {
    if (el instanceof HTMLLinkElement && el.rel === 'stylesheet' && el.href.startsWith(location.origin)) deadStyles.add(el);
  }, true);
}
const again = (old: HTMLLinkElement) => new Promise<void>((ok, fail) => {
  const link = old.cloneNode() as HTMLLinkElement;
  link.addEventListener('load', () => ok());
  link.addEventListener('error', () => fail(new Error(`${link.href} did not arrive`)));
  deadStyles.delete(old);
  old.replaceWith(link);
});
/** Shared by parts fetched together, which may want the same sheet. */
let mending: Promise<unknown> | null = null;
const mendStyles = (): Promise<unknown> => mending ??= Promise.all([...deadStyles].map(again)).finally(() => { mending = null; });

/** A script didn't arrive. Some browsers then refuse it for as long as the page is open, without asking the server again. */
export class LostScript extends Error {}
const load = (p: Part) => p.load().catch((err: unknown) => { throw deadStyles.size ? err : new LostScript(String(err)); });

let everyone!: () => void;
/** Resolves once every scene has been added to the game. */
export const allScenes = new Promise<void>((ok) => { everyone = ok; });

function fetchPart(game: Phaser.Game, p: Part): Promise<void> {
  return p.coming ??= (async () => {
    try {
      await mendStyles();
      const { scenes } = await load(p), manager = game.scene;
      // Without a key, Phaser uses the one the class gives itself.
      for (const s of scenes) manager.add('', s, false);
      for (const key of ON_TOP) manager.bringToTop(key);
      p.here = true;
      if (FIRST.here && REST.here) everyone();
    } catch (err) {
      p.coming = null;
      throw err;
    }
  })();
}

const partsOf = (key: string): Part[] => (FIRST_KEYS.includes(key) ? [FIRST] : [FIRST, REST]);

/** Can this scene start right now? The overlays have to be here as well, since any scene may open them. */
export const sceneHere = (game: Phaser.Game, key: string): boolean => Boolean(game.scene.keys[key]) && (key === 'Title' || FIRST.here);

/** Fetch what a scene needs. Rejects when it doesn't arrive, and then the next call asks for it again. */
export async function fetchScene(game: Phaser.Game, key: string): Promise<void> {
  if (!sceneHere(game, key)) await Promise.all(partsOf(key).map((p) => fetchPart(game, p)));
}

/** Fetch them all ahead of need, first the ones the title leads to. What fails is asked for again at the next scene change. */
export async function fetchAllScenes(game: Phaser.Game): Promise<void> {
  if (FIRST.here && REST.here) return;
  try {
    await fetchPart(game, FIRST);
    await fetchPart(game, REST);
  } catch { /* asked for again at the next scene change */ }
}
