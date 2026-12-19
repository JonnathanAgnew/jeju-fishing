// Daily Sea Conditions: one is rolled each morning and shown on the briefing.
import type { FishTier } from './fishData';

export interface SeaCondition {
  id: string;
  name: string;
  blurb: string;
  weight: number; // roll weight
  chaosMult: number; // catch minigame zone speed + shake
  swimMult: number; // idle fish swim speed
  hookDrift: number; // px/s sideways current pushing the hook (0 = none)
  extraFish: Partial<Record<FishTier, number>>; // extra fish per band
  extraSpecies?: string; // v0.3: the extra fish are this species (else rolled like any other)
  visibility: number; // 1 = normal; higher = lighter deep silhouettes + wider aim highlight
  color: number; // briefing accent
}

export const SEA_CONDITIONS: SeaCondition[] = [
  {
    id: 'calm', name: 'Calm Seas', blurb: 'Glassy water. Fish fight a little softer.',
    weight: 30, chaosMult: 0.85, swimMult: 0.85, hookDrift: 0, extraFish: {}, visibility: 1, color: 0x7fdc6a,
  },
  {
    id: 'current', name: 'Strong Current', blurb: 'Fish dart faster and the hook drifts.',
    weight: 25, chaosMult: 1.12, swimMult: 1.4, hookDrift: 16, extraFish: {}, visibility: 1, color: 0xff6b57,
  },
  {
    id: 'tuna', name: 'Tuna Run', blurb: 'Bluefin are schooling in the abyss.',
    weight: 20, chaosMult: 1, swimMult: 1, hookDrift: 0, extraFish: { 5: 3 }, extraSpecies: 'bluefin-tuna', visibility: 1, color: 0xf5d94a,
  },
  {
    id: 'clear', name: 'Clear Waters', blurb: 'You can see deep silhouettes from afar.',
    weight: 25, chaosMult: 1, swimMult: 1, hookDrift: 0, extraFish: {}, visibility: 1.8, color: 0x3fc6c0,
  },
];

export function seaById(id: string): SeaCondition {
  return SEA_CONDITIONS.find((c) => c.id === id) ?? SEA_CONDITIONS[0];
}
