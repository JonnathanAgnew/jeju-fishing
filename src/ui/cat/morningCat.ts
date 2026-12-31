// The cat on the dock as the day starts. He waits for you, walks at your side and leans on your leg once you're best
// friends, and some mornings nudges a gift forward that opens by itself. One painter for 2D Lite and the 3D set, and every
// time comes from the vignette's own clock. Positions are in the vignette's 240-wide world.
import { GIFT, SHELLS } from '../../config/catCareData';
import type { CatCosmetics } from '../../config/catCosmeticsData';
import type { CatGift } from '../../systems/CatCare';
import { drawCat, idle, type Pen } from '../shop/catStyle';
import { paintCash, paintShell, paintTreat } from './catProps';
import { buildCat, type CatView } from './paintCat';

export interface Morning { gift: CatGift | null; /** He leans on the fisher's leg. */ lean: boolean; look: CatCosmetics; collar: boolean; }

/** Seconds the plain morning runs. */
const PLAIN_SEC = 2.55;
/** The fisher's walk down the dock: where it starts and ends, and how long it takes. */
export const WALK = { x0: 30, x1: 89, sec: 0.85 };
/** Where he sits, how far behind the fisher he walks, and where he stops at the end of the dock. */
const CAT = { seat: 47, heel: 10, stop: 80 };
/** The gift's own story: nudged from x0 to x1, then open, then on the planks. */
const PRESENT = { x0: 60, x1: 67, from: 0.15, to: 0.7, open: 0.8, rest: 1.15 };

const seg = (t: number, a: number, b: number) => Math.max(0, Math.min(1, (t - a) / (b - a)));
const lerp = (a: number, b: number, k: number) => a + (b - a) * k;

export const morningLength = (gift: CatGift | null): number => PLAIN_SEC + (gift ? GIFT.extraSec : 0);
/** The fisher's clock. He watches the gift open before he sets off. */
export const fisherClock = (gift: CatGift | null, t: number): number => Math.max(0, t - (gift ? GIFT.extraSec : 0));
/** Whether the gift is open, so the caption can say what it was. */
export const giftOpen = (t: number): boolean => t >= PRESENT.open;

/** What the gift was, for the caption. */
export function giftLine(g: CatGift): string {
  if (g.kind === 'cash') return `Your cat found $${g.cash}`;
  if (g.kind === 'treat') return g.cash ? `A treat, but the jar is full: +$${g.cash}` : 'A treat for the jar';
  const name = SHELLS[g.shell ?? 0].toLowerCase();
  return g.cash ? `Another ${name}: +$${g.cash}` : `A shiny ${name} for your shelf`;
}

/** Leans everything it draws toward x > 0 (or away, below 0), a row at a time, with its foot on `floor`. */
function leaning(g: Pen, floor: number, k: number): Pen {
  const pen = {
    fillStyle(c: number, a = 1) { g.fillStyle(c, a); return pen; },
    fillRect(x: number, y: number, w: number, h: number) { g.fillRect(x + Math.round((floor - y) * k * 2) / 2, y, w, h); return pen; },
  };
  return pen as unknown as Pen;
}

/** Where he is and what he does at `t`, with the fisher at `fisherX`. */
export function catAt(m: Morning, t: number, fisherX: number): { x: number; view: Partial<CatView>; flip: boolean; lean: number } {
  const gait = Math.floor(t * 12) % 8, walked = fisherClock(m.gift, t), pushed = PRESENT.x1 - PRESENT.x0;
  if (m.gift && t < PRESENT.rest + 0.25) {
    const push = seg(t, PRESENT.from, PRESENT.to), back = seg(t, PRESENT.rest, PRESENT.rest + 0.24), x = CAT.seat + pushed * (push - back);
    if (push > 0 && push < 1) return { x, view: { body: 'walk', gait, sniff: true, eyes: 'half' }, flip: false, lean: 0 };
    if (back > 0 && back < 1) return { x, view: { body: 'walk', gait }, flip: true, lean: 0 };
    return { x, view: { body: 'sit', look: 1, eyes: 'wide' }, flip: false, lean: 0 };
  }
  if (!m.lean) return { x: CAT.seat, view: { body: 'sit', look: fisherX < CAT.seat ? -1 : 1, eyes: 'open' }, flip: false, lean: 0 };
  // Against the fisher's leg: in front while the fisher stands, at heel once they walk.
  const start = m.gift ? CAT.seat : WALK.x0 - CAT.heel, x = Math.min(CAT.stop, Math.max(start, fisherX - CAT.heel));
  if (walked >= WALK.sec) return { x, view: { body: 'sit', look: 1, eyes: 'open' }, flip: false, lean: 0 };
  if (walked > 0 && x > start) return { x, view: { body: 'walk', gait, eyes: 'happy' }, flip: false, lean: 0.2 };
  return { x, view: { body: 'sit', look: fisherX < x ? -1 : 1, eyes: 'happy' }, flip: false, lean: fisherX < x ? -0.2 : 0.2 };
}

/** `place` moves positions along the dock, and nothing else, where the dock is drawn longer than the 2D one. */
export function paintMorning(g: Pen, m: Morning, t: number, fisherX: number, floor: number, place = (x: number) => x): void {
  if (m.gift) paintGift(g, m.gift, t, fisherX, floor, place);
  const c = catAt(m, t, fisherX), x = place(c.x);
  g.fillStyle(0x1c1034, 0.22).fillRect(x - 9, floor - 0.5, 18, 1.5);
  drawCat(c.lean ? leaning(g, floor, c.lean) : g, buildCat(m.look, m.collar), { ...idle(t), ...c.view }, x, floor, c.flip);
}

function paintGift(g: Pen, gift: CatGift, t: number, fisherX: number, floor: number, place: (x: number) => number): void {
  if (fisherClock(gift, t) > 0 && fisherX > PRESENT.x1 - 6) return; // the fisher has picked it up
  const x = Math.round(place(lerp(PRESENT.x0, PRESENT.x1, seg(t, PRESENT.from, PRESENT.to))) * 2) / 2;
  if (!giftOpen(t)) { paintParcel(g, x, floor); return; }
  const rise = seg(t, PRESENT.open, PRESENT.rest), y = floor - Math.sin(rise * Math.PI) * 14, burst = seg(t, PRESENT.open, PRESENT.open + 0.4);
  if (burst < 1) {
    // The wrapping flies apart: ribbon and paper, thinning as they go.
    for (let i = 0; i < 8; i++) {
      const a = (-Math.PI * (i + 0.5)) / 8, r = 4 + burst * 12, fall = burst * burst * 7;
      g.fillStyle(i % 2 ? 0xe8485a : 0xf0d8a0, 1 - burst).fillRect(Math.round((x + Math.cos(a) * r) * 2) / 2, Math.round((floor - 5 + Math.sin(a) * r + fall) * 2) / 2, 1.5, 1);
    }
  }
  const at = Math.round(y * 2) / 2;
  if (gift.kind === 'shell') paintShell(g, gift.shell ?? 0, x, at);
  else if (gift.kind === 'treat') paintTreat(g, x, at);
  else paintCash(g, x, at);
  // Two slow glints.
  for (const [dx, dy, o] of [[-6, -9, 0], [6, -6, 0.5]] as const) {
    const k = Math.sin((t * 1.6 + o) * Math.PI * 2);
    if (k > 0.2) g.fillStyle(0xfff4d0, k).fillRect(x + dx - 1, at + dy, 2.5, 0.5).fillRect(x + dx, at + dy - 1, 0.5, 2.5);
  }
}

/** Something small in brown paper with a red ribbon. */
function paintParcel(g: Pen, x: number, floor: number): void {
  const X = x - 4.5, Y = floor - 7;
  g.fillStyle(0x3a2030).fillRect(X, Y, 9, 7);
  g.fillStyle(0xd8a868).fillRect(X + 0.5, Y + 0.5, 8, 6);
  g.fillStyle(0xf0cc90).fillRect(X + 0.5, Y + 0.5, 8, 1).fillRect(X + 0.5, Y + 0.5, 1, 5);
  g.fillStyle(0xa87840).fillRect(X + 0.5, Y + 5.5, 8, 1).fillRect(X + 7.5, Y + 1.5, 1, 4);
  g.fillStyle(0xe0384c).fillRect(X + 3.5, Y, 2, 6.5).fillRect(X + 0.5, Y + 2.5, 8, 1.5);
  g.fillStyle(0xff8a94).fillRect(X + 3.5, Y + 0.5, 0.5, 6);
  g.fillStyle(0x3a2030).fillRect(X + 1, Y - 3, 3, 3).fillRect(X + 5, Y - 3, 3, 3);
  g.fillStyle(0xe0384c).fillRect(X + 1.5, Y - 2.5, 2, 2).fillRect(X + 5.5, Y - 2.5, 2, 2).fillRect(X + 3.5, Y - 1.5, 2, 1.5);
}
