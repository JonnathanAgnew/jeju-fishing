// What the title screen costs to download, and what happens when a player is quicker than the scenes behind it.
import { readFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';

/** The JavaScript in front of the title, Phaser aside, as the network carries it (gzip, kB). */
const BUDGET_KB = 135;

function check(ok, message) { if (!ok) throw new Error(message); }

/** Reads the built index.html: its script and everything that script needs at once. */
export function startupIsSmall(dist = 'dist') {
  const html = readFileSync(`${dist}/index.html`, 'utf8');
  const files = [...html.matchAll(/<(?:script|link)[^>]+(?:src|href)="\.\/(assets\/[^"]+\.js)"/g)].map((m) => ({ name: m[1], code: readFileSync(`${dist}/${m[1]}`) }));
  const engine = files.filter((f) => /\/phaser-/.test(f.name)), own = files.filter((f) => !engine.includes(f));
  check(engine.length === 1 && own.length > 0, `Phaser is not a file of its own in front of the title: ${files.map((f) => f.name)}. ROOT CAUSE: the bundler mixed it with the game's code, so every release downloads it again. FIX: manualChunks in vite.config.ts.`);
  const kb = own.reduce((n, f) => n + gzipSync(f.code, { level: 9 }).length, 0) / 1000;
  check(kb <= BUDGET_KB, `The title downloads ${kb.toFixed(0)} kB of the game's own code, over its budget of ${BUDGET_KB}. ROOT CAUSE: something the title imports pulls in a scene, a painter or a big table. FIX: find it with the closure in tests/sceneLoader.test.ts and load it with the scenes in src/scenes/parts/.`);
  check(!own.some((f) => f.code.includes('THREE.WebGLRenderer')), 'Three.js is downloaded before the title. ROOT CAUSE: a plain import from src/render3d/ that is not a type. FIX: `import type`, or go through backdropModule().');
  return kb;
}

/**
 * A tab on its own fresh profile, since these runs break requests on purpose. `route` answers each of the game's files. The host page stays
 * empty: a second game playing beside this one doubles the time a busy machine needs.
 */
async function visit({ page: host, url, dress }, route, play) {
  const context = await host.context().browser().newContext({ viewport: { width: 1280, height: 720 } });
  try {
    await dress(context);
    await context.route((u) => u.origin !== new URL(url).origin && u.protocol.startsWith('http'), (r) => r.fulfill({ status: 200, contentType: 'text/css', body: '' }));
    await context.route(/\/assets\//, route);
    const page = await context.newPage(), crashes = [], log = [], began = Date.now();
    const note = (line) => log.push(`${((Date.now() - began) / 1000).toFixed(1)} s ${line}`);
    page.on('console', (m) => { if (m.type() === 'warning' && !/GL Driver/.test(m.text())) note(m.text().split('\n')[0].slice(0, 300)); });
    page.on('requestfinished', (q) => { if (/\/(first|rest)-/.test(q.url())) note(`got ${q.url().split('/').pop()}`); });
    page.on('requestfailed', (q) => { if (/\/(first|rest)-/.test(q.url())) note(`lost ${q.url().split('/').pop()}: ${q.failure()?.errorText}`); });
    page.setDefaultTimeout(30_000);
    page.on('pageerror', (e) => crashes.push(e.message));
    const up = (key) => page.waitForFunction((k) => { const s = globalThis.__game?.scene.getScene(k); return s?.sys.isActive() && !s.cameras.main.fadeEffect.isRunning; }, key)
      .catch(async (e) => {
        const now = await page.evaluate(() => ({ scenes: globalThis.__game?.scene.getScenes(true).map((s) => s.scene.key), frames: globalThis.__game?.loop.frame, page: document.visibilityState, words: document.body.innerText.replace(/\s+/g, ' ').slice(-300) }));
        throw new Error(`${key} never came up: ${JSON.stringify(now)}. ${log.join(' | ')}. ${e.message}`);
      });
    await page.goto(url);
    await up('Title');
    check(await page.evaluate(() => !globalThis.__game.scene.getScene('UpgradeShop')), 'The Harbor was here before its download, so this proves nothing.');
    await page.getByRole('button', { name: 'Continue' }).click();
    await play(page, () => up('UpgradeShop'));
    check(!crashes.length, `Errors while scenes were late: ${crashes}`);
  } finally {
    await context.close();
  }
}

/** Continue pressed before the scenes are here, then a download that fails and is tried again. */
export async function lateScenes(t) {
  let release;
  const held = new Promise((ok) => { release = ok; }), asked = [];
  await visit(t, async (r) => {
    if (/\/(first|rest)-.*\.js/.test(r.request().url())) { asked.push(r.request().url()); await held; }
    await r.continue().catch(() => {});
  }, async (page, harbor) => {
    await page.getByText('Getting the next scene ready').waitFor();
    check(asked.length > 0, 'Nothing was downloading while the title was up. ROOT CAUSE: fetchAllScenes() is not called from BootScene.');
    release();
    await harbor();
    check(await page.locator('.scene-wait').count() === 0, 'The waiting line stays on screen at the Harbor.');
    await page.evaluate(() => globalThis.__ready);
  });

  // Everything is lost at first, then the stylesheet again, then the script. Some browsers refuse a script they lost until the page reloads.
  let lose = /\/first-/;
  await visit(t, (r) => (lose?.test(r.request().url()) ? r.abort() : r.continue()), async (page, harbor) => {
    const preloads = await page.locator('link[rel="modulepreload"]').evaluateAll((l) => l.map((el) => el.href).filter((href) => /\/(first|rest)-/.test(href)));
    check(!preloads.length, `A scene's script is preloaded: ${preloads}. ROOT CAUSE: a browser can remember a failed preload and refuse the import after it. FIX: modulePreload in vite.config.ts.`);
    const card = page.getByRole('alertdialog');
    await card.waitFor();
    await page.keyboard.press('Escape');
    lose = /\/first-.*\.css/;
    // The next card can be there within a frame, so tell them apart by a mark.
    await card.evaluate((el) => { el.dataset.old = ''; });
    await card.getByRole('button', { name: 'Try again' }).click();
    await page.locator('[role="alertdialog"]:not([data-old])').waitFor();
    lose = /\/first-.*\.js/;
    page.once('framenavigated', () => { lose = null; });
    await page.evaluate(() => { globalThis.__samePage = true; });
    await card.getByRole('button', { name: 'Try again' }).click();
    await page.waitForFunction(() => !globalThis.__samePage).catch(() => check(false, 'The page did not reload after losing a script. ROOT CAUSE: some browsers never ask for a lost script again. FIX: LostScript in src/ui/dom/sceneWait.ts.'));
    await page.getByRole('button', { name: 'Continue' }).click();
    await harbor();
    check(await page.evaluate(() => [...document.styleSheets].some((s) => /first-/.test(s.href ?? ''))), 'The Harbor opened without its stylesheet.');
  });

  // Only the stylesheet is lost, once: the next try mends it on the same page.
  lose = /\/first-.*\.css/;
  await visit(t, (r) => (lose?.test(r.request().url()) ? r.abort() : r.continue()), async (page, harbor) => {
    const card = page.getByRole('alertdialog');
    await card.waitFor();
    lose = null;
    await page.evaluate(() => { globalThis.__samePage = true; });
    await card.getByRole('button', { name: 'Try again' }).click();
    await harbor();
    check(await page.evaluate(() => globalThis.__samePage && [...document.styleSheets].some((s) => /first-/.test(s.href ?? ''))), 'The Harbor opened without its stylesheet, or only after a reload. ROOT CAUSE: Vite asks for a lost stylesheet only once. FIX: mendStyles() in src/scenes/sceneLoader.ts.');
  });
}
