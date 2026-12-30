// What a location's 2D art and 3D set need to know to dress up for a festival.
import type { FestivalId, Season } from '../../config/festivalData';
import { festivalOn } from '../../systems/Festivals';

export interface FestivalDress { id: FestivalId; season: Season; }

/** How `day` is decorated, or null on an ordinary day. */
export function festivalDress(day: number): FestivalDress | null {
  const f = festivalOn(day);
  return f && { id: f.def.id, season: f.season };
}
