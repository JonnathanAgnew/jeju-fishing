// Everything the story scenes ask of the sound, in one place: waves and gulls with a gust of wind for the intro, the
// Harbor's own for the other two.
import { audio } from '../../systems/AudioManager';

/** Starts the scene's sound. Call the result to give back what was playing before. */
export function playSceneSound(): () => void {
  const before = audio.ambientNow;
  audio.setAmbient('day');
  return () => audio.setAmbient(before);
}
/** A beat has begun. */
export function beatSound(beat: string): void { if (beat === 'let-go') audio.whoosh(0.35); }
