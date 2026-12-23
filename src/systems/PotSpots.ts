// The seafloor the crab pots go down on, free of Phaser so it can be simulated. The map is seeded by
// the day, so leaving and coming back shows the same ground. Yield is worked out from the signs of life
// you can see and nothing else: what looks alive is alive.
import { CLUE_KINDS, CLUE_YIELD, SPOT, type ClueKind, type SpotGrade } from '../config/trapData';

/** Where a pot may land (its base, world units). The skiff floats above this. */
export const FLOOR = { x0: 26, x1: 454, y0: 58, y1: 226 };
/** Seen at three-quarters: a step up the screen covers more ground than a step across. */
export const TILT = 0.74;
export const groundDist = (x0: number, y0: number, x1: number, y1: number): number => Math.hypot(x1 - x0, (y1 - y0) / TILT);

export interface Point { x: number; y: number; }
export interface Clue extends Point { kind: ClueKind; seed: number; }
export interface Seafloor { seed: number; clues: Clue[]; primes: Point[]; stones: Point[]; start: Point; }

/** mulberry32: small, seedable, good enough for scenery. */
export function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Where each kind sits within a site, so neighbours stay readable: rock behind, tracks in front. */
const PLACE: Record<ClueKind, [number, number]> = { kelp: [-3, -15], wreck: [0, -14], bubbles: [20, 3], trail: [-13, 9], shrimp: [7, 12] };

export function makeSeafloor(day: number): Seafloor {
  const rng = seeded(day * 7919 + 101);
  const sites: Point[] = [];
  const spot = (gap: number): Point => {
    // Any spot that keeps its distance; the gap eases off if the map is crowded.
    for (let g = gap; ; g -= 4) for (let i = 0; i < 40; i++) {
      const p = { x: Math.round(FLOOR.x0 + 24 + rng() * (FLOOR.x1 - FLOOR.x0 - 48)), y: Math.round(FLOOR.y0 + 14 + rng() * (FLOOR.y1 - FLOOR.y0 - 28)) };
      if (sites.every((s) => groundDist(s.x, s.y, p.x, p.y) >= g)) { sites.push(p); return p; }
    }
  };
  const bag = (from: ClueKind[]) => { const b = [...from]; return () => b.splice(Math.floor(rng() * b.length), 1)[0]; };
  const clues: Clue[] = [];
  const grow = (at: Point, kinds: ClueKind[]) => {
    for (const kind of kinds) {
      const [dx, dy] = kinds.length > 1 ? PLACE[kind] : [0, 0];
      clues.push({ kind, x: Math.round(at.x + dx + (rng() - 0.5) * 5), y: Math.round(at.y + dy + (rng() - 0.5) * 4), seed: Math.floor(rng() * 1e6) });
    }
  };

  const primes = Array.from({ length: SPOT.primes }, () => spot(130));
  const living = CLUE_KINDS.filter((k) => k !== 'wreck');
  for (const p of primes) { const take = bag(living); grow(p, [take(), take(), take()]); }
  // One wreck a map. It shelters something, but it is never the jackpot it looks like.
  for (let i = 0; i < SPOT.goods; i++) { const take = bag(living); grow(spot(92), i === 0 ? ['wreck', bag(['trail', 'bubbles', 'shrimp'])()] : [take(), take()]); }
  const lone = bag([...living, 'bubbles', 'kelp']);
  for (let i = 0; i < SPOT.decoys; i++) grow(spot(80), [lone()]);
  const stones = Array.from({ length: 4 }, () => spot(62)); // bare rock: nobody home
  // Set out over empty ground, well away from the best of it.
  const map: Seafloor = { seed: day, clues, primes, stones, start: { x: 240, y: 146 } };
  let best = -1;
  for (let x = 100; x <= 380; x += 20) for (let y = 90; y <= 200; y += 10) {
    const gap = Math.min(...clues.map((c) => groundDist(c.x, c.y, x, y)));
    if (gap > best) { best = gap; map.start = { x, y }; }
  }
  return map;
}

/** 1 inside `from`, easing to 0 at `to`. */
const fade = (d: number, from: number, to: number) => { const t = Math.max(0, Math.min(1, (d - from) / (to - from))); return 1 - t * t * (3 - 2 * t); };

/** How rich the ground is at a point, 0-1. Pots already down have spent the ground around them. */
export function yieldAt(map: Seafloor, x: number, y: number, pots: Point[] = []): number {
  const best: Partial<Record<ClueKind, number>> = {};
  for (const c of map.clues) {
    const v = CLUE_YIELD[c.kind] * fade(groundDist(c.x, c.y, x, y), SPOT.heart, SPOT.reach);
    best[c.kind] = Math.max(best[c.kind] ?? 0, v);
  }
  let v = SPOT.sand;
  for (const k of CLUE_KINDS) v += best[k] ?? 0;
  for (const p of pots) v *= 1 - fade(groundDist(p.x, p.y, x, y), SPOT.spentCore, SPOT.spent);
  return Math.min(1, v);
}

export const gradeOf = (y: number): SpotGrade => (y >= SPOT.perfect ? 'perfect' : y >= SPOT.good ? 'good' : 'low');
export const tooClose = (x: number, y: number, pots: Point[]): boolean => pots.some((p) => groundDist(p.x, p.y, x, y) < SPOT.spentCore);
