// The Music, Sound and Ambience rows of the pause menu and the title's settings.
import { LEVEL_STEP, type Levels } from '../../config/audioData';
import { audio } from '../../systems/AudioManager';
import { glassSlider } from './UiOverlay';

export function volumeSliders(): HTMLElement[] {
  const row = (label: string, k: keyof Levels, done?: () => void) => glassSlider(label, audio.level(k), LEVEL_STEP, (v) => audio.setLevel(k, v), done);
  return [row('Music', 'music'), row('Sound', 'sound', () => audio.coin()), row('Ambience', 'ambience')];
}
