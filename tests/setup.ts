// Phaser probes a 2D canvas while it is being imported, and happy-dom has no canvas. This answers the probe;
// nothing in the unit tests draws. Pictures are the smoke run's job (scripts/verify-smoke.mjs).
const pixels = { data: new Uint8ClampedArray(4) };
const context2d = { fillRect() {}, drawImage() {}, putImageData() {}, getImageData: () => pixels, createImageData: () => pixels };

// Tests that run in plain Node have no canvas element at all.
if (typeof HTMLCanvasElement !== 'undefined') {
  HTMLCanvasElement.prototype.getContext = ((kind: string) => (kind === '2d' ? context2d : null)) as never;
}
