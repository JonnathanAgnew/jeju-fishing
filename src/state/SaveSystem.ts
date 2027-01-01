// localStorage persistence. The run saves each morning, after night results and after every purchase
// or cosmetic change. The avatar is also kept under its own key so a New Game starts from your last look.
// This is the only file that touches localStorage (enforced by eslint.config.js): device settings such as
// UI scale, mutes and graphics mode go through readPref() / writePref().
import { SAVE_KEY } from '../config/gameConfig';
import { SAVE_FILE } from '../config/saveFileData';
import { LEGENDARIES } from '../config/fishData';
import { SHRIMP } from '../config/truckData';
import { GEAR_LEVEL_SHIFT_V04 } from '../config/upgradeData';
import { emptyActivityDays, GameState, SAVE_VERSION, state, type DecalState, type SaveData } from './GameState';

const AVATAR_KEY = 'jeju-fishing-avatar-v1';

/** A device setting, or null when it was never saved or storage is unavailable. */
export function readPref(key: string): string | null {
  try { return localStorage.getItem(key); } catch { return null; }
}
export function writePref(key: string, value: string): void {
  try { localStorage.setItem(key, value); } catch { /* storage unavailable */ }
}

/** What a save file holds. `save` is exactly what this device had stored. */
interface SaveFile { app: string; version: number; savedAt: string; save: SaveData }
export type ImportCheck = { ok: true; game: GameState } | { ok: false; why: 'not-a-save' | 'newer' | 'too-big' };

/** A stored or imported save as a throwaway state, with every value clamped. */
function revive(raw: unknown): GameState {
  const game = new GameState();
  game.fromSave(migrate(raw));
  return game;
}

const plain = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
/** Every save has had these, and fromSave() takes them as they are. */
const looksLikeSave = (d: Record<string, unknown>): boolean => {
  const num = (v: unknown, min: number) => typeof v === 'number' && Number.isFinite(v) && v >= min;
  return Number.isInteger(d.day) && num(d.day, 1) && num(d.money, 0) && num(d.boatLevel, 1) && num(d.rodLevel, 1)
    && (d.rating === undefined || num(d.rating, 0)) && (d.totalEarned === undefined || num(d.totalEarned, 0));
};

/** While an imported save waits for the title, the game it replaced must not write itself back. */
let held = false;

export const SaveSystem = {
  hasSave(): boolean {
    try { return localStorage.getItem(SAVE_KEY) !== null; } catch { return false; }
  },
  save(): void {
    if (held) return;
    try {
      localStorage.setItem(SAVE_KEY, JSON.stringify(state.toSave()));
      localStorage.setItem(AVATAR_KEY, JSON.stringify(state.avatar));
    } catch { /* storage unavailable */ }
  },
  load(): boolean {
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      if (!raw) return false;
      state.fromSave(migrate(JSON.parse(raw)));
      return true;
    } catch {
      return false;
    }
  },
  /** The saved run as a throwaway state, leaving the live one alone. Null without a readable save. */
  peek(): GameState | null {
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      if (!raw) return null;
      return revive(JSON.parse(raw));
    } catch { return null; }
  },
  /** Restore the last-used avatar (call once at boot, before any save is loaded). */
  loadAvatar(): void {
    try {
      const raw = localStorage.getItem(AVATAR_KEY);
      if (!raw) return;
      // fromSave sanitizes; reuse it on a copy of the current save shape so bad data can't slip in.
      const probe = { ...state.toSave(), avatar: JSON.parse(raw) } as SaveData;
      const keep = state.toSave();
      state.fromSave(probe);
      const avatar = state.avatar;
      state.fromSave(keep);
      state.avatar = avatar;
    } catch { /* ignore */ }
  },
  /** The stored save as a file to keep, or null without one. `behind` when the running game has moved on since it was stored. */
  exportFile(now = new Date()): { name: string; text: string; behind: boolean } | null {
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      if (!raw) return null;
      const save = JSON.parse(raw) as SaveData;
      const file: SaveFile = { app: SAVE_FILE.app, version: save.version ?? 3, savedAt: now.toISOString(), save };
      return { name: `${SAVE_FILE.app}-day-${Math.floor(Number(save.day)) || 1}.json`, text: `${JSON.stringify(file, null, 2)}\n`, behind: JSON.stringify(state.toSave()) !== raw };
    } catch { return null; }
  },
  /** Read a file's text without keeping any of it. Takes what exportFile() writes, or a bare save. */
  readFile(text: string): ImportCheck {
    if (text.length > SAVE_FILE.maxBytes) return { ok: false, why: 'too-big' };
    try {
      const file: unknown = JSON.parse(text);
      if (!plain(file) || ('app' in file && file.app !== SAVE_FILE.app)) return { ok: false, why: 'not-a-save' };
      const save = 'app' in file ? file.save : file;
      if (!plain(save)) return { ok: false, why: 'not-a-save' };
      const version = save.version ?? 3;
      if (typeof version !== 'number' || !Number.isInteger(version) || version < 1) return { ok: false, why: 'not-a-save' };
      if (version > SAVE_VERSION) return { ok: false, why: 'newer' };
      return looksLikeSave(save) ? { ok: true, game: revive(save) } : { ok: false, why: 'not-a-save' };
    } catch { return { ok: false, why: 'not-a-save' }; }
  },
  /** The game the last import replaced. */
  replaced(): GameState | null {
    try {
      const raw = localStorage.getItem(SAVE_FILE.replacedKey);
      return raw ? revive(JSON.parse(raw)) : null;
    } catch { return null; }
  },
  /**
   * Store `game` as the save, keeping the one it replaces. From then on save() does nothing until the returned function is
   * called, once the running scene is gone. Null, with nothing changed, when storage refuses.
   */
  replaceWith(game: GameState): (() => void) | null {
    const text = JSON.stringify(game.toSave()), look = JSON.stringify(game.avatar);
    const keys = [SAVE_FILE.replacedKey, SAVE_KEY, AVATAR_KEY];
    let was: (string | null)[] = [];
    try {
      was = keys.map((k) => localStorage.getItem(k));
      if (was[1] !== null) localStorage.setItem(SAVE_FILE.replacedKey, was[1]);
      localStorage.setItem(SAVE_KEY, text);
      localStorage.setItem(AVATAR_KEY, look);
    } catch {
      // A full disk can refuse halfway. Putting back what was there needs no more room than it had.
      try { was.forEach((v, i) => { if (v === null) localStorage.removeItem(keys[i]); else localStorage.setItem(keys[i], v); }); } catch { /* storage is gone altogether */ }
      return null;
    }
    held = true;
    return () => { held = false; this.load(); };
  },
  clear(): void {
    try { localStorage.removeItem(SAVE_KEY); } catch { /* ignore */ }
  },
};

/**
 * Upgrade an older save to the current format. GameState.fromSave() then clamps every value, so a
 * broken or hand-edited save can never put a level, paint or decal out of range.
 *
 * v0.3 -> v0.4 (no `version` field): a scrappy Lv.1 tier (Plywood Raft, Stick & String) was added
 * under both gear ladders, so the Old Kayak and Bamboo Rod that were level 1 are level 2 now and
 * every owned level moves up one. The single kayak `paint` becomes that boat's entry in the new
 * per-boat `paints`, and decals (keyed by the old boat levels 2-5) move to levels 3-6.
 *
 * v19 -> v20: adds the trophies, the star streak, `slowTide`, `postcards` and `keepsakes`, which start empty. The last day volleyball was played joins the
 * other side games' days.
 * v18 -> v19: adds `volleyball`. Nothing moves: fromSave() starts with no match played and no titles.
 * v17 -> v18: adds `festivals`. Nothing moves: fromSave() starts with none played, and their dates come from the day.
 * v16 -> v17: adds the trophy wall, painted hulls and the flag. Legendaries already landed go up with their record weight.
 * v15 -> v16: adds `catCare`. Nothing moves: fromSave() starts the bond at 0 with 3 treats in the jar.
 * v14 -> v15: adds the regulars' friendships and round, and the Gazette. Nothing moves: fromSave() starts with none of them.
 * v13 -> v14: adds the story scenes seen and the truck's paint. fromSave() leaves the truck weathered.
 * v12 -> v13: adds `oldBox`. Nothing moves: fromSave() starts it shut, and the next Harbor visit checks it.
 * v11 -> v12: adds the Pier Sunset Restaurant and its Full Bar. Nothing moves: fromSave() starts with neither owned.
 * v10 -> v11: adds the cat's expression (fromSave() starts it at Normal) and `bakedBefore`. The derby scores one best cast per ring, so gold
 * went from 1,750 points to 1,400 and best scores shrink with it.
 * v9 -> v10: adds rival boat races. Nothing moves: fromSave() starts with none won.
 * v8 -> v9: adds the Food Truck, tonight's location, the shrimp pantry and the Smoothie Station. Shrimp already
 * logged from the pots were kept for the truck, so they stock the pantry.
 * v7 -> v8: adds the juicer, the surfboard rack and `unlocksSeenDay`. Hallabong Ade stock is retired and
 * bought out at $8 a glass. Side games already open on the saved day are not announced again.
 * v6 -> v7: adds `grillLevel`; every older save starts on the Lv.1 camping grill.
 * v5 -> v6: adds the pier side activities (orders, traps, day stamps, stocks); all default in fromSave().
 * v4 -> v5: adds `catCosmetics` and `journal.stats`; both default safely in fromSave().
 */
export function migrate(raw: unknown): SaveData {
  const d = { ...(raw && typeof raw === 'object' ? raw : {}) } as SaveData & Record<string, unknown>;
  const version = Number(d.version) || 3;
  if (version < 4) {
    const up = (v: unknown) => (Number.isFinite(Number(v)) ? Math.floor(Number(v)) || 1 : 1) + GEAR_LEVEL_SHIFT_V04;
    d.boatLevel = up(d.boatLevel);
    d.rodLevel = up(d.rodLevel);
    const old = (d.boatCosmetics ?? {}) as { ownedPaints?: number[]; paint?: number; decals?: Record<string, DecalState> };
    const decals: Record<number, DecalState> = {};
    for (const [lvl, ds] of Object.entries(old.decals ?? {})) {
      const n = Number(lvl);
      if (Number.isInteger(n)) decals[n + GEAR_LEVEL_SHIFT_V04] = ds;
    }
    const kayak = 1 + GEAR_LEVEL_SHIFT_V04;
    d.boatCosmetics = {
      ownedPaints: Array.isArray(old.ownedPaints) ? old.ownedPaints : [],
      paints: typeof old.paint === 'number' && old.paint >= 0 ? { [kayak]: old.paint } : {},
      decals,
    };
  }
  // v4 -> v5 (v0.5 Pass 2): the dock cat's look and per-species logbook records are new. Nothing moves:
  // fromSave() gives the classic orange tabby and builds records from the existing species tallies.
  // v5 -> v6 (v0.6 Pass 1): pier side activities are new. Nothing moves: a missing container starts empty.
  // v6 -> v7 (v0.7 Pass 1): the Beach Grill has tiers now. No grill on record means the starter one.
  d.grillLevel = d.grillLevel ?? 1;
  // v7 -> v8 (v0.8 Pass 1): the Hallabong Press became the Beach Grill's juicer stand.
  if (version < 8) {
    const glasses = Math.max(0, Math.min(8, Math.floor(Number(d.hallabongStock)) || 0));
    d.money = (Number(d.money) || 0) + glasses * 8;
    delete d.hallabongStock;
    d.unlocksSeenDay = Number(d.day) || 1;
    // v8's derby scored the best three casts, without a combo: gold went from 2,750 points to 1,750.
    d.derbyBestScore = Math.round((Number(d.derbyBestScore) || 0) * (1750 / 2750));
  }
  // v8 -> v9: the Food Truck opens. Shrimp logged from the pots fill its pantry, up to the pantry's size.
  if (version < 9) {
    const logged = (d.crabTraps as { shrimpLogged?: unknown } | undefined)?.shrimpLogged;
    d.shrimpStock = Math.min(SHRIMP.stockMax, Math.max(0, Math.floor(Number(logged)) || 0));
  }
  // v9 -> v10: rival boat races are new. Nothing moves: a missing record starts with none won.
  // v10 -> v11: the derby scores one cast per ring, so its best possible score fell from 1,950 and gold from 1,750 to 1,400.
  if (version < 11) d.derbyBestScore = Math.round(Math.min(1950, Math.max(0, Number(d.derbyBestScore) || 0)) * (1400 / 1750));
  // v11 -> v12: the restaurant is new. Nothing moves: a missing `sushiOwned` or `hasFullBar` means not bought.
  // v12 -> v13: `oldBox` is new. Nothing moves: a missing one means shut.
  // v13 -> v14: a location already owned counts as having had its scene, so nobody is interrupted on their next visit.
  if (version < 14) d.scenesSeen = ['intro', ...(d.truckOwned === true ? ['truck' as const] : []), ...(d.sushiOwned === true ? ['ribbon' as const] : [])];
  // v14 -> v15: the regulars and the Gazette are new. Nothing moves: missing ones start empty.
  // v15 -> v16: caring for the cat is new. Nothing moves: a missing `catCare` is a cat who hasn't met you yet.
  // v16 -> v17: the wall starts from the logbook's record weights. No day was kept for them.
  if (version < 17) {
    d.legendRecords = {};
    for (const { id } of LEGENDARIES) {
      const weight = Number(d.journal?.stats?.[id]?.maxWeightKg) || 0;
      if (weight > 0) d.legendRecords[id] = { weight, day: null };
    }
  }
  // v18 -> v19: beach volleyball is new. Nothing moves: a missing `volleyball` starts empty.
  // v19 -> v20: "Odd jobs" reads every side game's last day from one place.
  if (version < 20) d.sideActivityDays = { ...emptyActivityDays(), ...d.sideActivityDays, volleyballDay: Number(d.volleyball?.paidDay) || 0 };
  d.version = SAVE_VERSION;
  return d;
}
