// The little lantern or pennant beside a festival's name in the HTML overlays.
import { SEASON_LOOKS, type FestivalId, type Season } from '../../config/festivalData';
import { Px } from '../hallabong/px';
import { LANTERN, paintFlag, paintLantern } from './festivalArt';

/** Painted at one canvas pixel per art pixel, 11x15. Size it in CSS with `image-rendering: pixelated`. */
export function festivalBadge(id: FestivalId, season: Season): HTMLCanvasElement {
  const [a, b] = SEASON_LOOKS[season].colors, art = id === 'surf' ? paintFlag(a, b, false, 1) : paintLantern(a), p = new Px(LANTERN.w, LANTERN.h);
  const dx = (p.w - art.w) >> 1, dy = (p.h - art.h) >> 1;
  for (let y = 0; y < art.h; y++) p.data.set(art.data.subarray(y * art.w * 4, (y + 1) * art.w * 4), ((y + dy) * p.w + dx) * 4);
  const cv = p.canvas();
  cv.setAttribute('aria-hidden', 'true');
  return cv;
}
