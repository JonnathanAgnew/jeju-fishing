// Spec 10, part 3 (docs/specs/10-progression-economy-and-achievements.md): life after sailing home.
import { beforeEach, describe, expect, it } from 'vitest';
import v17Save from './fixtures/save-v17.json';
import { fakeScene } from './fakeScene';
import { secretsIn, stringsIn } from './secretWords';
import { CARD_WORDS, KEEPSAKES } from '../src/config/afterData';
import { DAY_LENGTHS, SAVE_KEY } from '../src/config/gameConfig';
import { FISH_TIERS, LEGENDARY, rollSpecies, rollWeightKg, speciesById, speciesOfTier } from '../src/config/fishData';
import * as quietData from '../src/config/quietData';
import { REGULARS, regularById } from '../src/config/regularsData';
import { WEATHER } from '../src/config/weatherData';
import { SAVE_VERSION, state, type GameState } from '../src/state/GameState';
import { SaveSystem } from '../src/state/SaveSystem';
import { legendaryToday, mood, moodPerks, petCat } from '../src/systems/CatCare';
import { dayLength, SeaDay } from '../src/systems/DayClock';
import { festivalOn } from '../src/systems/Festivals';
import { chooseLocation } from '../src/systems/FoodTruck';
import * as golden from '../src/systems/GoldenRetirement';
import { catchValue, RivalBoat, settleRace, type FishView } from '../src/systems/RivalBoat';
import { goAshore } from '../src/systems/TackleBox';
import { initActions, onAction, setSteps } from '../src/ui/actions';
import { gazetteCard } from '../src/ui/dom/gazette';
import { dressPaper } from '../src/ui/ending/paper';
import { withOldBox } from '../src/ui/oldBox';
import { BANNER_AT } from '../src/ui/volleyball/harborCup';
import * as THREE from 'three';
import { CUP_BANNER, FRAMES, WINDOW_FOOT } from '../src/render3d/HarborBackdrop3D';
import { U } from '../src/render3d/kit3d';
import { D } from '../src/ui/paint/pixels';
import { PANE } from '../src/ui/ending/evening';
import { seeded, WeatherDay, weatherForDay } from '../src/systems/Weather';

const { CARDS, SLOW_TIDE } = quietData;
const DONE = { truckOwned: true, sushiOwned: true, boatLevel: 6, rodLevel: 6, rivalsPassed: [0, 1, 2, 3], rating: 4.8, day: 60, money: 9000 };
function sailHome(over: Partial<GameState> = {}): void {
  Object.assign(state, DONE, over);
  goAshore(state);
  state.resumeAt = 'harbor';
}
function loadSave(save: unknown): void {
  localStorage.setItem(SAVE_KEY, JSON.stringify(save));
  expect(SaveSystem.load()).toBe(true);
}
function reload(): void { SaveSystem.save(); state.newGame(); expect(SaveSystem.load()).toBe(true); }
const saveWithout = (...keys: string[]) => JSON.stringify(Object.fromEntries(Object.entries(state.toSave()).filter(([k]) => !keys.includes(k))));

beforeEach(() => { localStorage.clear(); state.newGame(); });

describe('when it starts', () => {
  it('is off until the player has sailed, and stays on through save and load', () => {
    for (const oldBox of ['shut', 'open'] as const) {
      Object.assign(state, DONE, { oldBox });
      golden.setSlowTide(state, true);
      expect([golden.sailedHome(state), golden.slowTideOn(state), golden.todaysCard(state), golden.buyKeepsake(state, 'hat', 1)]).toEqual([false, false, null, false]);
    }
    sailHome();
    golden.setSlowTide(state, true);
    reload();
    expect([golden.sailedHome(state), golden.slowTideOn(state)]).toEqual([true, true]);
  });

  it('shows the small sun on Continue for a save that has sailed, and for no other', () => {
    expect(golden.sailedHome(SaveSystem.peek())).toBe(false);
    for (const oldBox of ['shut', 'open', 'sailed'] as const) {
      state.oldBox = oldBox;
      SaveSystem.save();
      expect(golden.sailedHome(SaveSystem.peek()), oldBox).toBe(oldBox === 'sailed');
    }
  });

  it('changes no money, day, gear, rating or trophy when slow tide goes on', () => {
    sailHome();
    const before = saveWithout('slowTide');
    golden.setSlowTide(state, true);
    expect(saveWithout('slowTide')).toBe(before);
  });
});

describe('slow tide', () => {
  it('ten minutes at sea do not end the day', () => {
    const day = new SeaDay(60, true);
    for (let i = 0; i < 600 * 60; i++) { day.step(1 / 60); expect(day.over).toBe(false); }
    expect(day.atSea).toBeCloseTo(600, 3);
  });

  it('with it off, the day has its usual length', () => {
    for (const { fromDay, seconds } of DAY_LENGTHS) {
      const day = new SeaDay(fromDay);
      let t = 0;
      while (!day.over && t < 1000) { day.step(0.05); t += 0.05; expect(day.rivalsGone).toBe(false); expect(day.weatherLeft).toBe(day.left); }
      expect(t).toBeCloseTo(seconds, 0);
      expect(dayLength(fromDay)).toBe(seconds);
    }
  });

  it('refuses the 41st fish, and only on a day with no clock', () => {
    sailHome();
    golden.setSlowTide(state, true);
    for (let i = 0; i < SLOW_TIDE.fish; i++) { expect(golden.boatFull(state), `fish ${i + 1}`).toBe(false); state.addCatch('sardine'); }
    expect([SLOW_TIDE.fish, golden.boatFull(state)]).toEqual([40, true]);
    golden.setSlowTide(state, false);
    expect(golden.boatFull(state)).toBe(false);
  });

  it('has at most one weather event, starting 30 to 60 seconds in', () => {
    let events = 0;
    for (let n = 3; n < 200; n++) {
      const plan = weatherForDay(n), weather = new WeatherDay(plan), day = new SeaDay(n, true), starts: number[] = [];
      for (let i = 0; i < 600 * 10; i++) { day.step(0.1); if (weather.update(0.1, day.weatherLeft, false) === 'started') starts.push(day.atSea); }
      expect(starts.length).toBe(plan ? 1 : 0);
      for (const at of starts) { events++; expect(at).toBeGreaterThanOrEqual(WEATHER.startLeft[0]); expect(at).toBeLessThanOrEqual(WEATHER.startLeft[1] + 0.11); }
    }
    expect(events).toBeGreaterThan(50);
  });

  it('a rival catches nothing after the usual length, and the race counts only what both had by then', () => {
    sailHome();
    const day = new SeaDay(60, true), rival = RivalBoat.forDay(60, 0);
    const sea = (): FishView[] => Array.from({ length: 12 }, (_, id) => ({ id, tier: 1, species: 'croaker', hooked: false, legendary: false }));
    let last = 0, atPack = -1;
    for (let i = 0; i < 600 * 10; i++) {
      day.step(0.1);
      if (day.rivalsGone && !rival.gone) { rival.packUp(catchValue(state.caught)); atPack = rival.value; }
      if (rival.update(0.1, sea()) !== null) last = day.atSea;
    }
    expect(last).toBeGreaterThan(0);
    expect(last).toBeLessThanOrEqual(day.usual);
    expect([rival.value, rival.target]).toEqual([atPack, null]);
    for (let i = 0; i < 10; i++) state.addCatch('bluefin-tuna');
    expect(settleRace(state, 0, rival.raceValue(catchValue(state.caught)), rival.value).won).toBe(false);
  });
});

describe('Legendaries', () => {
  it('swim on 30% of days after sailing and 15% before, with a Content cat', () => {
    const share = () => {
      const rng = seeded(7);
      let days = 0;
      for (let i = 0; i < 2000; i++) { state.day = LEGENDARY.minDay + i; expect(mood(state)).toBe('content'); if (legendaryToday(state.day, moodPerks(state).legendary, rng, golden.legendaryChance(state))) days++; }
      return days / 2000;
    };
    Object.assign(state, DONE);
    expect(Math.abs(share() - 0.15)).toBeLessThan(0.03);
    sailHome();
    expect(Math.abs(share() - 0.3)).toBeLessThan(0.03);
  });

  it('keep what a happy cat adds', () => {
    sailHome();
    const chance = golden.legendaryChance(state);
    expect([legendaryToday(60, 0.05, () => chance + 0.04, chance), legendaryToday(60, 0, () => chance + 0.04, chance)]).toEqual([true, false]);
  });
});

/** Do what a card asks, through the rules the game itself runs. */
function doWish(): boolean {
  const { wish } = golden.todaysCard(state)!;
  state.startDay();
  const land = (species: string) => { const kg = rollWeightKg(species); return golden.wishAtSea(state, state.addCatch(species), kg); };
  if (wish.kind === 'land' || wish.kind === 'heavy') {
    // Everything of that band the sea could hold today, without the one asked for: the next fish in has to be it.
    const tier = speciesById(wish.species).tier, others = speciesOfTier(tier).map((s) => s.id).filter((id) => id !== wish.species);
    for (let tries = 0; tries < 60; tries++) {
      const next = golden.wishedFish(state, tier, others);
      expect(next).toBe(wish.species);
      if (land(next!)) return true;
    }
    return false;
  }
  if (wish.kind === 'haul') { for (let i = 1; i < wish.count; i++) expect(land(rollSpecies(1).id)).toBe(false); return land('sardine'); }
  if (wish.kind === 'favorite') return land(rollSpecies(state.cravings[0]).id);
  const tier = wish.kind === 'cook' ? wish.tier : 1, plates = wish.kind === 'serve' ? wish.count : 1;
  expect(plates * tier).toBeLessThanOrEqual(state.capacity);
  if (wish.kind === 'place') expect(chooseLocation(state, wish.at)).toBe(true);
  if (wish.kind === 'pet') petCat(state);
  for (let i = 0; i < plates; i++) state.served.push({ tier, species: rollSpecies(tier).id, accuracy: 1, payout: 10, craving: false, doneness: 'Rare', targetDoneness: 'Rare', streak: 1 });
  return golden.wishAtNight(state);
}

describe('postcards', () => {
  it('come from one of the regulars, one a day, the same after a reload', () => {
    sailHome();
    const card = golden.todaysCard(state)!;
    expect(REGULARS.map((r) => r.id)).toContain(card.from);
    expect(golden.todaysCard(state)).toBe(card);
    reload();
    expect(golden.todaysCard(state)).toBe(card);
    state.advanceDay();
    expect(golden.todaysCard(state)!.id).not.toBe(card.id);
  });

  it('three hundred days in a row, each has a wish the player can grant with what they own', () => {
    for (const gear of [{}, { boatLevel: 1, rodLevel: 1, truckOwned: false, sushiOwned: false }]) {
      state.newGame();
      sailHome({ ...gear, day: 6 });
      let festivals = 0;
      for (let i = 0; i < 300; i++) {
        if (festivalOn(state.day)) festivals++;
        const card = golden.todaysCard(state)!;
        expect(golden.canGrant(state, card.wish), card.id).toBe(true);
        expect(doWish(), `day ${state.day}, ${card.id}`).toBe(true);
        expect([state.postcards.granted, state.postcards.album.some((a) => a.id === card.id)]).toEqual([true, true]);
        state.advanceDay();
      }
      expect(festivals).toBeGreaterThan(10);
      const kept = state.postcards.album.map((a) => a.id);
      expect(new Set(kept).size).toBe(kept.length);
      if (state.sushiOwned) expect(kept.length).toBe(CARDS.length);
    }
  });

  it('a granted one joins the album once and changes nothing else', () => {
    sailHome();
    state.postcards = { day: 60, wish: 'haneul-sardine', granted: false, album: [] };
    const before = saveWithout('postcards');
    const fish = { species: 'sardine', tier: 1 as const };
    expect(golden.wishAtSea(state, fish, 0.2)).toBe(false);
    expect(golden.wishAtSea(state, fish, 0.5)).toBe(true);
    expect(golden.wishAtSea(state, fish, 0.5)).toBe(false);
    expect(state.postcards.album).toEqual([{ id: 'haneul-sardine', day: 60 }]);
    expect(golden.wishedFish(state, 1, [])).toBeUndefined();
    expect(saveWithout('postcards')).toBe(before);
    state.day = 90;
    state.postcards = { ...state.postcards, day: 90, granted: false };
    expect(golden.wishAtSea(state, fish, 0.5)).toBe(true);
    expect(state.postcards.album).toEqual([{ id: 'haneul-sardine', day: 60 }]);
  });

  it('an ignored one changes nothing, and cards already kept stay', () => {
    sailHome();
    state.postcards.album = [{ id: 'moon-reef', day: 58 }];
    const before = saveWithout('postcards', 'cravings', 'sea', 'rivalRatings', 'day');
    for (let i = 0; i < 20; i++) { golden.todaysCard(state); expect([golden.wishAtNight(state), state.postcards.granted]).toEqual([false, false]); state.advanceDay(); }
    expect(state.postcards.album).toEqual([{ id: 'moon-reef', day: 58 }]);
    expect(saveWithout('postcards', 'cravings', 'sea', 'rivalRatings', 'day')).toBe(before);
  });

  it('a wish leaves the sea alone before sailing', () => {
    Object.assign(state, DONE, { postcards: { day: 60, wish: 'haneul-sardine', granted: false, album: [] } });
    for (const t of FISH_TIERS) expect(golden.wishedFish(state, t, [])).toBeUndefined();
  });

  it('every card has its words, and the wish names what the rule checks', () => {
    expect(new Set(CARDS.map((c) => c.id)).size).toBe(CARDS.length);
    for (const c of CARDS) {
      const w = CARD_WORDS[c.id];
      expect(w?.wish, c.id).toBeTruthy();
      expect(w.note.length, c.id).toBeLessThanOrEqual(150);
      if (c.wish.kind === 'land' || c.wish.kind === 'heavy') expect(w.wish.toLowerCase(), c.id).toContain(speciesById(c.wish.species).name.toLowerCase());
      if (c.wish.kind === 'heavy') expect(w.wish, c.id).toContain(`${c.wish.kg} kg`);
      if (c.wish.kind === 'haul' || c.wish.kind === 'serve') expect(w.wish, c.id).toContain(['three', 'four', 'five', 'six'][c.wish.count - 3]);
      expect(regularById(c.from)).toBeTruthy();
    }
  });
});

it('a perfect plate of anything grants its wish, but a small plate, always 100%, does not', () => {
  const served = (species: string, accuracy: number) => {
    sailHome();
    state.postcards = { day: state.day, wish: 'baek-perfect', granted: false, album: [] };
    state.served = [{ tier: 1, species, accuracy, payout: 20, craving: false, doneness: 'Medium', targetDoneness: 'Medium', streak: 0 }];
    return golden.wishAtNight(state);
  };
  expect([served('sea-bream', 1), served('shrimp', 1), served('sea-bream', 0.9), served('small-plate', 1)]).toEqual([true, true, false, false]);
});

it('the tournament banner hangs clear of the boathouse window', () => {
  // The window's sill reaches 4 below its glass.
  expect(BANNER_AT.low).toBeGreaterThan(PANE.y + PANE.h + 4);
  const { eye, at, fov } = FRAMES.harbor, camera = new THREE.PerspectiveCamera(fov, 16 / 9, 0.5, 420);
  camera.position.copy(eye);
  camera.lookAt(at);
  camera.updateMatrixWorld();
  const height = (y: number, z: number) => new THREE.Vector3(0, y, z).project(camera).y;
  expect(height(CUP_BANNER.low + BANNER_AT.h * D * U * CUP_BANNER.scale, CUP_BANNER.z)).toBeLessThan(height(WINDOW_FOOT.y, WINDOW_FOOT.z));
});

describe('the Gazette', () => {
  const paper = () => gazetteCard({
    day: state.day, headline: 'News', buzz: 'More news', news: null, festival: null, cup: null, taste: [], trending: null, regular: null,
    forecast: { sea: 'Calm Seas', color: '#fff', seaText: 'Calm', weather: 'Clear' },
  }, () => {});
  const buttons = (el: HTMLElement) => [...el.querySelectorAll('button')].map((b) => b.textContent);

  it('has a button for the album on a sailed save only', () => {
    for (const oldBox of ['shut', 'open'] as const) {
      Object.assign(state, DONE, { oldBox });
      const el = paper(), before = el.innerHTML;
      expect(dressPaper(el, state, () => {}), oldBox).toBeNull();
      expect(el.innerHTML).toBe(before);
    }
    sailHome();
    const el = paper();
    expect(dressPaper(el, state, () => {})).not.toBeNull();
    expect(buttons(el)).toContain('Album');
  });

  it('T turns slow tide on and off, and neither T nor Space gets past the open album', () => {
    sailHome();
    let told = 0, gone = 0;
    const el = paper(), extras = dressPaper(el, state, () => { told++; })!, { scene } = fakeScene();
    document.body.append(el);
    initActions({ padLost: () => {}, padPressed: () => {} });
    setSteps(scene, () => 'fishing.paper');
    onAction(scene, (e) => {
      if (!e.down) return;
      if (e.id === 'slowTide') extras.slowTide(); else if (e.id === 'postcards') extras.postcards(); else if (e.id === 'go') gone++;
    });
    const press = (code: string) => { for (const type of ['keydown', 'keyup']) (document.activeElement ?? window).dispatchEvent(new KeyboardEvent(type, { code, bubbles: true, cancelable: true })); };
    press('KeyT');
    expect(golden.slowTideOn(state)).toBe(true);
    press('KeyT');
    expect(golden.slowTideOn(state)).toBe(false);
    press('Space');
    expect(gone).toBe(1);
    for (const shut of ['Space', 'Escape']) {
      [...el.querySelectorAll('button')].find((b) => b.textContent === 'Album')!.click();
      expect(el.querySelector('.pc-album')).not.toBeNull();
      press('KeyT');
      expect(golden.slowTideOn(state)).toBe(false);
      press(shut);
      expect(el.querySelector('.pc-album'), shut).toBeNull();
      expect(gone, shut).toBe(1);
    }
    expect(told).toBe(2);
    press('Space');
    expect(gone).toBe(2);
    el.remove();
  });

  it('asks for none of its files before the player has sailed', () => {
    let asked = 0;
    const scene = { events: { once: () => { asked++; } } } as unknown as Parameters<typeof withOldBox>[0];
    for (const oldBox of ['shut', 'open'] as const) { state.oldBox = oldBox; withOldBox(scene, () => { asked++; }); }
    expect(asked).toBe(0);
  });
});

describe('keepsakes', () => {
  it('cost what the spec says, once, and change nothing but money and looks', () => {
    expect(KEEPSAKES.map((k) => [k.id, k.cost])).toEqual([['trim', 5000], ['hat', 2000], ['lanterns', 3000]]);
    sailHome({ money: 5000 });
    const before = saveWithout('money', 'keepsakes');
    expect(golden.buyKeepsake(state, 'trim', 5000)).toBe(true);
    expect([state.money, state.keepsakes.trim]).toEqual([0, true]);
    state.money = 9000;
    expect(golden.buyKeepsake(state, 'trim', 5000)).toBe(false);
    state.money = 1999;
    expect(golden.buyKeepsake(state, 'hat', 2000)).toBe(false);
    expect([state.money, saveWithout('money', 'keepsakes')]).toEqual([1999, before]);
  });
});

describe('the secret', () => {
  const GOLDEN = /golden years/i;
  it('no save that has not sailed holds a word of it', () => {
    for (const oldBox of ['shut', 'open'] as const) {
      Object.assign(state, DONE, { oldBox });
      const json = JSON.stringify(state.toSave());
      expect([...secretsIn(json), GOLDEN.test(json)]).toEqual([false]);
    }
  });
  it('the rules every player downloads hold none either', () => {
    expect(stringsIn(quietData).flatMap(secretsIn)).toEqual([]);
    expect(stringsIn(quietData).some((t) => GOLDEN.test(t))).toBe(false);
  });
});

describe('saves', () => {
  it('a v17 save loads with its progress intact and none of this on', () => {
    expect(v17Save.version).toBe(17);
    loadSave(v17Save);
    for (const k of ['day', 'money', 'boatLevel', 'rodLevel', 'rating', 'truckOwned', 'sushiOwned'] as const) expect(state[k], k).toBe((v17Save as Record<string, unknown>)[k]);
    expect([state.slowTide, state.postcards, state.keepsakes]).toEqual([false, golden.emptyPostcards(), golden.emptyKeepsakes()]);
    expect(state.toSave().version).toBe(SAVE_VERSION);
  });

  it('come back exactly as they were', () => {
    sailHome();
    state.rollCravings();
    Object.assign(state, { slowTide: true, keepsakes: { trim: true, hat: false, lanterns: true }, postcards: { day: 60, wish: 'moon-reef', granted: true, album: [{ id: 'moon-reef', day: 60 }] } });
    const before = JSON.stringify(state.toSave());
    reload();
    expect(JSON.stringify(state.toSave())).toBe(before);
  });

  it('drop anything broken, and everything on a save that has not sailed', () => {
    const odd = { slowTide: 'yes', keepsakes: { trim: 1, hat: true, crown: true }, postcards: { day: 60, wish: 'nobody', granted: true, album: [null, { id: 'x', day: 2 }, { id: 'moon-reef', day: 999 }, { id: 'moon-reef', day: 3 }, { id: 'bora-cat', day: 0 }] } };
    loadSave({ ...v17Save, ...odd, day: 60, version: SAVE_VERSION, oldBox: 'sailed' });
    expect(state.slowTide).toBe(false);
    expect(state.keepsakes).toEqual({ trim: false, hat: true, lanterns: false });
    expect(state.postcards).toEqual({ day: 0, wish: null, granted: false, album: [{ id: 'moon-reef', day: 60 }] });
    for (const bad of [null, 7, 'x', []]) { loadSave({ ...v17Save, version: SAVE_VERSION, oldBox: 'sailed', postcards: bad, keepsakes: bad }); expect(state.postcards).toEqual(golden.emptyPostcards()); }
    loadSave({ ...v17Save, version: SAVE_VERSION, oldBox: 'open', slowTide: true, keepsakes: { hat: true }, postcards: { day: 5, wish: 'moon-reef', album: [{ id: 'moon-reef', day: 3 }] } });
    expect([state.slowTide, state.keepsakes.hat, state.postcards]).toEqual([false, false, golden.emptyPostcards()]);
  });
});
