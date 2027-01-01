// Every scene the game registers: Boot and Title from main.ts, the others from scenes/parts/.
import { readFileSync } from 'node:fs';

const listed = (file: string, open: string) => { const text = readFileSync(file, 'utf8'), at = text.indexOf(open); return [...text.slice(at, text.indexOf(']', at)).matchAll(/(\w+)Scene\b/g)].map((m) => m[1]); };
/** The Phaser key a class gives itself, which can differ from its name. */
export const keyOf = (name: string): string => /super\('(\w+)'\)/.exec(readFileSync(`src/scenes/${name}Scene.ts`, 'utf8'))![1];
export const AT_ONCE = listed('src/main.ts', 'scene: [');
export const FIRST = listed('src/scenes/parts/first.ts', 'scenes = [');
export const REST = listed('src/scenes/parts/rest.ts', 'scenes = [');
export const SCENES = [...AT_ONCE, ...FIRST, ...REST];
