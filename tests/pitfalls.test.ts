// @vitest-environment node
// Proves each lint rule in eslint.config.js still catches the mistake it describes, and allows the right pattern.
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
    ['src/scenes/TitleScene.ts', "import * as THREE from 'three'; THREE;", 'Three.js imported at runtime'],
    ['src/render3d/backdrop.ts', "import { Scene } from 'three/webgpu'; Scene;", 'Three.js imported at runtime'],
    ['src/scenes/TitleScene.ts', "import { HarborBackdrop3D } from '../render3d/HarborBackdrop3D'; HarborBackdrop3D;", 'A 3D set imported at runtime'],
    ['src/scenes/CookingScene.ts', 'this.cameras.main.setVisible(false);', 'Camera hidden with setVisible(false)'],
    ['src/scenes/CookingScene.ts', 'this.uiCam.setVisible(false);', 'Camera hidden with setVisible(false)'],
    ['src/scenes/CookingScene.ts', 'this.cameras.main.setBounds(0, 0, 1, 1);', 'Camera setBounds()'],
    ['src/scenes/CookingScene.ts', "this.scene.start('Title');", 'Direct scene.start()'],
    ['src/scenes/CookingScene.ts', 'guest.patience -= dt;', 'customer patience timer'],
    ['src/scenes/CookingScene.ts', "// eslint-disable-next-line\nthis.scene.start('Title');", 'Direct scene.start()'],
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
