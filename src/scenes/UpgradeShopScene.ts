// Harbor shop: boat/cooler and rod upgrades, plus locked Coming Soon locations.
// v0.3 Pass 4: a golden-hour boathouse dock in pixel art (src/ui/shop/harborArt.ts) under an HTML
// "Boathouse Lantern Glass" overlay (src/ui/dom/shopOverlay.ts). The overlay is removed on shutdown.
import Phaser from 'phaser';
import { BOATS, RODS } from '../config/upgradeData';
import { state } from '../state/GameState';
import { SaveSystem } from '../state/SaveSystem';
import { audio } from '../systems/AudioManager';
import { currentBoatLook } from '../ui/boatArt';
import { mountShopOverlay, type ShopOverlay } from '../ui/dom/shopOverlay';
import { createHarborDock, type HarborDock } from '../ui/shop/harborArt';
import { goTo, stopOverlays } from '../ui/widgets';

export class UpgradeShopScene extends Phaser.Scene {
  private dock!: HarborDock;
  private ui!: ShopOverlay;

  constructor() { super('UpgradeShop'); }

  create(): void {
    // Always come up live: input on, and Continue brings you back here if you quit from the Harbor.
    this.input.enabled = true;
    stopOverlays(this);
    state.resumeAt = 'harbor';
    SaveSystem.save();
    this.cameras.main.fadeIn(250, 23, 20, 28);
    audio.setAmbient('day');

    this.dock = createHarborDock(this);
    this.ui = mountShopOverlay(this, {
      buyBoat: () => this.buy('boat'),
      buyRod: () => this.buy('rod'),
      title: () => this.leave('Title'),
      fisher: () => this.leave('AvatarCustomize', { returnTo: 'UpgradeShop' }),
      boatLook: () => this.leave('BoatCustomize', { returnTo: 'UpgradeShop' }),
      journal: () => this.leave('FishJournal', { returnTo: 'UpgradeShop' }),
      headOut: () => {
        audio.click();
        state.resumeAt = 'morning';
        SaveSystem.save();
        goTo(this, 'Transition', { kind: 'morning', next: 'Fishing' });
      },
    });
  }

  private leave(key: string, data?: object): void {
    audio.click();
    SaveSystem.save();
    goTo(this, key, data);
  }

  /** Same rules and prices as before (upgradeData): next tier only, only if you can afford it. */
  private buy(kind: 'boat' | 'rod'): void {
    const list = kind === 'boat' ? BOATS : RODS;
    const level = kind === 'boat' ? state.boatLevel : state.rodLevel;
    const next = level < list.length ? list[level] : null;
    if (!next || state.money < next.cost) return;
    state.money -= next.cost;
    if (kind === 'boat') state.boatLevel += 1;
    else state.rodLevel += 1;
    SaveSystem.save();
    audio.click();
    audio.coin();
    if (kind === 'boat') this.dock.setBoatLook(currentBoatLook());
    this.dock.perkCat();
    this.ui.refresh();
    this.ui.celebrate();
  }
}
