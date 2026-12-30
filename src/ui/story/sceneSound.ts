// Everything the story scenes ask of the sound, in one place: waves and gulls with a gust of wind for the intro, the
// Harbor's own for the other two.
import type { CutsceneId } from '../../config/storyData';
import { audio } from '../../systems/AudioManager';

/** Starts the scene's sound. `over`: it plays on top of a paused scene, which gets its own sound back afterwards. Call the result at the end. */
export function playSceneSound(id: CutsceneId, over: boolean): () => void {
  audio.report('Cutscene', { over, noMusic: id === 'intro' });
  // Making a fisher carries on with whatever was playing, and that shouldn't be silence.
  return () => audio.report('Cutscene', { noMusic: false });
}
/** A beat has begun. */
export function beatSound(beat: string): void { if (beat === 'let-go') audio.whoosh(0.35); }
