// How the cat looks at play: which pose goes with each thing CatChase has him do, and the small things around him (the
// laser dot, hearts, crumbs, yarn, treats and shells). Everything paints with fillStyle and fillRect, for a Graphics or a canvas.
import { MEAL } from '../../config/catCareData';
import type { CatCosmetics } from '../../config/catCosmeticsData';
import { mealFor } from '../../systems/CatCare';
import type { CatChase } from '../../systems/CatChase';
import { drawCat, idle, type Pen } from '../shop/catStyle';
import { buildCat, type CatView } from './paintCat';

export interface Heart { x: number; y: number; age: number; }
export interface PlayScene {
  chase: CatChase;
  look: CatCosmetics;
  collar: boolean;
  /** World y of the planks under his paws. */
  floor: number;
  /** Clock in seconds, for tails and breathing. */
  t: number;
  hearts: readonly Heart[];
  /** Draw him asleep while nobody plays. Off where a daily routine draws him instead. */
  naps: boolean;
}

/** The pose for what he is doing now. `flip` turns a side pose to the left. */
export function playView(chase: CatChase, t: number): { view: Partial<CatView>; flip: boolean } {
  const flip = chase.facing < 0, look = chase.facing, gait = Math.floor(chase.t * 14) % 8;
  switch (chase.act) {
    case 'routine': return { view: { body: 'nap', eyes: 'shut' }, flip: false };
    case 'chase': case 'zoomies': return { view: { body: Math.abs(chase.speed) > 4 ? 'walk' : 'stand', gait, look: 1 }, flip };
    case 'trot': case 'greet': return { view: { body: 'walk', gait: Math.floor(t * 9) % 8, look: 1 }, flip };
    case 'skid': case 'crouch': case 'pounce': return { view: { body: 'bow', look: 1 }, flip };
    case 'belly': case 'loaf': return { view: { body: 'nap', eyes: 'happy' }, flip: false };
    default: return { view: { body: 'sit', look, eyes: chase.act === 'pet' ? 'happy' : 'open' }, flip: false };
  }
}

export function paintPlay(g: Pen, s: PlayScene): void {
  const { chase, floor } = s;
  if (chase.dot !== null) paintDot(g, chase.dot, floor, s.t);
  if (chase.busy || s.naps) {
    const { view, flip } = playView(chase, s.t), look = chase.mealT !== null && chase.mealT < MEAL.eyesSec + MEAL.crunchSec + MEAL.happySec ? mealFor(s.look, chase.mealT) : s.look;
    drawCat(g, buildCat(look), { ...idle(s.t), ...view }, chase.x, floor - Math.round(chase.air * 2) / 2, flip);
  }
  for (const h of s.hearts) if (h.age >= 0) g.fillStyle(0xff5c80).fillRect(h.x - 1, h.y - 1, 3, 2);
}

export function paintDot(g: Pen, x: number, floor: number, _t: number): void { g.fillStyle(0xff3030).fillRect(x - 1, floor - 1, 2, 2); }
