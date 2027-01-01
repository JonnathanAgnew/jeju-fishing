// Toasts never cover anything a player presses or has to read: raised for real in each scene and measured at every UI Scale, in this
// computer's font and in a wide one.
import { ALL_THEN_NORMAL, NORMAL } from './scales.mjs';

const COVERED = 'button, [role="button"], .card__title, .cat-bar, h1, h2, h3, .cook-ticket, .truck-ticket, .sushi-tag, .cook-tray, .truck-tray, .sushi-tray, .fh-toast';
/** The longest of each kind. */
const RAISE = {
  'a new species': { id: 'smoke-fish', title: 'New species: Spanish Mackerel', detail: 'Tier 3 from the Mid-Water', cash: 480 },
  'a closer friend': { id: 'smoke-friend', title: 'Captain Moon: Familiar face', detail: 'A keepsake for your wall. Tips $15 every visit', cash: 0, regular: 'moon' },
  'a trophy': { id: 'smoke-trophy', title: 'Top of the island', detail: 'Pass all four rival restaurants', cash: 0, trophy: { group: 'places', label: 'Trophy won' } },
  'a note': 'Something new hangs on your wall. Press N to read it.',
};
const TOAST = '.toast-lane .toast';

const frames = (page, n = 3) => page.evaluate((k) => new Promise((ok) => { const f = () => (k-- > 0 ? requestAnimationFrame(f) : ok()); f(); }), n);

/** Let go of the scene's clock until the lane is empty. */
async function emptyLane(page, key) {
  await page.evaluate((k) => { Object.assign(globalThis.__game.scene.getScene(k).time, { paused: false, timeScale: 20 }); }, key);
  await page.waitForFunction((sel) => !document.querySelector(sel), TOAST);
  await page.evaluate((k) => { globalThis.__game.scene.getScene(k).time.timeScale = 1; }, key);
}

/** Measure the toast that's up, at every UI Scale and in a wide font. The scene's clock stands still, so it stays up. */
export async function toastClear(page, key, where, picture) {
  await page.locator(TOAST).waitFor();
  await page.evaluate((k) => { globalThis.__game.scene.getScene(k).time.paused = true; }, key);
  const style = await page.addStyleTag({ content: '/* the wide font goes here */' }), bad = [];
  for (const wide of [false, true]) {
    await style.evaluate((tag, on) => { tag.textContent = on ? `#ui-root * { font-family: 'DejaVu Sans', sans-serif !important; }` : ''; }, wide);
    for (const scale of ALL_THEN_NORMAL) {
      await page.evaluate((i) => globalThis.__ui.setScale(i), scale);
      await frames(page);
      bad.push(...await page.evaluate(([toast, covered]) => {
        const [el, ...more] = document.querySelectorAll(toast);
        for (const a of el.getAnimations()) a.finish();
        if (more.length) return ['is one of several at once'];
        if (!el.checkVisibility({ visibilityProperty: true })) return ['found no place to stand'];
        const t = el.getBoundingClientRect(), frame = document.getElementById('ui-root').getBoundingClientRect();
        const cut = el.scrollWidth > el.clientWidth + 1 || t.left < frame.left || t.right > frame.right || t.top < frame.top || t.bottom > frame.bottom ? ['is cut off'] : [];
        const takes = [el, ...el.querySelectorAll('*')].some((n) => getComputedStyle(n).pointerEvents !== 'none') ? ['takes the pointer'] : [];
        const over = [...document.querySelectorAll(covered)].filter((o) => !el.contains(o) && o.checkVisibility({ opacityProperty: true, visibilityProperty: true })).filter((o) => {
          const b = o.getBoundingClientRect();
          return Math.min(t.right, b.right) - Math.max(t.left, b.left) > 1 && Math.min(t.bottom, b.bottom) - Math.max(t.top, b.top) > 1;
        }).map((o) => `covers "${(o.getAttribute('aria-label') ?? o.textContent).replace(/\s+/g, ' ').trim().slice(0, 40)}"`);
        return [...cut, ...takes, ...over];
      }, [TOAST, COVERED]).then((l) => l.map((s) => `${s} at UI Scale step ${scale}${wide ? ' in a wide font' : ''}`)));
    }
  }
  await style.evaluate((tag) => tag.remove());
  await page.evaluate((i) => globalThis.__ui.setScale(i), NORMAL);
  await frames(page);
  if (bad.length) throw new Error(`The toast ${where} ${bad.join(', ')}. ROOT CAUSE: no band of this scene is clear there, or the lane doesn't know that thing is in its way. FIX: LANES and NEVER_COVER in src/config/toastData.ts.`);
  if (picture) await picture();
  await emptyLane(page, key);
}

/** Raise one of each kind on the running scene `key` and measure them. */
export async function toastsClear(page, key) {
  await emptyLane(page, key);
  for (const [name, toast] of Object.entries(RAISE)) {
    await page.evaluate(([k, t]) => { const s = globalThis.__game.scene.getScene(k), say = globalThis.__toasts; if (typeof t === 'string') say.laneNote(s, t); else say.showAwards(s, [t]); }, [key, toast]);
    await toastClear(page, key, `of ${name} in ${key}`);
  }
}

/** Drop the line, let news in on the way down, and see that no part of it comes near the hook, from the surface to the bottom. In a wide font, where news fills its band. */
async function newsClearOfHook(page) {
  const style = await page.addStyleTag({ content: `#ui-root * { font-family: 'DejaVu Sans', sans-serif !important; }` });
  await page.keyboard.down('Space');
  const wrong = [];
  for (const scale of ALL_THEN_NORMAL) {
    wrong.push(...await page.evaluate(([sel, step]) => new Promise((done) => {
      globalThis.__ui.setScale(step);
      const s = globalThis.__game.scene.getScene('Fishing'), c = globalThis.__game.canvas.getBoundingClientRect(), k = c.width / 480, found = new Set(), end = performance.now() + 2500;
      let seen = 0;
      globalThis.__toasts.laneNote(s, 'Sea fog! Far fish fade out. Fog catches sell for 15% more tonight.', 60000);
      const look = () => {
        const el = document.querySelector(sel);
        if (el && !el.classList.contains('is-waiting')) {
          const t = el.getBoundingClientRect(), b = s.hook.getBounds(), up = c.top - s.cameras.main.scrollY * k, near = 3 * k;
          seen += 1;
          if (t.left < c.left + b.right * k + near && t.right > c.left + b.left * k - near && t.top < up + b.bottom * k + near && t.bottom > up + b.top * k - near) found.add(`covers the hook at ${Math.round(s.hook.x)}, ${Math.round(s.hook.y - s.cameras.main.scrollY)} (UI Scale step ${step})`);
        }
        if (performance.now() < end) requestAnimationFrame(look); else done(seen ? [...found] : [`never showed at UI Scale step ${step}`]);
      };
      look();
    }), [TOAST, scale]));
  }
  await page.keyboard.up('Space');
  await style.evaluate((tag) => tag.remove());
  if (wrong.length) throw new Error(`News at sea ${wrong.join(', ')}. ROOT CAUSE: Phaser draws the hook, so the lane can't see it. FIX: keep the Fishing bands in src/config/toastData.ts above the middle of the screen, where the camera holds it.`);
}

/** Nine fish on a festival night, when the dice below set every table three dishes. */
const CATCH = ['spanish-mackerel', 'giant-hairtail', 'black-rockfish', 'jeju-mackerel', 'jeju-mackerel', 'spanish-mackerel', 'black-rockfish', 'spanish-mackerel', 'giant-hairtail'];
/** Go straight to a scene, with `over` on top of the save. */
async function start(page, scene, key, over = {}) {
  await page.evaluate(([k, o, fish]) => {
    const m = globalThis.__game.scene, st = globalThis.__state;
    for (const s of m.getScenes(true)) m.stop(s.scene.key);
    Object.assign(st, o);
    st.caught = [];
    fish.forEach((id) => st.addCatch(id));
    st.cooler = [...st.caught];
    m.start(k);
  }, [key, over, CATCH]);
  await scene(key);
}

/** The Harbor's morning news and its note about older trophies, then every kind of toast at the Harbor, at sea and over three full counters with platters. */
export async function toastsJourney({ page, scene, shot, click, url }) {
  await page.goto(url);
  await scene('Title');
  await click(/Continue/);
  await scene('UpgradeShop');
  await start(page, scene, 'UpgradeShop', { day: 9, unlocksSeenDay: 0, trophyNote: 0 });
  await toastClear(page, 'UpgradeShop', 'of a new pier activity at the Harbor', () => shot('toast-lane'));
  await start(page, scene, 'UpgradeShop', { day: 13, trophyNote: 28 });
  await toastClear(page, 'UpgradeShop', 'of older trophies at the Harbor');
  await toastsClear(page, 'UpgradeShop');

  await start(page, scene, 'Fishing', { day: 13 });
  await page.keyboard.press('Space'); // close the Gazette
  await page.waitForFunction(() => globalThis.__game.scene.getScene('Fishing').mode === 'ready');
  await toastsClear(page, 'Fishing');
  // News comes in while the longest catch is still being called out, held at its widest.
  await page.evaluate(() => {
    const s = globalThis.__game.scene.getScene('Fishing');
    globalThis.__toasts.laneNote(s, 'Sea fog! Far fish fade out. Fog catches sell for 15% more tonight.');
    s.popup('Spanish Mackerel · 12.4 kg  Craving ×2  Fog catch', 'craving');
    for (const a of document.querySelector('.fh-toast').getAnimations()) { a.pause(); a.currentTime = 500; }
  });
  await toastClear(page, 'Fishing', 'of news during a catch');
  await page.evaluate(() => document.querySelector('.fh-toast').remove());
  await newsClearOfHook(page);

  for (const [key, day] of [['Cooking', 12], ['FoodTruck', 12], ['Sushi', 20]]) {
    // 0.4 is under PLATTER.threeChance.
    await page.evaluate(() => { globalThis.__dice = 0.4; });
    await start(page, scene, key, { day, cravings: [1, 2, 3, 4, 5], shrimpStock: 0 });
    if (key === 'FoodTruck') await click(/Quick bake/);
    await page.waitForFunction((k) => { const s = globalThis.__game.scene.getScene(k), seats = s.night?.seats ?? s.seats; return seats.length === 3 && seats.every((g) => g?.platter) && s.serving !== false; }, key);
    await page.evaluate(() => { delete globalThis.__dice; });
    await page.waitForTimeout(400);
    await toastsClear(page, key);
  }
}

/** At sea with a rival out and news on screen: the news stands clear of the rival's boat and label. */
export async function noteClearOfRival(page) {
  await page.locator(TOAST).waitFor();
  const over = await page.evaluate((sel) => {
    const s = globalThis.__game.scene.getScene('Fishing'), c = globalThis.__game.canvas.getBoundingClientRect(), k = c.width / 480, t = document.querySelector(sel).getBoundingClientRect();
    const { tagName, tagScore, boat } = s.rivalView;
    return [['its boat', boat.getBounds()], ['its name', tagName.getBounds()], ['its catch', tagScore.getBounds()]].filter(([, b]) => {
      const left = c.left + b.x * k, top = c.top + (b.y - s.cameras.main.scrollY) * k;
      return t.left < left + b.width * k - 1 && t.right > left + 1 && t.top < top + b.height * k - 1 && t.bottom > top + 1;
    }).map(([name]) => name);
  }, TOAST);
  if (over.length) throw new Error(`News at sea covers the rival: ${over.join(', ')}. ROOT CAUSE: Phaser draws the rival, so the lane can't see it. FIX: keep the Fishing bands in src/config/toastData.ts clear of it.`);
}
