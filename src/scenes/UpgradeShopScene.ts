// Harbor shop: boat/cooler, rod and Beach Grill (v0.7) upgrades, plus locked Coming Soon locations.
// v0.3 Pass 4: a golden-hour boathouse dock in pixel art (src/ui/shop/harborArt.ts) under an HTML
// "Boathouse Lantern Glass" overlay (src/ui/dom/shopOverlay.ts). The overlay is removed on shutdown.
// v0.4: pettable pier cats with a 4-day routine (day % 4): Cooler Nap, Pier Stroll, Pier Fishing,
// Sunset Hangout (with his black-cat girlfriend). Debug: set `window.__catMode = 0..3` before entering
// the Harbor to force a routine.
import Phaser from 'phaser';
import { BOATS, GRILL_UPGRADES, RODS } from '../config/upgradeData';
import { state } from '../state/GameState';
import { SaveSystem } from '../state/SaveSystem';
import { ensureOrders } from '../systems/PierActivities';
import { audio } from '../systems/AudioManager';
import { currentBoatLook } from '../ui/boatArt';
import { mountShopOverlay, type ShopOverlay } from '../ui/dom/shopOverlay';
import { createHarborDock, type HarborDock } from '../ui/shop/harborArt';
import { goTo, onKey, stopOverlays } from '../ui/widgets';

export class UpgradeShopScene extends Phaser.Scene {
  dock!: HarborDock;
  private ui!: ShopOverlay;

  constructor() { super('UpgradeShop'); }

  /** `pier: true` reopens the Pier Activities sheet (coming back from a side game). */
  create(data?: { pier?: boolean }): void {
    // Always come up live: input on, and Continue brings you back here if you quit from the Harbor.
    this.input.enabled = true;
    stopOverlays(this);
    state.resumeAt = 'harbor';
    ensureOrders();
    SaveSystem.save();
    this.cameras.main.fadeIn(250, 23, 20, 28);
    audio.setAmbient('day');

    this.dock = createHarborDock(this, {
      catMode: UpgradeShopScene.catMode(),
      catHooks: { purr: (k) => audio.purr(k), meow: (k, v) => audio.meow(k, v) },
      catLook: state.catCosmetics,
    });
    this.ui = mountShopOverlay(this, {
      buyBoat: () => this.buy('boat'),
      buyRod: () => this.buy('rod'),
      buyGrill: () => this.buy('grill'),
      title: () => this.leave('Title'),
      fisher: () => this.leave('AvatarCustomize', { returnTo: 'UpgradeShop' }),
      boatLook: () => this.leave('BoatCustomize', { returnTo: 'UpgradeShop' }),
      cat: () => this.leave('CatCustomize', { returnTo: 'UpgradeShop' }),
      journal: () => this.leave('FishJournal', { returnTo: 'UpgradeShop' }),
      play: (key) => this.leave(key, { from: 'harbor' }),
      headOut: () => {
        audio.click();
        state.resumeAt = 'morning';
        SaveSystem.save();
        goTo(this, 'Transition', { kind: 'morning', next: 'Fishing' });
      },
    });
    if (data?.pier) this.ui.pier.open();
    onKey(this, (e) => { if (e.code === 'Escape') this.ui.pier.close(); });
  }

  /** Today's pier routine: `window.__catMode` (debug override) or day % 4. */
  static catMode(): number {
    const forced = (window as unknown as { __catMode?: unknown }).__catMode;
    return typeof forced === 'number' && Number.isFinite(forced) ? forced : state.day % 4;
  }

  private leave(key: string, data?: object): void {
    audio.click();
    SaveSystem.save();
    goTo(this, key, data);
  }

  /** Same rules and prices as before (upgradeData): next tier only, only if you can afford it. */
  private buy(kind: 'boat' | 'rod' | 'grill'): void {
    const next = kind === 'boat' ? BOATS[state.boatLevel] : kind === 'rod' ? RODS[state.rodLevel] : GRILL_UPGRADES[state.grillLevel];
    if (!next || state.money < next.cost) return;
    state.money -= next.cost;
    if (kind === 'boat') state.boatLevel += 1;
    else if (kind === 'rod') state.rodLevel += 1;
    else state.grillLevel = GRILL_UPGRADES[state.grillLevel].level;
    SaveSystem.save();
    audio.click();
    audio.coin();
    if (kind === 'boat') this.dock.setBoatLook(currentBoatLook());
    this.dock.perkCat();
    this.ui.refresh();
    this.ui.celebrate();
  }
}
