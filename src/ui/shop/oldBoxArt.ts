// The old box at the end of the dock: a dented tin thing with barnacles on it, on a worn landing step. It is painted
// like the crates and the barrel, so it reads as scenery. Shared by the 2D dock and the 3D set.
type Ctx = CanvasRenderingContext2D;

/** Canvas size in pixels, at two pixels per world unit. The box stands on the bottom row. */
export const OLD_BOX_PX = { w: 32, h: 22 };
/** Where it stands on the 2D dock, in world units: bottom left corner of the canvas. */
export const OLD_BOX_AT = { x: 272, y: 203 };
/** The landing step under it. */
const STEP = { x: 268, y: 203, w: 25, h: 5 };

export function paintOldBox(open: boolean): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = OLD_BOX_PX.w; c.height = OLD_BOX_PX.h;
  const ctx = c.getContext('2d')!;
  const px = (color: string, x: number, y: number, w = 1, h = 1) => { ctx.fillStyle = color; ctx.fillRect(x, y, w, h); };
  // Body: green paint worn back to rust at the edges and along the bottom.
  px('#241c22', 1, 9, 30, 13);
  px('#4c5a4e', 2, 10, 28, 11);
  px('#5c6c5a', 2, 10, 28, 2);
  px('#3c463f', 2, 17, 28, 4);
  px('#7a4a30', 2, 19, 9, 2); px('#7a4a30', 21, 20, 9, 1); px('#8e5a38', 4, 19, 3, 1); px('#6a3e2a', 27, 12, 3, 6); px('#8e5a38', 28, 14, 1, 3);
  px('#6a3e2a', 2, 13, 2, 3); px('#728270', 6, 12, 7, 1); px('#46534a', 14, 14, 9, 1);
  // Lid: a shallow hip with a bail handle lying flat. Open, it sits a finger's width proud of the body.
  const up = open ? 1 : 0;
  if (open) px('#120e14', 2, 9, 28, 1);
  px('#241c22', 1, 3 - up, 30, 7);
  px('#241c22', 3, 2 - up, 26, 1);
  px('#586a5a', 2, 4 - up, 28, 4);
  px('#6e8070', 4, 3 - up, 24, 1);
  px('#42504a', 2, 8 - up, 28, 1);
  px('#8e5a38', 2, 6 - up, 2, 2); px('#7a4a30', 22, 3 - up, 5, 1); px('#7a4a30', 24, 4 - up, 4, 1); px('#87988a', 6, 3 - up, 5, 1);
  px('#241c22', 11, 1 - up, 10, 1); px('#8a7c70', 12, 1 - up, 8, 1); px('#241c22', 11, 2 - up, 1, 1); px('#241c22', 20, 2 - up, 1, 1);
  // The latch: rusted fast over the seam, or swung down off its hook.
  if (open) {
    px('#a4643c', 15, 10, 3, 1); px('#6a3e2a', 16, 11, 1, 4); px('#8e5a38', 15, 13, 3, 2);
  } else {
    px('#6a3e2a', 14, 6, 5, 7); px('#a4643c', 15, 7, 3, 4); px('#c07a48', 15, 7, 1, 2); px('#3a221c', 16, 11, 1, 1);
  }
  // Barnacles and a dry curl of weed.
  for (const [x, y] of [[5, 16], [7, 17], [6, 14], [25, 17], [23, 18]]) { px('#b8b0a4', x, y, 2, 1); px('#8a8278', x, y + 1, 2, 1); px('#5a524e', x, y); }
  px('#3e5a3a', 10, 18, 1, 3); px('#4e6e44', 11, 20, 4, 1); px('#3e5a3a', 13, 21, 5, 1);
  return c;
}

/** The mossy landing step, straight onto the dock's 1:1 canvas. */
export function paintLandingStep(ctx: Ctx): void {
  const { x, y, w, h } = STEP, px = (color: string, dx: number, dy: number, dw: number, dh = 1) => { ctx.fillStyle = color; ctx.fillRect(x + dx, y + dy, dw, dh); };
  for (const dx of [2, w - 5]) { px('#3c2620', dx, h, 3, 12); px('rgba(40,30,58,0.6)', dx, h + 6, 3, 8); }
  px('#7a5238', 0, 0, w); px('#96683f', 1, 0, w - 4); px('#5a3a2a', 0, 1, w, 3); px('#3a2620', 0, 4, w); px('#46563e', 3, 3, 6, 2); px('#46563e', w - 9, 4, 5);
  px('rgba(20,16,44,0.45)', 1, h + 1, w - 2, 2);
}
