// Weather events that roll in over the day's Sea Condition. Rules live in systems/Weather.ts.
import type { FishTier } from './fishData';

export type WeatherId = 'squall' | 'fog' | 'swell' | 'sunbreak';

export interface WeatherDef {
  id: WeatherId;
  name: string;
  blurb: string;
  /** Seconds it lasts once it starts. */
  duration: number;
  /** Idle fish swim speed. */
  swimMult: number;
  /** One extra fish per entry rises into that band when it starts. */
  extraFish: FishTier[];
  /** Fish further than this from the hook fade to faint shapes (px), or null. */
  fogRadius: number | null;
  /** Fish landed in it carry `bonus: 'fog'` and earn FOG_TIP at night. */
  fogCatch: boolean;
  /** px/s sideways drift on the hook. */
  hookDrift: number;
  /** Fish from WEATHER.liftFromTier down swim this many bands higher. */
  liftBands: number;
  /** Catch fight zone speed and shake. Never above 1: weather never makes a fight harder. */
  fightChaos: number;
  /** Multiplies the aim highlight's reach. */
  visibility: number;
  /** HUD dot and sky wash. */
  color: number;
}

export const WEATHER_EVENTS: WeatherDef[] = [
  {
    id: 'squall', name: 'Rain squall', blurb: 'Fish swim faster and two more rise to feed.', duration: 18,
    swimMult: 1.25, extraFish: [2, 3], fogRadius: null, fogCatch: false, hookDrift: 0, liftBands: 0, fightChaos: 1, visibility: 1, color: 0x6f8fb4,
  },
  {
    id: 'fog', name: 'Sea fog', blurb: 'Far fish fade out. Fog catches sell for 15% more tonight.', duration: 20,
    swimMult: 1, extraFish: [], fogRadius: 90, fogCatch: true, hookDrift: 0, liftBands: 0, fightChaos: 1, visibility: 1, color: 0xd6e2e8,
  },
  {
    id: 'swell', name: 'Whale swell', blurb: 'The hook drifts and deep fish lift one band.', duration: 12,
    swimMult: 1, extraFish: [], fogRadius: null, fogCatch: false, hookDrift: 24, liftBands: 1, fightChaos: 1, visibility: 1, color: 0x4ab4d8,
  },
  {
    id: 'sunbreak', name: 'Sunbreak', blurb: 'Everything is easy to see, and fights are calmer.', duration: 15,
    swimMult: 1, extraFish: [], fogRadius: null, fogCatch: false, hookDrift: 0, liftBands: 0, fightChaos: 0.9, visibility: 1.8, color: 0xffd66a,
  },
];

export const WEATHER = {
  /** No events before this day. */
  firstDay: 3,
  /** Share of days from firstDay that get one event. */
  chance: 0.45,
  /** An event starts with this many seconds left on the clock, at the earliest and the latest. */
  startLeft: [30, 60] as [number, number],
  /** Seconds the pill counts down before it starts. */
  warning: 5,
  /** Seconds the sky takes to clear after it ends. */
  clearTime: 2,
  /** The shallowest tier a Whale Swell lifts. */
  liftFromTier: 4,
  /** Seconds a lifted fish takes to rise or sink most of the way. */
  liftEase: 0.7,
  /** How faint a fish past the fog radius is (alpha). */
  fogAlpha: 0.14,
};

/** Sea fog catches sell for this much more, paid as a flat tip on top of the plate. */
export const FOG_TIP = 0.15;

export function weatherById(id: string): WeatherDef | undefined {
  return WEATHER_EVENTS.find((w) => w.id === id);
}
