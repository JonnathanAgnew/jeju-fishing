// The cat's toys at the Harbor with a real mouse and a pretend pad: their names, the empty jar's offer, and the yarn thrown and
// brought back.
const check = (ok, message) => { if (!ok) throw new Error(message); };
const TOYS = [['.cat-bond', 'Pet'], ['.cat-btn--treat', 'Give treat'], ['.cat-btn--laser', 'LaserV'], ['.cat-yarn', 'Roll yarn']];

const him = (page) => page.evaluate(() => { const s = globalThis.__game.scene.getScene('UpgradeShop'), c = s.catPlay.chase; return { act: c.act, returns: c.returns, yarn: c.yarn && { ...c.yarn }, strip: s.catPlay.spot.strip, floor: s.catPlay.spot.floor }; });
const back = (page, had) => page.waitForFunction((n) => globalThis.__game.scene.getScene('UpgradeShop').catPlay.chase.returns > n, had, { timeout: 12_000 })
  .catch(async () => { throw new Error(`The cat never brought the yarn back: ${JSON.stringify(await him(page))}. FIX: fetch() and carry() in src/systems/CatChase.ts.`); });
/** Wait for one of his acts and take that very frame's picture. */
async function caught(page, shot, act, sec, name) {
  await page.waitForFunction(([a, t]) => { const c = globalThis.__game.scene.getScene('UpgradeShop').catPlay.chase; if (c.act !== a || c.t < t) return false; globalThis.__game.loop.sleep(); return true; }, [act, sec], { polling: 'raf' });
  await shot(name);
  await page.evaluate(() => globalThis.__game.loop.wake());
}
const giveYarn = (page) => page.evaluate(() => { Object.assign(globalThis.__state.catCare, { yarn: true }); globalThis.__game.scene.getScene('UpgradeShop').ui.refreshCat(); });

/** Names under the mouse, and the quick buy. Leaves the jar as it was. */
export async function toysNamed({ page, shot }) {
  // Hungry, or the jar says that he is full.
  const fed = await page.evaluate(() => { const c = globalThis.__state.catCare, was = c.today.food; c.today.food = false; return was; });
  await giveYarn(page);
  for (const [button, words] of TOYS) {
    await page.locator(button).hover();
    const tip = page.locator('.shop-ui .tip:not([hidden])');
    await tip.waitFor({ timeout: 3000 }).catch(() => { throw new Error(`Nothing names ${button} under the mouse. FIX: tipped() in catBar.ts.`); });
    check((await tip.textContent()) === words, `The name over ${button} is "${await tip.textContent()}", expected "${words}".`);
    if (words === 'Roll yarn') await shot('cat-toy-tip');
  }
  const had = await page.evaluate(() => { const s = globalThis.__state, was = { treats: s.catCare.treats, money: s.money }; s.catCare.treats = 0; globalThis.__game.scene.getScene('UpgradeShop').ui.refreshCat(); return was; });
  await page.locator('.cat-btn--treat').click();
  const buy = page.getByRole('dialog', { name: 'Out of treats' }).getByRole('button', { name: 'Buy a treat for $3' });
  await buy.waitFor();
  await page.waitForTimeout(200);
  await shot('cat-treat-offer');
  await buy.click();
  const now = await page.evaluate(() => ({ treats: globalThis.__state.catCare.treats, money: globalThis.__state.money }));
  check(now.treats === 1 && now.money === had.money - 3, `The empty jar's offer left ${JSON.stringify(now)} from ${JSON.stringify(had)}, expected 1 treat for $3.`);
  await page.evaluate((was) => { const s = globalThis.__state; s.catCare.today.food = was.fed; s.catCare.treats = was.treats; s.money = was.money; globalThis.__game.scene.getScene('UpgradeShop').ui.refresh(); }, { ...had, fed });
}

/** A key with the mouse still on the button, a click, a drag and a flick, each brought back; then the ball is put away. */
export async function fetchByMouse({ page, shot }) {
  await giveYarn(page);
  await page.locator('.cat-yarn').click();
  await page.keyboard.press('Space');
  const keyed = await him(page);
  check(keyed.act === 'fetch', `Space with the mouse on the yarn button left ${JSON.stringify(keyed)}. ROOT CAUSE: nothing aims there. FIX: lob() in catPlay.ts has to throw it down the pier.`);
  await back(page, keyed.returns);
  const { strip, floor } = await him(page), at = await page.evaluate(() => { const r = globalThis.__game.canvas.getBoundingClientRect(); return { x: r.x, y: r.y, k: r.width / 480 }; });
  const go = (x, y, steps = 1) => page.mouse.move(at.x + x * at.k, at.y + y * at.k, { steps });
  await go(strip.x0 + 130, floor - 6, 4);
  await page.waitForTimeout(150);
  await shot('yarn-aim');
  let had = (await him(page)).returns;
  await page.mouse.down(); await page.mouse.up();
  const thrown = await him(page);
  check(thrown.yarn?.where === 'loose' && thrown.act === 'fetch', `A click on the pier with the yarn out left ${JSON.stringify(thrown)}. FIX: grabYarn() in UpgradeShopScene.ts has to come before the cats and the doors.`);
  await caught(page, shot, 'fetch', 0.3, 'yarn-throw');
  await caught(page, shot, 'carry', 0.3, 'yarn-carry');
  await back(page, had);
  await caught(page, shot, 'drop', 0.35, 'yarn-drop');
  had += 1;
  // A hand that rests before it lets go only drops the ball, and a busy computer can rest it for us, so the flick has three tries.
  let speed = 0;
  for (let i = 0; i < 3 && speed < 20; i++) {
    await go(strip.x0 + 20, floor - 4);
    await page.mouse.down();
    await go(strip.x0 + 40, floor - 24, 4);
    check((await him(page)).yarn.h > 10, 'The yarn does not follow a drag. FIX: pull() in catPlay.ts.');
    await go(strip.x0 + 70, floor - 34, 3);
    await page.mouse.up();
    speed = (await him(page)).yarn.vx;
    await back(page, had);
    had += 1;
  }
  check(speed >= 20, `Three flicks to the right threw the yarn at ${speed} px a second. FIX: letFly() in catPlay.ts.`);
  // Nothing but letting go over the open view throws it.
  const held = async (what, fix) => {
    const k = await him(page);
    check(k.yarn?.where === 'hand' && k.yarn.h === 0 && k.act !== 'fetch', `${what} left ${JSON.stringify(k)}, expected the yarn back at your feet. FIX: ${fix}`);
  };
  const lift = async () => { await go(strip.x0 + 60, floor - 4); await page.mouse.down(); await go(strip.x0 + 90, floor - 30, 4); check((await him(page)).yarn.h > 10, 'The yarn does not follow a second drag.'); };
  await page.mouse.click(at.x + (strip.x0 + 90) * at.k, at.y + (floor - 6) * at.k, { button: 'right' });
  await held('A right click', 'pressesView() in UpgradeShopScene.ts takes the main button only.');
  await lift();
  await page.keyboard.press('p');
  await page.locator('.pause-ui.is-open').waitFor();
  await go(strip.x0 + 120, floor - 20, 3);
  await page.mouse.up();
  await held('Pausing in the middle of a drag', 'pull() and letFly() in catPlay.ts have to ask live().');
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => !document.querySelector('.pause-ui.is-open'));
  await lift();
  await page.evaluate(() => window.dispatchEvent(new Event('blur')));
  await go(strip.x0 + 120, floor - 20, 3);
  await held('Losing the window in the middle of a drag', 'the blur listener in catPlay.ts.');
  await page.mouse.up();
  await lift();
  await page.evaluate(() => window.dispatchEvent(new PointerEvent('pointermove', { pointerId: 1, buttons: 0, clientX: 600, clientY: 300 })));
  await held('A move with no button down', 'move in catPlay.ts has to end a drag whose release was lost.');
  await page.mouse.up();
  check(await page.evaluate(() => globalThis.__state.catCare.today.play), 'Fetch did not count as today\'s play.');
  await page.keyboard.press('Escape');
  const after = await him(page);
  check(!after.yarn && !await page.evaluate(() => document.querySelector('.pause-ui.is-open')), `Esc with the yarn out left ${JSON.stringify(after)}, or paused the game. FIX: the harbor.yarn step in controlsData.ts.`);
}

/** From the cat: Y takes the yarn out, the right stick aims, A lobs it and B puts it away. */
export async function fetchByPad({ page, press, aim, walkTo }) {
  await giveYarn(page);
  await walkTo('.world-spot[aria-label="Your cat"]');
  await press('Y');
  const out = await him(page);
  check(out.yarn?.where === 'hand', `Y on the cat left ${JSON.stringify(out)}, expected the yarn in hand.`);
  await aim(1);
  await page.waitForTimeout(350);
  await aim(0);
  await press('A');
  check((await him(page)).act === 'fetch', `A did not lob the yarn: ${JSON.stringify(await him(page))}. FIX: 'lob' in UpgradeShopScene.ts.`);
  await back(page, out.returns);
  await press('B');
  check((await him(page)).yarn === null, 'B did not put the yarn away.');
}
