// The crab pot winch, free of Phaser so it can be simulated. One PotHaul per pot: feed it the crank
// input every frame, read tension / height / swell to draw it, and stop when it reports an outcome.
import { CLEAN_BONUS, HAUL, LOOT, LOOT_KINDS, POTS, POT_HAULS, type LootKind, type SpotGrade } from '../config/trapData';

export type Loot = Record<LootKind, number>;
export const noLoot = (): Loot => ({ crab: 0, lobster: 0, shrimp: 0 });
export const lootValue = (l: Loot): number => LOOT_KINDS.reduce((sum, k) => sum + l[k] * LOOT[k].price, 0);

/** What a pot comes up with. Only the ground it soaked on matters, not which pot it is. */
export function rollLoot(spot: SpotGrade = 'good', rng: () => number = Math.random): Loot {
  const rows = POT_HAULS[spot];
  return { ...rows[Math.min(rows.length - 1, Math.floor(rng() * rows.length))] };
}

/** Clean-haul bonus in whole dollars, for a pot whose cranking spent `clean` (0-1) of its time in the sweet band. */
export const cleanBonus = (loot: Loot, clean: number): number => Math.round(lootValue(loot) * CLEAN_BONUS * clean);

export type SwellPhase = 'calm' | 'coming' | 'lift';
export type HaulOutcome = 'hauling' | 'landed' | 'snapped';

export class PotHaul {
  readonly depth: number;
  tension = 0;
  /** Metres above the seabed. */
  height = 0;
  /** Crank speed 0-1. */
  spin = 0;
  /** False while the pot is still bedded in the sand. */
  free = false;
  swell: SwellPhase = 'calm';
  /** Seconds left in the current swell phase. */
  swellLeft: number;
  outcome: HaulOutcome = 'hauling';
  private crankTime = 0;
  private sweetTime = 0;

  constructor(readonly pot: number, private rng: () => number = Math.random) {
    this.depth = POTS[pot].depth;
    this.swellLeft = this.gap() + 0.6;
  }

  private gap(): number { const [a, b] = HAUL.swellGap; return a + (b - a) * this.rng(); }

  get progress(): number { return Math.min(1, this.height / this.depth); }
  get inSweet(): boolean { return this.tension >= HAUL.sweet[0] && this.tension <= HAUL.sweet[1]; }
  /** Share of cranking time spent in the sweet band, 0-1. */
  get clean(): number { return this.crankTime > 0 ? this.sweetTime / this.crankTime : 0; }

  update(dt: number, cranking: boolean): HaulOutcome {
    if (this.outcome !== 'hauling') return this.outcome;
    const def = POTS[this.pot];
    this.spin = cranking ? Math.min(1, this.spin + dt / HAUL.spinUp) : Math.max(0, this.spin - dt / HAUL.spinDown);

    // Swells only run once the pot is off the bottom: the first pull is always a calm one.
    if (this.free) {
      this.swellLeft -= dt;
      if (this.swellLeft <= 0) {
        this.swell = this.swell === 'calm' ? 'coming' : this.swell === 'coming' ? 'lift' : 'calm';
        this.swellLeft = this.swell === 'coming' ? HAUL.swellTelegraph : this.swell === 'lift' ? HAUL.swellActive : this.gap();
      }
    }

    const surge = this.swell === 'lift' ? HAUL.swellRise * def.swell : 1;
    const stretch = this.tension > HAUL.danger ? HAUL.redStretch : 1;
    const gain = HAUL.rise * def.rise * surge * stretch * this.spin;
    const loss = (HAUL.easeRate * this.tension + HAUL.easeBase) * (1 - this.spin);
    this.tension = Math.max(0, this.tension + (gain - loss) * dt);
    if (this.tension >= 1) { this.tension = 1; return (this.outcome = 'snapped'); }

    if (!this.free && this.tension >= HAUL.breakFree) this.free = true;
    if (this.free) {
      const pull = this.inSweet ? HAUL.speedSweet : this.tension > HAUL.sweet[1] ? HAUL.speedHigh : HAUL.speedSlack;
      this.height = Math.max(0, this.height + (pull * this.spin - HAUL.sink * (1 - this.spin)) * dt);
      if (this.spin > 0.2) {
        this.crankTime += dt;
        if (this.inSweet) this.sweetTime += dt;
      }
      if (this.height >= this.depth) return (this.outcome = 'landed');
    }
    return this.outcome;
  }

  /** Clean-haul bonus in whole dollars for this pot's loot. */
  bonus(loot: Loot): number { return cleanBonus(loot, this.clean); }
}
