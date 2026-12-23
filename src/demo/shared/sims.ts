// Rules for the showcase's two mini scenes. Rendering-free, so Options A and B play identically.
import { RODS } from '../../config/upgradeData';

export type SceneId = 'harbor' | 'fishing' | 'grill';
export type ModeId = 'a' | 'b' | 'c';

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

// ---------------------------------------------------------------- fishing
export const SEA = { halfW: 190, depth: 640 };

export interface SwimFish {
  id: string; name: string; tier: number; x: number; y: number; baseY: number; vx: number; phase: number;
  lane: number; // -1..1, depth into the screen (3D only)
  r: number; hooked: boolean; away: number;
}
export type FishEvent = { type: 'cast' | 'bite' | 'land' | 'home'; fish?: SwimFish };

const STOCK: [id: string, name: string, tier: number, y: number, count: number, r: number][] = [
  ['jeju-mackerel', 'Jeju Mackerel', 1, 55, 3, 11], ['sardine', 'Sardine', 1, 90, 3, 10],
  ['red-tilefish', 'Red Tilefish', 2, 165, 3, 13], ['flying-fish', 'Flying Fish', 2, 205, 2, 13],
  ['sea-bream', 'Red Sea Bream', 3, 285, 3, 14], ['yellowtail', 'Yellowtail', 3, 335, 2, 15],
  ['grouper', 'Longtooth Grouper', 4, 415, 2, 17], ['giant-hairtail', 'Giant Hairtail', 4, 465, 2, 16],
  ['bluefin-tuna', 'Bluefin Tuna', 5, 530, 1, 18], ['lanternfish', 'Abyss Lanternfish', 5, 592, 1, 22],
];

export class FishingSim {
  hook = { x: 0, y: 0, vx: 0 };
  state: 'idle' | 'sink' | 'reel' = 'idle';
  aim = 0;
  time = 0;
  fish: SwimFish[] = [];
  onHook: SwimFish | null = null;
  caught: Record<string, number> = {};
  total = 0;

  constructor(private emit: (e: FishEvent) => void) {
    let n = 0;
    for (const [id, name, tier, y, count, r] of STOCK) for (let i = 0; i < count; i++, n++) {
      const dir = (n * 7) % 3 ? 1 : -1;
      this.fish.push({ id, name, tier, x: ((n * 97) % 340) - 170, y, baseY: y + ((n * 37) % 34) - 17, vx: dir * (16 + ((n * 13) % 14) + tier * 2), phase: n * 1.7, lane: (((n * 53) % 100) / 50 - 1) * 0.8, r, hooked: false, away: 0 });
    }
  }

  /** Leaving mid-cast: let the fish go and bring the hook home. */
  reset(): void {
    if (this.onHook) { this.onHook.hooked = false; this.onHook = null; }
    this.hook.x = this.hook.y = this.hook.vx = 0; this.state = 'idle';
  }

  update(dt: number, hold: boolean, dir: number, rodLevel: number): void {
    this.time += dt;
    const h = this.hook, rod = RODS[rodLevel - 1];
    if (this.state === 'idle' && hold) { this.state = 'sink'; this.emit({ type: 'cast' }); }
    if (this.state !== 'idle') {
      if (dir) this.aim = clamp(h.x + dir * 60, -SEA.halfW, SEA.halfW);
      const want = clamp((this.aim - h.x) * 4, -150, 150);
      h.vx += clamp(want - h.vx, -520 * dt, 520 * dt);
      h.x = clamp(h.x + h.vx * dt, -SEA.halfW, SEA.halfW);
    }
    const speed = 120 + rod.dropSpeed * 0.7;
    if (this.onHook) {
      this.state = 'reel';
      const f = this.onHook;
      const fight = 1 - Math.max(0, Math.sin(this.time * 3 + f.phase)) * 0.12 * f.tier;
      h.y -= dt * (hold ? 200 : 125) * rod.reelMult * fight;
      f.x = h.x; f.y = h.y + 6; // the renderers hang it nose-up from here
    } else if (this.state === 'sink') {
      if (!hold) this.state = 'reel';
      h.y = Math.min(SEA.depth, h.y + speed * dt);
    } else if (this.state === 'reel') {
      if (hold) this.state = 'sink';
      h.y -= speed * 1.15 * dt;
    }
    if (h.y <= 0 && this.state === 'reel') {
      h.y = 0; h.vx = 0;
      const f = this.onHook;
      if (f) {
        this.onHook = null; f.hooked = false; f.away = 3;
        this.caught[f.name] = (this.caught[f.name] ?? 0) + 1; this.total++;
        this.emit({ type: 'land', fish: f });
      } else this.emit({ type: 'home' });
      this.state = 'idle';
    }
    if (this.state === 'idle') h.x += (0 - h.x) * Math.min(1, dt * 6);

    for (const f of this.fish) {
      if (f.hooked) continue;
      if (f.away > 0) { f.away -= dt; if (f.away <= 0) { f.x = f.vx > 0 ? -SEA.halfW - 30 : SEA.halfW + 30; f.y = f.baseY; } continue; }
      const dart = 1 + 0.5 * Math.sin(this.time * 0.8 + f.phase);
      f.x += f.vx * dart * dt;
      f.y = f.baseY + Math.sin(this.time * 1.1 + f.phase) * 6;
      const lim = SEA.halfW - 12;
      if (f.x > lim) f.vx = -Math.abs(f.vx); if (f.x < -lim) f.vx = Math.abs(f.vx);
      if (!this.onHook && this.state !== 'idle' && h.y > 12 && Math.abs(f.x - h.x) < f.r && Math.abs(f.y - h.y) < f.r * 0.7) {
        f.hooked = true; this.onHook = f; this.state = 'reel';
        this.emit({ type: 'bite', fish: f });
      }
    }
  }
}

// ---------------------------------------------------------------- grill
/** Seconds of searing per side: the gold window is GOOD[0]..GOOD[1]. */
export const SEAR = { good: [3.2, 5.2] as const, burnt: 7.5 };
export const FLIP_TIME = 0.55;

export interface Fillet { kind: number; sear: [number, number]; down: 0 | 1; flip: number; flips: number; spice: number[]; age: number; done: number }
export type GrillEvent = { type: 'place' | 'flip' | 'serve' | 'season'; slot: number; good?: boolean; spice?: number; text?: string };

export const searStep = (s: number): number => (s <= 0.3 ? 0 : s < SEAR.good[0] * 0.65 ? 1 : s < SEAR.good[0] ? 2 : s <= SEAR.good[1] ? 3 : s < SEAR.burnt ? 4 : 5);

export class GrillSim {
  slots: (Fillet | null)[] = [null, null, null];
  served = 0;
  last = 0;
  flare = 0; // 1 right after a flip or a new fillet: coals and smoke kick up
  private kind = 0;

  constructor(private emit: (e: GrillEvent) => void) {}

  update(dt: number): void {
    this.flare = Math.max(0, this.flare - dt * 0.9);
    for (const f of this.slots) {
      if (!f) continue;
      f.age += dt;
      if (f.flip > 0) f.flip = Math.max(0, f.flip - dt); else f.sear[f.down] += dt;
    }
  }

  /** 0..1 how hard the grill is sizzling. */
  get heat(): number { return Math.min(1, this.slots.filter((f) => f && f.flip <= 0).length * 0.33 + this.flare * 0.4); }

  tap(slot: number): void {
    const f = this.slots[slot];
    this.last = slot;
    if (!f) {
      this.slots[slot] = { kind: this.kind++ % 3, sear: [0, 0], down: 0, flip: 0, flips: 0, spice: [], age: 0, done: 0 };
      this.flare = 0.7;
      this.emit({ type: 'place', slot });
    } else if (f.flip > 0) return;
    else if (f.flips === 0) {
      const s = f.sear[f.down];
      f.flips = 1; f.down = 1; f.flip = FLIP_TIME;
      this.flare = 1;
      const good = s >= SEAR.good[0] && s <= SEAR.good[1];
      this.emit({ type: 'flip', slot, good, text: good ? 'Golden sear!' : s < SEAR.good[0] ? 'Flipped early' : 'A little charred' });
    } else {
      const ok = f.sear.filter((s) => s >= SEAR.good[0] && s <= SEAR.good[1]).length;
      const burnt = f.sear.some((s) => s >= SEAR.burnt);
      const raw = f.sear.some((s) => s < SEAR.good[0] * 0.65);
      this.slots[slot] = null; this.served++;
      this.emit({ type: 'serve', slot, good: ok === 2, text: burnt ? 'Burnt. The cats will take it.' : ok === 2 ? (f.spice.length ? 'Perfect plate!' : 'Perfect sear!') : raw ? 'Still raw inside' : 'Good plate' });
    }
  }

  /** Shake over the last fillet touched, or the first one on the grill. */
  season(spice: number): boolean {
    const slot = this.slots[this.last] ? this.last : this.slots.findIndex(Boolean);
    const f = this.slots[slot];
    if (!f || f.flip > 0) return false;
    if (!f.spice.includes(spice)) f.spice.push(spice);
    this.last = slot;
    this.emit({ type: 'season', slot, spice });
    return true;
  }

  /** What the ring over a fillet should say: progress of the side that is down. */
  status(slot: number): { frac: number; tone: 'cook' | 'ready' | 'over'; label: string } | null {
    const f = this.slots[slot];
    if (!f || f.flip > 0) return null;
    const s = f.sear[f.down];
    const tone = s < SEAR.good[0] ? 'cook' : s <= SEAR.good[1] ? 'ready' : 'over';
    return { frac: Math.min(1, s / SEAR.good[0]), tone, label: tone === 'cook' ? '' : f.flips === 0 ? 'Flip' : 'Plate' };
  }
}
