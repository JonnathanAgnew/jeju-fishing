// Spec 06 (docs/specs/06-storyline-cutscenes-and-truck-studio.md): painting the Food Truck, and what the save keeps of it.
import { beforeEach, describe, expect, it } from 'vitest';
import v13Save from './fixtures/save-v13.json';
import { fakeScene, texturesIn } from './fakeScene';
import { paintedBoards } from './surfPaint';
import { SAVE_KEY } from '../src/config/gameConfig';
import { PAINTS } from '../src/config/surfboardData';
import { TRUCK_DECALS, TRUCK_PIC, TRUCK_SAVE_MAX, WEAR } from '../src/config/truckStudioData';
import { SAVE_VERSION, state } from '../src/state/GameState';
import { SaveSystem } from '../src/state/SaveSystem';
import { stageAt } from '../src/systems/Cutscene';
import { CHIPS, PAINTABLE, packLook, pictureOf, truckZone, unpackLook, weathered, type TruckLook } from '../src/systems/TruckLook';
import { ShoreSet } from '../src/render3d/screens/shore';
import { StorySet } from '../src/render3d/screens/story';
import { TruckBackdrop3D } from '../src/render3d/TruckBackdrop3D';
import { currentBoatLook } from '../src/ui/boatArt';
import { PaintLayer } from '../src/ui/paint/paintLayer';
import { decalInks, TruckPaint } from '../src/ui/paint/truckPaint';
import { StoryStage } from '../src/ui/story/storyStage';
import { TruckArt } from '../src/ui/truck/truckArt';
import { truckThumb } from '../src/ui/truck/truckPicture';
import { truckKey, truckPixels } from '../src/ui/truck/truckPixels';
import { parkTruck } from '../src/ui/vignette/parkedTruck';

const { w: W, h: H } = TRUCK_PIC, RED = 8;
const at = (x: number, y: number) => y * W + x;
/** Picture pixel to the studio's own coordinates. */
const spot = (x: number, y: number) => [(x + 0.5 - W / 2) * 3, (y + 0.5 - H / 2) * 3] as const;
function loadSave(save: unknown): boolean { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); return SaveSystem.load(); }
/** A truck painted all over, sanded in one place, with a decal. */
function painted(paint = RED): TruckLook {
  const t = new TruckPaint(null), keep = { truckLook: null as TruckLook | null };
  t.pattern('fill', { paint, opacity: 1 });
  t.begin({ paint: -1, opacity: 1, sand: true }); t.drag(...spot(84, 48), ...spot(94, 48), 9);
  t.begin({ paint: 9, opacity: 1 }); t.decal('shrimp', ...spot(86, 26));
  t.save(keep);
  return keep.truckLook!;
}

beforeEach(() => { localStorage.clear(); state.newGame(); });

describe('rust and sanding', () => {
  it('a new truck is weathered, and Restore all clears every worn pixel without touching the paint', () => {
    const t = new TruckPaint(null), worn = t.layer.wear.reduce((s, v) => s + v, 0), area = PAINTABLE.reduce((s, v) => s + v, 0);
    expect(worn / area).toBeGreaterThan(0.25);
    expect(worn / area).toBeLessThan(0.8);
    const before = [...t.picture.colors];
    t.restoreAll();
    expect(t.layer.wear.some((v) => v)).toBe(false);
    expect([...t.picture.colors]).toEqual(before);
    t.layer.undo();
    expect(t.layer.wear.reduce((s, v) => s + v, 0)).toBe(worn);
  });

  it('sanding clears wear only under the brush, and undo brings it back', () => {
    const t = new TruckPaint(null);
    t.layer.wear.set(PAINTABLE);
    const before = t.layer.wear.slice(), colors = [...t.picture.colors];
    t.begin({ paint: -1, opacity: 1, sand: true });
    t.drag(...spot(50, 50), ...spot(60, 50), 9);
    let cleared = 0;
    for (let i = 0; i < W * H; i++) {
      const x = i % W, y = Math.floor(i / W), under = Math.hypot(x - Math.max(50, Math.min(60, x)), y - 50) <= 3;
      if (under && PAINTABLE[i]) { cleared++; expect(t.layer.wear[i]).toBe(0); } else expect(t.layer.wear[i]).toBe(before[i]);
    }
    expect(cleared).toBeGreaterThan(40);
    expect([...t.picture.colors]).toEqual(colors);
    t.layer.undo();
    expect([...t.layer.wear]).toEqual([...before]);
  });

  it('paint over rust stays chipped until that spot is sanded', () => {
    const t = new TruckPaint(null), i = at(90, 30), red = parseInt(PAINTS[RED].hex.slice(1), 16);
    t.layer.wear.fill(0); t.layer.wear.set(PAINTABLE);
    t.pattern('fill', { paint: RED, opacity: 1 });
    const looks = (n: number) => { const p = truckPixels(t.picture); return [p[n * 4], p[n * 4 + 1], p[n * 4 + 2]].join(); };
    const chip = [...CHIPS.keys()].find((n) => CHIPS[n] && PAINTABLE[n] && n > i)!;
    const rust = looks(chip);
    t.restoreAll();
    expect(looks(chip)).not.toBe(rust);
    // The save keeps five bits of red.
    expect(Math.abs((t.picture.colors[chip] >> 16) - (red >> 16))).toBeLessThan(8);
  });

  it('35% of every worn spot shows rust', () => {
    for (let ty = 0; ty < H; ty += 8) for (let tx = 0; tx < W; tx += 8) {
      let n = 0;
      for (let k = 0; k < 64; k++) n += CHIPS[at(tx + (k % 8), ty + (k >> 3))];
      expect(n / 64).toBeCloseTo(WEAR.chipped, 1);
    }
  });
});

describe('what takes paint', () => {
  it('never glass, tires, lights or the hatch', () => {
    const t = new TruckPaint(null), before = pictureOf(null).colors;
    t.pattern('fill', { paint: RED, opacity: 1 });
    t.begin({ paint: 1, opacity: 1 }); t.drag(-200, -40, 200, 60, 40);
    const kept = new Set<string>();
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const zone = truckZone(x, y);
      if (zone === 'body') { expect(t.picture.colors[at(x, y)]).not.toBe(before[at(x, y)]); continue; }
      kept.add(zone);
      expect(t.picture.colors[at(x, y)], `${zone} at ${x},${y}`).toBe(before[at(x, y)]);
    }
    expect([...kept].sort()).toEqual(['glass', 'hatch', 'light', 'none', 'tire']);
  });

  it('a stroke that only touches glass leaves nothing to undo', () => {
    const t = new TruckPaint(null);
    t.begin({ paint: RED, opacity: 1 }); t.drag(...spot(108, 35), ...spot(110, 36), 4);
    expect([t.layer.landed, t.layer.canUndo, t.changed]).toEqual([false, false, false]);
  });

  it('there are five decals of the truck\'s own, each a different shape', () => {
    const shapes = TRUCK_DECALS.map((d) => Array.from({ length: 19 * 19 }, (_, k) => (decalInks(d.id, (k % 19) - 9, Math.floor(k / 19) - 9) ? '#' : '.')).join(''));
    expect(TRUCK_DECALS.map((d) => d.name)).toEqual(['Shrimp', 'Wave', 'Tangerine', 'Anchor', 'Palm']);
    expect(new Set(shapes).size).toBe(5);
    for (const s of shapes) expect(s.replaceAll('.', '').length).toBeGreaterThan(45);
  });
});

describe('the save', () => {
  it('keeps the picture and its wear, in 24 KB or less', () => {
    const look = painted();
    const before = JSON.stringify(state.toSave()).length;
    state.truckLook = look;
    expect(JSON.stringify(state.toSave()).length - before).toBeLessThanOrEqual(TRUCK_SAVE_MAX);
    SaveSystem.save(); state.newGame();
    expect(state.truckLook).toBeNull();
    SaveSystem.load();
    expect(state.truckLook).toEqual(look);
    expect(packLook(unpackLook(state.truckLook)!)).toEqual(look);
    expect(new TruckPaint(state.truckLook).changed).toBe(false);
  });

  it('a missing, cut-off or wrong-sized picture loads as the weathered truck and touches nothing else', () => {
    const good = painted(), small = btoa('x'.repeat(200));
    for (const truckLook of [undefined, null, 7, 'x', {}, { art: good.art }, { ...good, art: good.art.slice(0, -40) }, { ...good, art: small }, { ...good, wear: small }, { ...good, art: '!'.repeat(good.art.length) }]) {
      expect(loadSave({ ...v13Save, version: SAVE_VERSION, truckLook })).toBe(true);
      expect(state.truckLook).toBeNull();
      expect([state.money, state.day, state.boatLevel, state.rodLevel, state.grillLevel, state.truckOwned]).toEqual([18240, 41, 5, 6, 3, true]);
      expect(packLook(pictureOf(state.truckLook))).toEqual(packLook(weathered()));
    }
  });

  it('a v13 save loads with its progress and a weathered truck', () => {
    expect(v13Save.version).toBe(13);
    loadSave(v13Save);
    expect([state.money, state.day, state.boatLevel, state.rodLevel, state.grillLevel, state.sushiOwned, state.hasFullBar, state.oldBox]).toEqual([18240, 41, 5, 6, 3, true, true, 'open']);
    expect(state.truckLook).toBeNull();
  });

  it('opening, painting, saving and leaving change no money, day or side-game turn', () => {
    loadSave(v13Save);
    const rest = () => { const { truckLook: _look, ...r } = state.toSave(); return JSON.stringify(r); }, before = rest();
    const t = new TruckPaint(state.truckLook);
    expect(t.changed).toBe(false);
    t.restoreAll(); t.pattern('waves', { paint: 3, opacity: 0.5 });
    expect([t.changed, rest()]).toEqual([true, before]);
    t.save(state); SaveSystem.save();
    expect([t.changed, rest()]).toEqual([false, before]);
    expect(state.truckLook).not.toBeNull();
  });
});

describe('where the paint shows', () => {
  const scenes: Record<string, (look: TruckLook | null) => string[]> = {
    'the Harbor card': (look) => [truckThumb(look).dataset.look!],
    'the evening drive in Lite': (look) => { const s = fakeScene(); parkTruck(s.scene, look); return s.textures; },
    'the evening drive in 3D': (look) => { const s = new ShoreSet(); s.mount({ mode: 'evening', location: 'truck', boat: currentBoatLook(), avatar: state.avatar, cat: state.catCosmetics, truck: look }); return texturesIn(s.scene); },
    'the truck at night in Lite': (look) => { const s = fakeScene(); state.truckLook = look; new TruckArt(s.scene); return s.textures; },
    'the truck at night in 3D': (look) => { const s = new TruckBackdrop3D(); s.mount({ live: { glow: 0, bench: 0 }, cat: { area: { x: 240, y: 60, w: 120, h: 60 }, paint: () => {} }, smoothie: null, truck: look, festival: null, wall: [] }); return texturesIn(s.scene); },
    'the ribbon scene in Lite': (look) => { const s = fakeScene(), stage = new StoryStage(s.scene, 'ribbon', { avatar: state.avatar, cat: state.catCosmetics, truck: look }); stage.show(stageAt('ribbon', 6)); return s.textures; },
    'the ribbon scene in 3D': (look) => { const s = new StorySet(); s.mount({ id: 'ribbon', avatar: state.avatar, cat: state.catCosmetics, truck: look }); s.show(stageAt('ribbon', 6)); return texturesIn(s.scene); },
  };
  it.each(Object.keys(scenes))('%s draws the saved picture', (name) => {
    const look = painted(), other = painted(2);
    for (const l of [look, other, null]) {
      const used = scenes[name](l).filter((t) => t.includes('truck-look-'));
      expect(used.length, `${name} has no truck in it`).toBeGreaterThan(0);
      for (const t of used) expect(t).toContain(truckKey(l));
    }
    expect(new Set([look, other, null].map(truckKey)).size).toBe(3);
  });

  it('the drawn truck has the picture\'s own colors on it', () => {
    const p = unpackLook(painted())!, px = truckPixels(p), i = at(90, 48);
    expect(p.wear[i]).toBe(0);
    for (const [n, shift] of [[0, 16], [1, 8], [2, 0]]) expect(Math.abs(px[i * 4 + n] - ((p.colors[i] >> shift) & 255))).toBeLessThan(26);
  });
});

it('the same strokes on a surfboard give the same board as before the painting rules moved', () => {
  expect(paintedBoards()).toEqual(['dfaf309b', '7c6c2c7b', '3f6dc34a', '7d91ddf8', '6ae3962b', '23d6f3f6', '6ae3962b', '6ae3962b', 'fecb0426', 'cca1ab03', 'false,true,false']);
});

describe('a light pull of the trigger', () => {
  it('lays thinner paint than a hard one, and never past the chosen opacity', () => {
    const blend = (flow: number, opacity: number) => {
      const n = 9, layer = new PaintLayer({ w: n, h: n, ox: 0, oy: 0, inside: new Uint8Array(n * n).fill(1), bare: () => 0xffffff });
      layer.begin({ paint: RED, opacity }); layer.flow = flow;
      for (let i = 0; i < 5; i++) layer.drag(0, 4, 8, 4, 2);
      return 255 - ((layer.paint[4 * n + 4] >> 8) & 255);
    };
    expect(blend(0.4, 1)).toBeLessThan(blend(1, 1));
    expect(blend(0.4, 1)).toBeGreaterThan(0);
    expect(blend(1, 0.5)).toBeLessThan(blend(1, 1));
    expect(blend(0.4, 0.5)).toBeLessThan(blend(0.4, 1));
  });
});
