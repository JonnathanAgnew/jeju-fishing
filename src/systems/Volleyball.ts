// Beach volleyball, one match: where the ball goes, how a hit is judged, what the partners and the locals do, and the
// score. It draws nothing. The dice are rolled once per hit, and update() stops at every hit on the way, so a match plays
// out the same at any frame rate. Numbers are in config/volleyballData.ts.
import { AIR, COURT, GENTLE_DAYS, HEIGHT, HIT, HOLD, MATCH, MATCH_PAY, SKILLS, SPEED, SPIKE_SWING, STAR_RULES, TEAMS, VOLLEYBALL_DAY, type Stars, type TeamDef } from '../config/volleyballData';
import type { GameState } from '../state/GameState';
import type { Bracket } from './VolleyballCup';
import { daySeed, seeded, type Rng } from './Weather';

export type Side = 'us' | 'them';
export type Grade = 'perfect' | 'good' | 'loose' | 'miss';
type Hit = Exclude<Grade, 'miss'>;
export type Shot = 'serve' | 'dig' | 'set' | 'spike';
export type Aim = 'near' | 'far' | null;
/** You and Nico, and the local who plays at the net and the one behind. */
export type Who = 'you' | 'nico' | 'front' | 'back';
export const sideOf = (w: Who): Side => (w === 'you' || w === 'nico' ? 'us' : 'them');
const other = (s: Side): Side => (s === 'us' ? 'them' : 'us');
/** Which way a side's court lies from the net. */
const dirOf = (s: Side): 1 | -1 => (s === 'us' ? -1 : 1);

/** `late` is seconds after the ring closed (negative before it), `off` pixels from the shadow. */
export function gradeHit(late: number, off: number): Grade {
  const t = Math.abs(late) - 1e-9;
  if (Math.abs(off) > HIT.reach || t > HIT.loose) return 'miss';
  return t <= HIT.perfect ? 'perfect' : t <= HIT.good ? 'good' : 'loose';
}

/** The winner of a score, or null while it is still being played. */
export function winnerOf(us: number, them: number): Side | null {
  const top = Math.max(us, them);
  if (top < MATCH.points || (top < MATCH.most && Math.abs(us - them) < MATCH.lead)) return null;
  return us > them ? 'us' : 'them';
}

export function starsFor(us: number, them: number, perfects: number): Stars {
  if (us <= them) return 0;
  if (us - them < STAR_RULES.clear) return 1;
  return perfects >= STAR_RULES.perfects ? 3 : 2;
}

/** A ball in the air. Positions are pixels from the net, heights pixels over the sand. */
export interface Flight {
  shot: Shot;
  by: Who;
  grade: Hit;
  from: { x: number; up: number };
  /** Where its shadow is waiting, and how high it is when the ring closes. */
  to: { x: number; up: number };
  rise: number;
  /** Seconds since it was hit, and when the ring closes. */
  t: number;
  time: number;
  /** Who hits it next and how. Null when nobody will get it: it lands and the point is over. */
  next: { who: Who; shot: Shot } | null;
  /** Who gets the point when it lands. */
  pointTo: Side;
}

export type MatchEvent =
  | { kind: 'hit'; who: Who; shot: Shot; grade: Grade; x: number; up: number }
  | { kind: 'point'; to: Side; why: 'missed' | 'flew' | 'landed'; x: number }
  | { kind: 'serve'; side: Side }
  | { kind: 'over'; winner: Side };

export interface Player { x: number; goal: number; speed: number; /** Moving left, right, or standing. */ going: -1 | 0 | 1 }

export class VolleyMatch {
  readonly team: TeamDef;
  score: Record<Side, number> = { us: 0, them: 0 };
  /** 'serve' waits for your press for as long as you like. */
  phase: 'serve' | 'rally' | 'point' | 'over' = 'serve';
  server: Side = 'us';
  ball: Flight | null = null;
  players: Record<Who, Player>;
  /** Your Perfect hits. */
  perfects = 0;
  /** Seconds in this phase. */
  clock = 0;
  private stick = 0;
  private pointAt: number | null = null;
  private localServer: 'front' | 'back' = 'back';

  constructor(team: TeamDef, private rng: Rng) {
    this.team = team;
    const run = SKILLS[team.skill].speed, at = (x: number, speed: number): Player => ({ x, goal: x, speed, going: 0 });
    this.players = { you: at(-COURT.serve, SPEED.you), nico: at(-COURT.home.front, SPEED.nico), front: at(COURT.home.front, run), back: at(COURT.home.back, run) };
  }

  get winner(): Side | null { return winnerOf(this.score.us, this.score.them); }
  get stars(): Stars { return starsFor(this.score.us, this.score.them, this.perfects); }
  /** The ball is on its way to you. */
  get yours(): boolean { return this.ball?.next?.who === 'you'; }
  /** Seconds until the ring closes: negative once it has. */
  get closing(): number { return this.ball ? this.ball.time - this.ball.t : 0; }

  /** A press now would hit the ball, well or badly. */
  get inTime(): boolean { const b = this.ball; return !!b && this.yours && b.t >= HIT.guard && gradeHit(-this.closing, this.players.you.x - b.to.x) !== 'miss'; }

  /** Hold a direction, -1 to 1, or let go with 0. A stick tilted halfway walks at half the pace. */
  steer(dir: number): void { this.stick = Math.max(-1, Math.min(1, dir)); if (dir) this.pointAt = null; }
  /** Walk to a spot on the court (pixels from the net), or stop with null. */
  walkTo(x: number | null): void { this.pointAt = x === null ? null : clampWalk(x); }

  /** Where the ball is. */
  ballAt(): { x: number; up: number } {
    const b = this.ball;
    if (!b) { const s = this.server === 'us' ? 'you' : this.localServer; return { x: this.players[s].x + dirOf(this.server) * -7, up: 30 }; }
    const k = b.t / b.time, x = b.from.x + (b.to.x - b.from.x) * Math.min(1, k);
    return { x, up: Math.max(4, b.from.up + (b.to.up - b.from.up) * k + b.rise * 4 * k * (1 - k)) };
  }

  /** Your one button: starts a serve, or swings at a ball that is yours. */
  hit(aim: Aim = null): MatchEvent[] {
    if (this.phase === 'serve') return this.serve(aim);
    const b = this.ball;
    if (this.phase !== 'rally' || !b || b.next?.who !== 'you' || b.t < HIT.guard) return [];
    const grade = gradeHit(b.t - b.time, this.players.you.x - b.to.x);
    if (grade === 'miss') return this.point('them', 'missed');
    if (grade === 'perfect') this.perfects += 1;
    return this.touch('you', b.next.shot, grade, aim);
  }

  update(dt: number): MatchEvent[] {
    const out: MatchEvent[] = [];
    let left = dt;
    while (left > 0 && this.phase !== 'over') {
      const step = Math.min(left, Math.max(0, this.due()));
      this.walk(step);
      this.clock += step;
      if (this.ball) this.ball.t += step;
      left -= step;
      if (this.due() <= 1e-9) out.push(...this.happen());
    }
    return out;
  }

  /** Seconds until something happens by itself. */
  private due(): number {
    if (this.phase === 'point') return MATCH.pause - this.clock;
    if (this.phase !== 'rally' || !this.ball) return Infinity;
    return this.closing + (this.yours ? HIT.loose : 0);
  }

  private happen(): MatchEvent[] {
    if (this.phase === 'point') {
      this.phase = 'serve'; this.clock = 0; this.ball = null;
      return [{ kind: 'serve', side: this.server }];
    }
    const b = this.ball!;
    if (!b.next) return this.point(b.pointTo, b.shot === 'dig' ? 'flew' : 'landed');
    if (b.next.who === 'you') return this.point('them', 'missed');
    return this.touch(b.next.who, b.next.shot, b.shot === 'set' ? b.grade : 'good', null);
  }

  private serve(aim: Aim): MatchEvent[] {
    this.phase = 'rally'; this.clock = 0;
    return this.touch(this.server === 'us' ? 'you' : this.localServer, 'serve', 'good', aim);
  }

  private spot(aim: Aim): number {
    const [a, b] = aim ? COURT.aim[aim] : [COURT.land.near, COURT.land.far];
    return a + (b - a) * this.rng();
  }

  /** Somebody hits the ball. Every hit rolls the same dice in the same order. */
  private touch(who: Who, shot: Shot, grade: Hit, aim: Aim): MatchEvent[] {
    const side = sideOf(who), away = other(side), d = dirOf(side), from = this.ballAt(), off = this.ball?.shot;
    const place = this.spot(aim), luck = this.rng();
    const mate: Who = who === 'you' ? 'nico' : who === 'nico' ? 'you' : who === 'front' ? 'back' : 'front';
    const loose = grade === 'loose' && shot !== 'serve';
    const fly = (x: number, next: Flight['next'], pointTo: Side): void => {
      const time = loose ? AIR.loose[shot as 'dig' | 'set' | 'spike'] : AIR[shot];
      this.ball = { shot, by: who, grade, from, to: { x, up: next ? HEIGHT.hit[next.shot] : 4 }, rise: HEIGHT.rise[shot] + (loose ? HEIGHT.rise.loose : 0), t: 0, time, next, pointTo };
    };
    if (shot === 'dig') {
      const holds = off !== 'spike' || luck < (side === 'us' ? HOLD[grade] : 1);
      if (holds) fly(d * COURT.set, { who: mate, shot: 'set' }, away); else fly(d * COURT.lost, null, away);
    } else if (shot === 'set') fly(d * COURT.spike, { who: mate, shot: 'spike' }, away);
    else {
      const x = -d * place, near = place < COURT.front;
      const taker: Who = away === 'us' ? (near ? 'nico' : 'you') : near ? 'front' : 'back';
      const back = shot === 'serve' || away === 'us' || luck < SKILLS[this.team.skill].returns + SPIKE_SWING[grade];
      fly(x, back ? { who: taker, shot: 'dig' } : null, side);
    }
    this.send(who, shot);
    return [{ kind: 'hit', who, shot, grade, x: from.x, up: from.up }];
  }

  /** Everyone but you heads for where they are needed next. */
  private send(who: Who, shot: Shot): void {
    const b = this.ball!, { nico, front, back } = this.players;
    nico.goal = -COURT.home.front; front.goal = COURT.home.front; back.goal = COURT.home.back;
    if (shot === 'dig' && b.next && who !== 'you') this.players[who].goal = dirOf(sideOf(who)) * COURT.spike;
    // Nobody stands in the way of a spike.
    if (shot === 'set') this.players[who].goal = dirOf(sideOf(who)) * COURT.home.back * (who === 'nico' ? 0.75 : 1);
    if (shot === 'spike' && !b.next && b.to.x > 0) (b.to.x < COURT.front ? front : back).goal = b.to.x;
    if (b.next && b.next.who !== 'you') this.players[b.next.who].goal = b.to.x;
  }

  private walk(dt: number): void {
    let pace = 1;
    for (const [who, p] of Object.entries(this.players) as [Who, Player][]) {
      if (who === 'you') {
        const mine = this.phase === 'rally' || (this.phase === 'serve' && this.server === 'them');
        if (mine && this.stick) pace = Math.abs(this.stick);
        if (mine) p.goal = this.stick ? clampWalk(p.x + this.stick * 1e3) : this.pointAt ?? p.x;
      }
      const gap = p.goal - p.x, move = Math.min(Math.abs(gap), p.speed * dt * (who === 'you' ? pace : 1));
      p.going = Math.abs(gap) < 0.5 ? 0 : gap < 0 ? -1 : 1;
      p.x += Math.sign(gap) * move;
    }
  }

  private point(to: Side, why: 'missed' | 'flew' | 'landed'): MatchEvent[] {
    const x = this.ball!.to.x, out: MatchEvent[] = [{ kind: 'point', to, why, x }];
    this.score[to] += 1;
    this.clock = 0;
    const { you, nico, front, back } = this.players, winner = this.winner;
    if (winner) { this.phase = 'over'; for (const p of Object.values(this.players)) { p.goal = p.x; p.going = 0; } return [...out, { kind: 'over', winner }]; }
    this.phase = 'point';
    if (to === 'them' && this.server === 'us') this.localServer = this.localServer === 'back' ? 'front' : 'back';
    this.server = to;
    you.goal = to === 'us' ? -COURT.serve : -COURT.home.back;
    nico.goal = -COURT.home.front; front.goal = COURT.home.front; back.goal = COURT.home.back;
    if (to === 'them') this.players[this.localServer].goal = COURT.serve;
    return out;
  }
}

const clampWalk = (x: number): number => Math.max(-COURT.walk.far, Math.min(-COURT.walk.near, x));

// ---------- the day's match ----------

/** Who you meet in the day's match, and in its friendlies. */
export function teamForDay(day: number): TeamDef {
  const pool = day < VOLLEYBALL_DAY + GENTLE_DAYS ? TEAMS.filter((t) => t.skill === 'easy') : TEAMS;
  return pool[Math.floor(seeded(daySeed(day, 21))() * pool.length)];
}

/** The match's own dice. `go` tells apart matches on one day. */
export const matchFor = (team: TeamDef, day: number, go: number): VolleyMatch => new VolleyMatch(team, seeded(daySeed(day, 22) + go));

export interface VolleyballState {
  /** The last day whose match or tournament was started. */
  paidDay: number;
  bestStars: Stars;
  titles: number;
  /** The design in use, an index into BALLS. */
  ball: number;
  cup: Bracket | null;
}
export const newVolleyball = (): VolleyballState => ({ paidDay: 0, bestStars: 0, titles: 0, ball: 0, cup: null });

type Holder = Pick<GameState, 'volleyball' | 'day'>;
/** Today's go is spent, which the trophies count as a side game played. */
export function spendGo(s: Holder & Pick<GameState, 'sideActivityDays'>): void { s.volleyball.paidDay = s.sideActivityDays.volleyballDay = s.day; }
export const paidMatchLeft = (s: Holder): boolean => s.volleyball.paidDay !== s.day;
/** The day's match counts from its first serve, so quitting can't play it again. */
export function beginPaidMatch(s: Parameters<typeof spendGo>[0]): boolean {
  if (!paidMatchLeft(s)) return false;
  spendGo(s);
  return true;
}

export type MatchMode = 'paid' | 'friendly' | 'cup';
/** What a finished match is worth. Only the day's match pays here: tournaments pay by finish, friendlies nothing. */
export const cashFor = (mode: MatchMode, stars: Stars): number => (mode === 'paid' ? MATCH_PAY[stars] : 0);

/** Pay for a finished match and keep the best stars. Call once per match. */
export function settleMatch(s: Pick<GameState, 'volleyball' | 'money' | 'totalEarned'>, mode: MatchMode, stars: Stars): number {
  const cash = cashFor(mode, stars);
  s.volleyball.bestStars = Math.max(s.volleyball.bestStars, stars) as Stars;
  s.money += cash;
  s.totalEarned += cash;
  return cash;
}
