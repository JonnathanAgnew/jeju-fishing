// Which prompts to show: the keyboard and mouse's, or the gamepad's. It follows whatever the player touched last.
import { PAD } from '../config/controlsData';

export type Device = 'keys' | 'pad';

export class ActiveDevice {
  now: Device = 'keys';
  private moved = 0;
  private readonly heard = new Set<(d: Device) => void>();

  /** A button, or a stick outside its dead zone. */
  pad(): void { this.moved = 0; this.swap('pad'); }
  key(): void { this.swap('keys'); }
  /** The mouse, in px since its last event. A nudge of the desk isn't the player changing hands. */
  mouse(dx: number, dy: number): void {
    if (this.now === 'keys') return;
    this.moved += Math.hypot(dx, dy);
    if (this.moved > PAD.mouseSwap) this.swap('keys');
  }

  /** Returns an unsubscribe. */
  onChange(fn: (d: Device) => void): () => void { this.heard.add(fn); return () => { this.heard.delete(fn); }; }

  private swap(d: Device): void {
    if (d === this.now) return;
    this.now = d; this.moved = 0;
    for (const fn of [...this.heard]) fn(d);
  }
}
