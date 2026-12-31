// The gamepad's two settings, shared by the Pause menu and the Title settings.
import { glyphSet, rumbleOn, setGlyphSet, setRumble } from '../padPrefs';
import { glassSwitch, h } from './UiOverlay';

const LABEL = { xbox: 'Xbox', playstation: 'PlayStation' };

export function padRows(): HTMLElement[] {
  const style = h('button', { type: 'button', class: 'g-cycle', 'aria-label': 'Button pictures' }, LABEL[glyphSet()]);
  style.addEventListener('click', (e) => {
    if (e.detail > 0) style.blur();
    setGlyphSet(glyphSet() === 'xbox' ? 'playstation' : 'xbox');
    style.textContent = LABEL[glyphSet()];
  });
  return [
    h('div', { class: 'g-row' }, h('span', { class: 'g-row__label' }, 'Buttons'), style),
    glassSwitch('Rumble', rumbleOn, setRumble),
  ];
}
