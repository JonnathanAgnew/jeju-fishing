// Small things that belong to the cat: the 8 shells, a treat, folded cash and his bowl. Each stands on `floor`, centered
// on x, painted with fillStyle and fillRect for a Graphics or a canvas.
import type { Pen } from '../shop/catStyle';

/** `shell` is an index into SHELLS. */
export function paintShell(g: Pen, shell: number, x: number, floor: number): void { g.fillStyle(0xffd8c8 - shell * 0x000808).fillRect(x - 3, floor - 5, 6, 5); }
export function paintTreat(g: Pen, x: number, floor: number): void { g.fillStyle(0xc88a48).fillRect(x - 3, floor - 3, 6, 3); }
export function paintCash(g: Pen, x: number, floor: number): void { g.fillStyle(0x6aa868).fillRect(x - 4, floor - 3, 8, 3); }
export function paintBowl(g: Pen, x: number, floor: number): void { g.fillStyle(0x4a88b8).fillRect(x - 8, floor - 5, 16, 5); }
/** An admirer's paw print. */
export function paintPaw(g: Pen, x: number, y: number, alpha = 1): void { g.fillStyle(0xffd9a0, alpha).fillRect(x - 2, y - 1, 4, 3); }
