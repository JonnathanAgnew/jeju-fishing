// Spec 07 (docs/specs/07-vip-regulars-and-harbor-gazette.md), Part 1: the six regulars.
import { beforeEach, describe, expect, it } from 'vitest';
import v14Save from './fixtures/save-v14.json';
import { secretsIn, stringsIn } from './secretWords';
import { PAINTS } from '../src/config/boatCosmeticsData';
import { BREEDS } from '../src/config/catCosmeticsData';
import { SAVE_KEY } from '../src/config/gameConfig';
import { FAVORITE_KINDS, RANKS, REGULARS, REGULAR_VISITS, regularById, type RegularId } from '../src/config/regularsData';
import { REGULAR_WORDS } from '../src/config/regularsText';
import { state, type CaughtFish } from '../src/state/GameState';
import { SaveSystem } from '../src/state/SaveSystem';
import { FoodTruckNight, type TruckGuest } from '../src/systems/FoodTruck';
import { arrivalLine, catLine, nextRegular, paintFamily, rankOf, recordVisit, seatRegular, servedLine, truckLine, wallOf, type VisitFacts } from '../src/systems/Regulars';
import { SushiNight, type SushiGuest } from '../src/systems/SushiCounter';
import { packLook, weathered } from '../src/systems/TruckLook';
import { seeded } from '../src/systems/Weather';
import { besideBubble, bubbleSpan } from '../src/ui/regulars/bubbleSpot';
import { WALL_AT, wallItemAt, wallSpots } from '../src/ui/regulars/wallArt';

function loadSave(save: unknown): boolean {
  localStorage.setItem(SAVE_KEY, JSON.stringify(save));
  return SaveSystem.load();
}
const fish = (species: string, tier: CaughtFish['tier'], id = 1): CaughtFish => ({ id, tier, species });
const cooler = () => [fish('sardine', 1, 1), fish('red-tilefish', 2, 2), fish('sea-bream', 3, 3), fish('grouper', 4, 4), fish('yellowtail', 3, 5)];
const facts = (f: Partial<VisitFacts> = {}): VisitFacts => ({ species: ['sardine'], fruits: [], drink: null, perfect: false, burnt: false, pay: 10, ...f });
/** Everything this regular loves on one perfect plate. */
const best = (id: RegularId): VisitFacts => facts({ species: [regularById(id).fish], fruits: [regularById(id).fruit], perfect: true });
const line = (species: string[]) => species.map((s, i) => ({ name: `Guest ${i}`, fish: s, regular: undefined as RegularId | undefined }));
const visitTonight = (guests: ReturnType<typeof line>, rng = seeded(state.day)) => seatRegular(state, guests, (g) => [g.fish], rng);

beforeEach(() => { localStorage.clear(); state.newGame(); state.day = 20; });

describe('who visits', () => {
  it('nobody before Day 5, then one a night', () => {
    for (let day = 1; day <= 30; day++) {
      state.day = day;
      const guests = line(['sardine', 'grouper', 'sea-bream']);
      visitTonight(guests);
      expect(guests.filter((g) => g.regular).length, `day ${day}`).toBe(day < REGULAR_VISITS.firstDay ? 0 : 1);
    }
  });

  it('all six appear once in every round of six, and nobody comes two nights running', () => {
    const visits: RegularId[] = [];
    for (let i = 0; i < 600; i++) { state.day = 5 + i; visits.push(visitTonight(line(['sardine', 'grouper']))!); }
    for (let i = 0; i < visits.length; i += 6) expect(new Set(visits.slice(i, i + 6)).size, `round ${i / 6}`).toBe(6);
    for (let i = 1; i < visits.length; i++) expect(visits[i]).not.toBe(visits[i - 1]);
  });

  it('the one the paper hints at is the one who comes, across a save and load', () => {
    const hinted = nextRegular(state, seeded(4));
    SaveSystem.save();
    state.newGame();
    SaveSystem.load();
    expect(visitTonight(line(['sardine']))).toBe(hinted);
  });

  it('a night with no guests leaves the round alone', () => {
    const next = nextRegular(state, seeded(1));
    expect(visitTonight([])).toBeNull();
    expect(nextRegular(state, seeded(2))).toBe(next);
  });

  it('Ha-neul is the last guest of the night', () => {
    for (let i = 0; i < 40; i++) {
      state.regularRound = ['haneul', 'moon'];
      const guests = line(['jeju-mackerel', 'grouper', 'sardine', 'sea-bream']);
      visitTonight(guests, seeded(i));
      expect(guests[guests.length - 1].regular).toBe('haneul');
    }
  });

  it.each(['truck', 'sushi'] as const)('the same number of guests come with and without a regular at the %s', (place) => {
    state.cooler = cooler();
    const night = () => (place === 'truck' ? new FoodTruckNight(state, seeded(7)) : new SushiNight(state, seeded(7)));
    state.day = 4;
    const without = night();
    state.day = 5;
    const withOne = night();
    expect(withOne.total).toBe(without.total);
    expect(withOne.queue.length).toBe(without.queue.length);
    expect((withOne.queue as { regular?: RegularId }[]).filter((g) => g.regular)).toHaveLength(1);
  });

  it('orders their favorite when it is in the cooler, and always something that is', () => {
    for (const r of REGULARS) for (let i = 0; i < 20; i++) {
      state.cooler = i % 2 ? cooler() : [...cooler(), fish(r.fish, 2, 9)];
      state.regularRound = [r.id];
      const night = new FoodTruckNight(state, seeded(i));
      const guest = night.queue.find((g) => g.regular)!;
      const { filling } = guest.order;
      const ordered = filling.kind === 'fish' ? filling.fish : null;
      if (state.cooler.some((f) => f.species === r.fish)) expect(ordered?.species, r.id).toBe(r.fish);
      if (ordered) expect(state.cooler).toContain(ordered);
      expect(night.queue.filter((g) => g.order.filling.kind === 'fish')).toHaveLength(state.cooler.length);
    }
  });

  it('asks for their own drink once there is a Full Bar, and for none without one', () => {
    state.cooler = cooler();
    for (const bar of [true, false]) {
      state.hasFullBar = bar;
      state.regularRound = ['elder'];
      const guest = new SushiNight(state, seeded(3)).queue.find((g) => g.regular)!;
      expect(guest.drink).toEqual(bar ? { id: 'highball', zeroProof: true } : null);
    }
  });

  it('ten minutes of waiting changes no guest and no order', () => {
    state.cooler = cooler();
    for (const night of [new FoodTruckNight(state, seeded(2)), new SushiNight(state, seeded(2))]) {
      for (let i = 0; i < 3; i++) night.seatNext(i);
      const before = JSON.stringify([night.seats, night.queue]);
      expect(before).toContain('"regular"');
      for (let t = 0; t < 600; t += 0.05) night.update(0.05);
      expect(JSON.stringify([night.seats, night.queue])).toBe(before);
    }
  });
});

describe('friendship', () => {
  it('each of the four points counts once a visit', () => {
    const moon = regularById('moon');
    const points = (f: Partial<VisitFacts>) => { state.regulars = {}; return recordVisit(state, 'moon', facts(f)).points; };
    expect(points({})).toBe(1);
    expect(points({ species: [moon.fish] })).toBe(2);
    expect(points({ species: [moon.fish, moon.fish, moon.fish] })).toBe(2);
    expect(points({ fruits: ['mango', moon.fruit] })).toBe(2);
    expect(points({ drink: moon.drink })).toBe(2);
    expect(points({ fruits: [moon.fruit], drink: moon.drink })).toBe(2);
    expect(points({ drink: { ...moon.drink, zeroProof: true } })).toBe(1);
    expect(points({ perfect: true })).toBe(2);
    expect(points({ species: [moon.fish], fruits: [moon.fruit], perfect: true })).toBe(4);
  });

  it('ranks arrive at exactly 2, 5, 9, 13 and 18 points', () => {
    expect(RANKS.map((r) => r.points)).toEqual([2, 5, 9, 13, 18]);
    const at = Array.from({ length: 21 }, (_, p) => rankOf(p));
    expect(at).toEqual([0, 0, 1, 1, 1, 2, 2, 2, 2, 3, 3, 3, 3, 4, 4, 4, 4, 4, 5, 5, 5]);
    let last = 0;
    for (let i = 0; i < 20; i++) {
      const v = recordVisit(state, 'sora', facts());
      expect(v.rankUp).toBe(v.rank > last ? v.rank : null);
      last = v.rank;
    }
    expect(last).toBe(5);
  });

  it('nothing lowers it: an imperfect plate, a Burnt plate or a night of not being served', () => {
    state.regulars = { baek: { points: 13, found: ['fish'] } };
    recordVisit(state, 'baek', facts());
    expect(state.regulars.baek!.points).toBe(14);
    recordVisit(state, 'baek', facts({ burnt: true, pay: 0, species: ['grouper'] }));
    expect(state.regulars.baek!.points).toBe(15);
    state.regularRound = ['baek', 'moon'];
    visitTonight(line(['sardine']));
    state.startDay();
    expect(state.regulars.baek).toEqual({ points: 15, found: ['fish'] });
    expect(state.regularRound).not.toContain('baek');
  });

  it('a small plate with a Jeju Mackerel gives Ha-neul 2 points: served and favorite', () => {
    const guest: SushiGuest = { name: 'Ha-neul', regular: 'haneul', drink: null, order: { kind: 'small', fish: [fish('sardine', 1, 1), fish('jeju-mackerel', 1, 2)] } };
    const night = new SushiNight(state, () => 0.5);
    night.queue.splice(0, night.queue.length, guest);
    night.seatNext(0);
    expect(night.serve(0, { tightPack: false })?.visit?.points).toBe(2);
    expect(state.regulars.haneul).toEqual({ points: 2, found: ['fish'] });
  });

  it('a favorite is found once it has been served', () => {
    recordVisit(state, 'bora', facts());
    expect(state.regulars.bora!.found).toEqual([]);
    expect(recordVisit(state, 'bora', facts({ fruits: ['mango'] })).found).toEqual(['fruit']);
    expect(recordVisit(state, 'bora', best('bora')).found).toEqual(['fish']);
    expect(recordVisit(state, 'bora', facts({ drink: regularById('bora').drink })).found).toEqual(['drink']);
    expect(state.regulars.bora!.found.sort()).toEqual([...FAVORITE_KINDS].sort());
  });
});

describe('tips', () => {
  const bream: TruckGuest = { name: 'Baek', regular: 'baek', order: { filling: { kind: 'fish', fish: fish('sea-bream', 3) }, sauce: 'Remoulade', garnish: 'Slaw' } };
  const serve = () => {
    const night = new FoodTruckNight(state, () => 0.5);
    night.queue.splice(0, night.queue.length, bream);
    night.seatNext(0);
    night.fill(0); night.sauce(0, 'Remoulade'); night.garnish(0, 'Slaw');
    return night.serve(0, { tightPack: false, smoothie: false })!;
  };

  it('a $132 plate for a Good friend totals $142, with the tip on its own receipt line', () => {
    state.cravings = [3];
    state.regulars = { baek: { points: 13, found: [] } };
    const plate = serve();
    expect([plate.pay, plate.regular, plate.total]).toEqual([132, 10, 142]);
    expect(state.ledger.regularTips).toEqual({ count: 1, tipEarned: 10 });
    expect(state.served[0].payout).toBe(142);
  });

  it('are $5 from Regular, $10 from Good friend and $15 from Family, on paid plates only', () => {
    const tip = (points: number, f: Partial<VisitFacts> = {}) => { state.regulars = { moon: { points: points - 1, found: [] } }; return recordVisit(state, 'moon', facts(f)).tip; };
    expect([2, 4, 5, 9, 12, 13, 17, 18, 40].map((p) => tip(p))).toEqual([0, 0, 5, 5, 5, 10, 10, 15, 15]);
    expect(tip(18, { burnt: true, pay: 0 })).toBe(0);
  });
});

describe('what they say', () => {
  const painted = (hull: number) => { const p = weathered(); p.colors.fill(hull); p.wear.fill(0); return packLook(p); };

  it('every regular has a line for every truck paint, for a weathered truck, for no truck and for every cat breed', () => {
    for (const { id } of REGULARS) {
      expect(truckLine(id, false, null)).toBe(REGULAR_WORDS[id].truck.none);
      expect(truckLine(id, true, null)).toBe(REGULAR_WORDS[id].truck.rust);
      for (const p of PAINTS) {
        const said = truckLine(id, true, painted(p.hull));
        expect(said, `${id}, ${p.name}`).toContain(p.name.toLowerCase());
        expect(said).not.toMatch(/[{}]/);
      }
      for (const b of BREEDS) expect(catLine(id, b.id), `${id}, ${b.id}`).toBeTruthy();
      expect(new Set(BREEDS.map((b) => catLine(id, b.id))).size).toBe(BREEDS.length);
    }
    expect(new Set(PAINTS.map((p) => paintFamily(p.hull))).size).toBe(5);
  });

  it('never leaves a blank unfilled, whatever comes up', () => {
    state.truckOwned = true;
    state.lastSurfboard = { shape: 'longboard', baseColor: '#fff', stripeColor: '#000', decal: 'stripe', fins: 'single' };
    for (const { id } of REGULARS) for (const points of [0, 2, 18]) {
      state.regulars = { [id]: { points, found: [] } };
      const said = Array.from({ length: 200 }, (_, i) => arrivalLine(state, id, seeded(i)));
      for (const s of said) { expect(s).toBeTruthy(); expect(s).not.toMatch(/[{}]|undefined/); }
      expect(said.some((s) => Object.values(REGULAR_WORDS[id].hints).includes(s)), `${id} hints at ${points} points`).toBe(points >= 2);
    }
  });

  it('stops hinting at a favorite once it is found', () => {
    state.regulars = { sora: { points: 9, found: ['fish', 'fruit'] } };
    const said = Array.from({ length: 300 }, (_, i) => arrivalLine(state, 'sora', seeded(i)));
    const { hints } = REGULAR_WORDS.sora;
    expect([said.includes(hints.fish), said.includes(hints.fruit), said.includes(hints.drink)]).toEqual([false, false, true]);
  });

  it('answers the plate they got', () => {
    const w = REGULAR_WORDS.baek, said = (f: Partial<VisitFacts>) => servedLine('baek', facts(f), seeded(1));
    expect(said({ burnt: true, pay: 0 })).toBe(w.burnt);
    expect(w.favorite).toContain(said({ species: ['grouper'], perfect: true }));
    expect(w.perfect).toContain(said({ perfect: true }));
    expect(w.thanks).toContain(said({}));
  });

  it('gives nothing away', () => {
    expect(stringsIn(REGULAR_WORDS).flatMap(secretsIn)).toEqual([]);
  });
});

describe('the wall', () => {
  it('a note hangs from rank 1, a Polaroid from 3 and a keepsake from 5, the same at all three locations', () => {
    expect(wallOf(state)).toEqual([]);
    state.regulars = { sora: { points: 18, found: [] }, moon: { points: 2, found: [] }, elder: { points: 1, found: [] } };
    const wall = wallOf(state);
    expect(wall).toEqual([{ id: 'moon', kind: 'note' }, { id: 'sora', kind: 'note' }, { id: 'sora', kind: 'polaroid' }, { id: 'sora', kind: 'keepsake' }]);
    state.truckOwned = state.sushiOwned = true;
    for (const place of ['grill', 'truck', 'sushi'] as const) { state.tonightLocation = place; expect(wallOf(state)).toEqual(wall); }
  });

  it('a visit reports everything it brings, even when it jumps past a rank', () => {
    const why = 'ROOT CAUSE: looking only at the rank reached misses gifts of the ranks skipped. FIX: compare wallOf() before and after the visit.';
    state.regulars = { moon: { points: 1, found: [] } };
    expect(recordVisit(state, 'moon', best('moon')), why).toMatchObject({ rankUp: 2, hung: [{ id: 'moon', kind: 'note' }] });
    expect(recordVisit(state, 'moon', facts()).hung).toEqual([]);
  });

  it('clicking any item on the wall finds that item, however full the wall is', () => {
    for (const place of ['grill', 'truck', 'sushi'] as const) {
      for (const points of [2, 9, 18]) {
        for (let friends = 1; friends <= REGULARS.length; friends++) {
          state.regulars = Object.fromEntries(REGULARS.slice(0, friends).map((r) => [r.id, { points, found: [] }]));
          const items = wallOf(state), spots = wallSpots(place, items), { w, h } = WALL_AT[place];
          spots.forEach((s, i) => {
            const x = s.x + s.w / 2, y = s.y + s.h / 2;
            expect(x > 0 && x < w && y > 0 && y < h, `${place}: item ${i} hangs off the wall`).toBe(true);
            expect(wallItemAt(place, items, x, y), `${place}, ${items.length} items. ROOT CAUSE: the click and the painting disagree on where things hang. FIX: both use wallSpots().`).toBe(i);
          });
        }
      }
    }
  });
});

describe('the speech bubble', () => {
  it('never covers a tip that pops up at any seat', () => {
    const SEAT_X = [84, 240, 396];
    for (const seat of [0, 1, 2] as const) for (const at of SEAT_X) for (const w of [30, 48, 66]) {
      const [left, right] = bubbleSpan(seat), x = besideBubble(seat, at, w);
      expect(x + w / 2 <= left || x - w / 2 >= right, `a tip ${w} wide at ${at}, bubble at seat ${seat}`).toBe(true);
      expect(x - w / 2 >= 0 && x + w / 2 <= 480).toBe(true);
      expect(Math.abs(x - at)).toBeLessThanOrEqual(w / 2 + 20);
    }
    expect(besideBubble(null, 84, 48)).toBe(84);
  });
});

describe('the save', () => {
  it('a save from the version before loads with its progress intact and no friendships', () => {
    expect(v14Save.version).toBe(14);
    expect(loadSave(v14Save)).toBe(true);
    expect([state.day, state.money, state.boatLevel, state.rodLevel, state.grillLevel]).toEqual([v14Save.day, v14Save.money, v14Save.boatLevel, v14Save.rodLevel, v14Save.grillLevel]);
    expect(state.scenesSeen).toEqual(v14Save.scenesSeen);
    expect([state.regulars, state.regularRound, state.gazette.day, state.gazette.news]).toEqual([{}, [], 0, []]);
  });

  it('keeps friendships and the round, and repairs broken ones', () => {
    state.regulars = { sora: { points: 7, found: ['fish'] } };
    state.regularRound = ['elder', 'moon'];
    SaveSystem.save();
    state.newGame();
    SaveSystem.load();
    expect([state.regulars, state.regularRound]).toEqual([{ sora: { points: 7, found: ['fish'] } }, ['elder', 'moon']]);
    const save = state.toSave();
    for (const bad of [null, 'junk', 7, [], { sora: null, moon: { points: -4, found: 'x' }, ghost: { points: 9, found: [] }, bora: { points: 3.7, found: ['fish', 'fish', 'hat'] } }]) {
      expect(loadSave({ ...save, regulars: bad, regularRound: bad })).toBe(true);
      expect(Object.keys(state.regulars).every((id) => REGULARS.some((r) => r.id === id))).toBe(true);
      if (state.regulars.bora) expect(state.regulars.bora).toEqual({ points: 3, found: ['fish'] });
      expect(state.regulars.moon?.points ?? 0).toBe(0);
      expect(state.regularRound).toEqual([]);
    }
    loadSave({ ...save, regularRound: ['moon', 'moon', 'ghost', 'sora'] });
    expect(state.regularRound).toEqual(['moon', 'sora']);
  });
});
