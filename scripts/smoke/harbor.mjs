// Measures the Harbor as a thumb and an eye would: targets big enough to hit, nothing on top of anything, one way out to sea.
const UI_SCALES = 4;
const TAP = 44;

function check(ok, message) { if (!ok) throw new Error(message); }

/** On an open Harbor with nothing on top of it. Leaves the UI Scale and the sheets as they were. */
export async function harborChecks({ page, shot, click }) {
  const was = await page.evaluate(() => getComputedStyle(document.getElementById('ui-root')).getPropertyValue('--ui-scale'));
  const back = [0.425, 0.85, 1.02, 1.275].indexOf(Number(was));
  check(back >= 0, `The UI Scale is ${was}, which harborChecks() doesn't know. FIX: list the factors of UI_SCALES in src/ui/uiScale.ts here.`);
  // The card at its fullest: with a leftover fish to toss.
  await page.evaluate(() => { document.querySelector('.cat-card__fish').hidden = false; });
  for (let i = 0; i < UI_SCALES; i++) {
    await page.evaluate((s) => globalThis.__ui.setScale(s), i);
    await page.waitForTimeout(250);
    const seen = await page.evaluate((tap) => {
      const box = (el) => el.getBoundingClientRect(), name = (el) => el.getAttribute('aria-label') ?? el.textContent;
      const shown = (selector) => [...document.querySelectorAll(selector)].filter((el) => el.checkVisibility());
      const all = shown('.shop-ui button'), size = (el) => { const b = box(el); return b.width * b.height; };
      const small = shown('.cat-card button, .shop-ui .pause-hud, .shop-nav button, .boardwalk button').filter((el) => Math.min(box(el).width, box(el).height) < tap - 0.5).map((el) => `${name(el)} ${Math.round(box(el).width)}x${Math.round(box(el).height)}`);
      const over = all.flatMap((a, n) => all.slice(n + 1).filter((b) => {
        const p = box(a), q = box(b);
        return Math.min(p.right, q.right) - Math.max(p.left, q.left) > 1 && Math.min(p.bottom, q.bottom) - Math.max(p.top, q.top) > 1;
      }).map((b) => `${name(a)} and ${name(b)}`));
      const bar = shown('.shop-nav button'), head = document.querySelector('.head-out'), slot = box(document.querySelector('.toast-slot'));
      return {
        small, over, cat: shown('.cat-card button').length,
        bigger: bar.filter((el) => el !== head && size(el) * 1.5 > size(head)).map(name), primary: shown('.shop-nav .g-btn--primary, .boardwalk .g-btn--primary').length,
        slot: slot.width, slotEm: slot.width / parseFloat(getComputedStyle(document.getElementById('ui-root')).fontSize), under: bar.filter((el) => box(el).right > slot.left + 1 && box(el).left < slot.right - 1).map(name),
      };
    }, TAP);
    check(seen.cat === 5 && !seen.small.length, `Harbor buttons under ${TAP}px at UI Scale step ${i}: ${JSON.stringify(seen.small)} (${seen.cat} on the cat card). ROOT CAUSE: a button's size follows its text. FIX: give it min-width and min-height var(--tap).`);
    check(!seen.over.length, `Harbor buttons overlap at UI Scale step ${i}: ${JSON.stringify(seen.over)}. ROOT CAUSE: a row is wider than its card. FIX: shrink its text or gaps, never the buttons.`);
    check(seen.primary === 1 && !seen.bigger.length, `Head out isn't the one big button at UI Scale step ${i}: ${seen.primary} primary buttons below the cards, and ${JSON.stringify(seen.bigger)} come close in size. FIX: only .head-out is primary there.`);
    check(!seen.under.length && seen.slotEm >= (i < 2 ? 20 : 0) && seen.slot >= 200, `The toast lane on the Harbor's bottom row is ${Math.round(seen.slot)}px (${seen.slotEm.toFixed(1)}em) wide at UI Scale step ${i}, with ${JSON.stringify(seen.under)} on it. ROOT CAUSE: the row's buttons take its room. FIX: put new ones in the Customize sheet.`);
  }
  await page.evaluate((s) => { globalThis.__ui.setScale(s); globalThis.__game.scene.getScene('UpgradeShop').ui.refreshCat(); }, back);

  for (const name of ['Your Fisher', 'Boat Look', 'Your Cat', 'Surfboards']) check(await page.getByRole('button', { name, exact: true }).count() === 0, `${name} has a button on the Harbor itself. FIX: it belongs in customizeSheet.ts.`);
  await click('Customize');
  for (const name of ['Your Fisher', 'Boat Look', 'Your Cat', 'Surfboards']) await page.getByRole('dialog', { name: 'Customize' }).getByRole('button', { name, exact: true }).waitFor();
  // It pops up from a smaller size, and would be measured halfway.
  await page.waitForFunction(() => document.querySelector('.pier-sheet--customize').getAnimations().every((m) => m.playState === 'finished'));
  const foot = await page.evaluate(() => {
    const sheet = document.querySelector('.pier-sheet--customize').getBoundingClientRect(), close = document.querySelector('.pier-sheet--customize [data-foot="back"]').getBoundingClientRect();
    return { left: (close.left + close.right) / 2 < sheet.left + sheet.width / 4, bottom: close.top > sheet.top + sheet.height * 0.75, height: close.height, inside: close.bottom < sheet.bottom && close.right < sheet.right };
  });
  check(foot.left && foot.bottom && foot.inside && foot.height >= TAP - 0.5, `Close isn't at the bottom left of the Customize sheet: ${JSON.stringify(foot)}. FIX: lay the footer out with sheetFoot().`);
  await shot('harbor-customize');
  await page.keyboard.press('Escape');
  const after = await page.evaluate(() => ({ open: document.querySelector('.pier-sheet--customize').checkVisibility(), paused: Boolean(document.querySelector('.pause-ui.is-open')), at: document.activeElement.textContent }));
  check(!after.open && !after.paused && after.at === 'Customize', `Escape on the Customize sheet left ${JSON.stringify(after)}. ROOT CAUSE: the sheet doesn't take the controls. FIX: openSheet() in harborSheet.ts, which also gives the focus back.`);
}
