// Runtime game state: persistent progress + the current day's catch/cooler/night results.
import { CLASSIC_SPECIES, CRAVINGS_PER_DAY, CRAVING_WEIGHTS, FISH, FISH_TIERS, SPECIES, speciesById, type FishTier } from '../config/fishData';
import { STARTING_MONEY, STARTING_RATING } from '../config/gameConfig';
import { BOATS, RODS } from '../config/upgradeData';
import { RIVALS } from '../config/rivalData';
import { SEA_CONDITIONS, seaById } from '../config/seaData';
import { CLOTH_COLORS, HAIR_COLORS, HAIRSTYLES, OUTFITS, SKIN_TONES, type BodyType } from '../config/avatarData';
import { DECALS, DECAL_COLORS, PAINTS } from '../config/boatCosmeticsData';

// ---------- v0.2 shared types (locked: other modules build on these) ----------

/** Player avatar. Every number is an index into the matching table in config/avatarData.ts. */
export interface AvatarSettings {
  body: BodyType;
  hair: number; // index into HAIRSTYLES[body] (0-9)
  hairColor: number; // HAIR_COLORS
  skin: number; // SKIN_TONES
  outfit: number; // OUTFITS (0-4)
  top: number; // CLOTH_COLORS
  bottom: number; // CLOTH_COLORS
}

export const DEFAULT_AVATAR: AvatarSettings = { body: 'male', hair: 1, hairColor: 0, skin: 3, outfit: 0, top: 0, bottom: 4 };

/** Per-boat decal state for upgraded boats (levels 2-5). */
export interface DecalState {
  owned: number[]; // indices into DECALS[level] that have been bought
  active: number; // index into DECALS[level], or -1 for none
  color: number; // index into DECAL_COLORS
}

/** Boat cosmetics. Paints apply to the starter kayak; decals to boats 2-5. */
export interface BoatCosmetics {
  ownedPaints: number[]; // indices into PAINTS
  paint: number; // active PAINTS index, or -1 for the free factory finish
  decals: Record<number, DecalState>; // keyed by boat level 2-5
}

/** Fish Journal collection stats. */
export interface JournalData {
  caught: Record<FishTier, number>; // lifetime catches per tier
  species: Record<string, number>; // lifetime catches per species id (v0.3)
  bestPlate: number; // best single-plate payout ($)
  perfectPlates: number; // lifetime 100% plates
  badges: string[]; // ids of journal milestones already awarded (see JournalSystem)
}

export const emptyJournal = (): JournalData => ({ caught: { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 }, species: {}, bestPlate: 0, perfectPlates: 0, badges: [] });
export const defaultCosmetics = (): BoatCosmetics => ({ ownedPaints: [], paint: -1, decals: {} });


export interface CaughtFish { id: number; tier: FishTier; species: string; }

export interface ServedPlate {
  tier: FishTier;
  species: string;
  accuracy: number; // 0-1
  payout: number;
  craving: boolean;
  doneness: string;
  targetDoneness: string;
  streak: number; // consecutive perfect plates including this one (0 if imperfect)
}

export interface SaveData {
  day: number;
  money: number;
  boatLevel: number;
  rodLevel: number;
  rating: number;
  totalEarned: number;
  cravings: FishTier[];
  sea?: string;
  rivalRatings: number[];
  avatar?: AvatarSettings;
  boatCosmetics?: BoatCosmetics;
  journal?: JournalData;
  rivalsPassed?: number[];
  resumeAt?: 'morning' | 'harbor'; // where Continue picks up (v0.3)
}

let nextFishId = 1;

export class GameState {
  day = 1;
  money = STARTING_MONEY;
  boatLevel = 1;
  rodLevel = 1;
  rating = STARTING_RATING;
  totalEarned = 0;
  cravings: FishTier[] = [];
  seaId = SEA_CONDITIONS[0].id;
  rivalRatings: number[] = RIVALS.map((r) => r.rating);
  avatar: AvatarSettings = { ...DEFAULT_AVATAR };
  boatCosmetics: BoatCosmetics = defaultCosmetics();
  journal: JournalData = emptyJournal();
  resumeAt: 'morning' | 'harbor' = 'morning'; // Continue reopens the Harbor if you left from there
  rivalsPassed: number[] = []; // RIVALS indices whose rating you've passed (one-time milestone + cooler sticker)

  // Per-day, not saved.
  caught: CaughtFish[] = [];
  cooler: CaughtFish[] = [];
  served: ServedPlate[] = [];
  unserved = 0;
  lastNight = { earnings: 0, stars: 0, prevRating: STARTING_RATING };

  get boat() { return BOATS[this.boatLevel - 1]; }
  get rod() { return RODS[this.rodLevel - 1]; }
  get capacity() { return this.boat.capacity; }
  get sea() { return seaById(this.seaId); }

  /** Starts a fresh run. The avatar is kept so the customize screen can start from the last look. */
  newGame(): void {
    const avatar = { ...this.avatar };
    Object.assign(this, new GameState());
    this.avatar = avatar;
    this.rollCravings();
    this.rollSea();
  }

  startDay(): void {
    this.caught = [];
    this.cooler = [];
    this.served = [];
    this.unserved = 0;
    if (this.cravings.length !== CRAVINGS_PER_DAY) this.rollCravings();
  }

  rollCravings(): void {
    const pool = [...FISH_TIERS];
    const picks: FishTier[] = [];
    while (picks.length < CRAVINGS_PER_DAY && pool.length) {
      const total = pool.reduce((s, t) => s + CRAVING_WEIGHTS[t], 0);
      let r = Math.random() * total;
      let idx = 0;
      for (; idx < pool.length; idx++) {
        r -= CRAVING_WEIGHTS[pool[idx]];
        if (r <= 0) break;
      }
      idx = Math.min(idx, pool.length - 1);
      picks.push(pool[idx]);
      pool.splice(idx, 1);
    }
    this.cravings = picks.sort((a, b) => a - b);
  }

  rollSea(): void {
    const total = SEA_CONDITIONS.reduce((s, c) => s + c.weight, 0);
    let r = Math.random() * total;
    for (const c of SEA_CONDITIONS) { r -= c.weight; if (r <= 0) { this.seaId = c.id; return; } }
    this.seaId = SEA_CONDITIONS[SEA_CONDITIONS.length - 1].id;
  }

  /** Decal state for a boat level, created on first use. */
  decalsFor(level: number): DecalState {
    if (!this.boatCosmetics.decals[level]) this.boatCosmetics.decals[level] = { owned: [], active: -1, color: 0 };
    return this.boatCosmetics.decals[level];
  }

  isCraving(tier: FishTier): boolean { return this.cravings.includes(tier); }

  addCatch(speciesId: string): CaughtFish {
    const sp = speciesById(speciesId);
    const f = { id: nextFishId++, tier: sp.tier, species: sp.id };
    this.caught.push(f);
    return f;
  }

  static slotsOf(list: CaughtFish[]): number {
    return list.reduce((s, f) => s + FISH[f.tier].slots, 0);
  }

  advanceDay(): void {
    this.day += 1;
    this.rollCravings();
    this.rollSea();
    // Rivals drift a little each day.
    this.rivalRatings = this.rivalRatings.map((r, i) => {
      const d = (Math.random() * 2 - 1) * RIVALS[i].drift;
      return Math.max(1, Math.min(5, Math.round((r + d) * 10) / 10));
    });
  }

  toSave(): SaveData {
    return {
      day: this.day, money: this.money, boatLevel: this.boatLevel, rodLevel: this.rodLevel,
      rating: this.rating, totalEarned: this.totalEarned, cravings: this.cravings, sea: this.seaId, rivalRatings: this.rivalRatings,
      avatar: this.avatar, boatCosmetics: this.boatCosmetics, journal: this.journal, rivalsPassed: this.rivalsPassed,
      resumeAt: this.resumeAt,
    };
  }

  fromSave(d: SaveData): void {
    this.day = d.day ?? 1;
    this.money = d.money ?? 0;
    this.boatLevel = Math.min(BOATS.length, Math.max(1, d.boatLevel ?? 1));
    this.rodLevel = Math.min(RODS.length, Math.max(1, d.rodLevel ?? 1));
    this.rating = d.rating ?? STARTING_RATING;
    this.totalEarned = d.totalEarned ?? 0;
    this.cravings = Array.isArray(d.cravings) ? d.cravings : [];
    this.rivalRatings = Array.isArray(d.rivalRatings) && d.rivalRatings.length === RIVALS.length
      ? d.rivalRatings : RIVALS.map((r) => r.rating);
    if (this.cravings.length !== CRAVINGS_PER_DAY) this.rollCravings();
    this.avatar = sanitizeAvatar(d.avatar);
    this.boatCosmetics = sanitizeCosmetics(d.boatCosmetics);
    this.journal = sanitizeJournal(d.journal);
    this.rivalsPassed = Array.isArray(d.rivalsPassed) ? d.rivalsPassed.filter((i) => Number.isInteger(i) && i >= 0 && i < RIVALS.length) : [];
    this.resumeAt = d.resumeAt === 'harbor' ? 'harbor' : 'morning';
    if (typeof d.sea === 'string' && SEA_CONDITIONS.some((c) => c.id === d.sea)) this.seaId = d.sea;
    else this.rollSea();
  }
}

const idx = (v: unknown, len: number, fallback: number) => (Number.isInteger(v) && (v as number) >= 0 && (v as number) < len ? (v as number) : fallback);

function sanitizeAvatar(a: Partial<AvatarSettings> | undefined): AvatarSettings {
  const d = DEFAULT_AVATAR;
  if (!a || typeof a !== 'object') return { ...d };
  const body: BodyType = a.body === 'female' ? 'female' : 'male';
  return {
    body,
    hair: idx(a.hair, HAIRSTYLES[body].length, 0),
    hairColor: idx(a.hairColor, HAIR_COLORS.length, d.hairColor),
    skin: idx(a.skin, SKIN_TONES.length, d.skin),
    outfit: idx(a.outfit, OUTFITS.length, d.outfit),
    top: idx(a.top, CLOTH_COLORS.length, d.top),
    bottom: idx(a.bottom, CLOTH_COLORS.length, d.bottom),
  };
}

function sanitizeCosmetics(c: Partial<BoatCosmetics> | undefined): BoatCosmetics {
  const out = defaultCosmetics();
  if (!c || typeof c !== 'object') return out;
  out.ownedPaints = Array.isArray(c.ownedPaints) ? c.ownedPaints.filter((i) => idx(i, PAINTS.length, -1) >= 0) : [];
  out.paint = out.ownedPaints.includes(c.paint as number) ? (c.paint as number) : -1;
  for (const lvl of Object.keys(DECALS).map(Number)) {
    const ds = c.decals?.[lvl];
    if (!ds) continue;
    const n = DECALS[lvl].length;
    const owned = Array.isArray(ds.owned) ? ds.owned.filter((i) => idx(i, n, -1) >= 0) : [];
    out.decals[lvl] = { owned, active: owned.includes(ds.active) ? ds.active : -1, color: idx(ds.color, DECAL_COLORS.length, 0) };
  }
  return out;
}

function sanitizeJournal(j: Partial<JournalData> | undefined): JournalData {
  const out = emptyJournal();
  if (!j || typeof j !== 'object') return out;
  for (const t of FISH_TIERS) out.caught[t] = Math.max(0, Math.floor(Number(j.caught?.[t]) || 0));
  out.bestPlate = Math.max(0, Number(j.bestPlate) || 0);
  out.perfectPlates = Math.max(0, Math.floor(Number(j.perfectPlates) || 0));
  const badges = Array.isArray(j.badges) ? j.badges.filter((b) => typeof b === 'string') : [];
  if (j.species && typeof j.species === 'object') {
    for (const sp of SPECIES) {
      const n = Math.max(0, Math.floor(Number(j.species[sp.id]) || 0));
      if (n) out.species[sp.id] = n;
    }
  } else {
    // v0.2 save: one species per tier. Credit those catches to the tier's classic species.
    for (const t of FISH_TIERS) if (out.caught[t]) out.species[CLASSIC_SPECIES[t]] = out.caught[t];
  }
  // v0.2 badge ids were per tier (discover-3, species-3-15); v0.3 ids are per species.
  out.badges = [...new Set(badges.map((b) => b
    .replace(/^discover-([1-5])$/, (_, t) => `discover-${CLASSIC_SPECIES[Number(t) as FishTier]}`)
    .replace(/^species-([1-5])-(\d+)$/, (_, t, n) => `species-${CLASSIC_SPECIES[Number(t) as FishTier]}-${n}`)))];
  return out;
}

export const state = new GameState();
