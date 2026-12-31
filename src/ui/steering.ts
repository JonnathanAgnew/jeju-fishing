// Which way the player pushes: the direction keys, the D-pad and the left stick as one, for the scenes that walk, swim or sail.
import type Phaser from 'phaser';
import type { Vec } from '../systems/GamepadInput';
import { padStick, type ActionEvent } from './actions';

const WAYS: Partial<Record<string, readonly [number, number]>> = { left: [-1, 0], right: [1, 0], up: [0, -1], down: [0, 1] };

export class Steering {
  /** How many keys or buttons hold each way, so letting go of A keeps the left arrow going. */
  private readonly held = new Map<string, number>();

  constructor(private readonly scene: Phaser.Scene) {}

  /** Feed it every action. True when it was a direction. */
  hear(e: ActionEvent): boolean {
    if (!WAYS[e.id]) return false;
    this.held.set(e.id, Math.max(0, (this.held.get(e.id) ?? 0) + (e.down ? 1 : -1)));
    return true;
  }

  /** Let go of everything, as when the window loses the keyboard. */
  clear(): void { this.held.clear(); }

  /** Held keys push all the way on each axis. The stick pushes as far as it's tilted, never harder than a key. */
  get push(): Vec {
    let x = 0, y = 0;
    for (const [id, n] of this.held) if (n > 0) { x += WAYS[id]![0]; y += WAYS[id]![1]; }
    return x || y ? { x, y } : padStick(this.scene, 'L');
  }
}
