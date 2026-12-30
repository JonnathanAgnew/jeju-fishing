// One fixed set of strokes on a surfboard, and a fingerprint of the board they leave.
import type Phaser from 'phaser';
import { WorkBoard } from '../src/ui/surf/workBoard';

/** Just enough of a scene for the board's texture. */
export const boardScene = (): Phaser.Scene => ({
  textures: { exists: () => false, remove() {}, createCanvas: (_k: string, w: number, h: number) => ({ getContext: () => ({ createImageData: () => ({ data: new Uint8ClampedArray(w * h * 4) }), putImageData() {} }), refresh() {} }) },
  add: { image: (x: number, y: number) => ({ x, y, setOrigin() { return this; } }) },
}) as unknown as Phaser.Scene;

/** FNV-1a. */
export function fingerprint(s: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 0x01000193) >>> 0;
  return h.toString(16);
}

/** Every tool once: pattern, see-through brush over itself, spray, stamp, eraser, undo, a new shape. */
export function paintedBoards(): string[] {
  const real = Math.random;
  let seed = 7;
  Math.random = () => { seed = (Math.imul(seed, 1103515245) + 12345) & 0x7fffffff; return seed / 0x80000000; };
  try {
    const b = new WorkBoard(boardScene(), 240, 160), out: string[] = [], snap = () => out.push(fingerprint(JSON.stringify(b.design())));
    snap();
    b.pattern('waves', { paint: 1, opacity: 1 }); snap();
    b.begin({ paint: 8, opacity: 0.5 }); b.drag(-90, -12, 60, 14, 9); b.drag(60, 14, -20, -16, 9); snap();
    b.begin({ paint: 3, opacity: 0.75 }); b.mist(-40, 0, 40, 6, 12, 700); snap();
    b.begin({ paint: 9, opacity: 1 }); b.stamp('fish', 30, 2); snap();
    b.begin({ paint: -1, opacity: 1 }); b.drag(-110, 0, -60, 0, 4); snap();
    b.undo(); snap();
    b.begin({ paint: 2, opacity: 1 }); b.drag(-500, -500, -490, -490, 4); snap();
    b.setShape('fish'); snap();
    b.clear(); snap();
    out.push(String([b.painted, b.canUndo, b.shows(1)]));
    return out;
  } finally { Math.random = real; }
}
