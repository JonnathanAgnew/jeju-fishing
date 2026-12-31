// Where the volleyball court is on screen, and how the beach behind it is set. The 2D scenery and the 3D set both build
// beachStage(), and everything Phaser plays with stands on GROUND.
import type { Prop, Stage } from '../../systems/Cutscene';

export const NET_X = 240;
/** The row feet and shadows stand on. */
export const GROUND = 216;
/** Height of the tape over the sand. */
export const NET_TOP = 72;
/** Court pixels from the net to a world column, and a height over the sand to a world row. */
export const toWorld = (x: number): number => NET_X + x;
export const upTo = (up: number): number => GROUND - up;

/** Where the lifeguard tower stands, in stage units (half of world pixels), and the top of its roof in world pixels. */
export const TOWER = { x: 216, y: 101 } as const;
export const ROOF = { x: TOWER.x * 2 + 2, y: TOWER.y * 2 - 97 } as const;

const stand = (id: 'palm' | 'tower', key: string, x: number, y: number, scale = 1, flip = false): Prop => ({ id, key, x, y, scale, flip, up: 0, turn: 0, frame: '', alpha: 1, close: false });
const PROPS: Prop[] = [stand('tower', 'tower', TOWER.x, TOWER.y), stand('palm', 'palm-near', 14, 106), stand('palm', 'palm-far', 45, 94, 0.75, true)];
/** The opening scene's beach, with the tower and the palms moved out of the ball's way. */
export const beachStage = (t: number): Stage => ({ scene: 'intro', beat: 'volleyball', shot: 'beach', t, k: 0, pan: 0, veil: 0, props: PROPS, done: false });
