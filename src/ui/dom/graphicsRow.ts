// The "Graphics: 3D HD-2D / 2D Lite" row shared by the Pause menu and the Title settings.
import { getGraphicsMode, graphicsLabel, graphicsNote, onGraphicsMode, setGraphicsMode, webglSupport } from '../../render3d/graphicsMode';
import { h } from './UiOverlay';

export function graphicsRow(): HTMLElement {
  const btn = h('button', { type: 'button', class: 'g-cycle', 'aria-label': 'Graphics' });
  const note = h('p', { class: 'g-note', role: 'status' });
  const paint = () => {
    btn.textContent = graphicsLabel();
    btn.toggleAttribute('disabled', webglSupport() === 'none');
    note.textContent = graphicsNote();
    note.hidden = !note.textContent;
  };
  btn.addEventListener('click', (e) => {
    if (e.detail > 0) btn.blur();
    setGraphicsMode(getGraphicsMode() === '3d' ? '2d' : '3d');
    paint();
  });
  // Also follow changes from elsewhere (the slow-machine watchdog), for as long as the row is on the page.
  const off = onGraphicsMode(() => { if (el.isConnected) paint(); else off(); });
  const el = h('div', { class: 'g-gfx' }, h('div', { class: 'g-row' }, h('span', { class: 'g-row__label' }, 'Graphics'), btn), note);
  paint();
  return el;
}
