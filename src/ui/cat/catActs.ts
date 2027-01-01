// How the cat looks at play: which pose goes with each thing CatChase has him do, and what he leaves around him (the
// laser dot, his shadow, crumbs, wool, a z). Everything paints with fillStyle and fillRect, for a Graphics or a canvas.
import { CUDDLE, MEAL } from '../../config/catCareData';
import type { CatCosmetics } from '../../config/catCosmeticsData';
import { mealFor, withFace } from '../../systems/CatCare';
import type { CatAct, CatChase } from '../../systems/CatChase';
import { type Ball, lobTo, stepBall } from '../../systems/YarnBall';
import { catRuns, drawCat, idle, type Pen } from '../shop/catStyle';
import { paintHeart, paintTreat, paintYarn, WOOL } from './catProps';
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
  /** Where a lob would come down now. */
  aim?: number | null;
  /** Draw him asleep while nobody plays. Off where a daily routine draws him instead. */
  naps: boolean;
}

const HEART_SEC = 1.4;
/** Where his mouth is when he trots, from the middle of his paws, and the underside of what hangs from it. */
const MOUTH = { x: 12, y: 5 };
/** A pose whose swish is tied to its stride, so a sprint paints 8 sprites and not hundreds. */
const still = (gait: number): Partial<CatView> => ({ gait, tail: gait, breath: 0, ear: 0 });

/** The pose for what he is doing now. `flip` turns a side pose to the left. */
export function playView(chase: Pick<CatChase, 'act' | 't' | 'facing' | 'speed'>, t: number): { view: Partial<CatView>; flip: boolean } {
  const flip = chase.facing < 0, look = chase.facing, at = (fps: number) => Math.floor(chase.t * fps) % 8;
  switch (chase.act) {
    case 'routine': return { view: { body: 'nap', eyes: 'shut' }, flip: false };
    case 'chase': {
      const v = Math.abs(chase.speed);
      if (v < 4) return { view: { body: 'crouch', ...still(0), look: 1 }, flip };
      return { view: { body: v > 40 ? 'run' : 'walk', ...still(at(v > 40 ? 16 : 12)), look: 1 }, flip };
    }
    case 'zoomies': return { view: { body: 'run', ...still(at(20)), eyes: 'wide', look: 1 }, flip };
    // He faces the way he was going until the skid is over, and slides against it.
    case 'skid': return { view: { body: 'skid', ...still(at(10)), eyes: 'wide', look: 1 }, flip };
    case 'crouch': return { view: { body: 'crouch', ...still(at(22)), look: 1 }, flip };
    case 'pounce': return { view: { body: 'pounce', ...still(0), look: 1 }, flip };
    case 'proud': return { view: { body: 'sit', look, blush: true }, flip: false };
    case 'trot': case 'greet': return { view: { body: 'walk', gait: Math.floor(t * 10) % 8, look: 1 }, flip };
    case 'eat': return { view: { body: 'eat', gait: chase.t > MEAL.eyesSec ? Math.floor(chase.t * 9) % 2 : 0, look: 1 }, flip };
    case 'happy': return { view: { body: 'sit', look, blush: true }, flip: false };
    case 'sniff': return { view: { body: 'stand', sniff: true, gait: Math.floor(t * 5) % 2, eyes: 'half', look: 1 }, flip };
    case 'pet': return { view: { body: 'sit', look, eyes: 'happy', blush: true }, flip: false };
    case 'belly': return { view: { body: 'belly', gait: at(6), eyes: 'happy', blush: true }, flip };
    case 'loaf': return { view: { body: 'loaf', look, eyes: chase.t < CUDDLE.loafSec * 0.3 ? 'half' : 'shut' }, flip: false };
    // Ready to spring for a moment, then he sits and looks from the ball to you.
    case 'wait': return chase.t % 4 < 1.4 ? { view: { body: 'crouch', ...still(at(14)), look: 1 }, flip } : { view: { body: 'sit', look }, flip: false };
    case 'fetch': return Math.abs(chase.speed) < 4 ? { view: { body: 'crouch', ...still(at(22)), look: 1 }, flip } : { view: { body: 'run', ...still(at(20)), look: 1 }, flip };
    case 'leap': return { view: { body: 'pounce', ...still(0), look: 1 }, flip };
    case 'carry': return { view: { body: 'walk', ...still(at(16)), look: 1, blush: true }, flip };
    case 'drop': return { view: { body: 'sit', look, blush: true }, flip: false };
    case 'sit': return { view: { body: 'sit', look }, flip: false };
  }
}

/** The face that goes with fetch, whatever face he wears the rest of the day. */
const FETCH_FACE: Partial<Record<CatAct, 'big-eyes' | 'happy'>> = { wait: 'big-eyes', fetch: 'big-eyes', leap: 'big-eyes', carry: 'happy', drop: 'happy' };

export function paintPlay(g: Pen, s: PlayScene): void {
  const { chase, floor, t } = s, eating = MEAL.eyesSec + MEAL.crunchSec, { yarn } = chase, faced = FETCH_FACE[chase.act];
  if (yarn?.where === 'hand' && s.aim != null) paintLob(g, chase, s.aim, floor, t);
  if (yarn && yarn.where !== 'mouth') paintWool(g, yarn, floor);
  if (chase.busy || s.naps) {
    const { view, flip } = playView(chase, t), fed = chase.mealT !== null && chase.mealT < eating + MEAL.happySec;
    const cat = buildCat(faced ? withFace(s.look, faced) : fed ? mealFor(s.look, chase.mealT!) : s.look, s.collar), blink = view.eyes === undefined && t % 3.7 < 0.12 ? 'shut' as const : view.eyes ?? 'open';
    const full = { ...idle(t), ...view, eyes: chase.act === 'eat' ? 'open' as const : blink }, y = floor - Math.round(chase.air * 2) / 2;
    const half = Math.max(4, catRuns(cat, full).w / 2 - 2 - chase.air * 0.4), sunk = chase.air > 0 ? 0.12 : 0.2;
    for (const [w, h] of [[half, 1], [half - 1.5, 1.5]]) g.fillStyle(0x1c1034, sunk).fillRect(chase.x - w, floor - h / 2, w * 2, h);
    if (chase.act === 'skid') paintDust(g, chase.x + chase.facing * 9, chase.facing, floor, chase.t);
    drawCat(g, cat, full, chase.x, y, flip);
    if (chase.act === 'eat') paintMeal(g, chase.x + chase.facing * 12.5 * cat.scale, floor, chase.t);
    else if (yarn?.where === 'mouth') paintYarn(g, chase.x + chase.facing * MOUTH.x * cat.scale, y - MOUTH.y * cat.scale);
    else if (chase.act === 'routine' || (chase.act === 'loaf' && view.eyes === 'shut')) paintSnore(g, chase.x + 8, floor - 15, t);
  }
  if (chase.dot !== null) paintDot(g, chase.dot, floor, t);
  for (const h of s.hearts) if (h.age >= 0 && h.age < HEART_SEC) paintHeart(g, h.x + Math.round(Math.sin(h.age * 5 + h.x)), h.y - 3, h.age < HEART_SEC * 0.6 ? 1 : (1 - h.age / HEART_SEC) / 0.4);
}

/** A hot red point with a glow that lies flat on the planks and flickers a little. */
export function paintDot(g: Pen, x: number, floor: number, t: number): void {
  const X = Math.round(x * 2) / 2, y = floor - 0.5, k = 0.85 + 0.15 * Math.sin(t * 31);
  for (const [w, h, a] of [[7, 2, 0.1], [5, 3, 0.16], [3, 2, 0.34]]) g.fillStyle(0xff2038, a * k).fillRect(X - w, y - h / 2, w * 2, h);
  g.fillStyle(0xff3040, 0.95).fillRect(X - 1.5, y - 0.5, 3, 1).fillRect(X - 1, y - 1, 2, 2);
  g.fillStyle(0xfff0f0).fillRect(X - 0.5, y - 0.5, 1, 1);
}

/** The treat under his nose, then crumbs jumping off it. */
function paintMeal(g: Pen, x: number, floor: number, t: number): void {
  if (t < MEAL.eyesSec) { paintTreat(g, x, floor); return; }
  const chew = t - MEAL.eyesSec;
  for (let i = 0; i < 6; i++) {
    const age = (chew * 2.2 + i / 6) % 1, dir = i % 2 ? 1 : -1;
    g.fillStyle(i % 3 ? 0xe8ac60 : 0xa05c28, 1 - age * 0.5).fillRect(Math.round((x + dir * (1 + age * (3 + i))) * 2) / 2, floor - 1 - Math.round(Math.sin(age * Math.PI) * (3 + i % 3) * 2) / 2, i % 3 ? 0.5 : 1, 0.5);
  }
}

/** The ball with its shadow under it and, while it rolls, the loose end lying behind it. */
function paintWool(g: Pen, b: Ball, floor: number): void {
  const X = Math.round(b.x * 2) / 2, high = Math.min(1, b.h / 40), half = 3.5 - high * 1.5;
  g.fillStyle(0x1c1034, 0.24 - high * 0.1).fillRect(X - half, floor - 0.5, half * 2, 1);
  if (b.h === 0 && b.vx !== 0) {
    const back = b.vx > 0 ? -1 : 1;
    for (let i = 0; i < 20; i++) g.fillStyle(i % 5 ? WOOL.mid : WOOL.light).fillRect(X + back * (2 + i / 2), floor - 0.5 - (Math.sin((b.x + i) * 0.55) > 0.2 ? 0.5 : 0), 0.5, 0.5);
  }
  paintYarn(g, X, floor - Math.round(b.h * 2) / 2, b.turn);
}

/** A dotted arc to where the ball would come down, and a ring on the planks there. */
function paintLob(g: Pen, chase: CatChase, to: number, floor: number, t: number): void {
  const b = { ...chase.yarn!, ...lobTo(chase.yarn!, to), bounces: 0 }, every = 6;
  for (let i = 0; i < 400 && b.bounces === 0; i++) {
    stepBall(b, chase.strip, 1 / 120);
    if ((i - Math.floor(t * 40)) % every === 0 && b.bounces === 0) g.fillStyle(0x1c1034, 0.35).fillRect(b.x - 1, floor - b.h - 4, 2.5, 2.5).fillStyle(0xfff0d0, 0.95).fillRect(b.x - 0.5, floor - b.h - 3.5, 1.5, 1.5);
  }
  const X = Math.round(b.x), wide = 5 + Math.round(Math.sin(t * 6));
  for (const [dy, half] of [[-1.5, wide - 2], [1, wide - 2]]) g.fillStyle(0xfff0d0, 0.95).fillRect(X - half, floor + dy, half * 2, 0.5);
  for (const side of [-1, 1]) g.fillStyle(0xfff0d0, 0.95).fillRect(X + side * wide - 0.5, floor - 1, 1, 1.5);
}

/** Puffs kicked up in front of his heels. */
function paintDust(g: Pen, x: number, dir: number, floor: number, t: number): void {
  for (let i = 0; i < 4; i++) {
    const r = 1 + i * 0.5 + t * 4, a = Math.max(0, 0.6 - t * 1.6);
    g.fillStyle(0xf2e2c8, a).fillRect(x + dir * (i * 2 + t * 12) - r / 2, floor - r - i * 0.5, r, r * 0.75);
  }
}

/** Two z's drifting up, out of step. */
function paintSnore(g: Pen, x: number, y: number, t: number): void {
  for (const big of [0, 1]) {
    const f = ((t + big * 1.3) % 2.6) / 2.6, X = Math.round((x + big * 3 + f * 5) * 2) / 2, Y = Math.round((y - f * 11) * 2) / 2, w = 2 + big;
    g.fillStyle(0xfff6ea, f < 0.7 ? 0.9 : (1 - f) * 3);
    g.fillRect(X, Y, w, 0.5).fillRect(X, Y + w - 0.5, w, 0.5);
    for (let i = 1; i < w * 2 - 1; i++) g.fillRect(X + w - 0.5 - i * 0.5, Y + i * 0.5, 0.5, 0.5);
  }
}
