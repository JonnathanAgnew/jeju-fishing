// Skill-based catch: keep the needle in the green zone while reeling the fish up.
// Higher tiers ramp speed, erratic darts and bar shake as progress nears the surface.
// v0.4: "Tug Bubbles" now and then ride above the green zone: pop one (Space / click) as its shrinking ring
// crosses the outer ring, middle ring or core for a 2× / 2.5× / 3× reel burst. Ignoring or missing
// one has no cost; it just fades. The panel is dark Liquid Glass to match the HTML HUD.
// v0.5 Pass 2: Legendary fish fight in cycles over a Stamina bar. Fighting -> Diving (the zone turns
// crimson: reeling inside it drains the line fast; rhythm bubbles pop one at a time to chunk stamina)
// -> Tired at 0 stamina (wide calm emerald zone, boosted reel, the only time it can be landed) -> again.
// v0.6: bubbles are twice as big and float clear above the bar (tethered to the zone), never over the needle.
import Phaser from 'phaser';
import { LEGENDARY, MINIGAME, fightStats, speciesById, type FightStats, type FishTier } from '../config/fishData';
import { GAME_HEIGHT, GAME_WIDTH, GLASS } from '../config/gameConfig';
import type { RodDef } from '../config/upgradeData';
import { device } from '../ui/actions';
import { promptWord } from '../ui/dom/prompts';
import { asHud } from '../ui/hud';
import { padTexture } from '../ui/padTexture';
import { glassPanel, glassPill, text } from '../ui/widgets';
import { stepNeedle, type Needle } from './FightNeedle';
import { audio } from './AudioManager';

export type TugGrade = 'good' | 'great' | 'perfect';
/** Legendary fight phase ('fight' is also the only phase of a normal fish). */
export type FightPhase = 'fight' | 'dive' | 'tired';
interface RhythmBubble { x: number; age: number; done: null | 'popped' | 'missed'; fade: number; }
interface CalmBubble { x: number; y: number; r: number; vy: number; age: number; }

interface TugBubble { offset: number; age: number; done: null | 'popped' | 'missed'; fade: number; grade: TugGrade | null; }
interface Ripple { x: number; y: number; age: number; color: number; max: number; width?: number; life?: number; }
interface Drop { x: number; y: number; vx: number; vy: number; age: number; color?: number; size?: number; }

/** pointerX: screen X of the mouse when it is steering (null while the keyboard or gamepad has control). stick: -1 to 1. */
export interface CatchInput { left: boolean; right: boolean; pointerX: number | null; stick?: number; }

export class CatchMinigame {
  progress = MINIGAME.startProgress;
  tension: number;
  readonly tensionMax: number;
  result: 'playing' | 'caught' | 'snapped' = 'playing';
  /** Weather's calm on the fight (systems/Weather.ts fightChaos), set by the scene each frame. */
  weatherChaos = 1;

  private readonly def: FightStats;
  readonly tier: FishTier;
  private zoneW: number;
  private readonly baseZoneW: number;
  private readonly needle: Needle;
  private zoneX: number;
  private zoneTarget: number;
  private retargetIn = 0;
  private time = 0;
  inZone = true;
  // Turbulence from bar shake: a random-walk force on the needle and a jitter offset on the zone.
  private turbDir = 0;
  private turbIn = 0;
  private zoneJitter = 0;
  private zoneJitterTarget = 0;
  // Tug Bubble QTE
  private bubble: TugBubble | null = null;
  private bubbleIn: number;
  private heldZone = 0; // s the needle has stayed in the zone without a break
  private burst = 0; // s left on the current burst
  private burstMult = 1;
  private ripples: Ripple[] = [];
  private drops: Drop[] = [];
  private readonly fx: Phaser.GameObjects.Graphics;
  private readonly callout: Phaser.GameObjects.Text;
  private calloutT = 0;
  private readonly prompt: Phaser.GameObjects.Text; // "POP" inside a live bubble's core
  private readonly hint: Phaser.GameObjects.Text;
  /** The pad's button, beside a live bubble. */
  private readonly button: Phaser.GameObjects.Image;
  private lastBanner: Phaser.GameObjects.Text | null = null;
  private flashT = 0; // s left on the Perfect flash over the panel
  /** Popped bubbles this fight, by grade (read by the scene for juice / stats). */
  readonly pops: Record<TugGrade, number> = { good: 0, great: 0, perfect: 0 };
  // ---- Legendary mode ----
  readonly legendary: boolean;
  phase: FightPhase = 'fight';
  stamina = 1;
  /** True while the player reels inside the zone during a dive (the scene adds sparks). */
  straining = false;
  private phaseT = 0;
  private dives = 0;
  private rhythm: RhythmBubble | null = null;
  private rhythmIn = 0.6;
  private strainCue = 0;
  private calm: CalmBubble[] = [];
  private staminaShown = 1;
  private readonly lg: Phaser.GameObjects.Graphics | null = null;
  private readonly phaseText: Phaser.GameObjects.Text | null = null;

  private readonly root: Phaser.GameObjects.Container;
  private readonly g: Phaser.GameObjects.Graphics;
  private readonly status: Phaser.GameObjects.Text;
  private readonly barX: number;
  private readonly barY = 18;

  constructor(private scene: Phaser.Scene, readonly species: string, private rod: RodDef, private seaChaos = 1) {
    const sp = speciesById(species);
    this.tier = sp.tier;
    this.def = fightStats(species);
    const bw = MINIGAME.barWidth;
    this.zoneW = (this.def.zoneWidth + rod.zoneBonus) * bw;
    this.baseZoneW = this.zoneW;
    this.legendary = sp.isLegendary === true;
    this.needle = { x: bw / 2, v: 0 };
    this.zoneX = bw / 2;
    this.zoneTarget = bw / 2;
    this.tensionMax = rod.tensionMult;
    this.tension = this.tensionMax;
    this.bubbleIn = Phaser.Math.FloatBetween(...MINIGAME.bubble.firstDelay);

    const panelW = bw + 40;
    this.root = asHud(scene.add.container(Math.round((GAME_WIDTH - panelW) / 2), 194).setScrollFactor(0).setDepth(50));
    this.barX = 20;
    const bg = scene.add.graphics();
    glassPanel(bg, 0, 0, panelW, 68, { radius: 12, tone: 'night' });
    this.g = scene.add.graphics();
    this.fx = scene.add.graphics();
    const name = text(scene, 10, 4, sp.name, { color: GLASS.ink, bold: true });
    const chipX = 10 + name.width + 6;
    const chipW = sp.isLegendary ? 50 : 34;
    glassPill(bg, chipX, 4, chipW, 11, { tone: 'deep', shadow: false });
    const chip = text(scene, chipX + chipW / 2, 9.5, sp.isLegendary ? 'Legendary' : `Tier ${sp.tier}`, { color: GLASS.white, origin: [0.5, 0.5], shadow: false });
    this.status = text(scene, panelW - 10, 4, '', { origin: [1, 0], bold: true, shadow: false });
    this.hint = text(scene, panelW / 2, 59, this.hintWords(), { color: GLASS.inkSoft, origin: [0.5, 0.5], shadow: false });
    const lineLbl = text(scene, this.barX, 41, 'Line strength', { color: GLASS.inkSoft, shadow: false });
    const reelLbl = text(scene, this.barX + bw, 41, 'Reeled to surface', { color: GLASS.inkSoft, origin: [1, 0], shadow: false });
    this.callout = text(scene, panelW / 2, 4, '', { origin: [0.5, 0], bold: true, shadow: false }).setAlpha(0);
    this.prompt = text(scene, 0, 0, 'POP', { color: 0x4a2a06, origin: [0.5, 0.5], bold: true, shadow: false, scale: 0.85 }).setAlpha(0);
    this.button = scene.add.image(0, 0, padTexture(scene, 'A')).setAlpha(0);
    this.root.add([bg, this.g, this.fx, name, chip, this.status, this.hint, lineLbl, reelLbl, this.callout, this.prompt, this.button]);
    if (this.legendary) {
      // Stamina strip directly above the catch bar, on its own dark-glass plate.
      const lbg = scene.add.graphics();
      glassPanel(lbg, 0, -30, panelW, 26, { radius: 10, tone: 'night' });
      lbg.lineStyle(1, 0xffc23a, 0.8).strokeRoundedRect(0.5, -29.5, panelW - 1, 25, 10);
      this.lg = scene.add.graphics();
      const lbl = text(scene, 10, -27, 'Fish stamina', { color: 0xffd66a, bold: true, shadow: false });
      this.phaseText = text(scene, panelW - 10, -27, '', { origin: [1, 0], bold: true, shadow: false });
      this.root.addAt([lbg, this.lg, lbl, this.phaseText], 0);
      this.phaseT = 0;
    }
  }

  private hintWords(): string {
    if (this.legendary) return 'Diving: dodge the red, pop bubbles · Tired: reel it in!';
    return device.now === 'pad' ? `${promptWord('fishing.fight/stick')} to stay in the green · ${promptWord('fishing.fight/tug')} pops tug bubbles`
      : 'Mouse or A/D to stay in the green · Space / click pops tug bubbles';
  }

  /** Seconds since the bite (for the logbook's fastest catch). */
  get elapsed(): number { return this.time; }

  /** chaos multiplier: ramps from 1 at the bite to rampMult at the surface, calmed by the rod and the weather. */
  private chaos(): number {
    return this.rod.chaosMult * this.seaChaos * this.weatherChaos * Phaser.Math.Linear(1, this.def.rampMult, Math.pow(this.progress, 1.3));
  }

  update(dt: number, input: CatchInput): void {
    if (this.result !== 'playing') return;
    this.time += dt;
    const bw = MINIGAME.barWidth;
    const chaos = this.chaos();

    // Green zone: picks erratic targets; higher chaos = more frequent, faster darts.
    this.retargetIn -= dt;
    if (this.retargetIn <= 0) {
      const reach = Phaser.Math.Linear(0.35, 1, Math.min(1, (chaos - 1) / 1.5 + 0.3)) * bw;
      this.zoneTarget = Phaser.Math.Clamp(this.zoneX + Phaser.Math.FloatBetween(-reach, reach), this.zoneW / 2, bw - this.zoneW / 2);
      this.retargetIn = (this.def.retarget / chaos) * Phaser.Math.FloatBetween(0.6, 1.4);
    }
    const tired = this.phase === 'tired';
    const speed = this.def.zoneSpeed * chaos * (tired ? LEGENDARY.tiredZoneSpeed : 1);
    if (this.legendary) {
      const wantW = tired ? LEGENDARY.tiredZoneWidth * bw : this.baseZoneW;
      this.zoneW = Phaser.Math.Linear(this.zoneW, wantW, Math.min(1, dt * 6));
    }
    const diff = this.zoneTarget - this.zoneX;
    this.zoneX += Math.sign(diff) * Math.min(Math.abs(diff), speed * dt);
    if (this.tier >= 3 && !tired) this.zoneX += Math.sin(this.time * (6 + this.tier * 2)) * (chaos - 1) * 18 * dt;
    this.zoneX = Phaser.Math.Clamp(this.zoneX, this.zoneW / 2, bw - this.zoneW / 2);

    // Real bar shake: as a high-tier fish nears the surface, turbulence kicks the needle around and
    // jolts the green zone. Both feed the in-zone test, so it changes the fight, not just the look.
    const shake = tired ? 0 : this.shakeAmount();
    this.turbIn -= dt;
    if (this.turbIn <= 0) {
      this.turbIn = MINIGAME.shakeRetarget * Phaser.Math.FloatBetween(0.5, 1.5);
      this.turbDir = Phaser.Math.FloatBetween(-1, 1);
      this.zoneJitterTarget = Phaser.Math.FloatBetween(-1, 1) * shake * MINIGAME.shakeZoneJitter;
    }
    this.zoneJitter = Phaser.Math.Linear(this.zoneJitter, this.zoneJitterTarget, Math.min(1, dt * 25));

    const target = input.pointerX === null ? null : (input.pointerX - this.root.x) / this.root.scaleX - this.barX;
    stepNeedle(this.needle, { left: input.left, right: input.right, target, stick: input.stick }, dt, this.rod.fightSpeed, this.turbDir * shake * MINIGAME.shakeNeedleKick);

    this.inZone = Math.abs(this.needle.x - this.zoneCenter()) <= this.zoneW / 2;
    const bursting = this.burst > 0;
    if (bursting) this.burst = Math.max(0, this.burst - dt);
    if (this.legendary) this.legendReel(dt, bursting);
    else if (this.inZone) {
      this.progress += this.def.reelRate * this.rod.reelMult * (bursting ? this.burstMult : 1) * dt;
      this.tension = Math.min(this.tensionMax, this.tension + MINIGAME.tensionRegen * dt);
    } else if (!bursting) {
      this.progress = Math.max(0, this.progress - this.def.slipRate * dt);
      this.tension -= this.def.tensionDrain * dt;
    } else {
      // A burst still pulls the fish up even if the needle slips out for a moment, but drains the line as usual.
      this.progress += this.def.reelRate * this.rod.reelMult * (this.burstMult - 1) * 0.5 * dt;
      this.tension -= this.def.tensionDrain * dt;
    }
    this.updateBubble(dt);
    if (this.legendary) this.updateLegendFx(dt);
    if (this.tension <= 0) { this.tension = 0; this.result = 'snapped'; }
    else if (this.progress >= 1) { this.progress = 1; this.result = 'caught'; }
    this.draw();
  }

  // ---------------------------------------------------------------- Legendary fight

  /** Reel physics for a legendary, by phase. */
  private legendReel(dt: number, bursting: boolean): void {
    const L = LEGENDARY;
    this.phaseT += dt;
    if (this.phase === 'dive') {
      this.straining = this.inZone;
      if (this.inZone) {
        // Reeling against a dive: the line burns fast and the fish still drags it down.
        const ramp = Math.min(1, this.phaseT / L.diveWarnTime);
        this.tension -= this.def.tensionDrain * Phaser.Math.Linear(1, L.reelDrainMult, ramp) * dt;
        this.progress = Math.max(0.02, this.progress - L.diveSlip * 0.5 * dt);
        this.strainCue -= dt;
        if (this.strainCue <= 0) {
          this.strainCue = 0.32;
          audio.strain();
          this.say("DON'T REEL — DIVING!", GLASS.rose, 0.7);
          for (let i = 0; i < 6; i++) {
            const a = Phaser.Math.FloatBetween(-Math.PI, 0);
            const v = Phaser.Math.FloatBetween(40, 120);
            this.drops.push({ x: this.barX + this.needle.x, y: this.barY + 5, vx: Math.cos(a) * v, vy: Math.sin(a) * v, age: 0, color: Math.random() < 0.5 ? 0xff4a3a : 0xffb03a, size: 1.5 });
          }
        }
      } else {
        // Letting it run: it pulls some line back down, but the line recovers.
        this.progress = Math.max(0.02, this.progress - L.diveSlip * dt);
        this.tension = Math.min(this.tensionMax, this.tension + L.diveRegen * dt);
        this.strainCue = 0;
      }
      this.stamina = Math.max(0, this.stamina - L.diveDrainPerS * dt);
      this.updateRhythm(dt);
      if (this.stamina <= 0) this.setPhase('tired');
      return;
    }
    this.straining = false;
    const tired = this.phase === 'tired';
    const reel = this.def.reelRate * this.rod.reelMult * (tired ? L.tiredReel : 1);
    if (this.inZone) {
      this.progress += reel * (bursting ? this.burstMult : 1) * dt;
      this.tension = Math.min(this.tensionMax, this.tension + MINIGAME.tensionRegen * (tired ? 2 : 1) * dt);
    } else if (!bursting) {
      this.progress = Math.max(0, this.progress - this.def.slipRate * dt);
      this.tension -= this.def.tensionDrain * (tired ? 0.5 : 1) * dt;
    } else {
      this.progress += reel * (this.burstMult - 1) * 0.5 * dt;
      this.tension -= this.def.tensionDrain * dt;
    }
    if (!tired) this.progress = Math.min(this.progress, L.maxProgressUntilTired);
    if (tired && this.phaseT >= L.tiredTime) {
      this.stamina = Phaser.Math.FloatBetween(...L.staminaRefill);
      this.setPhase('fight');
    } else if (this.phase === 'fight' && this.phaseT >= (this.dives === 0 ? L.fightTime[0] : L.fightTime[1])) {
      this.setPhase('dive');
    }
  }

  private setPhase(p: FightPhase): void {
    if (this.phase === p) return;
    this.phase = p;
    this.phaseT = 0;
    if (p === 'dive') {
      this.dives += 1;
      this.rhythm = null;
      this.rhythmIn = 0.5;
      this.bubble = null; // no tug bubbles during a dive
      this.burst = 0;
      audio.dive();
      this.say('IT DIVES! Let it run', GLASS.rose, 1.1);
    } else if (p === 'tired') {
      this.rhythm = null;
      this.straining = false;
      audio.tired();
      this.say('TIRED — REEL NOW!', GLASS.mint, 1.4);
      this.ripples.push({ x: this.barX + this.zoneCenter(), y: this.barY + 5, age: 0, color: 0x5ee8a6, max: 60, width: 2.5, life: 0.6 });
    }
  }

  private updateRhythm(dt: number): void {
    const L = LEGENDARY;
    const r = this.rhythm;
    if (r) {
      if (r.done) { r.fade -= dt; if (r.fade <= 0) this.rhythm = null; }
      else { r.age += dt; if (r.age >= L.rhythmShrink) { r.done = 'missed'; r.fade = 0.3; } } // missed: no penalty
      return;
    }
    this.rhythmIn -= dt;
    if (this.rhythmIn <= 0) {
      // One at a time, somewhere along the bar (it floats above it, so it never hides the needle).
      const x = Phaser.Math.FloatBetween(26, MINIGAME.barWidth - 26);
      this.rhythm = { x, age: 0, done: null, fade: 0 };
      this.rhythmIn = Phaser.Math.FloatBetween(...L.rhythmGap);
      audio.rhythmCue();
    }
  }

  private rhythmR(): number {
    const r = this.rhythm;
    if (!r || r.done) return -1;
    return MINIGAME.bubble.startR * (1 - r.age / LEGENDARY.rhythmShrink);
  }

  /** Space / click during a dive: grade the rhythm bubble and chunk the fish's stamina. */
  private popRhythm(): TugGrade | null {
    const B = MINIGAME.bubble;
    const rb = this.rhythm;
    const r = this.rhythmR();
    if (!rb || r < 0) return null;
    const { x: bx, y: by } = this.bubbleAt(this.barX + rb.x);
    if (r > B.outerR) { rb.done = 'missed'; rb.fade = 0.25; this.say('Too early', GLASS.inkSoft, 0.5); return null; }
    const grade: TugGrade = r <= B.coreR ? 'perfect' : r <= B.middleR ? 'great' : 'good';
    rb.done = 'popped'; rb.fade = 0.3;
    this.pops[grade] += 1;
    this.stamina = Math.max(0, this.stamina - LEGENDARY.rhythmHit[grade]);
    const color = grade === 'perfect' ? 0xffd66a : grade === 'great' ? 0xffb03a : 0xff8a6a;
    for (let i = 0; i < (grade === 'perfect' ? 22 : 12); i++) {
      const a = Phaser.Math.FloatBetween(-Math.PI * 0.95, -Math.PI * 0.05);
      const v = Phaser.Math.FloatBetween(60, grade === 'perfect' ? 230 : 150);
      this.drops.push({ x: bx, y: by, vx: Math.cos(a) * v, vy: Math.sin(a) * v, age: 0, color: i % 3 ? color : 0xffffff, size: 1.5 });
    }
    this.ripples.push({ x: bx, y: by, age: 0, color, max: grade === 'perfect' ? 84 : 58, width: 2.5, life: 0.5 });
    if (grade === 'perfect') this.flashT = 0.14;
    this.banner(grade === 'perfect' ? 'PERFECT!! −Stamina' : grade === 'great' ? 'GREAT! −Stamina' : 'GOOD −Stamina', color, grade, bx, by);
    audio.tugPop(grade);
    return grade;
  }

  private updateLegendFx(dt: number): void {
    this.staminaShown = Phaser.Math.Linear(this.staminaShown, this.stamina, Math.min(1, dt * 10));
    if (this.phase === 'tired') {
      // Calm bubbles rise off the bar while it rests.
      if (Math.random() < dt * 14) this.calm.push({ x: this.barX + this.zoneCenter() + Phaser.Math.FloatBetween(-this.zoneW / 2, this.zoneW / 2), y: this.barY + 8, r: Phaser.Math.FloatBetween(0.8, 2), vy: Phaser.Math.FloatBetween(14, 30), age: 0 });
    }
    for (const c of this.calm) { c.age += dt; c.y -= c.vy * dt; c.x += Math.sin(c.age * 6 + c.r) * 6 * dt; }
    this.calm = this.calm.filter((c) => c.age < 1.1);
  }

  private drawLegend(): void {
    const lg = this.lg;
    if (!lg || !this.phaseText) return;
    const bw = MINIGAME.barWidth;
    lg.clear();
    const x = this.barX, y = -15, h = 7;
    const col = this.phase === 'dive' ? 0xe2484a : this.phase === 'tired' ? 0x5ee8a6 : 0xffb03a;
    darkMeter(lg, x, y, bw, h, this.staminaShown, col);
    // Notches every 25% so the chunking reads.
    for (let i = 1; i < 4; i++) lg.fillStyle(0x04101c, 0.7).fillRect(x + (bw * i) / 4, y + 1, 1, h - 2);
    if (this.phase === 'dive') {
      const pulse = 0.5 + 0.5 * Math.sin(this.time * 14);
      lg.lineStyle(1.5, 0xff4a3a, 0.35 + 0.5 * pulse).strokeRoundedRect(-1, -31, bw + 42, 101, 12);
    } else if (this.phase === 'tired') {
      const pulse = 0.5 + 0.5 * Math.sin(this.time * 10);
      lg.lineStyle(1.5, 0x5ee8a6, 0.3 + 0.5 * pulse).strokeRoundedRect(-1, -31, bw + 42, 101, 12);
    }
    for (const c of this.calm) lg.lineStyle(0.75, 0xbff8e0, 1 - c.age / 1.1).strokeCircle(c.x, c.y, c.r);
    const flash = Math.sin(this.time * 12) > 0;
    if (this.phase === 'dive') this.phaseText.setText(this.straining ? "DON'T REEL — DIVING!" : 'DIVING! Pop the bubbles').setTint(this.straining && flash ? 0xffffff : GLASS.rose);
    else if (this.phase === 'tired') this.phaseText.setText('TIRED — REEL NOW!').setTint(flash ? 0x5ee8a6 : 0xd8ffe8);
    else this.phaseText.setText('Fighting back').setTint(0xffd66a);
  }

  // ---------------------------------------------------------------- Tug Bubble QTE

  private updateBubble(dt: number): void {
    const B = MINIGAME.bubble;
    this.heldZone = this.inZone ? this.heldZone + dt : 0;
    const b = this.bubble;
    if (b) {
      if (b.done) {
        b.fade -= dt;
        if (b.fade <= 0) this.bubble = null;
      } else {
        b.age += dt;
        if (b.age >= B.shrinkTime) { b.done = 'missed'; b.fade = 0.35; } // ignored: fades, no penalty
      }
    } else {
      this.bubbleIn -= dt;
      if (this.bubbleIn <= 0 && this.heldZone >= B.inZoneFor && this.progress < 0.92 && this.phase !== 'dive') {
        // It follows the green zone from above, a little off-centre so its tether rarely meets the needle.
        const off = Phaser.Math.FloatBetween(-0.22, 0.22) * this.zoneW;
        this.bubble = { offset: off, age: 0, done: null, fade: 0, grade: null };
        this.bubbleIn = Phaser.Math.FloatBetween(...B.gap);
        audio.tugBubble();
      }
    }
    for (const r of this.ripples) r.age += dt;
    this.ripples = this.ripples.filter((r) => r.age < (r.life ?? 0.6));
    for (const d of this.drops) { d.age += dt; d.x += d.vx * dt; d.y += d.vy * dt; d.vy += 260 * dt; }
    this.drops = this.drops.filter((d) => d.age < 0.6);
    if (this.flashT > 0) this.flashT = Math.max(0, this.flashT - dt);
    if (this.calloutT > 0) {
      this.calloutT -= dt;
      this.callout.setAlpha(Math.min(1, this.calloutT / 0.25)).setY(4 - (0.9 - Math.max(0, this.calloutT)) * 4);
    }
  }

  /**
   * Bubble centre (panel space) for a spot on the bar: floated above it, then clamped so the target,
   * its halo and the approach ring stay on screen at every UI Scale.
   */
  private bubbleAt(x: number): { x: number; y: number } {
    const B = MINIGAME.bubble;
    const s = this.root.scaleX;
    const m = Math.max(B.startR, B.outerR + B.halo) + 2;
    return {
      x: Phaser.Math.Clamp(x, m - this.root.x / s, (GAME_WIDTH - this.root.x) / s - m),
      y: Math.max(this.barY - (this.legendary ? B.floatYLegend : B.floatY), m - this.root.y / s),
    };
  }

  /** Current radius of the shrinking ring, or -1 if no live bubble. */
  private ringR(): number {
    const b = this.bubble;
    if (!b || b.done) return -1;
    return MINIGAME.bubble.startR * (1 - b.age / MINIGAME.bubble.shrinkTime);
  }

  /**
   * Space / click during a fight. Pops a live bubble: the ring's radius picks Good / Great / Perfect.
   * Timing is the whole test: any click counts, wherever the cursor is, since the mouse is busy steering.
   * Too early (ring still outside the outer ring) just bursts it with no bonus and no penalty.
   * Returns the grade, or null when nothing was popped.
   */
  pop(): TugGrade | null {
    if (this.result !== 'playing') return null;
    if (this.legendary && this.phase === 'dive') return this.popRhythm();
    const B = MINIGAME.bubble;
    const b = this.bubble;
    const r = this.ringR();
    if (!b || r < 0 || this.result !== 'playing') return null;
    const { x: bx, y } = this.bubbleAt(this.barX + this.zoneCenter() + b.offset);
    if (r > B.outerR) {
      b.done = 'missed'; b.fade = 0.25; // fizzle
      this.say('Too early', GLASS.inkSoft, 0.6);
      return null;
    }
    const grade: TugGrade = r <= B.coreR ? 'perfect' : r <= B.middleR ? 'great' : 'good';
    b.done = 'popped'; b.grade = grade; b.fade = 0.3;
    this.pops[grade] += 1;
    this.burstMult = B.mult[grade];
    this.burst = B.burstTime;
    this.progress = Math.min(0.999, this.progress + B.popJolt * this.burstMult);
    const spray = (n: number, color: number, speed: number, size = 1.5) => {
      for (let i = 0; i < n; i++) {
        const a = Phaser.Math.FloatBetween(-Math.PI * 0.95, -Math.PI * 0.05);
        const v = Phaser.Math.FloatBetween(speed * 0.4, speed);
        this.drops.push({ x: bx, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, age: 0, color, size });
      }
    };
    if (grade === 'good') {
      // Crisp water splash + a clean ripple.
      spray(14, 0x9fe6ff, 120);
      this.ripples.push({ x: bx, y, age: 0, color: 0x9fe6ff, max: 46, width: 1.5 });
      this.banner(`GOOD! ${B.mult.good}×`, 0x9fe6ff, grade, bx, y);
    } else if (grade === 'great') {
      // Golden radial shockwave, foam + spark burst.
      spray(12, 0xeaf8ff, 130);
      spray(12, 0xffcd5a, 170, 1.5);
      this.ripples.push({ x: bx, y, age: 0, color: 0xffcd5a, max: 68, width: 2.5, life: 0.5 }, { x: bx, y, age: -0.08, color: 0xffe3a2, max: 52, width: 1.5 });
      this.banner(`GREAT! ${B.mult.great}×`, GLASS.amber, grade, bx, y);
    } else {
      // Bright flash ring, large golden shockwave, dramatic water + spark spray.
      spray(18, 0xeaf8ff, 170, 2);
      spray(20, 0xffd66a, 220, 2);
      spray(8, 0xffffff, 260, 1.5);
      this.ripples.push(
        { x: bx, y, age: 0, color: 0xffffff, max: 48, width: 4, life: 0.3 },
        { x: bx, y, age: 0, color: 0xffcd5a, max: 100, width: 3, life: 0.6 },
        { x: bx, y, age: -0.07, color: 0xffe3a2, max: 76, width: 2, life: 0.55 },
        { x: bx, y, age: -0.14, color: 0x5ee8a6, max: 58, width: 1.5 });
      this.flashT = 0.18;
      this.banner(`PERFECT!! ${B.mult.perfect}×`, 0xffd66a, grade, bx, y);
    }
    audio.tugPop(grade);
    return grade;
  }

  /**
   * Grade banner where the bubble popped (v0.5): GOOD floats up, GREAT pops with a bounce, PERFECT slams in big
   * with a wobble and a gold glow. Tweens run on the scene clock, so they keep moving through hitstop.
   */
  private banner(msg: string, color: number, grade: TugGrade, x: number, y: number): void {
    const big = grade === 'perfect';
    const t = text(this.scene, x, y, msg, { origin: [0.5, 0.5], bold: true, shadow: false, scale: big ? 2.4 : grade === 'great' ? 1.7 : 1.35 });
    t.setTint(color).setStroke('#2a1606', big ? 3 : 2);
    if (big) t.setShadow(0, 0, '#ffcd5a', 6, true, true);
    // Keep the whole line on screen when the bubble popped near an end of the bar.
    const s = this.root.scaleX, half = t.width * 0.6;
    t.setX(Phaser.Math.Clamp(x, half - this.root.x / s, (GAME_WIDTH - this.root.x) / s - half));
    this.root.add(t);
    this.scene.tweens.killTweensOf(this.lastBanner ?? []);
    this.lastBanner?.destroy();
    this.lastBanner = t;
    if (grade === 'good') {
      t.setAlpha(0).setScale(0.8 * t.scaleX);
      const s0 = t.scaleX / 0.8;
      this.scene.tweens.add({ targets: t, alpha: 1, scale: s0, duration: 90, ease: 'Quad.easeOut' });
      this.scene.tweens.add({ targets: t, y: y - 14, alpha: 0, duration: 650, delay: 260, ease: 'Sine.easeIn', onComplete: () => t.destroy() });
    } else if (grade === 'great') {
      const s0 = t.scaleX;
      t.setScale(s0 * 0.4);
      this.scene.tweens.add({ targets: t, scale: s0, duration: 220, ease: 'Back.easeOut' });
      this.scene.tweens.add({ targets: t, y: y - 16, alpha: 0, duration: 600, delay: 520, ease: 'Sine.easeIn', onComplete: () => t.destroy() });
    } else {
      const s0 = t.scaleX;
      t.setScale(s0 * 2.4).setAlpha(0).setAngle(-8);
      this.scene.tweens.add({ targets: t, scale: s0, alpha: 1, angle: -3, duration: 180, ease: 'Back.easeOut' });
      this.scene.tweens.add({ targets: t, angle: 3, duration: 90, yoyo: true, repeat: 3, delay: 180, ease: 'Sine.easeInOut' });
      this.scene.tweens.add({ targets: t, y: y - 20, alpha: 0, scale: s0 * 1.15, duration: 500, delay: 900, ease: 'Sine.easeIn', onComplete: () => t.destroy() });
    }
  }

  private say(msg: string, color: number, secs = 0.9): void {
    this.callout.setText(msg).setTint(color).setAlpha(1).setY(4);
    this.calloutT = secs;
  }

  /**
   * Thread of light from a bubble down to the bar. Drawn under the needle and the panel text. On a
   * legendary it passes behind the stamina plate; a rhythm bubble's stops there, at the bar it chips
   * away at, so it never invites you into the crimson zone.
   */
  private drawTether(x: number, y: number): void {
    const B = MINIGAME.bubble;
    const g = this.g;
    const b = this.bubble, rb = this.rhythm;
    const beam = (bx: number, top: number, bottom: number, color: number, a: number) => {
      if (bottom <= top) return;
      g.fillStyle(color, 0.14 * a).fillRect(bx - 3, top, 6, bottom - top);
      g.fillStyle(color, 0.6 * a).fillRect(bx - 0.5, top, 1, bottom - top);
    };
    const plateTop = -31; // stamina plate's top edge
    if (b && !b.done) {
      const a = Math.min(1, b.age / 0.15);
      const p = this.bubbleAt(x + this.zoneCenter() + b.offset);
      const top = p.y + B.outerR + 1.5;
      if (this.legendary) beam(p.x, top, plateTop, 0x9fe6ff, a);
      beam(p.x, this.legendary ? 0 : top, y, 0x9fe6ff, a);
      // Vertical highlight where it lands on the zone.
      g.fillStyle(0xffffff, 0.35 * a).fillRect(p.x - 3, y, 6, 10);
    }
    if (rb && !rb.done) {
      const p = this.bubbleAt(x + rb.x);
      beam(p.x, p.y + B.outerR + 1.5, plateTop, 0xff8a6a, Math.min(1, rb.age / 0.12));
    }
  }

  /** The shared bubble target: halo, Good / Great rings, core, "POP" prompt and approach ring (radius r). */
  private drawTarget(cx: number, cy: number, r: number, a: number, glow: number, pulse: number, c: { ring: number; halo: number; back: number }): void {
    const B = MINIGAME.bubble;
    const g = this.fx;
    // Soft luminous halo behind the target, in two steps so it falls off.
    g.fillStyle(c.halo, (0.06 + 0.06 * glow) * a).fillCircle(cx, cy, B.outerR + B.halo + glow * 2);
    g.fillStyle(c.halo, (0.08 + 0.08 * glow) * a).fillCircle(cx, cy, B.outerR + B.halo / 2 + glow);
    g.fillStyle(c.back, 0.55 * a).fillCircle(cx, cy, B.outerR + 1);
    // Target: outer ring (Good), middle ring (Great), golden core (Perfect).
    g.lineStyle(2.5, c.ring, 0.95 * a).strokeCircle(cx, cy, B.outerR);
    g.lineStyle(2.5, 0xffcd5a, 0.95 * a).strokeCircle(cx, cy, B.middleR);
    g.fillStyle(0xffcd5a, (0.25 + 0.2 * glow) * a).fillCircle(cx, cy, B.coreR * 1.7);
    g.fillStyle(0xfff3c4, a).fillCircle(cx, cy, B.coreR * pulse);
    if (r <= 0) return;
    // The prompt clears once the ring reaches the core, so the Perfect moment reads cleanly.
    if (r > B.coreR) this.prompt.setPosition(cx, cy).setAlpha(a);
    if (device.now === 'pad') this.showButton(cx, cy, a);
    // High-contrast contracting ring: dark outline, glowing color band, white hot inner edge.
    const near = r <= B.coreR ? 0x5ee8a6 : r <= B.middleR ? 0xffcd5a : r <= B.outerR ? c.ring : 0xffffff;
    g.lineStyle(6, near, 0.22 * a).strokeCircle(cx, cy, r);
    g.lineStyle(4.5, 0x04101c, 0.75 * a).strokeCircle(cx, cy, r);
    g.lineStyle(3, near, a).strokeCircle(cx, cy, r);
    g.lineStyle(1, 0xffffff, 0.9 * a).strokeCircle(cx, cy, Math.max(0.5, r - 1.25));
  }

  /** The button that pops the bubble, just outside the approach ring and always 16 whole px. */
  private showButton(cx: number, cy: number, a: number): void {
    const s = this.root.scaleX, away = MINIGAME.bubble.startR + 10 / s, right = this.root.x + (cx + away) * s + 9 <= GAME_WIDTH;
    this.button.setTexture(padTexture(this.scene, 'A')).setScale(1 / s).setPosition(cx + (right ? away : -away), cy).setAlpha(a);
  }

  /** Bubbles, ripples and spray. x is the bar's left edge this frame, including the visual shake. */
  private drawBubble(x: number): void {
    const B = MINIGAME.bubble;
    const g = this.fx;
    g.clear();
    this.prompt.setAlpha(0);
    this.button.setAlpha(0);
    const b = this.bubble;
    if (b) {
      const p = this.bubbleAt(x + this.zoneCenter() + b.offset);
      if (b.done !== 'popped') {
        const a = b.done ? Math.max(0, b.fade / 0.35) : Math.min(1, b.age / 0.15);
        const glow = 0.5 + 0.5 * Math.sin(this.time * 9); // slow glow pulse so it's noticed mid-fight
        this.drawTarget(p.x, p.y, this.ringR(), a, glow, 1 + Math.sin(this.time * 18) * 0.08, { ring: 0x9fe6ff, halo: 0x9fe6ff, back: 0x0e1c2e });
      } else {
        // Popped: the bubble bursts outward.
        const k = 1 - b.fade / 0.3;
        g.lineStyle(2.5, 0xffffff, 1 - k).strokeCircle(p.x, p.y, B.outerR * (1 + k * 0.8));
      }
    }
    const rb = this.rhythm;
    if (rb) {
      // Rhythm bubble: crimson-and-gold target with an approach ring closing on it.
      const p = this.bubbleAt(x + rb.x);
      if (rb.done !== 'popped') {
        const a = rb.done ? Math.max(0, rb.fade / 0.3) : Math.min(1, rb.age / 0.12);
        const glow = 0.5 + 0.5 * Math.sin(this.time * 12);
        this.drawTarget(p.x, p.y, this.rhythmR(), a, glow, 1, { ring: 0xff8a6a, halo: 0xff4a3a, back: 0x1a0810 });
      } else {
        const k = 1 - rb.fade / 0.3;
        g.lineStyle(2.5, 0xffd66a, 1 - k).strokeCircle(p.x, p.y, B.outerR * (1 + k * 0.9));
      }
    }
    for (const r of this.ripples) {
      if (r.age < 0) continue;
      const k = r.age / (r.life ?? 0.6);
      const e = 1 - Math.pow(1 - k, 3); // ease-out so shockwaves snap outward
      g.lineStyle(r.width ?? 1.2, r.color, 1 - k).strokeCircle(r.x + (x - this.barX), r.y, 3 + e * r.max);
    }
    for (const d of this.drops) {
      const sz = d.size ?? 1.5;
      g.fillStyle(d.color ?? 0x9fe6ff, 1 - d.age / 0.6).fillRect(d.x + (x - this.barX) - sz / 2, d.y - sz / 2, sz, sz);
    }
    if (this.flashT > 0) {
      const panelW = MINIGAME.barWidth + 40;
      g.fillStyle(0xfff6d8, (this.flashT / 0.18) * 0.55).fillRoundedRect(0, 0, panelW, 68, 12);
    }
  }

  /** Shake in px: grows with tier, progress toward the surface, and sea conditions; the rod calms it. */
  private shakeAmount(): number {
    return this.def.shake * this.rod.chaosMult * this.seaChaos * Math.pow(this.progress, 1.5);
  }

  /** Where the green zone really is this frame, including turbulence jitter. */
  private zoneCenter(): number {
    const bw = MINIGAME.barWidth;
    return Phaser.Math.Clamp(this.zoneX + this.zoneJitter, this.zoneW / 2, bw - this.zoneW / 2);
  }

  private draw(): void {
    const g = this.g;
    const bw = MINIGAME.barWidth;
    const shakeAmt = this.shakeAmount() * MINIGAME.visualShake;
    const sx = shakeAmt > 0 ? Math.round(Phaser.Math.FloatBetween(-shakeAmt, shakeAmt)) : 0;
    const sy = shakeAmt > 0 ? Math.round(Phaser.Math.FloatBetween(-shakeAmt, shakeAmt) * 0.6) : 0;
    const x = this.barX + sx;
    const y = this.barY + sy;
    g.clear();
    // Bar track: a deep-water channel set into the dark glass.
    g.fillStyle(0x04101c, 0.7).fillRoundedRect(x - 1, y - 1, bw + 2, 12, 4);
    g.lineStyle(0.5, 0x5f93b8, 0.5).strokeRoundedRect(x - 1, y - 1, bw + 2, 12, 4);
    g.fillStyle(0x1d5f8a, 0.45).fillRect(x + 3, y + 7, bw - 6, 3);
    // Green zone (glows gold while a tug burst runs)
    const zl = this.zoneCenter() - this.zoneW / 2;
    const zw = this.zoneW;
    if (this.burst > 0) g.fillStyle(0xffcd5a, 0.35 * (this.burst / MINIGAME.bubble.burstTime)).fillRoundedRect(x + zl - 2, y - 2, zw + 4, 14, 5);
    const zc = this.phase === 'dive' ? (this.inZone ? 0xff5a4a : 0xc8343a) : this.phase === 'tired' ? (this.inZone ? 0x7af0b8 : 0x3ed08e) : this.inZone ? 0x5ee89a : 0x2fbf80;
    g.fillStyle(zc).fillRoundedRect(x + zl, y, zw, 10, 3);
    g.fillStyle(0xffffff, this.inZone ? 0.5 : 0.3).fillRoundedRect(x + zl + 1, y + 0.5, zw - 2, 3.5, { tl: 2.5, tr: 2.5, bl: 0, br: 0 });
    this.drawTether(x, y);
    // Needle: a white glass capsule with a navy rim.
    const nx = Math.round(x + this.needle.x);
    g.fillStyle(GLASS.shadow, 0.35).fillRoundedRect(nx - 2, y - 3, 5, 18, 2.5);
    g.fillStyle(this.inZone ? GLASS.white : 0xffe0dc).fillRoundedRect(nx - 2.5, y - 4, 5, 18, 2.5);
    g.lineStyle(1, this.inZone ? GLASS.navy : GLASS.red, 1).strokeRoundedRect(nx - 2.5, y - 4, 5, 18, 2.5);
    // Line tension
    const t = this.tension / this.tensionMax;
    const tw = 120;
    darkMeter(g, this.barX, 33, tw, 6, t, t > 0.5 ? 0x2fbf80 : t > 0.25 ? GLASS.gold : GLASS.coral);
    // Reel progress
    const pw = 110;
    const px = this.barX + bw - pw;
    darkMeter(g, px, 33, pw, 6, this.progress, this.burst > 0 ? 0xffcd5a : GLASS.tealHi);
    if (this.phase === 'dive') {
      this.status.setText(this.inZone ? 'Straining!' : 'Letting it run').setTint(this.inZone ? GLASS.rose : GLASS.amber);
    } else {
      this.status.setText(this.burst > 0 ? `Tug ×${this.burstMult}` : this.inZone ? 'Reeling' : 'Slipping!');
      this.status.setTint(this.burst > 0 ? GLASS.amber : this.inZone ? GLASS.mint : GLASS.rose);
    }
    this.drawBubble(x);
    this.drawLegend();
    const words = this.hintWords();
    if (this.hint.text !== words) this.hint.setText(words);
  }

  /** UI Scale: resize the panel around its bottom-center anchor. */
  layout(s: number): void {
    const panelW = MINIGAME.barWidth + 40;
    this.root.setScale(s).setPosition(Math.round(GAME_WIDTH / 2 - (panelW * s) / 2), Math.round(GAME_HEIGHT - 8 - 68 * s));
  }

  destroy(): void { this.root.destroy(); }
}

/** A progress bar in a recessed dark-glass well. frac 0..1. */
function darkMeter(g: Phaser.GameObjects.Graphics, x: number, y: number, w: number, h: number, frac: number, color: number): void {
  const r = h / 2;
  g.fillStyle(0x04101c, 0.6).fillRoundedRect(x, y, w, h, r);
  g.lineStyle(0.5, 0x5f93b8, 0.45).strokeRoundedRect(x, y, w, h, r);
  const fw = Math.max(0, Math.min(1, frac)) * w;
  if (fw <= 0) return;
  const rr = Math.min(r, fw / 2);
  g.fillStyle(color).fillRoundedRect(x, y, Math.max(fw, 1), h, rr);
  g.fillStyle(0xffffff, 0.3).fillRoundedRect(x + 0.5, y + 0.5, Math.max(0, fw - 1), Math.max(0.5, h * 0.4), { tl: rr, tr: rr, bl: 0, br: 0 });
}
