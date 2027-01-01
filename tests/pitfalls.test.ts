// @vitest-environment node
/// <reference types="node" />
// Proves each lint rule in eslint.config.js still catches the mistake it describes, and allows the right pattern.
import { execFileSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { ESLint } from 'eslint';
import { describe, expect, it } from 'vitest';

const eslint = new ESLint();
async function messages(filePath: string, code: string): Promise<string[]> {
  const [result] = await eslint.lintText(code, { filePath });
  return result.messages.map((m) => m.message);
}

describe('pitfalls that lint blocks', () => {
  it.each([
    ['src/ui/uiScale.ts', "localStorage.setItem('k', 'v');", 'Direct browser storage'],
    ['src/ui/uiScale.ts', "window['localStorage'].clear();", 'Direct browser storage'],
    ['src/ui/photo/albumPage.ts', "indexedDB.open('jeju-fishing-photos');", 'IndexedDB opened outside the photo album'],
    ['src/state/SaveSystem.ts', "window['indexedDB'].open('x');", 'IndexedDB opened outside the photo album'],
    ['src/ui/widgets.ts', "self.indexedDB.open('x');", 'IndexedDB opened outside the photo album'],
    ['src/render3d/Stage3D.ts', "indexedDB.open('x');", 'IndexedDB opened outside the photo album'],
    ['src/scenes/SushiScene.ts', "indexedDB.open('x');", 'IndexedDB opened outside the photo album'],
    ['src/state/PhotoStore.ts', "localStorage.setItem('k', 'v');", 'Direct browser storage'],
    ['src/scenes/TitleScene.ts', "import * as THREE from 'three'; THREE;", 'Three.js imported at runtime'],
    ['src/render3d/backdrop.ts', "import { Scene } from 'three/webgpu'; Scene;", 'Three.js imported at runtime'],
    ['src/scenes/TitleScene.ts', "import { HarborBackdrop3D } from '../render3d/HarborBackdrop3D'; HarborBackdrop3D;", 'A 3D set imported at runtime'],
    ['src/scenes/CutsceneScene.ts', "import('../render3d/Extras3D');", "The ending's 3D sets, loaded by another scene"],
    ['src/scenes/CookingScene.ts', 'this.cameras.main.setVisible(false);', 'Camera hidden with setVisible(false)'],
    ['src/scenes/CookingScene.ts', 'this.uiCam.setVisible(false);', 'Camera hidden with setVisible(false)'],
    ['src/scenes/CookingScene.ts', 'this.cameras.main.setBounds(0, 0, 1, 1);', 'Camera setBounds()'],
    ['src/scenes/CookingScene.ts', "this.scene.start('Title');", 'Direct scene.start()'],
    ['src/scenes/CookingScene.ts', 'guest.patience -= dt;', 'customer patience timer'],
    ['src/scenes/CookingScene.ts', "// eslint-disable-next-line\nthis.scene.start('Title');", 'Direct scene.start()'],
    ['src/ui/truck/poboyArt.ts', 'roll.setTint(0xdc9036);', 'Tint on art whose color means something'],
    ['src/ui/cooking/guestSpotlight.ts', 'ring.setTint(color);', 'Tint on art whose color means something'],
    ['src/ui/sushi/plateArt.ts', 'slice.setTint(0xf08060);', 'Tint on art whose color means something'],
    ['src/scenes/FishJournalScene.ts', 'face.setTintFill(0x8a6a44);', 'Silhouette made with setTintFill()'],
    ['src/scenes/FoodTruckScene.ts', 'fish.setTintFill(0x8a6a44);', 'Silhouette made with setTintFill()'],
    ['src/ui/photo/picture.ts', "c.toBlob(done, 'image/png');", 'Canvas encoded with toBlob()'],
    ['src/scenes/FishingScene.ts', 'navigator.getGamepads();', 'Gamepads read outside GamepadInput'],
    ['src/ui/actions.ts', 'navigator.getGamepads();', 'Gamepads read outside GamepadInput'],
    ['src/scenes/FishingScene.ts', "if (e.code === 'Space') drop();", 'A key read directly'],
    ['src/scenes/FishingScene.ts', "this.input.keyboard.addKeys('A,D');", 'A key read directly'],
    ['src/render3d/HarborBackdrop3D.ts', 'navigator.getGamepads();', 'Gamepads read outside GamepadInput'],
    ['src/render3d/HarborBackdrop3D.ts', "if (e.code === 'Space') drop();", 'A key read directly'],
    ['src/scenes/FishingScene.ts', "if (ke.code === 'Space') drop();", 'A key read directly'],
    ['src/scenes/FishingScene.ts', "const f = ({ code }: KeyboardEvent) => code === 'Space'; f;", 'A key read directly'],
    ['src/systems/GamepadInput.ts', "if (event.code === 'Space') drop();", 'A key read directly'],
    ['src/ui/dom/truckOverlay.ts', "h('kbd', {}, 'F');", 'A hand-made <kbd>'],
    ['src/ui/dom/controlsGuide.ts', "document.createElement('kbd');", 'A hand-made <kbd>'],
    ['tests/invariants.test.ts', "it.skip('x', () => {});", 'Test switched off'],
    ['src/ui/dom/truckOverlay.ts', "h('div', { class: `truck-ticket seat-${i}`, role: 'button' });", 'Clickable HTML that never gets the click'],
    ['src/ui/dom/truckOverlay.ts', "h('div', { class: 'tile', role: 'button' });", 'Clickable HTML that never gets the click'],
  ])('%s: %s', async (file, code, expected) => {
    const found = (await messages(file, code)).filter((m) => m.includes(expected));
    expect(found).toHaveLength(1);
    expect(found[0]).toMatch(/ROOT CAUSE: .+ FIX: .+/);
  });

  it.each([
    ['src/state/SaveSystem.ts', "localStorage.getItem('k');"],
    ['src/state/PhotoStore.ts', "indexedDB.open('jeju-fishing-photos');"],
    ['src/systems/GamepadInput.ts', 'navigator.getGamepads();'],
    ['src/ui/actions.ts', "if (e.code === 'Space') drop();"],
    ['src/ui/dom/prompts.ts', "el('kbd', '', 'F');"],
    ['src/scenes/VoyageScene.ts', "import('../render3d/Extras3D');"],
    ['src/scenes/TitleScene.ts', "import type * as THREE from 'three'; export type A = THREE.Scene;"],
    ['src/scenes/TitleScene.ts', "import { attachBackdrop } from '../render3d/backdrop'; attachBackdrop;"],
    ['src/render3d/kit3d.ts', "import * as THREE from 'three'; THREE;"],
    ['src/scenes/CookingScene.ts', 'this.guest.sprite.setVisible(false);'],
    ['src/ui/widgets.ts', 'scene.scene.start(key, data ?? {});'],
    ['src/ui/dom/truckOverlay.ts', "h('div', { class: `truck-ticket ui-interactive seat-${i}`, role: 'button' });"],
    ['src/ui/dom/truckOverlay.ts', "h('button', { class: 'tile', role: 'button' });"],
  ])('allows %s: %s', async (file, code) => {
    expect(await messages(file, code)).toEqual([]);
  });
});

describe('stray doc comments', () => {
  it('two in a row are reported, with the line of the first', () => {
    const dir = mkdtempSync(join(tmpdir(), 'docs-'));
    try {
      for (const d of ['scripts', 'src']) mkdirSync(join(dir, d));
      cpSync(resolve('scripts/check-repo.mjs'), join(dir, 'scripts/check-repo.mjs'));
      for (const f of ['CLAUDE.md', 'scripts/verify-smoke.mjs']) writeFileSync(join(dir, f), '');
      mkdirSync(join(dir, 'docs')); writeFileSync(join(dir, 'docs/QUEUE.md'), '');
      writeFileSync(join(dir, 'src/good.ts'), '/** One. */\nconst a = 1;\n/** Two. */\nconst b = 2;\n');
      writeFileSync(join(dir, 'src/bad.ts'), 'let x;\n/** The boat. */\n/** The stick. */\nfunction stick() {}\n');
      let said = '';
      try { execFileSync('node', ['scripts/check-repo.mjs'], { cwd: dir, stdio: 'pipe' }); } catch (e) { said = String((e as { stderr: unknown }).stderr); }
      expect(said).toContain('src/bad.ts:2: a doc comment with no code under it. ROOT CAUSE');
      expect(said).not.toContain('good.ts');
    } finally { rmSync(dir, { recursive: true }); }
  });
});

describe('retired screenshots in the feature queue', () => {
  /** What check-repo says about a queue of two built specs, each asking for one picture the smoke run doesn't take. */
  const missing = (firstSays: string, secondSays: string, journey = ''): string => {
    const dir = mkdtempSync(join(tmpdir(), 'queue-'));
    try {
      for (const d of ['docs/specs', 'scripts', 'tests']) mkdirSync(join(dir, d), { recursive: true });
      cpSync(resolve('scripts/check-repo.mjs'), join(dir, 'scripts/check-repo.mjs'));
      const spec = (shot: string, says: string) => `## Acceptance tests\n\ntests/a.test.ts\n\n- [ ] \`${shot}\`. ${says}\n`;
      writeFileSync(join(dir, 'docs/specs/01.md'), spec('early.png', firstSays));
      writeFileSync(join(dir, 'docs/specs/02.md'), spec('late.png', secondSays));
      writeFileSync(join(dir, 'docs/QUEUE.md'), '- [x] `docs/specs/01.md` one\n- [x] `docs/specs/02.md` two\n');
      for (const f of ['CLAUDE.md', 'scripts/verify-smoke.mjs', 'tests/a.test.ts', 'tests/invariants.test.ts']) writeFileSync(join(dir, f), '');
      if (journey) { mkdirSync(join(dir, 'scripts/smoke')); writeFileSync(join(dir, 'scripts/smoke/a.mjs'), journey); }
      execFileSync('node', ['scripts/check-repo.mjs'], { cwd: dir, stdio: 'pipe' });
      return '';
    } catch (e) {
      return [...String((e as { stderr: unknown }).stderr).matchAll(/specs\/(\d+)\.md is ticked but .*?missing: (.*?)\. ROOT/g)].map((m) => `${m[1]}: ${m[2]}`).join('; ');
    } finally { rmSync(dir, { recursive: true }); }
  };

  it('a later spec can retire an earlier picture, but never its own or a later one', () => {
    expect(missing('', '')).toBe('01: early.png; 02: late.png');
    expect(missing('', '`early.png` is retired.')).toBe('02: late.png');
    expect(missing('', '`late.png` is retired.')).toBe('01: early.png; 02: late.png');
    expect(missing('`late.png` is retired.', '')).toBe('01: early.png, late.png; 02: late.png');
  });

  it('a picture taken by a journey in scripts/smoke/ counts', () => {
    expect(missing('', '', "await shot('early');")).toBe('02: late.png');
  });
});
