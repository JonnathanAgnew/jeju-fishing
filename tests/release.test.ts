// Spec 11, Part 2: every place that says the version says the same one, and the credit stays.
/// <reference types="node" />
import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { VERSION_BADGE } from '../src/config/gameConfig';

const json = (f: string) => JSON.parse(readFileSync(f, 'utf8'));
const sources = readdirSync('src', { recursive: true, encoding: 'utf8' }).filter((f) => /\.(ts|css)$/.test(f) && !f.startsWith('demo'));

describe('v1.0.4', () => {
  it('is what the package, its lock file, the title badge, CLAUDE.md and the README say', () => {
    const lock = json('package-lock.json');
    expect([json('package.json').version, lock.version, lock.packages[''].version]).toEqual(['1.0.4', '1.0.4', '1.0.4']);
    expect(VERSION_BADGE).toBe('v1.0.4');
    for (const f of ['CLAUDE.md', 'README.md']) expect(readFileSync(f, 'utf8'), f).toContain('**v1.0.4**');
  });

  it('nothing in the game says Alpha', () => {
    expect(sources.length).toBeGreaterThan(100);
    // As a word or a version: setAlpha and --alpha are about transparency.
    expect(sources.filter((f) => /\bAlpha\b|\d-alpha\b/.test(readFileSync(`src/${f}`, 'utf8')))).toEqual([]);
  });

  it('the title screen keeps its credit, word for word', () => {
    expect(readFileSync('src/scenes/TitleScene.ts', 'utf8')).toContain("'Vibe Coded by Jay Jay'");
  });
});
