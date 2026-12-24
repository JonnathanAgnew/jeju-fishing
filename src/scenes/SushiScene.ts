// Night cycle, Location 3: the Pier Sunset Restaurant.
import Phaser from 'phaser';
import { state } from '../state/GameState';
import { SushiNight } from '../systems/SushiCounter';

export class SushiScene extends Phaser.Scene {
  night!: SushiNight;
  constructor() { super('Sushi'); }
  init(): void { this.night = new SushiNight(state); }
}
