// One quiet line of text at the Harbor that goes away by itself. Pressing again starts it over.
import type Phaser from 'phaser';
import { laneNote } from './toastLane';

export function showLine(scene: Phaser.Scene, text: string, sec: number): void { laneNote(scene, text, sec * 1000); }
