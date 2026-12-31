// Crab & shrimp pots. With pots on deck this scene is the placement game (ui/traps/potPlacement.ts);
// with a haul waiting, you winch last night's wire pots up at dawn. Hold (or tap) Space or the mouse
// to crank, or A or RT on a gamepad; tension climbs while you crank and falls when you ease off, and swells yank the rope. Keep
// it in the sweet band to reel fast, let it max out and the rope snaps (the catch is lost, never the
// pot). Then sell the haul. Physics: systems/TrapHaul.ts. Tuning and loot: config/trapData.ts.
// Money and save rules: systems/PierActivities.ts.
import Phaser from 'phaser';
import { SKIN_TONES } from '../config/avatarData';
import { HAUL, LOOT_KINDS, type LootKind, type SpotGrade } from '../config/trapData';
import { attachBackdrop, backdropModule, showArt } from '../render3d/backdrop';
import type { PotFloorState } from '../render3d/MinigameBackdrops3D';
import { state } from '../state/GameState';
import { pantryWith } from '../systems/FoodTruck';
import { audio } from '../systems/AudioManager';
import { beginHaul, canDropPots, dropPots, sellHaul, trapsReady } from '../systems/PierActivities';
import { PotHaul, lootValue, noLoot, rollLoot, type Loot } from '../systems/TrapHaul';
import { silhouette } from '../ui/dye';
import { makeAvatar } from '../ui/avatarArt';
import { TrapOverlay } from '../ui/dom/trapOverlay';
import { CRITTER, MINI, POT_H, POT_W, ensureTrapSprites } from '../ui/traps/critters';
import { BOOM_Y, DECK_Y, DawnSea, POT_SPOTS, SEA } from '../ui/traps/dawnArt';
import { PotPlacement } from '../ui/traps/potPlacement';
import { drawRope, drawSnappedRope } from '../ui/traps/ropeArt';
import { onAction, setSteps } from '../ui/actions';
import { guardCard, LeaveCard, padCap } from '../ui/dom/pierPad';
import { goTo } from '../ui/widgets';

const HOOK_Y = BOOM_Y + 10; // where the rope leaves the trolley block
const BRIDLE = 8; // rope bridle above the pot frame
const HAUL_3D = backdropModule<void>(() => import('../render3d/MinigameBackdrops3D').then((m) => m.TrapBackdrop3D));
const FLOOR_3D = backdropModule<PotFloorState>(() => import('../render3d/MinigameBackdrops3D').then((m) => m.PotFloorBackdrop3D));
const SURFACED = SEA + 20; // pot base y when it breaks the surface
const HANG_BASE = HOOK_Y + BRIDLE + POT_H + 2; // pot base y while it hangs under the boom
const DECK_BASE = DECK_Y + 5;
const DECK_SPOTS = [104, 146, 186];
const WINCH = { x: 50, y: 62, r: 11 };
// Landing beats, in seconds: up out of the water, across to the deck, down on the planks.
const LAND = { up: 0.2, over: 0.52, down: 0.68 };
const POP = { gap: 0.045, fly: 0.26, rest: 0.32 }; // the catch tumbling out, and the look at it after
const HINT = 'Hold to crank. Ease off when the rope turns red.';
const CARD_GUARD = 0.35; // seconds a new card ignores a press meant for the winch

const ease = (t: number) => { const u = Math.max(0, Math.min(1, t)); return u * u * (3 - 2 * u); };
const mix = (a: number, b: number, t: number) => a + (b - a) * t;

type Phase = 'hooking' | 'crank' | 'landing' | 'snapped' | 'summary';

interface PotView {
  x: number; base: number; // centre x, base y
  img: Phaser.GameObjects.Image;
  inside: { img: Phaser.GameObjects.Image; kind: LootKind; ph: number; hx: number; hy: number; vx: number; vy: number }[];
  grade: SpotGrade; // the ground it soaked on
  loot: Loot;
  bonus: number;
  place: 'seabed' | 'rope' | 'deck' | 'afloat';
}
interface Bit { x: number; y: number; vx: number; vy: number; g: number; life: number; max: number; c: number; s: number; }
interface Popped { img: Phaser.GameObjects.Image; kind: LootKind; x0: number; y0: number; x1: number; y1: number; at: number; done: boolean; }

export class TrapHaulScene extends Phaser.Scene {
  private ui!: TrapOverlay;
  private sea!: DawnSea;
  private placing: PotPlacement | null = null;
  private leaveCard!: LeaveCard;
  private ropeG!: Phaser.GameObjects.Graphics;
  private rigG!: Phaser.GameObjects.Graphics;
  private fxG!: Phaser.GameObjects.Graphics;
  private pots: PotView[] = [];
  private idx = 0;
  private haul: PotHaul | null = null;
  private phase: Phase = 'hooking';
  private u = 0; // seconds in the current phase
  private t = 0;
  private crank = 0; // crank angle
  private trolley = 0; // block x
  private trolleyFrom = 0;
  private held = { key: false, mouse: false };
  private begun = false;
  private sold = false;
  private leaving = false;
  private landed = noLoot();
  private shown = noLoot(); // what the tally shows (it counts up as the catch pops out)
  private shownCash = 0;
  private bonus = 0;
  private snaps = 0;
  private bits: Bit[] = [];
  private popped: Popped[] = [];
  private breakY = 0;
  private wasFree = false;
  private wasSwell = 'calm';
  private swellSeen = 0;
  private count: { from: number; to: number; u: number; set: (n: number) => void } | null = null;
  private still = false;
  private clanked = false;

  constructor() { super('TrapHaul'); }

  create(): void {
    this.input.enabled = true;
    this.pots = []; this.bits = []; this.popped = [];
    this.idx = 0; this.haul = null; this.phase = 'hooking'; this.u = 0; this.t = 0; this.crank = 0;
    this.held = { key: false, mouse: false };
    this.begun = this.sold = this.leaving = false;
    this.landed = noLoot(); this.shown = noLoot(); this.shownCash = 0; this.bonus = 0; this.snaps = 0;
    this.count = null; this.swellSeen = 0; this.wasSwell = 'calm';
    this.still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.placing = null;
    this.leaveCard = new LeaveCard(this);
    setSteps(this, () => (this.leaving ? null : this.placing ? this.placing.step : this.phase === 'summary' ? 'pier.card' : 'pots.haul'));
    if (!trapsReady()) {
      if (canDropPots()) this.startPlacing(); else { this.leaving = true; goTo(this, 'UpgradeShop', { pots: true }); }
      return;
    }

    this.cameras.main.fadeIn(300, 236, 232, 214);
    audio.setAmbient('day');
    ensureTrapSprites(this);
    this.sea = new DawnSea(this);
    attachBackdrop<void>(this, { module: HAUL_3D, state: () => undefined, on3d: (on) => showArt(this, this.sea.scenery, !on) });
    this.ropeG = this.add.graphics().setDepth(12);
    this.rigG = this.add.graphics().setDepth(23);
    this.fxG = this.add.graphics().setDepth(32);
    makeAvatar(this, 27, DECK_Y + 9).setDepth(22);
    for (let i = 0; i < Math.min(state.crabTraps.owned, POT_SPOTS.length); i++) this.pots.push(this.makePot(i));
    this.trolley = this.trolleyFrom = DECK_SPOTS[2] + 10;

    this.ui = new TrapOverlay(this, {
      onLeave: () => this.stop(), onSell: () => this.sell(), onDrop: () => this.dropAgain(), onHarbor: () => this.exit(),
    });
    this.ui.setPot(0, this.pots.length);
    this.hint();
    this.bindInput();
  }

  /** Pots on deck: find each one a spot. They only go down once all of them are placed and confirmed. */
  private startPlacing(): void {
    this.cameras.main.fadeIn(300, 23, 60, 72);
    audio.setAmbient('day');
    const back = () => { this.cameras.main.resetFX(); goTo(this, 'UpgradeShop', { pots: true }); };
    this.placing = new PotPlacement(this, state.crabTraps.owned, {
      onPlaced: (grades) => { dropPots(grades); back(); },
      onLeave: () => { audio.click(); back(); },
    }, this.still);
    const { view } = this.placing;
    attachBackdrop<PotFloorState>(this, { module: FLOOR_3D, state: () => view.set, on3d: (on) => showArt(this, view.scenery, !on) });
  }

  private bindInput(): void {
    const releaseAll = () => { this.held.key = this.held.mouse = false; };
    const mouseUp = () => { this.held.mouse = false; };
    this.input.on('pointerdown', (p: Phaser.Input.Pointer) => { if (p.leftButtonDown() || p.wasTouch) this.held.mouse = true; });
    window.addEventListener('pointerup', mouseUp);
    window.addEventListener('mouseup', mouseUp);
    window.addEventListener('touchend', mouseUp);
    window.addEventListener('pointercancel', releaseAll);
    window.addEventListener('blur', releaseAll);
    document.addEventListener('visibilitychange', releaseAll);
    const pageHide = (e: PageTransitionEvent) => { if (!e.persisted) this.settle(); };
    window.addEventListener('pagehide', pageHide);
    guardCard(this, () => this.phase === 'summary' && this.u <= CARD_GUARD);
    onAction(this, (e) => {
      if (e.id === 'crank') {
        this.held.key = e.down;
        if (!e.down) e.prevent(); // the press was already handled; don't let the browser click a focused button too
      } else if (e.down && e.id === 'main') this.ui.pressFocused();
      else if (e.down && e.id === 'leave') { if (e.device === 'pad' && this.phase !== 'summary') this.askLeave(); else this.stop(); }
    });
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      releaseAll();
      window.removeEventListener('pointerup', mouseUp);
      window.removeEventListener('mouseup', mouseUp);
      window.removeEventListener('touchend', mouseUp);
      window.removeEventListener('pointercancel', releaseAll);
      window.removeEventListener('blur', releaseAll);
      document.removeEventListener('visibilitychange', releaseAll);
      window.removeEventListener('pagehide', pageHide);
      audio.stopLoops();
      this.settle(); // whatever way we left, a haul that came up is paid for
    });
  }

  private makePot(i: number): PotView {
    const grade = state.crabTraps.spots[i] ?? 'good';
    const loot = rollLoot(grade);
    const spot = POT_SPOTS[i];
    const potImg = this.add.image(0, 0, 'trap-pot').setOrigin(0).setDepth(11);
    const inside: PotView['inside'] = [];
    for (const kind of LOOT_KINDS) for (let n = 0; n < loot[kind]; n++) {
      const img = this.add.image(0, 0, MINI[kind]).setDepth(10);
      inside.push({ img, kind, ph: Math.random() * 6, hx: 0, hy: 0, vx: 0, vy: 0 });
    }
    return { x: spot.x, base: spot.y, img: potImg, inside, grade, loot, bonus: 0, place: 'seabed' };
  }

  // ------------------------------------------------------------------ money and exits

  private get total(): number { return lootValue(this.landed) + this.bonus; }

  /** Pay for the landed haul, exactly once, however the scene ends. */
  private settle(): boolean {
    if (this.sold || !this.begun) return false;
    this.sold = true;
    if (this.total > 0) sellHaul(this.total, this.landed.shrimp);
    return true;
  }

  private sell(): void {
    const from = state.money;
    if (this.phase !== 'summary' || !this.settle()) return;
    audio.coin();
    const { jar } = this.ui.sold(this.total);
    jar(from);
    this.count = { from, to: state.money, u: 0, set: jar };
  }

  /** Straight on to the placement game: the scene restarts and finds empty pots on deck. */
  private dropAgain(): void {
    if (this.leaving) return;
    this.leaving = true;
    this.settle();
    audio.click();
    goTo(this, 'TrapHaul', { from: 'harbor' });
  }

  /** Escape / the corner button: before the first crank the haul stays for later, after it we sum up. */
  private stop(): void {
    if (this.leaving) return;
    if (!this.begun || this.phase === 'summary') { this.exit(); return; }
    audio.click();
    this.showSummary();
  }

  private askLeave(): void {
    audio.click();
    audio.stopLoops();
    this.leaveCard.ask(this.begun
      ? { title: 'Stop here?', text: 'Any pot that is not up yet loses its catch. The rest is yours to sell.', stay: 'Keep cranking', leave: 'Stop here' }
      : { title: 'Head back now?', text: 'You have not cranked yet, so the whole haul waits for you.', stay: 'Stay here', leave: 'Back to the harbor' }, () => this.stop());
  }

  private exit(): void {
    if (this.leaving) return;
    this.leaving = true;
    this.settle();
    audio.click();
    audio.stopLoops();
    this.cameras.main.resetFX(); // a fade-out is ignored while the opening fade-in still runs
    goTo(this, 'UpgradeShop', { pots: true });
  }

  private showSummary(): void {
    if (this.phase === 'summary') return;
    const cur = this.pots[this.idx];
    if (this.phase === 'landing') { cur.place = 'deck'; cur.x = DECK_SPOTS[this.idx]; cur.base = DECK_BASE; cur.inside.forEach((c) => c.img.setVisible(false)); }
    else if (this.phase === 'snapped') cur.place = 'afloat';
    else { cur.place = 'seabed'; cur.base = POT_SPOTS[this.idx].y; } // let go: it drops back to the bottom
    this.setPhase('summary');
    audio.stopLoops();
    this.held.key = this.held.mouse = false;
    for (const p of this.popped) p.img.destroy();
    this.popped = [];
    const left = this.pots.filter((p) => p.place === 'seabed').length;
    for (const p of this.pots) if (p.place === 'seabed') this.release(p);
    this.ui.showSummary({ loot: { ...this.landed }, bonus: this.bonus, snaps: this.snaps, left, total: this.total, pantry: pantryWith(state, this.landed.shrimp) });
    if (this.total > 0) audio.chime();
  }

  // ------------------------------------------------------------------ loop

  private setPhase(p: Phase): void { this.phase = p; this.u = 0; }

  update(_t: number, dms: number): void {
    const dt = Math.min(dms / 1000, 0.05);
    if (this.placing) { this.placing.update(dt); return; }
    if (!this.pots.length || this.leaveCard.open) return;
    this.t += dt;
    this.u += dt;
    const holding = this.held.key || this.held.mouse;

    if (this.phase === 'hooking') this.runHooking();
    else if (this.phase === 'crank') this.runCrank(dt, holding);
    else if (this.phase === 'landing') this.runLanding(dt);
    else if (this.phase === 'snapped') this.runSnapped(dt);

    if (this.phase !== 'crank') { audio.setTension(0); this.sea.swellAmp = Math.max(0, this.sea.swellAmp - dt * 9); }
    if (this.count) {
      const c = this.count;
      c.u = Math.min(1, c.u + dt / 0.8);
      c.set(Math.round(mix(c.from, c.to, 1 - (1 - c.u) ** 3)));
      if (c.u >= 1) this.count = null;
    }
    this.sea.update(this.t);
    this.paintPots(dt);
    this.paintRope();
    this.paintRig();
    this.paintBits(dt);
  }

  private hint(): void { this.ui.message(HINT, 'hint', ['Hold', padCap('pots.haul/crank'), 'to crank. Ease off when the rope turns red.']); }

  /** The trolley rolls out over the next pot and its hook drops to the bridle. */
  private runHooking(): void {
    const p = this.pots[this.idx];
    this.trolley = mix(this.trolleyFrom, p.x, ease(this.u / 0.3));
    if (this.u < 0.5) return;
    this.haul = new PotHaul(this.idx);
    this.wasFree = false;
    p.place = 'rope';
    this.setPhase('crank');
  }

  private runCrank(dt: number, holding: boolean): void {
    const h = this.haul!, p = this.pots[this.idx], spot = POT_SPOTS[this.idx];
    if (holding && !this.begun) { this.begun = true; beginHaul(); this.ui.setStarted(); }
    const outcome = h.update(dt, holding);
    this.crank += h.spin * (h.inSweet ? 13 : 9) * dt;
    if (h.spin > 0.05) audio.ratchet(h.spin * (h.inSweet ? 1 : 0.6));
    audio.setTension(h.tension > 0.12 ? h.tension : 0);

    if (h.free && !this.wasFree) { this.wasFree = true; this.puff(p.x, spot.y); }
    const lifting = h.swell === 'lift';
    const bob = this.sea.surfaceY(p.x, this.t) - SEA;
    p.base = mix(spot.y, SURFACED, h.progress) + (h.free ? bob * 0.6 : 0);
    if (h.free && h.spin > 0.3 && Math.random() < dt * 16) this.bubble(p.x + (Math.random() - 0.5) * 30, p.base);

    // The swell is a real wave: it rolls in from the right and reaches the rope as the yank begins.
    if (h.swell === 'coming') {
      this.sea.swellX = mix(500, p.x + 14, 1 - h.swellLeft / HAUL.swellTelegraph);
      this.sea.swellAmp = Math.min(11, this.sea.swellAmp + dt * 26);
    } else if (lifting) this.sea.swellX = mix(p.x + 14, p.x - 46, 1 - h.swellLeft / HAUL.swellActive);
    else { this.sea.swellX -= dt * 90; this.sea.swellAmp = Math.max(0, this.sea.swellAmp - dt * 16); }
    if (h.swell !== this.wasSwell) {
      if (h.swell === 'coming' && this.swellSeen++ < 2) this.ui.message('Swell coming. Let go until it passes.', 'warn');
      if (lifting) audio.splash(0.35);
      if (h.swell === 'calm') { if (this.idx === 0) this.hint(); else this.ui.message(''); }
      this.wasSwell = h.swell;
    }

    const danger = h.tension > HAUL.danger;
    this.ui.tension(h.tension, danger ? 'danger' : h.inSweet ? 'sweet' : h.tension > HAUL.sweet[1] ? 'high' : 'slack', h.swell !== 'calm');
    if (danger && Math.random() < dt * 40) {
      const y = mix(HOOK_Y, SEA - 4, Math.random());
      this.bits.push({ x: p.x, y, vx: (Math.random() - 0.5) * 90, vy: -20 - Math.random() * 30, g: 180, life: 0.4, max: 0.4, c: 0xe8fbf4, s: 1 });
    }

    if (outcome === 'landed') this.land();
    else if (outcome === 'snapped') this.snapRope();
  }

  private land(): void {
    const p = this.pots[this.idx], h = this.haul!;
    p.bonus = h.bonus(p.loot);
    this.bonus += p.bonus;
    for (const k of LOOT_KINDS) this.landed[k] += p.loot[k];
    this.clanked = false;
    audio.splash(1);
    const prime = p.grade === 'perfect';
    this.splash(p.x, prime ? 2.2 : 1.6);
    this.ui.stamp(Math.min(p.x, 330), SEA + 44, p.grade); // clear of the tension gauge
    if (prime) {
      audio.tugPop('perfect');
      this.glitter(p.x, SEA - 4, 44);
      if (!this.still) this.cameras.main.shake(160, 0.0022);
    } else if (p.grade === 'good') audio.tugPop('good');
    this.wasSwell = 'calm';
    this.ui.tension(0, 'idle', false);
    this.ui.message(prime ? 'A full pot! That was the spot.' : h.clean > 0.7 ? 'Smooth cranking!' : 'Up she comes.', 'good');
    this.setPhase('landing');
  }

  private runLanding(dt: number): void {
    const p = this.pots[this.idx], spot = POT_SPOTS[this.idx], deckX = DECK_SPOTS[this.idx];
    const u = this.u;
    const travel = ease((u - LAND.up) / (LAND.over - LAND.up));
    this.trolley = mix(spot.x, deckX, travel);
    // The pot trails the trolley, then swings to rest.
    const lag = u < LAND.up ? 0 : u < LAND.over ? Math.sin(((u - LAND.up) / (LAND.over - LAND.up)) * Math.PI) * 9 : -Math.sin((u - LAND.over) * 20) * 5 * Math.max(0, 1 - (u - LAND.over) / 0.2);
    p.x = this.trolley + lag;
    p.base = u < LAND.up ? mix(SURFACED, HANG_BASE, ease(u / LAND.up)) : mix(HANG_BASE, DECK_BASE, ease((u - LAND.over - 0.02) / (LAND.down - LAND.over - 0.02)) ** 2);
    if (u < LAND.up) this.crank += dt * 16;
    if (u < LAND.down && Math.random() < dt * 60) this.bits.push({ x: p.x + (Math.random() - 0.5) * 34, y: p.base, vx: 0, vy: 20, g: 260, life: 0.5, max: 0.5, c: 0xd6f4ea, s: 1 });
    if (u >= LAND.down && !this.clanked) {
      this.clanked = true;
      p.place = 'deck';
      audio.clank();
      if (!this.still) this.cameras.main.shake(110, 0.0015);
      this.popCatch(p);
    }
    if (!this.clanked) return;
    let resting = true;
    for (const c of this.popped) {
      const f = (u - c.at) / POP.fly;
      if (f < 1) resting = false;
      c.img.setVisible(f > 0);
      if (f <= 0) continue;
      const k = Math.min(1, f);
      c.img.setPosition(Math.round(mix(c.x0, c.x1, k)), Math.round(mix(c.y0, c.y1, k) - Math.sin(k * Math.PI) * 30));
      if (k >= 1 && !c.done) {
        c.done = true;
        this.shown[c.kind]++;
        this.shownCash += lootValue({ ...noLoot(), [c.kind]: 1 });
        this.ui.tally(this.shown, this.shownCash, c.kind);
        audio.click();
      }
    }
    if (!resting) return;
    const end = Math.max(...this.popped.map((c) => c.at), LAND.down) + POP.fly;
    if (p.bonus) { this.shownCash += p.bonus; p.bonus = 0; this.ui.tally(this.shown, this.shownCash); }
    if (u > end + POP.rest) this.nextPot();
  }

  /** The door drops open and the catch tumbles out along the front of the deck, side by side to count. */
  private popCatch(p: PotView): void {
    const kinds: LootKind[] = p.inside.map((c) => c.kind);
    p.inside.forEach((c) => c.img.setVisible(false));
    const widths = kinds.map((k) => (k === 'shrimp' ? 17 : k === 'crab' ? 32 : 40));
    const total = widths.reduce((a, b) => a + b, 0);
    const squeeze = Math.min(1, 120 / total);
    const from = Math.max(82, Math.min(204 - total * squeeze, p.x - (total * squeeze) / 2));
    let x = from;
    if (p.grade === 'perfect') this.glitter(p.x, p.base - 14, 26);
    kinds.forEach((kind, i) => {
      const w = widths[i] * squeeze;
      const img = this.add.image(p.x, p.base - 12, CRITTER[kind]).setDepth(30 + (i % 2)).setVisible(false);
      this.popped.push({ img, kind, x0: p.x, y0: p.base - 12, x1: x + w / 2, y1: kind === 'shrimp' ? 93 - (i % 2) * 2 : 90, at: LAND.down + 0.03 + i * POP.gap, done: false });
      x += w;
    });
  }

  private snapRope(): void {
    const p = this.pots[this.idx];
    this.snaps++;
    audio.snap();
    this.breakY = mix(HOOK_Y, SEA, 0.55);
    if (!this.still) this.cameras.main.shake(200, 0.0028);
    for (let i = 0; i < 14; i++) this.bits.push({ x: p.x, y: this.breakY, vx: (Math.random() - 0.5) * 160, vy: (Math.random() - 0.5) * 120, g: 200, life: 0.5, max: 0.5, c: i % 2 ? 0xffd9a0 : 0xe88a4a, s: 1 });
    this.release(p);
    this.wasSwell = 'calm';
    this.ui.tension(0, 'idle', false);
    this.ui.message('The rope snapped and the catch got out. The pot floats back up, good as new.', 'warn');
    this.setPhase('snapped');
  }

  /** Whatever is inside swims for it. */
  private release(p: PotView): void {
    for (const c of p.inside) if (!c.vx) { c.vx = (Math.random() < 0.5 ? -1 : 1) * (26 + Math.random() * 40); c.vy = -8 + Math.random() * 34; }
  }

  private runSnapped(dt: number): void {
    const p = this.pots[this.idx];
    if (this.u < 0.45) p.base = Math.min(POT_SPOTS[this.idx].y, p.base + dt * 46);
    else {
      // The orange float takes over.
      p.place = 'afloat';
      if (p.base > SURFACED + 2 && Math.random() < dt * 24) this.bubble(p.x + (Math.random() - 0.5) * 24, p.base);
    }
    if (this.u > 1.5) this.nextPot();
  }

  private nextPot(): void {
    for (const c of this.popped) {
      const img = c.img;
      this.tweens.add({ targets: img, x: 60, y: 210, alpha: 0, duration: 420, ease: 'Quad.easeIn', delay: Math.random() * 120, onComplete: () => img.destroy() });
    }
    this.popped = [];
    this.haul = null;
    if (this.idx + 1 >= this.pots.length) { this.showSummary(); return; }
    this.idx++;
    this.trolleyFrom = this.trolley;
    this.ui.setPot(this.idx, this.pots.length);
    this.ui.message(this.idx === 1 ? 'This one sits deeper, and pulls harder.' : 'The deepest pot. Go gently.');
    this.setPhase('hooking');
  }

  // ------------------------------------------------------------------ drawing

  private paintPots(dt: number): void {
    this.pots.forEach((p, i) => {
      if (p.place === 'afloat') {
        const rest = this.sea.surfaceY(p.x, this.t) + 17;
        p.base += Math.max(-90 * dt, Math.min(90 * dt, (rest - p.base) * 0.2));
        p.x = POT_SPOTS[i].x + Math.sin(this.t * 0.8) * 1.5;
      }
      const x = Math.round(p.x - POT_W / 2), y = Math.round(p.base - POT_H);
      const onDeck = p.place === 'deck' || (p.place === 'rope' && y < SEA - 20);
      p.img.setPosition(x, y).setDepth(onDeck ? 26 : 11);
      // Water dims the pot with depth; it brightens as it rises into the light.
      const deep = Math.max(0, Math.min(1, (p.base - SEA) / 140));
      const s = (a: number, b: number) => Math.round(mix(a, b, deep));
      const tint = (s(255, 168) << 16) | (s(255, 214) << 8) | s(255, 218);
      p.img.setTint(tint);
      for (const c of p.inside) {
        if (!c.img.visible) continue;
        if (c.vx) {
          c.hx += c.vx * dt; c.hy += c.vy * dt;
          c.img.setAlpha(Math.max(0, c.img.alpha - dt * 0.9)).setFlipX(c.vx < 0);
          if (c.img.alpha <= 0) c.img.setVisible(false);
        }
        const inX = c.vx ? 0 : Math.sin(this.t * (0.5 + (c.ph % 1) * 0.5) + c.ph * 3) * 10;
        const floor = c.kind === 'shrimp' ? 13 + Math.sin(this.t * 1.6 + c.ph * 5) * 6 : 14 + (c.ph % 2) * 2;
        c.img.setPosition(Math.round(p.x + inX + c.hx), Math.round(p.base - POT_H / 2 - 11 + floor + c.hy)).setDepth(onDeck ? 25 : 10);
        if (!c.vx) c.img.setFlipX(Math.cos(this.t * (0.5 + (c.ph % 1) * 0.5) + c.ph * 3) < 0);
        c.img.setTexture(silhouette(this, MINI[c.kind], onDeck ? (c.kind === 'shrimp' ? 0xd8705c : 0x9c3e30) : c.kind === 'shrimp' ? 0x5a3238 : 0x14262f));
      }
    });
  }

  private paintRope(): void {
    const g = this.ropeG.clear().setDepth(this.phase === 'landing' ? 27 : 17);
    const p = this.pots[this.idx], h = this.haul;
    const x = this.trolley;
    const bridle = (px: number, top: number) => {
      for (let k = 0; k <= BRIDLE; k++) for (const s of [-1, 1]) g.fillStyle(k % 3 === 0 ? 0x9c7a4c : 0xd8b87c, 1).fillRect(Math.round(px + s * k * 1.3), top - BRIDLE + k, 1.5, 1);
    };
    if (this.phase === 'hooking') {
      const y1 = mix(HOOK_Y + 8, p.base - POT_H - BRIDLE, ease((this.u - 0.25) / 0.25));
      drawRope(g, { x0: x, y0: HOOK_Y, x1: x, y1, tension: 0.2, time: this.t, travel: 0, still: this.still });
      return;
    }
    if (this.phase === 'snapped') {
      if (this.u < 1.2) drawSnappedRope(g, p.x, HOOK_Y, this.breakY, p.base - POT_H, this.u);
      return;
    }
    if (this.phase === 'summary' || !h) return;
    const top = p.base - POT_H;
    if (this.phase === 'landing' && this.u > LAND.down + 0.1) { drawRope(g, { x0: x, y0: HOOK_Y, x1: x, y1: HOOK_Y + 7, tension: 0.2, time: this.t, travel: 0, still: true }); return; }
    bridle(p.x, top);
    drawRope(g, { x0: x, y0: HOOK_Y, x1: p.x, y1: top - BRIDLE, tension: this.phase === 'crank' ? h.tension : 0.5, time: this.t, travel: -(top), still: this.still });
  }

  /** The trolley block, the winch drum and its hand crank, and the fisher's arm on the handle. */
  private paintRig(): void {
    const g = this.rigG.clear();
    const px = (x: number, y: number, w: number, h: number, c: number) => g.fillStyle(c, 1).fillRect(x, y, w, h);
    const line = (x0: number, y0: number, x1: number, y1: number, c: number, w = 1) => {
      const n = Math.max(1, Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0))));
      for (let i = 0; i <= n; i++) px(Math.round(mix(x0, x1, i / n)) - Math.floor(w / 2), Math.round(mix(y0, y1, i / n)) - Math.floor(w / 2), w, w, c);
    };
    // Trolley: two wheels on the boom, a sheave below.
    const tx = Math.round(this.trolley);
    px(tx - 8, BOOM_Y - 4, 17, 4, 0x141020); px(tx - 7, BOOM_Y - 3, 15, 2, 0x5d7078); px(tx - 7, BOOM_Y - 3, 15, 1, 0xa8bcba);
    px(tx - 5, BOOM_Y + 4, 11, 8, 0x141020); px(tx - 4, BOOM_Y + 4, 9, 7, 0x5d7078); px(tx - 4, BOOM_Y + 4, 9, 1, 0xa8bcba);
    px(tx - 1, BOOM_Y + 7, 3, 3, 0xe7c06c); px(tx, BOOM_Y + 8, 1, 1, 0x141020);
    // The rope runs back along the boom, down to the winch.
    const hot = this.phase === 'crank' && this.haul ? this.haul.tension : 0;
    const jit = hot > HAUL.danger && !this.still && Math.floor(this.t * 30) % 2 ? 1 : 0;
    const rope = hot > HAUL.danger ? 0xff6a44 : 0xe2c184;
    for (let x = 66; x < tx - 5; x++) px(x, BOOM_Y + 5 + (x % 9 < 4 ? jit : 0), 1, 1, x % 4 === 0 ? 0x8a6a44 : rope);
    line(65, BOOM_Y + 6, WINCH.x + 7, WINCH.y - 4, 0x1c1826, 2); line(65, BOOM_Y + 6, WINCH.x + 7, WINCH.y - 5, rope);

    // Winch: A-frame feet, rope drum, toothed wheel, crank.
    const { x: cx, y: cy, r } = WINCH;
    for (const s of [-1, 1]) { line(cx, cy, cx + s * 9, DECK_Y + 6, 0x141020, 4); line(cx, cy, cx + s * 9, DECK_Y + 6, 0x4f6a70, 2); }
    px(cx - 13, DECK_Y + 5, 27, 4, 0x141020); px(cx - 12, DECK_Y + 6, 25, 2, 0x5d7078); px(cx - 12, DECK_Y + 6, 25, 1, 0xa8bcba);
    for (let y = -r - 1; y <= r + 1; y++) for (let x = -r - 1; x <= r + 1; x++) {
      const d = Math.hypot(x, y);
      if (d > r + 1.2) continue;
      if (d > r + 0.2) { px(cx + x, cy + y, 1, 1, 0x141020); continue; }
      if (d > r - 2) { const lit = x - y > 0; px(cx + x, cy + y, 1, 1, Math.floor((Math.atan2(y, x) + this.crank) * 4) % 2 ? 0x7e3c2c : lit ? 0xf2a060 : 0xc06a34); continue; }
      if (d < 5.5) { px(cx + x, cy + y, 1, 1, (x + y + 40 + Math.floor(this.crank * 3)) % 4 === 0 ? 0x9c7a4c : y < -2 ? 0xf0d8a0 : 0xd0ae74); continue; }
      if (d < 6.6) px(cx + x, cy + y, 1, 1, 0x141020);
    }
    for (let i = 0; i < 5; i++) { const a = this.crank + (i * Math.PI * 2) / 5; line(cx + Math.cos(a) * 6, cy + Math.sin(a) * 6, cx + Math.cos(a) * (r - 1), cy + Math.sin(a) * (r - 1), 0x7e3c2c); }
    const hx = Math.round(cx + Math.cos(this.crank) * 9), hy = Math.round(cy + Math.sin(this.crank) * 9);
    line(cx, cy, hx, hy, 0x141020, 4); line(cx, cy, hx, hy, 0xc8d6d0, 2);
    px(cx - 1, cy - 1, 3, 3, 0xe7c06c);
    // Arm and grip.
    const skin = SKIN_TONES[state.avatar.skin]?.color ?? SKIN_TONES[3].color;
    line(33, 70, hx - 3, hy, 0x141020, 4); line(33, 70, hx - 3, hy, skin, 2);
    px(hx - 3, hy - 3, 7, 7, 0x141020); px(hx - 2, hy - 2, 5, 5, 0x9a5a34); px(hx - 2, hy - 2, 5, 1, 0xd89a60); px(hx - 2, hy, 4, 2, skin);
  }

  private puff(x: number, y: number): void {
    for (let i = 0; i < 16; i++) this.bits.push({ x: x + (Math.random() - 0.5) * 38, y: y - Math.random() * 3, vx: (Math.random() - 0.5) * 40, vy: -4 - Math.random() * 14, g: 8, life: 0.9, max: 0.9, c: i % 2 ? 0xcfc08e : 0xa89f7c, s: 2 });
  }
  private splash(x: number, size: number): void {
    for (let i = 0; i < 22 * size; i++) this.bits.push({ x: x + (Math.random() - 0.5) * 36, y: SEA - 1, vx: (Math.random() - 0.5) * 90 * size, vy: -40 - Math.random() * 90 * size, g: 300, life: 0.75, max: 0.75, c: i % 3 ? 0xeafbf0 : 0xa8dcc8, s: i % 4 === 0 ? 2 : 1 });
  }
  /** Gold flecks for a pot off Perfect ground. */
  private glitter(x: number, y: number, n: number): void {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, v = 40 + Math.random() * 90;
      this.bits.push({ x: x + Math.cos(a) * 10, y: y + Math.sin(a) * 6, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 50, g: 150, life: 0.9, max: 0.9, c: [0xffe9a0, 0xffc24a, 0xffffff][i % 3], s: i % 3 ? 1 : 2 });
    }
  }
  private bubble(x: number, y: number): void { this.bits.push({ x, y, vx: 0, vy: -26 - Math.random() * 14, g: 0, life: 1.4, max: 1.4, c: 0xdff7ea, s: Math.random() < 0.3 ? 2 : 1 }); }

  private paintBits(dt: number): void {
    const g = this.fxG.clear();
    for (const b of this.bits) {
      b.life -= dt; b.vy += b.g * dt; b.x += b.vx * dt; b.y += b.vy * dt;
      if (b.g === 0 && b.y < SEA + 2) b.life = 0; // bubbles pop at the surface
      if (b.life > 0) g.fillStyle(b.c, Math.min(1, (b.life / b.max) * 1.6)).fillRect(Math.round(b.x), Math.round(b.y), b.s, b.s);
    }
    this.bits = this.bits.filter((b) => b.life > 0);
  }
}
