// Spec 05 (docs/specs/05-audio-overhaul.md): what the music does in answer to the game.
import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { AMBIENCE_KINDS, CROSSFADE_SEC, DEPTH_FILTER, DUCK, FIGHT, GAP_SEC, LEVELS_DEFAULT, nightTrack, SCENE_AUDIO, TRACKS, type TrackId } from '../src/config/audioData';
import { SCORES } from '../src/config/musicScores';
import { depthCutoff, gainOf, MusicDirector, readLevels, type Mix } from '../src/systems/MusicDirector';
import { scoreNotes, scoreSeconds } from '../src/systems/scoreNotes';

const FRAMES = [0.016, 0.05];
const LONG = 60;

/** A director in `scene` with every track ready to play. */
function director(scene: string, rng = () => 0.5): MusicDirector {
  const d = new MusicDirector(rng);
  for (const id of Object.keys(TRACKS) as TrackId[]) d.ready(id, LONG);
  d.enter(scene);
  return d;
}
/** Steps for `sec` seconds and returns the last mix. */
function run(d: MusicDirector, sec: number, dt = 0.016, each?: (m: Mix) => void): Mix {
  let mix = d.step(0);
  for (let t = 0; t < sec - 1e-9; t += dt) { mix = d.step(Math.min(dt, sec - t)); each?.(mix); }
  return mix;
}
const volume = (m: Mix, id: TrackId) => m.tracks.find((t) => t.id === id)?.volume ?? 0;

describe('depth', () => {
  it('muffles from 18 kHz at the surface to 900 Hz at the Abyss floor, falling all the way', () => {
    expect(depthCutoff(0)).toBeCloseTo(18000, 6);
    expect(depthCutoff(1)).toBeCloseTo(900, 6);
    for (let i = 1; i <= 100; i++) expect(depthCutoff(i / 100)).toBeLessThan(depthCutoff((i - 1) / 100));
  });
  it.each(FRAMES)('follows the hook within 0.4 s at %f s steps, and brings the drone in', (dt) => {
    const d = director('Fishing');
    run(d, 1, dt);
    d.report('Fishing', { depth: 1 });
    const down = run(d, DEPTH_FILTER.followSec, dt);
    expect(down.cutoff).toBeCloseTo(900, 3);
    expect(down.drone).toBeCloseTo(1, 6);
    d.report('Fishing', { depth: 0 });
    const up = run(d, DEPTH_FILTER.followSec, dt);
    expect(up.cutoff).toBeCloseTo(18000, 3);
    expect(up.drone).toBe(0);
  });
  it('clears as soon as you leave the water', () => {
    const d = director('Fishing');
    d.report('Fishing', { depth: 1 });
    run(d, 1);
    d.enter('CoolerSelect');
    expect(run(d, 0.4).cutoff).toBeCloseTo(18000, 3);
  });
});

describe('the fight layer', () => {
  it.each(FRAMES)('rises with strain within 0.5 s and is silent 1.5 s after the fight, at %f s steps', (dt) => {
    const d = director('Fishing');
    expect(run(d, 2, dt).layers.fight).toBe(0);
    d.report('Fishing', { strain: 1 });
    expect(run(d, FIGHT.riseSec / 2, dt).layers.fight).toBeCloseTo(0.5, 6);
    expect(run(d, FIGHT.riseSec / 2, dt).layers.fight).toBeCloseTo(1, 6);
    d.report('Fishing', { strain: 0 });
    expect(run(d, FIGHT.fallSec / 2, dt).layers.fight).toBeCloseTo(0.5, 6);
    expect(run(d, FIGHT.fallSec / 2, dt).layers.fight).toBeCloseTo(0, 6);
  });
  it('settles at the strain on the line', () => {
    const d = director('Fishing');
    d.report('Fishing', { strain: 0.4 });
    expect(run(d, 1).layers.fight).toBeCloseTo(0.4, 6);
  });
  it('goes quiet while the game is paused mid-fight', () => {
    const d = director('Fishing');
    d.report('Fishing', { strain: 1 });
    run(d, 1);
    d.report('Fishing', { paused: true });
    expect(run(d, 1.5).layers.fight).toBeCloseTo(0, 6);
  });
});

describe('changing scenes', () => {
  const loud = (m: Mix) => m.tracks.filter((t) => t.volume > 0.5 + 1e-9).length;
  it.each(FRAMES)('takes 1.2 s and never has two tracks above half volume, at %f s steps', (dt) => {
    const d = director('Title');
    expect(volume(run(d, 2, dt), 'title')).toBe(1);
    d.enter('UpgradeShop');
    const halfway = run(d, CROSSFADE_SEC / 2, dt, (m) => expect(loud(m)).toBeLessThanOrEqual(1));
    expect([volume(halfway, 'title'), volume(halfway, 'harbor')]).toEqual([expect.closeTo(0.5, 6), expect.closeTo(0.5, 6)]);
    const done = run(d, CROSSFADE_SEC / 2, dt, (m) => expect(loud(m)).toBeLessThanOrEqual(1));
    expect([volume(done, 'title'), volume(done, 'harbor')]).toEqual([expect.closeTo(0, 6), expect.closeTo(1, 6)]);
  });
  it('holds however fast you hurry through scenes', () => {
    const d = director('Title');
    run(d, 2);
    const hops = ['UpgradeShop', 'Fishing', 'UpgradeShop', 'Cooking', 'Title', 'Fishing', 'Cooking', 'NightSummary', 'UpgradeShop'];
    for (const sec of [0.05, 0.3, 0.5, 0.61, 0.9]) {
      for (const scene of hops) {
        d.enter(scene);
        if (scene === 'NightSummary') d.report(scene, { stars: 5 });
        run(d, sec, 0.016, (m) => expect(loud(m)).toBeLessThanOrEqual(1));
      }
    }
  });
  it('waits for a track that is still loading, without holding back the fade out', () => {
    const d = new MusicDirector(() => 0.5);
    d.ready('title', LONG);
    d.enter('Title');
    run(d, 2);
    d.enter('Fishing');
    const waiting = run(d, 3);
    expect([volume(waiting, 'title'), volume(waiting, 'fishing')]).toEqual([0, 0]);
    d.ready('fishing', LONG);
    expect(volume(run(d, CROSSFADE_SEC), 'fishing')).toBeCloseTo(1, 6);
  });
  it('carries the Harbor track into a side game, thinned out, and back without starting over', () => {
    const d = director('UpgradeShop');
    const before = run(d, 5).tracks[0];
    d.enter('CastingDerby');
    const there = run(d, 2).tracks;
    expect(there).toHaveLength(1);
    expect(there[0]).toMatchObject({ id: 'harbor', play: before.play });
    expect(there[0].volume).toBeLessThan(before.volume);
    expect(there[0].thin).toBeCloseTo(1, 6);
    d.enter('UpgradeShop');
    expect(run(d, 2).tracks[0]).toMatchObject({ id: 'harbor', play: before.play, volume: 1, thin: 0 });
  });
  it('keeps the track, and how it was, under a screen that has none of its own', () => {
    const d = director('CastingDerby');
    const before = run(d, 2).tracks;
    d.enter('FishJournal');
    expect(run(d, 2).tracks).toEqual(before);
  });
});

describe('the rest between plays', () => {
  it.each([[0, GAP_SEC.min], [0.999999, GAP_SEC.max]])('is 20 to 40 seconds of waves (dice at %f)', (dice, gap) => {
    const d = director('UpgradeShop', () => dice);
    const first = run(d, 1).tracks[0].play;
    expect(run(d, LONG - 1.5).tracks[0].resting).toBe(false);
    const rest = run(d, 1);
    expect(rest.tracks[0]).toMatchObject({ play: first, resting: true });
    expect(run(d, gap - 1).tracks[0].play).toBe(first);
    expect(run(d, 1).tracks[0]).toMatchObject({ play: first + 1, resting: false });
  });
  it('plays the night phrase once and leaves the evening quiet', () => {
    const d = director('NightSummary');
    expect(run(d, 1).tracks).toEqual([]);
    d.report('NightSummary', { stars: 4.6 });
    const [phrase] = run(d, 2).tracks;
    expect(phrase.id).toBe('night-high');
    expect(run(d, 300).tracks[0]).toMatchObject({ play: phrase.play, resting: true });
  });
  it('picks the night phrase by the stars', () => {
    expect([1, 2.9, 3, 4.4, 4.5, 5].map(nightTrack)).toEqual(['night-low', 'night-low', 'night-mid', 'night-mid', 'night-high', 'night-high']);
  });
});

describe('ducking', () => {
  const db = (gain: number) => 20 * Math.log10(gain);
  it.each(FRAMES)('drops music 6 dB under a PERFECT and is back within 0.8 s, at %f s steps', (dt) => {
    const d = director('Cooking');
    run(d, 2, dt);
    d.duck();
    expect(db(run(d, DUCK.dropSec, dt).duck)).toBeCloseTo(-6, 6);
    expect(run(d, DUCK.backSec - DUCK.dropSec, dt).duck).toBe(1);
  });
  it.each(FRAMES)('never stacks, and is back within 0.8 s of the last of three, at %f s steps', (dt) => {
    const d = director('Cooking');
    run(d, 2, dt);
    for (let i = 0; i < 3; i++) {
      d.duck();
      run(d, 0.25, dt, (m) => expect(db(m.duck)).toBeGreaterThanOrEqual(-6 - 1e-9));
    }
    expect(run(d, DUCK.backSec - 0.25, dt).duck).toBe(1);
  });
});

describe('what each place reacts to', () => {
  it.each(['UpgradeShop', 'Cooking'])('%s turns the music down while a sheet or the pause menu is open', (scene) => {
    for (const fact of [{ sheet: true }, { paused: true }]) {
      const d = director(scene);
      const open = run(d, 2).tracks[0].volume;
      d.report(scene, fact);
      expect(run(d, 2).tracks[0].volume).toBeLessThan(open);
      d.report(scene, { sheet: false, paused: false });
      expect(run(d, 2).tracks[0].volume).toBe(open);
    }
  });
  it('raises the coals and the sizzle with the heat', () => {
    const d = director('Cooking');
    const at = (heat: number) => { d.report('Cooking', { heat, fish: 1, lidClosed: false }); return run(d, 2); };
    const mixes = [0, 0.25, 0.5, 0.75, 1].map(at);
    for (let i = 1; i < mixes.length; i++) {
      expect(mixes[i].coals).toBeGreaterThan(mixes[i - 1].coals);
      expect(mixes[i].sizzle).toBeGreaterThan(mixes[i - 1].sizzle);
    }
    d.report('Cooking', { paused: true });
    expect([run(d, 2).sizzle, run(d, 2).coals]).toEqual([0, 0]);
  });
  it('adds the melody on a perfect streak and drops it when the streak breaks', () => {
    const d = director('Cooking');
    d.report('Cooking', { streak: 1 });
    expect(run(d, 3).layers.melody).toBe(0);
    d.report('Cooking', { streak: 2 });
    expect(run(d, 3).layers.melody).toBe(1);
    d.report('Cooking', { streak: 0 });
    expect(run(d, 3).layers.melody).toBe(0);
  });
  it('forgets what a scene reported once you leave it', () => {
    const d = director('Cooking');
    d.report('Cooking', { streak: 5, heat: 1 });
    run(d, 3);
    d.enter('UpgradeShop');
    run(d, 1);
    d.enter('Cooking');
    expect(run(d, 3).layers.melody).toBe(0);
  });
  it('hears a scene that reports before it is on screen', () => {
    const d = director('Cooking');
    d.report('NightSummary', { stars: 2 });
    d.enter('NightSummary');
    expect(volume(run(d, 2), 'night-low')).toBeCloseTo(1, 6);
  });
});

describe('every scene', () => {
  const keys = readdirSync('src/scenes').flatMap((f) => [...readFileSync(`src/scenes/${f}`, 'utf8').matchAll(/super\('(\w+)'\)/g)].map((m) => m[1]));
  it('has a track or deliberate silence, and a known sound of place', () => {
    expect(keys.length).toBeGreaterThan(20);
    expect(Object.keys(SCENE_AUDIO).sort()).toEqual([...keys].sort());
    for (const s of Object.values(SCENE_AUDIO)) {
      expect(['keep', 'silence', 'stars', ...Object.keys(TRACKS)]).toContain(s.music);
      expect(['keep', null, ...AMBIENCE_KINDS]).toContain(s.ambience);
    }
  });
  it('plays no music over the intro, then brings some in for making a fisher', () => {
    const d = director('Title');
    run(d, 3);
    d.report('Cutscene', { over: false, noMusic: true });
    d.enter('Cutscene');
    const intro = run(d, 2);
    expect(intro.tracks).toEqual([]);
    expect(intro.ambience).toBe('day');
    d.report('Cutscene', { noMusic: false });
    d.enter('AvatarCustomize');
    expect(volume(run(d, 2), 'harbor')).toBe(1);
  });
  it.each(['UpgradeShop', 'FishJournal'])('hands a paused scene its sound back when a replay closes onto %s', (back) => {
    const d = director('Cooking');
    d.enter('UpgradeShop');
    d.report('UpgradeShop', { paused: true });
    const before = run(d, 3);
    d.report('Cutscene', { over: true, noMusic: true });
    d.enter('Cutscene');
    expect(run(d, 2).tracks).toEqual([]);
    d.report('Cutscene', { noMusic: false });
    d.enter(back);
    const after = run(d, 3);
    expect(after.ambience).toBe(before.ambience);
    expect(volume(after, 'harbor')).toBeCloseTo(volume(before, 'harbor'));
    expect(volume(after, 'harbor')).toBeLessThan(0.5);
  });
  it('forgets the paused scene when a replay is left for the title', () => {
    const d = director('UpgradeShop');
    d.report('UpgradeShop', { paused: true });
    d.report('Cutscene', { over: true });
    d.enter('Cutscene');
    d.enter('Title');
    d.enter('UpgradeShop');
    expect(volume(run(d, 3), 'harbor')).toBe(1);
  });
  it('hears the piano in one place only', () => {
    expect(Object.entries(SCENE_AUDIO).filter(([, s]) => s.music === 'piano').map(([k]) => k)).toEqual(['Cove']);
  });
});

describe('the built-in version', () => {
  const ids = Object.keys(TRACKS) as TrackId[];
  it.each(ids)('of %s has notes that fit its length, on every layer it lists', (id) => {
    const notes = scoreNotes(id), length = scoreSeconds(id);
    expect(length).toBeGreaterThan(TRACKS[id].once ? 4 : 40);
    for (const n of notes) {
      expect(n.at).toBeGreaterThanOrEqual(0);
      expect(n.at).toBeLessThan(length);
      expect(n.vol).toBeGreaterThan(0);
      expect(Number.isFinite(n.midi)).toBe(true);
    }
    expect(notes.map((n) => n.at)).toEqual(notes.map((n) => n.at).sort((a, b) => a - b));
    expect([...new Set(notes.map((n) => n.layer))].sort()).toEqual(['base', ...TRACKS[id].layers].sort());
    expect(SCORES[id].bpm).toBeLessThanOrEqual(100);
  });
});

describe('volume sliders', () => {
  it('start at 60, 80 and 70', () => {
    expect(readLevels(null)).toEqual({ music: 60, sound: 80, ambience: 70 });
    expect(LEVELS_DEFAULT).toEqual({ music: 60, sound: 80, ambience: 70 });
  });
  it('at 0 are true silence, and louder the higher they go', () => {
    expect(gainOf(0)).toBe(0);
    for (let v = 1; v <= 100; v++) expect(gainOf(v)).toBeGreaterThan(gainOf(v - 1));
    expect(gainOf(100)).toBe(1);
  });
  it('turn old mutes into 0', () => {
    expect(readLevels('{"sfx":true,"music":false}')).toEqual({ music: 60, sound: 0, ambience: 70 });
    expect(readLevels('{"sfx":false,"music":true}')).toEqual({ music: 0, sound: 80, ambience: 0 });
  });
  it('survive nonsense and out-of-range values', () => {
    for (const raw of ['', 'nope', 'null', '7', '[]', '{"music":"loud"}']) expect(readLevels(raw)).toEqual(LEVELS_DEFAULT);
    expect(readLevels('{"music":250,"sound":-4,"ambience":33.4}')).toEqual({ music: 100, sound: 0, ambience: 33 });
    expect(readLevels(JSON.stringify({ music: 0, sound: 45, ambience: 100 }))).toEqual({ music: 0, sound: 45, ambience: 100 });
  });
});
