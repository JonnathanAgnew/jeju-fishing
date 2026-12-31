// Spec 06 (docs/specs/06-storyline-cutscenes-and-truck-studio.md): the truck and the first grill, parked outside the restaurant.
import { beforeEach, describe, expect, it } from 'vitest';
import { fakeScene, texturesIn } from './fakeScene';
import { GRILL_UPGRADES as GRILLS } from '../src/config/upgradeData';
import { state } from '../src/state/GameState';
import { stageAt } from '../src/systems/Cutscene';
import { payout } from '../src/systems/RatingSystem';
import { sushiListPrice, type SushiOrder } from '../src/systems/SushiCounter';
import type { TruckLook } from '../src/systems/TruckLook';
import { StorySet } from '../src/render3d/screens/story';
import { ShoreSet } from '../src/render3d/screens/shore';
import { SushiBackdrop3D } from '../src/render3d/SushiBackdrop3D';
import { currentBoatLook } from '../src/ui/boatArt';
import { TruckPaint } from '../src/ui/paint/truckPaint';
import { StoryStage } from '../src/ui/story/storyStage';
import { SushiCounterArt } from '../src/ui/sushi/counterArt';
import { CAMPING_GRILL } from '../src/ui/truck/campingGrill';
import { truckKey } from '../src/ui/truck/truckPixels';
import { parkTribute } from '../src/ui/vignette/parkedTruck';

function painted(paint: number): TruckLook {
  const t = new TruckPaint(null), keep = { truckLook: null as TruckLook | null };
  t.pattern('stripe', { paint, opacity: 1 }); t.save(keep);
  return keep.truckLook!;
}
const skin = () => ({ avatar: state.avatar, cat: state.catCosmetics, truck: state.truckLook });
/** Everywhere the restaurant is seen from outside or through its window: the trucks there, and whether the grill is. */
const PLACES: Record<string, () => { trucks: string[]; grill: boolean }> = {
  'the evening drive in Lite': () => { const f = fakeScene(); parkTribute(f.scene, state.truckLook); return flat(f.textures); },
  'the evening drive in 3D': () => { const s = new ShoreSet(); s.mount({ mode: 'evening', location: 'sushi', boat: currentBoatLook(), avatar: state.avatar, cat: state.catCosmetics, truck: state.truckLook }); return deep(s); },
  'the counter in Lite': () => { const f = fakeScene(); new SushiCounterArt(f.scene, { fullBar: false, truck: state.truckLook, trophies: [] }); return flat(f.textures); },
  'the counter in 3D': () => { const s = new SushiBackdrop3D(); s.mount({ live: { dusk: 0 }, cat: { area: { x: 240, y: 60, w: 120, h: 60 }, paint: () => {} }, fullBar: false, festival: null, wall: [], trophies: [], truck: state.truckLook }); return deep(s); },
  'the ribbon scene in Lite': () => { const f = fakeScene(); new StoryStage(f.scene, 'ribbon', skin()).show(stageAt('ribbon', 11)); return { ...flat(f.textures), grill: f.textures.some((t) => t.startsWith('story-ribbon-grill')) }; },
  'the ribbon scene in 3D': () => { const s = new StorySet(); s.mount({ id: 'ribbon', ...skin() }); s.show(stageAt('ribbon', 11)); return deep(s); },
};
const flat = (t: string[]) => ({ trucks: t.filter((k) => k.includes('truck-look-')), grill: t.includes(CAMPING_GRILL) });
const deep = (s: { scene: import('three').Scene }) => {
  let grill = false;
  s.scene.traverse((o) => { if (o.name === CAMPING_GRILL) grill = true; });
  return { trucks: texturesIn(s.scene).filter((k) => k.includes('truck-look-')), grill };
};

beforeEach(() => { state.newGame(); state.truckOwned = state.sushiOwned = true; });

describe.each(Object.keys(PLACES))('%s', (name) => {
  it('holds the truck and the Lv.1 grill whatever grill you own', () => {
    for (const { level } of GRILLS) {
      state.grillLevel = level;
      const p = PLACES[name]();
      expect(p.trucks.length, `truck at grill ${level}`).toBeGreaterThan(0);
      expect(p.grill, `grill at grill ${level}`).toBe(true);
    }
  });

  it('shows today\'s paint', () => {
    for (const look of [null, painted(2), painted(5)]) {
      state.truckLook = look;
      for (const t of PLACES[name]().trucks) expect(t).toContain(truckKey(look));
    }
  });
});

it('neither changes a plate\'s pay, the grill level or its slots', () => {
  const order: SushiOrder = { kind: 'sushi', fish: { id: 1, tier: 4, species: 'grouper' }, style: 'Nigiri', cut: 'Thin', finish: 'Soy' };
  const facts = () => [GRILLS.map((g) => [g.level, g.slots]), state.grillLevel, state.grill.slots, payout('grouper', 1, true, 'Medium'), sushiListPrice(order)];
  state.grillLevel = 2;
  const before = facts();
  state.truckLook = painted(3);
  for (const look of Object.values(PLACES)) look();
  expect(facts()).toEqual(before);
});
