// Metal detector rules, free of Phaser: where things are buried, how the walker and the coil move over
// the sand, finding a way round props, how strong the signal is and what a dig turns up. The scene draws
// it. Tuning and the map: config/detectorData.ts.
import { BEACH, COURT, FINDS, FIND_KINDS, FOOT, HUNT, MAX_PER_SESSION, POOLS, PROPS, type FindKind, type RelicKind } from '../config/detectorData';

export interface Find { kind: FindKind; cash: number; relic?: RelicKind; }
export interface Spot { x: number; y: number; }
/** `hint` is what a sharp eye can see from above: a glint now and then, or disturbed sand. */
export interface Target extends Find, Spot { found: boolean; loose: boolean; hint: 'glint' | 'mound' | null; }
export type DigResult = { result: 'hit' | 'near'; target: Target } | { result: 'empty' };

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const turnTo = (from: number, to: number) => Math.atan2(Math.sin(to - from), Math.cos(to - from));
const BODY = { x: 6, y: 4 }; // half size of the walker's feet
const SOLIDS = PROPS.map((p) => ({ x: p.x, y: p.y, rx: FOOT[p.kind].rx + BODY.x, ry: FOOT[p.kind].ry + BODY.y }));

// ------------------------------------------------------------------ burying

/** Open sand: clear of props, of the sand their art hides, of the court, the sea and the boardwalk. */
export function canBury(x: number, y: number): boolean {
  const s = BEACH.sand;
  if (x < s.x0 || x > s.x1 || y < s.y0 || y > s.y1) return false;
  if (x > COURT.x0 && x < COURT.x1 && y > COURT.y0 && y < COURT.y1) return false;
  return PROPS.every((p) => {
    const f = FOOT[p.kind], dx = Math.abs(x - p.x), dy = y - p.y;
    return ((dx / (f.rx + 16)) ** 2 + (dy / (f.ry + 12)) ** 2 > 1) && !(dx < f.w + 5 && dy < 0 && dy > -f.tall - 4);
  });
}

function rollKind(rnd: () => number): FindKind {
  let r = rnd() * FIND_KINDS.reduce((s, k) => s + FINDS[k].weight, 0);
  for (const k of FIND_KINDS) if ((r -= FINDS[k].weight) < 0) return k;
  return 'coins';
}

/** Bury 6 to 8 things across the sand, well apart, now and then with one in a tide pool. */
export function buryTargets(rnd: () => number = Math.random): Target[] {
  const [lo, hi] = HUNT.targets, s = BEACH.sand;
  const n = lo + Math.floor(rnd() * (hi - lo + 1));
  const spots: Spot[] = [];
  if (rnd() < HUNT.poolChance) {
    const p = POOLS[Math.floor(rnd() * POOLS.length)];
    spots.push({ x: Math.round(p.x + (rnd() - 0.5) * p.rx), y: p.y + 2 });
  }
  for (let tries = 0; spots.length < n && tries < 4000; tries++) {
    const x = Math.round(s.x0 + rnd() * (s.x1 - s.x0)), y = Math.round(s.y0 + rnd() * (s.y1 - s.y0));
    const gap = tries < 2000 ? HUNT.spacing : HUNT.spacing * 0.7;
    if (Math.hypot(x - BEACH.start.x, y - BEACH.start.y) < 60 || !canBury(x, y)) continue;
    if (spots.every((o) => Math.hypot(o.x - x, o.y - y) > gap)) spots.push({ x, y });
  }
  const seen: Partial<Record<FindKind, number>> = {};
  return spots.map((at) => {
    let kind = rollKind(rnd);
    if ((seen[kind] ?? 0) >= (MAX_PER_SESSION[kind] ?? Infinity)) kind = 'coins';
    seen[kind] = (seen[kind] ?? 0) + 1;
    const [a, b] = FINDS[kind].cash, look = rnd();
    return {
      ...at, kind, cash: a + Math.floor(rnd() * (b - a + 1)), found: false, loose: false,
      relic: kind === 'relic' ? (rnd() < 0.5 ? 'hareubang' : 'celadon') : undefined,
      hint: look < 0.5 ? 'glint' : look < 0.8 ? 'mound' : null,
    };
  });
}

// ------------------------------------------------------------------ getting around

const blocked = (x: number, y: number, pad = 1) => x < BEACH.minX || x > BEACH.maxX || y < BEACH.minY || y > BEACH.maxY
  || SOLIDS.some((s) => ((x - s.x) / (s.rx + pad)) ** 2 + ((y - s.y) / (s.ry + pad)) ** 2 < 1);

/** Can you walk straight from a to b? */
function clear(a: Spot, b: Spot): boolean {
  const n = Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / 4);
  for (let i = 1; i <= n; i++) if (blocked(a.x + ((b.x - a.x) * i) / n, a.y + ((b.y - a.y) * i) / n, 0)) return false;
  return true;
}

const CELL = 9, COLS = Math.floor((BEACH.maxX - BEACH.minX) / CELL) + 1, ROWS = Math.floor((BEACH.maxY - BEACH.minY) / CELL) + 1;
const cellAt = (i: number): Spot => ({ x: BEACH.minX + (i % COLS) * CELL, y: BEACH.minY + Math.floor(i / COLS) * CELL });
let walls: Uint8Array | null = null;

/** The open cell closest to a point. */
function openCell(p: Spot): number {
  let best = 0, bd = Infinity;
  for (let i = 0; i < COLS * ROWS; i++) {
    const c = cellAt(i), d = Math.hypot(c.x - p.x, c.y - p.y);
    if (d < bd && !walls![i]) { bd = d; best = i; }
  }
  return best;
}

/** A short way from a to b round the props (A* on a coarse grid, then corners pulled tight). */
export function findPath(a: Spot, b: Spot): Spot[] {
  const goal = { x: clamp(b.x, BEACH.minX, BEACH.maxX), y: clamp(b.y, BEACH.minY, BEACH.maxY) };
  if (clear(a, goal)) return [goal];
  walls ??= Uint8Array.from({ length: COLS * ROWS }, (_, i) => { const c = cellAt(i); return blocked(c.x, c.y) ? 1 : 0; });
  const from = openCell(a), to = openCell(goal), end = cellAt(to);
  const cost = new Float32Array(COLS * ROWS).fill(Infinity), via = new Int32Array(COLS * ROWS).fill(-1), done = new Uint8Array(COLS * ROWS);
  const open = [from], ahead = (i: number) => { const c = cellAt(i); return Math.hypot(c.x - end.x, c.y - end.y); };
  cost[from] = 0;
  while (open.length) {
    let k = 0;
    for (let i = 1; i < open.length; i++) if (cost[open[i]] + ahead(open[i]) < cost[open[k]] + ahead(open[k])) k = i;
    const cur = open.splice(k, 1)[0];
    if (cur === to) break;
    if (done[cur]) continue;
    done[cur] = 1;
    const cx = cur % COLS, cy = Math.floor(cur / COLS);
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const x = cx + dx, y = cy + dy, i = y * COLS + x;
      if ((!dx && !dy) || x < 0 || y < 0 || x >= COLS || y >= ROWS || walls[i] || done[i]) continue;
      if (dx && dy && (walls[cy * COLS + x] || walls[y * COLS + cx])) continue;
      const c = cost[cur] + (dx && dy ? CELL * 1.414 : CELL);
      if (c < cost[i]) { cost[i] = c; via[i] = cur; open.push(i); }
    }
  }
  const cells: Spot[] = [goal];
  for (let i = to; i !== -1 && i !== from; i = via[i]) cells.unshift(cellAt(i));
  const path: Spot[] = [];
  for (let at = a, i = 0; i < cells.length;) {
    let j = cells.length - 1;
    while (j > i && !clear(at, cells[j])) j--;
    path.push(at = cells[j]);
    i = j + 1;
  }
  return path;
}

// ------------------------------------------------------------------ the hunt

export class DetectorHunt {
  targets: Target[];
  battery = HUNT.battery;
  x = BEACH.start.x;
  y = BEACH.start.y;
  vx = 0;
  vy = 0;
  /** Which way the walker faces, and where the detector points right now (radians, 0 = right). */
  face = 0;
  aim = 0;
  /** Where a click sent the walker: the coil ends up here. */
  goal: Spot | null = null;
  private path: Spot[] = [];
  private closest = Infinity; // how near the last click we have come, and for how long no nearer
  private stuck = 0;
  private turning = 0;
  private held = 0;

  constructor(rnd: () => number = Math.random) { this.targets = buryTargets(rnd); }

  get coilX(): number { return this.x + Math.cos(this.aim) * HUNT.reach; }
  get coilY(): number { return this.y + Math.sin(this.aim) * HUNT.reach * HUNT.tilt; }
  get speed(): number { return Math.hypot(this.vx, this.vy); }
  get left(): number { return this.targets.filter((t) => !t.found).length; }
  get finds(): Target[] { return this.targets.filter((t) => t.found); }
  get total(): number { return this.finds.reduce((s, t) => s + t.cash, 0); }

  private nearest(): { t: Target; d: number } | null {
    let best: { t: Target; d: number } | null = null;
    for (const t of this.targets) {
      const d = Math.hypot(t.x - this.coilX, t.y - this.coilY);
      if (!t.found && (!best || d < best.d)) best = { t, d };
    }
    return best;
  }

  /** 0 (nothing) to 1 (right on top of it). */
  signal(): number {
    const n = this.nearest();
    if (!n || n.d >= HUNT.range) return 0;
    return clamp((HUNT.range - n.d) / (HUNT.range - HUNT.clean), 0, 1) ** HUNT.signalCurve;
  }

  /** Steer by hand: a tap is a small step, holding builds up to a full walk, no faster on a diagonal. A stick tilted halfway walks at half the pace. */
  walkKeys(dt: number, dx: number, dy: number): void {
    const len = Math.hypot(dx, dy);
    if (len) this.goal = null;
    this.held = len ? this.held + dt : 0;
    const pace = len ? (Math.min(1, 0.4 + this.held * 1.8) * Math.min(1, len)) / len : 0;
    this.move(dt, dx * pace, dy * pace);
  }

  /** Send the coil to a point on the beach. */
  walkTo(x: number, y: number): void {
    this.goal = { x, y };
    this.path = findPath(this, this.goal);
    this.closest = Infinity;
    this.stuck = 0;
  }

  /** Follow the last click: round the props first, then ease the coil onto the spot. */
  follow(dt: number): void {
    const goal = this.goal!;
    this.held = 0;
    while (this.path.length > 1 && Math.hypot(this.path[0].x - this.x, this.path[0].y - this.y) < 6) this.path.shift();
    let dx = goal.x - this.coilX, dy = goal.y - this.coilY, pace = 1;
    if (this.path.length > 1) { dx = this.path[0].x - this.x; dy = this.path[0].y - this.y; } else pace = clamp(Math.hypot(dx, dy) / 26, 0.14, 1);
    const d = Math.hypot(dx, dy);
    if (d < 1.5) { this.goal = null; this.move(dt, 0, 0); return; }
    this.move(dt, (dx / d) * pace, (dy / d) * pace);
    // A spot the walker can't get any closer to: stop there.
    const togo = d + this.path.length * 1000;
    if (togo < this.closest - 0.5) { this.closest = togo; this.stuck = 0; } else this.stuck += dt;
    if (this.stuck > 0.6) this.stop();
  }

  /** wx, wy: direction and pace, 0 to 1. */
  private move(dt: number, wx: number, wy: number): void {
    const want = Math.hypot(wx, wy) * HUNT.speed, gx = wx * HUNT.speed - this.vx, gy = wy * HUNT.speed - this.vy, gap = Math.hypot(gx, gy);
    const slowing = want < this.speed || wx * this.vx + wy * this.vy < 0;
    const k = gap ? Math.min(1, ((slowing ? HUNT.brake : HUNT.accel) * dt) / gap) : 0;
    this.vx += gx * k;
    this.vy += gy * k;
    if (want > 0) this.turn(Math.atan2(wy, wx), this.speed * dt);
    const off = turnTo(this.aim, this.face);
    this.aim += clamp(off, -HUNT.swing * dt, HUNT.swing * dt);
    this.step(this.vx * dt, this.vy * dt);
  }

  /** Small changes of direction turn the walker at once; a sharp one only after a few steps that way. */
  private turn(dir: number, moved: number): void {
    const off = Math.abs(turnTo(this.face, dir));
    if (off < 0.3) { this.face = dir; this.turning = 0; return; }
    this.turning += moved;
    if (this.turning > (HUNT.backstep * off) / Math.PI) { this.face = dir; this.turning = 0; }
  }

  /** Move, sliding along anything in the way. */
  private step(dx: number, dy: number): void {
    const x0 = this.x, y0 = this.y, len = Math.hypot(dx, dy);
    this.x += dx;
    this.y += dy;
    const hit = this.pushOut();
    if (hit && len > 0 && Math.hypot(this.x - x0, this.y - y0) < len * 0.5) { // head on: slip round the nearer side
      const nx = (x0 - hit.x) / hit.rx ** 2, ny = (y0 - hit.y) / hit.ry ** 2, n = Math.hypot(nx, ny) || 1;
      const side = -ny * dx + nx * dy || x0 - hit.x || 1, s = (Math.sign(side) * len * 0.7) / n;
      this.x += -ny * s;
      this.y += nx * s;
      this.pushOut();
    }
    this.x = clamp(this.x, BEACH.minX, BEACH.maxX);
    this.y = clamp(this.y, BEACH.minY, BEACH.maxY);
  }

  private pushOut(): (typeof SOLIDS)[number] | null {
    let hit: (typeof SOLIDS)[number] | null = null;
    for (const s of SOLIDS) {
      const qx = (this.x - s.x) / s.rx, qy = (this.y - s.y) / s.ry, q = Math.hypot(qx, qy);
      if (q >= 1) continue;
      hit = s;
      if (q < 0.01) this.y = s.y + s.ry; else { this.x = s.x + (qx / q) * s.rx; this.y = s.y + (qy / q) * s.ry; }
    }
    return hit;
  }

  stop(): void { this.vx = this.vy = this.held = 0; this.goal = null; }

  /** Dig under the coil. A near miss loosens the target; a miss costs battery. */
  dig(): DigResult {
    const n = this.nearest();
    if (n && n.d <= HUNT.near) {
      if (n.d <= HUNT.clean || n.t.loose) { n.t.found = true; return { result: 'hit', target: n.t }; }
      n.t.loose = true;
      return { result: 'near', target: n.t };
    }
    this.battery = Math.max(0, this.battery - HUNT.emptyDigCost);
    return { result: 'empty' };
  }
}
