// The light on the guest whose fish is selected: a beam from their ticket, a ring at their feet and a
// marker overhead, all in their seat's color. Phaser objects, so 3D and 2D Lite show the same thing.
import type Phaser from 'phaser';
import { dyed } from '../dye';
import { asHud } from '../hud';

// Guests are drawn at 2x. Art at the same scale with odd widths lands on their pixel grid.
const SCALE = 2;
const BEAM = { key: 'guest-beam', w: 25, h: 36 };
const RING = { key: 'guest-ring', w: 21, h: 7 };
const MARKER = { key: 'guest-marker', rows: ['ooooooooo', 'owwwwwwwo', '.owwwwwo.', '..owwwo..', '...owo...', '....o....'] };
/** World px from a guest's feet to the marker's tip, just above their hair. The tallest ticket ends right above it. */
const MARKER_UP = 34;
const BOB_PER_S = 2;

/** Makes a white pixel texture once; `alpha` gives each pixel's opacity. */
function paint(scene: Phaser.Scene, key: string, w: number, h: number, alpha: (x: number, y: number) => number): void {
  if (scene.textures.exists(key)) return;
  const tex = scene.textures.createCanvas(key, w, h)!;
  const ctx = tex.getContext();
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const a = alpha(x, y);
    if (a > 0) { ctx.fillStyle = `rgba(255,255,255,${a})`; ctx.fillRect(x, y, 1, 1); }
  }
  tex.refresh();
}

function makeTextures(scene: Phaser.Scene): void {
  const mid = (BEAM.w - 1) / 2;
  paint(scene, BEAM.key, BEAM.w, BEAM.h, (x, y) => {
    const edge = 5 + (y / (BEAM.h - 1)) * (mid - 5) - Math.abs(x - mid);
    if (edge < 0 || (edge < 2 && (x + y) % 2)) return 0; // dithered rim
    return edge < 4 ? 0.2 : 0.32;
  });
  const rx = RING.w / 2, ry = RING.h / 2;
  const inside = (x: number, y: number) => ((x + 0.5 - rx) / rx) ** 2 + ((y + 0.5 - ry) / ry) ** 2 <= 1;
  paint(scene, RING.key, RING.w, RING.h, (x, y) => {
    if (!inside(x, y)) return 0;
    return inside(x - 1, y) && inside(x + 1, y) && inside(x, y - 1) && inside(x, y + 1) ? 0.3 : 1;
  });
  if (!scene.textures.exists(MARKER.key)) {
    const tex = scene.textures.createCanvas(MARKER.key, MARKER.rows[0].length, MARKER.rows.length)!;
    const ctx = tex.getContext();
    MARKER.rows.forEach((row, y) => [...row].forEach((c, x) => {
      if (c === '.') return;
      ctx.fillStyle = c === 'o' ? '#141020' : '#ffffff';
      ctx.fillRect(x, y, 1, 1);
    }));
    tex.refresh();
  }
}

export class GuestSpotlight {
  private readonly parts: Phaser.GameObjects.Image[];
  private readonly keys = [BEAM.key, RING.key, RING.key, MARKER.key];
  private color = -1;
  private readonly marker: Phaser.GameObjects.Image;

  constructor(private readonly scene: Phaser.Scene, private readonly feetY: number) {
    makeTextures(scene);
    const add = (key: string, y: number, depth: number, scale = SCALE) => asHud(scene.add.image(0, y, key).setOrigin(0.5, 1).setScale(scale).setDepth(depth).setVisible(false));
    // The ring's near half passes in front of the guest's shoes, the rest stays behind them.
    const near = Math.ceil(RING.h / 2), ringY = feetY + 4;
    this.marker = add(MARKER.key, feetY - MARKER_UP, 1, 1);
    this.parts = [
      add(BEAM.key, feetY, -1),
      add(RING.key, ringY, -1).setCrop(0, 0, RING.w, near),
      add(RING.key, ringY, 1).setCrop(0, near, RING.w, RING.h - near),
      this.marker,
    ];
  }

  /** Light the guest standing at `x`, or nobody. `t` is seconds, for the marker's bob. */
  show(x: number | null, color: number, t: number): void {
    for (const p of this.parts) {
      p.setVisible(x !== null);
      if (x !== null) p.setX(x);
    }
    if (x !== null && color !== this.color) {
      this.color = color;
      this.parts.forEach((p, i) => p.setTexture(dyed(this.scene, this.keys[i], color)));
    }
    this.marker.setY(this.feetY - MARKER_UP - (Math.floor(t * BOB_PER_S) % 2));
  }
}
