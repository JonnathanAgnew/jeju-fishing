// Spec 09, part 3 (docs/specs/09-photo-mode-trophy-wall-and-boat-customizer.md): painting a boat's hull and its flag by hand.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import v16Save from './fixtures/save-v16.json';
import { fakeScene, texturesIn } from './fakeScene';
import { BOAT_ART_SAVE_MAX, FLAG_CLOTH, FLAG_PIC, HULL_PIC, PAINTS as COATS } from '../src/config/boatCosmeticsData';
import { SAVE_KEY } from '../src/config/gameConfig';
import { PAINTS } from '../src/config/surfboardData';
import { BOATS } from '../src/config/upgradeData';
import { SAVE_VERSION, state, type SurfboardDesign } from '../src/state/GameState';
import { SaveSystem } from '../src/state/SaveSystem';
import { mainPaints, MATCH_COLORS, truckPaintwork } from '../src/systems/BoatMatch';
import { packPixels, pictureKey, saveableColor, unpackPixels } from '../src/systems/BoatPaint';
import { DawnSet } from '../src/render3d/screens/dawn';
import { CoveSet } from '../src/render3d/screens/cove';
import { CrossingSet } from '../src/render3d/screens/crossing';
import { PierSet } from '../src/render3d/screens/pier';
import { ShoreSet } from '../src/render3d/screens/shore';
import { FishingBackdrop3D } from '../src/render3d/FishingBackdrop3D';
import { HarborBackdrop3D } from '../src/render3d/HarborBackdrop3D';
import { boatLayers, boatLookOf, BoatView, currentBoatLook, hullColorOf, hullSideOf, underPaint, type BoatLook } from '../src/ui/boatArt';
import { BOAT_MODELS, hullTones, paintBoat } from '../src/ui/boat/boatModels';
import { flagKey, flagPixels, FLAG_FRAMES, FLAG_SHEET } from '../src/ui/boat/flagArt';
import { BoatPaint } from '../src/ui/paint/boatPaint';
import { TruckPaint } from '../src/ui/paint/truckPaint';
import { boardPaintwork, encodeBoardArt } from '../src/ui/surf/boardArt';

const LEVELS = BOATS.map((_, i) => i + 1), RED = 8, { w: W, h: H } = HULL_PIC;
const hullAt = (x: number, y: number) => (y + H) * W + x + W / 2;
const hull = (level: number, art: string | null = null) => BoatPaint.hull(level, underPaint({ ...currentBoatLook(), level }), art, 4);
/** A hull and a flag nobody else has: the paint is different for each `n`. */
function paintedHull(level: number, n = level): string { const p = hull(level); p.pattern('fill', { paint: n, opacity: 1 }); p.pattern('dots', { paint: n + 6, opacity: 1 }); return p.art!; }
function paintedFlag(n = 3): string { const p = BoatPaint.flag(null, 7); p.pattern('fill', { paint: n, opacity: 1 }); p.begin({ paint: 9, opacity: 1 }); p.decal('sun', 0, 0); return p.art!; }
function loadSave(save: unknown): boolean { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); return SaveSystem.load(); }
const gridOf = (g: { w: number; h: number; ox: number; oy: number; get(x: number, y: number): number }) => Array.from({ length: g.w * g.h }, (_, i) => g.get((i % g.w) - g.ox, Math.floor(i / g.w) - g.oy));

beforeEach(() => { localStorage.clear(); state.newGame(); });

describe('the save', () => {
  it('keeps a hull of its own for each of the six boats, and one flag that follows to every boat', () => {
    for (const l of LEVELS) state.boatArt[l] = paintedHull(l);
    state.flag = paintedFlag();
    const { boatArt, flag } = structuredClone({ boatArt: state.boatArt, flag: state.flag });
    SaveSystem.save(); state.newGame();
    expect([state.boatArt, state.flag]).toEqual([{}, null]);
    SaveSystem.load();
    expect(new Set(Object.values(state.boatArt)).size).toBe(6);
    for (const l of LEVELS) {
      state.boatLevel = l;
      expect(currentBoatLook()).toMatchObject({ level: l, hullArt: boatArt[l], flag });
      expect(hull(l, state.boatArt[l]).changed).toBe(false);
    }
  });

  it('grows by 40 KB or less with six hulls and a flag', () => {
    const before = JSON.stringify(state.toSave()).length;
    for (const l of LEVELS) state.boatArt[l] = paintedHull(l);
    state.flag = paintedFlag();
    expect(JSON.stringify(state.toSave()).length - before).toBeLessThanOrEqual(BOAT_ART_SAVE_MAX);
  });

  it('a damaged hull or flag falls back to the coat and no flag, with money, day and gear intact', () => {
    const good = paintedHull(5), flag = paintedFlag();
    for (const bad of [7, 'x', {}, null, good.slice(0, -8), `${good}AAAA`, '!'.repeat(good.length), btoa('x'.repeat(99))]) {
      expect(loadSave({ ...v16Save, version: SAVE_VERSION, boatArt: { 4: good, 5: bad }, flag: bad })).toBe(true);
      expect([state.boatArt, state.flag]).toEqual([{ 4: good }, null]);
      expect([state.money, state.day, state.boatLevel, state.rodLevel, state.grillLevel]).toEqual([v16Save.money, v16Save.day, v16Save.boatLevel, v16Save.rodLevel, v16Save.grillLevel]);
      const look = { ...currentBoatLook(), level: 5 };
      expect(gridOf(boatLayers(look).front)).toEqual(gridOf(boatLayers({ ...look, hullArt: null }).front));
    }
    loadSave({ ...v16Save, version: SAVE_VERSION, boatArt: 'junk', flag });
    expect([state.boatArt, state.flag]).toEqual([{}, flag]);
  });
});

describe('what takes paint', () => {
  it.each(LEVELS)('boat %i: only the side of the hull, never a window, a rail, the waterline or what is bolted on', (level) => {
    const m = BOAT_MODELS[level - 1], coat = m.factoryHull, clean = paintBoat(level, coat, null, []);
    const p = hull(level);
    p.pattern('fill', { paint: RED, opacity: 1 });
    p.begin({ paint: RED, opacity: 1 }); p.drag(-60, -30, 60, 6, 400);
    const { back, front } = paintBoat(level, coat, null, [], p.pixels);
    expect(gridOf(back)).toEqual(gridOf(clean.back)); // cabin, windows, coolers, motor
    let painted = 0;
    for (let y = -front.oy; y < m.below; y++) for (let x = -front.ox; x < m.w / 2; x++) {
      if (front.get(x, y) === clean.front.get(x, y)) continue;
      painted++;
      expect(y, `under the water at ${x},${y}`).toBeLessThan(0);
      if (m.boot !== undefined) {
        expect(y, `on the boot stripe at ${x}`).toBeLessThan(-1);
        expect(y, `on the rail at ${x}`).toBeGreaterThan(Math.round(m.top(x)));
      }
    }
    expect(painted).toBeGreaterThan(70);
  });

  it('nothing on the raft or the kayak that isn\'t hull: drums, ropes, the paddle, the coolers and the outlines', () => {
    const at = (level: number, x: number, y: number) => hullTones(level)[hullAt(x, y)];
    for (const [x, y] of [[-10, -2], [10, -1], [-11, -4], [11, -5], [-17, -9], [16, -8], [-23, -5]]) expect(at(1, x, y), `raft ${x},${y}`).toBe(0);
    for (const [x, y] of [[0, -3], [14, -4], [-17, -4], [-17, -10], [-21, -4], [10, -5]]) expect(at(2, x, y), `kayak ${x},${y}`).toBe(0);
    expect([at(1, 0, -4), at(2, 0, -4)].every(Boolean)).toBe(true);
  });

  it('a picture that claims pixels off the hull is drawn on the hull alone', () => {
    const all = new Int32Array(W * H).fill(0x00ff00), art = packPixels(all)!;
    const { front } = boatLayers({ ...currentBoatLook(), level: 6, hullArt: art }), clean = boatLayers({ ...currentBoatLook(), level: 6 }).front;
    hullTones(6).forEach((tone, i) => { const x = (i % W) - W / 2, y = Math.floor(i / W) - H; if (!tone) expect(front.get(x, y)).toBe(clean.get(x, y)); });
  });

  it('light and shadow still read over the paint', () => {
    const p = hull(5); p.pattern('fill', { paint: RED, opacity: 1 });
    const { front } = paintBoat(5, 0x123456, null, [], p.pixels);
    expect(new Set([-11, -8, -2].map((y) => front.get(0, y))).size).toBeGreaterThan(1);
  });

  it('a stroke that misses the hull leaves nothing to undo', () => {
    const p = hull(5);
    p.begin({ paint: RED, opacity: 1 }); p.drag(-20, -22, -10, -20, 6);
    expect([p.layer.landed, p.layer.canUndo, p.changed]).toEqual([false, false, false]);
  });
});

describe('coats and decals underneath', () => {
  it('what you bought is still yours and still shows once the hull is cleared', () => {
    state.boatLevel = 4;
    state.boatCosmetics = { ownedPaints: [2, 5], paints: { 4: 5 }, decals: { 4: { owned: [1], active: 1, color: 1 } } };
    const bought = structuredClone(state.boatCosmetics), before = gridOf(boatLayers(currentBoatLook()).front);
    const p = hull(4);
    p.pattern('waves', { paint: 2, opacity: 0.5 });
    state.boatArt[4] = p.keep()!;
    expect(gridOf(boatLayers(currentBoatLook()).front)).not.toEqual(before);
    p.clear();
    expect([p.painted, p.art]).toEqual([false, null]);
    delete state.boatArt[4];
    SaveSystem.save(); SaveSystem.load();
    expect(state.boatCosmetics).toEqual(bought);
    expect(hullColorOf(currentBoatLook())).toBe(COATS[5].hull);
    expect(gridOf(boatLayers(currentBoatLook()).front)).toEqual(before);
  });

  it('a new coat shows wherever there is no paint, and the paint stays', () => {
    const p = hull(3), look = { ...currentBoatLook(), level: 3 };
    p.begin({ paint: RED, opacity: 1 }); p.drag(0, -6, 8, -6, 8);
    const px = [...p.pixels];
    p.setUnder(underPaint({ ...look, cosmetics: { ownedPaints: [1], paints: { 3: 1 }, decals: {} } }));
    expect([...p.pixels]).toEqual(px);
    expect(px.some((c) => c < 0) && px.some((c) => c >= 0)).toBe(true);
  });

  it('undo, the eraser and see-through paint work as they do on the truck', () => {
    const p = hull(6);
    p.begin({ paint: RED, opacity: 0.5 }); p.drag(0, -8, 10, -8, 9);
    const mixed = p.pixels[hullAt(4, -8)], red = parseInt(PAINTS[RED].hex.slice(1), 16), coat = BOAT_MODELS[5].factoryHull;
    expect((mixed >> 16) & 255).toBeGreaterThan((coat >> 16) & 255);
    expect((mixed >> 16) & 255).toBeLessThan((red >> 16) & 255);
    p.begin({ paint: -1, opacity: 1 }); p.drag(0, -8, 10, -8, 12);
    expect(p.painted).toBe(false);
    p.layer.undo();
    expect(p.pixels[hullAt(4, -8)]).toBe(mixed);
    p.layer.undo();
    expect(p.art).toBeNull();
  });

  it('the cooler scene keeps the coat on the rail, and paints the side in what covers most of it', () => {
    const p = hull(5), look = (hullArt: string | null): BoatLook => ({ ...currentBoatLook(), level: 5, hullArt });
    p.pattern('dots', { paint: 4, opacity: 1 });
    expect(hullSideOf(look(p.art))).toBe(BOAT_MODELS[4].factoryHull);
    p.pattern('fill', { paint: 4, opacity: 1 });
    expect(hullSideOf(look(p.art))).toBe(saveableColor(parseInt(PAINTS[4].hex.slice(1), 16)));
    expect(hullColorOf(look(p.art))).toBe(BOAT_MODELS[4].factoryHull);
  });
});

describe('the flag', () => {
  it('unpainted is no flag at all, and paint anywhere makes one', () => {
    const f = BoatPaint.flag(null, 7);
    expect([f.art, flagKey(f.art)]).toEqual([null, null]);
    f.begin({ paint: 0, opacity: 1 }); f.drag(0, 0, 0, 0, 7);
    expect(f.art).not.toBeNull();
    f.clear();
    expect(f.art).toBeNull();
  });

  it('every frame shows the whole picture on its pole, bare cloth where nobody painted', () => {
    const art = new Int32Array(FLAG_PIC.w * FLAG_PIC.h).fill(-1); art[0] = 0x00ff00; art[art.length - 1] = 0x0000ff;
    for (let i = 0; i < FLAG_FRAMES; i++) {
      const px = flagPixels(art, i), seen = { green: 0, blue: 0, cloth: 0 };
      for (let k = 0; k < px.length; k += 4) {
        const [r, g, b, a] = px.subarray(k, k + 4);
        if (!a) continue;
        if (g > 180 && r < 60) seen.green++; else if (b > 180 && r < 60) seen.blue++; else if (Math.abs(r - (FLAG_CLOTH >> 16)) < 45 && b > 150) seen.cloth++;
      }
      expect(seen).toEqual({ green: 1, blue: 1, cloth: art.length - 2 });
      expect(px[((FLAG_SHEET.h - 1) * FLAG_SHEET.w + FLAG_SHEET.pole) * 4 + 3]).toBe(255);
    }
  });

  it('flies from the cabin roof, or from the stern of a boat without one', () => {
    for (const [i, m] of BOAT_MODELS.entries()) {
      const { x, y } = m.flagPost, { back, front } = paintBoat(i + 1, m.factoryHull, null, []);
      expect(m.flagPost.roof === true).toBe(i >= 4);
      expect(back.filled(x, y) || front.filled(x, y), `boat ${i + 1}'s pole stands on nothing`).toBe(true);
      if (m.flagPost.roof) expect(y).toBeLessThan(m.top(x) - 3); else expect(x).toBeLessThanOrEqual(m.x0 + 1);
    }
  });
});

// ---------- the same boat everywhere ----------

/** A BoatView on a stage that only remembers textures. */
function onStage(look?: BoatLook): string[] { const s = fakeScene(); new BoatView(s.scene, 0, 0, look); return s.textures; }
vi.mock('phaser', async (load) => {
  const real = await load<{ default: Record<string, never> }>(), P = real.default as unknown as typeof import('phaser');
  // A container that needs no renderer, for BoatView to extend.
  class Container { constructor(public scene: unknown, public x = 0, public y = 0) {} add() { return this; } once() { return this; } }
  return { ...real, default: { ...P, GameObjects: { ...P.GameObjects, Container } } };
});

describe('the same hull and flag everywhere', () => {
  const who = () => ({ avatar: state.avatar, cat: state.catCosmetics });
  const in3dNames = (root: import('three').Object3D) => { const out = texturesIn(root); root.traverse((o) => { if (o.name.startsWith('hull-')) out.push(o.name); }); return out; };
  const in3d = (s: { scene: import('three').Scene; mount(st: never): void }, st: unknown): string[] => {
    s.mount(st as never);
    return in3dNames(s.scene);
  };
  const harbor = (mode: string) => () => in3d(new HarborBackdrop3D(), { mode, boat: currentBoatLook(), rodLevel: 1, ...who(), surfboard: null, boards: [], cats: { mode: 0, draw() {} }, boxOpen: false, cup: { titles: 0, banner: false } });
  const places: Record<string, () => string[]> = {
    'every 2D scene (one BoatView)': () => onStage(),
    'the Harbor in 3D': harbor('harbor'),
    'the title screen in 3D': harbor('title'),
    'the sea in 3D, behind the BoatView': () => { const s = new FishingBackdrop3D(); s.syncState({ boatX: 200 } as never); return [...in3dNames(s.scene), ...onStage()]; },
    'the morning in 3D': () => in3d(new DawnSet(), { boat: currentBoatLook(), ...who() }),
    'the evening in 3D': () => in3d(new ShoreSet(), { mode: 'evening', location: 'grill', boat: currentBoatLook(), ...who(), truck: null }),
    'the night summary in 3D': () => in3d(new ShoreSet(), { mode: 'night', boat: currentBoatLook(), ...who() }),
    'the customizer in 3D': () => in3d(new PierSet(), { mode: 'boat', boat: currentBoatLook(), avatar: state.avatar, zoom: 2 }),
    'the voyage in 3D': () => in3d(new CrossingSet(), { boat: currentBoatLook(), ...who() }),
    'the cove in 3D': () => in3d(new CoveSet(), { boat: currentBoatLook() }),
  };

  it.each(Object.keys(places))('%s', (name) => {
    state.boatLevel = 5;
    for (const n of [1, 2]) {
      state.boatArt[5] = paintedHull(5, n); state.flag = paintedFlag(n);
      const used = places[name](), hullName = pictureKey(state.boatArt[5]), flag = flagKey(state.flag)!;
      expect(used.filter((t) => t.includes(hullName)).length, `${name} has no painted hull`).toBeGreaterThan(0);
      expect(used.filter((t) => t.includes(flag)).length, `${name} has no flag`).toBeGreaterThan(0);
      for (const t of used) if (t.startsWith('hull-')) expect(t).toContain(hullName); else if (t.startsWith('boat-flag-')) expect(t).toContain(flag);
    }
    state.boatArt = {}; state.flag = null;
    expect(places[name]().filter((t) => t.startsWith('boat-flag-'))).toEqual([]);
  });

  it('every 3D set that is already up repaints when the paint changes', () => {
    state.boatLevel = 6;
    const pier = new PierSet(), dock = new HarborBackdrop3D(), st = () => ({ mode: 'boat', boat: currentBoatLook(), avatar: state.avatar, zoom: 2 });
    const dockState = () => ({ mode: 'harbor', boat: currentBoatLook(), rodLevel: 1, ...who(), surfboard: null, boards: [], cats: { mode: 0, draw() {} }, boxOpen: false, cup: { titles: 0, banner: false } });
    pier.mount(st() as never); dock.mount(dockState() as never);
    state.boatArt[6] = paintedHull(6); state.flag = paintedFlag();
    pier.syncState(st() as never); dock.syncState(dockState() as never);
    for (const s of [pier, dock]) expect(in3dNames(s.scene)).toEqual(expect.arrayContaining([`hull-${pictureKey(state.boatArt[6])}`, flagKey(state.flag)]));
  });

  it('the 2D boat and the solid one are built from the same pixels, for every boat', () => {
    for (const l of LEVELS) {
      state.boatLevel = l; state.boatArt[l] = paintedHull(l);
      const px = unpackPixels(state.boatArt[l], HULL_PIC)!, { front } = boatLayers(currentBoatLook());
      hullTones(l).forEach((tone, i) => { if (tone === 2) expect(front.get((i % W) - W / 2, Math.floor(i / W) - H)).toBe(px[i]); });
    }
  });

  it('a preview of the next boat wears that boat\'s own hull', () => {
    state.boatArt = { 1: paintedHull(1) }; state.flag = paintedFlag();
    expect(boatLookOf(state, 2)).toMatchObject({ level: 2, hullArt: null, flag: state.flag });
  });

  it('a boat without paint of its own, as the rivals\' are, flies nothing', () => {
    state.boatArt = { 5: paintedHull(5) }; state.flag = paintedFlag();
    const used = onStage({ level: 5, cosmetics: { ownedPaints: [], paints: {}, decals: {} }, stickers: [], hullArt: null, flag: null });
    expect(used.some((t) => t.startsWith('boat-flag-') || t.includes(pictureKey(state.boatArt[5])))).toBe(false);
  });
});

describe('Match', () => {
  const board = (art?: string): SurfboardDesign => ({ shape: 'fish', baseColor: '#2f4f92', stripeColor: '#ffd84a', decal: 'stripe', fins: 'twin', ...(art ? { art } : {}) });
  const names = (p: number[]) => p.map((i) => PAINTS[i].name);

  it('finds the factory truck\'s colors under its rust, and the same ones once it is sanded', () => {
    const rusty = mainPaints(truckPaintwork(null)), t = new TruckPaint(null), keep: Pick<typeof state, 'truckLook'> = { truckLook: null };
    t.restoreAll(); t.save(keep);
    expect(names(rusty)).toEqual(['Shell white', 'Lagoon', 'Surf teal', 'Tangerine']);
    expect(mainPaints(truckPaintwork(keep.truckLook))).toEqual(rusty);
  });

  it('gives four different tins, the same every time, for trucks and boards with or without freehand art', () => {
    const t = new TruckPaint(null), keep: Pick<typeof state, 'truckLook'> = { truckLook: null };
    t.pattern('fill', { paint: 14, opacity: 1 }); t.pattern('checker', { paint: 8, opacity: 1 }); t.pattern('stripe', { paint: 1, opacity: 0.5 }); t.save(keep);
    const art = encodeBoardArt((u, v) => (u > 0.6 ? 0xe25a4c : v > 0 ? 0x4f9a55 : 0xf8f4e6));
    const looks = [() => truckPaintwork(keep.truckLook), () => truckPaintwork(null), () => boardPaintwork(board()), () => boardPaintwork(board(art)), () => boardPaintwork(board('damaged'))];
    for (const look of looks) {
      const four = mainPaints(look());
      expect(new Set(four).size).toBe(MATCH_COLORS);
      for (let i = 0; i < 3; i++) expect(mainPaints(look())).toEqual(four);
    }
    expect(names(mainPaints(boardPaintwork(board()))).slice(0, 2)).toEqual(['Navy', 'Sun yellow']);
    expect(names(mainPaints(boardPaintwork(board(art)))).slice(0, 3).sort()).toEqual(['Coral', 'Shell white', 'Tea green']);
  });

  it.each(LEVELS)('one press paints boat %i and the flag in all four, and one undo each takes it back', (level) => {
    const four = mainPaints(truckPaintwork(null)), tins = four.map((i) => saveableColor(parseInt(PAINTS[i].hex.slice(1), 16)));
    for (const p of [hull(level), BoatPaint.flag(null, 7)]) {
      p.match(four);
      expect(new Set([...p.pixels].filter((c) => c >= 0))).toEqual(new Set(level < 3 && p.spec.size === HULL_PIC ? tins.filter((_, i) => i !== 2) : tins));
      p.layer.undo();
      expect(p.art).toBeNull();
    }
  });
});

it('opening, painting, saving and leaving cost nothing', () => {
  loadSave(v16Save);
  const rest = () => { const { boatArt: _a, flag: _f, ...r } = state.toSave(); return JSON.stringify(r); }, before = rest();
  state.boatArt[state.boatLevel] = paintedHull(state.boatLevel); state.flag = paintedFlag(); SaveSystem.save();
  expect(rest()).toBe(before);
});
