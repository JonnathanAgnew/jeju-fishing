// Skill-based catch: keep the needle in the green zone while reeling the fish up.
// Higher tiers ramp speed, erratic darts and bar shake as progress nears the surface.
import Phaser from 'phaser';
import { MINIGAME, fightStats, speciesById, type FightStats, type FishTier } from '../config/fishData';
import { GAME_HEIGHT, GAME_WIDTH, GLASS } from '../config/gameConfig';
import type { RodDef } from '../config/upgradeData';
import { meterBar } from '../ui/gearPreview';
import { glassPanel, glassPill, text } from '../ui/widgets';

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

  private readonly root: Phaser.GameObjects.Container;
  private readonly g: Phaser.GameObjects.Graphics;
  private readonly status: Phaser.GameObjects.Text;
  private readonly barX: number;
  private readonly barY = 18;

  constructor(scene: Phaser.Scene, readonly species: string, private rod: RodDef, private seaChaos = 1) {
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

    const panelW = bw + 40;
    this.root = scene.add.container(Math.round((GAME_WIDTH - panelW) / 2), 194).setScrollFactor(0).setDepth(50);
    this.barX = 20;
    const bg = scene.add.graphics();
    glassPanel(bg, 0, 0, panelW, 68, { radius: 12 });
    this.g = scene.add.graphics();
    const name = text(scene, 10, 4, sp.name, { color: GLASS.navy, bold: true });
    const chipX = 10 + name.width + 6;
    glassPill(bg, chipX, 4, 34, 11, { tone: 'deep', shadow: false });
    const chip = text(scene, chipX + 17, 9.5, `Tier ${sp.tier}`, { color: GLASS.white, origin: [0.5, 0.5], shadow: false });
    this.status = text(scene, panelW - 10, 4, '', { origin: [1, 0], bold: true });
    const hint = text(scene, panelW / 2, 59, 'Move the mouse or hold A/D to stay in the green', { color: GLASS.navySoft, origin: [0.5, 0.5] });
    const lineLbl = text(scene, this.barX, 41, 'Line strength', { color: GLASS.navySoft });
    const reelLbl = text(scene, this.barX + bw, 41, 'Reeled to surface', { color: GLASS.navySoft, origin: [1, 0] });
    this.root.add([bg, this.g, name, chip, this.status, hint, lineLbl, reelLbl]);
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
    if (this.inZone) {
      this.progress += this.def.reelRate * this.rod.reelMult * dt;
      this.tension = Math.min(this.tensionMax, this.tension + MINIGAME.tensionRegen * dt);
    } else {
      this.progress = Math.max(0, this.progress - this.def.slipRate * dt);
      this.tension -= this.def.tensionDrain * dt;
    }
    if (this.tension <= 0) { this.tension = 0; this.result = 'snapped'; }
    else if (this.progress >= 1) { this.progress = 1; this.result = 'caught'; }
    this.draw();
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
    // Bar track: a deep-water channel set into the glass.
    g.fillStyle(GLASS.navy, 0.82).fillRoundedRect(x - 1, y - 1, bw + 2, 12, 4);
    g.fillStyle(0x1d5f8a, 0.6).fillRect(x + 3, y + 7, bw - 6, 3);
    // Green zone
    const zl = this.zoneCenter() - this.zoneW / 2;
    const zw = this.zoneW;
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
    meterBar(g, this.barX, 33, tw, 6, t, t > 0.5 ? 0x2fbf80 : t > 0.25 ? GLASS.gold : GLASS.coral);
    // Reel progress
    const pw = 110;
    const px = this.barX + bw - pw;
    meterBar(g, px, 33, pw, 6, this.progress, GLASS.teal);
    this.status.setText(this.inZone ? 'Reeling' : 'Slipping!');
    this.status.setTint(this.inZone ? GLASS.green : GLASS.red);
  }

  /** UI Scale: resize the panel around its bottom-center anchor. */
  layout(s: number): void {
    const panelW = MINIGAME.barWidth + 40;
    this.root.setScale(s).setPosition(Math.round(GAME_WIDTH / 2 - (panelW * s) / 2), Math.round(GAME_HEIGHT - 8 - 68 * s));
  }

  destroy(): void { this.root.destroy(); }
}
