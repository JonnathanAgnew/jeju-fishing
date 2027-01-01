// Hands held up to the lens, for the letter and the phone. Units are canvas pixels of those two pictures.
import type { Ctx } from '../paint/pixels';
import { mix, noise, tone } from '../fish/raster';
import { rasterCanvas } from '../people/sprites';
import { egg, renderSolids, slab, type Solid, tube } from '../people/solids';

/** One painted pixel covers this many canvas pixels. */
const CHUNK = 2;
const lay = (ctx: Ctx, solids: Solid[], x: number, y: number, w: number, h: number, light?: readonly number[]): void => {
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(rasterCanvas(renderSolids(solids, { x, y, w, h, density: 1 / CHUNK, light })), x, y, w, h);
};
const nail = (skin: number) => mix(skin, 0xffe4dc, 0.6);

/** The two hands holding the letter by its bottom corners, in the shade of the page: `w` by `h` is the whole picture. */
export function paintLetterHands(ctx: Ctx, w: number, h: number): void {
  const skin = 0x7c5462, cloth = 0x3d3a66;
  for (const s of [-1, 1]) {
    const X = (x: number) => w / 2 + s * x, Y = (y: number) => h + y, out: Solid[] = [];
    out.push(slab('sleeve', 30, 30, [[Y(-34), X(205), 52], [Y(6), X(208), 58]], (_, y) => (y < Y(-29) ? tone(cloth, 1) : cloth), { cap: 6, lift: (x, y) => { const n = noise(x * 0.05, y * 0.03, 4); return n > 0.66 ? 0.8 : n < 0.36 ? -0.8 : 0; } }));
    out.push(slab('cuff', 24, 28, [[Y(-50), X(203), 45], [Y(-20), X(205), 47]], 0xd8b8b4, { cap: 4 }));
    for (let i = 0; i < 4; i++) out.push(tube(`finger${i}`, 2 + i, [[X(212 + i * 6), Y(-62 - i * 2), 12], [X(196 + i * 9), Y(-96 + i * 9), 11], [X(178 + i * 12), Y(-97 + i * 12), 9]], tone(skin, -1)));
    out.push(egg('palm', X(199), Y(-72), 20, 41, 34, skin, { square: 2.3, depth: 22 }));
    out.push(tube('palm', 34, [[X(206), Y(-62), 24], [X(192), Y(-92), 18], [X(177), Y(-120), 15.5]], skin));
    out.push(egg('nail', X(173.5), Y(-121), 52, 9, 12, nail(skin), { turn: s * -0.42, shine: 1.5 }), tube('crease', 53, [[X(184), Y(-98), 1.4], [X(196), Y(-94), 1.4]], tone(skin, -2), { straight: true }));
    const left = Math.floor((s < 0 ? X(262) : X(140)) / CHUNK) * CHUNK;
    lay(ctx, out, left, Y(-142), 122, 142, [0.5, -0.6, 0.6]);
  }
}

/** The thumb on the phone: its tip at (x, y), leaning by `turn`. */
export function paintThumb(ctx: Ctx, x: number, y: number, turn: number, skin: number): void {
  const at = (along: number, across = 0): [number, number] => [x + Math.cos(turn) * across - Math.sin(turn) * along, y + Math.sin(turn) * across + Math.cos(turn) * along];
  const T = (along: number, across: number, r: number) => [...at(along, across), r], [nx, ny] = at(26, -1), lines = [[78, 15], [84, 17], [90, 14]];
  const out = [
    tube('thumb', 10, [T(25, 0, 25), T(66, 0, 26), T(96, 1, 27.5), T(190, 6, 33), T(380, 10, 44)], skin),
    egg('nail', nx, ny, 32, 15.5, 19, (px, py) => { const [cx, cy] = at(41, -1); return Math.hypot(px - cx, py - cy) < 10 ? mix(nail(skin), 0xffffff, 0.35) : nail(skin); }, { turn, depth: 5, shine: 1.5 }),
    ...lines.map(([a, half], i) => tube(`line${i}`, 37, [T(a, -half, 1.3), T(a + 2, 0, 1.4), T(a, half, 1.3)], tone(skin, -1))),
  ];
  const left = Math.floor((x - 46) / CHUNK) * CHUNK, top = Math.floor((y - 20) / CHUNK) * CHUNK;
  lay(ctx, out, left, top, 400, 400);
}
