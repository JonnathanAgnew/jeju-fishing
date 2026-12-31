// What scripts/verify-smoke.mjs checks about the Controls guide, the pause button and the questions that come before something is lost.
const UI_SCALES = 4;
const check = (ok, message) => { if (!ok) throw new Error(message); };

/** Run `look` at every UI Scale, then put the player's own scale back. */
async function everyScale(page, look) {
  const was = await page.evaluate(() => Number(localStorage.getItem('jeju-fishing-ui-scale-v3') ?? 1));
  for (let i = 0; i < UI_SCALES; i++) {
    await page.evaluate((s) => globalThis.__ui.setScale(s), i);
    // Two frames for the layout, and one for the observers that follow it.
    await page.evaluate(() => new Promise((done) => { let n = 3; const f = () => (n-- ? requestAnimationFrame(f) : done()); f(); }));
    await look(i);
  }
  await page.evaluate((s) => globalThis.__ui.setScale(s), was);
}

/** Every row of the open guide, on every tab at every UI Scale, for both devices: brought into view, it is whole and on its own. */
export async function guideReadable(page) {
  const open = await page.evaluate(() => [...document.querySelectorAll('.cg-tab')].findIndex((t) => t.getAttribute('aria-pressed') === 'true'));
  const pad = await page.evaluate(() => document.documentElement.classList.contains('pad-mode'));
  await everyScale(page, async (scale) => {
    const bad = await page.evaluate(() => {
      const body = document.querySelector('.cg-body'), foot = document.querySelector('.cg-sheet .g-foot'), problems = [];
      const px = (v) => Math.round(v * 10) / 10;
      const screen = document.getElementById('ui-root').getBoundingClientRect(), sheet = document.querySelector('.cg-sheet').getBoundingClientRect();
      if (sheet.top < screen.top || sheet.bottom > screen.bottom || foot.getBoundingClientRect().bottom > sheet.bottom) problems.push('the sheet or its footer runs off the screen');
      for (const mode of [false, true]) {
        document.documentElement.classList.toggle('pad-mode', mode);
        for (const tab of document.querySelectorAll('.cg-tab')) {
          tab.click();
          const rows = [...document.querySelectorAll('.cg-row')], where = `${tab.textContent}, ${mode ? 'pad' : 'keys'}`;
          if (!rows.length) problems.push(`${where}: no rows`);
          rows.forEach((row, i) => {
            row.scrollIntoView({ block: 'nearest' });
            const r = row.getBoundingClientRect(), b = body.getBoundingClientRect(), f = foot.getBoundingClientRect(), card = row.closest('.cg-step').getBoundingClientRect(), name = `${where}, "${row.firstElementChild.textContent}"`;
            if (r.top < b.top - 0.5 || r.bottom > b.bottom + 0.5) problems.push(`${name} stands ${px(Math.max(b.top - r.top, r.bottom - b.bottom))} px outside the part that scrolls`);
            if (r.bottom > f.top) problems.push(`${name} runs ${px(r.bottom - f.top)} px under the footer`);
            if (r.bottom > card.bottom + 0.5 || r.right > card.right + 0.5) problems.push(`${name} leaves its card`);
            for (const word of row.children) {
              const w = word.getBoundingClientRect();
              if (w.top < r.top - 0.5 || w.bottom > r.bottom + 0.5 || w.left < card.left || w.right > card.right || word.scrollWidth > word.clientWidth + 1) problems.push(`${name} is cut`);
            }
            const words = [...row.children].map((c) => c.getBoundingClientRect());
            if (words[0].right > words[1].left + 0.5) problems.push(`${name} runs into its own keys`);
            const next = rows[i + 1];
            if (next && next.parentElement === row.parentElement && next.getBoundingClientRect().top < r.bottom - 0.5) problems.push(`${name} overlaps the row after it`);
          });
        }
      }
      return problems;
    });
    check(!bad.length, `${bad.length} rows of the Controls guide can't be read at UI Scale step ${scale}: ${bad.slice(0, 4).join('; ')}. ROOT CAUSE: a row can't be scrolled clear of the guide's edges, or its card is too narrow. FIX: .cg-body has to be the only thing that scrolls, between the tabs and the footer, in src/ui/dom/controlsGuide.css.`);
  });
  await page.evaluate(([i, on]) => { document.documentElement.classList.toggle('pad-mode', on); document.querySelectorAll('.cg-tab')[i].click(); }, [open, pad]);
}

/** The keyboard and the pad's right stick both bring the guide's last row up. `stick` pushes the right stick. */
export async function guideScrolls(page, stick) {
  const body = page.locator('.cg-body'), at = () => body.evaluate((b) => ({ top: b.scrollTop, end: b.scrollHeight - b.clientHeight }));
  check((await at()).end > 0, 'The page the guide opened on fits without scrolling, so this proves nothing about scrolling.');
  check(await page.locator('.cg-more').isVisible(), 'The guide has more below and does not say so. FIX: edges() in src/ui/dom/controlsGuide.ts.');
  const reach = async (how, act, stop) => {
    await act();
    await page.waitForFunction(() => { const b = document.querySelector('.cg-body'); return b.scrollTop >= b.scrollHeight - b.clientHeight - 1; }, null, { timeout: 8000 })
      .catch(async () => { throw new Error(`${how} doesn't scroll the Controls guide to its end: ${JSON.stringify(await at())}. ROOT CAUSE: nothing moves .cg-body for it. FIX: 'scroll' in guide.pages, and roll() in src/ui/dom/controlsGuide.ts.`); });
    await stop();
    await page.locator('.cg-more').waitFor({ state: 'hidden', timeout: 2000 }).catch(() => { throw new Error('The guide still says "More below" at its end. ROOT CAUSE: the hint does not follow the scroll. FIX: edges() in src/ui/dom/controlsGuide.ts.'); });
    await body.evaluate((b) => { b.scrollTop = 0; });
  };
  await reach('Page Down', async () => { for (let i = 0; i < 8; i++) await page.keyboard.press('PageDown'); }, () => undefined);
  await reach('The right stick', () => stick(1), () => stick(0));
}

/** The pause button in the scene that is up, measured against a thumb at every UI Scale. */
export async function pauseBigEnough(page) {
  await everyScale(page, async (scale) => {
    const [w, h, tap] = await page.evaluate(() => {
      const b = [...document.querySelectorAll('.pause-hud, .cook-pause')].find((e) => e.checkVisibility()), r = b.getBoundingClientRect(), probe = document.createElement('i');
      probe.style.cssText = 'position:absolute;width:var(--tap)';
      document.getElementById('ui-root').append(probe);
      const want = probe.getBoundingClientRect().width;
      probe.remove();
      return [r.width, r.height, want];
    });
    check(tap > 40 && Math.min(w, h) >= tap - 0.5, `The pause button is ${Math.round(w)}x${Math.round(h)} px at UI Scale step ${scale}, under the ${Math.round(tap)} px a thumb needs. ROOT CAUSE: it is sized in em, which Mini shrinks. FIX: max(…, var(--tap)) in glass.css, or min-width and min-height on the night's top bar.`);
  });
}

const asked = (page) => page.locator('.ask-card');
const answer = (page, corner) => page.locator(`.ask-card [data-foot="${corner}"]`).click();

/** End the day by its button, saying yes to the question that comes first. */
export async function endDayEarly({ page, click }) {
  await click('End day early');
  await answer(page, 'main');
}

/** End day early, asked and turned down: nothing at sea moves while the question is up, and the day goes on after it. */
export async function endDayAsks({ page, click, shot }) {
  const sea = () => page.evaluate(() => { const s = globalThis.__game.scene.getScene('Fishing'); return { mode: s.mode, left: s.sea.left, fish: s.fish.map((f) => f.sprite.x) }; });
  await click('End day early');
  await asked(page).waitFor();
  const before = await sea();
  await page.waitForTimeout(700);
  check(JSON.stringify(await sea()) === JSON.stringify(before), 'The sea moved while the game asked about ending the day. ROOT CAUSE: FishingScene.update() runs under the question. FIX: return early while `asking`.');
  const where = await page.evaluate(() => {
    const card = document.querySelector('.ask-card').getBoundingClientRect(), [back, main] = ['back', 'main'].map((c) => document.querySelector(`.ask-card [data-foot="${c}"]`));
    const mid = (e) => { const r = e.getBoundingClientRect(); return r.left + r.width / 2; };
    return { back: back.textContent, focused: document.activeElement === back, left: mid(back) < card.left + card.width / 2, right: mid(main) > card.left + card.width / 2 };
  });
  check(where.focused && where.left && where.right && /Keep fishing/.test(where.back), `The question before ending the day should have Keep fishing at the bottom left, focused, and End day at the bottom right: ${JSON.stringify(where)}. FIX: src/ui/dom/askFirst.ts.`);
  await shot('ask-end-day');
  await page.keyboard.press('Escape');
  await asked(page).waitFor({ state: 'detached' });
  await page.waitForFunction((was) => { const s = globalThis.__game.scene.getScene('Fishing'); return !s.asking && s.sea.left < was; }, before.left);
}

/** Return to Title in the middle of a day or a night: asked, turned down, and the menu is still there. */
export async function titleAsks({ page, click, shot }, picture) {
  await page.keyboard.press('Escape');
  await click('Return to Title');
  await asked(page).waitFor();
  check(/morning of Day \d+/.test(await asked(page).innerText()), 'The question before the title does not say where Continue picks up. FIX: titleQuestion() in src/systems/LeavingDay.ts.');
  if (picture) {
    // The card fades in over the menu.
    await page.waitForFunction(() => getComputedStyle(document.querySelector('.ask-ui')).opacity === '1');
    await shot(picture);
  }
  await page.keyboard.press('Escape');
  await asked(page).waitFor({ state: 'detached' });
  check(await page.evaluate(() => document.activeElement?.textContent) === 'Return to Title', 'Turning down Return to Title should go back to its button in the pause menu.');
  await click('Resume');
  check(await page.locator('.pause-ui .sheet').count() === 0, 'Resume left the pause menu open.');
}
