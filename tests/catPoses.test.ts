// Spec 09c: the cat's play poses, his collar, and which pose goes with each act.
import { beforeEach, describe, expect, it } from 'vitest';
import { SHELLS } from '../src/config/catCareData';
import { BREEDS, DEFAULT_CAT, EXPRESSIONS, PATTERNS, SIZES } from '../src/config/catCosmeticsData';
import { state } from '../src/state/GameState';
import type { CatAct } from '../src/systems/CatChase';
import { CatChase } from '../src/systems/CatChase';
import { mealFor } from '../src/systems/CatCare';
import { paintPlay, playView } from '../src/ui/cat/catActs';
import { paintBowl, paintCash, paintShell, paintTreat, WOOL } from '../src/ui/cat/catProps';
import { buildCat, type CatBody, type CatView, paintCat, REST } from '../src/ui/cat/paintCat';
import type { Pen } from '../src/ui/shop/catStyle';

const NEW: CatBody[] = ['run', 'skid', 'crouch', 'pounce', 'belly', 'loaf', 'eat'];
const BODIES: CatBody[] = ['sit', 'walk', 'nap', 'stand', 'bow', 'arch', ...NEW];
/** Every act, checked by the compiler. */
const ACTS = Object.keys({
  routine: 0, sit: 0, trot: 0, greet: 0, chase: 0, skid: 0, crouch: 0, pounce: 0, proud: 0, eat: 0, happy: 0, sniff: 0,
  pet: 0, belly: 0, loaf: 0, zoomies: 0, wait: 0, fetch: 0, leap: 0, carry: 0, drop: 0,
} satisfies Record<CatAct, 0>) as CatAct[];
const WIDEST = 38, TALLEST = 56;

/** Every rect a painter asks for. */
function rects(paint: (g: Pen) => void): { x: number; y: number; w: number; h: number; color: number }[] {
  const out: ReturnType<typeof rects> = [];
  let color = 0;
  const g = { fillStyle: (c: number) => { color = c; return g; }, fillRect: (x: number, y: number, w: number, h: number) => { out.push({ x, y, w, h, color }); return g; } };
  paint(g as unknown as Pen);
  return out;
}

beforeEach(() => { state.newGame(); });

describe('the poses', () => {
  it.each(NEW)('%s stands on the floor inside its canvas on every breed, size and face', (body) => {
    BREEDS.forEach((b, breed) => EXPRESSIONS.forEach((_, expression) => {
      const size = (breed + expression) % SIZES.length, pattern = (breed + expression) % PATTERNS.length, gait = (breed * 3 + expression) % 8;
      const s = paintCat(buildCat({ ...DEFAULT_CAT, breed, size, pattern, expression }, true), { ...REST, body, gait, look: 1 }), what = `${b.name} ${body} ${gait}`;
      expect(s.px.w, what).toBeGreaterThan(20);
      expect(s.px.h, what).toBeGreaterThan(14);
      expect(s.ox, what).toBeGreaterThan(-WIDEST);
      expect(s.ox + s.px.w, what).toBeLessThan(WIDEST);
      expect(s.oy, what).toBeGreaterThan(-TALLEST);
      // A gallop leaves the ground between strides.
      const paws = -(s.oy + s.px.h);
      expect(paws, what).toBeGreaterThanOrEqual(-1);
      expect(paws, what).toBeLessThanOrEqual(body === 'run' ? 6 : 1);
    }));
  });

  it('are all different, and a run has a stride', () => {
    const picture = (view: Partial<CatView>) => Array.from(paintCat(buildCat(DEFAULT_CAT), { ...REST, look: 1, ...view }).px.data).join();
    expect(new Set(BODIES.map((body) => picture({ body }))).size).toBe(BODIES.length);
    expect(new Set([0, 2, 4, 6].map((gait) => picture({ body: 'run', gait }))).size).toBe(4);
    expect(picture({ body: 'crouch', gait: 2 })).not.toBe(picture({ body: 'crouch', gait: 6 }));
  });

  it.each(EXPRESSIONS.map((e, i) => [e.name, i] as const))('a meal shows Big Eyes on a cat whose face is %s', (_, expression) => {
    const eat = (look: typeof DEFAULT_CAT) => Array.from(paintCat(buildCat(look), { ...REST, body: 'eat', look: 1 }).px.data).join();
    const big = EXPRESSIONS.findIndex((e) => e.id === 'big-eyes');
    expect(eat(mealFor({ ...DEFAULT_CAT, expression }, 0.2))).toBe(eat({ ...DEFAULT_CAT, expression: big }));
    expect(eat({ ...DEFAULT_CAT, expression: big })).not.toBe(eat({ ...DEFAULT_CAT, expression: 0 }));
  });
});

describe('the collar', () => {
  const count = (body: CatBody, breed: number, collar: boolean, is: (r: number, g: number, b: number) => boolean) => {
    const { data } = paintCat(buildCat({ ...DEFAULT_CAT, breed, coat: 3, pattern: 0 }, collar), { ...REST, body, eyes: 'shut' }).px;
    let n = 0;
    for (let i = 0; i < data.length; i += 4) if (data[i + 3] && is(data[i], data[i + 1], data[i + 2])) n++;
    return n;
  };
  const red = (r: number, g: number, b: number) => r > 130 && g < 90 && b < 100, gold = (r: number, g: number, b: number) => r > 200 && g > 140 && b < 110;

  it.each(BODIES)('shows red and gold in %s, on every breed', (body) => {
    BREEDS.forEach((b, breed) => {
      expect(count(body, breed, true, red) - count(body, breed, false, red), `${b.name} red`).toBeGreaterThan(3);
      expect(count(body, breed, true, gold) - count(body, breed, false, gold), `${b.name} gold`).toBeGreaterThan(2);
    });
  });

  it('keeps its own place in the sprite cache, and can ride along on a look', () => {
    expect(buildCat(DEFAULT_CAT, true).key).not.toBe(buildCat(DEFAULT_CAT).key);
    expect(buildCat({ ...DEFAULT_CAT, collar: true })).toEqual(buildCat(DEFAULT_CAT, true));
  });
});

describe('at play', () => {
  it('has a pose for every act, turned the way he faces', () => {
    for (const act of ACTS) for (const facing of [1, -1] as const) for (const speed of [0, 20, 95]) {
      const { view, flip } = playView({ act, t: 0.2, facing, speed }, 1), front = ['sit', 'nap', 'loaf'].includes(view.body!);
      expect(BODIES, act).toContain(view.body);
      expect(flip, act).toBe(!front && facing < 0);
    }
    const body = (act: CatAct, speed = 0) => playView({ act, t: 0.2, facing: 1, speed }, 1).view.body;
    expect([body('chase', 90), body('skid'), body('crouch'), body('pounce'), body('belly'), body('loaf'), body('eat'), body('zoomies')])
      .toEqual(['run', 'skid', 'crouch', 'pounce', 'belly', 'loaf', 'eat', 'run']);
  });

  it('paints the dot, the yarn and the hearts, and leaves a cat on his routine to someone else', () => {
    const chase = new CatChase({ x0: 0, x1: 90 }, 40, () => 0), scene = { chase, look: DEFAULT_CAT, collar: true, floor: 100, t: 1, hearts: [] as { x: number; y: number; age: number }[], naps: false };
    expect(rects((g) => paintPlay(g, scene))).toEqual([]);
    expect(rects((g) => paintPlay(g, { ...scene, naps: true })).length).toBeGreaterThan(50);
    const hearts = rects((g) => paintPlay(g, { ...scene, hearts: [{ x: 40, y: 60, age: 0.2 }] }));
    expect(new Set(hearts.map((r) => r.color)).size).toBeGreaterThanOrEqual(4);
    chase.setDot(70);
    const all = rects((g) => paintPlay(g, scene));
    expect(all.some((r) => r.color === 0xfff0f0 && Math.abs(r.x - 70) < 1)).toBe(true);
    chase.setDot(null);
    chase.takeYarn(20);
    const blue = (at: number, aim?: number) => rects((g) => paintPlay(g, { ...scene, aim })).filter((r) => r.color === WOOL.mid && Math.abs(r.x - at) < 5).length;
    expect(blue(20)).toBeGreaterThan(5);
    // Aiming adds the arc and its ring; in his mouth the ball hangs over the planks.
    expect(rects((g) => paintPlay(g, { ...scene, aim: 70 })).length).toBeGreaterThan(rects((g) => paintPlay(g, scene)).length + 8);
    chase.lobYarn(70);
    while (chase.act !== 'carry') chase.update(1 / 60);
    const wool = rects((g) => paintPlay(g, scene)).filter((r) => r.color === WOOL.mid);
    expect(wool.length).toBeGreaterThan(5);
    expect(Math.max(...wool.map((r) => r.y + r.h))).toBeLessThan(scene.floor - 2);
  });
});

describe('small things', () => {
  const shape = (paint: (g: Pen) => void) => {
    const r = rects(paint), x0 = Math.min(...r.map((q) => q.x)), x1 = Math.max(...r.map((q) => q.x + q.w)), y1 = Math.max(...r.map((q) => q.y + q.h));
    return { w: x1 - x0, mid: (x0 + x1) / 2, floor: y1, art: JSON.stringify(r) };
  };
  it('stand on the floor, centered, and the 8 shells are all different', () => {
    const shells = SHELLS.map((_, i) => shape((g) => paintShell(g, i, 50, 80)));
    expect(new Set(shells.map((s) => s.art)).size).toBe(SHELLS.length);
    for (const s of [...shells, ...[paintTreat, paintCash, paintBowl].map((p) => shape((g) => p(g, 50, 80)))]) {
      expect(s.floor).toBe(80);
      expect(Math.abs(s.mid - 50)).toBeLessThanOrEqual(1);
      expect(s.w).toBeGreaterThanOrEqual(5);
    }
  });
});
