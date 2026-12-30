// Fish Journal milestones + Rival milestones: every badge, threshold and cash bonus lives here.
import { FISH, LEGENDARIES, SPECIES, type FishTier } from './fishData';
import { RIVALS } from './rivalData';

/** Visual used for a badge: a fish sprite, a medal of a given metal, or a rival sticker. */
export type BadgeMetal = 'bronze' | 'silver' | 'gold' | 'jade';
export type BadgeIcon =
  | { kind: 'fish'; species: string }
  | { kind: 'medal'; metal: BadgeMetal; species?: string }
  | { kind: 'sticker'; rival: number };

export type BadgeGroup = 'discover' | 'species' | 'extra' | 'rival' | 'legend';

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

/** Cash for discovering (first catch of) each species. v0.5: small bounties, so early money comes from catching and cooking. */
export const DISCOVER_CASH: Record<FishTier, number> = { 1: 5, 2: 8, 3: 15, 4: 25, 5: 40 };

/** Per-species catch thresholds: bronze / silver / gold. */
export const SPECIES_THRESHOLDS = [5, 15, 30] as const;
export const SPECIES_METALS: BadgeMetal[] = ['bronze', 'silver', 'gold'];
export const SPECIES_RANKS = ['Bronze', 'Silver', 'Gold'];

/** Cash per species badge, indexed [tier][rank]. Deeper fish pay more. (v0.3: trimmed since there are 16 species now.)
 *  v0.5: Bronze halved (the early windfall); Silver and Gold unchanged so completion still pays. */
export const SPECIES_CASH: Record<FishTier, [number, number, number]> = {
  1: [10, 45, 90],
  2: [15, 75, 150],
  3: [25, 120, 240],
  4: [38, 180, 360],
  5: [50, 240, 480],
};

export const ALL_SPECIES_CASH = 500;
export const TOTAL_CATCH_GOAL = 100;
export const TOTAL_CATCH_CASH = 300;
export const PERFECT_GOALS: [number, number][] = [[10, 40], [30, 150]]; // [plates, cash]
export const BEST_PLATE_GOALS: [number, number][] = [[150, 40], [350, 120]]; // [payout over $, cash]

/** v0.5 Pass 2: one-time bounty for landing each Legendary (and its wax seal in the logbook). */
export const LEGEND_CASH = 75;

/** One-time bonus when your star rating passes a rival restaurant. */
export const RIVAL_PASS_CASH = 25; // v0.5: was 100

// ---------- badge ids ----------

export const discoverId = (species: string) => `discover-${species}`;
export const speciesId = (species: string, rank: number) => `species-${species}-${SPECIES_THRESHOLDS[rank]}`;
export const ALL_SPECIES_ID = `all-species-${SPECIES.length}`;
export const rivalId = (i: number) => `rival-${i}`;
export const legendId = (species: string) => `legend-${species}`;

// ---------- definitions ----------

const species: BadgeDef[] = [];
const discover: BadgeDef[] = [];
for (const f of SPECIES) {
  const t = f.tier;
  discover.push({
    id: discoverId(f.id), group: 'discover', title: `New species: ${f.name}`,
    detail: `Tier ${t} from the ${FISH[t].zone}`,
    short: f.shortName, cash: DISCOVER_CASH[t], icon: { kind: 'fish', species: f.id },
  });
  SPECIES_THRESHOLDS.forEach((n, r) => species.push({
    id: speciesId(f.id, r), group: 'species', title: `${SPECIES_RANKS[r]} ${f.shortName}`,
    detail: `${n} ${f.name} caught`, short: `${SPECIES_RANKS[r]} x${n}`,
    cash: SPECIES_CASH[t][r], icon: { kind: 'medal', metal: SPECIES_METALS[r], species: f.id },
  }));
}

export const EXTRA_BADGES: BadgeDef[] = [
  { id: ALL_SPECIES_ID, group: 'extra', title: 'Whole sea charted', detail: `All ${SPECIES.length} species discovered`, short: 'Full chart', cash: ALL_SPECIES_CASH, icon: { kind: 'medal', metal: 'jade' } },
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

export const LEGEND_BADGES: BadgeDef[] = LEGENDARIES.map((f) => ({
  id: legendId(f.id), group: 'legend', title: `LEGENDARY: ${f.name}`,
  detail: 'Legendary wax seal pressed in the logbook', short: f.shortName, cash: LEGEND_CASH, icon: { kind: 'fish', species: f.id },
}));

export const DISCOVER_BADGES = discover;
export const SPECIES_BADGES = species;

/** Every journal badge (rivals are tracked separately in state.rivalsPassed). */
export const JOURNAL_BADGES: BadgeDef[] = [...discover, ...species, ...EXTRA_BADGES, ...LEGEND_BADGES];

const BY_ID = new Map<string, BadgeDef>([...JOURNAL_BADGES, ...RIVAL_BADGES].map((b) => [b.id, b]));
export const badgeById = (id: string): BadgeDef | undefined => BY_ID.get(id);

// ---------- v0.5 Pass 2: Navigator's Logbook field notes ----------

/** Depth hint shown under an uncaught "???" card. */
export const DEPTH_HINT: Record<FishTier, string> = {
  1: 'Seen near the surface', 2: 'Seen in the sunlit shallows', 3: 'Seen in the mid-water blue',
  4: 'Seen over the deep reef', 5: 'Seen in the dark abyss',
};

/** One line of flavor per species, in the old navigator's hand. */
export const SPECIES_FLAVOR: Record<string, string> = {
  'sardine': 'Silver confetti of the bay. Grill whole with salt and a squeeze of tangerine.',
  'anchovy': 'Small enough to lose in a pocket. The harbor grannies dry them by the thousand.',
  'jeju-mackerel': 'The island\'s honest supper. Blue-backed, oily and always welcome.',
  'croaker': 'Grumbles when landed, truly. Golden scales fetch luck at New Year.',
  'flying-fish': 'Skims the waves at dawn like a thrown stone. Mind your hat.',
  'red-tilefish': 'Jeju\'s okdom, prized at every wedding table. Sweet, flaky flesh.',
  'spanish-mackerel': 'All teeth and hurry. Best fished when the tide turns.',
  'black-rockfish': 'Sits in the basalt cracks and refuses to leave. Stubborn as an old captain.',
  'sea-bream': 'The pink queen of the reef. Blue freckles over a rosy coat.',
  'yellowtail': 'Runs like a rumour. Winter fat makes it a sashimi favourite.',
  'giant-hairtail': 'A silver ribbon that glints under lantern light. Jeju galchi, stewed or grilled.',
  'amberjack': 'Shoulders like a stevedore. Pulls hard, then pulls harder.',
  'grouper': 'Lurks under ledges with a frown. Its jaw could swallow a boot.',
  'bluefin-tuna': 'Torpedo of the abyss. Warm-blooded and tireless.',
  'swordfish': 'Duels with its bill at night. Treat it with respect and a stout rod.',
  'hammerhead': 'Sweeps the sand with its odd head. The haenyeo give it a wide berth.',
  'goliath-grouper': 'Old as the lighthouse, they say. Bulldozes the sea floor and roars when hooked.',
  'giant-bluefin': 'The tuna the old men talk about. Some days it tows boats past Udo.',
  'super-swordfish': 'A crimson flash in the black water. Its bill has split oars in two.',
  'moonlit-filefish': 'Rises with the lanterns, pale as a paper moon. Peel it, then grill it slow.',
  'lantern-squid': 'Carries its own light to the night market. Hold it up and nobody needs a lamp.',
  'sunray-dorado': 'Gold in the water, green on the deck. Chases the surfers in and beats them to shore.',
  'painted-sailfish': 'Raises its sail like festival bunting. Every one is painted differently.',
  'tiger-shark': 'Striped king of the trench. When it dives, let it run, or lose everything.',
};
