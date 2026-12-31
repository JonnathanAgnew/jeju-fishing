// Everything past the lid. Reached only through ui/oldBox.ts, so it stays out of the files a new player downloads.
import '@fontsource/nothing-you-could-do/latin-400.css';
import type Phaser from 'phaser';
import { CoveScene } from '../../scenes/CoveScene';
import { VoyageScene } from '../../scenes/VoyageScene';

export { openBox as open } from './boxOverlay';
export { dressPaper, grantedLine, wishPill } from './paper';
export { dockEvening, setEvening } from './evening';
export { type KeepSheet, openKeepsakes } from './keepShop';
export { tinySun } from './tinySun';
export type { PaperExtras } from './paper';
/** The scene Continue goes to after quitting ashore. */
export const SHORE = 'Cove';

export function addScenes(scene: Phaser.Scene): void {
  const game = scene.scene.manager;
  if (!game.keys.Voyage) game.add('Voyage', VoyageScene, false);
  if (!game.keys.Cove) game.add('Cove', CoveScene, false);
}
