// Every number and table behind the music, the sound of each place and the volume sliders.
// systems/MusicDirector.ts turns these into volumes; systems/AudioManager.ts plays the result.

export type TrackId = 'title' | 'harbor' | 'fishing' | 'grill' | 'night-low' | 'night-mid' | 'night-high' | 'piano';
/** Extra parts that fade in over a track's base as you play. */
export type LayerId = 'fight' | 'melody';
export const AMBIENCE_KINDS = ['day', 'night', 'sea'] as const;
export type AmbienceKind = (typeof AMBIENCE_KINDS)[number];

export interface TrackDef {
  /** The recording of the base. Without one, or when it won't load, the score in musicScores.ts plays. */
  file?: string;
  layers: LayerId[];
  /** Plays a single time, then leaves the place to its ambience. */
  once?: boolean;
}
export const TRACKS: Record<TrackId, TrackDef> = {
  title: { layers: [] },
  harbor: { layers: [] },
  fishing: { layers: ['fight'] },
  grill: { layers: ['melody'] },
  'night-low': { layers: [], once: true },
  'night-mid': { layers: [], once: true },
  'night-high': { layers: [], once: true },
  piano: { layers: [] },
};

/** Recorded sound effects. Each has a synth version in AudioManager for when it can't load. */
export const SOUNDS = {
  cast: 'cast-splash.mp3',
  bite: 'fish-bite.mp3',
  reel: 'reel-click.mp3',
  snap: 'line-snap.mp3',
  land: 'catch-land.mp3',
  lidOpen: 'grill-lid-open.mp3',
  lidClose: 'grill-lid-close.mp3',
  sizzle: 'grill-sizzle.mp3',
  perfect: 'serve-perfect.mp3',
} as const;
export type SoundId = keyof typeof SOUNDS;
export const AMBIENCE_FILES: Partial<Record<AmbienceKind, string>> = { day: 'ambience-day.mp3', night: 'ambience-night.mp3' };

export interface SceneAudio {
  /** 'keep' carries on with whatever was playing; 'stars' waits for tonight's rating. */
  music: TrackId | 'keep' | 'silence' | 'stars';
  /** The track plays quieter and without its low end. */
  thin?: boolean;
  ambience: AmbienceKind | 'keep' | null;
  sounds?: SoundId[];
}
const KEEP: SceneAudio = { music: 'keep', ambience: 'keep' };
const PIER_GAME: SceneAudio = { music: 'harbor', thin: true, ambience: 'day' };

/** Every scene in the game, by its Phaser key. */
export const SCENE_AUDIO: Record<string, SceneAudio> = {
  Boot: { music: 'silence', ambience: null },
  Title: { music: 'title', ambience: 'sea' },
  AvatarCustomize: KEEP,
  Transition: KEEP,
  Fishing: { music: 'fishing', ambience: 'day', sounds: ['cast', 'bite', 'reel', 'snap', 'land', 'perfect'] },
  SpecialOrders: { music: 'harbor', ambience: 'day' },
  CoolerSelect: { music: 'harbor', ambience: 'day', sounds: ['land', 'perfect'] },
  Cooking: { music: 'grill', ambience: 'night', sounds: ['lidOpen', 'lidClose', 'sizzle', 'snap', 'perfect'] },
  FoodTruck: { music: 'grill', ambience: 'night', sounds: ['lidOpen', 'perfect'] },
  Sushi: { music: 'grill', ambience: 'night', sounds: ['perfect'] },
  NightSummary: { music: 'stars', ambience: 'night', sounds: ['perfect'] },
  UpgradeShop: { music: 'harbor', ambience: 'day', sounds: ['perfect'] },
  BoatCustomize: KEEP,
  CatCustomize: KEEP,
  FishJournal: KEEP,
  TrapHaul: { ...PIER_GAME, sounds: ['reel', 'snap'] },
  MetalDetector: { ...PIER_GAME, sounds: ['perfect'] },
  SurfboardShop: PIER_GAME,
  ReefDive: { ...PIER_GAME, sounds: ['perfect'] },
  CastingDerby: { ...PIER_GAME, sounds: ['reel', 'perfect'] },
  TruckStudio: PIER_GAME,
  // The Harbor's sound carries the truck and restaurant scenes. The intro reports `noMusic`.
  Cutscene: { music: 'harbor', ambience: 'day' },
  Voyage: { music: 'silence', ambience: 'sea' },
  Cove: { music: 'piano', ambience: 'sea', sounds: ['cast'] },
};

/** The Night Summary's phrase: `stars` is the least tonight must score for it. Best first. */
const NIGHT_PHRASES: { stars: number; track: TrackId }[] = [
  { stars: 4.5, track: 'night-high' },
  { stars: 3, track: 'night-mid' },
  { stars: 0, track: 'night-low' },
];
export const nightTrack = (stars: number): TrackId => (NIGHT_PHRASES.find((p) => stars >= p.stars) ?? NIGHT_PHRASES[NIGHT_PHRASES.length - 1]).track;

export const CROSSFADE_SEC = 1.2;
/** Seconds of ambience alone between two plays of a track. */
export const GAP_SEC = { min: 20, max: 40 };
/** Music volume in a side game, and while a sheet or the pause menu is open. */
export const THIN_LEVEL = 0.6;
export const QUIET_LEVEL = 0.4;
/** Seconds to turn the music down for those, and back up. */
export const EASE_SEC = 0.5;
/** Thinned-out music loses everything below this. */
export const THIN_CUT_HZ = 260;
export const DEPTH_FILTER = { surfaceHz: 18000, floorHz: 900, followSec: 0.4 };
export const FIGHT = { riseSec: 0.5, fallSec: 1.5 };
/** The melody joins from the second perfect plate in a row. */
export const STREAK_MELODY = { from: 2, fadeSec: 1.5 };
/** Under a big moment the music drops within `dropSec`, holds, and is back `backSec` after the moment began. */
export const DUCK = { db: -6, dropSec: 0.05, holdSec: 0.4, backSec: 0.8 };
/** Sizzle: a base that rises with heat, scaled by how many fish are on. */
export const SIZZLE = { cold: 0.15, empty: 0.25, loaded: 0.4, perFish: 0.2 };
/** Coals under the grill, from barely lit to roaring. */
export const COALS = { cold: 0.1, hot: 1 };

/** Slider positions, 0 to 100. */
export interface Levels { music: number; sound: number; ambience: number }
export const LEVELS_DEFAULT: Levels = { music: 60, sound: 80, ambience: 70 };
export const LEVEL_STEP = 5;
/** Loudness of each group with its slider at 100. */
export const BUS_TRIM = { music: 0.75, sound: 0.9, ambience: 0.9, drone: 0.12, coals: 0.09 };

export const AUDIO_DIR = 'assets/audio';
export const AUDIO_LIMITS = { total: 6e6, scene: 1.5e6 };
/** Give up on a file after this long and play the built-in version. */
export const LOAD_TIMEOUT_MS = 6000;

const present = (files: (string | undefined)[]): string[] => files.filter((f) => f !== undefined);
export const audioFiles = (): string[] => present([...Object.values(TRACKS).map((t) => t.file), ...Object.values(SOUNDS), ...Object.values(AMBIENCE_FILES)]);
/** Every file a scene may need while it is on screen. */
export function sceneFiles(scene: string): string[] {
  const { music, ambience, sounds = [] } = SCENE_AUDIO[scene];
  const tracks = music === 'stars' ? NIGHT_PHRASES.map((p) => p.track) : music === 'keep' || music === 'silence' ? [] : [music];
  return present([...tracks.map((t) => TRACKS[t].file), ambience && ambience !== 'keep' ? AMBIENCE_FILES[ambience] : undefined, ...sounds.map((s) => SOUNDS[s])]);
}
