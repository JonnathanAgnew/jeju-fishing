// Weather over the fishing scene: a darker or paler sky, rain, fog banks, a rolling swell and sun rays.
// Pure decoration on top of the coast in 2D Lite and the 3D sea alike, never interactive. The scene says which
// event and how strong (0-1); the rules are in systems/Weather.ts.
import Phaser from 'phaser';
import { OCEAN } from '../../config/fishData';
import { GAME_HEIGHT, GAME_WIDTH } from '../../config/gameConfig';
import type { WeatherId } from '../../config/weatherData';

const SY = OCEAN.surfaceY;
const RAIN = 120;
const BANKS = 7;

/** Sky wash over the coast, per event: color and full strength. */
const SKY: Record<WeatherId, [number, number]> = {
  squall: [0x1e2a3e, 0.55],
  fog: [0xdfe8ec, 0.6],
  swell: [0x2f5f80, 0.2],
  sunbreak: [0xfff0c0, 0.16],
};

/** A fixed scatter so the rain and fog look the same every visit. */
function scatter(seed: number): () => number {
  let s = seed >>> 0;
  return () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
}

export class WeatherFx {
  private readonly sky: Phaser.GameObjects.Graphics;
  private readonly water: Phaser.GameObjects.Graphics;
  private readonly fog: Phaser.GameObjects.Graphics;
  private readonly rain: Phaser.GameObjects.Graphics;
  private readonly rays: Phaser.GameObjects.Graphics;
  private readonly drops: { x: number; y: number; v: number }[] = [];
  private readonly banks: { x: number; y: number; w: number; h: number; v: number }[] = [];
  private t = 0;
  private still = false;

  constructor(scene: Phaser.Scene) {
    // Over the coast and the 3D set (both under 9), under the fish (10) and the boats (20); rain falls in front.
    this.sky = scene.add.graphics().setDepth(8);
    this.rays = scene.add.graphics().setDepth(8.5).setBlendMode(Phaser.BlendModes.ADD);
    this.water = scene.add.graphics().setDepth(9).setScrollFactor(0);
    this.fog = scene.add.graphics().setDepth(9.5).setScrollFactor(0);
    this.rain = scene.add.graphics().setDepth(26).setScrollFactor(0);
    const r = scatter(7);
    for (let i = 0; i < RAIN; i++) this.drops.push({ x: r() * GAME_WIDTH, y: r() * GAME_HEIGHT, v: 0.8 + r() * 0.4 });
    for (let i = 0; i < BANKS; i++) this.banks.push({ x: r() * GAME_WIDTH, y: 20 + (i / BANKS) * (GAME_HEIGHT - 30), w: 120 + r() * 140, h: 18 + r() * 22, v: 4 + r() * 6 });
  }

  /** Draw `id` at strength k (0 hides everything). */
  update(dt: number, id: WeatherId | null, k: number, reducedMotion = false): void {
    this.still = reducedMotion;
    if (!reducedMotion) this.t += dt;
    for (const g of [this.sky, this.water, this.fog, this.rain, this.rays]) g.clear();
    if (!id || k <= 0.001) return;
    const [col, a] = SKY[id];
    this.sky.fillStyle(col, a * k).fillRect(0, 0, GAME_WIDTH, SY + 1);
    if (id === 'squall') this.drawSquall(dt, k);
    else if (id === 'fog') this.drawFog(dt, k);
    else if (id === 'swell') this.drawSwell(k);
    else this.drawSun(k);
  }

  private drawSquall(dt: number, k: number): void {
    this.water.fillStyle(0x0a1424, 0.2 * k).fillRect(0, 0, GAME_WIDTH, GAME_HEIGHT);
    const shown = Math.round(RAIN * k);
    for (let i = 0; i < shown; i++) {
      const d = this.drops[i];
      if (!this.still) {
        d.x -= 70 * d.v * dt; d.y += 300 * d.v * dt;
        if (d.y > GAME_HEIGHT) { d.y -= GAME_HEIGHT + 8; d.x += 30; }
        if (d.x < -4) d.x += GAME_WIDTH + 8;
      }
      const x = Math.round(d.x), y = Math.round(d.y);
      this.rain.lineStyle(1, 0xc6dcf2, (0.35 + 0.25 * d.v) * k).lineBetween(x, y, x - 2, y + 7);
    }
  }

  private drawFog(dt: number, k: number): void {
    this.fog.fillStyle(0xd8e4ea, 0.16 * k).fillRect(0, 0, GAME_WIDTH, GAME_HEIGHT);
    for (const b of this.banks) {
      if (!this.still) b.x += b.v * dt;
      if (b.x - b.w / 2 > GAME_WIDTH) b.x = -b.w / 2;
      this.fog.fillStyle(0xe8f0f2, 0.12 * k).fillEllipse(Math.round(b.x), Math.round(b.y), b.w, b.h);
      this.fog.fillStyle(0xf2f6f8, 0.08 * k).fillEllipse(Math.round(b.x + b.w * 0.2), Math.round(b.y - b.h * 0.2), b.w * 0.6, b.h * 0.7);
    }
  }

  /** Long, slow crests rolling along the waterline. */
  private drawSwell(k: number): void {
    for (let x = 0; x < GAME_WIDTH; x += 2) {
      const y = SY - 2 + Math.sin(x * 0.02 - this.t * 1.4) * 3 * k;
      this.sky.fillStyle(0xeaf8ff, 0.5 * k).fillRect(x, Math.round(y), 2, 1);
    }
  }

  private drawSun(k: number): void {
    const pulse = 0.85 + 0.15 * Math.sin(this.t * 0.8);
    for (let i = 0; i < 5; i++) {
      const x = 40 + i * 70 + Math.sin(this.t * 0.3 + i) * 6;
      this.rays.fillStyle(0xffe7a0, 0.12 * k * pulse).fillTriangle(x, 0, x + 26, 0, x + 70, SY + 40);
    }
  }

  destroy(): void { for (const g of [this.sky, this.water, this.fog, this.rain, this.rays]) g.destroy(); }
}
