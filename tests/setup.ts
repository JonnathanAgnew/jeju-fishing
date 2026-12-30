// happy-dom has no canvas. This one answers Phaser's probe and lets the painters run without drawing anything: the unit
// tests check what goes on stage, and the pictures are the smoke run's job (scripts/verify-smoke.mjs).
const pixels = { data: new Uint8ClampedArray(4) };
const gradient = { addColorStop() {} };
const known: Record<string | symbol, unknown> = {
  getImageData: () => pixels, createImageData: (w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4) }), measureText: () => ({ width: 0 }),
  createLinearGradient: () => gradient, createRadialGradient: () => gradient, createPattern: () => null,
};
const context2d = new Proxy(known, { get: (o, k) => (k in o ? o[k] : () => undefined) });

// Tests that run in plain Node have no canvas element at all.
if (typeof HTMLCanvasElement !== 'undefined') {
  HTMLCanvasElement.prototype.getContext = ((kind: string) => (kind === '2d' ? context2d : null)) as never;
}
