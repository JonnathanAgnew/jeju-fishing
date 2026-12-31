// The player's own things as plain canvases for the 3D sets: their boat, their fisher, their cat.
import { boatLayers, currentBoatLook, type BoatLook } from '../../ui/boatArt';
import { pictureKey } from '../../systems/BoatPaint';
import { BOAT_MODELS } from '../../ui/boat/boatModels';
import { flagCanvases, flagKey, flagOf } from '../../ui/boat/flagArt';
import { boatFrom, type BoatArt, type Canvas } from './sprites';

/** The player's boat with its coat, decal, hull art, flag and rival stickers. */
export function playerBoat(look: BoatLook = currentBoatLook()): BoatArt {
  const art = boatFrom(look.level, boatLayers(look)), name = flagKey(look.flag), cloth = flagOf(look.flag);
  art.look = `hull-${pictureKey(look.hullArt)}`;
  if (name && cloth) art.flag = { name, frames: flagCanvases(cloth), ...BOAT_MODELS[look.level - 1].flagPost };
  return art;
}

export { CAT_DENSITY, CAT_H, CAT_W, paintCanvas, playerCat, queenCat } from '../../ui/cat/catCanvas';

/** One tail swish as Billboard frames s0..s7: show `s${Math.floor(t * 5) % 8}`. */
export const swish = (paint: (i: number) => Canvas): [string, Canvas][] => Array.from({ length: 8 }, (_, i) => [`s${i}`, paint(i)]);
