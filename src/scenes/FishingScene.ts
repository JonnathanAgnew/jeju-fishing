// Day cycle: morning briefing, then a day (dayLength) of dropping, steering and reeling.
import Phaser from 'phaser';
import { CRAVING_MULTIPLIER, FISH_TIERS, LEGENDARIES, LEGENDARY, MINIGAME, OCEAN, fishTexture, isFestivalFish, rollSpecies, rollWeightKg, speciesById, type FishTier } from '../config/fishData';
import { fishFrame } from '../ui/art';
import { silhouette } from '../ui/dye';
import { GAME_HEIGHT, GAME_WIDTH, RENDER_ZOOM } from '../config/gameConfig';
import { RODS } from '../config/upgradeData';
import { GameState, state } from '../state/GameState';
import { SaveSystem } from '../state/SaveSystem';
import { ensureOrders, hasOrderMatch } from '../systems/PierActivities';
import { audio } from '../systems/AudioManager';
import { CatchMinigame, type TugGrade } from '../systems/CatchMinigame';
import { SeaDay } from '../systems/DayClock';
import { fadeInSpot, FishStock, offSide, swimAlong, type Arrival } from '../systems/FishStock';
import { legendaryToday, luckyTier, moodPerks } from '../systems/CatCare';
import { boatFull, legendaryChance, slowTideOn, todaysCard, wishAtSea, wishedFish } from '../systems/GoldenRetirement';
import { rumorFor, todaysPaper } from '../systems/Gazette';
import { recordCatch } from '../systems/JournalSystem';
import { makeAvatar } from '../ui/avatarArt';
import { BoatView, currentBoatLook } from '../ui/boatArt';
import { showAwards } from '../ui/milestonePopup';
import { endDayQuestion } from '../systems/LeavingDay';
import { askFirst } from '../ui/dom/askFirst';
import { PauseMenu } from '../ui/PauseMenu';
import { photoHint } from '../ui/photo/photoHint';
import { onUiScale, uiScale } from '../ui/uiScale';
import { device, isHeld, onAction, padStick, rumble, setSteps } from '../ui/actions';
import { goTo, money } from '../ui/widgets';
import { FishingHud, type FishingHint } from '../ui/dom/fishingHud';
import { withOldBox } from '../ui/oldBox';
import type { PaperExtras } from '../ui/ending';
import { createJejuCoast, type JejuCoast } from '../ui/fishing/coastArt';
import { attachBackdrop, backdropModule, captureArt, showArt, type BackdropHandle } from '../render3d/backdrop';
import { WEATHER, weatherById, type WeatherId } from '../config/weatherData';
import { RIVAL_BOATS } from '../config/rivalBoatData';
import { WeatherDay, weatherForDay } from '../systems/Weather';
import { festivalFishFor } from '../systems/Festivals';
import { catchValue, raceOnDay, RivalBoat, settleRace, type FishView } from '../systems/RivalBoat';
import { countWeather } from '../systems/Trophies';
import { showTrophyNote } from '../ui/trophies/trophyNotes';
import { FavoriteShimmer } from '../ui/fishing/favoriteShimmer';
import { WeatherFx } from '../ui/fishing/weatherArt';
import { RivalBoatView } from '../ui/fishing/rivalBoatArt';
import type { FishingBackdrop3D, FishingState } from '../render3d/FishingBackdrop3D';
import { laneNote } from '../ui/dom/toastLane';

const SEA_3D = backdropModule<FishingState>(() => import('../render3d/FishingBackdrop3D').then((m) => m.FishingBackdrop3D));

type HookState = 'briefing' | 'ready' | 'sinking' | 'reeling' | 'fighting' | 'landing' | 'over';

interface SwimFish {
  id: number;
  sprite: Phaser.GameObjects.Image;
  tier: FishTier;
  species: string;
  dir: 1 | -1;
  speed: number;
  baseY: number;
  phase: number;
  beat: number; // swimming frame
  hooked: boolean;
  immuneUntil: number; // scene seconds; a fish that just escaped can't bite again until then
  lift: number; // px a Whale Swell has raised it
  eventBite?: string; // the weather event it was hooked in
  fogBite?: boolean; // hooked in Sea Fog: it lands as a fog catch
  fade: number; // 0-1, how far a fish that appeared in view has faded in
  shimmer?: FavoriteShimmer; // worn by today's favorites
  festival?: boolean; // here for today's festival only, on top of the band's own fish
  legendary?: { aura: Phaser.GameObjects.Image; ping: number; color: number }; // v0.5 Pass 2 boss fish
}

const bandTop = (tier: FishTier) => OCEAN.surfaceY + (tier - 1) * OCEAN.bandHeight;
/** Where a tier's fish spawn. Tier 1 keeps a wide gap under the waterline, clear of the boat. */
const spawnBand = (tier: FishTier) => ({
  top: bandTop(tier) + (tier === 1 ? OCEAN.surfaceSpawnGap : OCEAN.bandSpawnPad), bottom: bandTop(tier) + OCEAN.bandHeight - 24,
});
const FADE_IN = 0.6; // s
const tierAt = (y: number): FishTier => Phaser.Math.Clamp(Math.floor((y - OCEAN.surfaceY) / OCEAN.bandHeight) + 1, 1, 5) as FishTier;

/** Long enough to read two lines with a fish on. */
const NEWS_MS = 3600;

export class FishingScene extends Phaser.Scene {
  private mode: HookState = 'briefing';
  private sea!: SeaDay;
  private paper: PaperExtras | null = null;
  private wishDone: (() => void) | null = null;
  private hook!: Phaser.GameObjects.Image;
  private hookX = GAME_WIDTH / 2;
  private hookY = OCEAN.surfaceY;
  private boat!: BoatView;
  private line!: Phaser.GameObjects.Graphics;
  private fish: SwimFish[] = [];
  private stock!: FishStock;
  private hooked: SwimFish | null = null;
  private hookedFromY = 0;
  private minigame: CatchMinigame | null = null;
  private pointerSteersFor = 0; // seconds the hook keeps following a pointer that stopped
  private steerSource: 'mouse' | 'keys' = 'mouse'; // whichever moved last steers the catch needle
  private day1Hint = false;
  private day1HintLeft = 0;
  private hud!: FishingHud;
  private coast!: JejuCoast;
  private backdrop!: BackdropHandle<FishingState, FishingBackdrop3D>;
  private pause!: PauseMenu;
  /** The question before ending the day is up, and the day stands still. */
  private asking = false;
  private holdDrop = false; // the drop key or button is down
  private holdMouse = false;
  private hitStop = 0;
  private driftDir: 1 | -1 = 1;
  private splashFx!: Phaser.GameObjects.Particles.ParticleEmitter;
  private sparkleFx!: Phaser.GameObjects.Particles.ParticleEmitter;
  private plankton: { s: Phaser.GameObjects.Image; vx: number; vy: number }[] = [];
  private elapsed = 0;
  private lookAhead = 0; // px the camera currently leads upward (eases toward OCEAN.reelLookAhead while reeling)
  private lastCast = false; // the clock ran out mid-fight: nightfall waits for this catch
  // v0.5 Tug juice: the fish's upward yank (px, decays), camera kick (px up) and zoom punch (fraction).
  private yank = 0;
  private camKick = 0;
  private zoomKick = 0;
  private camY = 0; // the camera's follow position before kicks are added
  private growlCue = 0; // s until the pad growls again (legendary dives)
  private sparkCue = 0; // s until the next red strain spark at the hook (legendary dives)
  private lastPhase = 'fight';
  private nextFishId = 1;
  private weather = new WeatherDay(null);
  private weatherFx!: WeatherFx;
  private skyK = 0;
  private forcedWeather: string | null = null;
  private rival: RivalBoat | null = null;
  private rivalView: RivalBoatView | null = null;
  private still = false;
  /** The cat's lucky charm on each tier's rarest species, as the day began. */
  private rareWeight = 1;

  constructor() { super('Fishing'); }

  init(): void {
    this.mode = 'briefing';
    this.asking = false;
    this.fish = [];
    this.hooked = null;
    this.minigame = null;
    this.plankton = [];
    this.elapsed = 0;
    this.lookAhead = 0;
    this.lastCast = false;
    this.yank = 0;
    this.camKick = 0;
    this.zoomKick = 0;
    this.camY = 0;
    this.sparkCue = 0;
    this.growlCue = 0;
    this.lastPhase = 'fight';
    this.hookX = GAME_WIDTH / 2;
    this.hookY = OCEAN.surfaceY;
    this.letGo();
    this.hitStop = 0;
    this.driftDir = Math.random() < 0.5 ? 1 : -1;
    this.steerSource = 'mouse';
    this.day1Hint = false;
    this.day1HintLeft = 0;
    state.startDay();
    this.sea = new SeaDay(state.day, slowTideOn(state));
    this.paper = this.wishDone = null;
    // Before the first fish swim: a card may ask for one of them.
    todaysCard(state);
    const charm = moodPerks(state);
    this.rareWeight = charm.rareWeight;
    this.stock = new FishStock(state.cravings, { tier: luckyTier(state.rodLevel), extra: charm.extraFish });
    ensureOrders();
    this.nextFishId = 1;
    this.weather = new WeatherDay(weatherForDay(state.day));
    this.skyK = 0;
    this.forcedWeather = null;
    // Debug: window.__rival = 0..3 (race order) before the day starts brings that rival out on any day.
    const forced = (window as unknown as { __rival?: number }).__rival;
    const race = typeof forced === 'number' && Number.isInteger(forced) && forced >= 0 && forced < RIVAL_BOATS.length ? forced : raceOnDay(state.day);
    this.rival = race === null ? null : RivalBoat.forDay(state.day, race);
    this.rivalView = null;
    this.still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  }

  create(): void {
    this.cameras.main.fadeIn(300, 23, 20, 28);
    this.cameras.main.scrollY = 0;

    // Sunlit Jeju coast and depth biomes (all below the fish, never interactive).
    const coast = captureArt(this, () => createJejuCoast(this, OCEAN.worldHeight, { boatX: () => this.boat?.x ?? GAME_WIDTH / 2, seaId: state.sea.id }));
    this.coast = coast.result;
    this.makePlankton();
    this.spawnAllFish();
    this.maybeSpawnLegendary();
    for (const id of festivalFishFor(state.day)) this.spawnFish(speciesById(id).tier, 'anywhere', id);

    // The player's customized boat with their avatar seated in it (BoatView bobs and draws the rod).
    this.boat = new BoatView(this, GAME_WIDTH / 2 - 20, OCEAN.surfaceY, currentBoatLook()).setDepth(20);
    this.boat.attachRider(makeAvatar(this, 0, 0, { anim: 'sit' }));
    this.line = this.add.graphics().setDepth(19);
    this.hook = this.add.image(this.hookX, this.hookY, 'hook').setOrigin(0.5, 0).setDepth(21);
    if (this.rival) this.rivalView = new RivalBoatView(this, this.rival.def, this.rival.race);
    this.weatherFx = new WeatherFx(this);

    this.splashFx = this.add.particles(0, 0, 'droplet', {
      speed: { min: 50, max: 140 }, angle: { min: 200, max: 340 }, gravityY: 320, lifespan: { min: 350, max: 700 },
      scale: { start: 1, end: 0.4 }, alpha: { start: 1, end: 0 }, emitting: false,
    }).setDepth(22);
    this.sparkleFx = this.add.particles(0, 0, 'sparkle', {
      speed: { min: 20, max: 80 }, angle: { min: 0, max: 360 }, lifespan: { min: 400, max: 800 },
      scale: { start: 1, end: 0 }, rotate: { min: 0, max: 90 }, emitting: false,
    }).setDepth(23);

    setSteps(this, () => (this.mode === 'over' ? null : this.mode === 'briefing' ? 'fishing.paper' : this.mode === 'fighting' ? 'fishing.fight' : 'fishing.sea'));
    onAction(this, (e) => {
      // Hold to drop the hook; let go to reel it back up.
      if (e.id === 'drop') this.holdDrop = e.down;
      if (!e.down) return;
      switch (e.id) {
        case 'go': this.dismissBriefing(); break;
        case 'slowTide': this.paper?.slowTide(); break;
        case 'postcards': this.paper?.postcards(); break;
        case 'tug': this.tugPop(); break;
        case 'endDay': this.askEndDay(); break;
        case 'pause': this.pause.toggle(); break;
      }
    });
    this.input.on('pointerdown', (p: Phaser.Input.Pointer, over: Phaser.GameObjects.GameObject[]) => {
      if (this.pause.paused || over.length || !p.leftButtonDown()) return;
      if (this.mode === 'briefing') this.dismissBriefing();
      else if (this.mode === 'fighting') this.tugPop(); // Tug Bubble
      else this.holdMouse = true;
    });
    const release = () => { this.holdMouse = false; };
    this.input.on('pointerup', release);
    this.input.on('pointerupoutside', release);
    const blur = () => { this.letGo(); };
    window.addEventListener('blur', blur);
    this.input.on('pointermove', () => { this.pointerSteersFor = 1.5; this.steerSource = 'mouse'; });
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => { window.removeEventListener('blur', blur); audio.stopLoops(); });

    // Nautical sea-glass DOM HUD (removed with the scene's layer on shutdown).
    this.hud = new FishingHud(this, () => this.askEndDay());
    this.pause = new PauseMenu(this, () => !this.asking && this.mode !== 'briefing' && this.mode !== 'over');
    onUiScale(this, (sc) => this.minigame?.layout(sc));
    this.updateHud();
    audio.setAmbient('day');
    this.showBriefing();

    // HD-2D: the 3D sea replaces only the painted coast. The coast keeps running, since its passing
    // haenyeo, turtle and dolphin swim on the game plane in both looks.
    this.backdrop = attachBackdrop<FishingState, FishingBackdrop3D>(this, {
      module: SEA_3D,
      state: () => ({ seaId: state.sea.id, boatX: this.boat.x }),
      on3d: (on) => showArt(this, coast.objects, !on),
    });
  }

  /** World position of the rod tip (the fishing line hangs from here). */
  private get tipX(): number { return this.boat.x + this.boat.anchors.rodTip.x; }
  private get tipY(): number { return this.boat.y + this.boat.anchors.rodTip.y + this.boat.bobY; }

  private get holding(): boolean { return this.holdDrop || this.holdMouse; }
  private letGo(): void { this.holdDrop = this.holdMouse = false; }
  /** The hook is up or empty, so the day can be ended early. */
  private get canEnd(): boolean { return this.mode === 'ready' || this.mode === 'sinking' || this.mode === 'reeling'; }

  // ---------- world dressing ----------
  private makePlankton() {
    for (let i = 0; i < 90; i++) {
      const far = i % 3 === 0;
      const s = this.add.image(Phaser.Math.Between(0, GAME_WIDTH), Phaser.Math.Between(OCEAN.surfaceY + 4, OCEAN.worldHeight), 'px')
        .setAlpha(Phaser.Math.FloatBetween(0.15, 0.5)).setDepth(far ? 1 : 15).setScrollFactor(1, far ? 0.8 : 1);
      if (!far && i % 4 === 0) s.setScale(2);
      this.plankton.push({ s, vx: Phaser.Math.FloatBetween(-3, 3), vy: Phaser.Math.FloatBetween(-4, -1) });
    }
  }

  // ---------- fish ----------
  private spawnAllFish() {
    for (const tier of FISH_TIERS) {
      for (let i = 0; i < this.stock.size(tier); i++) this.spawnFish(tier, 'anywhere');
      // Sea Conditions extras (Tuna Run: 3 more bluefin in the abyss).
      for (let i = 0; i < (state.sea.extraFish[tier] ?? 0); i++) this.addExtra(tier, state.sea.extraSpecies);
    }
  }

  /** A fish that sea conditions or weather bring, on top of the band's own. */
  private addExtra(tier: FishTier, speciesId?: string) {
    this.stock.grow(tier);
    this.spawnFish(tier, 'anywhere', speciesId);
  }

  /** What FishStock and the rival see. A fish is `away` while the hook can't catch it. */
  private fishViews(): FishView[] {
    return this.fish.map((f) => ({
      id: f.id, tier: f.tier, species: f.species, hooked: f.hooked, legendary: !!f.legendary, festival: f.festival,
      away: f.immuneUntil > this.elapsed || offSide(f.sprite.x),
    }));
  }

  /**
   * Bring in the fish that are due. Anything that hooks, lands or loses a fish calls it again on the spot (dt 0): hit-stop
   * can hold the next frame, and today's favorites may never drop below FAVORITES.min.
   */
  private restock(dt: number) {
    for (const a of this.stock.update(dt, this.fishViews())) this.spawnFish(a.tier, a.how);
  }

  /** How far (px) the weather holds this tier above its own band. */
  private liftOf(tier: FishTier): number {
    return tier >= WEATHER.liftFromTier ? this.weather.effects.liftBands * OCEAN.bandHeight : 0;
  }

  private spawnFish(tier: FishTier, how: 'anywhere' | Arrival['how'], speciesId?: string) {
    const wanted = speciesId ?? wishedFish(state, tier, this.fish.map((f) => f.species)), fixed = wanted ? speciesById(wanted) : null;
    const sp = fixed && fixed.tier === tier ? fixed : rollSpecies(tier, this.rareWeight);
    const band = spawnBand(tier);
    const dir: 1 | -1 = Math.random() < 0.5 ? 1 : -1;
    let x = how === 'anywhere' ? Phaser.Math.Between(20, GAME_WIDTH - 20) : dir === 1 ? -30 : GAME_WIDTH + 30;
    let baseY = Phaser.Math.Between(band.top, band.bottom), lift = 0;
    if (how === 'fade') {
      lift = this.liftOf(tier);
      const spot = fadeInSpot({ top: band.top - lift, bottom: band.bottom - lift }, { top: this.camY, bottom: this.camY + GAME_HEIGHT }, { x: this.hookX, y: this.hookY });
      x = spot.x;
      baseY = spot.y + lift;
    }
    const sprite = this.add.image(x, baseY - lift, fishTexture(sp.id)).setDepth(10).setFlipX(dir === -1).setAlpha(how === 'fade' ? 0 : 1);
    // Depth shading turns fish into silhouettes the deeper they swim.
    const shade = Phaser.Display.Color.Interpolate.ColorWithColor(
      Phaser.Display.Color.ValueToColor(0xffffff), Phaser.Display.Color.ValueToColor(0x3a4a8a), 4, (tier - 1) / state.sea.visibility);
    // Festival fish carry their own light, so they stand out at any depth.
    if (!isFestivalFish(sp.id)) sprite.setTint(Phaser.Display.Color.GetColor(shade.r, shade.g, shade.b));
    this.fish.push({
      id: this.nextFishId++, sprite, tier, species: sp.id, dir, speed: Phaser.Math.FloatBetween(...sp.swimSpeed) * state.sea.swimMult, baseY,
      phase: how === 'fade' ? 0 : Math.random() * 6, beat: Math.random() * 4, hooked: false, immuneUntil: 0, lift, fade: how === 'fade' ? 0 : 1,
      festival: isFestivalFish(sp.id),
      shimmer: this.stock.isFavorite(tier) && !isFestivalFish(sp.id) ? new FavoriteShimmer(this, sprite, this.nextFishId) : undefined,
    });
  }

  /**
   * v0.5 Pass 2: from Day 10, ~15% of days hide one Legendary near the floor of the Abyss. Debug:
   * set window.__legendary = '<species id>' (or 'any') before the day starts to force one.
   */
  private maybeSpawnLegendary() {
    const force = (window as unknown as { __legendary?: string }).__legendary;
    if (!force && !legendaryToday(state.day, moodPerks(state).legendary, Math.random, legendaryChance(state))) return;
    const pick = LEGENDARIES.find((l) => l.id === force) ?? Phaser.Utils.Array.GetRandom(LEGENDARIES);
    const floor = bandTop(5) + OCEAN.bandHeight - LEGENDARY.floorPad;
    const dir: 1 | -1 = Math.random() < 0.5 ? 1 : -1;
    const x = Phaser.Math.Between(60, GAME_WIDTH - 60);
    const color = pick.aura ?? 0xffc23a;
    // A glowing golden / crimson silhouette: a dark body with an additive shimmer copy behind it.
    const aura = this.add.image(x, floor, silhouette(this, fishTexture(pick.id), color)).setDepth(9.5).setFlipX(dir === -1)
      .setBlendMode(Phaser.BlendModes.ADD).setAlpha(0.5).setScale(1.14);
    const sprite = this.add.image(x, floor, fishTexture(pick.id)).setDepth(10).setFlipX(dir === -1).setTint(0x2a1e3a);
    this.fish.push({
      id: this.nextFishId++, sprite, tier: 5, species: pick.id, dir, speed: Phaser.Math.FloatBetween(...pick.swimSpeed) * 0.6, baseY: floor, phase: 0,
      beat: Math.random() * 4, hooked: false, immuneUntil: 0, lift: 0, fade: 1, legendary: { aura, ping: Phaser.Math.FloatBetween(1, 2.5), color },
    });
  }

  /** Beat the tail: `rate` is in frames per second. */
  private swim(f: SwimFish, dt: number, rate: number) {
    f.beat += dt * rate;
    const key = fishFrame(this, f.species, Math.floor(f.beat));
    if (f.sprite.texture.key === key) return;
    f.sprite.setTexture(key);
    f.legendary?.aura.setTexture(silhouette(this, key, f.legendary.color));
  }

  /** Legendary telegraph: shimmer pulse and a faint sonar ping + ring when the hook is deep. */
  private updateLegendary(f: SwimFish, dt: number) {
    const L = f.legendary!;
    const shimmer = 0.5 + 0.5 * Math.sin(this.elapsed * 3.2 + f.phase);
    L.aura.setPosition(f.sprite.x, f.sprite.y).setFlipX(f.sprite.flipX).setAngle(f.sprite.angle)
      .setAlpha(f.hooked ? 0.3 + 0.35 * shimmer : 0.45 + 0.5 * shimmer).setScale(1.12 + 0.1 * shimmer);
    if (f.hooked) return;
    L.ping -= dt;
    if (L.ping > 0) return;
    L.ping = Phaser.Math.FloatBetween(...LEGENDARY.pingEvery);
    const dist = Math.abs(this.hookY - f.sprite.y);
    const seen = this.mode === 'sinking' || this.mode === 'reeling';
    if (seen && dist < LEGENDARY.pingRange) audio.sonar(1 - dist / LEGENDARY.pingRange);
    this.shockwave(f.sprite.x, f.sprite.y, L.color, 44, 1400, 0.6);
  }

  private updateFish(dt: number) {
    const fx = this.weather.effects;
    for (const f of this.fish) {
      if (f.legendary) this.updateLegendary(f, dt);
      if (f.hooked) continue;
      f.phase += dt;
      const at = { x: f.sprite.x, dir: f.dir };
      swimAlong(at, f.speed * fx.swimMult * dt, !!f.shimmer || !!f.festival);
      if (Math.random() < 0.002) at.dir = at.dir === 1 ? -1 : 1;
      f.sprite.x = at.x;
      f.dir = at.dir;
      f.sprite.setFlipX(f.dir === -1);
      this.swim(f, dt, 4 + f.speed * fx.swimMult * 0.13);
      // Whale Swell: deep fish rise a band while it lasts, then sink back.
      const lift = f.legendary ? 0 : this.liftOf(f.tier);
      f.lift += (lift - f.lift) * Math.min(1, dt / WEATHER.liftEase);
      f.sprite.y = f.baseY - f.lift + Math.sin(f.phase * 1.4) * 3;
      // Highlight fish close to the hook so the player can aim.
      const aiming = this.mode === 'sinking' || this.mode === 'reeling';
      const dist = Phaser.Math.Distance.Between(f.sprite.x, f.sprite.y, this.hookX, this.hookY);
      const near = aiming && dist < OCEAN.nearHighlight * state.sea.visibility * fx.visibility;
      // Sea Fog: fish inside its radius are clear, past it only faint shapes.
      const alpha = fx.fogRadius !== null ? (dist > fx.fogRadius ? WEATHER.fogAlpha : 1) : near || fx.visibility > 1 ? 1 : 0.85;
      f.fade = Math.min(1, f.fade + dt / FADE_IN);
      f.sprite.setAlpha(alpha * f.fade);
      if (f.legendary) f.sprite.setTint(near ? 0x7a5a4a : 0x2a1e3a);
    }
  }

  // ---------- HUD + briefing (DOM, see src/ui/dom/fishingHud.ts) ----------
  private updateHud() {
    const underwater = this.mode !== 'ready' && this.mode !== 'briefing' && this.mode !== 'over' && this.mode !== 'landing';
    // The side tag names the hook's tier while it's down, otherwise the tier in the middle of the view.
    const cam = this.cameras.main;
    const tier = underwater ? tierAt(this.hookY) : tierAt(cam.scrollY + GAME_HEIGHT / 2);
    const hint: FishingHint = this.mode === 'ready' ? (boatFull(state) ? 'full' : 'ready') : this.mode === 'sinking' || this.mode === 'reeling' ? this.mode : '';
    this.hud.update({
      timeLeft: this.sea.open ? null : this.sea.left,
      caught: state.caught.length,
      slots: GameState.slotsOf(state.caught),
      capacity: state.capacity,
      tier,
      depthM: underwater ? Math.max(0, Math.round((this.hookY - OCEAN.surfaceY) * 0.2)) : null,
      depthFrac: underwater ? Phaser.Math.Clamp((this.hookY - OCEAN.surfaceY) / (OCEAN.bandHeight * 5), 0, 1) : null,
      hint,
      endEnabled: this.canEnd,
      // Hidden during a fight so the catch bar never shares the bottom of the screen with it.
      endVisible: this.mode !== 'fighting' && this.mode !== 'over',
      weather: this.weatherPill(),
    });
  }

  /** The weather event under way, if any. */
  private get weatherNow(): string | undefined { return this.weather.phase === 'active' ? this.weather.def?.id : undefined; }

  /** The weather pill: counting down to an event, then its time left. */
  private weatherPill(): { name: string; color: number; label: string } | null {
    const def = this.weather.def;
    const soon = this.weather.countdown(this.sea.weatherLeft), left = this.weather.timeLeft;
    if (!def || (soon === null && left === null)) return null;
    // Due mid-fight it waits for the fish, so the count stops at "rolling in".
    const label = soon !== null ? (soon > 0 ? `in ${Math.ceil(soon)}s` : 'rolling in') : `${Math.ceil(left!)}s left`;
    return { name: def.name, color: def.color, label };
  }

  private showBriefing() {
    const paper = todaysPaper(state), rumor = rumorFor(state);
    showTrophyNote(this);
    // Today's paper and tonight's regular are settled: reloading can't change them.
    if (paper) SaveSystem.save();
    this.hud.showBriefing(paper, rumor, () => { if (this.mode === 'briefing' && !this.pause.paused) this.dismissBriefing(); });
    withOldBox(this, (box) => {
      const pill = box.wishPill(state), sheet = this.hud.paper;
      if (pill) { this.hud.addPill(pill.el); this.wishDone = () => { pill.granted(); laneNote(this, box.grantedLine(state), NEWS_MS, 'good'); }; }
      if (sheet) this.paper = box.dressPaper(sheet, state, () => { this.sea = new SeaDay(state.day, slowTideOn(state)); SaveSystem.save(); this.updateHud(); });
    });
  }

  // ---------- actions ----------
  private dismissBriefing() {
    this.hud.hideBriefing();
    this.mode = 'ready';
    // The press that closed the briefing should not also drop the hook.
    this.letGo();
    // Day 1 has the controls to read first.
    if (state.day === 1) this.showDay1Hint(); else photoHint(this);
  }

  /** Day 1 onboarding: a small control card over the bottom hint that fades after a while or the first bite. */
  private showDay1Hint() {
    this.hud.showDay1Hint();
    this.day1Hint = true;
    this.day1HintLeft = 14;
  }

  private hideDay1Hint() {
    if (!this.day1Hint) return;
    this.day1Hint = false;
    this.hud.hideDay1Hint();
  }

  private startDrop() {
    if (boatFull(state)) {
      this.letGo();
      laneNote(this, 'No room for one more. Let the rest swim.');
      return;
    }
    this.mode = 'sinking';
    this.hookX = this.tipX;
    this.hookY = OCEAN.surfaceY + 4;
    audio.cast();
    this.splashFx.explode(6, this.hookX, OCEAN.surfaceY);
  }

  /** Hooks the first fish the hook touches between prevY and its current position (sinking or reeling up). */
  private checkBite(prevY: number): boolean {
    const lo = Math.min(prevY, this.hookY) + 5 - OCEAN.hookBiteRadius;
    const hi = Math.max(prevY, this.hookY) + 5 + OCEAN.hookBiteRadius;
    let best: SwimFish | null = null;
    for (const f of this.fish) {
      if (f.hooked || f.immuneUntil > this.elapsed) continue;
      const reach = OCEAN.hookBiteRadius + f.sprite.width * 0.25;
      if (Math.abs(f.sprite.x - this.hookX) >= reach || f.sprite.y < lo || f.sprite.y > hi) continue;
      // "First contact": nearest to where the hook came from.
      if (!best || Math.abs(f.sprite.y - prevY) < Math.abs(best.sprite.y - prevY)) best = f;
    }
    if (best) this.startFight(best);
    return !!best;
  }

  private startFight(f: SwimFish) {
    f.hooked = true;
    this.hooked = f;
    this.hookedFromY = this.hookY;
    this.mode = 'fighting';
    this.letGo();
    // Bite juice: a beat of hit-stop, a splash and a jolt.
    this.hitStop = OCEAN.biteHitStop;
    this.splashFx.explode(14, this.hookX, this.hookY + 4);
    this.cameras.main.shake(120, 0.004);
    audio.bite();
    rumble('bite');
    if (f.legendary) {
      audio.legendHook();
      this.cameras.main.shake(380, 0.008);
      this.popup(`LEGENDARY: ${speciesById(f.species).name}!`, 'craving');
    }
    this.hideDay1Hint();
    f.fogBite = this.weather.effects.fogCatch;
    f.eventBite = this.weatherNow;
    this.minigame = new CatchMinigame(this, f.species, state.rod, state.sea.chaosMult);
    this.minigame.layout(uiScale());
    this.restock(0);
  }

  /**
   * The tug key, button or a click mid-fight pops a Tug Bubble. Feedback scales with the grade (v0.5):
   * Good = snappy yank + splash; Great = 40 ms hitstop, upward camera kick, foam + sparks;
   * Perfect = 65 ms hitstop, white flash, screen-shake + zoom punch, a big yank and spray.
   * (Rings, banners and the panel flash live in CatchMinigame; sound in AudioManager.tugPop.)
   */
  private tugPop() {
    const grade: TugGrade | null = this.minigame?.pop() ?? null;
    const f = this.hooked;
    if (!grade || !f) return;
    const B = MINIGAME.bubble;
    this.hitStop = Math.max(this.hitStop, B.hitStopMs[grade] / 1000);
    this.yank = Math.max(this.yank, B.yank[grade]);
    this.camKick = Math.max(this.camKick, B.camKick[grade]);
    this.zoomKick = Math.max(this.zoomKick, B.zoomKick[grade]);
    // A growl right after would cut the stronger shake short.
    if (grade === 'perfect') { rumble('perfect'); this.growlCue = Math.max(this.growlCue, LEGENDARY.growlEvery / 2); }
    const fx = f.sprite.x, fy = f.sprite.y;
    if (grade === 'good') {
      this.splashFx.explode(10, fx, fy - 2);
    } else if (grade === 'great') {
      this.splashFx.explode(16, fx, fy - 2);
      this.sparkleFx.explode(10, fx, fy);
      this.shockwave(fx, fy, 0xffcd5a, 34, 380);
    } else {
      this.splashFx.explode(28, fx, fy - 2);
      this.sparkleFx.explode(22, fx, fy);
      this.shockwave(fx, fy, 0xffffff, 26, 240);
      this.shockwave(fx, fy, 0xffcd5a, 60, 520);
      this.cameras.main.flash(110, 255, 244, 214, true);
      this.cameras.main.shake(220, 0.009, true);
    }
  }

  /** Golden radial shockwave ring in the water around the hooked fish. */
  private shockwave(x: number, y: number, color: number, radius: number, ms: number, alpha = 1) {
    const g = this.add.graphics().setDepth(24).setAlpha(alpha);
    this.tweens.addCounter({
      from: 0, to: 1, duration: ms, ease: 'Cubic.easeOut',
      onUpdate: (tw) => {
        const k = tw.getValue() ?? 0;
        g.clear().lineStyle(2.5 * (1 - k) + 0.5, color, 1 - k).strokeCircle(x, y, 4 + k * radius);
      },
      onComplete: () => g.destroy(),
    });
  }

  private endFight(success: boolean) {
    const f = this.hooked!;
    const catchSec = this.minigame?.elapsed ?? null;
    this.minigame?.destroy();
    this.minigame = null;
    this.hooked = null;
    this.letGo();
    audio.setTension(0);
    if (success) {
      // Fog never starts mid-fight, so a fog catch is one hooked in the fog.
      const fog = f.fogBite === true;
      state.addCatch(f.species, fog ? 'fog' : undefined);
      for (const id of [f.eventBite, this.weatherNow]) if (id) countWeather(state, id);
      const weightKg = rollWeightKg(f.species);
      showAwards(this, recordCatch(f.species, { weightKg, catchSec: catchSec ?? undefined }));
      if (wishAtSea(state, f, weightKg)) this.wishDone?.();
      this.mode = 'landing';
      const craving = state.craves(f);
      const kg = weightKg < 10 ? weightKg.toFixed(2) : weightKg.toFixed(1);
      this.popup(`${f.legendary ? 'LEGENDARY! ' : ''}${speciesById(f.species).name} · ${kg} kg${craving ? `  Craving ×${CRAVING_MULTIPLIER}` : ''}${fog ? '  Fog catch' : ''}`, craving || f.legendary ? 'craving' : 'catch');
      f.sprite.clearTint();
      if (f.legendary) {
        audio.legendLand();
        this.cameras.main.flash(200, 255, 236, 190, true);
        this.shockwave(f.sprite.x, f.sprite.y, f.legendary.color, 90, 700);
        this.sparkleFx.explode(40, f.sprite.x, f.sprite.y);
        f.legendary.aura.destroy();
      }
      this.tweens.add({
        targets: f.sprite, x: this.boat.x + this.boat.anchors.landing.x, y: this.boat.y + this.boat.anchors.landing.y, angle: 360, scale: 0.5, duration: 450, ease: 'Quad.easeOut',
        onComplete: () => {
          // Landing juice: splash + sparkles at the kayak and a tiny camera punch.
          audio.land();
          this.splashFx.explode(16, this.boat.x + this.boat.anchors.landing.x, OCEAN.surfaceY);
          this.sparkleFx.explode(10, this.boat.x + this.boat.anchors.landing.x, this.boat.y + this.boat.anchors.landing.y);
          this.cameras.main.shake(90, 0.004);
          f.sprite.destroy();
          f.shimmer?.destroy();
          this.fish = this.fish.filter((o) => o !== f);
          // A landed legendary or festival fish isn't replaced.
          if (!f.legendary && !f.festival) this.stock.taken(f.tier);
          this.restock(0);
          this.mode = 'ready';
          this.hookX = this.tipX;
          this.hookY = OCEAN.surfaceY;
        },
      });
    } else {
      this.popup('Line snapped!', 'snap');
      this.cameras.main.shake(200, 0.008);
      audio.snap();
      f.hooked = false;
      f.immuneUntil = this.elapsed + OCEAN.escapeImmunity;
      f.sprite.angle = 0;
      f.baseY = f.legendary ? bandTop(5) + OCEAN.bandHeight - LEGENDARY.floorPad
        : Phaser.Math.Clamp(this.hookedFromY, bandTop(f.tier) + 24, bandTop(f.tier) + OCEAN.bandHeight - 24);
      if (f.legendary) f.sprite.setTint(0x2a1e3a);
      f.speed *= 2.5;
      this.time.delayedCall(2500, () => { f.speed /= 2.5; });
      this.restock(0);
      this.mode = 'reeling';
    }
  }

  /** What just happened on the hook: gold for a craving, coral for a snap. Any other news goes to the toast lane. */
  private popup(msg: string, kind: 'catch' | 'craving' | 'snap') {
    this.hud.toast(msg, kind);
  }

  // ---------- loop ----------
  update(_time: number, deltaMs: number): void {
    if (this.pause.paused || this.asking) return;
    this.follow3d();
    const dt = Math.min(deltaMs / 1000, 0.05);
    if (this.hitStop > 0) { this.hitStop -= dt; return; }
    this.elapsed += dt;
    this.pointerSteersFor -= dt;
    this.coast.update(dt);
    for (const p of this.plankton) {
      p.s.x += p.vx * dt; p.s.y += p.vy * dt;
      if (p.s.y < OCEAN.surfaceY + 4) p.s.y = OCEAN.worldHeight - 10;
      if (p.s.x < 0) p.s.x = GAME_WIDTH; else if (p.s.x > GAME_WIDTH) p.s.x = 0;
    }
    this.updateFish(dt);
    this.restock(dt);
    if (this.day1Hint && this.mode !== 'briefing') {
      this.day1HintLeft -= dt;
      if (this.day1HintLeft <= 0) this.hideDay1Hint();
    }

    if (this.mode !== 'briefing' && this.mode !== 'over') {
      this.sea.step(dt);
      const hookedNow = this.mode === 'fighting' || this.mode === 'landing';
      if (this.sea.over) {
        if (hookedNow && MINIGAME.eventTimeAfterDayEnds) {
          // "Last Cast" grace: hold nightfall until the hooked fish is landed or lost, never drop it silently.
          if (!this.lastCast && this.mode === 'fighting') { this.lastCast = true; laneNote(this, 'Last cast! Sunset waits for this one', NEWS_MS, 'good'); }
        } else if (this.mode === 'fighting') {
          this.endFight(false);
        } else if (this.mode !== 'landing') { this.endDay(); return; }
      }
      this.updateSea(dt);
    }

    const left = isHeld(this, 'left'), right = isHeld(this, 'right'), stick = padStick(this, 'L').x;
    if (left || right) this.steerSource = 'keys';
    // With the pad in hand the mouse steers nothing until it moves again.
    if (device.now === 'pad') { this.steerSource = 'keys'; this.pointerSteersFor = 0; }
    const pointer = this.input.activePointer;
    const pointerX = pointer.x / RENDER_ZOOM; // screen X in world units (the camera never scrolls sideways)
    const steerInput = () => {
      let steer = (right ? 1 : 0) - (left ? 1 : 0) || stick;
      if (!steer && this.pointerSteersFor > 0) {
        const dx = pointerX - this.hookX;
        if (Math.abs(dx) > 3) steer = Math.sign(dx) * Math.min(1, Math.abs(dx) / 30);
      }
      return steer;
    };
    // Strong Current nudges the hook sideways in a slowly pulsing drift; a Whale Swell pushes it steadily the same way.
    const drift = (state.sea.hookDrift * (0.6 + 0.4 * Math.sin(this.elapsed * 0.5)) + this.weather.effects.hookDrift) * this.driftDir * dt;

    switch (this.mode) {
      case 'ready':
        this.hookX = this.tipX;
        this.hookY = OCEAN.surfaceY;
        if (this.holding && !this.sea.over) this.startDrop();
        break;
      case 'sinking': {
        if (!this.holding) { this.mode = 'reeling'; break; }
        const prevY = this.hookY;
        this.hookX = Phaser.Math.Clamp(this.hookX + steerInput() * state.rod.steerSpeed * dt + drift, 8, GAME_WIDTH - 8);
        this.hookY = Math.min(OCEAN.worldHeight - 30, this.hookY + state.rod.dropSpeed * dt);
        this.checkBite(prevY);
        break;
      }
      case 'reeling': {
        if (this.holding) { this.mode = 'sinking'; break; }
        const prevY = this.hookY;
        const steer = steerInput();
        if (steer) this.hookX += steer * state.rod.steerSpeed * dt;
        else this.hookX = Phaser.Math.Linear(this.hookX, this.tipX, Math.min(1, dt * 0.8));
        this.hookX = Phaser.Math.Clamp(this.hookX + drift, 8, GAME_WIDTH - 8);
        this.hookY -= state.rod.reelSpeed * dt;
        audio.ratchet(Math.min(1, state.rod.reelSpeed / RODS[RODS.length - 1].reelSpeed));
        if (this.hookY <= OCEAN.surfaceY) { this.hookY = OCEAN.surfaceY; this.mode = 'ready'; break; }
        this.checkBite(prevY);
        break;
      }
      case 'fighting': {
        const mg = this.minigame!;
        mg.weatherChaos = this.weather.effects.fightChaos;
        // The needle follows the mouse automatically (no click needed) unless the keys or the pad took over.
        mg.update(dt, { left, right, stick, pointerX: this.steerSource === 'mouse' ? pointerX : null });
        audio.setTension(1 - mg.tension / mg.tensionMax + (mg.inZone ? 0 : 0.25));
        if (mg.inZone) audio.ratchet(0.3);
        this.hookY = Phaser.Math.Linear(this.hookedFromY, OCEAN.surfaceY + 6, mg.progress);
        const f = this.hooked!;
        this.swim(f, dt, 20);
        f.sprite.x = this.hookX + Math.sin(this.elapsed * (10 + f.tier * 3)) * (2 + f.tier);
        f.sprite.y = this.hookY + 6 - this.yank;
        f.sprite.angle = Math.sin(this.elapsed * 14) * 12 - this.yank * 1.5;
        if (f.legendary) this.legendFightFx(f, mg, dt);
        if (mg.result === 'caught') this.endFight(true);
        else if (mg.result === 'snapped') this.endFight(false);
        break;
      }
    }

    for (const f of this.fish) f.shimmer?.update(this.elapsed, this.still);
    this.drawSea(dt);
    this.hook.setPosition(Math.round(this.hookX), Math.round(this.hookY - this.yank));
    this.line.clear();
    this.line.lineStyle(1, 0xeaf4ef, 0.7);
    this.line.lineBetween(this.tipX, this.tipY, this.hook.x + 1, this.hook.y);

    // Reeling an empty hook up: lead the camera upward a little so fish above the hook are easier to read.
    const leadTarget = this.mode === 'reeling' ? OCEAN.reelLookAhead : 0;
    this.lookAhead = Phaser.Math.Linear(this.lookAhead, leadTarget, Math.min(1, dt * OCEAN.lookAheadRate));
    const targetScroll = this.mode === 'ready' || this.mode === 'briefing' || this.mode === 'landing' ? 0 : this.hookY - 110 - this.lookAhead;
    const cam = this.cameras.main;
    // Manual bounds (camera bounds assume a centered zoom origin; ours is top-left).
    this.camY = Phaser.Math.Clamp(Phaser.Math.Linear(this.camY, targetScroll, Math.min(1, dt * 5)), 0, OCEAN.worldHeight - GAME_HEIGHT);
    // v0.5 tug juice: decay the yank / kick / zoom punch, then apply them on top of the follow position.
    const decay = (v: number, rate: number) => (v > 0.01 ? v * Math.exp(-rate * dt) : 0);
    this.yank = decay(this.yank, 9);
    this.camKick = decay(this.camKick, 12);
    this.zoomKick = decay(this.zoomKick, 14);
    // The zoom punch scales from the top-left origin, so scroll by half the lost view to keep it centred.
    const z = 1 + this.zoomKick;
    cam.setZoom(RENDER_ZOOM * z);
    cam.scrollX = (GAME_WIDTH - GAME_WIDTH / z) / 2;
    cam.scrollY = Math.max(0, this.camY - this.camKick) + (GAME_HEIGHT - GAME_HEIGHT / z) / 2;
    this.updateHud();
  }

  /** The 3D hull rides the same wave as the boat, a legendary's glow lights the rocks around it, and the sky follows the weather. */
  private follow3d() {
    const b = this.backdrop.current;
    if (!b) return;
    const f = this.fish.find((o) => o.legendary);
    b.follow(this.boat.bobY, f?.legendary?.aura.active ? { x: f.sprite.x, y: f.sprite.y, color: f.legendary.color } : null);
    b.weather(this.weather.def?.id ?? null, this.skyK);
  }

  // ---------- weather and the rival boat ----------
  /** Both run on the day's clock: they wait through the briefing and stop at nightfall. */
  private updateSea(dt: number) {
    // Debug: window.__weather = 'squall' | 'fog' | 'swell' | 'sunbreak' brings that event in now, after its warning.
    const want = (window as unknown as { __weather?: string }).__weather;
    if (want && want !== this.forcedWeather && weatherById(want)) {
      this.forcedWeather = want;
      this.weather.force(want as WeatherId, this.sea.weatherLeft);
    }
    const change = this.weather.update(dt, this.sea.weatherLeft, this.mode === 'fighting');
    const def = this.weather.def;
    if (change === 'started' && def) {
      for (const tier of this.weather.extraFish) this.addExtra(tier);
      laneNote(this, `${def.name}! ${def.blurb}`, NEWS_MS, 'good');
    } else if (change === 'ended' && def) laneNote(this, `The ${def.name.toLowerCase()} passes`);

    if (!this.rival) return;
    if (this.sea.rivalsGone && !this.rival.gone) {
      this.rival.packUp(catchValue(state.caught));
      laneNote(this, `${this.rival.def.name} heads home for the day`);
    }
    const landed = this.rival.update(dt, this.fishViews(), state.cravings);
    if (landed !== null) this.rivalLands(landed);
  }

  /** The rival's catch flies to its boat, and a new fish swims in later, as after one of yours. */
  private rivalLands(id: number) {
    const f = this.fish.find((o) => o.id === id);
    if (!f || !this.rival || !this.rivalView) return;
    this.fish = this.fish.filter((o) => o !== f);
    f.shimmer?.destroy();
    this.stock.taken(f.tier);
    this.restock(0);
    const to = this.rivalView.landing;
    this.splashFx.explode(8, f.sprite.x, f.sprite.y);
    this.tweens.add({
      targets: f.sprite, x: to.x, y: to.y, angle: -360, scale: 0.5, duration: 600, ease: 'Quad.easeOut',
      onComplete: () => { f.sprite.destroy(); this.splashFx.explode(6, to.x, OCEAN.surfaceY); },
    });
    laneNote(this, `${this.rival.def.name} landed a ${speciesById(f.species).name}`);
  }

  /** Sky, rain and fog, and the rival's boat, line and marker. */
  private drawSea(dt: number) {
    const target = this.weather.sky(this.sea.weatherLeft);
    this.skyK += (target - this.skyK) * Math.min(1, dt * (target > this.skyK ? 2.5 : 3 / WEATHER.clearTime));
    this.weatherFx.update(dt, this.weather.def?.id ?? null, this.skyK, this.still);
    if (!this.rival || !this.rivalView) return;
    if (this.rival.gone) { this.rivalView.leave(dt); return; }
    const t = this.fish.find((f) => f.id === this.rival!.target);
    this.rivalView.update(dt, t ? { x: t.sprite.x, y: t.sprite.y } : null, this.rival.value, this.rival.raceValue(catchValue(state.caught)));
  }

  /** Legendary fight visuals: amber / crimson flashing while it dives, red sparks when you strain. */
  private legendFightFx(f: SwimFish, mg: CatchMinigame, dt: number) {
    if (mg.phase !== this.lastPhase) {
      this.lastPhase = mg.phase;
      if (mg.phase === 'dive') { this.cameras.main.shake(260, 0.006); this.splashFx.explode(18, f.sprite.x, f.sprite.y); }
      if (mg.phase === 'tired') this.shockwave(f.sprite.x, f.sprite.y, 0x5ee8a6, 50, 700);
    }
    if (mg.phase === 'dive') {
      this.growlCue -= dt;
      if (this.growlCue <= 0) { this.growlCue = LEGENDARY.growlEvery; rumble('growl'); }
      const on = Math.sin(this.elapsed * 16) > 0;
      f.sprite.setTint(on ? 0xff4a3a : 0xffb03a);
      f.sprite.angle += 18 * Math.sign(Math.sin(this.elapsed * 3)); // nose-down thrash
    } else if (mg.phase === 'tired') {
      f.sprite.setTint(0xcfeee0);
      f.sprite.angle *= 0.3; // barely fighting
      f.sprite.x = this.hookX + Math.sin(this.elapsed * 3) * 1.5;
    } else f.sprite.clearTint();
    if (mg.straining) {
      this.sparkCue -= dt;
      if (this.sparkCue <= 0) {
        this.sparkCue = 0.08;
        this.sparkleFx.explode(3, this.hookX, this.hookY - 4);
        this.shockwave(this.hookX, this.hookY - 2, 0xff4a3a, 12, 220);
        this.cameras.main.shake(60, 0.003);
      }
    }
  }

  /** End the day, but ask first while there is daylight left to lose. */
  private askEndDay() {
    if (!this.canEnd || this.asking) return;
    const q = endDayQuestion(this.sea, state.caught.length);
    if (!q) { this.endDay(); return; }
    this.letGo();
    const still = (on: boolean) => {
      this.asking = this.time.paused = on;
      if (on) { this.tweens.pauseAll(); audio.stopLoops(); } else this.tweens.resumeAll();
    };
    still(true);
    askFirst(this, 'nautical', q, () => { still(false); this.endDay(); }, () => still(false));
  }

  private endDay() {
    if (this.mode === 'over') return;
    if (this.minigame) { this.minigame.destroy(); this.minigame = null; }
    this.mode = 'over';
    this.letGo();
    audio.stopLoops();
    this.updateHud();
    const slots = GameState.slotsOf(state.caught);
    let race = '';
    if (this.rival) {
      const { name } = this.rival.def;
      const r = settleRace(state, this.rival.race, this.rival.raceValue(catchValue(state.caught)), this.rival.value);
      race = r.won ? `. You out-fished ${name}${r.prize ? `: +${money(r.prize)}` : ''}` : `. ${name} out-fished you today`;
    }
    this.hud.showEndCard(this.sea.open ? 'Heading in' : this.sea.over ? 'Sun is setting' : 'Heading in early', `${state.caught.length} fish, ${slots} slot${slots === 1 ? '' : 's'} caught${race}`);
    this.time.delayedCall(1600, () => {
      // v0.4: every catch gets packed into the cooler's ice grid (shapes may not fit even when slots do).
      // v0.6: with a fish somebody ordered, stop at the pier's Special Orders board on the way in.
      if (hasOrderMatch('day')) goTo(this, 'SpecialOrders', { from: 'day' });
      else if (state.caught.length) goTo(this, 'CoolerSelect');
      else { state.cooler = []; goTo(this, 'Transition', { kind: 'evening', next: state.nightScene }); }
    });
  }
}
