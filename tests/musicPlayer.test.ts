// What reaches the speakers: layers that answer at once, and recordings that load, fail or arrive too late.
import { afterEach, describe, expect, it } from 'vitest';
import { TRACKS } from '../src/config/audioData';
import { MusicDirector } from '../src/systems/MusicDirector';
import { MusicPlayer } from '../src/systems/MusicPlayer';
import { scoreNotes, scoreSeconds } from '../src/systems/scoreNotes';

const FRAME = 0.016;
class FakeNode {
  to: FakeNode | null = null;
  onended = null;
  type = '';
  buffer: unknown = null;
  gain = new FakeParam();
  frequency = new FakeParam();
  constructor(private readonly started: Sound[]) {}
  connect(to: FakeNode) { this.to = to; return to; }
  disconnect() { this.to = null; }
  start(at = 0) { this.started.push({ at, buffer: this.buffer, bus: this.to?.to ?? null }); }
  stop() {}
}
class FakeParam { value = 1; setTargetAtTime(v: number) { this.value = v; } setValueAtTime(v: number) { this.value = v; } }
interface Sound { at: number; buffer: unknown; bus: FakeNode | null }

/** The real director and player on a clock that only moves when stepped. */
function band(fetchAudio: (file: string) => Promise<AudioBuffer> = () => Promise.reject(new Error('no file'))) {
  const sounds: Sound[] = [];
  const node = () => new FakeNode(sounds);
  const ctx = { currentTime: 0, createGain: node, createBiquadFilter: node, createBufferSource: node, createBuffer: (_: number, n: number) => ({ getChannelData: () => new Float32Array(n) }) };
  const director = new MusicDirector(() => 0.5), player = new MusicPlayer(ctx as never, node() as never, director, fetchAudio);
  const run = (sec: number) => { for (let t = 0; t < sec; t += FRAME) { ctx.currentTime += FRAME; player.load(); player.apply(director.step(FRAME)); } };
  return { ctx, director, player, sounds, run };
}
const settle = () => new Promise((r) => { setTimeout(r, 0); });
const recording = { duration: 50 } as AudioBuffer;
afterEach(() => { delete TRACKS.harbor.file; });

describe('layers', () => {
  it.each([['fight', 'Fishing', 'fishing', { strain: 1 }], ['melody', 'Cooking', 'grill', { streak: 2 }]] as const)('%s plays every note due from the moment it is called for', (layer, scene, id, facts) => {
    const notes = scoreNotes(id).filter((n) => n.layer === layer);
    for (const wait of [2, 3.3, 7.7, 12.1]) {
      const b = band();
      b.director.enter(scene);
      b.run(wait);
      const from = b.ctx.currentTime;
      b.director.report(scene, facts);
      b.run(4);
      const began = 0.05 + FRAME, due = notes.filter((n) => began + n.at > from + FRAME && began + n.at < from + 4).length;
      const heard = b.sounds.filter((s) => s.bus !== null && s.at > from + FRAME && s.at < from + 4);
      const base = scoreNotes(id).filter((n) => n.layer === 'base' && began + n.at > from + FRAME && began + n.at < from + 4).length;
      expect(due).toBeGreaterThan(0);
      expect(heard.length - base).toBeGreaterThanOrEqual(due - 1);
    }
  });
});

describe('recordings', () => {
  const at = (scene: string, fetchAudio: (file: string) => Promise<AudioBuffer>) => {
    TRACKS.harbor.file = 'harbor.mp3';
    const b = band(fetchAudio);
    b.director.enter(scene);
    return b;
  };
  it('play instead of the score once loaded', async () => {
    const b = at('UpgradeShop', async () => recording);
    b.run(0.1);
    expect(b.sounds).toEqual([]);
    await settle();
    b.run(3);
    expect(b.sounds.map((s) => s.buffer)).toEqual([recording]);
    expect(b.player.source('harbor')).toBe('recording');
  });
  it('that fail leave the score playing, and are not waited for again', async () => {
    let asked = 0;
    const b = at('UpgradeShop', async () => { asked++; throw new Error('404'); });
    b.run(0.1);
    await settle();
    b.run(3);
    expect(b.sounds.length).toBeGreaterThan(5);
    expect(b.player.source('harbor')).toBe('built-in');
    b.director.enter('Voyage');
    b.run(2);
    const before = b.sounds.length;
    b.director.enter('UpgradeShop');
    b.run(1);
    expect(b.sounds.length).toBeGreaterThan(before);
    expect(asked).toBe(1);
  });
  it('that arrive after you have left are dropped, and load again when you return', async () => {
    let arrive = (_: AudioBuffer) => {};
    const b = at('UpgradeShop', () => new Promise((r) => { arrive = r; }));
    b.run(0.1);
    b.director.enter('Voyage');
    b.run(0.1);
    arrive(recording);
    await settle();
    b.run(1);
    expect([b.sounds.length, b.player.source('harbor')]).toEqual([0, 'built-in']);
    b.director.enter('UpgradeShop');
    b.run(0.1);
    arrive(recording);
    await settle();
    b.run(1);
    expect(b.sounds.map((s) => s.buffer)).toEqual([recording]);
    expect(scoreSeconds('harbor')).not.toBe(recording.duration);
  });
});
