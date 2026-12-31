import { h } from '../dom/UiOverlay';
import './paper.css';

const ROWS = ['...o...', '.o.y.o.', '..yyy..', 'oyywyyo', '..yyy..', '.o.y.o.', '...o...'];
const INK: Record<string, string> = { o: '#f0a030', y: '#ffd25a', w: '#fff6c8' };

/** A small gold sun for the Continue button. */
export function tinySun(): HTMLElement {
  const c = document.createElement('canvas'), ctx = c.getContext('2d')!;
  c.width = c.height = 7;
  ROWS.forEach((row, y) => [...row].forEach((k, x) => { if (INK[k]) { ctx.fillStyle = INK[k]; ctx.fillRect(x, y, 1, 1); } }));
  return h('span', { class: 'tiny-sun', 'aria-hidden': 'true' }, c);
}
