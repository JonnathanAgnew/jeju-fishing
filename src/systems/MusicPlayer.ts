// Plays the tracks in a mix: a recording when there is one, else the built-in score, note by note.
import { THIN_CUT_HZ, TRACKS, type LayerId, type TrackId } from '../config/audioData';
import type { Voice } from '../config/musicScores';
import { drawNote, NOTE_RATE } from './instruments';
import type { Mix, MusicDirector, TrackMix } from './MusicDirector';
import { scoreNotes, scoreSeconds, type TimedNote } from './scoreNotes';

/** Notes are handed to the browser this many seconds early, so a slow frame can't make the band stumble. */
const AHEAD = 0.6;
const GLIDE = 0.03;
const RELEASE = 0.12;

/** A list of notes being worked through. A looping one starts over every `length` seconds. */
interface Reel { notes: TimedNote[]; next: number; lap: number; loops: boolean }
interface Track {
  out: GainNode;
  cut: BiquadFilterNode;
  layers: Record<LayerId, GainNode>;
  play: number;
  began: number;
  length: number;
  reels: Record<'base' | LayerId, Reel>;
  recording: AudioBufferSourceNode | null;
}

export class MusicPlayer {
  private tracks = new Map<TrackId, Track>();
  private recordings = new Map<TrackId, AudioBuffer>();
  private loading = new Set<TrackId>();
  private loaded = new Set<TrackId>();
  private failed = new Set<TrackId>();
  private notes = new Map<string, AudioBuffer>();

  constructor(private readonly ctx: AudioContext, private readonly out: AudioNode, private readonly director: MusicDirector, private readonly fetchAudio: (file: string) => Promise<AudioBuffer>) {}

  source(id: TrackId): 'recording' | 'built-in' { return this.recordings.has(id) ? 'recording' : 'built-in'; }

  /** Gets the track this place calls for ready to play. */
  load(): void {
    const id = this.director.wanted;
    if (!id || this.loaded.has(id) || this.loading.has(id)) return;
    const { file } = TRACKS[id];
    const ready = (seconds: number) => { this.loaded.add(id); this.director.ready(id, seconds); };
    if (!file || this.failed.has(id)) { ready(scoreSeconds(id)); return; }
    this.loading.add(id);
    this.fetchAudio(file).then((buf) => {
      if (this.director.wanted !== id) return;
      this.recordings.set(id, buf);
      ready(buf.duration);
    }).catch(() => { this.failed.add(id); ready(scoreSeconds(id)); }).finally(() => this.loading.delete(id));
  }

  apply(mix: Mix): void {
    const now = this.ctx.currentTime;
    for (const m of mix.tracks) {
      const track = this.tracks.get(m.id) ?? this.open(m.id);
      if (track.play !== m.play) this.start(m, track, now);
      track.out.gain.setTargetAtTime(m.volume, now, GLIDE);
      track.cut.frequency.setTargetAtTime(10 + m.thin * (THIN_CUT_HZ - 10), now, GLIDE);
      for (const layer of ['fight', 'melody'] as const) track.layers[layer].gain.setTargetAtTime(mix.layers[layer], now, GLIDE);
      // Layers are scheduled even while silent: their notes go out early, so waiting for the volume would lose the first ones.
      if (!m.resting) { this.schedule(track, 'base', now); this.schedule(track, 'melody', now); }
      this.schedule(track, 'fight', now); // a fight is heard even between two plays of the track
    }
    for (const id of this.tracks.keys()) if (!mix.tracks.some((m) => m.id === id)) this.close(id);
  }

  private open(id: TrackId): Track {
    const { ctx } = this, out = ctx.createGain(), cut = ctx.createBiquadFilter();
    out.gain.value = 0;
    cut.type = 'highpass'; cut.frequency.value = 10;
    out.connect(cut).connect(this.out);
    const layer = () => { const g = ctx.createGain(); g.gain.value = 0; g.connect(out); return g; };
    const length = scoreSeconds(id), notes = scoreNotes(id);
    const reel = (of: 'base' | LayerId): Reel => ({ notes: notes.filter((n) => n.layer === of), next: 0, lap: 0, loops: of !== 'base' });
    const track: Track = { out, cut, layers: { fight: layer(), melody: layer() }, play: -1, began: 0, length, recording: null, reels: { base: reel('base'), fight: reel('fight'), melody: reel('melody') } };
    if (this.recordings.has(id)) track.reels.base.notes = [];
    this.tracks.set(id, track);
    return track;
  }

  private start(m: TrackMix, track: Track, now: number): void {
    track.play = m.play;
    track.began = now + 0.05;
    for (const r of Object.values(track.reels)) { r.next = 0; r.lap = 0; }
    const buf = this.recordings.get(m.id);
    if (!buf) return;
    track.recording = this.ctx.createBufferSource();
    track.recording.buffer = buf;
    track.recording.connect(track.out);
    track.recording.start(track.began);
  }

  /** The track has faded out. Its recording is dropped too: a decoded minute of music takes some 20 MB. */
  private close(id: TrackId): void {
    const track = this.tracks.get(id)!;
    track.recording?.stop();
    track.cut.disconnect();
    this.tracks.delete(id);
    this.recordings.delete(id);
    this.loaded.delete(id);
    this.director.ready(id, null);
  }

  private schedule(track: Track, name: 'base' | LayerId, now: number): void {
    const reel = track.reels[name];
    while (reel.notes.length) {
      if (reel.next >= reel.notes.length) {
        if (!reel.loops) return;
        reel.next = 0; reel.lap++;
      }
      const note = reel.notes[reel.next], at = track.began + reel.lap * track.length + note.at;
      if (at > now + AHEAD) return;
      reel.next++;
      if (at >= now - 0.05) this.play(note, Math.max(at, now), name === 'base' ? track.out : track.layers[name]);
    }
  }

  private play(note: TimedNote, at: number, to: AudioNode): void {
    const src = this.ctx.createBufferSource(), g = this.ctx.createGain(), end = at + note.sec;
    src.buffer = this.drawn(note.voice, note.midi);
    g.gain.value = note.vol;
    g.gain.setValueAtTime(note.vol, at);
    g.gain.setTargetAtTime(0, end, RELEASE);
    src.connect(g).connect(to);
    src.onended = () => g.disconnect();
    src.start(at);
    src.stop(end + RELEASE * 6);
  }

  private drawn(voice: Voice, midi: number): AudioBuffer {
    const key = `${voice}${midi}`;
    let buf = this.notes.get(key);
    if (!buf) {
      const wave = drawNote(voice, midi);
      buf = this.ctx.createBuffer(1, wave.length, NOTE_RATE);
      buf.getChannelData(0).set(wave);
      this.notes.set(key, buf);
    }
    return buf;
  }
}
