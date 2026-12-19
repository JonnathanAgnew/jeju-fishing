// Fish Journal milestones + Rival milestones: every badge, threshold and cash bonus lives here.
import { FISH, FISH_TIERS, type FishTier } from './fishData';
import { RIVALS } from './rivalData';

/** Visual used for a badge: a fish sprite, a medal of a given metal, or a rival sticker. */
export type BadgeMetal = 'bronze' | 'silver' | 'gold' | 'jade';
export type BadgeIcon =
  | { kind: 'fish'; tier: FishTier }
  | { kind: 'medal'; metal: BadgeMetal; tier?: FishTier } // tier: small fish crest on the medal
  | { kind: 'sticker'; rival: number };

export type BadgeGroup = 'discover' | 'species' | 'extra' | 'rival';

export interface BadgeDef {
  id: string;
  group: BadgeGroup;
  title: string; // popup headline, sentence case
  detail: string; // popup / journal caption
  short: string; // fits under a badge on the shelf (~10 chars)
  cash: number;
  icon: BadgeIcon;
}

// ---------- tuning ----------

/** Cash for discovering (first catch of) each species. */
export const DISCOVER_CASH: Record<FishTier, number> = { 1: 15, 2: 30, 3: 50, 4: 80, 5: 120 };

/** Per-species catch thresholds: bronze / silver / gold. */
export const SPECIES_THRESHOLDS = [5, 15, 30] as const;
export const SPECIES_METALS: BadgeMetal[] = ['bronze', 'silver', 'gold'];
export const SPECIES_RANKS = ['Bronze', 'Silver', 'Gold'];

/** Cash per species tier badge, indexed [tier][rank]. Deeper fish pay more. */
export const SPECIES_CASH: Record<FishTier, [number, number, number]> = {
  1: [30, 75, 150],
  2: [50, 120, 250],
  3: [80, 200, 400],
  4: [120, 300, 600],
  5: [160, 400, 800],
};

export const ALL_SPECIES_CASH = 250;
export const TOTAL_CATCH_GOAL = 100;
export const TOTAL_CATCH_CASH = 300;
export const PERFECT_GOALS: [number, number][] = [[5, 100], [25, 400]]; // [plates, cash]
export const BEST_PLATE_GOALS: [number, number][] = [[120, 100], [300, 250]]; // [payout over $, cash]

/** One-time bonus when your star rating passes a rival restaurant. */
export const RIVAL_PASS_CASH = 100;

// ---------- badge ids ----------

export const discoverId = (t: FishTier) => `discover-${t}`;
export const speciesId = (t: FishTier, rank: number) => `species-${t}-${SPECIES_THRESHOLDS[rank]}`;
export const rivalId = (i: number) => `rival-${i}`;

// ---------- definitions ----------

const species: BadgeDef[] = [];
const discover: BadgeDef[] = [];
for (const t of FISH_TIERS) {
  const f = FISH[t];
  discover.push({
    id: discoverId(t), group: 'discover', title: `New species: ${f.name}`,
    detail: `Tier ${t} from the ${f.zone}`,
    short: f.shortName, cash: DISCOVER_CASH[t], icon: { kind: 'fish', tier: t },
  });
  SPECIES_THRESHOLDS.forEach((n, r) => species.push({
    id: speciesId(t, r), group: 'species', title: `${SPECIES_RANKS[r]} ${f.shortName}`,
    detail: `${n} ${f.name} caught`, short: `${SPECIES_RANKS[r]} x${n}`,
    cash: SPECIES_CASH[t][r], icon: { kind: 'medal', metal: SPECIES_METALS[r], tier: t },
  }));
}

export const EXTRA_BADGES: BadgeDef[] = [
  { id: 'all-species', group: 'extra', title: 'Whole sea charted', detail: 'All 5 species discovered', short: 'Full chart', cash: ALL_SPECIES_CASH, icon: { kind: 'medal', metal: 'jade' } },
  { id: `total-${TOTAL_CATCH_GOAL}`, group: 'extra', title: 'Century of fish', detail: `${TOTAL_CATCH_GOAL} fish caught in all`, short: `${TOTAL_CATCH_GOAL} fish`, cash: TOTAL_CATCH_CASH, icon: { kind: 'medal', metal: 'gold' } },
  ...PERFECT_GOALS.map(([n, cash], i): BadgeDef => ({
    id: `perfect-${n}`, group: 'extra', title: i === 0 ? 'Steady tongs' : 'Grill whisperer',
    detail: `${n} perfect plates served`, short: `${n} perfect`, cash, icon: { kind: 'medal', metal: i === 0 ? 'silver' : 'gold' },
  })),
  ...BEST_PLATE_GOALS.map(([n, cash], i): BadgeDef => ({
    id: `plate-${n}`, group: 'extra', title: i === 0 ? 'Big ticket plate' : 'Chef\'s table',
    detail: `One plate paid over $${n}`, short: `$${n} plate`, cash, icon: { kind: 'medal', metal: i === 0 ? 'bronze' : 'gold' },
  })),
];

export const RIVAL_BADGES: BadgeDef[] = RIVALS.map((r, i) => ({
  id: rivalId(i), group: 'rival', title: `Passed ${r.name}`,
  detail: 'Cooler sticker earned', short: r.name, cash: RIVAL_PASS_CASH, icon: { kind: 'sticker', rival: i },
}));

export const DISCOVER_BADGES = discover;
export const SPECIES_BADGES = species;

/** Every journal badge (rivals are tracked separately in state.rivalsPassed). */
export const JOURNAL_BADGES: BadgeDef[] = [...discover, ...species, ...EXTRA_BADGES];

const BY_ID = new Map<string, BadgeDef>([...JOURNAL_BADGES, ...RIVAL_BADGES].map((b) => [b.id, b]));
export const badgeById = (id: string): BadgeDef | undefined => BY_ID.get(id);
