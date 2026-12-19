// Day cycle: morning briefing, then 90 seconds of dropping, steering and reeling.
import Phaser from 'phaser';
import { CRAVING_MULTIPLIER, FISH, FISH_TIERS, MINIGAME, OCEAN, fishTexture, rollSpecies, speciesById, speciesOfTier, type FishTier } from '../config/fishData';
import { DAY_LENGTH_SECONDS, GAME_HEIGHT, GAME_WIDTH, GLASS, RENDER_ZOOM } from '../config/gameConfig';
import { RODS } from '../config/upgradeData';
import { GameState, state } from '../state/GameState';
import { audio } from '../systems/AudioManager';
import { CatchMinigame } from '../systems/CatchMinigame';
import { recordCatch } from '../systems/JournalSystem';
import { makeAvatar } from '../ui/avatarArt';
import { BoatView, currentBoatLook } from '../ui/boatArt';
import { INKS, well } from '../ui/gearPreview';
import { showAwards } from '../ui/milestonePopup';
import { PauseMenu } from '../ui/PauseMenu';
import { onUiScale, uiScale } from '../ui/uiScale';
import { button, glassPanel, glassPill, goTo, onKey, onKeyUp, pinToCamera, text, type Button } from '../ui/widgets';

type HookState = 'briefing' | 'ready' | 'sinking' | 'reeling' | 'fighting' | 'landing' | 'over';

interface SwimFish {
  sprite: Phaser.GameObjects.Image;
  tier: FishTier;
  species: string;
  dir: 1 | -1;
  speed: number;
  baseY: number;
  phase: number;
  hooked: boolean;
  immuneUntil: number; // scene seconds; a fish that just escaped can't bite again until then
}

const bandTop = (tier: FishTier) => OCEAN.surfaceY + (tier - 1) * OCEAN.bandHeight;
const tierAt = (y: number): FishTier => Phaser.Math.Clamp(Math.floor((y - OCEAN.surfaceY) / OCEAN.bandHeight) + 1, 1, 5) as FishTier;

export class FishingScene extends Phaser.Scene {
  private mode: HookState = 'briefing';
  private timeLeft = DAY_LENGTH_SECONDS;
  private hook!: Phaser.GameObjects.Image;
  private hookX = GAME_WIDTH / 2;
  private hookY = OCEAN.surfaceY;
  private boat!: BoatView;
  private line!: Phaser.GameObjects.Graphics;
  private fish: SwimFish[] = [];
  private hooked: SwimFish | null = null;
  private hookedFromY = 0;
  private minigame: CatchMinigame | null = null;
  private keys!: Record<'A' | 'D' | 'LEFT' | 'RIGHT' | 'SPACE', Phaser.Input.Keyboard.Key>;
  private pointerActiveUntil = 0;
  private steerSource: 'mouse' | 'keys' = 'mouse'; // whichever moved last steers the catch needle
  private day1Hint: Phaser.GameObjects.Container | null = null;
  private day1HintLeft = 0;
  private hud!: {
    timer: Phaser.GameObjects.Text; caught: Phaser.GameObjects.Text; depth: Phaser.GameObjects.Text;
    tier: Phaser.GameObjects.Text; hint: Phaser.GameObjects.Text; depthG: Phaser.GameObjects.Graphics;
    hintG: Phaser.GameObjects.Graphics;
  };
  private endBtn!: Button;
  private moveEndBtn!: (x: number, y: number) => void;
  private hudGroups!: Record<'tl' | 'tc' | 'tr' | 'dm', Phaser.GameObjects.Container>;
  private hintScale = 1;
  private pause!: PauseMenu;
  private holdSpace = false;
  private holdMouse = false;
  private hitStop = 0;
  private driftDir: 1 | -1 = 1;
  private splashFx!: Phaser.GameObjects.Particles.ParticleEmitter;
  private sparkleFx!: Phaser.GameObjects.Particles.ParticleEmitter;
  private briefing: Phaser.GameObjects.Container | null = null;
  private plankton: { s: Phaser.GameObjects.Image; vx: number; vy: number }[] = [];
  private rays!: Phaser.GameObjects.Graphics;
  private elapsed = 0;

  constructor() { super('Fishing'); }

  init(): void {
    this.mode = 'briefing';
    this.timeLeft = DAY_LENGTH_SECONDS;
    this.fish = [];
    this.hooked = null;
    this.minigame = null;
    this.plankton = [];
    this.elapsed = 0;
    this.hookX = GAME_WIDTH / 2;
    this.hookY = OCEAN.surfaceY;
    this.holdSpace = false;
    this.holdMouse = false;
    this.hitStop = 0;
    this.driftDir = Math.random() < 0.5 ? 1 : -1;
    this.steerSource = 'mouse';
    this.day1Hint = null;
    this.day1HintLeft = 0;
    state.startDay();
  }

  create(): void {
    this.cameras.main.fadeIn(300, 23, 20, 28);
    this.cameras.main.scrollY = 0;

    this.add.image(0, 0, 'ocean').setOrigin(0).setDepth(0);
    this.add.image(0, 0, 'cliffs').setOrigin(0).setScrollFactor(1, 0.5).setDepth(1);
    this.rays = this.add.graphics().setDepth(2).setBlendMode(Phaser.BlendModes.ADD);
    this.makePlankton();
    this.makeKelp();
    this.makeDepthLabels();
    this.spawnAllFish();

    // The player's customized boat with their avatar seated in it (BoatView bobs and draws the rod).
    this.boat = new BoatView(this, GAME_WIDTH / 2 - 20, OCEAN.surfaceY, currentBoatLook()).setDepth(20);
    this.boat.attachRider(makeAvatar(this, 0, 0, { anim: 'sit' }));
    this.line = this.add.graphics().setDepth(19);
    this.hook = this.add.image(this.hookX, this.hookY, 'hook').setOrigin(0.5, 0).setDepth(21);

    this.splashFx = this.add.particles(0, 0, 'droplet', {
      speed: { min: 50, max: 140 }, angle: { min: 200, max: 340 }, gravityY: 320, lifespan: { min: 350, max: 700 },
      scale: { start: 1, end: 0.4 }, alpha: { start: 1, end: 0 }, emitting: false,
    }).setDepth(22);
    this.sparkleFx = this.add.particles(0, 0, 'sparkle', {
      speed: { min: 20, max: 80 }, angle: { min: 0, max: 360 }, lifespan: { min: 400, max: 800 },
      scale: { start: 1, end: 0 }, rotate: { min: 0, max: 90 }, emitting: false,
    }).setDepth(23);

    const kb = this.input.keyboard!;
    this.keys = kb.addKeys('A,D,LEFT,RIGHT,SPACE') as typeof this.keys;
    // Plain DOM listeners: Phaser's keyboard events re-fired Space when another key landed in the same frame.
    // Hold Space (or the left mouse button) to drop the hook; release to reel it back up.
    onKey(this, (e) => {
      if (e.code === 'Escape' || e.code === 'KeyP') { this.pause.toggle(); return; }
      if (this.pause.paused) return;
      if (e.code === 'Space') { if (this.mode === 'briefing') this.dismissBriefing(); else this.holdSpace = true; }
    });
    onKeyUp(this, (e) => { if (e.code === 'Space') this.holdSpace = false; });
    this.input.on('pointerdown', (p: Phaser.Input.Pointer, over: Phaser.GameObjects.GameObject[]) => {
      if (this.pause.paused || over.length || !p.leftButtonDown()) return;
      if (this.mode === 'briefing') this.dismissBriefing(); else this.holdMouse = true;
    });
    const release = () => { this.holdMouse = false; };
    this.input.on('pointerup', release);
    this.input.on('pointerupoutside', release);
    const blur = () => { this.holdSpace = false; this.holdMouse = false; };
    window.addEventListener('blur', blur);
    this.input.on('pointermove', () => { this.pointerActiveUntil = this.time.now + 1500; this.steerSource = 'mouse'; });
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => { window.removeEventListener('blur', blur); audio.stopLoops(); });

    this.makeHud();
    this.pause = new PauseMenu(this, () => this.mode !== 'briefing' && this.mode !== 'over');
    onUiScale(this, (sc) => this.layoutHud(sc));
    audio.setAmbient('day');
    this.showBriefing();
  }

  /** World position of the rod tip (the fishing line hangs from here). */
  private get tipX(): number { return this.boat.x + this.boat.anchors.rodTip.x; }
  private get tipY(): number { return this.boat.y + this.boat.anchors.rodTip.y + this.boat.bobY; }

  private get holding(): boolean { return this.holdSpace || this.holdMouse; }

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

  private makeKelp() {
    const floor = OCEAN.worldHeight - 18;
    const spots = [12, 30, 70, 140, 250, 330, 395, 440, 465];
    spots.forEach((x, i) => {
      const segs = 2 + (i % 3);
      for (let k = 0; k < segs; k++) {
        const kelp = this.add.image(x, floor - k * 16, 'kelp').setOrigin(0.5, 1).setDepth(3);
        this.tweens.add({ targets: kelp, angle: { from: -6, to: 6 }, duration: 1800 + i * 130, yoyo: true, repeat: -1, ease: 'Sine.easeInOut', delay: k * 200 });
      }
    });
    // A few kelp clumps clinging to the shallower cliff walls.
    [[8, 300], [472, 520], [10, 760], [470, 1000]].forEach(([x, y], i) => {
      const kelp = this.add.image(x, y, 'kelp').setOrigin(0.5, 1).setDepth(3).setAlpha(0.8);
      this.tweens.add({ targets: kelp, angle: { from: -8, to: 8 }, duration: 2000 + i * 200, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    });
  }

  /** Labels on each depth-band boundary so players can hunt a specific tier. */
  private makeDepthLabels() {
    // Each band gets a small deep-glass chip (white type) on its boundary, plus a gold chip when craved.
    const g = this.add.graphics().setDepth(4);
    for (const tier of FISH_TIERS) {
      const y = bandTop(tier);
      if (tier > 1) for (let x = 0; x < GAME_WIDTH; x += 8) g.fillStyle(0xffffff, 0.2).fillRect(x, y, 4, 0.5);
      const crave = state.isCraving(tier);
      const cy = tier === 1 ? y + 6 : y + 4;
      const t = text(this, 12, cy + 1.5, `${FISH[tier].zone}, tier ${tier}`, { color: GLASS.white, depth: 5, shadow: false });
      glassPill(g, 6, cy, t.width + 12, 12, { tone: 'deep', alpha: 0.75 });
      if (crave) {
        const cx = 6 + t.width + 16;
        const c = text(this, cx + 6, cy + 1.5, `Craving ×${CRAVING_MULTIPLIER}`, { color: GLASS.navy, depth: 5, bold: true });
        glassPill(g, cx, cy, c.width + 12, 12, { fill: GLASS.gold, alpha: 0.95 });
      }
    }
  }

  private drawRays() {
    const g = this.rays;
    g.clear();
    const top = OCEAN.surfaceY + 1;
    for (let i = 0; i < 5; i++) {
      const sway = Math.sin(this.elapsed * 0.4 + i * 1.7) * 14;
      const x = 40 + i * 100 + sway;
      const len = 260 + i * 25;
      g.fillStyle(0xfff2c0, 0.06 + 0.03 * Math.sin(this.elapsed * 0.9 + i));
      g.fillTriangle(x, top, x + 18, top, x + 60 + sway, top + len);
      g.fillTriangle(x, top, x + 60 + sway, top + len, x + 30 + sway, top + len);
    }
  }

  // ---------- fish ----------
  private spawnAllFish() {
    for (const tier of FISH_TIERS) {
      for (let i = 0; i < FISH[tier].perBand; i++) this.spawnFish(tier, true);
      // Sea Conditions extras (Tuna Run: 3 more bluefin in the abyss).
      for (let i = 0; i < (state.sea.extraFish[tier] ?? 0); i++) this.spawnFish(tier, true, state.sea.extraSpecies);
    }
  }

  private spawnFish(tier: FishTier, anywhere: boolean, speciesId?: string) {
    const fixed = speciesId ? speciesById(speciesId) : null;
    const sp = fixed && fixed.tier === tier ? fixed : rollSpecies(tier);
    // Tier 1 keeps a wide gap under the waterline so fish don't spawn against the boat.
    const top = bandTop(tier) + (tier === 1 ? OCEAN.surfaceSpawnGap : OCEAN.bandSpawnPad);
    const baseY = Phaser.Math.Between(top, bandTop(tier) + OCEAN.bandHeight - 24);
    const dir: 1 | -1 = Math.random() < 0.5 ? 1 : -1;
    const x = anywhere ? Phaser.Math.Between(20, GAME_WIDTH - 20) : dir === 1 ? -30 : GAME_WIDTH + 30;
    const sprite = this.add.image(x, baseY, fishTexture(sp.id)).setDepth(10).setFlipX(dir === -1);
    // Depth shading turns fish into silhouettes the deeper they swim.
    const shade = Phaser.Display.Color.Interpolate.ColorWithColor(
      Phaser.Display.Color.ValueToColor(0xffffff), Phaser.Display.Color.ValueToColor(0x3a4a8a), 4, (tier - 1) / state.sea.visibility);
    sprite.setTint(Phaser.Display.Color.GetColor(shade.r, shade.g, shade.b));
    this.fish.push({ sprite, tier, species: sp.id, dir, speed: Phaser.Math.FloatBetween(...sp.swimSpeed) * state.sea.swimMult, baseY, phase: Math.random() * 6, hooked: false, immuneUntil: 0 });
  }

  private updateFish(dt: number) {
    for (const f of this.fish) {
      if (f.hooked) continue;
      f.phase += dt;
      f.sprite.x += f.dir * f.speed * dt;
      f.sprite.y = f.baseY + Math.sin(f.phase * 1.4) * 3;
      if (f.sprite.x < -40) f.sprite.x = GAME_WIDTH + 30;
      if (f.sprite.x > GAME_WIDTH + 40) f.sprite.x = -30;
      if (Math.random() < 0.002) { f.dir = (f.dir * -1) as 1 | -1; f.sprite.setFlipX(f.dir === -1); }
      // Highlight fish close to the hook so the player can aim.
      const aiming = this.mode === 'sinking' || this.mode === 'reeling';
      const near = aiming && Phaser.Math.Distance.Between(f.sprite.x, f.sprite.y, this.hookX, this.hookY) < OCEAN.nearHighlight * state.sea.visibility;
      f.sprite.setAlpha(near ? 1 : 0.85);
    }
  }

  // ---------- HUD + briefing ----------
  private makeHud() {
    // HUD groups are built in local coordinates around their screen anchor so UI Scale can resize
    // each one in place (see layoutHud).
    const group = () => this.add.container(0, 0).setScrollFactor(0, 0, true).setDepth(40);
    const tl = group(); // timer + sea condition, anchored top-left
    const tlG = this.add.graphics();
    glassPill(tlG, 0, 0, 92, 20);
    glassPill(tlG, 0, 22, 92, 14, { tone: 'sky' });
    tlG.fillStyle(state.sea.color).fillCircle(9, 29, 3).lineStyle(0.5, GLASS.navy, 0.6).strokeCircle(9, 29, 3);
    const timer = text(this, 9, 5, '', { color: GLASS.navy, bold: true });
    tl.add([tlG, timer, text(this, 16, 24.5, state.sea.name, { color: GLASS.navy })]);

    const tc = group(); // cravings, anchored top-center
    const tcG = this.add.graphics();
    glassPill(tcG, -85, 0, 170, 20);
    tc.add([tcG, text(this, -75, 5, 'Cravings', { color: GLASS.navySoft })]);
    state.cravings.forEach((tier, i) => {
      const x = -26 + i * 54;
      tcG.fillStyle(GLASS.gold, 0.9).fillRoundedRect(x, 3, 50, 14, 7);
      tcG.fillStyle(0xffffff, 0.35).fillRoundedRect(x + 0.5, 3.5, 49, 6, { tl: 6, tr: 6, bl: 0, br: 0 });
      tc.add(this.add.image(x + 12, 10, `fish-${tier}`).setScale(tier >= 4 ? 0.6 : 1));
      tc.add(text(this, x + 26, 5, `T${tier} ×${CRAVING_MULTIPLIER}`, { color: GLASS.navy, bold: true }));
    });

    const tr = group(); // catch count, anchored top-right
    const trG = this.add.graphics();
    glassPill(trG, -136, 0, 136, 20);
    const caught = text(this, -126, 5, '');
    tr.add([trG, caught]);

    // Depth meter: a 5-band gauge down the right edge plus a live tier badge, anchored top-right.
    const dm = group();
    const depthG = this.add.graphics();
    const tier = text(this, -32, 1, '', { origin: [1, 0], bold: true, shadow: false });
    const depth = text(this, -32, 11, '', { color: GLASS.navySoft, origin: [1, 0], shadow: false });
    dm.add([depthG, tier, depth]);

    // Bottom hint: white type on a deep-glass pill so it reads over bright shallows and dark abyss alike.
    const hintG = this.add.graphics().setScrollFactor(0).setDepth(40.5);
    const hint = text(this, GAME_WIDTH / 2, GAME_HEIGHT - 10, '', { color: GLASS.white, origin: [0.5, 0.5], depth: 41, shadow: false }).setScrollFactor(0);
    this.hud = { timer, caught, depth, tier, hint, depthG, hintG };
    this.hudGroups = { tl, tc, tr, dm };
    this.endBtn = button(this, GAME_WIDTH - 88, GAME_HEIGHT - 20, 84, 16, 'End day early', () => this.endDay(), { variant: 'secondary' });
    this.endBtn.container.setDepth(45);
    this.moveEndBtn = pinToCamera(this, this.endBtn.container, GAME_WIDTH - 88, GAME_HEIGHT - 20);
    this.updateHud();
  }

  /** Apply UI Scale to every HUD group, keeping them on screen and clear of each other. */
  private layoutHud(s: number) {
    const { tl, tc, tr, dm } = this.hudGroups;
    const m = 4;
    tl.setScale(s).setPosition(m, m);
    tr.setScale(s).setPosition(GAME_WIDTH - m, m);
    // Cravings sit centered between the side panels; if there's no room they drop under the timer.
    const left = m + 92 * s + 4, right = GAME_WIDTH - m - 136 * s - 4;
    if (right - left >= 170 * s) tc.setScale(s).setPosition((left + right) / 2, m);
    else tc.setScale(s).setPosition(m + 85 * s, m + 36 * s + 3);
    dm.setScale(s).setPosition(GAME_WIDTH - m, m + 20 * s + 4);
    this.endBtn.container.setScale(s);
    this.moveEndBtn(GAME_WIDTH - m - 84 * s, GAME_HEIGHT - m - 16 * s);
    this.pause.layoutButton(s);
    this.hud.hint.setScale(s);
    this.hintScale = s;
    this.layoutDay1Hint(s);
    this.minigame?.layout(s);
  }

  /** Bottom hint: centered at the bottom, raised above the buttons when it would touch them. */
  private placeHint() {
    const s = this.hintScale;
    const half = this.hud.hint.displayWidth / 2;
    const clear = GAME_WIDTH / 2 + half < GAME_WIDTH - 4 - 84 * s - 4 && GAME_WIDTH / 2 - half > 4 + 18 * s + 4;
    const endVisible = this.endBtn.container.visible;
    this.hud.hint.setY(clear || !endVisible ? GAME_HEIGHT - 4 - 8 * s : GAME_HEIGHT - 4 - 16 * s - 4 - 5 * s);
    const hg = this.hud.hintG;
    hg.clear();
    if (this.hud.hint.text) {
      const w = half * 2 + 14 * s, h = 13 * s;
      glassPill(hg, Math.round(GAME_WIDTH / 2 - w / 2), Math.round(this.hud.hint.y - h / 2), Math.round(w), Math.round(h), { tone: 'navy', alpha: 0.7 });
    }
  }

  private updateHud() {
    const t = Math.max(0, Math.ceil(this.timeLeft));
    this.hud.timer.setText(`Day ${state.day}  ${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`);
    this.hud.timer.setTint(t <= 10 ? GLASS.red : GLASS.navy);
    const slots = GameState.slotsOf(state.caught);
    this.hud.caught.setText(`${state.caught.length} fish, ${slots}/${state.capacity} slots`);
    this.hud.caught.setTint(slots > state.capacity ? GLASS.red : GLASS.navy);

    const underwater = this.mode !== 'ready' && this.mode !== 'briefing' && this.mode !== 'over' && this.mode !== 'landing';
    const g = this.hud.depthG;
    g.clear();
    // A liquid-glass tube: frosted casing, the five water bands inside, gold craving pips on the right.
    const mx = -18, my = 0, segH = 18, tw = 6, th = segH * 5;
    glassPill(g, mx - 3, my - 3, tw + 6, th + 6, { alpha: 0.9 });
    for (const tier of FISH_TIERS) {
      const y = my + (tier - 1) * segH;
      const shade = Phaser.Display.Color.Interpolate.ColorWithColor(
        Phaser.Display.Color.ValueToColor(0x7fe0e0), Phaser.Display.Color.ValueToColor(0x1d2f6a), 4, tier - 1);
      const r = { tl: tier === 1 ? 3 : 0, tr: tier === 1 ? 3 : 0, bl: tier === 5 ? 3 : 0, br: tier === 5 ? 3 : 0 };
      g.fillStyle(Phaser.Display.Color.GetColor(shade.r, shade.g, shade.b)).fillRoundedRect(mx, y, tw, segH - (tier < 5 ? 0.5 : 0), r);
      if (state.isCraving(tier)) g.fillStyle(GLASS.gold).fillCircle(mx + tw + 6, y + segH / 2, 2).lineStyle(0.5, GLASS.navy, 0.7).strokeCircle(mx + tw + 6, y + segH / 2, 2);
    }
    g.fillStyle(0xffffff, 0.35).fillRect(mx + 1, my + 2, 1, th - 4); // glass glint down the tube
    if (underwater) {
      const frac = Phaser.Math.Clamp((this.hookY - OCEAN.surfaceY) / (OCEAN.bandHeight * 5), 0, 1);
      const yy = Math.round(my + frac * segH * 5);
      g.fillStyle(GLASS.shadow, 0.3).fillRoundedRect(mx - 4, yy - 1.5, tw + 8, 5, 2.5);
      g.fillStyle(GLASS.white).fillRoundedRect(mx - 4, yy - 2.5, tw + 8, 5, 2.5);
      g.lineStyle(0.75, GLASS.navy, 0.9).strokeRoundedRect(mx - 4, yy - 2.5, tw + 8, 5, 2.5);
      const tier = tierAt(this.hookY);
      const crave = state.isCraving(tier);
      this.hud.tier.setText(`Tier ${tier} ${FISH[tier].zone}${crave ? ` ×${CRAVING_MULTIPLIER}` : ''}`).setTint(crave ? INKS.amber : GLASS.navy);
      this.hud.depth.setText(`${Math.max(0, Math.round((this.hookY - OCEAN.surfaceY) * 0.2))} m`);
      // Glass badge behind the live tier + depth readout, sized to the text.
      const bw = Math.max(this.hud.tier.width, this.hud.depth.width) + 14;
      glassPanel(g, -32 - bw + 7, -2, bw, 25, { radius: 7, fill: crave ? 0xfff4d6 : undefined });
    } else {
      this.hud.tier.setText('');
      this.hud.depth.setText('');
    }
    const hints: Partial<Record<HookState, string>> = {
      ready: 'Hold Space or the mouse to drop the hook',
      sinking: 'Steer with A/D or the mouse. Let go to reel up.',
      reeling: 'Reeling up. Steer into a fish to snag it, or hold to drop again.',
    };
    this.hud.hint.setText(hints[this.mode] ?? '');
    this.endBtn.setEnabled(this.mode === 'ready' || this.mode === 'sinking' || this.mode === 'reeling');
    // Hidden during a fight so the catch bar never shares the bottom of the screen with it.
    this.endBtn.container.setVisible(this.mode !== 'fighting' && this.mode !== 'over');
    this.placeHint();
  }

  private showBriefing() {
    const c = this.add.container(0, 0).setScrollFactor(0).setDepth(60);
    const w = 300, h = 184, x = (GAME_WIDTH - w) / 2, y = 42;
    const g = this.add.graphics();
    g.fillStyle(GLASS.shadow, 0.28).fillRect(0, 0, GAME_WIDTH, GAME_HEIGHT);
    glassPanel(g, x, y, w, h, { radius: 12 });
    c.add(g);
    c.add(text(this, x + 14, y + 10, `Day ${state.day} morning`, { scale: 2, color: GLASS.navy }));
    c.add(text(this, x + 14, y + 32, `${state.boat.name} with a ${state.capacity}-slot cooler. ${state.rod.name}, level ${state.rod.level}.`, { color: GLASS.navySoft, maxWidth: w - 28 }));
    // Sea conditions: a sky-glass strip with the condition's color dot.
    well(g, x + 10, y + 46, w - 20, 28, 7, 0.07);
    g.fillStyle(state.sea.color).fillCircle(x + 20, y + 54, 3.5).lineStyle(0.5, GLASS.navy, 0.7).strokeCircle(x + 20, y + 54, 3.5);
    c.add(text(this, x + 28, y + 49, state.sea.name, { color: GLASS.navy, bold: true }));
    c.add(text(this, x + 16, y + 60, state.sea.blurb, { color: GLASS.navySoft, maxWidth: w - 32 }));
    c.add(text(this, x + 14, y + 82, `Tonight's cravings pay ${CRAVING_MULTIPLIER}×`, { color: GLASS.navy, bold: true }));
    state.cravings.forEach((tier, i) => {
      const cy = y + 106 + i * 26;
      glassPanel(g, x + 10, cy - 10, w - 20, 23, { tone: 'sky', radius: 7, shadow: false, alpha: 0.8 });
      c.add(this.add.image(x + 26, cy + 1, `fish-${tier}`).setScale(tier >= 4 ? 0.7 : 1));
      // Cravings are per depth band: every species in that tier pays double tonight.
      const names = speciesOfTier(tier).map((sp) => sp.shortName).join(', ');
      c.add(text(this, x + 46, cy - 8, `${FISH[tier].group} (tier ${tier})`, { color: GLASS.navy, bold: true }));
      c.add(text(this, x + 46, cy + 2, names, { color: GLASS.navySoft }));
      glassPill(g, x + w - 62, cy - 6, 44, 13, { fill: GLASS.gold, shadow: false });
      c.add(text(this, x + w - 40, cy + 0.5, `×${CRAVING_MULTIPLIER} pay`, { color: GLASS.navy, origin: [0.5, 0.5], bold: true }));
    });
    const go = text(this, GAME_WIDTH / 2, y + h - 12, 'Press Space or click to head out', { color: INKS.teal, origin: [0.5, 0.5], bold: true });
    c.add(go);
    this.tweens.add({ targets: go, alpha: 0.4, duration: 600, yoyo: true, repeat: -1 });
    this.briefing = c;
  }

  // ---------- actions ----------
  private dismissBriefing() {
    this.briefing?.destroy();
    this.briefing = null;
    this.mode = 'ready';
    // The press that closed the briefing should not also drop the hook.
    this.holdSpace = false;
    this.holdMouse = false;
    if (state.day === 1) this.showDay1Hint();
  }

  /** Day 1 onboarding: a small control card under the HUD that fades after a while or the first bite. */
  private showDay1Hint() {
    const c = this.add.container(0, 0).setScrollFactor(0, 0, true).setDepth(42);
    const msg = 'Hold Space/Click to drop • Move mouse or A/D to steer • Release to reel & snag';
    const t = text(this, 0, 0, msg, { color: GLASS.navy, maxWidth: 360, align: 1, origin: [0.5, 0] });
    const w = Math.ceil(t.width) + 20, h = Math.ceil(t.height) + 12;
    const g = this.add.graphics();
    // Drawn above its anchor (bottom-center) so it sits just over the bottom hint, clear of the boat.
    glassPanel(g, -w / 2, -h, w, h, { radius: 8 });
    t.setPosition(0, -h + 6);
    c.add([g, t]);
    c.setAlpha(0);
    this.tweens.add({ targets: c, alpha: 1, duration: 300 });
    this.day1Hint = c;
    this.day1HintLeft = 14;
    this.layoutDay1Hint(this.hintScale);
  }

  private layoutDay1Hint(s: number) {
    // Bottom-center, above the bottom hint line and the corner buttons.
    this.day1Hint?.setScale(Math.min(s, 1.15)).setPosition(GAME_WIDTH / 2, GAME_HEIGHT - 4 - 16 * s - 6);
  }

  private hideDay1Hint() {
    const c = this.day1Hint;
    if (!c) return;
    this.day1Hint = null;
    this.tweens.add({ targets: c, alpha: 0, duration: 400, onComplete: () => c.destroy() });
  }

  private startDrop() {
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
    this.holdSpace = false;
    this.holdMouse = false;
    // Bite juice: a beat of hit-stop, a splash and a jolt.
    this.hitStop = OCEAN.biteHitStop;
    this.splashFx.explode(14, this.hookX, this.hookY + 4);
    this.cameras.main.shake(120, 0.004);
    audio.bite();
    this.hideDay1Hint();
    this.minigame = new CatchMinigame(this, f.species, state.rod, state.sea.chaosMult);
    this.minigame.layout(uiScale());
  }

  private endFight(success: boolean) {
    const f = this.hooked!;
    this.minigame?.destroy();
    this.minigame = null;
    this.hooked = null;
    this.holdSpace = false;
    this.holdMouse = false;
    audio.setTension(0);
    if (success) {
      state.addCatch(f.species);
      showAwards(this, recordCatch(f.species));
      this.mode = 'landing';
      const craving = state.isCraving(f.tier);
      this.popup(`${speciesById(f.species).name}!${craving ? `  Craving ×${CRAVING_MULTIPLIER}` : ''}`, craving ? 'craving' : 'catch');
      f.sprite.clearTint();
      this.tweens.add({
        targets: f.sprite, x: this.boat.x + this.boat.anchors.landing.x, y: this.boat.y + this.boat.anchors.landing.y, angle: 360, scale: 0.5, duration: 450, ease: 'Quad.easeOut',
        onComplete: () => {
          // Landing juice: splash + sparkles at the kayak and a tiny camera punch.
          audio.land();
          this.splashFx.explode(16, this.boat.x + this.boat.anchors.landing.x, OCEAN.surfaceY);
          this.sparkleFx.explode(10, this.boat.x + this.boat.anchors.landing.x, this.boat.y + this.boat.anchors.landing.y);
          this.cameras.main.shake(90, 0.004);
          f.sprite.destroy();
          this.fish = this.fish.filter((o) => o !== f);
          this.time.delayedCall(OCEAN.respawnDelay * 1000, () => { if (this.scene.isActive()) this.spawnFish(f.tier, false); });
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
      f.baseY = Phaser.Math.Clamp(this.hookedFromY, bandTop(f.tier) + 24, bandTop(f.tier) + OCEAN.bandHeight - 24);
      f.speed *= 2.5;
      this.time.delayedCall(2500, () => { f.speed /= 2.5; });
      this.mode = 'reeling';
    }
  }

  /** Landing / snap callout: bold type on a glass pill (gold for a craving, coral for a snap). */
  private popup(msg: string, kind: 'catch' | 'craving' | 'snap') {
    const c = this.add.container(GAME_WIDTH / 2, 90).setScrollFactor(0).setDepth(70);
    const light = kind !== 'catch';
    const t = text(this, 0, 0, msg, { color: kind === 'snap' ? GLASS.white : GLASS.navy, origin: [0.5, 0.5], scale: 2, shadow: false });
    const g = this.add.graphics();
    const w = t.width + 28, h = 28;
    glassPill(g, -w / 2, -h / 2, w, h, light ? { fill: kind === 'snap' ? GLASS.coral : GLASS.gold, alpha: 1 } : {});
    c.add([g, t]);
    c.setScale(0.85);
    this.tweens.add({ targets: c, scale: 1, duration: 160, ease: 'Back.easeOut' });
    this.tweens.add({ targets: c, y: 70, alpha: 0, duration: 1300, delay: 300, onComplete: () => c.destroy() });
  }

  // ---------- loop ----------
  update(_time: number, deltaMs: number): void {
    if (this.pause.paused) return;
    const dt = Math.min(deltaMs / 1000, 0.05);
    if (this.hitStop > 0) { this.hitStop -= dt; return; }
    this.elapsed += dt;
    this.drawRays();
    for (const p of this.plankton) {
      p.s.x += p.vx * dt; p.s.y += p.vy * dt;
      if (p.s.y < OCEAN.surfaceY + 4) p.s.y = OCEAN.worldHeight - 10;
      if (p.s.x < 0) p.s.x = GAME_WIDTH; else if (p.s.x > GAME_WIDTH) p.s.x = 0;
    }
    this.updateFish(dt);
    if (this.day1Hint && this.mode !== 'briefing') {
      this.day1HintLeft -= dt;
      if (this.day1HintLeft <= 0) this.hideDay1Hint();
    }

    if (this.mode !== 'briefing' && this.mode !== 'over') {
      this.timeLeft -= dt;
      if (this.timeLeft <= 0 && this.mode !== 'fighting' && this.mode !== 'landing') { this.endDay(); return; }
      if (this.timeLeft <= 0 && this.mode === 'fighting' && !MINIGAME.eventTimeAfterDayEnds) { this.endFight(false); }
    }

    const left = this.keys.A.isDown || this.keys.LEFT.isDown;
    const right = this.keys.D.isDown || this.keys.RIGHT.isDown;
    if (left || right) this.steerSource = 'keys';
    const pointer = this.input.activePointer;
    const pointerX = pointer.x / RENDER_ZOOM; // screen X in world units (the camera never scrolls sideways)
    const steerInput = () => {
      let steer = (right ? 1 : 0) - (left ? 1 : 0);
      if (!steer && this.time.now < this.pointerActiveUntil) {
        const dx = pointerX - this.hookX;
        if (Math.abs(dx) > 3) steer = Math.sign(dx) * Math.min(1, Math.abs(dx) / 30);
      }
      return steer;
    };
    // Strong Current nudges the hook sideways in a slowly pulsing drift.
    const drift = state.sea.hookDrift * this.driftDir * (0.6 + 0.4 * Math.sin(this.elapsed * 0.5)) * dt;

    switch (this.mode) {
      case 'ready':
        this.hookX = this.tipX;
        this.hookY = OCEAN.surfaceY;
        if (this.holding && this.timeLeft > 0) this.startDrop();
        break;
      case 'sinking': {
        if (!this.holding) { this.mode = 'reeling'; break; }
        const prevY = this.hookY;
        this.hookX = Phaser.Math.Clamp(this.hookX + steerInput() * OCEAN.hookSteerSpeed * dt + drift, 8, GAME_WIDTH - 8);
        this.hookY = Math.min(OCEAN.worldHeight - 30, this.hookY + state.rod.dropSpeed * dt);
        this.checkBite(prevY);
        break;
      }
      case 'reeling': {
        if (this.holding) { this.mode = 'sinking'; break; }
        const prevY = this.hookY;
        const steer = steerInput();
        if (steer) this.hookX += steer * OCEAN.hookSteerSpeed * dt;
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
        // The needle follows the mouse automatically (no click needed) unless A/D or arrows took over.
        mg.update(dt, { left, right, pointerX: this.steerSource === 'mouse' ? pointerX : null });
        audio.setTension(1 - mg.tension / mg.tensionMax + (mg.inZone ? 0 : 0.25));
        if (mg.inZone) audio.ratchet(0.3);
        this.hookY = Phaser.Math.Linear(this.hookedFromY, OCEAN.surfaceY + 6, mg.progress);
        const f = this.hooked!;
        f.sprite.x = this.hookX + Math.sin(this.elapsed * (10 + f.tier * 3)) * (2 + f.tier);
        f.sprite.y = this.hookY + 6;
        f.sprite.angle = Math.sin(this.elapsed * 14) * 12;
        if (mg.result === 'caught') this.endFight(true);
        else if (mg.result === 'snapped') this.endFight(false);
        break;
      }
    }

    this.hook.setPosition(Math.round(this.hookX), Math.round(this.hookY));
    this.line.clear();
    this.line.lineStyle(1, 0xeaf4ef, 0.7);
    this.line.lineBetween(this.tipX, this.tipY, this.hook.x + 1, this.hook.y);

    const targetScroll = this.mode === 'ready' || this.mode === 'briefing' || this.mode === 'landing' ? 0 : this.hookY - 110;
    const cam = this.cameras.main;
    // Manual bounds (camera bounds assume a centered zoom origin; ours is top-left).
    cam.scrollY = Phaser.Math.Clamp(Phaser.Math.Linear(cam.scrollY, targetScroll, Math.min(1, dt * 5)), 0, OCEAN.worldHeight - GAME_HEIGHT);
    this.updateHud();
  }

  private endDay() {
    if (this.mode === 'over') return;
    if (this.minigame) { this.minigame.destroy(); this.minigame = null; }
    this.mode = 'over';
    this.holdSpace = false;
    this.holdMouse = false;
    audio.stopLoops();
    this.endBtn.setEnabled(false);
    this.updateHud();
    this.hud.hint.setText('');
    this.hud.hintG.clear();
    const g = this.add.graphics().setScrollFactor(0).setDepth(60);
    glassPanel(g, GAME_WIDTH / 2 - 110, 98, 220, 54, { radius: 12 });
    text(this, GAME_WIDTH / 2, 114, this.timeLeft > 0 ? 'Heading in early' : 'Sun is setting', { scale: 2, origin: [0.5, 0.5], color: GLASS.navy, depth: 61 }).setScrollFactor(0);
    text(this, GAME_WIDTH / 2, 137, `${state.caught.length} fish, ${GameState.slotsOf(state.caught)} slot${GameState.slotsOf(state.caught) === 1 ? '' : 's'} caught`, { origin: [0.5, 0.5], color: GLASS.navySoft, depth: 61 }).setScrollFactor(0);
    this.time.delayedCall(1600, () => {
      if (GameState.slotsOf(state.caught) > state.capacity) goTo(this, 'CoolerSelect');
      else { state.cooler = [...state.caught]; goTo(this, 'Transition', { kind: 'evening', next: 'Cooking' }); }
    });
  }
}
