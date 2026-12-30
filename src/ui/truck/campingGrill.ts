// The Lv.1 Portable Camping Grill, scrubbed clean and unlit: a red firebox on wire legs, set on a hallabong crate, as it
// stood on the beach on Day 1 (ui/cooking/grillTierArt.ts). Parked for good beside the truck.
export const CAMPING_GRILL = 'camping-grill';
/** Canvas size in pixels, at two pixels per world unit. It stands on the bottom row. */
export const CAMPING_GRILL_PX = { w: 34, h: 36 };

export function paintCampingGrill(): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = CAMPING_GRILL_PX.w; c.height = CAMPING_GRILL_PX.h;
  const ctx = c.getContext('2d')!, px = (color: string, x: number, y: number, w = 1, h = 1) => { ctx.fillStyle = color; ctx.fillRect(x, y, w, h); };
  // Crate: three slats, a tangerine on the label.
  px('#2a2036', 4, 19, 26, 17); px('#8a5a34', 5, 20, 24, 15);
  for (const y of [20, 25, 30]) { px('#c89058', 5, y, 24, 4); px('#e0ac70', 5, y, 24, 1); }
  px('#6e4326', 5, 20, 2, 15); px('#6e4326', 27, 20, 2, 15);
  px('#f39a2b', 15, 25, 4, 4); px('#ffc46a', 15, 25, 2, 1); px('#4f9a55', 17, 24, 2, 1);
  // Folding wire legs.
  for (let i = 0; i < 4; i++) for (const s of [-1, 1]) px('#d4d0dc', 16 + s * (8 + i) + (s > 0 ? 1 : 0), 15 + i);
  // Firebox: cold vents, a clean grate with nothing on it, a wire handle each side.
  px('#2a2036', 5, 5, 24, 11); px('#c8442a', 6, 7, 22, 8); px('#f07a4a', 6, 7, 22, 1); px('#e05c38', 6, 8, 5, 5); px('#9c3022', 24, 8, 4, 6); px('#8a2a20', 6, 13, 22, 2);
  for (const x of [11, 16, 21]) px('#3a1c1c', x, 10, 3, 2);
  px('#2a2036', 4, 4, 26, 3); px('#e6e2ec', 5, 5, 24, 1); for (let x = 7; x < 28; x += 3) px('#8e889c', x, 5);
  for (const x of [2, 30]) { px('#2a2036', x, 7, 2, 4); px('#d4d0dc', x, 8, 1, 2); }
  return c;
}
