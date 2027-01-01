// The Harbor, between the night and the next morning: an open view of the pier, the boat and the cats (src/ui/shop/harborArt.ts, or
// src/render3d/HarborBackdrop3D.ts), under a slim header and a glass dock (src/ui/dom/shopOverlay.ts). Upgrades, looks, places to cook
// and the pier's games are sheets behind the dock's buttons. The boat, the shop's sign and the surfboard rack open them too.
// The cats have a 4-day routine (day % 4): Cooler Nap, Pier Stroll, Pier Fishing, Sunset Hangout (with his black-cat girlfriend).
// Debug: set `window.__catMode = 0..3` before entering the Harbor to force one. Treats, the laser, the yarn ball and petting go through `catPlay`.
import Phaser from 'phaser';
import { COPY } from '../config/copy';
import { FETCH, HARBOR_HOMES, HARBOR_STRIP, HARBOR_STRIP_3D } from '../config/catCareData';
import { OLD_BOX } from '../config/oldBoxData';
import { state } from '../state/GameState';
import { SaveSystem } from '../state/SaveSystem';
import { buyLocation } from '../systems/Cutscene';
import { buyGear, type GearKind } from '../systems/HarborShop';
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
import { showTrophyNote } from '../ui/trophies/trophyNotes';
import { photoHint } from '../ui/photo/photoHint';
import { showLine } from '../ui/dom/dockLine';
import { openOldBox, withOldBox } from '../ui/oldBox';
import type { KeepSheet } from '../ui/ending';
import { createSurfboardModal, type SurfboardModal } from '../ui/SurfboardCustomizeModal';
import { createHarborDock, type HarborDock, type HarborDoor } from '../ui/shop/harborArt';
import { festivalDress } from '../ui/festival/state';
import { harborCup } from '../ui/volleyball/harborCup';
import { beforeActions, device, onAction, setSteps } from '../ui/actions';
import type { Hint } from '../ui/dom/padHints';
import { mountSceneUi } from '../ui/dom/UiOverlay';
import { worldSpot, type WorldBox, type WorldSpot } from '../ui/dom/worldSpots';
import { goTo, stopOverlays } from '../ui/widgets';
import { attachBackdrop, backdropModule, captureArt, showArt, type BackdropHandle } from '../render3d/backdrop';
import type { HarborBackdrop3D, HarborEvening, HarborState } from '../render3d/HarborBackdrop3D';

const HARBOR_3D = backdropModule<HarborState>(() => import('../render3d/HarborBackdrop3D').then((m) => m.HarborBackdrop3D));

/** A friend sits where he is for a moment, then trots over. */
const GREET_AFTER_MS = 900;
/** The names on the things in the picture that open a sheet. */
const DOOR_NAMES: Record<HarborDoor, string> = { boat: 'Your boat', shop: 'Jay’s Bait & Tackle', rack: 'Surfboard rack' };
const DOORS = Object.keys(DOOR_NAMES) as HarborDoor[];

/** Photo Mode's one-time hint comes once the screen has settled. */
const PHOTO_HINT_MS = 1500;

const SHOP_KEYS: readonly Hint[] = [['harbor.shop/choose', 'Choose'], [['harbor.shop/tabPrev', 'harbor.shop/tabNext'], 'Jump'], ['harbor.shop/laser', 'Laser'], ['harbor.shop/bare', 'Hide'], ['harbor.shop/logbook', COPY.journal]];
const CAT_KEYS: readonly Hint[] = [['harbor.cat/petCat', 'Pet'], ['harbor.cat/rubCat', 'Belly rub'], ['harbor.cat/treat', 'Treat'], ['harbor.cat/yarn', 'Yarn'], ['harbor.cat/laser', 'Laser']];
const YARN_KEYS: readonly Hint[] = [['harbor.yarn/lob', 'Throw'], ['harbor.yarn/lobAim', 'Aim'], ['harbor.yarn/stow', 'Put away'], ['harbor.yarn/laser', 'Laser']];
const DOT_KEYS: readonly Hint[] = [['harbor.shop/laserDot', 'Move the dot'], ...SHOP_KEYS.slice(2)];

export class UpgradeShopScene extends Phaser.Scene {
  dock!: HarborDock;
  catPlay!: CatPlay;
  private ui!: ShopOverlay;
  private set3d!: BackdropHandle<HarborState, HarborBackdrop3D>;
  private pause!: PauseMenu;
  /** The last pier scene opened from here (kept across visits). */
  private lastPlayed = '';
  /** Another hour for the 3D set, and the sheet behind the extra button. Null for most players. */
  private evening: HarborEvening | null = null;
  private keeps: KeepSheet | null = null;
  /** Closes the old box while it is open; null while it is shut. */
  private closeBox: (() => boolean) | null = null;
  private boards!: SurfboardModal;
  /** Where the things that open a sheet are on the screen in this frame. */
  private doors: Record<HarborDoor, WorldBox> | null = null;
  /** See-through buttons over the cats, the old box and the things that open a sheet, for the focus ring. */
  private spots!: Record<'tom' | 'queen' | 'box' | HarborDoor, WorldSpot>;

  constructor() { super('UpgradeShop'); }

  /**
   * Coming back from a pier scene: `pots: true` reopens the Activities sheet at the pots. `pier: true` reopens it too, but only
   * after one of its own side games.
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

    const festival = festivalDress(state.day), cup = harborCup(state);
    const catMode = UpgradeShopScene.catMode();
    this.catPlay = this.makeCatPlay(catMode);
    const art = captureArt(this, () => createHarborDock(this, {
      festival,
      cup,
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
      state: () => ({ mode: 'harbor', evening: this.evening, lanterns: state.keepsakes.lanterns, boat: currentBoatLook(), rodLevel: state.rodLevel, avatar: state.avatar, surfboard: state.lastSurfboard, boards: state.savedSurfboards, cats: this.dock.cats, boxOpen: boxOpen(state), festival, cup }),
      on3d: (on) => {
        showArt(this, art.objects, !on);
        Object.assign(this.catPlay.spot.strip, !on ? HARBOR_STRIP : catMode % 4 === 2 ? HARBOR_STRIP_3D.mirrored : HARBOR_STRIP_3D.plain);
      },
    });
    this.feelAround();
    if (trotsOver(state)) this.time.delayedCall(GREET_AFTER_MS, () => { const { x0, x1 } = this.catPlay.spot.strip; if (!this.catPlay.chase.busy) this.catPlay.chase.greet(x0 + (x1 - x0) * 0.35); });
    this.watchWorld();
    this.boards = createSurfboardModal(this, { changed: () => { this.dock.syncBoards(); this.set3d.sync(); } });
    this.ui = mountShopOverlay(this, {
      surfboards: () => { audio.click(); this.boards.open(); },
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
      fisher: () => this.leave('AvatarCustomize', { returnTo: 'UpgradeShop' }),
      boatLook: () => this.leave('BoatCustomize', { returnTo: 'UpgradeShop' }),
      cat: () => this.leave('CatCustomize', { returnTo: 'UpgradeShop' }),
      journal: () => this.leave('FishJournal', { returnTo: 'UpgradeShop' }),
      play: (key) => { this.lastPlayed = key; this.leave(key, { from: 'harbor' }); },
      catPlay: this.catPlay,
      catLive: () => this.live(),
      spent: () => { SaveSystem.save(); audio.click(); audio.coin(); this.ui.refresh(); this.ui.celebrate(); },
      headOut: () => {
        audio.click();
        state.resumeAt = 'morning';
        SaveSystem.save();
        goTo(this, 'Transition', { kind: 'morning', next: 'Fishing' });
      },
    });
    this.keeps = null;
    withOldBox(this, (box) => { this.keeps = box.openKeepsakes(this, this.ui.more, () => this.bought()); });
    this.pause = new PauseMenu(this, () => this.input.enabled && !this.closeBox, this.ui.pauseSlot);
    if (data?.pots) this.ui.games.open('traps');
    else if (data?.pier && pierActivities().some((a) => a.scene === this.lastPlayed)) this.ui.games.open();
    showUnlockNews(this);
    showTrophyNote(this);
    this.time.delayedCall(PHOTO_HINT_MS, () => photoHint(this));
    this.standSpots();
    setSteps(this, () => (!this.input.enabled ? null : this.ui.hidden ? 'harbor.view' : this.fetching() ? 'harbor.yarn' : document.activeElement === this.spots.tom.el ? 'harbor.cat' : 'harbor.shop'));
    onAction(this, (e) => {
      if (!e.down) return;
      // The box and the boards may still be open; closing them comes before pausing.
      if (e.id === 'pause') { if (!this.closeBox?.() && !this.boards.close()) this.pause.toggle(); }
      else if (e.id === 'bare') { if (this.live()) { audio.click(); this.ui.hide(!this.ui.hidden); } }
      else if (e.id === 'lob') { e.prevent(); if (this.live()) this.catPlay.lob(); }
      else if (e.id === 'stow') this.catPlay.toggleYarn();
      else if (e.id === 'logbook') this.leave('FishJournal', { returnTo: 'UpgradeShop' });
      else if (e.id === 'tabPrev') this.ui.jump(-1);
      else if (e.id === 'tabNext') this.ui.jump(1);
    });
  }

  update(): void {
    this.findDoors();
    for (const s of Object.values(this.spots)) s.follow();
    const nearCat = document.activeElement === this.spots.tom.el;
    this.ui.nearCat(nearCat);
    this.ui.keys(this.fetching() ? YARN_KEYS : nearCat ? CAT_KEYS : this.catPlay.laser ? DOT_KEYS : SHOP_KEYS);
  }

  /** With the yarn out the keys and the pad throw it, unless the focus has moved on to another button. */
  private fetching(): boolean {
    const at = document.activeElement;
    return this.catPlay.yarnOut && (!(at instanceof HTMLButtonElement) || at === this.ui.yarnButton || at === this.spots.tom.el);
  }

  /** Whether a press reaches the view, and not a sheet, a menu or the way out. */
  private live(): boolean {
    return this.input.enabled && !this.pause.paused && !this.closeBox && !this.boards.isOpen && !this.keeps?.isOpen && !this.ui.sheetOpen;
  }

  /** A touch or the main mouse button, on the view itself: Phaser also hears presses on the buttons over the canvas. */
  private pressesView(p: Phaser.Input.Pointer): boolean { return this.live() && (p.wasTouch || p.button === 0) && p.downElement === this.game.canvas; }

  private pass(door: HarborDoor): void {
    audio.click();
    if (door === 'rack') this.boards.open();
    else this.ui.gear.open(door === 'boat' ? 'boat' : undefined);
  }

  private findDoors(): void {
    const set = this.set3d.current;
    this.doors = set ? set.doors() : this.dock.doors();
  }

  private standSpots(): void {
    this.findDoors();
    const layer = mountSceneUi(this, 'boathouse', 'harbor-spots');
    /** From the cats' own strip to the screen, whichever way the 3D set faces. */
    const seen = (r: WorldBox | undefined): WorldBox | null => {
      if (!r) return null;
      const set = this.set3d.current, a = set?.fromStrip(r.x, r.y) ?? r, b = set?.fromStrip(r.x + r.w, r.y + r.h) ?? { x: r.x + r.w, y: r.y + r.h };
      return { x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), w: Math.abs(b.x - a.x), h: Math.abs(b.y - a.y) };
    };
    const cat = (kind: 'tom' | 'queen') => () => seen(this.dock.cats.info().hitboxes[kind]);
    this.spots = {
      tom: worldSpot(layer, 'Your cat', cat('tom'), () => { this.dock.cats.press('tom'); this.catPlay.letGo(); }),
      queen: worldSpot(layer, 'His friend', cat('queen'), () => this.dock.cats.press('queen')),
      box: worldSpot(layer, 'An old box', () => { const set = this.set3d.current; return set ? set.boxRect() : this.dock.boxRect; }, () => this.pressBox()),
      ...Object.fromEntries(DOORS.map((d) => [d, worldSpot(layer, DOOR_NAMES[d], () => this.doors?.[d] ?? null, () => this.pass(d), true)])) as Record<HarborDoor, WorldSpot>,
    };
    // Tab skips it: nothing else here says it can be pressed.
    this.spots.box.el.tabIndex = -1;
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
      you: () => { const { x0, x1 } = this.catPlay.spot.strip; return this.set3d.current && mode % 4 === 2 ? x1 - FETCH.you : x0 + FETCH.you; },
      live: () => this.live(),
      changed: () => { SaveSystem.save(); this.ui.refreshCat(); },
    });
  }

  /** In 3D the dock's own cat zones are hidden and get no input, so clicks look the cats up in the set. Hover, in both, also lights what opens a sheet. */
  private feelAround(): void {
    const over = () => {
      const p = this.input.activePointer, cam = this.cameras.main;
      return this.set3d.current?.catAt(p.x / cam.zoom, p.y / cam.zoom) ?? null;
    };
    this.input.on(Phaser.Input.Events.POINTER_DOWN, (p: Phaser.Input.Pointer) => { const cat = this.pressesView(p) && !this.catPlay.yarnOut ? over() : null; if (cat) this.dock.cats.press(cat); });
    let hand = false;
    // The old box lights nothing and keeps the plain cursor: nothing here says it can be pressed.
    const hover = () => {
      const p = this.input.activePointer, free = this.input.isOver && !p.wasTouch && device.now !== 'pad' && this.live() && this.input.hitTestPointer(p).length === 0;
      const at = free ? this.under(p) : null;
      for (const d of DOORS) this.spots[d].light(at === d);
      const now = at !== null && at !== 'box';
      if (now !== hand) { hand = now; this.input.manager.setDefaultCursor(now ? 'pointer' : ''); }
    };
    this.events.on(Phaser.Scenes.Events.UPDATE, hover);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.events.off(Phaser.Scenes.Events.UPDATE, hover);
      this.input.manager.setDefaultCursor('');
    });
  }

  /** A press on the view itself, in either renderer: the cats come first, then the old box, then the things that open a sheet. */
  private watchWorld(): void {
    this.closeBox = null;
    this.input.on(Phaser.Input.Events.POINTER_DOWN, (p: Phaser.Input.Pointer, over: Phaser.GameObjects.GameObject[]) => {
      if (!this.pressesView(p)) return;
      if (this.catPlay.yarnOut) { this.catPlay.grabYarn(); return; }
      if (over.length) return;
      const at = this.under(p);
      if (at === 'box') this.pressBox();
      else if (at !== null && at !== 'cat') this.pass(at);
    });
  }

  private under(p: Phaser.Input.Pointer): HarborDoor | 'box' | 'cat' | null {
    const x = p.x / this.cameras.main.zoom, y = p.y / this.cameras.main.zoom, set = this.set3d.current;
    if (set?.catAt(x, y)) return 'cat';
    if (set ? set.boxAt(x, y) : this.dock.boxAt(x, y)) return 'box';
    // With a toy out, a click is part of the game.
    return this.catPlay.laser || this.catPlay.yarnOut ? null : DOORS.find((d) => this.spots[d].has(x, y)) ?? null;
  }

  private pressBox(): void {
    if (boxOpen(state)) { this.openBox(); return; }
    audio.rattle();
    this.dock.rattleBox();
    this.set3d.current?.rattleBox();
    showLine(this, OLD_BOX.shutLine, OLD_BOX.lineSec);
  }

  private openBox(): void {
    // Pressing anything else while it loads means you've moved on, so the box stays shut.
    let moved = false;
    const move = () => { moved = true; }, presses = ['pointerdown', 'keydown'] as const;
    const pad = beforeActions((e) => { moved ||= e.device === 'pad'; return false; });
    const settle = () => { pad(); for (const p of presses) window.removeEventListener(p, move, true); };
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

  private buy(kind: GearKind): void {
    if (buyGear(state, kind)) this.bought();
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
