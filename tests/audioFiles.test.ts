// @vitest-environment node
/// <reference types="node" />
// Spec 05: every sound file is used, credited and small enough.
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { AUDIO_DIR, AUDIO_LIMITS, audioFiles, SCENE_AUDIO, sceneFiles } from '../src/config/audioData';

const DIR = `public/${AUDIO_DIR}`;
const size = (file: string) => statSync(`${DIR}/${file}`).size;
const total = (files: string[]) => files.reduce((sum, f) => sum + size(f), 0);

describe('audio files', () => {
  it('named in audioData.ts all exist, and every file on disk is used', () => {
    const used = audioFiles();
    for (const f of used) expect(existsSync(`${DIR}/${f}`), f).toBe(true);
    expect(readdirSync(DIR).filter((f) => f !== 'CREDITS.md').sort()).toEqual([...used].sort());
  });
  it('are each needed by some scene', () => {
    expect([...new Set(Object.keys(SCENE_AUDIO).flatMap(sceneFiles))].sort()).toEqual([...audioFiles()].sort());
  });
  it('each have a source and a licence in CREDITS.md', () => {
    const rows = readFileSync(`${DIR}/CREDITS.md`, 'utf8').split('\n').filter((l) => l.startsWith('| `'));
    const credits = new Map(rows.map((r) => { const [file, source, licence] = r.split('|').slice(1, -1).map((c) => c.trim()); return [file.replaceAll('`', ''), { source, licence }]; }));
    expect([...credits.keys()].sort()).toEqual([...audioFiles()].sort());
    for (const [file, c] of credits) { expect(c.source, file).toBeTruthy(); expect(c.licence, file).toBeTruthy(); }
  });
  it('stay within 6 MB in all and 1.5 MB for any one scene', () => {
    expect(AUDIO_LIMITS).toEqual({ total: 6e6, scene: 1.5e6 });
    expect(total(audioFiles())).toBeLessThanOrEqual(AUDIO_LIMITS.total);
    for (const scene of Object.keys(SCENE_AUDIO)) expect(total(sceneFiles(scene)), scene).toBeLessThanOrEqual(AUDIO_LIMITS.scene);
  });
});
