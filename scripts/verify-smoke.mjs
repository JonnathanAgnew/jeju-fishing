// Plays the built game headlessly: Title -> Harbor -> Fishing -> Cooler -> Beach Grill, through the real buttons.
// It runs twice at once, on software WebGL and with no WebGL at all; both must land in 2D Lite.
// Any console error, page error or failed request fails the run. Screenshots and report.json go to artifacts/verify/;
// every run overwrites them, and report.json lists the ones that belong to the latest run.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { chromium } from 'playwright';
import { preview } from 'vite';

const OUT = 'artifacts/verify';
const PORT = 4319;
const STEP_TIMEOUT = 30_000;
const SAVE = readFileSync('tests/fixtures/save-v6.json', 'utf8');
const GUEST_WAIT_MINUTES = 5;

const RUNS = [
  { name: 'software-webgl', webgl: true, prefix: '' },
  { name: 'no-webgl', webgl: false, prefix: 'no-webgl-' },
];

function check(ok, message) { if (!ok) throw new Error(message); }

/** Runs before the game's own code: an old save, repeatable dice, and optionally a browser without WebGL. */
function prepare({ save, webgl }) {
  if (!localStorage.getItem('jeju-fishing-save-v1')) localStorage.setItem('jeju-fishing-save-v1', save);
  let seed = 20260;
  Math.random = () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  if (webgl) return;
  const real = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function (kind, ...rest) {
    return /webgl/.test(kind) ? null : real.call(this, kind, ...rest);
  };
}

async function play(browser, url, run) {
  const errors = [];
  const shots = [];
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  await context.addInitScript(prepare, { save: SAVE, webgl: run.webgl });
  // Web fonts are the only thing fetched from outside. Blank them so the run doesn't depend on the network.
  await context.route((u) => u.origin !== new URL(url).origin && u.protocol.startsWith('http'), (r) => r.fulfill({ status: 200, contentType: 'text/css', body: '' }));
  const page = await context.newPage();
  page.setDefaultTimeout(STEP_TIMEOUT);
  let at = 'boot';
  page.on('console', (m) => { if (m.type() === 'error') errors.push(`[${at}] console: ${m.text()}`); });
  page.on('pageerror', (e) => errors.push(`[${at}] page: ${e.stack ?? e.message}`));
  page.on('requestfailed', (r) => errors.push(`[${at}] request failed: ${r.url()}`));
  page.on('response', (r) => { if (r.status() >= 400) errors.push(`[${at}] ${r.status()}: ${r.url()}`); });

  /** Wait until a scene is up and its fade-in is over. */
  const scene = async (key) => {
    at = key;
    await page.waitForFunction((k) => {
      const s = globalThis.__game?.scene.getScene(k);
      return s?.scene.isActive() && !s.cameras.main.fadeEffect.isRunning && s.cameras.main.fadeEffect.alpha === 0;
    }, key);
  };
  const shot = async (name) => {
    const file = `${OUT}/${run.prefix}${name}.png`;
    await page.screenshot({ path: file });
    shots.push(file);
  };
  const click = (name) => page.getByRole('button', { name }).click();

  let failure = null;
  try {
    await page.goto(url);
    await scene('Title');
    await page.waitForTimeout(600);
    await shot('01-title');

    await click(/Continue/);
    await scene('UpgradeShop');
    const saved = await page.evaluate(() => { const s = globalThis.__state; return [s.day, s.money, s.boatLevel, s.rodLevel, s.grillLevel]; });
    check(JSON.stringify(saved) === '[12,664,4,3,1]', `The v6 save came back as [day, money, boat, rod, grill] = ${JSON.stringify(saved)}, expected [12,664,4,3,1].`);
    await page.waitForTimeout(600);
    await shot('02-harbor');

    await page.locator('.head-out').click();
    await scene('Transition');
    await page.keyboard.press('Space');
    await scene('Fishing');
    await page.keyboard.press('Space'); // close the briefing
    await page.waitForFunction(() => globalThis.__game.scene.getScene('Fishing').mode === 'ready');
    await page.keyboard.down('Space');
    await page.waitForFunction(() => globalThis.__game.scene.getScene('Fishing').hookY > 110);
    await shot('03-fishing');
    await page.keyboard.up('Space');
    // Fish nobody ordered, so the day goes straight to the cooler.
    await page.evaluate(() => {
      const s = globalThis.__state;
      const ordered = s.specialOrders.orders.map((o) => o.speciesId);
      s.caught = [];
      ['sardine', 'anchovy', 'croaker', 'jeju-mackerel', 'red-tilefish', 'flying-fish', 'sea-bream', 'yellowtail']
        .filter((id) => !ordered.includes(id)).slice(0, 4).forEach((id) => s.addCatch(id));
    });
    await click('End day early');

    await scene('CoolerSelect');
    await click(/Auto-Pack/);
    await page.waitForFunction(() => { const c = globalThis.__game.scene.getScene('CoolerSelect'); return !c.busy && c.pieces.every((p) => p.at); });
    await page.locator('.cl-leave').click();
    await scene('Transition');
    await page.keyboard.press('Space');

    await scene('Cooking');
    await page.waitForFunction(() => globalThis.__game.scene.getScene('Cooking').seats.every(Boolean));
    // Leave the guests waiting for minutes of game time: nobody may go, and nothing may be lost.
    const waited = await page.evaluate((minutes) => {
      const s = globalThis.__game.scene.getScene('Cooking');
      const seen = () => JSON.stringify([s.seats.map((g) => [g?.name, g?.order, g?.status]), s.queue.length, s.earnings, globalThis.__state.served.length, globalThis.__state.unserved]);
      const before = seen();
      let now = s.time.now;
      for (let i = 0; i < minutes * 60 * 20; i++) s.sys.step(now += 50, 50);
      return { before, after: seen() };
    }, GUEST_WAIT_MINUTES);
    check(waited.before === waited.after, `Guests changed while waiting ${GUEST_WAIT_MINUTES} minutes. Before: ${waited.before} After: ${waited.after}`);

    // Cook the first order exactly as asked and serve it. Well-Blackened has the longest name, so it tests the ticket's width.
    await page.locator('.cook-ticket').first().click();
    const plate = await page.evaluate(() => {
      const s = globalThis.__game.scene.getScene('Cooking');
      const slot = s.grill.slots[0];
      const order = s.seats[slot.seat]?.order;
      if (!order) return { fish: false };
      order.doneness = 'Well-Blackened';
      slot.cook = 72;
      slot.seasoning = order.seasoning;
      slot.topping = order.topping;
      s.grill.temp = 35;
      return { fish: Boolean(slot.fish), lidClosed: s.grill.lidClosed };
    });
    check(plate.fish && !plate.lidClosed, `The first order did not go on the open grill: ${JSON.stringify(plate)}`);
    await page.waitForTimeout(300);
    await shot('04-cooking');
    const cut = await page.evaluate(() => [...document.querySelectorAll('.cook-ticket:not([hidden]) *')]
      .filter((el) => getComputedStyle(el).textOverflow === 'ellipsis' && el.scrollWidth > el.clientWidth).map((el) => el.textContent));
    check(!cut.length, `Order ticket text is cut off: ${JSON.stringify(cut)}. ROOT CAUSE: the line is wider than its ticket. FIX: shorten the text in CookingScene.ticketView().`);
    await page.keyboard.press('Enter');
    await page.waitForFunction(() => globalThis.__state.served.length === 1);
    const served = await page.evaluate(() => globalThis.__state.served[0]);
    check(served.accuracy === 1 && served.payout > 0, `A perfect plate scored ${served.accuracy} and paid $${served.payout}.`);

    const in3d = await page.evaluate(() => '__stage3d' in globalThis);
    check(!in3d, 'The 3D stage started. Without a graphics card the game must stay in 2D Lite.');
  } catch (e) {
    failure = `[${at}] ${e.message}`;
    await shot(`failed-${at}`).catch(() => {});
  }
  await context.close();
  return { run: run.name, passed: !failure && !errors.length, failure, errors, shots };
}

if (!existsSync('dist/index.html')) {
  console.error('✖ No build to test. Run npm run build first (npm run verify does it for you).');
  process.exit(1);
}
mkdirSync(OUT, { recursive: true });

const started = Date.now();
const server = await preview({ preview: { port: PORT, strictPort: false, host: '127.0.0.1' }, logLevel: 'error' });
let browser;
let results;
try {
  browser = await chromium.launch();
  const url = server.resolvedUrls.local[0];
  results = await Promise.all(RUNS.map((run) => play(browser, url, run)));
} catch (e) {
  const missing = /Executable doesn't exist/.test(e.message);
  console.error(missing ? '✖ Playwright has no browser on this computer yet. Run once: npx playwright install chromium' : `✖ ${e.stack}`);
  process.exitCode = 1;
} finally {
  await browser?.close();
  await server.close();
}

if (results) {
  writeFileSync(`${OUT}/report.json`, `${JSON.stringify(results, null, 2)}\n`);
  for (const r of results) {
    console.log(`${r.passed ? '✓' : '✖'} ${r.run}: ${r.errors.length} errors, ${r.shots.length} screenshots`);
    if (r.failure) console.error(`  ${r.failure}`);
    for (const e of r.errors) console.error(`  ${e}`);
  }
  console.log(`Screenshots and report.json are in ${OUT}/ (${((Date.now() - started) / 1000).toFixed(1)} s)`);
  if (results.some((r) => !r.passed)) process.exitCode = 1;
}
