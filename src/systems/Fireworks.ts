// The firework show: when each burst goes off, where, and how bright. ui/festival/ draws it. Flashes are kept few and small
// for players sensitive to them, and there are none at all when the device asks for reduced motion.
import { FIREWORKS } from '../config/festivalData';

/** `at` is in seconds on the sky's own clock; x, y and r are world px. */
export interface Burst { at: number; x: number; y: number; r: number; color: number; life: number; flash: boolean; }
export interface SkyArea { x: number; y: number; w: number; h: number; }

export class FireworkSky {
  readonly bursts: Burst[] = [];
  t = 0;

  constructor(private readonly area: SkyArea, readonly calm: boolean, private readonly rng: () => number = Math.random) {}

  /** Send up one show. It waits its turn behind a show still going up. */
  launch(count: number = FIREWORKS.perShow): void {
    const [gapLo, gapHi] = FIREWORKS.gap, [rLo, rHi] = FIREWORKS.radius, { area, rng } = this;
    let at = Math.max(this.t, (this.bursts[this.bursts.length - 1]?.at ?? -Infinity) + gapLo);
    for (let i = 0; i < count; i++) {
      const r = Math.min(rLo + rng() * (rHi - rLo), area.h);
      this.bursts.push({
        at, r, x: area.x + rng() * area.w, y: area.y + rng() * area.h, color: FIREWORKS.colors[Math.floor(rng() * FIREWORKS.colors.length)],
        life: this.calm ? FIREWORKS.calmLife : FIREWORKS.life, flash: !this.calm,
      });
      at += gapLo + rng() * (gapHi - gapLo);
    }
  }

  /** Advance the clock. Returns the bursts that went off this frame. */
  update(dt: number): Burst[] {
    const from = this.t;
    this.t += dt;
    return this.bursts.filter((b) => b.at >= from && b.at < this.t);
  }

  /** The bursts showing now, with how far through each one is, 0-1. */
  get live(): { burst: Burst; k: number }[] {
    return this.bursts.filter((b) => this.t >= b.at && this.t < b.at + b.life).map((burst) => ({ burst, k: (this.t - burst.at) / burst.life }));
  }
}
