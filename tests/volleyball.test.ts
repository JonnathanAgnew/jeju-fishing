// Spec 09b, parts 1 and 2 (docs/specs/09b-beach-volleyball-and-tournaments.md): a match, its rewards and the pier entry.
import { beforeEach, describe, expect, it } from 'vitest';
import { AIR, COURT, HIT, MATCH, MATCH_PAY, TEAMS, type SkillId, type Stars } from '../src/config/volleyballData';
import { state } from '../src/state/GameState';
import { pierActivities, PIER_UNLOCKS } from '../src/systems/PierActivities';
import { beginPaidMatch, cashFor, gradeHit, paidMatchLeft, settleMatch, starsFor, teamForDay, VolleyMatch, winnerOf, type MatchEvent } from '../src/systems/Volleyball';
import { seeded } from '../src/systems/Weather';

const team = (skill: SkillId) => TEAMS.find((t) => t.skill === skill)!;

/** Plays a whole match in steps of `dt`, or straight from hit to hit. Every hit is made `late` seconds after the ring closes. */
function play(m: VolleyMatch, late: number, dt = 0, watch?: (m: VolleyMatch, e: MatchEvent[]) => void): VolleyMatch {
  const tell = (e: MatchEvent[]) => watch?.(m, e);
  for (let i = 0; m.phase !== 'over'; i++) {
    if (i > 1e6) throw new Error('The match never ends');
    if (m.phase === 'serve') tell(m.hit());
    if (m.yours) m.walkTo(m.ball!.to.x);
    const mine = m.yours, due = m.closing + late;
    if (mine && due <= 1e-9) { tell(m.hit()); continue; }
    const next = m.phase === 'rally' ? due - (mine ? 0 : late) : MATCH.pause;
    tell(m.update(dt || Math.max(1e-6, next)));
  }
  return m;
}
const share = (skill: SkillId, late: number, n: number) => {
  let won = 0;
  for (let seed = 0; seed < n; seed++) if (play(new VolleyMatch(team(skill), seeded(seed * 7919 + 13)), late).winner === 'us') won += 1;
  return won / n;
};

beforeEach(() => { state.newGame(); });

describe('a hit', () => {
  it('is judged by how far it is from the ring closing, early or late', () => {
    for (const sign of [1, -1]) {
      expect([0, 0.08, 0.081, 0.18, 0.181, 0.32, 0.33].map((t) => gradeHit(sign * t, 0))).toEqual(['perfect', 'perfect', 'good', 'good', 'loose', 'loose', 'miss']);
    }
  });

  it('reaches 28 pixels and no further', () => {
    for (const sign of [1, -1]) expect([28, 29].map((off) => gradeHit(0, sign * off))).toEqual(['perfect', 'miss']);
  });

  it('costs the point when it misses, and nothing when it is a second press of the same one', () => {
    const m = new VolleyMatch(team('easy'), seeded(3));
    m.server = 'them';
    m.hit();
    while (!m.yours) { if (m.phase === 'serve') m.hit(); m.update(0.05); }
    m.ball!.t = 0;
    expect(m.hit()).toEqual([]);
    expect(m.phase).toBe('rally');
    m.ball!.t = HIT.guard + 0.01;
    expect(m.hit()).toMatchObject([{ kind: 'point', to: 'them', why: 'missed' }]);
    expect(m.score.them).toBeGreaterThan(0);
  });

  it('is a miss when nobody presses', () => {
    const m = new VolleyMatch(team('easy'), seeded(3)), seen: MatchEvent[] = [];
    for (let i = 0; i < 4000 && !seen.some((e) => e.kind === 'point' && e.why === 'missed'); i++) { if (m.phase === 'serve') m.hit(); seen.push(...m.update(0.05)); }
    expect(seen.find((e) => e.kind === 'point' && e.why === 'missed')).toMatchObject({ to: 'them' });
  });
});

describe('one touch that both moves and hits', () => {
  it('is a hit only when the ring is closing and you are in reach, so touching the shadow early never costs the point', () => {
    let early = 0, hits = 0;
    for (let seed = 0; seed < 100; seed++) {
      const m = new VolleyMatch(team('easy'), seeded(seed));
      m.hit();
      for (let i = 0; i < 600 && !m.yours && m.phase === 'rally'; i++) m.update(1 / 60);
      if (!m.yours) continue;
      const to = m.ball!.to.x;
      while (m.yours && !m.inTime) { m.walkTo(to); m.update(1 / 60); early += 1; }
      expect(Math.abs(m.closing)).toBeLessThanOrEqual(HIT.loose);
      expect(Math.abs(m.players.you.x - to)).toBeLessThanOrEqual(HIT.reach);
      expect(m.hit().some((e) => e.kind === 'point' && e.why === 'missed')).toBe(false);
      hits += 1;
    }
    expect(Math.min(early, hits)).toBeGreaterThan(20);
  });
});

describe('a match', () => {
  it('ends at 7, two clear, and by 9 at the latest', () => {
    expect([[7, 5], [7, 6], [8, 6], [8, 7], [9, 7], [9, 8], [6, 0], [5, 7], [8, 9]].map(([a, b]) => winnerOf(a, b))).toEqual(['us', null, 'us', null, 'us', 'us', null, 'them', 'them']);
    for (let seed = 0; seed < 300; seed++) {
      const m = play(new VolleyMatch(team('medium'), seeded(seed)), 0.12), top = Math.max(m.score.us, m.score.them), low = Math.min(m.score.us, m.score.them);
      expect(top <= MATCH.most && (top === MATCH.most || top - low >= MATCH.lead), JSON.stringify(m.score)).toBe(true);
    }
  });

  it('never sends you a ball you cannot reach', () => {
    let balls = 0;
    const spots = [-COURT.walk.near, -COURT.walk.far];
    for (let seed = 0; balls < 10_000; seed++) {
      play(new VolleyMatch(TEAMS[seed % TEAMS.length], seeded(seed)), 0.12, 0, (m, events) => {
        if (!events.some((e) => e.kind === 'hit') || !m.ball) return;
        expect(m.ball.time).toBeGreaterThanOrEqual(AIR.min);
        if (!m.yours) return;
        balls += 1;
        for (const from of spots) expect(Math.abs(m.ball.to.x - from) - m.players.you.speed * m.ball.time, `from ${from} to ${m.ball.to.x}`).toBeLessThanOrEqual(HIT.reach);
      });
    }
  });

  it('has the partners and the locals standing where they hit', () => {
    const far: string[] = [], was = { you: 0, nico: 0, front: 0, back: 0 };
    let hits = 0;
    for (let seed = 0; seed < 300; seed++) {
      let ball = 0;
      play(new VolleyMatch(TEAMS[seed % TEAMS.length], seeded(seed)), -0.15, 1 / 60, (m, events) => {
        for (const e of events) {
          if (e.kind !== 'hit' || e.shot === 'serve') continue;
          hits += 1;
          if (!(Math.abs(was[e.who] - ball) <= HIT.reach)) far.push(`${e.who} ${e.shot} ${was[e.who]} for ${ball}`);
        }
        for (const who of ['you', 'nico', 'front', 'back'] as const) was[who] = m.players[who].x;
        ball = m.ball?.to.x ?? 0;
      });
    }
    expect(far).toEqual([]);
    expect(hits).toBeGreaterThan(10_000);
  }, 60_000);

  it('plays out the same at 30, 60 and 144 frames a second', () => {
    for (let seed = 0; seed < 40; seed++) {
      const [a, b, c] = [30, 60, 144].map((fps) => play(new VolleyMatch(TEAMS[seed % TEAMS.length], seeded(seed)), 0.1, 1 / fps));
      expect([b.score, c.score, b.perfects, c.perfects]).toEqual([a.score, a.score, a.perfects, a.perfects]);
    }
  });

  it('is won as often as each skill should allow', () => {
    const n = 5000, easy = share('easy', 0.12, n), medium = share('medium', 0.12, n), hard = share('hard', 0.12, n), perfect = share('hard', 0, n);
    const all = JSON.stringify({ easy, medium, hard, perfect });
    expect(easy >= 0.85 && easy <= 0.96, all).toBe(true);
    expect(medium >= 0.65 && medium <= 0.8, all).toBe(true);
    expect(hard >= 0.36 && hard <= 0.52, all).toBe(true);
    expect(perfect, all).toBeGreaterThanOrEqual(0.9);
  }, 60_000); // 20,000 matches

  it('waits as long as you like before a serve', () => {
    for (const server of ['us', 'them'] as const) {
      const m = new VolleyMatch(team('hard'), seeded(5));
      m.server = server;
      m.update(5);
      const before = JSON.stringify([m.score, m.phase, m.server, m.ball, m.players]);
      for (let i = 0; i < 600; i++) expect(m.update(1)).toEqual([]);
      expect(JSON.stringify([m.score, m.phase, m.server, m.ball, m.players])).toBe(before);
    }
  });

  it('puts an aimed spike on the part of the court you held toward', () => {
    let near = 0, far = 0;
    for (let seed = 0; seed < 200; seed++) for (const aim of ['near', 'far'] as const) {
      const m = new VolleyMatch(team('easy'), seeded(seed));
      m.hit(aim);
      if (m.ball!.to.x < COURT.front) near += Number(aim === 'near'); else far += Number(aim === 'far');
    }
    expect([near, far]).toEqual([200, 200]);
  });
});

describe('rewards', () => {
  const rows: [number, number, number, Stars, number][] = [[4, 7, 9, 0, 10], [8, 6, 9, 1, 25], [7, 4, 4, 2, 35], [7, 4, 5, 3, 45]];

  it.each(rows)('%i-%i with %i Perfect hits is %i stars and $%i, once a day', (us, them, perfects, stars, cash) => {
    state.day = 12;
    const money = state.money, earned = state.totalEarned;
    expect(starsFor(us, them, perfects)).toBe(stars);
    expect(MATCH_PAY[stars]).toBe(cash);
    expect(beginPaidMatch(state)).toBe(true);
    expect(settleMatch(state, 'paid', stars)).toBe(cash);
    expect([state.money, state.totalEarned]).toEqual([money + cash, earned + cash]);
    expect([paidMatchLeft(state), beginPaidMatch(state)]).toEqual([false, false]);
    state.day = 13;
    expect(paidMatchLeft(state)).toBe(true);
  });

  it('pays nothing for a friendly, and still keeps the best stars', () => {
    const money = state.money;
    expect(settleMatch(state, 'friendly', 3)).toBe(0);
    expect(cashFor('cup', 3)).toBe(0);
    settleMatch(state, 'friendly', 1);
    expect([state.money, state.volleyball.bestStars]).toEqual([money, 3]);
  });

  it('never costs rating, gear or a day to lose', () => {
    const kept = () => [state.rating, state.day, state.boatLevel, state.rodLevel, state.grillLevel, state.rivalRatings];
    const before = JSON.stringify(kept());
    beginPaidMatch(state);
    settleMatch(state, 'paid', 0);
    expect(JSON.stringify(kept())).toBe(before);
  });
});

describe('at the pier', () => {
  const card = () => pierActivities().find((a) => a.id === 'volleyball')!;

  it('opens on Day 10, when nothing else does', () => {
    expect(PIER_UNLOCKS.filter((u) => u.day === 10).map((u) => u.id)).toEqual(['volleyball']);
    expect(PIER_UNLOCKS.every((u) => u.day <= 10)).toBe(true);
    state.day = 9;
    expect(card()).toMatchObject({ canOpen: false, tone: 'locked' });
    state.day = 10;
    expect(card()).toMatchObject({ canOpen: true, tone: 'play' });
  });

  it('stays open for friendlies once the day is paid', () => {
    state.day = 11;
    beginPaidMatch(state);
    expect(card()).toMatchObject({ canOpen: true, tone: 'done' });
  });

  it('starts you off against an Easy pair', () => {
    for (const day of [10, 11, 12]) expect(teamForDay(day).skill).toBe('easy');
    expect(new Set(Array.from({ length: 60 }, (_, i) => teamForDay(20 + i).id)).size).toBe(TEAMS.length);
  });
});
