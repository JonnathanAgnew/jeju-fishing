// Spec 09b, part 3 (docs/specs/09b-beach-volleyball-and-tournaments.md): tournament dates, the draw, prizes and the save.
import { beforeEach, describe, expect, it } from 'vitest';
import { fakeScene } from './fakeScene';
import v18Save from './fixtures/save-v18.json';
import { DERBY_EVERY } from '../src/config/derbyData';
import { BALLS, CUP_PRIZES, TEAMS } from '../src/config/volleyballData';
import { GameState, SAVE_VERSION, state } from '../src/state/GameState';
import { migrate } from '../src/state/SaveSystem';
import { festivalOn } from '../src/systems/Festivals';
import { pierActivities } from '../src/systems/PierActivities';
import { raceOnDay } from '../src/systems/RivalBoat';
import { beginPaidMatch } from '../src/systems/Volleyball';
import { ballsOwned, boardFor, bracketToday, cupNews, cupOpen, drawFor, enterCup, isCupDay, nextCupDay, opponentsFor, recordCupMatch } from '../src/systems/VolleyballCup';
import { harborCup, placeHarborCup } from '../src/ui/volleyball/harborCup';

const DAYS = Array.from({ length: 2000 }, (_, i) => i + 1);
const CUPS = DAYS.filter(isCupDay);
const reload = () => { const raw = JSON.parse(JSON.stringify(state.toSave())); state.newGame(); state.fromSave(migrate(raw)); };
/** Win `rounds` rounds of today's tournament, then lose if there's one left. */
const playCup = (rounds: number) => {
  enterCup(state);
  let last = { finish: null as number | null, prize: 0, title: false };
  for (let r = 0; r < 3 && last.finish === null; r++) last = r < rounds ? recordCupMatch(state, 7, 3) : recordCupMatch(state, 4, 7);
  return last;
};

beforeEach(() => { state.newGame(); state.day = CUPS[0]; });

describe('the calendar', () => {
  it('keeps clear of festivals, the day before one, derbies and races', () => {
    for (const d of CUPS) expect([festivalOn(d), festivalOn(d + 1), d % DERBY_EVERY === 0, raceOnDay(d)], `Day ${d}`).toEqual([null, null, false, null]);
  });

  it('starts on Day 15, then every 5 to 10 days', () => {
    expect(CUPS[0]).toBe(15);
    const gaps = CUPS.slice(1).map((d, i) => d - CUPS[i]);
    expect([Math.min(...gaps) >= 5, Math.max(...gaps) <= 10], `${Math.min(...gaps)} to ${Math.max(...gaps)}`).toEqual([true, true]);
    for (const d of DAYS.slice(0, 200)) expect(nextCupDay(d)).toBe(CUPS.find((c) => c > d));
  });

  it('is in the paper the day before, and only then', () => {
    for (const d of DAYS) {
      expect(/tomorrow/.test(cupNews(d) ?? ''), `Day ${d}`).toBe(isCupDay(d + 1));
      expect(/^Today/.test(cupNews(d) ?? ''), `Day ${d}`).toBe(isCupDay(d));
    }
  });
});

describe('the draw', () => {
  it('goes Easy, Medium, Hard, with every team in once, the same all day', () => {
    for (const d of CUPS) {
      expect(opponentsFor(d).map((t) => t.skill)).toEqual(['easy', 'medium', 'hard']);
      expect([...drawFor(d)].sort()).toEqual(['us', ...TEAMS.map((t) => t.id)].sort());
      expect(drawFor(d)).toEqual(drawFor(d));
    }
    expect(new Set(CUPS.map((d) => drawFor(d).join())).size).toBeGreaterThan(10);
  });

  it('shows on the board what has been played, and nothing ahead of you', () => {
    const played = () => boardFor(state.day, bracketToday(state)).map((r) => r.filter((m) => m.winner).length);
    expect(played()).toEqual([0, 0, 0]);
    enterCup(state);
    recordCupMatch(state, 7, 5);
    expect(played()).toEqual([4, 0, 0]);
    recordCupMatch(state, 5, 7);
    expect(played()).toEqual([4, 2, 1]);
    const board = boardFor(state.day, bracketToday(state));
    for (const round of board) for (const m of round) expect(m.winner === m.a ? m.score![0] > m.score![1] : m.score![1] > m.score![0]).toBe(true);
  });
});

describe('a tournament', () => {
  it.each([0, 1, 2, 3])('pays its prize once after %i rounds won, even after a reload', (rounds) => {
    const money = state.money, earned = state.totalEarned;
    expect(playCup(rounds)).toEqual({ finish: rounds, prize: CUP_PRIZES[rounds], title: rounds === 3 });
    expect([state.money, state.totalEarned]).toEqual([money + CUP_PRIZES[rounds], earned + CUP_PRIZES[rounds]]);
    reload();
    expect([cupOpen(state), enterCup(state)]).toEqual([false, null]);
    expect(recordCupMatch(state, 7, 0).prize).toBe(0);
    state.advanceDay();
    expect(state.money).toBe(money + CUP_PRIZES[rounds]);
  });

  it('takes the place of the day’s match, both ways round', () => {
    enterCup(state);
    expect(beginPaidMatch(state)).toBe(false);
    state.newGame();
    state.day = CUPS[1];
    expect(beginPaidMatch(state)).toBe(true);
    expect(enterCup(state)).toBeNull();
  });

  it('only runs on its day', () => {
    state.day = CUPS[0] + 1;
    expect([cupOpen(state), enterCup(state)]).toEqual([false, null]);
  });

  it('waits between rounds, even with the game closed, until you sleep', () => {
    const money = state.money;
    enterCup(state);
    recordCupMatch(state, 7, 4);
    reload();
    expect([bracketToday(state), cupOpen(state)]).toEqual([{ day: 15, won: 1, out: false, scores: [[7, 4]] }, true]);
    recordCupMatch(state, 9, 8);
    expect(state.money).toBe(money);
    state.advanceDay();
    expect([state.volleyball.cup, state.money]).toEqual([null, money + CUP_PRIZES[2]]);
    reload();
    expect(state.money).toBe(money + CUP_PRIZES[2]);
  });

  it('adds a title and a new ball until all of them are yours', () => {
    for (let n = 1; n <= 8; n++) {
      state.day = CUPS[n];
      const had = ballsOwned(state.volleyball.titles);
      playCup(3);
      expect([state.volleyball.titles, ballsOwned(state.volleyball.titles)]).toEqual([n, Math.min(BALLS.length, had + 1)]);
    }
    expect(BALLS).toHaveLength(6);
    playCup(1);
    expect(state.volleyball.titles).toBe(8);
  });

  it('is what the pier shows on its day, until you are out', () => {
    const card = () => pierActivities().find((a) => a.id === 'volleyball')!;
    expect(card()).toMatchObject({ status: 'TOURNAMENT!', tone: 'derby', canOpen: true });
    playCup(1);
    expect(card()).toMatchObject({ status: 'DONE TODAY', canOpen: true });
  });
});

describe('the Harbor', () => {
  it('flies the banner on tournament days only', () => {
    for (const day of DAYS) expect(harborCup({ day, volleyball: { titles: 0 } }).banner, `day ${day}`).toBe(CUPS.includes(day));
  });

  it('draws the banner and the trophy only when there is one', () => {
    const shown = (titles: number, banner: boolean) => {
      const f = fakeScene();
      placeHarborCup(f.scene, { titles, banner });
      return ['cup', 'banner'].filter((k) => f.textures.includes(`harbor-dock-${k}`));
    };
    expect([shown(0, false), shown(2, false), shown(0, true)]).toEqual([[], ['cup'], ['banner']]);
  });
});

describe('the save', () => {
  it('loads one from the version before with its progress, and no titles', () => {
    state.fromSave(migrate(JSON.parse(JSON.stringify(v18Save))));
    for (const k of ['day', 'money', 'boatLevel', 'rodLevel', 'grillLevel', 'rating', 'totalEarned'] as const) expect(state[k], k).toBe(v18Save[k]);
    expect(state.volleyball).toEqual(new GameState().volleyball);
    expect(state.toSave().version).toBe(SAVE_VERSION);
  });

  it('never lets a broken one hand out a prize or a ball', () => {
    const load = (volleyball: unknown) => { state.fromSave(migrate({ ...state.toSave(), day: 15, volleyball })); return state.volleyball; };
    for (const junk of [null, 'junk', 7, { cup: 'x', titles: -3, ball: 99, bestStars: 'many', paidDay: 1e9 }]) {
      const v = load(junk);
      expect([v.titles, v.ball, v.bestStars, v.cup]).toEqual([0, 0, 0, null]);
      expect(v.paidDay).toBeLessThanOrEqual(15);
    }
    expect(load({ cup: { day: 15, won: 3, out: false, scores: [[7, 1], [2, 7], [7, 0]] } }).cup).toEqual({ day: 15, won: 1, out: true, scores: [[7, 1], [2, 7]] });
    expect(load({ cup: { day: 14, won: 2, out: false, scores: [] } }).cup).toBeNull();
  });
});
