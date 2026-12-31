// Beach volleyball tournaments: which days get one, the draw, the board, and what each finish pays. The dates come from
// the calendars of the festivals, the derby and the rival boats, and the draw from the day, so only your own bracket is
// saved. Numbers are in config/volleyballData.ts.
import { DERBY_EVERY } from '../config/derbyData';
import { BALLS, CUP, CUP_PRIZES, TEAMS, teamById, type SkillId, type TeamDef, type TeamId } from '../config/volleyballData';
import type { GameState } from '../state/GameState';
import { festivalOn } from './Festivals';
import { raceOnDay } from './RivalBoat';
import { spendGo, winnerOf } from './Volleyball';
import { daySeed, seeded, type Rng } from './Weather';

const SALT = { draw: 23, scores: 24 };

/** Nothing else is on, and there's no festival to get ready for. */
export const isQuietDay = (day: number): boolean => !festivalOn(day) && !festivalOn(day + 1) && day % DERBY_EVERY !== 0 && raceOnDay(day) === null;

const dates: number[] = [];
/** The tournaments so far reach past `day`. */
function reach(day: number): void {
  while (!dates.length || dates[dates.length - 1] <= day) {
    let next = dates.length ? dates[dates.length - 1] + CUP.rest : CUP.firstDay;
    while (!isQuietDay(next)) next += 1;
    dates.push(next);
  }
}
export function isCupDay(day: number): boolean {
  if (!Number.isFinite(day)) return false;
  reach(day);
  return dates.includes(day);
}
/** The first tournament after `day`. */
export function nextCupDay(day: number): number {
  reach(day);
  return dates.find((d) => d > day)!;
}
/** The line for the paper: today's tournament or tomorrow's. Null when there's no news. */
export const cupNews = (day: number): string | null => (isCupDay(day) ? 'Today: Beach volleyball tournament' : isCupDay(day + 1) ? 'Beach volleyball tournament tomorrow' : null);

// ---------- the draw ----------

/** `us` is you and Nico. */
export type Entry = 'us' | TeamId;
/** The eight teams from the top of the board to the bottom. Neighbors meet in the quarter-finals. */
export type Draw = readonly Entry[];

function shuffled<T>(items: readonly T[], rng: Rng): T[] {
  const a = [...items];
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}
const ids = (skill: SkillId): TeamId[] => TEAMS.filter((t) => t.skill === skill).map((t) => t.id);

/**
 * You're at the top. Skill settles every match you're not in, so putting a Medium team beside your quarter-final and both
 * Hard ones in the other half means you always meet Easy, then Medium, then Hard.
 */
export function drawFor(day: number): Draw {
  const rng = seeded(daySeed(day, SALT.draw)), easy = shuffled(ids('easy'), rng), medium = shuffled(ids('medium'), rng), hard = shuffled(ids('hard'), rng);
  return ['us', easy[0], medium[0], easy[1], hard[0], easy[2], hard[1], medium[1]];
}

export interface BoardMatch {
  a: Entry | null;
  b: Entry | null;
  /** Null until it's played. */
  score: [number, number] | null;
  winner: Entry | null;
}
const RANK: Record<SkillId, number> = { easy: 0, medium: 1, hard: 2 };

/** A match you're not in: the more skilled team wins, and the day's dice settle a tie. */
function settled(a: TeamId, b: TeamId, rng: Rng): BoardMatch {
  const gap = RANK[teamById(a).skill] - RANK[teamById(b).skill], flip = rng(), lost = Math.floor(rng() * 6);
  const wins = gap ? gap > 0 : flip < 0.5;
  return { a, b, score: wins ? [7, lost] : [lost, 7], winner: wins ? a : b };
}

/** Today's bracket: rounds won so far, your scores, and whether it's over. */
export interface Bracket { day: number; won: number; out: boolean; scores: [number, number][] }

/** The whole board as it stands: four matches, then two, then one. A round is played once you've played yours, and everything is once you're out. */
export function boardFor(day: number, cup: Bracket | null): BoardMatch[][] {
  const rng = seeded(daySeed(day, SALT.scores)), mine = cup?.day === day ? cup : null, played = mine?.scores.length ?? 0;
  let teams: (Entry | null)[] = [...drawFor(day)];
  const rounds: BoardMatch[][] = [];
  for (let r = 0; r < CUP.rounds; r++) {
    const round: BoardMatch[] = [];
    for (let i = 0; i < teams.length; i += 2) {
      const a = teams[i], b = teams[i + 1];
      if (!a || !b) round.push({ a, b, score: null, winner: null });
      else if (a === 'us') {
        const score = mine?.scores[r] ?? null;
        round.push({ a, b, score, winner: score && (winnerOf(...score) === 'us' ? a : b) });
      } else {
        const m = settled(a as TeamId, b as TeamId, rng);
        round.push(r < played || mine?.out ? m : { a, b, score: null, winner: null });
      }
    }
    rounds.push(round);
    teams = round.map((m) => m.winner);
  }
  return rounds;
}

/** Who you meet in each round. */
export function opponentsFor(day: number): TeamDef[] {
  const sweep = boardFor(day, { day, won: CUP.rounds, out: true, scores: [[7, 0], [7, 0], [7, 0]] });
  return sweep.map((round) => teamById(round[0].b as TeamId));
}

// ---------- playing it ----------

type Player = Pick<GameState, 'volleyball' | 'sideActivityDays' | 'day' | 'money' | 'totalEarned'>;

/** Today's bracket, or null before you enter. */
export const bracketToday = (s: Player): Bracket | null => (s.volleyball.cup?.day === s.day ? s.volleyball.cup : null);
/** A tournament is on and you can still play in it. */
export function cupOpen(s: Player): boolean {
  if (!isCupDay(s.day)) return false;
  const cup = bracketToday(s);
  return cup ? !cup.out : s.volleyball.paidDay !== s.day;
}

/** Sign up. It takes the place of the day's paid match. */
export function enterCup(s: Player): Bracket | null {
  if (!cupOpen(s)) return null;
  spendGo(s);
  return (s.volleyball.cup = bracketToday(s) ?? { day: s.day, won: 0, out: false, scores: [] });
}

/** What the last match brought: its finish and prize once the tournament is over for you. */
export interface CupResult { finish: number | null; prize: number; title: boolean }

/** Write down a finished round. Losing it, or winning the final, ends the tournament and pays its prize. */
export function recordCupMatch(s: Player, us: number, them: number): CupResult {
  const cup = bracketToday(s), winner = winnerOf(us, them);
  if (!cup || cup.out || !winner) return { finish: null, prize: 0, title: false };
  cup.scores.push([us, them]);
  if (winner === 'us') cup.won += 1;
  if (winner === 'us' && cup.won < CUP.rounds) return { finish: null, prize: 0, title: false };
  return payOut(s, cup);
}

function payOut(s: Player, cup: Bracket): CupResult {
  cup.out = true;
  const prize = CUP_PRIZES[cup.won], title = cup.won === CUP.rounds;
  s.money += prize;
  s.totalEarned += prize;
  if (title) { s.volleyball.titles += 1; s.volleyball.ball = Math.max(s.volleyball.ball, ballsOwned(s.volleyball.titles) - 1); }
  return { finish: cup.won, prize, title };
}

/** The day is over: a bracket still open pays for how far it got, and is put away. */
export function closeCup(s: Player): number {
  const cup = s.volleyball.cup, prize = cup && !cup.out ? payOut(s, cup).prize : 0;
  s.volleyball.cup = null;
  return prize;
}

/** Ball designs you can play with: the everyday one, and one for each title until they run out. */
export const ballsOwned = (titles: number): number => 1 + Math.min(BALLS.length - 1, titles);
