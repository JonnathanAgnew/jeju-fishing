// Spec 06 (docs/specs/06-storyline-cutscenes-and-truck-studio.md): the three story scenes, when they play, and the replay list.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import v13Save from './fixtures/save-v13.json';
import { fakeScene, texturesIn } from './fakeScene';
import { secretsIn, stringsIn } from './secretWords';
import { SAVE_KEY } from '../src/config/gameConfig';
import { CUTSCENES, CUTSCENE_ORDER, LETTER_LINES, MARKET, SKIP_GRACE_SEC, type CutsceneId } from '../src/config/storyData';
import { SUSHI } from '../src/config/sushiData';
import { TRUCK } from '../src/config/truckData';
import { state } from '../src/state/GameState';
import { SaveSystem } from '../src/state/SaveSystem';
import { AFTER, beatsOf, beginRun, buyLocation, continueTo, CutscenePlayer, fisherReady, listingPrice, sceneSec, stageAt, unlockedScenes, type PropId } from '../src/systems/Cutscene';
import * as boatArt from '../src/ui/boatArt';
import { paintProp, PROP_ART } from '../src/ui/story/propArt';
import { storyStill } from '../src/ui/story/still';
import { StoryStage } from '../src/ui/story/storyStage';
import { TruckPaint } from '../src/ui/paint/truckPaint';
import * as truckPicture from '../src/ui/truck/truckPicture';
import { truckKey } from '../src/ui/truck/truckPixels';
import { StorySet } from '../src/render3d/screens/story';

vi.mock('../src/ui/boatArt', async (load) => { const real = await load<typeof boatArt>(); return { ...real, paintStick: vi.fn(real.paintStick) }; });

const skin = () => ({ avatar: state.avatar, cat: state.catCosmetics, truck: state.truckLook });
function loadSave(save: unknown): boolean { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); return SaveSystem.load(); }
/** Closing the page and pressing Continue. */
function reload(): void { state.newGame(); expect(SaveSystem.load()).toBe(true); }
/** Every moment of a scene, a tenth of a second apart. */
const moments = (id: CutsceneId) => Array.from({ length: Math.ceil(sceneSec(id) * 10) }, (_, i) => stageAt(id, i / 10));
function watch(id: CutsceneId, dt: number): { beats: string[]; end: number } {
  const p = new CutscenePlayer(id), beats: string[] = [];
  for (let i = 0; i < 5000 && !p.done; i++) { if (beats[beats.length - 1] !== p.stage.beat) beats.push(p.stage.beat); p.step(dt); }
  return { beats, end: p.clock };
}

beforeEach(() => { localStorage.clear(); state.newGame(); });

describe('the clock', () => {
  it.each(CUTSCENE_ORDER)('%s lasts 12 to 15 s and its beats leave no gap', (id) => {
    expect(sceneSec(id)).toBeGreaterThanOrEqual(12);
    expect(sceneSec(id)).toBeLessThanOrEqual(15);
    const beats = beatsOf(id);
    expect(beats[0].from).toBe(0);
    beats.forEach((b, i) => { expect(b.to).toBeGreaterThan(b.from); if (i) expect(b.from).toBe(beats[i - 1].to); });
    expect(beats[beats.length - 1].to).toBe(sceneSec(id));
  });

  it.each(CUTSCENE_ORDER)('%s runs the same at 60 and at 20 frames a second', (id) => {
    const fast = watch(id, 0.016), slow = watch(id, 0.05);
    expect(fast.beats).toEqual(CUTSCENES[id].beats.map((b) => b.id));
    expect(slow.beats).toEqual(fast.beats);
    for (const w of [fast, slow]) expect(w.end - sceneSec(id)).toBeLessThanOrEqual(0.05 + 1e-9);
  });

  it('a press at 0.4 s does nothing, and one at 0.6 s skips', () => {
    expect(SKIP_GRACE_SEC).toBe(0.5);
    for (const id of CUTSCENE_ORDER) {
      const p = new CutscenePlayer(id);
      p.step(0.4);
      expect([p.press(), p.done]).toEqual([false, false]);
      p.step(0.2);
      expect([p.press(), p.done]).toEqual([true, true]);
    }
  });
});

describe('buying a location', () => {
  const rich = () => { state.newGame(); Object.assign(state, { money: 30000, day: 20, rating: 4.8, truckOwned: false, resumeAt: 'harbor' }); };
  const kept = () => [state.money, state.truckOwned, state.sushiOwned, state.day, state.boatLevel, state.rodLevel, state.grillLevel];
  /** Buy, save, and leave the scene in one of three ways. */
  const buy = (id: 'truck' | 'sushi', how: 'watch' | 'skip' | 'reload') => {
    rich();
    if (id === 'sushi') { buyLocation(state, 'truck'); }
    const { plays } = buyLocation(state, id);
    SaveSystem.save();
    expect(plays).toBe(id === 'truck' ? 'truck' : 'ribbon');
    const p = new CutscenePlayer(plays!);
    if (how === 'watch') while (!p.done) p.step(0.05);
    else { while (p.clock < sceneSec(plays!) / 2) p.step(0.05); if (how === 'skip') expect(p.press()).toBe(true); else reload(); }
    return kept();
  };
  it.each(['truck', 'sushi'] as const)('%s: watching, skipping and reloading halfway end the same', (id) => {
    const watched = buy(id, 'watch');
    expect(watched[0]).toBe(30000 - TRUCK.cost - (id === 'sushi' ? SUSHI.cost : 0));
    expect(watched.slice(1, 4)).toEqual([true, id === 'sushi', 20]);
    expect(buy(id, 'skip')).toEqual(watched);
    expect(buy(id, 'reload')).toEqual(watched);
    expect(continueTo(state)).toEqual(['UpgradeShop']);
  });

  it('each scene leads on to its own next step', () => expect(AFTER).toEqual({ intro: 'AvatarCustomize', truck: 'TruckStudio', ribbon: 'UpgradeShop' }));

  it('without the money nothing is bought and nothing plays', () => {
    state.money = TRUCK.cost - 1;
    expect(buyLocation(state, 'truck')).toEqual({ bought: false, plays: null });
    expect(state.scenesSeen).toEqual([]);
  });
});

describe('the listing', () => {
  const cost = TRUCK.cost;
  afterEach(() => { (TRUCK as { cost: number }).cost = cost; });
  it('has the exact title', () => expect(MARKET.truck.title).toBe('Used Coastal Food Truck — Needs Love'));
  it('shows the truck\'s price from config, whatever it is', () => {
    expect(listingPrice()).toBe(`$${cost.toLocaleString('en-US')}`);
    (TRUCK as { cost: number }).cost = 2750;
    expect(listingPrice()).toBe('$2,750');
    const wrote: string[] = [], ctx = document.createElement('canvas').getContext('2d')!;
    (ctx as unknown as { fillText: unknown }).fillText = (s: string) => wrote.push(s);
    try { paintProp('phone', '2.00 rest open', skin()); } finally { delete (ctx as unknown as { fillText?: unknown }).fillText; }
    expect(wrote).toContain('$2,750');
  });
});

describe('what is on stage', () => {
  it.each(CUTSCENE_ORDER)('%s: every prop of every beat stands in 2D and in 3D', (id) => {
    const flat = fakeScene(), stage = new StoryStage(flat.scene, id, skin()), set = new StorySet();
    set.mount({ id, ...skin() });
    for (const m of moments(id)) {
      stage.show(m); set.show(m);
      for (const p of m.props) {
        expect(flat.textures.some((t) => t.startsWith(`story-${id}-${p.key}`)), `${m.beat} ${p.key} in 2D`).toBe(true);
        const o = set.scene.getObjectByName(p.key);
        expect(o?.visible, `${m.beat} ${p.key} in 3D`).toBe(p.alpha > 0);
      }
      expect(set.scene.children.filter((o) => o.visible && o.userData.prop).map((o) => o.name).sort()).toEqual(m.props.filter((p) => p.alpha > 0).map((p) => p.key).sort());
    }
  });

  it('actions keep to their beats: the scissors, the lanterns and the sale', () => {
    const start = (id: CutsceneId, beat: string) => beatsOf(id).find((b) => b.id === beat)!.from;
    const frame = (id: CutsceneId, t: number, key: string) => stageAt(id, t).props.find((p) => p.key === key)!.frame;
    for (const [id, beat, key] of [['ribbon', 'snip', 'scissors'], ['ribbon', 'lamps', 'house']] as const) {
      expect(frame(id, start(id, beat) + 0.01, key), beat).not.toBe(frame(id, start(id, beat) - 0.01, key));
    }
    expect(frame('truck', start('truck', 'buy'), 'phone')).toContain('open');
    expect(frame('truck', start('truck', 'delivery') - 0.01, 'phone')).not.toContain('open');
  });

  it('the intro still joins up and finishes its walks when its beats are cut shorter', () => {
    const beats = CUTSCENES.intro.beats, was = beats.map((b) => b.sec);
    const x = (t: number, key: string) => stageAt('intro', t).props.find((p) => p.key === key)!.x;
    try {
      const asBuilt = beatsOf('intro').filter((b) => ['set-down', 'water'].includes(b.id)).map((b) => x(b.to - 1e-6, 'suit'));
      beats.forEach((b) => { b.sec *= 0.7; });
      const now = beatsOf('intro'), end = (id: string) => now.find((b) => b.id === id)!.to;
      const [cut, back] = [end('arrive') - 1e-6, now.find((b) => b.id === 'set-down')!.from];
      for (const key of ['suit', 'gull-1']) expect(x(back, key), key).toBeCloseTo(x(cut, key), 2);
      ['set-down', 'water'].forEach((id, i) => expect(x(end(id) - 1e-6, 'suit'), id).toBeCloseTo(asBuilt[i], 2));
      expect(stageAt('intro', end('let-go') - 1e-6).props.find((p) => p.key === 'sheet')!.frame).toBe('float');
    } finally { beats.forEach((b, i) => { b.sec = was[i]; }); }
  });

  it('a painted truck is still delivered rusty, and stands painted at the opening', () => {
    beginRun(state);
    const paint = new TruckPaint(null);
    paint.restoreAll();
    paint.save(state);
    const painted = truckKey(state.truckLook), rusty = truckKey(null);
    expect(painted).not.toBe(rusty);
    for (const [id, wears] of [['truck', rusty], ['ribbon', painted]] as const) {
      const flat = fakeScene(), stage = new StoryStage(flat.scene, id, skin()), set = new StorySet();
      set.mount({ id, ...skin() });
      for (const m of moments(id)) { stage.show(m); set.show(m); }
      expect(flat.textures.filter((t) => t.startsWith(`story-${id}-truck`)), id).toEqual([`story-${id}-truck-${wears}`]);
      expect(texturesIn(set.scene.getObjectByName('truck')!).join(), id).toContain(wears);
      expect(texturesIn(set.scene.getObjectByName('truck')!).join(), id).not.toContain(wears === rusty ? painted : rusty);
      const look = vi.spyOn(truckPicture, 'truckCanvas');
      storyStill(id, skin());
      expect(look.mock.calls.map(([l]) => truckKey(l)), id).toEqual([wears]);
      look.mockRestore();
    }
  });

  it('the letter is written again when its font arrives late, in 2D and in 3D', () => {
    const flat = fakeScene(), stage = new StoryStage(flat.scene, 'intro', skin()), set = new StorySet(), at = stageAt('intro', 4);
    set.mount({ id: 'intro', ...skin() });
    const wrote: string[] = [], ctx = document.createElement('canvas').getContext('2d')!;
    (ctx as unknown as { fillText: unknown }).fillText = (s: string) => wrote.push(s);
    try {
      stage.show(at); set.show(at); stage.show(at); set.show(at);
      expect(wrote).toEqual([...LETTER_LINES, ...LETTER_LINES]);
      wrote.length = 0;
      stage.repaint(); set.repaint(); stage.show(at); set.show(at);
      expect(wrote).toEqual([...LETTER_LINES, ...LETTER_LINES]);
    } finally { delete (ctx as unknown as { fillText?: unknown }).fillText; }
  });

  it('the intro\'s stick is the Lv.1 rod, drawn with its own art', () => {
    expect(stageAt('intro', 10.5).props.map((p) => p.id)).toContain('stick');
    const spy = vi.mocked(boatArt.paintStick);
    spy.mockClear();
    paintProp('stick', '', skin());
    expect(spy).toHaveBeenCalledTimes(1);
  });

  it('nothing written or named gives the secret away, and the box has no label', () => {
    const props = CUTSCENE_ORDER.flatMap((id) => moments(id).flatMap((m) => m.props)), named = [...new Set(props.flatMap((p) => [p.id, p.key, p.frame]))];
    expect([named, stringsIn([CUTSCENES, MARKET, LETTER_LINES, AFTER]), Object.keys(PROP_ART)].flat().flatMap(secretsIn)).toEqual([]);
    const box = props.filter((p) => p.id === 'prop7' as PropId);
    expect(box.length).toBeGreaterThan(0);
    for (const p of box) expect([p.frame, p.alpha, p.turn, p.up]).toEqual(['', 1, 0, 0]);
    // It is only ever there with the stick, and it never moves.
    expect(new Set(box.map((p) => `${p.x},${p.y}`)).size).toBe(1);
  });
});

describe('when they play', () => {
  it('the list grows with the locations, and sailing adds nothing', () => {
    expect(unlockedScenes(state)).toEqual(['intro']);
    state.truckOwned = true;
    expect(unlockedScenes(state)).toEqual(['intro', 'truck']);
    state.sushiOwned = true;
    expect(unlockedScenes(state)).toEqual(['intro', 'truck', 'ribbon']);
    state.oldBox = 'sailed';
    expect(unlockedScenes(state)).toEqual(['intro', 'truck', 'ribbon']);
  });

  it('a replay leaves the save as it was', () => {
    loadSave(v13Save);
    const before = JSON.stringify(state.toSave()), stored = localStorage.getItem(SAVE_KEY);
    for (const id of unlockedScenes(state)) {
      const p = new CutscenePlayer(id), stage = new StoryStage(fakeScene().scene, id, skin());
      while (!p.done) { stage.show(p.stage); p.step(0.05); }
      expect(JSON.stringify(state.toSave())).toBe(before);
    }
    expect(localStorage.getItem(SAVE_KEY)).toBe(stored);
  });

  it('each plays by itself once a run, and a new run starts over', () => {
    beginRun(state);
    expect(state.scenesSeen).toEqual(['intro']);
    state.money = 30000; state.rating = 5;
    expect(buyLocation(state, 'truck').plays).toBe('truck');
    expect(buyLocation(state, 'truck')).toEqual({ bought: false, plays: null });
    expect(buyLocation(state, 'sushi').plays).toBe('ribbon');
    SaveSystem.save(); reload();
    expect(state.scenesSeen).toEqual(['intro', 'truck', 'ribbon']);
    beginRun(state);
    expect(state.scenesSeen).toEqual(['intro']);
  });

  it('a save from the version before that owns both locations starts none', () => {
    loadSave(v13Save);
    expect([state.truckOwned, state.sushiOwned]).toEqual([true, true]);
    expect(buyLocation(state, 'truck')).toEqual({ bought: false, plays: null });
    expect(buyLocation(state, 'sushi')).toEqual({ bought: false, plays: null });
    expect(continueTo(state)[0]).not.toBe('AvatarCustomize');
  });

  it('closing the game before the fisher is ready continues at Character Customization', () => {
    beginRun(state); SaveSystem.save(); reload();
    expect(continueTo(state)).toEqual(['AvatarCustomize', { returnTo: 'Transition', returnData: { kind: 'morning', next: 'Fishing' }, newGame: true }]);
    fisherReady(state); SaveSystem.save(); reload();
    expect(continueTo(state)).toEqual(['Transition', { kind: 'morning', next: 'Fishing' }]);
  });
});
