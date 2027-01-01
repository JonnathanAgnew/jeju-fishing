// The Harbor's HTML on a made-up scene, for tests.
import { vi } from 'vitest';
import { mountShopOverlay, type ShopActions, type ShopOverlay } from '../src/ui/dom/shopOverlay';
import { fakeScene } from './fakeScene';

vi.mock('../src/ui/shop/harborArt', async (real) => ({ ...await real<object>(), snapshotBoat: () => undefined, snapshotRod: () => undefined }));
vi.mock('../src/ui/shop/grillPreview', () => ({ snapshotGrill: () => undefined }));

export const nameOf = (b: Element): string => b.getAttribute('aria-label') ?? b.textContent!;

export interface Harbor { ui: ShopOverlay; act: Record<keyof ShopActions, ReturnType<typeof vi.fn>>; leave(): void }
export function harbor(): Harbor {
  Object.defineProperty(document, 'fonts', { configurable: true, value: { ready: new Promise(() => undefined) } });
  const { scene } = fakeScene(), leaving: (() => void)[] = [];
  Object.assign(scene, { scene: { key: 'UpgradeShop' }, game: { canvas: document.createElement('canvas') } });
  scene.events.once = ((_: string, f: () => void) => { leaving.push(f); return scene.events; }) as never;
  const act = new Proxy({}, { get: (o: Record<string, unknown>, k: string) => (o[k] ??= vi.fn(() => true)) }) as Harbor['act'];
  act.catPlay = Object.assign(vi.fn(), { yarnOut: false, laser: false, treat: vi.fn(), press: vi.fn(), letGo: vi.fn(), toggleYarn: vi.fn(), setLaser: vi.fn() });
  const ui = mountShopOverlay(scene, act as unknown as ShopActions);
  return { ui, act, leave() { for (const f of leaving) f(); document.getElementById('ui-root')?.replaceChildren(); } };
}
