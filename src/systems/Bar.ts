// The Full Bar's rules: what a guest orders, pouring to the line, mixing, the garnish and the tip. Nothing here draws
// and time only passes while something is being poured or mixed. Numbers live in config/barData.ts.
import {
  DRINKS, DRINK_TIP, FULL_BAR, MIX_TIME, POUR, type BarGarnish, type DrinkDef, type DrinkId, type DrinkPart, type MixMethod,
} from '../config/barData';

export interface DrinkOrder { id: DrinkId; zeroProof: boolean; }

export const drinkById = (id: DrinkId): DrinkDef => DRINKS.find((d) => d.id === id)!;
export const drinkName = (o: DrinkOrder): string => `${o.zeroProof ? 'Zero-proof ' : ''}${drinkById(o.id).name}`;

/** What goes in the glass, in order. */
export function drinkParts(o: DrinkOrder): DrinkPart[] {
  const d = drinkById(o.id);
  return d.parts.map((p, i) => (i === 0 && o.zeroProof ? { ...p, ...d.zeroProof } : p));
}

/** A guest's drink, or null when they only want sushi. */
export function rollDrink(rng: () => number): DrinkOrder | null {
  if (rng() >= FULL_BAR.orderShare) return null;
  return { id: DRINKS[Math.min(DRINKS.length - 1, Math.floor(rng() * DRINKS.length))].id, zeroProof: rng() < FULL_BAR.zeroProofShare };
}

/** 0-1 for a pour that stopped `off` of a glass away from its line, either side. */
export function pourScore(off: number): number {
  const d = Math.abs(off);
  // Levels are sums of small steps, so a pour right at the edge gets a hair of slack.
  if (d <= POUR.full + 1e-9) return 1;
  return Math.max(0, Math.min(1, (POUR.none - d) / (POUR.none - POUR.full)));
}

export const drinkTip = (score: number): number => Math.round(DRINK_TIP.min + (DRINK_TIP.max - DRINK_TIP.min) * Math.max(0, Math.min(1, score)));

export type DrinkStep = 'pour' | 'mix' | 'garnish' | 'done';

/** One drink being made. */
export class DrinkMix {
  readonly parts: DrinkPart[];
  readonly def: DrinkDef;
  /** Score of each finished pour. */
  readonly scores: number[] = [];
  /** How full the glass is, 0-1. A finished pour settles on its line, so a slip never spoils the next one. */
  level = 0;
  pouring = false;
  /** Shaking or stirring so far, 0-1. */
  mixed = 0;
  mixing = false;
  garnished = false;

  constructor(readonly order: DrinkOrder) { this.def = drinkById(order.id); this.parts = drinkParts(order); }

  get step(): DrinkStep {
    if (this.scores.length < this.parts.length) return 'pour';
    if (this.mixed < 1) return 'mix';
    return this.garnished ? 'done' : 'garnish';
  }
  get done(): boolean { return this.step === 'done'; }
  /** The part being poured, or null once they're all in. */
  get part(): DrinkPart | null { return this.parts[this.scores.length] ?? null; }
  /** Average of the pours, 0-1. */
  get score(): number { return this.scores.length ? this.scores.reduce((a, b) => a + b, 0) / this.scores.length : 0; }
  get tip(): number { return drinkTip(this.score); }

  /** Start or carry on pouring the current part. */
  pour(): boolean { return (this.pouring = this.step === 'pour'); }

  /** Let go. The pour is scored, or stays open when it is still too short to earn anything. Returns its score, or null. */
  stop(): number | null {
    if (!this.pouring) return null;
    this.pouring = false;
    const { line } = this.part!;
    if (this.level < line - POUR.none) return null;
    const score = pourScore(this.level - line);
    this.scores.push(score);
    this.level = line;
    return score;
  }

  /** Start shaking or stirring. False for the wrong one, which costs nothing. */
  mix(method: MixMethod): boolean {
    if (this.step !== 'mix' || this.mixing || method !== this.def.method) return false;
    return (this.mixing = true);
  }

  /** Add the garnish. False for the wrong one, which goes back in its tray. */
  garnish(g: BarGarnish): boolean {
    if (this.step !== 'garnish' || g !== this.def.garnish) return false;
    return (this.garnished = true);
  }

  /** Returns a pour's score when the glass brimmed over and stopped it. */
  update(dt: number): number | null {
    if (this.mixing) {
      this.mixed = Math.min(1, this.mixed + dt / MIX_TIME);
      if (this.mixed >= 1) this.mixing = false;
    }
    if (!this.pouring) return null;
    this.level = Math.min(1, this.level + POUR.rate * dt);
    return this.level >= 1 ? this.stop() : null;
  }
}

