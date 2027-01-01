// Who is at the counter tonight. Every seat gets somebody else until the whole cast has been round.
import Phaser from 'phaser';
import { GUEST_PEOPLE } from './cast';
import { addPerson, ensureStill } from './sprites';

export const guestSprite = (scene: Phaser.Scene, i: number): string => ensureStill(scene, `guest-still-${i}`, GUEST_PEOPLE[i]);
/** An everyday guest with their own breathing. */
export const addGuest = (scene: Phaser.Scene, x: number, y: number, i: number, o: Parameters<typeof addPerson>[5] = {}): Phaser.GameObjects.Sprite => addPerson(scene, x, y, `guest-${i}`, GUEST_PEOPLE[i], o);

/** Hands out guests in a shuffled order, so nobody sits twice until everyone has been. */
export class GuestList {
  private waiting: number[] = [];
  next(): number {
    if (!this.waiting.length) this.waiting = Phaser.Utils.Array.Shuffle(GUEST_PEOPLE.map((_, i) => i));
    return this.waiting.pop()!;
  }
}
