// v0.4 "Pack the Cooler": polyomino helpers and the Auto-Pack solver.
//
// Auto-Pack is a small branch-and-bound search over the ice grid. It always fills the first free
// tile (row-major) either with a fish whose top-left tile lands there (any rotation) or by leaving
// it empty. Fish are tried highest $ per tile first (2× Cravings naturally come first), identical
// fish are grouped so equal orderings are never searched twice, and a fractional "$ per tile"
// bound prunes branches that cannot beat the best pack so far. The very first leaf is a greedy
// highest-value-first fill, so even when the time cap (a few ms) runs out the result is good.
import { COOLER_TUNING } from '../config/coolerData';

export type Cell = readonly [number, number];

/** '#' rows → cells. */
export function shapeCells(rows: readonly string[]): Cell[] {
  const out: Cell[] = [];
  rows.forEach((r, y) => [...r].forEach((ch, x) => { if (ch === '#') out.push([x, y]); }));
  return out;
}

export function cellsSize(cells: readonly Cell[]): { w: number; h: number } {
  let w = 0, h = 0;
  for (const [x, y] of cells) { w = Math.max(w, x + 1); h = Math.max(h, y + 1); }
  return { w, h };
}

/** Rotate a shape 90° clockwise `times` times; the result is normalized to start at (0, 0). */
export function rotateCells(cells: readonly Cell[], times: number): Cell[] {
  let out: Cell[] = cells.map(([x, y]) => [x, y] as Cell);
  for (let t = 0; t < ((times % 4) + 4) % 4; t++) {
    const { h } = cellsSize(out);
    out = out.map(([x, y]) => [h - 1 - y, x] as Cell);
  }
  return out;
}

export interface PackGrid { cols: number; rows: number; blocked: readonly (readonly [number, number])[]; }

export interface PackItem {
  id: number;
  cells: readonly Cell[]; // base (rotation 0) shape
  value: number; // tonight's estimated $ (craving bonus included)
  craving: boolean;
  key: string; // identical fish share a key (species + craving)
}

export interface Placement { id: number; x: number; y: number; rot: number; }

export interface PackResult { placements: Placement[]; value: number; tiles: number; usable: number; nodes: number; ms: number; }

interface Orient { rot: number; offs: [number, number][]; } // offsets from the shape's anchor tile
interface Kind { ids: number[]; tiles: number; value: number; density: number; orients: Orient[]; }

function orientsOf(cells: readonly Cell[]): Orient[] {
  const seen = new Set<string>();
  const out: Orient[] = [];
  for (let rot = 0; rot < 4; rot++) {
    const c = rotateCells(cells, rot).sort((a, b) => a[1] - b[1] || a[0] - b[0]);
    const sig = c.map(([x, y]) => `${x},${y}`).join(';');
    if (seen.has(sig)) continue;
    seen.add(sig);
    const [ax, ay] = c[0]; // first tile in row-major order
    out.push({ rot, offs: c.map(([x, y]) => [x - ax, y - ay]) });
  }
  return out;
}

/** Best pack of `items` into `grid` (highest value, a 100% fill weighted like its +10% tip). */
export function autoPack(grid: PackGrid, items: readonly PackItem[], budgetMs = COOLER_TUNING.solverBudgetMs): PackResult {
  const t0 = performance.now();
  const { cols, rows } = grid;
  const N = cols * rows;
  const occ = new Uint8Array(N);
  for (const [x, y] of grid.blocked) if (x >= 0 && y >= 0 && x < cols && y < rows) occ[y * cols + x] = 1;
  let usable = 0;
  for (let i = 0; i < N; i++) if (!occ[i]) usable++;

  // Group identical fish into kinds, best $ per tile first (ties: Cravings, then bigger fish).
  const byKey = new Map<string, Kind & { craving: boolean }>();
  for (const it of items) {
    const k = byKey.get(it.key);
    if (k) { k.ids.push(it.id); continue; }
    const tiles = it.cells.length;
    byKey.set(it.key, { ids: [it.id], tiles, value: it.value, density: it.value / tiles, orients: orientsOf(it.cells), craving: it.craving });
  }
  const kinds = [...byKey.values()].sort((a, b) => b.density - a.density || Number(b.craving) - Number(a.craving) || b.tiles - a.tiles);
  const left = kinds.map((k) => k.ids.length);

  const tightMult = COOLER_TUNING.tightPackScore;
  let best = -1;
  let bestStack: Placement[] = [];
  let bestValue = 0, bestTiles = 0;
  const stack: { kind: number; x: number; y: number; rot: number }[] = [];
  let nodes = 0;
  let stop = false;

  // Fractional knapsack bound on the free tiles still undecided.
  const bound = (free: number) => {
    let ub = 0;
    for (let i = 0; i < kinds.length && free > 0; i++) {
      if (!left[i]) continue;
      const take = Math.min(free, left[i] * kinds[i].tiles);
      ub += take * kinds[i].density;
      free -= take;
    }
    return ub;
  };

  const fits = (o: Orient, px: number, py: number) => {
    for (const [dx, dy] of o.offs) {
      const x = px + dx, y = py + dy;
      if (x < 0 || y < 0 || x >= cols || y >= rows || occ[y * cols + x]) return false;
    }
    return true;
  };
  const mark = (o: Orient, px: number, py: number, v: 0 | 1) => { for (const [dx, dy] of o.offs) occ[(py + dy) * cols + px + dx] = v; };

  const dfs = (pos: number, value: number, filled: number, holes: number, free: number) => {
    if (stop) return;
    if ((++nodes & 255) === 0 && (performance.now() - t0 > budgetMs || nodes > COOLER_TUNING.solverNodeCap)) { stop = true; return; }
    while (pos < N && occ[pos]) pos++;
    if (pos >= N || free === 0) {
      const score = value * (filled === usable ? tightMult : 1);
      if (score > best) {
        best = score; bestValue = value; bestTiles = filled;
        bestStack = stack.map((s) => ({ id: -1 - s.kind, x: s.x, y: s.y, rot: s.rot }));
      }
      return;
    }
    const ub = value + bound(free);
    if (ub * (holes === 0 ? tightMult : 1) <= best) return;
    const px = pos % cols, py = (pos / cols) | 0;
    for (let k = 0; k < kinds.length; k++) {
      if (!left[k]) continue;
      const kind = kinds[k];
      if (kind.tiles > free) continue;
      for (const o of kind.orients) {
        if (!fits(o, px, py)) continue;
        mark(o, px, py, 1);
        left[k]--;
        stack.push({ kind: k, x: px, y: py, rot: o.rot });
        dfs(pos + 1, value + kind.value, filled + kind.tiles, holes, free - kind.tiles);
        stack.pop();
        left[k]++;
        mark(o, px, py, 0);
        if (stop) return;
      }
    }
    // Or leave this tile empty.
    occ[pos] = 1;
    dfs(pos + 1, value, filled, holes + 1, free - 1);
    occ[pos] = 0;
  };
  dfs(0, 0, 0, 0, usable);

  // Turn kind indices back into fish ids; the top-left anchor becomes the shape's (0, 0) origin.
  const pools = kinds.map((k) => [...k.ids]);
  const placements: Placement[] = bestStack.map((s) => {
    const kind = -1 - s.id;
    const o = kinds[kind].orients.find((q) => q.rot === s.rot)!;
    let minX = 0;
    for (const [dx] of o.offs) minX = Math.min(minX, dx);
    return { id: pools[kind].shift()!, x: s.x + minX, y: s.y, rot: s.rot };
  });
  return { placements, value: bestValue, tiles: bestTiles, usable, nodes, ms: performance.now() - t0 };
}
