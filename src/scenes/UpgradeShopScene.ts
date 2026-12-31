// Harbor shop: boat/cooler, rod and Beach Grill (v0.7) upgrades, the Fruit Juicer Stand (v0.8), the pier
// buttons (Special Orders, pots, Pier Activities), and the Locations strip: buy the Food Truck, the Pier Sunset
// Restaurant and their add-ons, and pick where tonight is served. Esc or P pauses.
// v0.3 Pass 4: a golden-hour boathouse dock in pixel art (src/ui/shop/harborArt.ts) under an HTML
// "Boathouse Lantern Glass" overlay (src/ui/dom/shopOverlay.ts). The overlay is removed on shutdown.
// v0.4: pettable pier cats with a 4-day routine (day % 4): Cooler Nap, Pier Stroll, Pier Fishing,
// Sunset Hangout (with his black-cat girlfriend). Debug: set `window.__catMode = 0..3` before entering
// the Harbor to force a routine. Treats, the laser, the yarn ball and petting (spec 09c) go through `catPlay`.
import Phaser from 'phaser';
import { HARBOR_HOMES, HARBOR_STRIP, HARBOR_STRIP_3D } from '../config/catCareData';
import { BOATS, GRILL_UPGRADES, JUICER, RODS } from '../config/upgradeData';
import { OLD_BOX } from '../config/oldBoxData';
import { state } from '../state/GameState';
import { SaveSystem } from '../state/SaveSystem';
import { buyLocation } from '../systems/Cutscene';
import { buySmoothieStation, chooseLocation } from '../systems/FoodTruck';
import { buyFullBar } from '../systems/SushiCounter';
import { ensureOrders, pierActivities } from '../systems/PierActivities';
import { boxOpen, checkBox } from '../systems/TackleBox';
import { audio } from '../systems/AudioManager';
import { catLookOf, trotsOver } from '../systems/CatCare';
import { CatPlay } from '../ui/cat/catPlay';
import { PauseMenu } from '../ui/PauseMenu';
import { currentBoatLook } from '../ui/boatArt';
import { mountShopOverlay, type ShopOverlay } from '../ui/dom/shopOverlay';
import { showUnlockNews } from '../ui/dom/unlockToast';
import { showLine } from '../ui/dom/dockLine';
import { openOldBox, withOldBox } from '../ui/oldBox';
import type { KeepSheet } from '../ui/ending';
import { createSurfboardModal } from '../ui/SurfboardCustomizeModal';
import { createHarborDock, type HarborDock } from '../ui/shop/harborArt';
import { festivalDress } from '../ui/festival/state';
import { goTo, onKey, stopOverlays } from '../ui/widgets';
import { attachBackdrop, backdropModule, captureArt, showArt, type BackdropHandle } from '../render3d/backdrop';
import type { HarborBackdrop3D, HarborEvening, HarborState } from '../render3d/HarborBackdrop3D';

const HARBOR_3D = backdropModule<HarborState>(() => import('../render3d/HarborBackdrop3D').then((m) => m.HarborBackdrop3D));

/** A friend sits where he is for a moment, then trots over. */
const GREET_AFTER_MS = 900;

export class UpgradeShopScene extends Phaser.Scene {
  dock!: HarborDock;
  catPlay!: CatPlay;
  private ui!: ShopOverlay;
  private set3d!: BackdropHandle<HarborState, HarborBackdrop3D>;
  private pause!: PauseMenu;
  /** The last pier scene opened from here (kept across visits). */
  private lastPlayed = '';
  /** Closes the old box while it is open; null while it is shut. */
  /** Another hour for the 3D set, and the sheet behind the extra button. Null for most players. */
  private evening: HarborEvening | null = null;
  private keeps: KeepSheet | null = null;
  private closeBox: (() => boolean) | null = null;

  constructor() { super('UpgradeShop'); }

  /**
   * Coming back from a pier scene: `pots: true` reopens the pots sheet. `pier: true` reopens Pier
   * Activities, but only after one of its own side games.
   */
  create(data?: { pier?: boolean; pots?: boolean }): void {
    // Always come up live: input on, and Continue brings you back here if you quit from the Harbor.
    this.input.enabled = true;
    stopOverlays(this);
    state.resumeAt = 'harbor';
    ensureOrders();
    checkBox(state);
    SaveSystem.save();
    this.cameras.main.fadeIn(250, 23, 20, 28);
    audio.setAmbient('day');

    const festival = festivalDress(state.day);
    const catMode = UpgradeShopScene.catMode();
    this.catPlay = this.makeCatPlay(catMode);
    const art = captureArt(this, () => createHarborDock(this, {
      festival,
      catMode,
      play: this.catPlay,
      catHooks: { purr: (k) => audio.purr(k), meow: (k, v) => { if (!this.pause.paused) audio.meow(k, v); } },
      catLook: catLookOf(state),
      boxOpen: boxOpen(state),
    }));
    this.dock = art.result;
    this.evening = null;
    withOldBox(this, (box) => { this.dock.wear(box.dockEvening); this.evening = box.setEvening(); this.set3d?.sync(); });
    this.set3d = attachBackdrop<HarborState, HarborBackdrop3D>(this, {
      module: HARBOR_3D,
      state: () => ({ mode: 'harbor', evening: this.evening, lanterns: state.keepsakes.lanterns, boat: currentBoatLook(), rodLevel: state.rodLevel, avatar: state.avatar, surfboard: state.lastSurfboard, boards: state.savedSurfboards, cats: this.dock.cats, boxOpen: boxOpen(state), festival }),
      on3d: (on) => {
        showArt(this, art.objects, !on);
        Object.assign(this.catPlay.spot.strip, !on ? HARBOR_STRIP : catMode % 4 === 2 ? HARBOR_STRIP_3D.mirrored : HARBOR_STRIP_3D.plain);
      },
    });
    this.pet3d();
    if (trotsOver(state)) this.time.delayedCall(GREET_AFTER_MS, () => { const { x0, x1 } = this.catPlay.spot.strip; if (!this.catPlay.chase.busy) this.catPlay.chase.greet(x0 + (x1 - x0) * 0.35); });
    this.watchBox();
    const boards = createSurfboardModal(this, { changed: () => { this.dock.syncBoards(); this.set3d.sync(); } });
    this.ui = mountShopOverlay(this, {
      surfboards: () => { audio.click(); boards.open(); },
      buyBoat: () => this.buy('boat'),
      buyRod: () => this.buy('rod'),
      buyGrill: () => this.buy('grill'),
      buyJuicer: () => this.buy('juicer'),
      buyTruck: () => this.buyPlace('truck'),
      paintTruck: () => this.leave('TruckStudio'),
      buySmoothie: () => { if (buySmoothieStation(state)) this.bought(); },
      buySushi: () => this.buyPlace('sushi'),
      buyFullBar: () => { if (buyFullBar(state)) this.bought(); },
      pickLocation: (loc) => {
        if (state.tonightLocation === loc || !chooseLocation(state, loc)) return;
        audio.click();
        SaveSystem.save();
        this.ui.refresh();
      },
      title: () => this.leave('Title'),
      fisher: () => this.leave('AvatarCustomize', { returnTo: 'UpgradeShop' }),
      boatLook: () => this.leave('BoatCustomize', { returnTo: 'UpgradeShop' }),
      cat: () => this.leave('CatCustomize', { returnTo: 'UpgradeShop' }),
      journal: () => this.leave('FishJournal', { returnTo: 'UpgradeShop' }),
      play: (key) => { this.lastPlayed = key; this.leave(key, { from: 'harbor' }); },
      catPlay: this.catPlay,
      catLive: () => this.input.enabled && !this.pause.paused && !this.closeBox && !boards.isOpen && !this.keeps?.isOpen && !this.ui.pier.activities.isOpen && !this.ui.pier.pots.isOpen,
      spent: () => { SaveSystem.save(); audio.click(); audio.coin(); this.ui.refresh(); this.ui.celebrate(); },
      headOut: () => {
        audio.click();
        state.resumeAt = 'morning';
        SaveSystem.save();
        goTo(this, 'Transition', { kind: 'morning', next: 'Fishing' });
      },
    });
    this.keeps = null;
    withOldBox(this, (box) => { this.keeps = box.openKeepsakes(this, this.ui.nav, () => this.bought()); });
    this.pause = new PauseMenu(this, () => this.input.enabled && !this.closeBox, this.ui.pauseSlot);
    const { activities, pots } = this.ui.pier;
    if (data?.pots) pots.open();
    else if (data?.pier && pierActivities().some((a) => a.scene === this.lastPlayed)) activities.open();
    showUnlockNews(this);
    onKey(this, (e) => {
      // Esc closes whatever is open first; with nothing open it pauses.
      if (e.code === 'Escape' && !this.pause.paused && (this.closeBox?.() || this.keeps?.close() || boards.close() || activities.close() || pots.close())) return;
      if (e.code === 'Escape' || e.code === 'KeyP') this.pause.toggle();
    });
  }

  /** Today's pier routine: `window.__catMode` (debug override) or day % 4. */
  static catMode(): number {
    const forced = (window as unknown as { __catMode?: unknown }).__catMode;
    return typeof forced === 'number' && Number.isFinite(forced) ? forced : state.day % 4;
  }

  /** The cat's strip is the finger dock in 2D and the open pier in 3D, so 3D maps the pointer onto the plane he stands on. */
  private makeCatPlay(mode: number): CatPlay {
    return new CatPlay(this, {
      strip: { ...HARBOR_STRIP }, home: HARBOR_HOMES[((Math.floor(mode) % 4) + 4) % 4], floor: 176, reach: { up: 34, down: 14 }, naps: false,
      toSpot: (x, y) => this.set3d.current?.toStrip(x, y) ?? { x, y },
      toScreen: (x, y) => this.set3d.current?.fromStrip(x, y) ?? { x, y },
      changed: () => { SaveSystem.save(); this.ui.refreshCat(); },
    });
  }

  /** In 3D the dock's own cat zones are hidden and get no input, so clicks and hover look the cats up in the set. */
  private pet3d(): void {
    const over = () => {
      const p = this.input.activePointer, cam = this.cameras.main;
      return this.set3d.current?.catAt(p.x / cam.zoom, p.y / cam.zoom) ?? null;
    };
    this.input.on(Phaser.Input.Events.POINTER_DOWN, () => { const cat = over(); if (cat) this.dock.cats.press(cat); });
    let hand = false;
    const hover = () => {
      const now = over() !== null;
      if (now !== hand) { hand = now; this.input.manager.setDefaultCursor(now ? 'pointer' : ''); }
    };
    this.events.on(Phaser.Scenes.Events.UPDATE, hover);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.events.off(Phaser.Scenes.Events.UPDATE, hover);
      this.input.manager.setDefaultCursor('');
    });
  }

  /** A press on the old box, in either renderer. It never changes the cursor: nothing here says it can be pressed. */
  private watchBox(): void {
    this.closeBox = null;
    this.input.on(Phaser.Input.Events.POINTER_DOWN, (p: Phaser.Input.Pointer, over: Phaser.GameObjects.GameObject[]) => {
      const x = p.x / this.cameras.main.zoom, y = p.y / this.cameras.main.zoom, set = this.set3d.current;
      if (this.pause.paused || this.closeBox || over.length || set?.catAt(x, y) || !(set ? set.boxAt(x, y) : this.dock.boxAt(x, y))) return;
      if (boxOpen(state)) { this.openBox(); return; }
      audio.rattle();
      this.dock.rattleBox();
      set?.rattleBox();
      showLine(this, OLD_BOX.shutLine, OLD_BOX.lineSec);
    });
  }

  private openBox(): void {
    // Pressing anything else while it loads means you've moved on, so the box stays shut.
    let moved = false;
    const move = () => { moved = true; }, presses = ['pointerdown', 'keydown'] as const;
    const settle = () => { for (const p of presses) window.removeEventListener(p, move, true); };
    for (const p of presses) window.addEventListener(p, move, true);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, settle);
    openOldBox(this).finally(settle).then((box) => {
      if (moved || !this.sys.isActive()) return;
      const close = box.open(this, { closed: () => { this.closeBox = null; audio.setAmbient('day'); } });
      this.closeBox = () => { close(); return true; };
    }).catch(() => { /* No connection: the next press tries again. */ });
  }

  private leave(key: string, data?: object): void {
    audio.click();
    SaveSystem.save();
    goTo(this, key, data);
  }

  /** Same rules and prices as before (upgradeData): next tier only, only if you can afford it. */
  private buy(kind: 'boat' | 'rod' | 'grill' | 'juicer'): void {
    const next = kind === 'juicer' ? (state.hasJuicer ? null : JUICER) : kind === 'boat' ? BOATS[state.boatLevel] : kind === 'rod' ? RODS[state.rodLevel] : GRILL_UPGRADES[state.grillLevel];
    if (!next || state.money < next.cost) return;
    state.money -= next.cost;
    if (kind === 'boat') state.boatLevel += 1;
    else if (kind === 'rod') state.rodLevel += 1;
    else if (kind === 'juicer') state.hasJuicer = true;
    else state.grillLevel = GRILL_UPGRADES[state.grillLevel].level;
    this.bought();
  }

  /** A new place to cook. Its story plays the first time, once the purchase is saved. */
  private buyPlace(id: 'truck' | 'sushi'): void {
    const { bought, plays } = buyLocation(state, id);
    if (!bought) return;
    this.bought();
    if (plays) goTo(this, 'Cutscene', { id: plays });
  }

  /** After any purchase: save, ring it up and show it on the dock and in the overlay. */
  private bought(): void {
    SaveSystem.save();
    audio.click();
    audio.coin();
    this.dock.setBoatLook(currentBoatLook());
    this.dock.cats.setLook(catLookOf(state));
    this.set3d.sync();
    this.dock.perkCat();
    this.ui.refresh();
    this.ui.celebrate();
  }
}
