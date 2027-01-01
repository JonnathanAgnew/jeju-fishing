// Opens the Harbor's sheets, and measures the Harbor as a thumb and an eye would: an open view, targets big enough to hit, nothing on
// top of anything, one way out to sea, and sheets a click outside closes.
const UI_SCALES = 4;
const TAP = 44;
/** How much of the middle must be picture, whatever the UI Scale. */
const OPEN_VIEW = 0.7;

function check(ok, message) { if (!ok) throw new Error(message); }

const OPEN = '.pier-scrim:not([hidden])';
const arrived = (page) => page.waitForFunction((q) => { const s = document.querySelector(q); return s && [s, ...s.querySelectorAll('.pier-sheet')].every((e) => e.getAnimations().every((a) => a.playState === 'finished')); }, OPEN);

/** Open one of the dock's sheets ('Upgrades', 'Locations' or 'Mini-Games'), and a tab of it. Returns the sheet. */
export async function openSheet(page, name, tab) {
  await page.locator('.shop-dock').getByRole('button', { name, exact: true }).click();
  await arrived(page);
  if (tab) await page.getByRole('tab', { name: tab, exact: true }).click();
  return page.locator(`${OPEN} .pier-sheet`);
}
export async function closeSheet(page) {
  await page.locator(`${OPEN} .pier-close`).click();
  await page.waitForFunction((q) => !document.querySelector(q), OPEN);
}
/** Pick tonight's place to cook. */
export async function cookAt(page, name) {
  const sheet = await openSheet(page, 'Locations');
  await sheet.getByRole('button', { name: `Serve tonight at ${name}` }).click();
  await closeSheet(page);
}

/** Share of the middle 80% by 64% of the canvas with no panel on it. Runs in the page. */
function openShare() {
  const c = globalThis.__game.canvas.getBoundingClientRect(), all = [...document.querySelectorAll('#ui-root .glass, #ui-root button:not(.world-spot), #ui-root [role="dialog"], #ui-root .toast')]
    .filter((el) => el.checkVisibility({ opacityProperty: true, visibilityProperty: true })).map((el) => el.getBoundingClientRect());
  let open = 0, seen = 0;
  for (let i = 0; i < 80; i++) for (let j = 0; j < 48; j++) {
    const x = c.left + c.width * (0.1 + (0.8 * (i + 0.5)) / 80), y = c.top + c.height * (0.18 + (0.64 * (j + 0.5)) / 48);
    seen += 1;
    if (!all.some((b) => x >= b.left && x <= b.right && y >= b.top && y <= b.bottom)) open += 1;
  }
  return open / seen;
}

/** Gear from a new game to nearly the last, one with every drink station for sale: each has its longest words and its tallest card somewhere else. */
const SHOPS = [
  { money: 60, boatLevel: 1, rodLevel: 1, grillLevel: 1, hasJuicer: false, truckOwned: false, hasSmoothieStation: false, sushiOwned: false, hasFullBar: false },
  { money: 664, boatLevel: 4, rodLevel: 3, grillLevel: 1, hasJuicer: false, truckOwned: false, hasSmoothieStation: false, sushiOwned: false, hasFullBar: false },
  { money: 9000, boatLevel: 5, rodLevel: 5, grillLevel: 2, hasJuicer: true, truckOwned: true, hasSmoothieStation: false, sushiOwned: false, hasFullBar: false },
  { money: 9000, boatLevel: 4, rodLevel: 3, grillLevel: 2, hasJuicer: false, truckOwned: true, hasSmoothieStation: false, sushiOwned: true, hasFullBar: false },
  { money: 300, boatLevel: 5, rodLevel: 4, grillLevel: 2, hasJuicer: true, truckOwned: true, hasSmoothieStation: true, sushiOwned: true, hasFullBar: false },
];
/** What doesn't fit in the open sheet. Runs in the page. */
function misfits({ q, tap }) {
  const list = document.querySelector(`${q} .pier-list`), out = [];
  if (list.scrollHeight > list.clientHeight + 1) out.push(`its list is ${list.scrollHeight - list.clientHeight}px taller than its room`);
  for (const el of document.querySelectorAll(`${q} .pier-sheet *`)) {
    const s = getComputedStyle(el), words = [...el.childNodes].some((n) => n.nodeType === 3 && n.data.trim());
    if (words && !el.querySelector('.pad-badge') && s.display !== 'inline' && el.scrollWidth > el.clientWidth + 1) out.push(`"${el.textContent}" is cut short`);
    const b = el.getBoundingClientRect();
    if (el.matches('button:not(:disabled)') && Math.min(b.width, b.height) < tap - 0.5) out.push(`"${el.textContent}" is ${Math.round(b.width)}x${Math.round(b.height)}`);
  }
  return out;
}

/** On an open Harbor with nothing on top of it. Leaves the UI Scale and the sheets as they were. */
export async function harborChecks({ page, shot }) {
  const was = await page.evaluate(() => getComputedStyle(document.getElementById('ui-root')).getPropertyValue('--ui-scale'));
  const back = [0.425, 0.85, 1.02, 1.275].indexOf(Number(was));
  check(back >= 0, `The UI Scale is ${was}, which harborChecks() doesn't know. FIX: list the factors of UI_SCALES in src/ui/uiScale.ts here.`);
  // The cat's toys at their fullest: with a leftover fish to toss.
  await page.evaluate(() => { document.querySelector('.cat-fish').hidden = false; });
  for (let i = 0; i < UI_SCALES; i++) {
    await page.evaluate((s) => globalThis.__ui.setScale(s), i);
    await page.waitForTimeout(250);
    const seen = await page.evaluate((tap) => {
      const box = (el) => el.getBoundingClientRect(), name = (el) => el.getAttribute('aria-label') ?? el.textContent;
      const all = [...document.querySelectorAll('.shop-ui button')].filter((el) => el.checkVisibility()), size = (el) => { const b = box(el); return b.width * b.height; };
      const meet = (p, q) => Math.min(p.right, q.right) - Math.max(p.left, q.left) > 1 && Math.min(p.bottom, q.bottom) - Math.max(p.top, q.top) > 1;
      const small = all.filter((el) => Math.min(box(el).width, box(el).height) < tap - 0.5).map((el) => `${name(el)} ${Math.round(box(el).width)}x${Math.round(box(el).height)}`);
      const over = all.flatMap((a, n) => all.slice(n + 1).filter((b) => meet(box(a), box(b))).map((b) => `${name(a)} and ${name(b)}`));
      const frame = box(document.querySelector('.shop-ui')), off = all.filter((el) => box(el).left < frame.left || box(el).right > frame.right || box(el).top < frame.top || box(el).bottom > frame.bottom).map(name);
      const head = document.querySelector('.head-out'), slot = box(document.querySelector('.toast-slot'));
      return {
        small, over, off, dock: [...document.querySelectorAll('.shop-dock button')].map(name), toys: document.querySelectorAll('.cat-bar button:not([hidden])').length,
        bigger: all.filter((el) => el !== head && size(el) * 1.2 > size(head)).map(name), primary: all.filter((el) => el.matches('.g-btn--primary')).length, slot: slot.width,
      };
    }, TAP);
    check(seen.dock.slice(0, 4).join() === 'Upgrades,Locations,Mini-Games,Fish Journal' && seen.dock.length === 5, `The dock holds ${JSON.stringify(seen.dock)}. FIX: four buttons and the way out; anything else belongs in one of its sheets.`);
    check(seen.toys === 5 && !seen.small.length, `Harbor buttons under ${TAP}px at UI Scale step ${i}: ${JSON.stringify(seen.small)} (${seen.toys} on the cat's bar). ROOT CAUSE: a button's size follows its text. FIX: give it min-width and min-height var(--tap).`);
    check(!seen.over.length && !seen.off.length, `Harbor buttons overlap (${JSON.stringify(seen.over)}) or run off the screen (${JSON.stringify(seen.off)}) at UI Scale step ${i}. ROOT CAUSE: a row is wider than the screen. FIX: lower the cap on its type in shopOverlay.css.`);
    check(seen.primary === 1 && !seen.bigger.length, `Head out isn't the one big button at UI Scale step ${i}: ${seen.primary} primary buttons, and ${JSON.stringify(seen.bigger)} come close in size. FIX: only .head-out is primary there.`);
    check(seen.slot >= 200, `The gap for toasts in the Harbor's header is ${Math.round(seen.slot)}px wide at UI Scale step ${i}. ROOT CAUSE: the header's ends take its room. FIX: lower the cap on .shop-head in shopOverlay.css.`);
    const open = await page.evaluate(openShare);
    check(open > OPEN_VIEW, `Only ${Math.round(open * 100)}% of the middle of the Harbor is open at UI Scale step ${i}, and it has to be more than ${OPEN_VIEW * 100}%. ROOT CAUSE: a panel stands on the view. FIX: put it in a sheet behind the dock.`);
    if (i === back) await shot('harbor-open');
  }

  // Every sheet, at every UI Scale: the whole of it on screen without scrolling, and each word inside its button.
  for (let i = 0; i < UI_SCALES; i++) {
    await page.evaluate((s) => globalThis.__ui.setScale(s), i);
    for (const [picture, name, tab] of [['harbor-upgrades', 'Upgrades'], ['harbor-customize', 'Upgrades', 'Customize'], ['harbor-locations', 'Locations'], ['harbor-mini-games', 'Mini-Games']]) {
      await openSheet(page, name, tab);
      const bad = await page.evaluate(misfits, { q: OPEN, tap: TAP });
      check(!bad.length, `The ${tab ?? name} sheet doesn't fit at UI Scale step ${i}: ${bad.join(', ')}. ROOT CAUSE: it holds more than its type size leaves room for, or a button follows its text. FIX: lower the cap on that sheet's font-size in its own css, let the words wrap, or give the button min-height var(--tap).`);
      if (i === back) await shot(picture);
      await closeSheet(page);
    }
    // The widest letters a computer without the web fonts falls back on. Linux has them, GitHub's included.
    const wide = await page.addStyleTag({ content: '#ui-root * { font-family: "DejaVu Sans", sans-serif !important; }' });
    for (const [n, gear] of SHOPS.entries()) {
      const had = await page.evaluate((g) => { const s = globalThis.__state, old = Object.fromEntries(Object.keys(g).map((k) => [k, s[k]])); Object.assign(s, g); return old; }, gear);
      for (const name of ['Upgrades', 'Locations']) {
        await openSheet(page, name);
        const bad = await page.evaluate(misfits, { q: OPEN, tap: TAP });
        check(!bad.length, `The ${name} sheet doesn't fit at UI Scale step ${i} with the gear of SHOPS[${n}]: ${bad.join(', ')}. ROOT CAUSE: it is taller or wordier before everything is bought. FIX: lower the cap on its font-size, or let the words wrap.`);
        await closeSheet(page);
      }
      await page.evaluate((old) => Object.assign(globalThis.__state, old), had);
    }
    await wide.evaluate((el) => el.remove());
  }
  await page.evaluate((s) => { globalThis.__ui.setScale(s); globalThis.__game.scene.getScene('UpgradeShop').ui.refreshCat(); }, back);

  await closesOutside(page);
  await doorsOpen(page, shot);
  await hidesAway(page, shot);
}

const state = (page) => page.evaluate((q) => ({ open: Boolean(document.querySelector(q)), paused: Boolean(document.querySelector('.pause-ui.is-open')), at: document.activeElement.getAttribute('aria-label') }), OPEN);

/** A click outside, Close and Escape each close a sheet; a press that slips off it doesn't. */
async function closesOutside(page) {
  for (const name of ['Upgrades', 'Locations', 'Mini-Games']) {
    for (const way of ['a click outside', 'Close', 'Escape']) {
      const sheet = await openSheet(page, name), b = await sheet.boundingBox(), y = b.y + b.height / 2;
      if (way === 'a click outside') {
        await page.mouse.move(b.x + 8, y); await page.mouse.down(); await page.mouse.move(b.x / 2, y); await page.mouse.up();
        check((await state(page)).open, `A press that began on the ${name} sheet and slipped off it closed it. FIX: harborSheet.ts closes only when the press began outside too.`);
        await page.mouse.click(b.x / 2, y);
      } else if (way === 'Close') await closeSheet(page);
      else await page.keyboard.press('Escape');
      const after = await state(page);
      check(!after.open && !after.paused && after.at === name, `${way} on the ${name} sheet left ${JSON.stringify(after)}. ROOT CAUSE: the sheet doesn't take the controls. FIX: openSheet() in harborSheet.ts, which also gives the focus back.`);
    }
  }
}

/** The boat, the shop's sign and the surfboard rack light up under the mouse and open their sheets. */
async function doorsOpen(page, shot) {
  for (const [id, dialog] of [['boat', 'Upgrades'], ['shop', 'Upgrades'], ['rack', 'Surfboards']]) {
    const at = await page.evaluate((door) => {
      const s = globalThis.__game.scene.getScene('UpgradeShop'), c = globalThis.__game.canvas.getBoundingClientRect(), k = c.width / 480, b = s.doors[door], cat = s.dock.cats.info().hitboxes;
      // Somewhere on it where neither a cat nor the old box stands in front.
      for (let j = 1; j < 10; j++) for (let i = 1; i < 10; i++) {
        const x = b.x + (b.w * i) / 10, y = b.y + (b.h * j) / 10;
        if (!s.dock.boxAt(x, y) && !Object.values(cat).some((r) => x >= r.x - 2 && x <= r.x + r.w + 2 && y >= r.y - 2 && y <= r.y + r.h + 2)) return { x: c.left + x * k, y: c.top + y * k };
      }
      return null;
    }, id);
    check(at, `Nothing of the Harbor's ${id} can be clicked: the cats or the old box cover it.`);
    await page.mouse.move(at.x, at.y);
    await page.waitForFunction(() => document.querySelector('.world-spot.is-lit') && globalThis.__game.canvas.style.cursor === 'pointer', null, { timeout: 3000 })
      .catch(() => { throw new Error(`The Harbor's ${id} doesn't light up or change the cursor under the mouse. FIX: feelAround() in UpgradeShopScene.ts.`); });
    if (id === 'boat') { await page.waitForTimeout(200); await shot('harbor-hover-boat'); }
    await page.mouse.click(at.x, at.y);
    await page.getByRole('dialog', { name: dialog, exact: true }).waitFor({ timeout: 3000 }).catch(() => { throw new Error(`Clicking the Harbor's ${id} didn't open ${dialog}. FIX: watchWorld() in UpgradeShopScene.ts.`); });
    await page.keyboard.press('Escape');
    await page.getByRole('dialog', { name: dialog, exact: true }).waitFor({ state: 'hidden' });
  }
}

/** H leaves the picture alone, and the button, H and Escape bring the rest back. */
async function hidesAway(page, shot) {
  for (const way of ['the button', 'h', 'Escape']) {
    await page.keyboard.press('h');
    await page.waitForFunction(() => getComputedStyle(document.querySelector('.shop-dock')).opacity === '0');
    if (way === 'the button') {
      const open = await page.evaluate(openShare);
      check(open === 1, `With the buttons hidden ${Math.round((1 - open) * 100)}% of the middle is still covered. FIX: hide() in shopOverlay.ts.`);
      await shot('harbor-hidden');
      await page.getByRole('button', { name: 'Show the buttons' }).click();
    } else await page.keyboard.press(way);
    await page.waitForFunction(() => getComputedStyle(document.querySelector('.shop-dock')).opacity === '1');
    check(!(await state(page)).paused, `${way} brought the Harbor's buttons back and paused the game too. FIX: the harbor.view step in controlsData.ts has no pause.`);
  }
}
