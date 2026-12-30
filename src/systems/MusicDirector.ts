// Decides what should be heard: scenes report facts, this turns them into volumes and filters over time.
// Pure rules with no Web Audio, so tests can step it. AudioManager plays the mix it returns.
import {
  COALS, CROSSFADE_SEC, DEPTH_FILTER, DUCK, EASE_SEC, FIGHT, GAP_SEC, LEVELS_DEFAULT, nightTrack, QUIET_LEVEL, SCENE_AUDIO, SIZZLE, STREAK_MELODY,
  THIN_LEVEL, TRACKS, type AmbienceKind, type LayerId, type Levels, type SceneAudio, type TrackId,
} from '../config/audioData';

/** What a scene can say about itself. Anything it hasn't said is off. */
export interface Facts {
  /** How deep the hook is: 0 at the surface, 1 at the Abyss floor. */
  depth?: number;
  /** How close the line is to snapping, 0 to 1. */
  strain?: number;
  /** Grill heat, 0 to 1. Null when no grill is lit. */
  heat?: number | null;
  /** Fish on the grill. */
  fish?: number;
  lidClosed?: boolean;
  /** Perfect plates in a row. */
  streak?: number;
  /** Tonight's rating, once it is known. */
  stars?: number;
  /** A sheet covers the scene. */
  sheet?: boolean;
  paused?: boolean;
  /** Everything but sound effects falls silent. */
  hush?: boolean;
  /** Only the ambience plays. */
  noMusic?: boolean;
  /** Runs on top of a paused scene, whose sound comes back when this one ends. */
  over?: boolean;
}

export interface TrackMix {
  id: TrackId;
  volume: number;
  /** 0 is the full track, 1 is thinned out. */
  thin: number;
  /** Goes up every time a track starts from the top. */
  play: number;
  /** The track has ended and only the ambience is left. */
  resting: boolean;
}
export interface Mix {
  tracks: TrackMix[];
  layers: Record<LayerId, number>;
  /** Low-pass over music and ambience, in Hz. */
  cutoff: number;
  drone: number;
  duck: number;
  sizzle: number;
  coals: number;
  lidClosed: boolean;
  ambience: AmbienceKind | null;
}

interface Playing { fade: number; at: number; gap: number; play: number }

const clamp01 = (v: number): number => Math.max(0, Math.min(1, v));
const DUCK_GAIN = 10 ** (DUCK.db / 20);
/** Times this close to a mark have reached it: frame times don't add up exactly. */
const EPS = 1e-6;

/** Moves `from` toward `to` by at most `step`. */
function toward(from: number, to: number, step: number): number {
  if (Math.abs(to - from) <= step + EPS * EPS) return to;
  return from + Math.sign(to - from) * step;
}

export const depthCutoff = (depth: number): number => DEPTH_FILTER.surfaceHz * (DEPTH_FILTER.floorHz / DEPTH_FILTER.surfaceHz) ** clamp01(depth);

/** A slider's position as a gain. */
export const gainOf = (level: number): number => clamp01(level / 100);

/** Reads saved slider positions, or the on/off mutes that came before them (true meant muted). */
export function readLevels(raw: string | null): Levels {
  let saved: Record<string, unknown> = {};
  try { saved = Object(JSON.parse(raw ?? '{}')) as Record<string, unknown>; } catch { /* unreadable: use the defaults */ }
  const level = (key: keyof Levels, muted: boolean): number => {
    const v = saved[key];
    if (muted) return 0;
    return typeof v === 'number' && Number.isFinite(v) ? Math.round(Math.max(0, Math.min(100, v))) : LEVELS_DEFAULT[key];
  };
  const quiet = saved.music === true;
  return { music: level('music', quiet), sound: level('sound', saved.sfx === true), ambience: level('ambience', quiet) };
}

export class MusicDirector {
  private scene = '';
  private place: SceneAudio = { music: 'silence', ambience: null };
  /** The paused scene under one that runs `over` it. */
  private beneath: { scene: string; place: SceneAudio } | null = null;
  private facts = new Map<string, Facts>();
  private lengths = new Map<TrackId, number>();
  private playing = new Map<TrackId, Playing>();
  private plays = 0;
  private depth = 0;
  private fight = 0;
  private melody = 0;
  private thin = 0;
  private quiet = 0;
  private hush = 0;
  private duckGain = 1;
  private duckFrom = 1;
  private sinceDuck = Infinity;

  constructor(private readonly rng: () => number = Math.random) {}

  /** A track can play and lasts this long. Null: it was unloaded. */
  ready(id: TrackId, seconds: number | null): void {
    if (seconds === null) this.lengths.delete(id); else this.lengths.set(id, seconds);
  }

  /** The scene on screen. Calling it again with the same scene changes nothing. */
  enter(scene: string): void {
    const next = SCENE_AUDIO[scene];
    if (scene === this.scene || !next) return;
    if (this.beneath) {
      this.facts.delete(this.scene);
      ({ scene: this.scene, place: this.place } = this.beneath);
      this.beneath = null;
    }
    if (scene === this.scene || next.music === 'keep') return;
    if (this.facts.get(scene)?.over) this.beneath = { scene: this.scene, place: this.place };
    else this.facts.delete(this.scene);
    this.scene = scene;
    this.place = next;
  }

  /** Scenes may report while they are still being built, before they are on screen. */
  report(scene: string, facts: Facts): void { this.facts.set(scene, { ...this.facts.get(scene), ...facts }); }

  /** A big moment: make room for its sound. */
  duck(): void { this.duckFrom = this.duckGain; this.sinceDuck = 0; }

  /** The track this place calls for, whether or not it can play yet. */
  get wanted(): TrackId | null {
    const { music } = this.place, { stars, noMusic } = this.facts.get(this.scene) ?? {};
    if (noMusic) return null;
    if (music === 'stars') return stars === undefined ? null : nightTrack(stars);
    return music === 'silence' || music === 'keep' ? null : music;
  }

  step(dt: number): Mix {
    const f = this.facts.get(this.scene) ?? {};
    this.stepTracks(dt);
    this.depth = toward(this.depth, clamp01(f.depth ?? 0), dt / DEPTH_FILTER.followSec);
    const strain = f.paused ? 0 : clamp01(f.strain ?? 0);
    this.fight = toward(this.fight, strain, dt / (strain > this.fight ? FIGHT.riseSec : FIGHT.fallSec));
    this.melody = toward(this.melody, (f.streak ?? 0) >= STREAK_MELODY.from ? 1 : 0, dt / STREAK_MELODY.fadeSec);
    this.thin = toward(this.thin, this.place.thin ? 1 : 0, dt / EASE_SEC);
    this.quiet = toward(this.quiet, f.sheet || f.paused ? 1 : 0, dt / EASE_SEC);
    this.hush = toward(this.hush, f.hush ? 1 : 0, dt / EASE_SEC);
    this.stepDuck(dt);

    const level = (1 - this.thin * (1 - THIN_LEVEL)) * (1 - this.quiet * (1 - QUIET_LEVEL)) * (1 - this.hush);
    const heat = f.paused || f.heat === undefined || f.heat === null ? null : clamp01(f.heat);
    const { ambience } = this.place;
    return {
      tracks: [...this.playing].map(([id, p]) => ({ id, volume: p.fade * level, thin: this.thin, play: p.play, resting: p.at >= this.length(id) })),
      layers: { fight: this.fight, melody: this.melody },
      cutoff: depthCutoff(this.depth),
      drone: this.depth,
      duck: this.duckGain,
      sizzle: heat === null ? 0 : (SIZZLE.cold + heat * (1 - SIZZLE.cold)) * (f.fish ? SIZZLE.loaded + f.fish * SIZZLE.perFish : SIZZLE.empty),
      coals: heat === null ? 0 : COALS.cold + heat * (COALS.hot - COALS.cold),
      lidClosed: f.lidClosed ?? false,
      ambience: f.hush || ambience === 'keep' ? null : ambience,
    };
  }

  private length(id: TrackId): number { return this.lengths.get(id) ?? 0; }

  /** Every fade runs at the same speed, one up and the rest down, so two tracks are never both above half. */
  private stepTracks(dt: number): void {
    const { wanted } = this, fade = dt / CROSSFADE_SEC;
    if (wanted && this.lengths.has(wanted) && !this.playing.has(wanted)) this.playing.set(wanted, { fade: 0, at: 0, gap: this.gap(), play: ++this.plays });
    for (const [id, p] of this.playing) {
      p.fade = toward(p.fade, id === wanted ? 1 : 0, fade);
      p.at += dt;
      if (id !== wanted && p.fade <= 0) this.playing.delete(id);
      else if (!TRACKS[id].once && p.at >= this.length(id) + p.gap - EPS) Object.assign(p, { at: 0, gap: this.gap(), play: ++this.plays });
    }
  }

  private gap(): number { return GAP_SEC.min + this.rng() * (GAP_SEC.max - GAP_SEC.min); }

  private stepDuck(dt: number): void {
    const t = this.sinceDuck += dt;
    const { dropSec, holdSec, backSec } = DUCK;
    if (t >= backSec - EPS) this.duckGain = 1;
    else if (t > holdSec) this.duckGain = DUCK_GAIN + ((1 - DUCK_GAIN) * (t - holdSec)) / (backSec - holdSec);
    else this.duckGain = this.duckFrom + (DUCK_GAIN - this.duckFrom) * Math.min(1, t / dropSec + EPS);
  }
}
