// Skill-based catch: keep the needle in the green zone while reeling the fish up.
// Higher tiers ramp speed, erratic darts and bar shake as progress nears the surface.
// v0.4: "Tug Bubbles" now and then ride the green zone: pop one (Space / click) as its shrinking ring
// crosses the outer ring, middle ring or core for a 2× / 2.5× / 3× reel burst. Ignoring or missing
// one has no cost; it just fades. The panel is dark Liquid Glass to match the HTML HUD.
import Phaser from 'phaser';
import { MINIGAME, fightStats, speciesById, type FightStats, type FishTier } from '../config/fishData';
import { GAME_HEIGHT, GAME_WIDTH, GLASS } from '../config/gameConfig';
import type { RodDef } from '../config/upgradeData';
import { glassPanel, glassPill, text } from '../ui/widgets';
import { audio } from './AudioManager';

export type TugGrade = 'good' | 'great' | 'perfect';

interface TugBubble { offset: number; age: number; done: null | 'popped' | 'missed'; fade: number; grade: TugGrade | null; }
interface Ripple { x: number; age: number; color: number; max: number; }
interface Drop { x: number; y: number; vx: number; vy: number; age: number; }

/** pointerX: screen X of the mouse when it is steering (null while the keyboard has control). */
export interface CatchInput { left: boolean; right: boolean; pointerX: number | null; }

export class CatchMinigame {
  progress = MINIGAME.startProgress;
  tension: number;
  readonly tensionMax: number;
  result: 'playing' | 'caught' | 'snapped' = 'playing';

  private readonly def: FightStats;
  readonly tier: FishTier;
  private readonly zoneW: number;
  private needleX: number;
  private needleV = 0;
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
  /** Popped bubbles this fight, by grade (read by the scene for juice / stats). */
  readonly pops: Record<TugGrade, number> = { good: 0, great: 0, perfect: 0 };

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
    this.needleX = bw / 2;
    this.zoneX = bw / 2;
    this.zoneTarget = bw / 2;
    this.tensionMax = rod.tensionMult;
    this.tension = this.tensionMax;
    this.bubbleIn = Phaser.Math.FloatBetween(...MINIGAME.bubble.firstDelay);

    const panelW = bw + 40;
    this.root = scene.add.container(Math.round((GAME_WIDTH - panelW) / 2), 194).setScrollFactor(0).setDepth(50);
    this.barX = 20;
    const bg = scene.add.graphics();
    glassPanel(bg, 0, 0, panelW, 68, { radius: 12, tone: 'night' });
    this.g = scene.add.graphics();
    this.fx = scene.add.graphics();
    const name = text(scene, 10, 4, sp.name, { color: GLASS.ink, bold: true });
    const chipX = 10 + name.width + 6;
    glassPill(bg, chipX, 4, 34, 11, { tone: 'deep', shadow: false });
    const chip = text(scene, chipX + 17, 9.5, `Tier ${sp.tier}`, { color: GLASS.white, origin: [0.5, 0.5], shadow: false });
    this.status = text(scene, panelW - 10, 4, '', { origin: [1, 0], bold: true, shadow: false });
    const hint = text(scene, panelW / 2, 59, 'Mouse or A/D to stay in the green · Space / click pops tug bubbles', { color: GLASS.inkSoft, origin: [0.5, 0.5], shadow: false });
    const lineLbl = text(scene, this.barX, 41, 'Line strength', { color: GLASS.inkSoft, shadow: false });
    const reelLbl = text(scene, this.barX + bw, 41, 'Reeled to surface', { color: GLASS.inkSoft, origin: [1, 0], shadow: false });
    this.callout = text(scene, panelW / 2, 4, '', { origin: [0.5, 0], bold: true, shadow: false }).setAlpha(0);
    this.root.add([bg, this.g, this.fx, name, chip, this.status, hint, lineLbl, reelLbl, this.callout]);
  }

  /** chaos multiplier: ramps from 1 at the bite to rampMult at the surface, calmed by the rod. */
  private chaos(): number {
    return this.rod.chaosMult * this.seaChaos * Phaser.Math.Linear(1, this.def.rampMult, Math.pow(this.progress, 1.3));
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
    const speed = this.def.zoneSpeed * chaos;
    const diff = this.zoneTarget - this.zoneX;
    this.zoneX += Math.sign(diff) * Math.min(Math.abs(diff), speed * dt);
    if (this.tier >= 3) this.zoneX += Math.sin(this.time * (6 + this.tier * 2)) * (chaos - 1) * 18 * dt;
    this.zoneX = Phaser.Math.Clamp(this.zoneX, this.zoneW / 2, bw - this.zoneW / 2);

    // Real bar shake: as a high-tier fish nears the surface, turbulence kicks the needle around and
    // jolts the green zone. Both feed the in-zone test, so it changes the fight, not just the look.
    const shake = this.shakeAmount();
    this.turbIn -= dt;
    if (this.turbIn <= 0) {
      this.turbIn = MINIGAME.shakeRetarget * Phaser.Math.FloatBetween(0.5, 1.5);
      this.turbDir = Phaser.Math.FloatBetween(-1, 1);
      this.zoneJitterTarget = Phaser.Math.FloatBetween(-1, 1) * shake * MINIGAME.shakeZoneJitter;
    }
    this.zoneJitter = Phaser.Math.Linear(this.zoneJitter, this.zoneJitterTarget, Math.min(1, dt * 25));

    // Needle physics.
    let accel = this.turbDir * shake * MINIGAME.shakeNeedleKick;
    const keys = input.left !== input.right;
    if (input.left) accel -= MINIGAME.needleAccel;
    if (input.right) accel += MINIGAME.needleAccel;
    if (!keys && input.pointerX !== null) {
      // Mouse steering: aim for a velocity that brings the needle to the cursor, then accelerate toward
      // that velocity with a capped force. Smooth inertia, no teleporting, and the same top speed as keys.
      const local = (input.pointerX - this.root.x) / this.root.scaleX - this.barX;
      const want = Phaser.Math.Clamp((local - this.needleX) * MINIGAME.pointerGain, -MINIGAME.pointerMaxSpeed, MINIGAME.pointerMaxSpeed);
      accel += Phaser.Math.Clamp((want - this.needleV) / Math.max(dt, 1e-3), -MINIGAME.pointerAccel, MINIGAME.pointerAccel);
      this.needleV += accel * dt;
    } else {
      this.needleV += accel * dt;
      this.needleV -= this.needleV * Math.min(1, MINIGAME.needleDamping * dt);
    }
    this.needleV = Phaser.Math.Clamp(this.needleV, -MINIGAME.needleMaxSpeed, MINIGAME.needleMaxSpeed);
    this.needleX += this.needleV * dt;
    if (this.needleX < 0 || this.needleX > bw) { this.needleX = Phaser.Math.Clamp(this.needleX, 0, bw); this.needleV = 0; }

    this.inZone = Math.abs(this.needleX - this.zoneCenter()) <= this.zoneW / 2;
    const bursting = this.burst > 0;
    if (bursting) this.burst = Math.max(0, this.burst - dt);
    if (this.inZone) {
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
    if (this.tension <= 0) { this.tension = 0; this.result = 'snapped'; }
    else if (this.progress >= 1) { this.progress = 1; this.result = 'caught'; }
    this.draw();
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
      if (this.bubbleIn <= 0 && this.heldZone >= B.inZoneFor && this.progress < 0.92) {
        // It rides the green zone, a little off-centre so it doesn't hide the needle.
        const off = Phaser.Math.FloatBetween(-0.22, 0.22) * this.zoneW;
        this.bubble = { offset: off, age: 0, done: null, fade: 0, grade: null };
        this.bubbleIn = Phaser.Math.FloatBetween(...B.gap);
        audio.tugBubble();
      }
    }
    for (const r of this.ripples) r.age += dt;
    this.ripples = this.ripples.filter((r) => r.age < 0.6);
    for (const d of this.drops) { d.age += dt; d.x += d.vx * dt; d.y += d.vy * dt; d.vy += 220 * dt; }
    this.drops = this.drops.filter((d) => d.age < 0.55);
    if (this.calloutT > 0) {
      this.calloutT -= dt;
      this.callout.setAlpha(Math.min(1, this.calloutT / 0.25)).setY(4 - (0.9 - Math.max(0, this.calloutT)) * 4);
    }
  }

  /** Current radius of the shrinking ring, or -1 if no live bubble. */
  private ringR(): number {
    const b = this.bubble;
    if (!b || b.done) return -1;
    return MINIGAME.bubble.startR * (1 - b.age / MINIGAME.bubble.shrinkTime);
  }

  /**
   * Space / click during a fight. Pops a live bubble: the ring's radius picks Good / Great / Perfect.
   * Too early (ring still outside the outer ring) just bursts it with no bonus and no penalty.
   * Returns the grade, or null when nothing was popped.
   */
  pop(): TugGrade | null {
    const B = MINIGAME.bubble;
    const b = this.bubble;
    const r = this.ringR();
    if (!b || r < 0 || this.result !== 'playing') return null;
    const bx = this.barX + this.zoneCenter() + b.offset;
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
    const y = this.barY + 5;
    if (grade === 'good') {
      for (let i = 0; i < 10; i++) this.drops.push({ x: bx, y, vx: Phaser.Math.FloatBetween(-50, 50), vy: Phaser.Math.FloatBetween(-110, -40), age: 0 });
      this.ripples.push({ x: bx, age: 0, color: 0x9fe6ff, max: 14 });
      this.say(`Good! ${B.mult.good}× tug`, 0x9fe6ff);
    } else if (grade === 'great') {
      this.ripples.push({ x: bx, age: 0, color: 0xffcd5a, max: 18 }, { x: bx, age: -0.12, color: 0xffe3a2, max: 22 });
      for (let i = 0; i < 6; i++) this.drops.push({ x: bx, y, vx: Phaser.Math.FloatBetween(-40, 40), vy: Phaser.Math.FloatBetween(-90, -30), age: 0 });
      this.say(`Great! ${B.mult.great}× tug`, GLASS.amber);
    } else {
      this.ripples.push({ x: bx, age: 0, color: 0xffffff, max: 16 }, { x: bx, age: -0.08, color: 0xffcd5a, max: 24 }, { x: bx, age: -0.16, color: 0x5ee8a6, max: 30 });
      this.say(`Perfect! ${B.mult.perfect}× tug`, GLASS.mint);
      this.scene.cameras.main.shake(110, 0.0035);
    }
    audio.tugPop(grade);
    return grade;
  }

  private say(msg: string, color: number, secs = 0.9): void {
    this.callout.setText(msg).setTint(color).setAlpha(1).setY(4);
    this.calloutT = secs;
  }

  private drawBubble(x: number, y: number): void {
    const B = MINIGAME.bubble;
    const g = this.fx;
    g.clear();
    const b = this.bubble;
    const cy = y + 5;
    if (b) {
      const bx = x + this.zoneCenter() + b.offset;
      const a = b.done ? Math.max(0, b.fade / 0.35) : Math.min(1, b.age / 0.15);
      const pulse = 1 + Math.sin(this.time * 18) * 0.08;
      if (!b.done || b.done === 'missed') {
        // Target: outer ring (Good), middle ring (Great), golden core (Perfect).
        g.fillStyle(0x0e1c2e, 0.35 * a).fillCircle(bx, cy, B.outerR + 1);
        g.lineStyle(1, 0x9fe6ff, 0.9 * a).strokeCircle(bx, cy, B.outerR);
        g.lineStyle(1, 0xffcd5a, 0.95 * a).strokeCircle(bx, cy, B.middleR);
        g.fillStyle(0xfff3c4, a).fillCircle(bx, cy, B.coreR * pulse);
        g.fillStyle(0xffffff, 0.8 * a).fillCircle(bx - 0.6, cy - 0.6, 0.7);
        const r = this.ringR();
        if (r > 0) {
          const near = r <= B.coreR ? 0x5ee8a6 : r <= B.middleR ? 0xffcd5a : r <= B.outerR ? 0x9fe6ff : 0xffffff;
          g.lineStyle(1.5, near, a).strokeCircle(bx, cy, r);
        }
      } else {
        // Popped: the bubble bursts outward.
        const k = 1 - b.fade / 0.3;
        g.lineStyle(1, 0xffffff, 1 - k).strokeCircle(bx, cy, B.outerR * (1 + k * 0.6));
      }
    } else g.clear();
    for (const r of this.ripples) {
      if (r.age < 0) continue;
      const k = r.age / 0.6;
      g.lineStyle(1.2, r.color, 1 - k).strokeCircle(r.x + (x - this.barX), cy, 3 + k * r.max);
    }
    for (const d of this.drops) g.fillStyle(0x9fe6ff, 1 - d.age / 0.55).fillRect(d.x + (x - this.barX) - 0.5, d.y - 0.5, 1.5, 1.5);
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
    g.fillStyle(this.inZone ? 0x5ee89a : 0x2fbf80).fillRoundedRect(x + zl, y, zw, 10, 3);
    g.fillStyle(0xffffff, this.inZone ? 0.5 : 0.3).fillRoundedRect(x + zl + 1, y + 0.5, zw - 2, 3.5, { tl: 2.5, tr: 2.5, bl: 0, br: 0 });
    // Needle: a white glass capsule with a navy rim.
    const nx = Math.round(x + this.needleX);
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
    this.status.setText(this.burst > 0 ? `Tug ×${this.burstMult}` : this.inZone ? 'Reeling' : 'Slipping!');
    this.status.setTint(this.burst > 0 ? GLASS.amber : this.inZone ? GLASS.mint : GLASS.rose);
    this.drawBubble(x, y);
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
