// The way out stands at the bottom left and the main action at the bottom right, on whichever screen is open.
import { openSheet } from './harbor.mjs';

/** What is wrong with the footer on screen, one line for each fault. Runs in the page. */
function faults() {
  const game = globalThis.__game, canvas = game.canvas.getBoundingClientRect(), k = canvas.width / 480;
  const tap = Math.min(44, 33 * (canvas.width / 960)) - 0.5, out = [];
  const box = (r) => ({ left: r.left, top: r.top, right: r.right, bottom: r.bottom, x: (r.left + r.right) / 2, y: (r.top + r.bottom) / 2, high: r.bottom - r.top });
  // A key badge may hang over the edge; the words may not.
  const wordsOut = (el) => {
    const r = el.getBoundingClientRect(), walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT), range = document.createRange();
    for (let n = walk.nextNode(); n; n = walk.nextNode()) {
      if (n.parentElement.closest('[class*="badge"], kbd') || !n.parentElement.checkVisibility()) continue;
      range.selectNodeContents(n);
      const w = range.getBoundingClientRect();
      if (w.width && (w.left < r.left - 0.5 || w.right > r.right + 0.5 || w.top < r.top - 0.5 || w.bottom > r.bottom + 0.5)) return true;
    }
    return false;
  };
  const html = [...document.querySelectorAll('[data-foot]')].filter((el) => el.checkVisibility({ visibilityProperty: true, opacityProperty: true }) && !el.closest('[inert]'));
  // An open card has its own two corners, and what lies under it doesn't count.
  const card = html.map((el) => el.closest('[role="dialog"]')).filter(Boolean).pop();
  const parts = html.filter((el) => !card || card.contains(el)).map((el) => ({ kind: el.dataset.foot, name: el.innerText.trim() || el.getAttribute('aria-label'), at: box(el.getBoundingClientRect()), cut: wordsOut(el), touch: tap }));
  for (const scene of card ? [] : game.scene.getScenes(true)) {
    for (const o of scene.children.list) {
      if (!/^foot-(back|main)$/.test(o.name) || !o.visible) continue;
      const b = o.getBounds();
      parts.push({ kind: o.name.slice(5), name: o.name, at: box({ left: canvas.left + b.left * k, right: canvas.left + b.right * k, top: canvas.top + b.top * k, bottom: canvas.top + b.bottom * k }), cut: false, touch: 0 });
    }
  }
  if (!parts.length) return ['no way out and no main action is marked'];
  const own = card && card.getBoundingClientRect().width < canvas.width * 0.95, frame = box(own ? card.getBoundingClientRect() : canvas);
  // On a card the footer is its last row; on a whole screen it keeps to the bottom quarter.
  const low = own ? frame.y : frame.top + (frame.bottom - frame.top) * 0.75;
  for (const { kind, name, at, cut, touch } of parts) {
    if (kind === 'back' ? at.x > frame.x : at.x < frame.x) out.push(`"${name}" (${kind}) is on the wrong side`);
    if (at.y < low) out.push(`"${name}" (${kind}) is not at the bottom`);
    if (at.left < canvas.left - 1 || at.right > canvas.right + 1 || at.top < canvas.top - 1 || at.bottom > canvas.bottom + 1) out.push(`"${name}" runs off the screen`);
    if (own && (at.left < frame.left - 1 || at.right > frame.right + 1)) out.push(`"${name}" runs off its card`);
    if (cut) out.push(`the words on "${name}" are cut off`);
    if (at.high < touch) out.push(`"${name}" is ${at.high.toFixed(1)} px high, under the ${touch.toFixed(1)} px a finger needs`);
  }
  for (const kind of ['back', 'main']) if (parts.filter((p) => p.kind === kind).length > 1) out.push(`two buttons are marked ${kind}: ${parts.filter((p) => p.kind === kind).map((p) => p.name).join(', ')}`);
  const back = parts.find((p) => p.kind === 'back'), main = parts.find((p) => p.kind === 'main');
  if (back && main && back.at.right > main.at.left) out.push(`"${back.name}" runs into "${main.name}"`);
  return out;
}

/** Wait until whatever is fading or sliding in has arrived. Glows that loop forever don't count. */
export const fadesOver = (page) => page.waitForFunction(() => document.getAnimations().every((a) => a.playState !== 'running' || a.effect.getComputedTiming().endTime === Infinity));

/** Checks the open screen or card at all four UI Scales, with keys and with a gamepad, then puts the player's own scale back. `where` names it in the message. */
export async function footersInPlace(page, where) {
  await fadesOver(page);
  const was = await page.evaluate(() => document.getElementById('ui-root').style.getPropertyValue('--ui-scale'));
  let own = 1;
  for (let i = 0; i < 4; i++) {
    await page.evaluate((n) => globalThis.__ui.setScale(n), i);
    if (await page.evaluate(() => document.getElementById('ui-root').style.getPropertyValue('--ui-scale')) === was) own = i;
    await page.waitForTimeout(150);
    const wrong = await page.evaluate(faults);
    // Gamepad glyphs take room in the row, so it is measured with them too.
    const pad = await page.evaluate(() => { const r = document.documentElement.classList, on = r.contains('pad-mode'); r.toggle('pad-mode'); return on; });
    await page.waitForTimeout(50);
    wrong.push(...(await page.evaluate(faults)).map((w) => `${w} with ${pad ? 'keys' : 'a gamepad'}`));
    await page.evaluate((on) => document.documentElement.classList.toggle('pad-mode', on), pad);
    if (wrong.length) throw new Error(`The footer of ${where} is out of place at UI Scale step ${i}: ${wrong.join('; ')}. ROOT CAUSE: the screen places its buttons itself, or its row outgrew the space. FIX: build the row with sheetFoot() from src/ui/dom/sheetFoot.ts and cap its size in the screen's own CSS.`);
  }
  await page.evaluate((n) => globalThis.__ui.setScale(n), own);
  await page.waitForTimeout(150);
}

/** Your Fisher from the Harbor: its footer, and a real gap between the number and the word on each tab. */
export async function fisherFooter({ page, scene, shot }) {
  await openSheet(page, 'Upgrades', 'Customize');
  await page.getByRole('button', { name: 'Your Fisher', exact: true }).click();
  await scene('AvatarCustomize');
  await page.waitForTimeout(400);
  await footersInPlace(page, 'Your Fisher');
  const gaps = await page.evaluate(() => globalThis.__game.scene.getScene('AvatarCustomize').tabCaps.map(({ word, cap }) => word.getBounds().left - cap.getBounds().right));
  if (gaps.length !== 3 || gaps.some((g) => g < 3)) throw new Error(`The gaps between number and word on the fisher's tabs are ${JSON.stringify(gaps)} world px, expected at least 3 on all three. ROOT CAUSE: the number and the word are drawn as one string, and the font's space is too thin. FIX: placeTabs() in AvatarCustomizeScene.ts.`);
  const inks = await page.evaluate(() => {
    const flat = globalThis.__game.renderer.type === 1; // Phaser.CANVAS
    return globalThis.__game.scene.getScene('AvatarCustomize').tabCaps.map(({ cap }) => { const n = cap.list[1]; return flat ? n.style.color : `#${n.tintTopLeft.toString(16).padStart(6, '0')}`; });
  });
  if (inks.some((c) => c !== '#0c2a44')) throw new Error(`The numbers on the fisher's tabs are ${JSON.stringify(inks)} on a cream key, expected navy. ROOT CAUSE: the canvas renderer ignores tints. FIX: draw them with text() in widgets.ts.`);
  await shot('fisher-footer');
  await page.keyboard.press('2');
  await page.waitForTimeout(400);
  await shot('fisher-hair');
  await page.keyboard.press('Escape');
  await scene('UpgradeShop');
}
