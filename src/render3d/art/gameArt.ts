// The player's own things as plain canvases for the 3D sets: their boat, their fisher, their cat.
import { boatLayers, currentBoatLook, type BoatLook } from '../../ui/boatArt';
import { boatFrom, type BoatArt, type Canvas } from './sprites';

/** The player's boat with its paint, decal and rival stickers. */
export const playerBoat = (look: BoatLook = currentBoatLook()): BoatArt => boatFrom(look.level, boatLayers(look));

export { CAT_DENSITY, CAT_H, CAT_W, paintCanvas, playerCat, queenCat } from '../../ui/cat/catCanvas';

/** One tail swish as Billboard frames s0..s7: show `s${Math.floor(t * 5) % 8}`. */
export const swish = (paint: (i: number) => Canvas): [string, Canvas][] => Array.from({ length: 8 }, (_, i) => [`s${i}`, paint(i)]);
