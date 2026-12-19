// Day cycle: morning briefing, then 90 seconds of dropping, steering and reeling.
import Phaser from 'phaser';
import { CRAVING_MULTIPLIER, FISH, FISH_TIERS, MINIGAME, OCEAN, type FishTier } from '../config/fishData';
import { COLORS, DAY_LENGTH_SECONDS, GAME_HEIGHT, GAME_WIDTH, PALETTE } from '../config/gameConfig';
import { GameState, state } from '../state/GameState';
import { CatchMinigame } from '../systems/CatchMinigame';
import { goTo, onKey, stonePanel, text } from '../ui/widgets';

type HookState = 'briefing' | 'ready' | 'sinking' | 'reeling' | 'fighting' | 'landing' | 'over';

interface SwimFish {
  sprite: Phaser.GameObjects.Image;
  tier: FishTier;
  dir: 1 | -1;
  speed: number;
  baseY: number;
  phase: number;
  hooked: boolean;
}

const bandTop = (tier: FishTier) => OCEAN.surfaceY + (tier - 1) * OCEAN.bandHeight;

export class FishingScene extends Phaser.Scene {
  private mode: HookState = 'briefing';
  private timeLeft = DAY_LENGTH_SECONDS;
  private hook!: Phaser.GameObjects.Image;
  private hookX = GAME_WIDTH / 2;
  private hookY = OCEAN.surfaceY;
  private kayak!: Phaser.GameObjects.Image;
  private line!: Phaser.GameObjects.Graphics;
  private fish: SwimFish[] = [];
  private hooked: SwimFish | null = null;
  private hookedFromY = 0;
  private minigame: CatchMinigame | null = null;
  private keys!: Record<'A' | 'D' | 'LEFT' | 'RIGHT' | 'SPACE', Phaser.Input.Keyboard.Key>;
  private pointerActiveUntil = 0;
  private hud!: { timer: Phaser.GameObjects.BitmapText; caught: Phaser.GameObjects.BitmapText; depth: Phaser.GameObjects.BitmapText; hint: Phaser.GameObjects.BitmapText };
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
    state.startDay();
  }

  create(): void {
    this.cameras.main.fadeIn(300, 23, 20, 28);
    this.cameras.main.setBounds(0, 0, GAME_WIDTH, OCEAN.worldHeight);
    this.cameras.main.scrollY = 0;

    this.add.image(0, 0, 'ocean').setOrigin(0).setDepth(0);
    this.add.image(0, 0, 'cliffs').setOrigin(0).setScrollFactor(1, 0.5).setDepth(1);
    this.rays = this.add.graphics().setDepth(2).setBlendMode(Phaser.BlendModes.ADD);
    this.makePlankton();
    this.makeKelp();
    this.spawnAllFish();

    this.kayak = this.add.image(GAME_WIDTH / 2 - 16, OCEAN.surfaceY + 3, 'kayak').setOrigin(0.5, 1).setDepth(20);
    this.line = this.add.graphics().setDepth(19);
    this.hook = this.add.image(this.hookX, this.hookY, 'hook').setOrigin(0.5, 0).setDepth(21);

    const kb = this.input.keyboard!;
    this.keys = kb.addKeys('A,D,LEFT,RIGHT,SPACE') as typeof this.keys;
    // Plain DOM listener: Phaser's keyboard events re-fired Space when another key landed in the same frame.
    onKey(this, (e) => { if (e.code === 'Space') this.primaryAction(); });
    this.input.on('pointerdown', () => this.primaryAction());
    this.input.on('pointermove', () => { this.pointerActiveUntil = this.time.now + 1500; });

    this.makeHud();
    this.showBriefing();
  }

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
    for (const tier of FISH_TIERS) for (let i = 0; i < FISH[tier].perBand; i++) this.spawnFish(tier, true);
  }

  private spawnFish(tier: FishTier, anywhere: boolean) {
    const def = FISH[tier];
    const top = bandTop(tier) + 24;
    const baseY = Phaser.Math.Between(top, top + OCEAN.bandHeight - 48);
    const dir: 1 | -1 = Math.random() < 0.5 ? 1 : -1;
    const x = anywhere ? Phaser.Math.Between(20, GAME_WIDTH - 20) : dir === 1 ? -30 : GAME_WIDTH + 30;
    const sprite = this.add.image(x, baseY, `fish-${tier}`).setDepth(10).setFlipX(dir === -1);
    // Depth shading turns fish into silhouettes the deeper they swim.
    const shade = Phaser.Display.Color.Interpolate.ColorWithColor(
      Phaser.Display.Color.ValueToColor(0xffffff), Phaser.Display.Color.ValueToColor(0x3a4a8a), 4, tier - 1);
    sprite.setTint(Phaser.Display.Color.GetColor(shade.r, shade.g, shade.b));
    this.fish.push({ sprite, tier, dir, speed: Phaser.Math.FloatBetween(...def.swimSpeed), baseY, phase: Math.random() * 6, hooked: false });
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
      const near = this.mode === 'sinking' && Phaser.Math.Distance.Between(f.sprite.x, f.sprite.y, this.hookX, this.hookY) < 46;
      f.sprite.setAlpha(near ? 1 : 0.85);
    }
  }

  // ---------- HUD + briefing ----------
  private makeHud() {
    const g = this.add.graphics().setScrollFactor(0).setDepth(40);
    stonePanel(g, 4, 4, 92, 20);
    stonePanel(g, 100, 4, 170, 20);
    stonePanel(g, GAME_WIDTH - 140, 4, 136, 20);
    const timer = text(this, 12, 10, '', { color: PALETTE.canola, depth: 41 }).setScrollFactor(0);
    text(this, 108, 10, 'Cravings', { color: COLORS.dim, depth: 41 }).setScrollFactor(0);
    state.cravings.forEach((tier, i) => {
      const x = 170 + i * 50;
      this.add.image(x + 8, 14, `fish-${tier}`).setScrollFactor(0).setDepth(41).setScale(tier >= 4 ? 0.6 : 1);
      text(this, x + 24, 10, 'x2', { color: PALETTE.tangerine, depth: 41 }).setScrollFactor(0);
    });
    const caught = text(this, GAME_WIDTH - 132, 10, '', { depth: 41 }).setScrollFactor(0);
    const depth = text(this, GAME_WIDTH - 8, 30, '', { color: PALETTE.foam, origin: [1, 0], depth: 41 }).setScrollFactor(0);
    const hint = text(this, GAME_WIDTH / 2, GAME_HEIGHT - 10, '', { color: PALETTE.foam, origin: [0.5, 0.5], depth: 41 }).setScrollFactor(0);
    this.hud = { timer, caught, depth, hint };
    this.updateHud();
  }

  private updateHud() {
    const t = Math.max(0, Math.ceil(this.timeLeft));
    this.hud.timer.setText(`Day ${state.day}  ${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`);
    this.hud.timer.setTint(t <= 10 ? COLORS.red : PALETTE.canola);
    const slots = GameState.slotsOf(state.caught);
    this.hud.caught.setText(`${state.caught.length} fish, ${slots}/${state.capacity} slots`);
    this.hud.caught.setTint(slots > state.capacity ? PALETTE.tangerine : PALETTE.foam);
    const meters = Math.max(0, Math.round((this.hookY - OCEAN.surfaceY) * 0.2));
    this.hud.depth.setText(this.mode === 'ready' || this.mode === 'briefing' ? '' : `${meters} m`);
    const hints: Partial<Record<HookState, string>> = {
      ready: 'Space or click to drop the hook',
      sinking: 'Steer with A/D or the mouse. Space to reel in.',
      reeling: 'Reeling in...',
    };
    this.hud.hint.setText(hints[this.mode] ?? '');
  }

  private showBriefing() {
    const c = this.add.container(0, 0).setScrollFactor(0).setDepth(60);
    const w = 300, h = 150, x = (GAME_WIDTH - w) / 2, y = 60;
    const g = this.add.graphics();
    g.fillStyle(PALETTE.basaltDark, 0.5).fillRect(0, 0, GAME_WIDTH, GAME_HEIGHT);
    stonePanel(g, x, y, w, h);
    g.fillStyle(PALETTE.tangerine).fillRect(x + 1, y + 1, w - 2, 2);
    c.add(g);
    c.add(text(this, x + 12, y + 12, `Day ${state.day} morning`, { scale: 2, color: PALETTE.foam }));
    c.add(text(this, x + 12, y + 36, `${state.boat.name} with a ${state.capacity}-slot cooler`, { color: COLORS.dim }));
    c.add(text(this, x + 12, y + 47, `${state.rod.name}, level ${state.rod.level}`, { color: COLORS.dim }));
    c.add(text(this, x + 12, y + 66, `Tonight's cravings pay ${CRAVING_MULTIPLIER}x`, { color: PALETTE.canola }));
    state.cravings.forEach((tier, i) => {
      const cy = y + 86 + i * 18;
      c.add(this.add.image(x + 26, cy + 3, `fish-${tier}`).setScale(tier >= 4 ? 0.7 : 1));
      c.add(text(this, x + 50, cy, `${FISH[tier].name}`, { color: PALETTE.foam }));
      c.add(text(this, x + w - 12, cy, `${FISH[tier].zone}, $${FISH[tier].price} -> $${FISH[tier].price * CRAVING_MULTIPLIER}`, { color: PALETTE.tangerine, origin: [1, 0] }));
    });
    const go = text(this, GAME_WIDTH / 2, y + h - 12, 'Space or click to head out', { color: PALETTE.turquoise, origin: [0.5, 0.5] });
    c.add(go);
    this.tweens.add({ targets: go, alpha: 0.4, duration: 600, yoyo: true, repeat: -1 });
    this.briefing = c;
  }

  // ---------- actions ----------
  private primaryAction() {
    if (this.mode === 'briefing') {
      this.briefing?.destroy();
      this.briefing = null;
      this.mode = 'ready';
    } else if (this.mode === 'ready' && this.timeLeft > 0) {
      this.mode = 'sinking';
      this.hookX = this.kayak.x + 22;
      this.hookY = OCEAN.surfaceY + 4;
    } else if (this.mode === 'sinking') {
      this.mode = 'reeling';
    }
  }

  private startFight(f: SwimFish) {
    f.hooked = true;
    this.hooked = f;
    this.hookedFromY = this.hookY;
    this.mode = 'fighting';
    this.cameras.main.shake(120, 0.004);
    this.minigame = new CatchMinigame(this, f.tier, state.rod);
  }

  private endFight(success: boolean) {
    const f = this.hooked!;
    this.minigame?.destroy();
    this.minigame = null;
    this.hooked = null;
    if (success) {
      state.addCatch(f.tier);
      this.mode = 'landing';
      const craving = state.isCraving(f.tier);
      this.popup(`${FISH[f.tier].name}!${craving ? '  Craving x2' : ''}`, craving ? PALETTE.canola : PALETTE.foam);
      f.sprite.clearTint();
      this.tweens.add({
        targets: f.sprite, x: this.kayak.x + 4, y: OCEAN.surfaceY - 6, angle: 360, scale: 0.5, duration: 450, ease: 'Quad.easeOut',
        onComplete: () => {
          f.sprite.destroy();
          this.fish = this.fish.filter((o) => o !== f);
          this.time.delayedCall(OCEAN.respawnDelay * 1000, () => { if (this.scene.isActive()) this.spawnFish(f.tier, false); });
          this.mode = 'ready';
          this.hookX = this.kayak.x + 22;
          this.hookY = OCEAN.surfaceY;
        },
      });
    } else {
      this.popup('Line snapped!', COLORS.red);
      this.cameras.main.shake(200, 0.008);
      f.hooked = false;
      f.baseY = Phaser.Math.Clamp(this.hookedFromY, bandTop(f.tier) + 24, bandTop(f.tier) + OCEAN.bandHeight - 24);
      f.speed *= 2.5;
      this.time.delayedCall(2500, () => { f.speed /= 2.5; });
      this.mode = 'reeling';
    }
  }

  private popup(msg: string, color: number) {
    const t = text(this, GAME_WIDTH / 2, 90, msg, { color, origin: [0.5, 0.5], scale: 2, depth: 70 }).setScrollFactor(0);
    this.tweens.add({ targets: t, y: 70, alpha: 0, duration: 1300, delay: 300, onComplete: () => t.destroy() });
  }

  // ---------- loop ----------
  update(_time: number, deltaMs: number): void {
    const dt = Math.min(deltaMs / 1000, 0.05);
    this.elapsed += dt;
    this.drawRays();
    for (const p of this.plankton) {
      p.s.x += p.vx * dt; p.s.y += p.vy * dt;
      if (p.s.y < OCEAN.surfaceY + 4) p.s.y = OCEAN.worldHeight - 10;
      if (p.s.x < 0) p.s.x = GAME_WIDTH; else if (p.s.x > GAME_WIDTH) p.s.x = 0;
    }
    this.updateFish(dt);
    this.kayak.y = OCEAN.surfaceY + 3 + Math.round(Math.sin(this.elapsed * 2) * 1);

    if (this.mode !== 'briefing' && this.mode !== 'over') {
      this.timeLeft -= dt;
      if (this.timeLeft <= 0 && this.mode !== 'fighting' && this.mode !== 'landing') { this.endDay(); return; }
      if (this.timeLeft <= 0 && this.mode === 'fighting' && !MINIGAME.eventTimeAfterDayEnds) { this.endFight(false); }
    }

    const left = this.keys.A.isDown || this.keys.LEFT.isDown;
    const right = this.keys.D.isDown || this.keys.RIGHT.isDown;
    const pointer = this.input.activePointer;

    switch (this.mode) {
      case 'ready':
        this.hookX = this.kayak.x + 22;
        this.hookY = OCEAN.surfaceY;
        break;
      case 'sinking': {
        let steer = (right ? 1 : 0) - (left ? 1 : 0);
        if (!steer && this.time.now < this.pointerActiveUntil) {
          const dx = pointer.x - this.hookX;
          if (Math.abs(dx) > 3) steer = Math.sign(dx) * Math.min(1, Math.abs(dx) / 30);
        }
        this.hookX = Phaser.Math.Clamp(this.hookX + steer * OCEAN.hookSteerSpeed * dt, 8, GAME_WIDTH - 8);
        this.hookY += state.rod.dropSpeed * dt;
        if (this.hookY >= OCEAN.worldHeight - 30) this.mode = 'reeling';
        for (const f of this.fish) {
          if (f.hooked) continue;
          const reach = OCEAN.hookBiteRadius + f.sprite.width * 0.25;
          if (Math.abs(f.sprite.x - this.hookX) < reach && Math.abs(f.sprite.y - (this.hookY + 5)) < OCEAN.hookBiteRadius) { this.startFight(f); break; }
        }
        break;
      }
      case 'reeling':
        this.hookY -= OCEAN.emptyReelSpeed * dt;
        this.hookX = Phaser.Math.Linear(this.hookX, this.kayak.x + 22, Math.min(1, dt * 2));
        if (this.hookY <= OCEAN.surfaceY) { this.hookY = OCEAN.surfaceY; this.mode = 'ready'; }
        break;
      case 'fighting': {
        const mg = this.minigame!;
        mg.update(dt, { left, right, pointerX: pointer.isDown ? pointer.x : null });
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
    this.line.lineBetween(this.kayak.x + 22, OCEAN.surfaceY - 18, this.hook.x + 1, this.hook.y);
    this.line.lineBetween(this.kayak.x + 6, OCEAN.surfaceY - 6, this.kayak.x + 22, OCEAN.surfaceY - 18); // rod

    const targetScroll = this.mode === 'ready' || this.mode === 'briefing' || this.mode === 'landing' ? 0 : this.hookY - 110;
    const cam = this.cameras.main;
    cam.scrollY = Phaser.Math.Linear(cam.scrollY, targetScroll, Math.min(1, dt * 5));
    this.updateHud();
  }

  private endDay() {
    this.mode = 'over';
    this.updateHud();
    this.hud.hint.setText('');
    const g = this.add.graphics().setScrollFactor(0).setDepth(60);
    stonePanel(g, GAME_WIDTH / 2 - 110, 100, 220, 50);
    text(this, GAME_WIDTH / 2, 115, 'Sun is setting', { scale: 2, origin: [0.5, 0.5], color: PALETTE.tangerine, depth: 61 }).setScrollFactor(0);
    text(this, GAME_WIDTH / 2, 136, `${state.caught.length} fish, ${GameState.slotsOf(state.caught)} slots caught`, { origin: [0.5, 0.5], depth: 61 }).setScrollFactor(0);
    this.time.delayedCall(1600, () => {
      if (GameState.slotsOf(state.caught) > state.capacity) goTo(this, 'CoolerSelect');
      else { state.cooler = [...state.caught]; goTo(this, 'Cooking'); }
    });
  }
}
