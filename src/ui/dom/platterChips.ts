// The dishes of a festival platter on its ticket, shared by all three locations. Click one to work on it.
import { platterTitle, type PlatterChip } from '../festival/festivalNight';
import { h } from './UiOverlay';
import './platterChips.css';

export function platterChips(dishes: PlatterChip[], pick: (i: number) => void): HTMLElement {
  return h('div', { class: 'platter', role: 'group', title: platterTitle(dishes.length), 'aria-label': platterTitle(dishes.length) }, ...dishes.map((d, i) => {
    const b = h('button', {
      type: 'button', tabindex: '-1', class: `platter__dish is-${d.state}${d.current ? ' is-current' : ''}`, 'aria-pressed': String(d.current),
      'aria-label': `${d.name}${d.state === 'done' ? ', done' : ''}`, disabled: d.state === 'done',
    }, h('img', { src: d.icon, alt: '', draggable: 'false' }), d.state === 'done' ? h('span', { class: 'platter__mark', 'aria-hidden': 'true' }, '✓') : null);
    // The ticket behind takes presses as clicks on the guest, and a press may never move the keyboard's focus.
    b.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      e.stopPropagation();
    });
    b.addEventListener('click', () => pick(i));
    return b;
  }));
}
