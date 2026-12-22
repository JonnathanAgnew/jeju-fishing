// Pixel transition: a tide of water rises for the sea, coals flare up for the grill, dusk settles for the harbor.
import type { SceneId } from './shared/sims';

const INK: Record<SceneId, [body: string, edge: string, spark: string]> = {
  harbor: ['#2a2350', '#e2726a', '#ffcf7a'],
  fishing: ['#0f4f6a', '#4fd0c4', '#eafffa'],
  grill: ['#1c1014', '#d8471c', '#ffc45a'],
};
const W = 80, H = 45;

export class Wipe {
  private c = document.createElement('canvas');
  private g: CanvasRenderingContext2D;
  private noise = Array.from({ length: W * H }, (_, i) => Math.abs(Math.sin(i * 12.9898) * 43758.5453) % 1);
  private ink = INK.harbor;
  constructor(host: HTMLElement, private still: boolean) {
    this.c.width = W; this.c.height = H; this.c.className = 'wipe'; this.c.hidden = true;
    this.g = this.c.getContext('2d')!;
    host.append(this.c);
  }
  cover(to: SceneId): Promise<void> { this.ink = INK[to]; this.c.hidden = false; return this.run(0, 1, 380); }
  async reveal(): Promise<void> { await this.run(1, 2, 460); this.c.hidden = true; }

  private run(a: number, b: number, ms: number): Promise<void> {
    return new Promise((done) => {
      const t0 = performance.now();
      const step = () => {
        const u = Math.min(1, (performance.now() - t0) / ms);
        this.paint(a + (b - a) * u);
        if (u < 1) requestAnimationFrame(step); else done();
      };
      step();
    });
  }
  /** p 0..1 rises from the bottom to full; 1..2 drains away upward. */
  private paint(p: number): void {
    const { g } = this;
    g.clearRect(0, 0, W, H);
    if (this.still) { g.globalAlpha = p <= 1 ? p : 2 - p; g.fillStyle = this.ink[0]; g.fillRect(0, 0, W, H); g.globalAlpha = 1; return; }
    const front = (p <= 1 ? p : p - 1) * 1.45;
    for (let x = 0; x < W; x++) {
      const wave = Math.sin(x * 0.21 + p * 9) * 0.05 + Math.sin(x * 0.07 - p * 5) * 0.06;
      for (let y = 0; y < H; y++) {
        const d = front - (1 - y / H) + wave - 0.12 - this.noise[y * W + x] * 0.16;
        if (p <= 1 ? d < 0 : d > 0.1) continue;
        const edge = p <= 1 ? d : 0.1 - d;
        g.fillStyle = edge < 0.03 ? this.ink[2] : edge < 0.1 ? this.ink[1] : this.ink[0];
        g.fillRect(x, y, 1, 1);
      }
    }
  }
}
