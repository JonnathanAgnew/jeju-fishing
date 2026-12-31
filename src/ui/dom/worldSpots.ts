// A see-through button over something Phaser or the 3D set draws, so the focus ring can land on it. The mouse goes straight
// through to the game, which has its own hit boxes.
import { GAME_HEIGHT, GAME_WIDTH } from '../../config/gameConfig';
import { h } from './UiOverlay';
import './worldSpots.css';

export interface WorldBox { x: number; y: number; w: number; h: number }
export interface WorldSpot { el: HTMLButtonElement; follow(): void }

/** `box` is where the thing is on the 480x270 screen now, or null while it's away. */
export function worldSpot(layer: HTMLElement, label: string, box: () => WorldBox | null, press: () => void): WorldSpot {
  const el = h('button', { type: 'button', class: 'world-spot', 'aria-label': label });
  el.addEventListener('click', press);
  layer.append(el);
  let was = '';
  const follow = () => {
    const b = box();
    el.hidden = !b;
    if (!b) return;
    const pct = (v: number, of: number) => `${((v / of) * 100).toFixed(2)}%`;
    const inset = `${pct(b.x, GAME_WIDTH)} ${pct(b.y, GAME_HEIGHT)} ${pct(b.w, GAME_WIDTH)} ${pct(b.h, GAME_HEIGHT)}`;
    if (inset === was) return;
    was = inset;
    [el.style.left, el.style.top, el.style.width, el.style.height] = inset.split(' ');
  };
  follow();
  return { el, follow };
}
