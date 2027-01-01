// Plays the built game headlessly through the real buttons: Title -> Harbor -> Fishing (through a forced rain squall and
// sea fog with a rival boat out) -> Cooler -> Beach Grill on a v6 save. On a v8 save it buys the Food Truck and its
// Smoothie Station, bakes a Golden Batch and serves a Po'Boy. On v10 saves it visits the crab pots, the cat customizer
// and the Casting Derby, and checks favorite fish and the grill's order tickets at every UI Scale. On a v11 save it buys the
// Pier Sunset Restaurant and its Full Bar, then looks over the trophy wall, slices, builds and serves a plate with a drink. On a finished v12 save it opens
// the old box, sails, quits partway, sails again, comes home and heads out for the next day. A new game plays the opening scene,
// and buying the truck and the restaurant plays theirs. The truck is sanded, painted and saved by real drags and clicks.
// Sora, one visit from Family, gets their favorite at the truck beside a Trending Fish, and the wall is read there and at the grill.
// On the first festival day it lands a festival fish and serves a platter dish by dish, then checks platter tickets everywhere.
// On a v14 save it feeds the cat, plays with him, rubs his belly, gets a shell in the morning and gives him a fish from the catch.
// A save that has sailed plays a golden day: the Harbor's late light and its three keepsakes, a day with no clock, and a wish granted at night.
// On the first tournament day it wins a volleyball rally by real keys, then the title, and a paid match the day after.
// Photo Mode photographs the Harbor and the Beach Grill, downloads a Polaroid and reads it back, and opens the album.
// A v14 save paints its boat's hull and flag to match its truck.
// With a pretend standard gamepad and nothing else it plays a day, a night and the start of the next day, then checks that no card
// moves at the Harbor or the grill when the prompts change between pad and keys, and opens the Controls guide.
// It raises the longest toast of each kind at the Harbor, at sea and at all three counters, and checks that none covers anything.
// On a v17 save it gets the trophies that save proves in one note, reads the shelf, and wins more on a five-star night.
// Everything runs twice, on software WebGL and with no WebGL at all; both must land in 2D Lite.
// Any console error, page error or failed request fails the run. Screenshots and report.json go to artifacts/verify/;
// every run overwrites them, and report.json lists the ones that belong to the latest run.
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { chromium } from 'playwright';
import { preview } from 'vite';
import { lateScenes, startupIsSmall } from './smoke/startup.mjs';
import { closeSheet, cookAt, harborChecks, openSheet } from './smoke/harbor.mjs';
import { fadesOver, fisherFooter, footersInPlace } from './smoke/footers.mjs';
import { endDayAsks, endDayEarly, guideReadable, guideScrolls, pauseBigEnough, titleAsks } from './smoke/controls.mjs';
import { fetchByMouse, fetchByPad, toysNamed } from './smoke/fetch.mjs';
import { receiptFits } from './smoke/receipt.mjs';
import { FACTORS, UI_SCALES } from './smoke/scales.mjs';
import { saveFileWorks } from './smoke/saves.mjs';
import { noteClearOfRival, toastsJourney } from './smoke/toasts.mjs';

const OUT = 'artifacts/verify';
const PORT = 4319;
/** `npm run smoke -- truck` plays one journey. */
const ONLY = process.argv[2];
const STEP_TIMEOUT = 30_000;
const SAVE = readFileSync('tests/fixtures/save-v6.json', 'utf8');
const SAVE_V8 = readFileSync('tests/fixtures/save-v8.json', 'utf8');
const SAVE_V11 = readFileSync('tests/fixtures/save-v11.json', 'utf8');
const SAVE_V10 = readFileSync('tests/fixtures/save-v10.json', 'utf8');
const SAVE_V14 = JSON.parse(readFileSync('tests/fixtures/save-v14.json', 'utf8'));
const SAVE_V17 = JSON.parse(readFileSync('tests/fixtures/save-v17.json', 'utf8'));
const SAVE_V12 = JSON.parse(readFileSync('tests/fixtures/save-v12.json', 'utf8'));
/** Day 13 has no festival, so four fish are four single guests. */
const SAVE_QUIET_DAY = JSON.stringify({ ...JSON.parse(SAVE_V11), day: 13 });
/** Day 1 with nothing owned, and the same game once everything the box waits for is done. */
const SAVE_DAY1 = JSON.stringify({ version: 12, day: 1, money: 60, boatLevel: 1, rodLevel: 1, rating: 3, resumeAt: 'harbor' });
/** The same game on the morning of the first festival, with the truck picked for tonight. With no shrimp to order, four fish are two platters or one and a single dish, all seated at once. */
const SAVE_FESTIVAL = JSON.stringify({ ...SAVE_V12, day: 12, tonightLocation: 'truck', shrimpStock: 0, bakedBefore: true, resumeAt: 'harbor', journal: { ...SAVE_V12.journal, perfectPlates: 0 } });
/** The morning of the first volleyball tournament. */
const SAVE_VOLLEY = JSON.stringify({ ...JSON.parse(readFileSync('tests/fixtures/save-v18.json', 'utf8')), day: 15, resumeAt: 'harbor' });
/** The first Summer Surf Festival. */
const SURF_DAY = 20;
const SAVE_FINISHED = JSON.stringify({ ...SAVE_V12, boatLevel: 6, rivalsPassed: [0, 1, 2, 3], resumeAt: 'harbor' });
/** Home from the voyage with money for the keepsakes, and Ha-neul's card asking for tonight at the Beach Grill. */
const SAVE_SAILED = JSON.stringify({
  ...SAVE_V12, version: 20, day: 64, money: 12400, boatLevel: 6, rodLevel: 6, rivalsPassed: [0, 1, 2, 3], truckOwned: true, sushiOwned: true, tonightLocation: 'grill', oldBox: 'sailed', resumeAt: 'harbor',
  postcards: { day: 64, wish: 'haneul-grill', granted: false, album: [{ id: 'bora-cat', day: 58 }] },
});
/** Sora is one visit from Family and next in line, everything Sora loves is known, and the Food Truck is freshly painted Coral Red (0xe0503a). */
const TRUCK_PIXELS = 128 * 64;
const SAVE_REGULARS = JSON.stringify({
  ...SAVE_V14, version: 15, cravings: [1, 2], truckOwned: true, tonightLocation: 'truck', bakedBefore: true, resumeAt: 'harbor',
  truckLook: { art: Buffer.alloc(TRUCK_PIXELS * 2, Buffer.from([0x87, 0xe2])).toString('base64'), wear: Buffer.alloc(TRUCK_PIXELS / 8).toString('base64') },
  regulars: { sora: { points: 16, found: ['fish', 'fruit', 'drink'] }, moon: { points: 3, found: [] } }, regularRound: ['sora', 'elder'],
});
/** An ordinary evening at the Beach Grill, with nobody and nothing special due. */
const SAVE_PAD = JSON.stringify({ ...JSON.parse(readFileSync('tests/fixtures/save-v19.json', 'utf8')), day: 13, tonightLocation: 'grill', regularRound: [], resumeAt: 'harbor' });
/** Text cut off with an ellipsis inside the elements `selector` matches (the ticket and everything in it). */
const cutOff = (page, selector) => page.evaluate((sel) => [...document.querySelectorAll(sel)]
  .filter((el) => getComputedStyle(el).textOverflow === 'ellipsis' && el.scrollWidth > el.clientWidth).map((el) => el.textContent), selector);
const GUEST_WAIT_MINUTES = 5;
/** Pages playing at once. More than this starve each other on a 4-core machine, and the game's clock falls behind the timeouts. */
const PAGES = 4;

/** Golden-brown crust, as opposed to raw dough or gray. */
const isBrown = ([r, g, b]) => r > g && g > b && r - b > 70;

/** Order pills on visible tickets that wrap or overflow, and with `equal`, ones that don't share one row and width. */
const badPills = (page, ticket, pill, equal = false) => page.evaluate(([t, p, same]) => [...document.querySelectorAll(`${t}:not([hidden])`)].flatMap((el) => {
  const pills = [...el.querySelectorAll(p)], first = pills[0]?.getBoundingClientRect();
  if (!first) return ['a ticket has no pills'];
  return pills.filter((q) => {
    const b = q.getBoundingClientRect(), lines = new Set([...q.childNodes].flatMap((n) => { const range = document.createRange(); range.selectNodeContents(n); return [...range.getClientRects()].map((c) => Math.round(c.top)); }));
    return q.scrollWidth > q.clientWidth || lines.size > 1 || (same && (Math.abs(b.top - first.top) > 1 || Math.abs(b.width - first.width) > 1.5));
  }).map((q) => q.textContent);
}), [ticket, pill, equal]);

/** The color the game drew at a world point, whichever renderer it runs on. */
const colorAt = (page, x, y, freeze = false) => page.evaluate(([px, py, stop]) => new Promise((done) => {
  globalThis.__game.renderer.snapshotPixel(px * 2, py * 2, (c) => { if (stop) globalThis.__game.loop.sleep(); done([c.red, c.green, c.blue]); });
}), [x, y, freeze]);

/** Move to the next UI Scale through the pause menu, as a player does. */
async function nextUiScale(page) {
  await page.getByRole('button', { name: 'Pause (Esc or P)' }).click();
  await page.getByRole('button', { name: 'UI scale' }).click();
  await page.getByRole('button', { name: 'Resume' }).click();
  await page.waitForTimeout(250);
}

const RUNS = [
  { name: 'software-webgl', webgl: true, prefix: '' },
  { name: 'no-webgl', webgl: false, prefix: 'no-webgl-' },
];

function check(ok, message) { if (!ok) throw new Error(message); }

/** Runs before the game's own code: an old save, repeatable dice, and optionally a browser without WebGL. */
function prepare({ save, webgl }) {
  if (!localStorage.getItem('jeju-fishing-save-v1')) localStorage.setItem('jeju-fishing-save-v1', save);
  let seed = 20260;
  // A journey that needs one exact roll sets __dice while it's made.
  Math.random = () => {
    if (typeof globalThis.__dice === 'number') return globalThis.__dice;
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

/** One browser tab on a fresh profile that starts from `save`. `journey` plays it; errors from anywhere fail it. */
async function play(browser, url, run, save, label, journey) {
  const errors = [];
  const shots = [];
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  const dress = (c) => c.addInitScript(prepare, { save, webgl: run.webgl });
  await dress(context);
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
    // Journeys start scenes by hand; lateScenes() plays the title without this wait.
    if (key === 'Title') await page.evaluate(() => globalThis.__ready);
  };
  const shot = async (name) => {
    const file = `${OUT}/${run.prefix}${name}.png`;
    await page.screenshot({ path: file });
    shots.push(file);
  };
  const click = (name) => page.getByRole('button', { name }).click();

  let failure = null;
  try {
    await journey({ page, scene, shot, click, url, dress });
    const in3d = await page.evaluate(() => '__stage3d' in globalThis);
    check(!in3d, 'The 3D stage started. Without a graphics card the game must stay in 2D Lite.');
  } catch (e) {
    failure = `[${at}] ${e.message}`;
    await shot(`failed-${label}-${at}`).catch(() => {});
  }
  await context.close();
  return { run: `${run.name} ${label}`, passed: !failure && !errors.length, failure, errors, shots };
}

/** The cat is painted beside tonight's station: his spot looks different without the scene's drawn layers. */
async function findCat(page, key) {
  const seen = await page.evaluate(async (k) => {
    const s = globalThis.__game.scene.getScene(k), b = s.catPlay.box(), layer = s.cat.g;
    const grab = () => new Promise((done) => { globalThis.__game.renderer.snapshotArea(b.x * 2, b.y * 2, b.w * 2, b.h * 2, (img) => done(img.src)); });
    s.scene.pause();
    const shown = await grab();
    layer.setVisible(false);
    const bare = await grab();
    layer.setVisible(true);
    s.scene.resume();
    return { box: b, act: s.catPlay.chase.act, drawn: shown !== bare };
  }, key);
  await page.waitForFunction((k) => globalThis.__game.scene.isActive(k), key);
  check(seen.drawn, `The cat isn't drawn beside the station in ${key}: ${JSON.stringify(seen)}. ROOT CAUSE: NightCat leaves him to a 3D set that isn't there. FIX: call set3d() only from the scene's on3d callback.`);
}

const EVERYDAY_FISH = ['sardine', 'anchovy', 'croaker', 'jeju-mackerel', 'red-tilefish', 'flying-fish', 'sea-bream', 'yellowtail'];
/** Pack `count` fish nobody ordered and end the day, so it goes straight to the cooler. */
async function endDayWithFish({ page, click }, species = EVERYDAY_FISH, count = 4) {
  await page.evaluate(([ids, n]) => {
    const s = globalThis.__state;
    const ordered = s.specialOrders.orders.map((o) => o.speciesId);
    s.caught = [];
    ids.filter((id) => !ordered.includes(id)).slice(0, n).forEach((id) => s.addCatch(id));
  }, [species, count]);
  await endDayEarly({ page, click });
}

/**
 * Spec 02: with Udo Peanut Fish Shack's boat out and a forced rain squall, then sea fog. A fight that starts meanwhile
 * is landed for you, so the day carries on. Ends with the hook up and nothing on the line.
 */
async function weatherAndRival({ page, shot }) {
  const atSurface = () => page.waitForFunction(() => {
    const s = globalThis.__game.scene.getScene('Fishing');
    if (s.mode === 'fighting' && s.minigame) s.minigame.result = 'caught';
    return s.mode === 'ready' && s.cameras.main.scrollY < 1;
  });
  await atSurface();
  const out = await page.evaluate(() => { const s = globalThis.__game.scene.getScene('Fishing'); return Boolean(s.rival && s.rivalView); });
  check(out, 'No rival boat came out on a forced race day. ROOT CAUSE: FishingScene.init() ignored window.__rival. FIX: read it before the day starts.');
  // Point the rival at a surface fish swimming in view, so the picture shows its line and marker.
  await page.evaluate(() => {
    const s = globalThis.__game.scene.getScene('Fishing');
    const f = s.fish.find((o) => o.tier === 1 && !o.hooked);
    f.sprite.x = 300;
    f.baseY = 200;
    s.rival.target = f.id;
  });
  await page.waitForTimeout(1500);
  const rival = await page.evaluate(() => { const s = globalThis.__game.scene.getScene('Fishing'); return { target: s.rival.target, name: s.rival.def.name }; });
  check(rival.target !== null, `The rival dropped its target before the picture: ${JSON.stringify(rival)}`);
  await shot('rival-boat');

  const weather = async (id, name, picture) => {
    await page.evaluate((w) => { globalThis.__weather = w; }, id);
    await page.waitForFunction((w) => {
      const s = globalThis.__game.scene.getScene('Fishing');
      if (s.mode === 'fighting' && s.minigame) s.minigame.result = 'caught';
      return s.weather.phase === 'active' && s.weather.def.id === w && s.skyK > 0.9;
    }, id);
    await atSurface();
    const pill = await page.locator('.fh-weather').innerText();
    check(pill.includes(name) && /\d+s left/.test(pill), `The weather pill reads "${pill}", expected "${name}" with its time left.`);
    if (id === 'squall') await noteClearOfRival(page);
    await shot(picture);
  };
  await weather('squall', 'Rain squall', 'weather-squall');
  // Bring one surface fish up close to the hook, so the fog picture shows near fish clear and far ones faint.
  await page.evaluate(() => {
    const s = globalThis.__game.scene.getScene('Fishing');
    const f = s.fish.find((o) => o.tier === 1 && !o.hooked && o.id !== s.rival?.target);
    f.sprite.x = s.hookX + 24;
    f.baseY = s.hookY + 66;
    f.speed = 0;
  });
  await weather('fog', 'Sea fog', 'weather-fog');
  const fog = await page.evaluate(() => {
    const s = globalThis.__game.scene.getScene('Fishing');
    const away = (f) => Math.hypot(f.sprite.x - s.hookX, f.sprite.y - s.hookY);
    const free = s.fish.filter((f) => !f.hooked);
    const far = free.filter((f) => away(f) > 120), near = free.filter((f) => away(f) < 80);
    return { far: far.length, faint: far.every((f) => f.sprite.alpha < 0.3), near: near.length, clear: near.every((f) => f.sprite.alpha === 1) };
  });
  check(fog.far > 0 && fog.faint, `Sea fog left far fish showing: ${JSON.stringify(fog)}. ROOT CAUSE: FishingScene.updateFish() ignores the fog radius. FIX: fade fish past effects.fogRadius.`);
  check(fog.near > 0 && fog.clear, `Sea fog hid the fish near the hook: ${JSON.stringify(fog)}. ROOT CAUSE: the fog fades fish inside its radius. FIX: fade only fish past effects.fogRadius in FishingScene.updateFish().`);
  await page.evaluate(() => { globalThis.__weather = undefined; });
}

/** v6 save: Harbor, a day at sea with weather and a rival, the cooler and one perfect plate at the Beach Grill. */
async function grillJourney({ page, scene, shot, click, url }) {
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
  await openSheet(page, 'Upgrades');
  const previews = await page.evaluate(() => [...document.querySelectorAll('.shop-ui .pv-img')].map((i) => Math.round(i.getBoundingClientRect().width)));
  check(previews.length === 3 && new Set(previews).size === 1 && previews[0] % 100 === 0, `The boat, rod and grill pictures are ${JSON.stringify(previews)} px wide, not one whole multiple of their 100 art pixels. FIX: --px in gearSheet.css.`);
  await shot('02-upgrades');
  await closeSheet(page);

  await page.evaluate(() => { globalThis.__rival = 0; });
  await page.locator('.head-out').click();
  await scene('Transition');
  await page.keyboard.press('Space');
  await scene('Fishing');
  await page.keyboard.press('Space'); // close the Gazette
  await page.waitForFunction(() => globalThis.__game.scene.getScene('Fishing').mode === 'ready');
  await page.keyboard.down('Space');
  await page.waitForFunction(() => globalThis.__game.scene.getScene('Fishing').hookY > 110);
  await shot('03-fishing');
  await page.keyboard.up('Space');
  await weatherAndRival({ page, shot });
  await pauseBigEnough(page);
  await titleAsks({ page, click, shot }, 'ask-title');
  await endDayAsks({ page, click, shot });
  await endDayWithFish({ page, click }, [...EVERYDAY_FISH, 'spanish-mackerel', 'black-rockfish'], 7); // Day 12 is a festival: seven fish always fill all three seats

  await scene('CoolerSelect');
  await click(/Auto-Pack/);
  await page.waitForFunction(() => { const c = globalThis.__game.scene.getScene('CoolerSelect'); return !c.busy && c.pieces.every((p) => p.at); });
  await page.locator('.cl-leave').click();
  await scene('Transition');
  await page.keyboard.press('Space');

  await scene('Cooking');
  await page.waitForFunction(() => globalThis.__game.scene.getScene('Cooking').seats.every(Boolean));
  await pauseBigEnough(page);
  await titleAsks({ page, click, shot });
  // Leave the guests waiting for minutes of game time: nobody may go, and nothing may be lost.
  const waited = await page.evaluate((minutes) => {
    const s = globalThis.__game.scene.getScene('Cooking');
    const seen = () => JSON.stringify([s.seats.map((g) => [g?.name, g?.order, g?.platter?.dishes]), s.queue.length, s.earnings, globalThis.__state.served.length, globalThis.__state.unserved]);
    const before = seen();
    let now = s.time.now;
    for (let i = 0; i < minutes * 60 * 20; i++) s.sys.step(now += 50, 50);
    return { before, after: seen() };
  }, GUEST_WAIT_MINUTES);
  check(waited.before === waited.after, `Guests changed while waiting ${GUEST_WAIT_MINUTES} minutes. Before: ${waited.before} After: ${waited.after}`);

  // Cook a platter's first dish exactly as asked and serve it. Well-Blackened has the longest name, so it tests the ticket's width.
  await page.locator('.cook-ticket:has(.platter)').first().click({ position: { x: 20, y: 40 } });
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
  check(served.targetDoneness === 'Well-Blackened', `A platter dish ordered Well-Blackened was recorded as ordered ${served.targetDoneness}. ROOT CAUSE: CookingScene.serve() read the order after plateDish() moved the guest on. FIX: read it before.`);
}

/** Stop the game with a story scene `sec` into itself, take its picture and carry on. */
async function storyShot({ page, shot }, name, sec) {
  await page.waitForFunction((at) => {
    const s = globalThis.__game.scene.getScene('Cutscene');
    if (!s.scene.isActive() || s.player.clock < at) return false;
    globalThis.__game.loop.sleep();
    return true;
  }, sec, { polling: 'raf' });
  await page.waitForTimeout(100);
  await shot(name);
  await page.evaluate(() => globalThis.__game.loop.wake());
}

/** In the paint studio: sand the truck, paint its lower half, add two decals and save, all by hand. */
async function paintTruck({ page, scene, click }) {
  const button = (name) => page.getByRole('button', { name, exact: true });
  await scene('TruckStudio');
  const at = await page.evaluate(() => { const r = globalThis.__game.canvas.getBoundingClientRect(); return { x: r.x, y: r.y, k: r.width / 480 }; });
  const go = (x, y, steps = 1) => page.mouse.move(at.x + x * at.k, at.y + y * at.k, { steps });
  const drag = async (y, x0 = 44, x1 = 436) => { await go(x0, y); await page.mouse.down(); await go(x1, y, 10); await page.waitForTimeout(60); await page.mouse.up(); };
  const layer = () => page.evaluate(() => { const l = globalThis.__game.scene.getScene('TruckStudio').truck.layer; return { worn: l.worn, painted: l.painted }; });
  check((await layer()).worn && await button('Sanding block').getAttribute('aria-pressed') === 'true', 'A rusty truck should open the studio with the sanding block in hand.');
  for (let y = 38; y <= 178; y += 14) await drag(y);
  await page.waitForTimeout(500); // the last stroke is laid on the next frame
  check(!(await layer()).worn, 'Sanding across the whole truck left rust on it. ROOT CAUSE: a stroke skips pixels, or worn pixels sit where the hand can\'t reach. FIX: PaintLayer strokes, or REACH in TruckStudioScene.ts.');
  await button('Tea green').click();
  for (const y of [137, 150, 163]) await drag(y);
  for (const [decal, paint, x, y] of [['Shrimp', 'Coral', 306, 116], ['Tangerine', 'Tangerine', 162, 146]]) {
    await page.getByRole('group', { name: 'Decals' }).getByRole('button', { name: decal, exact: true }).click();
    await page.getByRole('group', { name: 'Color' }).getByRole('button', { name: paint, exact: true }).click();
    const was = await page.evaluate(() => [...globalThis.__game.scene.getScene('TruckStudio').truck.picture.colors].join());
    await go(x, y);
    await page.mouse.down();
    await page.waitForFunction((old) => [...globalThis.__game.scene.getScene('TruckStudio').truck.picture.colors].join() !== old, was, { timeout: 5000 })
      .catch(() => { throw new Error(`The ${decal} decal left no mark where it was pressed.`); });
    await page.mouse.up();
  }
  await go(240, 20);
  await footersInPlace(page, 'the truck studio');
  await click('Save look');
  const kept = await page.evaluate(() => ({ look: globalThis.__state.truckLook, saved: JSON.parse(localStorage.getItem('jeju-fishing-save-v1')).truckLook }));
  check(kept.look && JSON.stringify(kept.look) === JSON.stringify(kept.saved), 'Save look did not put the truck\'s paint in the save.');
}

/** New Game with a save in place: the opening scene, skipped, then the new fisher and the first morning. */
async function storyJourney({ page, scene, shot, click, url }) {
  // The handwriting arrives only once the letter is already up, as it does on a slow connection.
  const pen = readFileSync(`dist/assets/${readdirSync('dist/assets').find((f) => /\.woff2$/.test(f))}`).toString('base64');
  let arrive;
  const late = new Promise((ok) => { arrive = ok; });
  await page.route(/family=Gaegu/, async (r) => { await late; await r.fulfill({ status: 200, contentType: 'text/css', body: `@font-face{font-family:Gaegu;font-weight:700;src:url(data:font/woff2;base64,${pen}) format("woff2")}` }); });
  await page.goto(url);
  await scene('Title');
  await click('New Game');
  await page.waitForFunction(() => { const s = globalThis.__game.scene.getScene('Cutscene'); if (!s.scene.isActive() || s.player.clock < 3.6) return false; globalThis.__game.loop.sleep(); return true; }, null, { polling: 'raf' });
  const letter = () => page.evaluate(() => globalThis.__game.textures.get('story-intro-page').getSourceImage().toDataURL());
  const plain = await letter();
  arrive();
  await page.waitForFunction(() => [...document.fonts].some((f) => /Gaegu/.test(f.family) && f.status === 'loaded'));
  await page.evaluate(() => globalThis.__game.loop.wake());
  await page.waitForFunction((was) => globalThis.__game.textures.get('story-intro-page').getSourceImage().toDataURL() !== was, plain, { timeout: 5000 })
    .catch(() => { throw new Error("The letter stayed in the stand-in font after its handwriting arrived. ROOT CAUSE: it is painted once, on a canvas, and a late font doesn't repaint it. FIX: CutsceneScene must call repaint() from onPenFont()."); });
  await storyShot({ page, shot }, 'story-letter', 4.6);
  await storyShot({ page, shot }, 'story-stick', 10.6);
  await click('Skip');
  await scene('AvatarCustomize');
  // Quitting here comes back to the new fisher, without the scene again.
  await page.reload();
  await scene('Title');
  await click(/^Continue/);
  await scene('AvatarCustomize');
  await page.keyboard.press('Enter');
  await scene('Transition');
  await page.keyboard.press('Space');
  await scene('Fishing');
  const run = await page.evaluate(() => { const s = globalThis.__state; return [s.day, s.scenesSeen, s.truckOwned]; });
  check(JSON.stringify(run) === '[1,["intro"],false]', `A new game started as [day, scenes seen, truck] = ${JSON.stringify(run)}, expected [1,["intro"],false].`);
}

/** v8 save: buy the truck, watch it arrive, paint it, add the Smoothie Station and serve one perfect Po'Boy. */
async function truckJourney({ page, scene, shot, click, url }) {
  const exact = (name) => page.getByRole('button', { name, exact: true }).click();
  await page.goto(url);
  await scene('Title');
  await click(/Continue/);
  await scene('UpgradeShop');
  const before = await page.evaluate(() => { const s = globalThis.__state; return [s.day, s.money, s.truckOwned, s.tonightLocation, s.shrimpStock]; });
  check(JSON.stringify(before) === '[14,1912,false,"grill",6]', `The v8 save came back as [day, money, truck, tonight, shrimp] = ${JSON.stringify(before)}, expected [14,1912,false,"grill",6].`);
  // The old save can't afford both the truck and the station.
  await page.evaluate(() => { globalThis.__state.money = 2212; });
  await (await openSheet(page, 'Locations')).getByRole('button', { name: /^Buy Food Truck/ }).click();
  await storyShot({ page, shot }, 'story-listing', 5.4);
  await scene('TruckStudio'); // nobody pressed Skip: it plays to its end
  await page.waitForTimeout(400);
  await shot('truck-studio-before');
  await paintTruck({ page, scene, click });
  await page.waitForTimeout(400);
  await shot('truck-studio-after');
  await exact('Back to harbor');
  await scene('UpgradeShop');
  await (await openSheet(page, 'Upgrades')).getByRole('button', { name: /^Buy Smoothie Station/ }).click();
  await closeSheet(page);
  await openSheet(page, 'Locations');
  const bought = await page.evaluate(() => { const s = globalThis.__state; return [s.money, s.truckOwned, s.hasSmoothieStation, s.nightScene]; });
  check(JSON.stringify(bought) === '[162,true,true,"FoodTruck"]', `After buying, [money, truck, station, tonight's scene] = ${JSON.stringify(bought)}, expected [162,true,true,"FoodTruck"].`);
  const picked = await page.getByRole('button', { name: 'Serve tonight at Food Truck' }).getAttribute('aria-pressed');
  check(picked === 'true', `The Food Truck is not shown as tonight's pick (aria-pressed=${picked}).`);
  await page.waitForTimeout(300);
  await shot('truck-harbor');
  await closeSheet(page);

  await page.locator('.head-out').click();
  await scene('Transition');
  await page.keyboard.press('Space');
  await scene('Fishing');
  await page.keyboard.press('Space'); // close the Gazette
  await page.waitForFunction(() => globalThis.__game.scene.getScene('Fishing').mode === 'ready');
  await endDayWithFish({ page, click });
  await scene('CoolerSelect');
  await click(/Auto-Pack/);
  await page.waitForFunction(() => { const c = globalThis.__game.scene.getScene('CoolerSelect'); return !c.busy && c.pieces.every((p) => p.at); });
  await page.locator('.cl-leave').click();
  await scene('Transition');
  await page.keyboard.press('Space');

  await scene('FoodTruck');
  check(await page.locator('.bake-quick').count() === 0, 'Quick bake is offered on the first truck night. ROOT CAUSE: the button ignores quickBakeOffered(). FIX: show it only when that is true.');
  // Leave the guests waiting for minutes of game time, before the bake and after it: nobody may go, and nothing may be lost.
  const waitForMinutes = async (when) => {
    const waited = await page.evaluate((minutes) => {
      const s = globalThis.__game.scene.getScene('FoodTruck');
      const seen = () => JSON.stringify([s.night.seats, s.night.queue.length, s.night.boards, s.night.bake.step, s.night.bake.score, globalThis.__state.served.length]);
      const was = seen();
      let now = s.time.now;
      for (let i = 0; i < minutes * 60 * 20; i++) s.sys.step(now += 50, 50);
      return { was, now: seen() };
    }, GUEST_WAIT_MINUTES);
    check(waited.was === waited.now, `Truck guests changed while waiting ${GUEST_WAIT_MINUTES} minutes ${when}. Before: ${waited.was} After: ${waited.now}`);
  };
  await waitForMinutes('for the bake');
  await bakeGoldenBatch({ page, shot });
  await page.waitForFunction(() => { const s = globalThis.__game.scene.getScene('FoodTruck'); return s.serving && s.night.seats.every(Boolean); });
  await waitForMinutes('to order');
  await findCat(page, 'FoodTruck');

  // The first guest asks for the longest sauce and garnish names, so the ticket's width gets tested.
  const order = await page.evaluate(() => {
    const o = globalThis.__game.scene.getScene('FoodTruck').night.seats[0].order;
    o.sauce = 'Gochujang Mayo';
    o.garnish = 'None';
    return o;
  });
  await page.locator('.truck-ticket.seat-0').click();
  for (let i = 0; i < UI_SCALES; i++) {
    const cut = [...await cutOff(page, '.truck-ticket:not([hidden]) *'), ...await badPills(page, '.truck-ticket', '.truck-ticket__add')];
    check(!cut.length, `Truck ticket text is cut off at UI Scale step ${i}: ${JSON.stringify(cut)}. ROOT CAUSE: the line is wider than its ticket. FIX: shorten the ticket's text or widen the ticket in truckOverlay.`);
    await nextUiScale(page);
  }
  await exact('Add filling');
  await exact(order.sauce);
  await exact(order.garnish);

  await exact('Smoothie');
  await exact('Mango');
  await exact('Pineapple');
  const blend = page.getByRole('button', { name: 'Blend', exact: true });
  await blend.hover();
  await page.mouse.down();
  // Let go on the line. The blender fills by frame time, so wait for the level rather than a fixed hold.
  await page.waitForFunction(() => globalThis.__game.scene.getScene('FoodTruck').blender.level >= 0.74);
  await page.mouse.up();
  await page.waitForFunction(() => { const j = globalThis.__game.scene.getScene('FoodTruck').jug; return j && j.pressed > 0 && j.mix; });
  await exact('Done');
  await page.waitForTimeout(400);
  await shot('truck-service');
  // The type stops shrinking in a small window while the seats keep moving closer.
  await page.setViewportSize({ width: 640, height: 360 });
  for (let i = 0; i < UI_SCALES; i++) {
    await nextUiScale(page);
    const over = await page.evaluate(() => {
      const all = [...document.querySelectorAll('.truck-ticket')], hidden = all.map((t) => t.hidden);
      for (const t of all) t.hidden = false;
      const b = all.map((t) => t.getBoundingClientRect()).sort((x, y) => x.left - y.left);
      all.forEach((t, j) => { t.hidden = hidden[j]; });
      return { seats: b.length, px: Math.max(...b.slice(1).map((r, j) => Math.round(b[j].right - r.left))) };
    });
    check(over.seats === 3 && over.px <= 0, `Food Truck tickets overlap by ${over.px} px in a 640x360 window at UI Scale step ${i}. ROOT CAUSE: the ticket is wider than the space between two seats. FIX: cap .truck-ticket's width by var(--k) in truckOverlay.css.`);
  }
  await page.setViewportSize({ width: 1280, height: 720 });
  const roll = await colorAt(page, 24, 158);
  check(isBrown(roll), `A Golden Batch roll is drawn in rgb(${roll}), not golden brown. ROOT CAUSE: it is colored with a tint, which Phaser ignores without WebGL. FIX: use dyed() from src/ui/dye.ts.`);

  await exact('Serve');
  await page.waitForFunction(() => globalThis.__state.served.length === 1);
  const served = await page.evaluate(() => globalThis.__state.served[0]);
  check(served.accuracy === 1 && served.payout > 0, `A perfect Po'Boy scored ${served.accuracy} and paid $${served.payout}.`);
  const bread = await page.evaluate(() => globalThis.__state.ledger.breadTips);
  check(bread.count === 1 && bread.tipEarned === 8, `A perfect Po'Boy on a Golden Batch roll earned ${JSON.stringify(bread)} in fresh-bread tips, expected one of $8.`);
}

/** Bake by real presses of Space, timed off the marker and the crust on screen. */
async function bakeGoldenBatch({ page, shot }) {
  const bake = (fn, arg) => page.waitForFunction(fn, arg, { polling: 'raf' });
  const press = () => page.keyboard.press('Space');
  const still = async (name) => {
    await page.evaluate(() => globalThis.__game.loop.sleep());
    await shot(name);
    await page.evaluate(() => globalThis.__game.loop.wake());
  };
  for (const [step, done, picture, name] of [['knead', 'folds', 2, 'truck-knead'], ['score', 'cuts', 1, 'truck-score']]) {
    await bake((s) => globalThis.__game.scene.getScene('FoodTruck').night.bake.step === s, step);
    await press();
    await bake(() => globalThis.__game.scene.getScene('FoodTruck').night.bake.running);
    for (;;) {
      await page.evaluate(() => { globalThis.__lastMarker = 0; });
      await bake(() => {
        const b = globalThis.__game.scene.getScene('FoodTruck').night.bake, last = globalThis.__lastMarker;
        globalThis.__lastMarker = b.marker;
        return !b.running || (b.marker > last && b.marker > b.mark - 0.05 && b.marker < b.mark + 0.03);
      });
      const now = await page.evaluate(() => { const b = globalThis.__game.scene.getScene('FoodTruck').night.bake; return { step: b.step, folds: b.folds.length, cuts: b.cuts.length }; });
      if (now.step !== step) break;
      if (now[done] === picture && !(await page.evaluate((n) => globalThis.__shotOf === n, step))) {
        await page.evaluate((n) => { globalThis.__shotOf = n; }, step);
        await still(name);
        continue; // the picture took time: wait for the marker to come round again
      }
      await press();
    }
  }
  await page.keyboard.down('Space');
  await bake(() => globalThis.__game.scene.getScene('FoodTruck').night.bake.step === 'bake');
  await page.keyboard.up('Space');
  await press();
  // Freeze on the first golden frame, with the color of a loaf in it: the band only lasts 0.7 s.
  await bake(() => globalThis.__game.scene.getScene('FoodTruck').night.bake.crust >= 63);
  const loaf = await colorAt(page, 40, 200, true);
  await still('truck-bake');
  await press();
  await page.waitForFunction(() => globalThis.__state.batchTonight);
  const batch = await page.evaluate(() => { const b = globalThis.__game.scene.getScene('FoodTruck').night.bake; return { score: b.score, folds: b.folds, cuts: b.cuts, pulls: b.pulls, tonight: globalThis.__state.batchTonight }; });
  check(isBrown(loaf), `A loaf in the golden band is drawn in rgb(${loaf}), not golden brown. ROOT CAUSE: it is colored with a tint, which Phaser ignores without WebGL. FIX: use dyed() from src/ui/dye.ts.`);
  check(batch.score >= 4.5 && batch.tonight === 'golden', `Pressing on every mark did not bake a Golden Batch: ${JSON.stringify(batch)}`);
}

/** v10 save: the pots' price, the cat's faces and a derby round. */
async function pierJourney({ page, scene, shot, click, url }) {
  const exact = (name) => page.getByRole('button', { name, exact: true }).click();
  await page.goto(url);
  await scene('Title');
  await page.evaluate(() => { globalThis.__catMode = 2; }); // the cat sits up in full view
  await click(/Continue/);
  await scene('UpgradeShop');
  const saved = await page.evaluate(() => { const s = globalThis.__state; return [s.day, s.money, s.derbyBestScore, s.catCosmetics.expression, s.bakedBefore]; });
  check(JSON.stringify(saved) === '[19,2615,1400,0,false]', `The v10 save came back as [day, money, derby best, cat face, baked before] = ${JSON.stringify(saved)}, expected [19,2615,1400,0,false].`);

  await openSheet(page, 'Upgrades');
  const card = await page.locator('.card--pots').innerText();
  check(card.includes('$150 each. About three Perfect spots pay one back.') && card.includes('Buy a pot for $150'), `The pots' Harbor card doesn't give the $150 price: ${JSON.stringify(card)}`);
  await page.waitForTimeout(300);
  await shot('pot-prices');
  await closeSheet(page);
  await openSheet(page, 'Customize');
  await click(/^Your Cat$/);
  await scene('CatCustomize');
  check(await page.locator('.cl-face').count() === 5, 'The cat customizer does not show five faces.');
  await exact('Grumpy');
  check(await page.evaluate(() => globalThis.__state.catCosmetics.expression) === 3, 'Picking Grumpy did not change the cat.');
  await page.waitForTimeout(300);
  await shot('cat-expressions');
  await footersInPlace(page, 'Your Cat');
  await click('Back to harbor');
  await scene('UpgradeShop');
  await page.waitForTimeout(1500);
  await shot('cat-grumpy-harbor');
  await fisherFooter({ page, scene, shot });

  await derbyRound({ page, scene, shot, click });
}

/** v10 save: today's favorite fish at sea, then order tickets at the two-slot grill. */
async function eveningJourney({ page, scene, shot, click, url }) {
  await page.goto(url);
  await scene('Title');
  await click(/Continue/);
  await scene('UpgradeShop');
  await cookAt(page, 'Beach Grill');
  await page.evaluate(() => { globalThis.__state.day = 6; }); // the first 120-second morning
  await page.locator('.head-out').click();
  await scene('Transition');
  await page.keyboard.press('Space');
  await scene('Fishing');
  const news = await page.locator('.gz-notice').innerText();
  check(news.includes('120 seconds'), `The Day 6 Gazette doesn't announce the longer day: "${news}"`);
  await page.keyboard.press('Space'); // close the Gazette
  await page.waitForFunction(() => globalThis.__game.scene.getScene('Fishing').mode === 'ready');
  // Bring some favorites (Tier 1 today) and some plain Tier 2 fish into view together, still and clear of the hook.
  await page.keyboard.down('Space');
  await page.waitForFunction(() => globalThis.__game.scene.getScene('Fishing').mode === 'sinking');
  await page.evaluate(() => {
    const s = globalThis.__game.scene.getScene('Fishing');
    s.weather.plan = null;
    for (const f of s.fish) if (f.tier <= 2) f.sprite.x = 20;
    for (const [tier, y] of [[1, 235], [2, 300]]) {
      s.fish.filter((f) => f.tier === tier && !f.legendary && !f.hooked).slice(0, 4).forEach((f, i) => { f.sprite.x = [80, 160, 330, 410][i]; f.baseY = y + (i % 2) * 24; f.speed = 0; });
    }
  });
  await page.waitForFunction(() => { const s = globalThis.__game.scene.getScene('Fishing'); return s.mode === 'fighting' || s.hookY > 230; });
  await shot('favorite-fish');
  await page.keyboard.up('Space');
  const favorites = await page.evaluate(() => {
    const s = globalThis.__game.scene.getScene('Fishing');
    return s.stock.favorites.map((t) => s.fishViews().filter((f) => f.tier === t && !f.hooked && !f.legendary && !f.away).length);
  });
  check(favorites.length === 2 && favorites.every((n) => n >= 3), `Hookable fish in each favorite tier: ${JSON.stringify(favorites)}, expected at least 3 in both.`);
  await page.waitForFunction(() => { const s = globalThis.__game.scene.getScene('Fishing'); if (s.mode === 'fighting' && s.minigame) s.minigame.result = 'caught'; return s.mode === 'ready'; });
  await endDayWithFish({ page, click });

  await scene('CoolerSelect');
  await click(/Auto-Pack/);
  await page.waitForFunction(() => { const c = globalThis.__game.scene.getScene('CoolerSelect'); return !c.busy && c.pieces.every((p) => p.at); });
  await page.locator('.cl-leave').click();
  await scene('Transition');
  await page.keyboard.press('Space');
  await scene('Cooking');
  await page.waitForFunction(() => globalThis.__game.scene.getScene('Cooking').seats.every(Boolean));
  await page.evaluate(() => { for (const g of globalThis.__game.scene.getScene('Cooking').seats) Object.assign(g.order, { doneness: 'Well-Blackened', seasoning: 'Salt & Pepper', topping: 'Tartar Sauce' }); });
  await page.locator('.cook-ticket').nth(0).click();
  await page.waitForTimeout(500); // two quick clicks would serve
  await page.locator('.cook-ticket').nth(1).click();
  await page.waitForTimeout(500);
  const lit = async (x) => {
    const at = await page.evaluate(() => { const r = document.querySelector('canvas').getBoundingClientRect(); return { x: r.x, y: r.y, k: r.width / 480 }; });
    await page.mouse.click(at.x + x * at.k, at.y + 100 * at.k);
    await page.waitForTimeout(500);
    return page.evaluate(() => [...document.querySelectorAll('.cook-ticket')].findIndex((t) => t.classList.contains('is-lit')));
  };
  const clicked = [await lit(84), await lit(240)];
  check(clicked.join() === '0,1', `Clicking the first and second guests lit tickets ${clicked}, expected 0,1.`);
  await page.waitForFunction(() => document.getAnimations().every((a) => !(a instanceof CSSTransition)));
  const link = await page.evaluate(() => {
    const s = globalThis.__game.scene.getScene('Cooking');
    return { tickets: [...document.querySelectorAll('.cook-ticket')].map((t) => (t.classList.contains('is-lit') ? 'lit' : t.classList.contains('is-dim') ? 'dim' : 'plain')), marks: s.spotlight.parts.map((p) => p.visible && Math.round(p.x)) };
  });
  check(link.tickets.join() === 'dim,lit,dim' && link.marks.every((x) => x === 240), `Selecting the second guest's fish lit the wrong things: ${JSON.stringify(link)}`);
  const ring = await colorAt(page, 240, await page.evaluate(() => globalThis.__game.scene.getScene('Cooking').spotlight.parts[2].y - 1));
  check(ring[0] > 180 && ring[0] - ring[2] > 100, `The ring under the second guest is rgb(${ring}), not their seat's orange. ROOT CAUSE: it is colored with a tint, which Phaser ignores without WebGL. FIX: use dyed() from src/ui/dye.ts.`);
  await shot('ticket-link');
  // Once around in this computer's font, then again with wider letters: players' and GitHub's fallback fonts run wider than some.
  for (let i = 0; i < UI_SCALES * 2; i++) {
    const wide = i >= UI_SCALES;
    if (i === UI_SCALES) await page.addStyleTag({ content: '.cook-ticket { letter-spacing: 0.08em; }' });
    await nextUiScale(page);
    const cut = [...await cutOff(page, '.cook-ticket:not([hidden]) *'), ...await badPills(page, '.cook-ticket', '.cook-ticket__pill', true)];
    check(!cut.length, `Order pills wrap or are cut off at UI Scale step ${i % UI_SCALES}${wide ? ' in a wide font' : ''}: ${JSON.stringify(cut)}. ROOT CAUSE: the text runs wider than its pill. FIX: check that fitPills() in cookingOverlay.ts ran after the last change of font, scale or size.`);
  }
}

/** The selector stays clear of the rings at every UI Scale, then one scored round by real holds and clicks. */
async function derbyRound({ page, scene, shot, click }) {
  const backAtHarbor = async () => {
    await scene('UpgradeShop');
    await closeSheet(page);
  };
  const enter = async () => {
    await openSheet(page, 'Mini-Games');
    await page.locator('.pier-row', { hasText: 'Casting Derby' }).getByRole('button').click();
    await scene('CastingDerby');
    await page.waitForFunction(() => globalThis.__game.scene.getScene('CastingDerby').u > 0.35);
    await page.locator('.cd-mode.cd-main').click();
    await page.waitForFunction(() => globalThis.__game.scene.getScene('CastingDerby').phase === 'ready');
    await page.waitForTimeout(300);
  };
  for (let i = 0; i < UI_SCALES; i++) {
    await enter();
    // Let the rings drift and bob for two minutes, and compare their bounds with the glass panel's.
    const hits = await page.evaluate(() => {
      const s = globalThis.__game.scene.getScene('CastingDerby'), was = [s.round.clock, s.t];
      const view = globalThis.__game.canvas.getBoundingClientRect(), k = view.width / 480, m = document.querySelector('.cd-meter').getBoundingClientRect();
      const panel = { x: (m.x - view.x) / k, y: (m.y - view.y) / k, w: m.width / k, h: m.height / k };
      const found = new Set();
      for (let at = 0; at < 120; at += 0.5) {
        s.round.clock = s.t = at;
        s.paintBay(0);
        s.ringBoxes.forEach((r, n) => { if (r.x < panel.x + panel.w && r.x + r.w > panel.x && r.y < panel.y + panel.h && r.y + r.h > panel.y) found.add(n); });
      }
      [s.round.clock, s.t] = was;
      return { panel, rings: [...found], drawn: s.ringBoxes.length };
    });
    check(hits.panel.w > 0 && hits.drawn === 3 && !hits.rings.length, `The derby selector covers a ring at UI Scale step ${i}: ${JSON.stringify(hits)}. ROOT CAUSE: the panel outgrew the space beside the angler. FIX: cap its size or move it in derbyOverlay.css.`);
    await page.locator('.cd-leave').click(); // back to the card, then to the Harbor with its sheet still open
    await page.waitForFunction(() => globalThis.__game.scene.getScene('CastingDerby').phase === 'menu');
    await page.locator('.cd-leave').click();
    await backAtHarbor();
    await nextUiScale(page);
  }

  await enter();
  const tookShot = new Set();
  let casts = 0;
  for (; casts < 9; casts++) {
    const phase = await page.waitForFunction(() => { const p = globalThis.__game.scene.getScene('CastingDerby').phase; return (p === 'ready' || p === 'summary') && p; }).then((h) => h.jsonValue());
    if (phase === 'summary') break;
    await page.mouse.move(300, 300); // open water
    await page.mouse.down();
    if (!tookShot.has('selector')) {
      tookShot.add('selector');
      await page.waitForFunction(() => { const s = globalThis.__game.scene.getScene('CastingDerby'); if (s.fill <= 0.35) return false; globalThis.__game.loop.sleep(); return true; }, null, { polling: 'raf' });
      await shot('derby-selector');
      await page.evaluate(() => globalThis.__game.loop.wake());
    }
    // Let go on the tube's no-wind tick.
    await page.waitForFunction(() => { return globalThis.__game.scene.getScene('CastingDerby').fill >= Number(document.querySelector('.cd-calm').style.getPropertyValue('--at')); }, null, { polling: 'raf' });
    await page.mouse.up();
    await page.waitForFunction(() => { const s = globalThis.__game.scene.getScene('CastingDerby'); return s.phase === 'arc' && s.u > 0.12 && s.arc >= 0.5; }, null, { polling: 'raf' });
    await page.mouse.down();
    await page.mouse.up();
    if (!tookShot.has('rivals')) {
      const both = await page.waitForFunction(() => {
        const s = globalThis.__game.scene.getScene('CastingDerby');
        const ready = s.phase === 'flight' && s.u > 0.25 && s.crew.shots.some((q) => !q.down && q.u > 0.15);
        if (ready) globalThis.__game.loop.sleep();
        return ready ? 'both' : ['landed', 'reel', 'ready', 'summary'].includes(s.phase) && 'missed';
      }, null, { polling: 'raf' }).then((h) => h.jsonValue());
      if (both === 'both') {
        tookShot.add('rivals');
        await shot('derby-rivals');
        await page.evaluate(() => globalThis.__game.loop.wake());
      }
    }
  }
  await page.waitForFunction(() => globalThis.__game.scene.getScene('CastingDerby').phase === 'summary');
  check(tookShot.has('rivals'), 'No rival cast while the player\'s own bobber was in the air, so there is no derby-rivals picture.');
  const round = await page.evaluate(() => { const s = globalThis.__game.scene.getScene('CastingDerby'); return { score: s.round.score, rows: document.querySelectorAll('.cd-final li').length || document.querySelectorAll('.cd-standings li').length }; });
  check(casts >= 3 && round.rows === 4, `The derby round ended after ${casts} casts with ${round.rows} places: ${JSON.stringify(round)}`);
  await page.waitForTimeout(400);
  await shot('derby-results');
  await footersInPlace(page, 'the derby results');
  await page.getByRole('button', { name: 'Back to harbor' }).last().click();
  await backAtHarbor();
}

/** The fillet and a Thin cut's guide lines in world px (config/sushiData.ts): six lines leaning 24 degrees. */
const FILLET = { x: 150, y: 166, w: 180, h: 46 };
const THIN_LINES = [1, 2, 3, 4, 5, 6].map((i) => FILLET.x + (FILLET.w * i) / 7);
const thinX = (at, y) => at - (y - FILLET.y - FILLET.h / 2) * Math.tan((24 * Math.PI) / 180);

/** Spec 09, part 1: photos of the Harbor and the grill, one of them downloaded, and the Fish Journal's album. */
async function photoJourney({ page, scene, shot, click, url }) {
  const camera = async () => { await page.keyboard.press('c'); await page.waitForSelector('.photo-ui .polaroid canvas'); };
  const take = async () => { await page.keyboard.press('Space'); await page.getByRole('button', { name: 'Save as PNG' }).waitFor(); };
  const words = page.getByLabel('Caption');
  const saved = async () => { const coming = page.waitForEvent('download'); await click('Save as PNG'); return coming; };
  const named = async (name) => { const got = (await saved()).suggestedFilename(); check(got === name, `The photo was saved as ${got}, expected ${name}.`); };
  await page.goto(url);
  await scene('Title');
  await click(/Continue/);
  await scene('UpgradeShop');
  // Everything but the count behind the "Say cheese" trophy.
  const run = () => page.evaluate(() => { const s = globalThis.__state.toSave(), { photos, ...counts } = s.trophyCounts; return [photos, JSON.stringify({ ...s, trophyCounts: counts })]; });
  const [, before] = await run();

  await camera();
  await page.keyboard.press('=');
  await page.waitForTimeout(300);
  await shot('photo-viewfinder');
  await take();
  await named('jeju-day-13.png');
  await click('Take another');
  await page.keyboard.press('2');
  await take();
  await named('jeju-day-13-2.png');
  await click('Done');
  const [taken, after] = await run();
  check(after === before, 'Taking photos changed the game.');
  check(taken === 2, `Two photos were counted as ${taken}.`);

  await cookAt(page, 'Beach Grill');
  await page.locator('.head-out').click();
  await scene('Transition');
  await page.keyboard.press('Space');
  await scene('Fishing');
  await page.keyboard.press('Space'); // close the briefing
  await page.waitForFunction(() => globalThis.__game.scene.getScene('Fishing').mode === 'ready');
  await endDayWithFish({ page, click });
  await scene('CoolerSelect');
  await click(/Auto-Pack/);
  await page.waitForFunction(() => { const c = globalThis.__game.scene.getScene('CoolerSelect'); return !c.busy && c.pieces.every((p) => p.at); });
  await page.locator('.cl-leave').click();
  await scene('Transition');
  await page.keyboard.press('Space');
  await scene('Cooking');
  await page.waitForFunction(() => globalThis.__game.scene.getScene('Cooking').seats.every(Boolean));
  await page.locator('.cook-ticket').nth(1).click();
  await page.waitForTimeout(500);

  // The ring under the picked guest is part of the HUD: on screen it is orange, and in the picture it must be gone.
  const ringY = await page.evaluate(() => globalThis.__game.scene.getScene('Cooking').spotlight.parts[2].y - 1);
  const orange = ([r, , b]) => r > 180 && r - b > 100;
  check(orange(await colorAt(page, 240, ringY)), 'The ring under the picked guest is not on screen, so the photo proves nothing about the HUD.');
  await camera();
  await take();
  await words.fill('Three regulars and a full cooler tonight');
  const png = readFileSync(await (await saved()).path()).toString('base64');
  const print = await page.evaluate(async ([data, y]) => {
    const img = new Image();
    img.src = `data:image/png;base64,${data}`;
    await img.decode();
    const c = Object.assign(document.createElement('canvas'), { width: img.width, height: img.height }), g = c.getContext('2d');
    g.drawImage(img, 0, 0);
    const px = g.getImageData(40, 40, 960, 540).data, colors = new Set();
    for (let i = 0; i < px.length; i += 4 * 97) colors.add(`${px[i]},${px[i + 1]},${px[i + 2]}`);
    return { size: [img.width, img.height], colors: colors.size, ring: [...g.getImageData(40 + 480, 40 + y * 2, 1, 1).data] };
  }, [png, ringY]);
  check(print.size.join('x') === '1040x700', `The downloaded photo is ${print.size.join('x')}, expected 1040x700.`);
  check(print.colors > 40, `The downloaded photo has only ${print.colors} colors in it. ROOT CAUSE: the canvas was read after the frame was over, when it is blank. FIX: read it inside POST_RENDER, as catchFrame() in src/ui/photo/picture.ts does.`);
  check(!orange(print.ring), 'The ring under the picked guest is in the photo. ROOT CAUSE: it is drawn on the canvas without being marked as HUD. FIX: wrap it in asHud() from src/ui/hud.ts.');
  await click('Take another');
  await page.keyboard.press('4');
  await take();
  await click('Done');

  await click('Pause (Esc or P)');
  await click('Fish Journal');
  await scene('FishJournal');
  await page.keyboard.press('7');
  await page.waitForFunction(() => document.querySelectorAll('.album-photo').length === 4);
  const captions = await page.locator('.album-photo').allInnerTexts();
  check(captions.some((t) => t.includes('Three regulars')) && captions.some((t) => /Harbor, Day \d+/.test(t)), `The album's captions are ${JSON.stringify(captions)}.`);
  await page.waitForFunction(() => { for (let el = document.querySelector('.album-photo'); el; el = el.parentElement) if (getComputedStyle(el).opacity !== '1') return false; return true; }); // the page fades in
  await page.waitForTimeout(400);
  const cut = await page.evaluate(() => [...document.querySelectorAll('.album-photo .polaroid__words')].filter((w) => w.scrollWidth > w.clientWidth).map((w) => w.textContent));
  check(!cut.length, `Album captions are cut off: ${JSON.stringify(cut)}. FIX: fitWords() in src/ui/photo/polaroid.ts.`);
  const tabs = await page.evaluate(() => globalThis.__game.scene.getScene('FishJournal').tabObjs.filter((o) => o.type === 'Text').map((o) => o.displayWidth));
  check(tabs.length === 7 && tabs.every((w) => w <= 30), `A Fish Journal tab's label fills its 32 px tab: ${JSON.stringify(tabs)}. FIX: smaller type in drawTabs().`);
  await shot('photo-album');
  await page.locator('.album-photo').first().focus();
  await page.keyboard.press('Space');
  await page.waitForSelector('.album-large', { timeout: 5000 });
  await page.keyboard.press('Escape');
  check(await page.evaluate(() => document.activeElement?.classList.contains('at-0')), 'Closing a large photo lost the keyboard focus. FIX: shut() in albumPage.ts puts it back on that photo.');
}

/** Spec 09: two Legendaries and two bare boards on the restaurant's wall, each up close, by mouse and by keyboard. */
async function trophyWall({ page, shot }) {
  const spots = page.locator('.trophy-spot'), card = page.locator('.trophy-card');
  const night = () => page.evaluate(() => { const s = globalThis.__game.scene.getScene('Sushi'); return JSON.stringify([s.selected, s.night.plates, s.pause.paused, globalThis.__state.served.length]); });
  const before = await night();
  await page.mouse.move(640, 640);
  await shot('trophy-wall-room');
  const WANT = [['Goliath Grouper', '210 kg', 'Before the wall'], ['Bare board'], ['Bare board'], ['Tiger Shark', '412.7 kg', 'Day 23']];
  for (const [i, words] of WANT.entries()) {
    await spots.nth(i).click();
    const said = `${await card.locator('.trophy-plate').innerText()} ${await card.getAttribute('aria-label')} ${await spots.nth(i).getAttribute('aria-label')}`;
    check(words.every((w) => said.includes(w)), `Mount ${i + 1} says ${JSON.stringify(said)}, expected ${JSON.stringify(words)}.`);
    check(words.length > 1 || !/bluefin|tuna|swordfish|legend|kg|day/i.test(said), `A bare board gives a hint: ${JSON.stringify(said)}. ROOT CAUSE: something besides null reached the wall for a Legendary that wasn't landed. FIX: legendMounts() must return null for it.`);
    const cut = await card.evaluate((el) => [...el.querySelectorAll('h2, p, b, span')].filter((n) => n.scrollWidth > n.clientWidth + 1).map((n) => n.textContent));
    check(!cut.length, `A trophy plate's words are cut off: ${JSON.stringify(cut)}.`);
    await page.waitForTimeout(250);
    if (i < 2) await shot(i ? 'trophy-wall-bare' : 'trophy-wall-before');
    // The UI Scale steps in the settings, short of the smallest.
    const tall = await card.evaluate((el, sizes) => {
      const ui = document.getElementById('ui-root'), was = ui.style.getPropertyValue('--ui-scale');
      const steps = () => sizes.map((k) => { ui.style.setProperty('--ui-scale', String(k)); return el.scrollHeight - el.clientHeight; });
      const over = steps(), wide = document.head.appendChild(document.createElement('style'));
      wide.textContent = '.trophy-card * { letter-spacing: 0.08em; }'; // about as wide as the fonts on GitHub's runner
      over.push(...steps());
      wide.remove();
      ui.style.setProperty('--ui-scale', was);
      return over;
    }, FACTORS.slice(1));
    check(tall.every((px) => px <= 1), `The card of mount ${i + 1} is too tall for the screen: ${JSON.stringify(tall)}. ROOT CAUSE: words wrap in a wide font or at a large UI Scale. FIX: let .trophy-art shrink further in trophyWallOverlay.css.`);
    if (i === 3) {
      const row = await card.locator('.trophy-mini').allInnerTexts();
      check(row.length === 4 && row.every((t, k) => (k % 3 ? t.trim() === 'Bare board' : WANT[k].every((w) => t.includes(w)))), `The row under the open mount says ${JSON.stringify(row)}.`);
      await shot('trophy-wall');
    }
    if (i % 2) await page.mouse.click(640, 460); // the cutting board, under the veil
    else await page.keyboard.press('Escape');
    await card.waitFor({ state: 'hidden' });
  }
  await spots.nth(3).focus();
  for (const key of ['Enter', 'Space']) {
    await page.keyboard.press(key);
    await card.waitFor({ state: 'visible' });
    for (const k of ['Digit2', 'ArrowLeft', 'KeyD']) await page.keyboard.press(k);
    await page.keyboard.press('Escape');
    await card.waitFor({ state: 'hidden' });
  }
  await page.evaluate(() => document.activeElement.blur());
  const after = await night();
  check(before === after, `Looking at the trophy wall changed the counter. Before: ${before} After: ${after}. ROOT CAUSE: input went through the card. FIX: SushiScene.busy() must count the open wall, and its sheet must take the controls (openSheet in trophyWallOverlay.ts).`);
}

/** v11 save: buy the restaurant and the bar, then slice, build and serve one perfect Nigiri with a zero-proof drink. */
async function sushiJourney({ page, scene, shot, click, url }) {
  const exact = (name) => page.getByRole('button', { name, exact: true }).click();
  await page.goto(url);
  await scene('Title');
  await click(/Continue/);
  await scene('UpgradeShop');
  const before = await page.evaluate(() => { const s = globalThis.__state; return [s.day, s.money, s.rating, s.truckOwned, s.sushiOwned, s.hasFullBar]; });
  check(JSON.stringify(before) === '[24,7450,4.2,true,false,false]', `The v11 save came back as [day, money, rating, truck, restaurant, bar] = ${JSON.stringify(before)}, expected [24,7450,4.2,true,false,false].`);
  await openSheet(page, 'Customize');
  await exact('Paint the Food Truck');
  await paintTruck({ page, scene, click });
  await exact('Back to harbor');
  await scene('UpgradeShop');
  // The old save can't afford both the restaurant and the bar.
  await page.evaluate(() => { globalThis.__state.money = 8450; });
  await (await openSheet(page, 'Locations')).getByRole('button', { name: /^Buy Pier Sunset Restaurant/ }).click();
  await storyShot({ page, shot }, 'story-ribbon', 5.7);
  await click('Skip');
  await scene('UpgradeShop');
  await (await openSheet(page, 'Upgrades')).getByRole('button', { name: /^Buy Full Bar/ }).click();
  const bought = await page.evaluate(() => { const s = globalThis.__state; return [s.money, s.sushiOwned, s.hasFullBar, s.nightScene]; });
  check(JSON.stringify(bought) === '[250,true,true,"Sushi"]', `After buying, [money, restaurant, bar, tonight's scene] = ${JSON.stringify(bought)}, expected [250,true,true,"Sushi"].`);
  await page.waitForTimeout(300);
  await shot('sushi-harbor');
  await closeSheet(page);
  await page.getByRole('button', { name: 'Pause (Esc or P)' }).click();
  await exact('Replay cutscenes');
  await page.waitForTimeout(300);
  await shot('replay-list');
  await footersInPlace(page, 'the replay list');
  await exact('Needs love');
  await page.waitForFunction(() => { const s = globalThis.__game.scene.getScene('Cutscene'); return s.scene.isActive() && s.player.clock > 0.6; });
  const kept = await page.evaluate(() => localStorage.getItem('jeju-fishing-save-v1'));
  await click('Skip');
  await page.waitForFunction(() => { const m = globalThis.__game.scene; return !m.isActive('Cutscene') && m.isActive('UpgradeShop'); });
  check(kept === await page.evaluate(() => localStorage.getItem('jeju-fishing-save-v1')), 'Replaying a cutscene changed the save.');
  await exact('Back');
  await exact('Resume');
  await page.evaluate(() => { globalThis.__state.legendRecords = { 'goliath-grouper': { weight: 210, day: null }, 'tiger-shark': { weight: 412.7, day: 23 } }; });
  await page.locator('.head-out').click();
  await scene('Transition');
  await page.keyboard.press('Space');
  await scene('Fishing');
  await page.keyboard.press('Space'); // close the Gazette
  await page.waitForFunction(() => globalThis.__game.scene.getScene('Fishing').mode === 'ready');
  await endDayWithFish({ page, click }, ['grouper', 'sea-bream', 'red-tilefish', 'yellowtail', 'spanish-mackerel', 'black-rockfish', 'amberjack', 'flying-fish']);
  await scene('CoolerSelect');
  await click(/Auto-Pack/);
  await page.waitForFunction(() => { const c = globalThis.__game.scene.getScene('CoolerSelect'); return !c.busy && c.pieces.every((p) => p.at); });
  await page.locator('.cl-leave').click();
  await scene('Transition');
  // Hold the walk on its own clock, after the last lantern and before it hands over to the restaurant.
  await page.waitForFunction(() => {
    if (globalThis.__game.scene.getScene('Transition').t < 2.42) return false;
    globalThis.__game.loop.sleep();
    return true;
  }, null, { polling: 'raf' });
  const lanterns = await page.evaluate(() => globalThis.__game.scene.getScene('Transition').children.list.filter((o) => o.texture?.key === 'vig-lantern-on').map((o) => o.alpha));
  check(lanterns.length === 4 && lanterns.every((a) => a === 1), `The restaurant opens with its lanterns at ${JSON.stringify(lanterns)}, expected four fully lit. ROOT CAUSE: a lantern lights after the walk ends. FIX: move its \`at\` in TransitionScene.buildSushi() earlier.`);
  await shot('sushi-evening');
  await page.evaluate(() => globalThis.__game.loop.wake());
  // Every guest orders a Thin Nigiri with Yuzu and a zero-proof Omija Spritz.
  await page.evaluate(() => { globalThis.__dice = 0.3; globalThis.__state.regularRound = ['haneul']; }); // last in line, so the first three order as rolled
  await page.waitForFunction(() => globalThis.__game.scene.getScene('Sushi').night?.total === 4);
  await page.evaluate(() => { globalThis.__dice = undefined; });
  await scene('Sushi');
  await page.waitForFunction(() => globalThis.__game.scene.getScene('Sushi').night.seats.every(Boolean));
  const waited = await page.evaluate((minutes) => {
    const s = globalThis.__game.scene.getScene('Sushi');
    const seen = () => JSON.stringify([s.night.seats, s.night.queue, s.night.plates, s.night.drinks, globalThis.__state.served.length]);
    const was = seen();
    let now = s.time.now;
    for (let i = 0; i < minutes * 60 * 20; i++) s.sys.step(now += 50, 50);
    return { was, now: seen() };
  }, GUEST_WAIT_MINUTES);
  check(waited.was === waited.now, `Sushi guests changed while waiting ${GUEST_WAIT_MINUTES} minutes. Before: ${waited.was} After: ${waited.now}`);
  await findCat(page, 'Sushi');
  // The other two ask for the other styles and the longest words, so the tags' width gets tested.
  await page.evaluate(() => {
    const { seats } = globalThis.__game.scene.getScene('Sushi').night;
    Object.assign(seats[1].order, { style: 'Maki', finish: 'Chili Oil' });
    Object.assign(seats[2].order, { style: 'Sashimi', finish: 'Chili Oil' });
    seats[1].drink = { id: 'highball', zeroProof: true };
  });
  for (let i = 0; i < UI_SCALES * 2; i++) {
    const wide = i >= UI_SCALES;
    if (i === UI_SCALES) await page.addStyleTag({ content: '.sushi-tag, .sushi-tray { letter-spacing: 0.08em; }' });
    await nextUiScale(page); // changing the scale also fits the text again
    const fit = await page.evaluate((f) => {
      const r = globalThis.__game.canvas.getBoundingClientRect(), k = r.width / 480;
      const cut = [...document.querySelectorAll('.sushi-tag:not([hidden]) .sushi-fit, .sushi-rail, .sushi-tray')].filter((el) => el.scrollWidth > el.clientWidth + 1).map((el) => el.textContent);
      const wallTop = document.querySelector('.trophy-spot').getBoundingClientRect().top, onWall = [...document.querySelectorAll('.sushi-tag:not([hidden])')].some((t) => t.getBoundingClientRect().bottom > wallTop);
      return { cut, onWall, trayTop: (document.querySelector('.sushi-tray').getBoundingClientRect().top - r.top) / k, bottom: f.y + f.h };
    }, FILLET);
    const at = `UI Scale step ${i % UI_SCALES}${wide ? ' in a wide font' : ''}`;
    check(!fit.cut.length, `Restaurant text is cut off at ${at}: ${JSON.stringify(fit.cut)}. ROOT CAUSE: the row runs wider than its box. FIX: check that fitRow() in sushiOverlay.ts ran after the last change of font, scale or size.`);
    check(!fit.onWall, `An order tag reaches down over the trophy wall at ${at}. ROOT CAUSE: the tag grew. FIX: cap its type in sushiOverlay.css.`);
    check(fit.trayTop >= fit.bottom, `The tray covers the fillet at ${at}: its top is at ${fit.trayTop}, the fillet ends at ${fit.bottom}. ROOT CAUSE: the tray outgrew the counter. FIX: cap its size in sushiOverlay.css.`);
  }
  await page.addStyleTag({ content: '.sushi-tag, .sushi-tray { letter-spacing: normal !important; }' });
  await trophyWall({ page, shot });

  await page.locator('.sushi-tag.seat-0').click();
  const at = await page.evaluate(() => { const r = globalThis.__game.canvas.getBoundingClientRect(); return { x: r.x, y: r.y, k: r.width / 480 }; });
  const go = (x, y, steps = 1) => page.mouse.move(at.x + x * at.k, at.y + y * at.k, { steps });
  const top = FILLET.y - 8, bottom = FILLET.y + FILLET.h + 6;
  for (const [i, line] of THIN_LINES.entries()) {
    if (i === 2) {
      await go(thinX(line, FILLET.y + 4), FILLET.y + 4);
      await page.waitForTimeout(900); // the last cut's word fades
      await shot('sushi-slicing');
    }
    await go(thinX(line, top), top);
    await page.mouse.down();
    await go(thinX(line, bottom), bottom, 6);
    await page.mouse.up();
    await page.waitForFunction((n) => globalThis.__game.scene.getScene('Sushi').night.plates[0].slices.filter(Boolean).length === n, i + 1);
  }
  const scores = await page.evaluate(() => globalThis.__game.scene.getScene('Sushi').night.plates[0].slices.map((s) => s.score));
  check(scores.every((s) => s >= 0.95), `Dragging along every guide line scored ${JSON.stringify(scores)}, expected at least 0.95 each.`);
  await exact('Nigiri');
  await exact('Nori'); // the wrong part goes back in its tray
  check(await page.evaluate(() => globalThis.__game.scene.getScene('Sushi').night.plates[0].parts) === 0, 'A wrong part landed on the plate.');
  for (const name of ['Rice', 'Wasabi', 'Fish', 'Yuzu']) await exact(name);
  await page.waitForTimeout(2200); // the hint about the wrong part is gone
  await shot('sushi-counter');
  await shot('sushi-tribute');

  await exact('Make drink');
  const pour = page.getByRole('button', { name: 'Pour', exact: true });
  const mixAt = (share) => page.waitForFunction((s) => {
    const m = globalThis.__game.scene.getScene('Sushi').night.drinks[0], from = m.scores.length ? m.parts[m.scores.length - 1].line : 0;
    if (m.level < from + (m.part.line - from) * s - (s < 1 ? 0 : 0.01)) return false;
    if (s < 1) globalThis.__game.loop.sleep();
    return true;
  }, share, { polling: 'raf' });
  for (let i = 0; i < 3; i++) {
    await pour.hover();
    await page.mouse.down();
    if (i === 1) {
      await mixAt(0.5);
      await shot('sushi-bar');
      await page.evaluate(() => globalThis.__game.loop.wake());
    }
    await mixAt(1);
    await page.mouse.up();
    await page.waitForFunction((n) => globalThis.__game.scene.getScene('Sushi').night.drinks[0].scores.length === n, i + 1);
  }
  await exact('Stir');
  await page.waitForFunction(() => globalThis.__game.scene.getScene('Sushi').night.drinks[0].step === 'garnish');
  await exact('Mint sprig');
  await exact('Done');
  for (const key of ['Enter', 'Space']) {
    await page.locator('.sushi-ui .pause-hud').focus();
    await page.keyboard.press(key);
    const did = await page.evaluate(() => ({ paused: globalThis.__game.scene.getScene('Sushi').pause.paused, served: globalThis.__state.served.length }));
    check(did.paused && did.served === 0, `${key} on the focused Pause button gave ${JSON.stringify(did)}, expected a pause and nothing served. ROOT CAUSE: the scene's own key ran as well as, or instead of, the button. FIX: SushiOverlay.focused must cover every button in the rail and tray.`);
    await page.keyboard.press('Escape');
  }
  await exact('Serve');
  await page.waitForFunction(() => globalThis.__state.served.length === 1);
  const paid = await page.evaluate(() => ({ plate: globalThis.__state.served[0], drinks: globalThis.__state.ledger.drinkTips }));
  check(paid.plate.accuracy === 1 && paid.plate.payout > 0, `A perfect Nigiri scored ${paid.plate.accuracy} and paid $${paid.plate.payout}.`);
  check(paid.drinks.count === 1 && paid.drinks.tipEarned >= 12 && paid.drinks.tipEarned <= 20, `The drink earned ${JSON.stringify(paid.drinks)}, expected one tip of $12-20.`);
  await page.waitForTimeout(1200);
  await exact('Close up');
  await scene('NightSummary');
  const receipt = await page.locator('.nt-rows').innerText();
  check(receipt.includes('Sushi sold') && receipt.includes('Drink tips'), `The night receipt doesn't list the sushi and the drink: ${JSON.stringify(receipt)}`);
  await receiptFits(page);
  await page.waitForTimeout(1200);
  await shot('sushi-receipt');
}

/** Spec 07: the morning paper, Sora at the truck window with their favorite and a Trending Fish beside them, the receipt, and the wall at the grill. */
async function regularsJourney({ page, scene, shot, click, url }) {
  const exact = (name) => page.getByRole('button', { name, exact: true }).click();
  await page.goto(url);
  await scene('Title');
  await click(/Continue/);
  await scene('UpgradeShop');
  await page.locator('.head-out').click();
  await scene('Transition');
  await page.keyboard.press('Space');
  await scene('Fishing');
  await page.waitForTimeout(400);
  await shot('gazette-morning');
  const inside = (selector) => page.evaluate((sel) => {
    const c = globalThis.__game.canvas.getBoundingClientRect(), b = document.querySelector(sel).getBoundingClientRect();
    return b.left >= c.left - 1 && b.right <= c.right + 1 && b.top >= c.top - 1 && b.bottom <= c.bottom + 1;
  }, selector);
  const wideFont = await page.addStyleTag({ content: '.gazette, .regular-bubble, .wr-dialog { letter-spacing: 0.08em; }' });
  check(await inside('.gazette'), 'The Gazette runs off the screen in a wide font. ROOT CAUSE: its stories are too long for the page. FIX: shorten a story or cap the type size in gazette.css.');
  const paper = await page.evaluate(() => ({ text: document.querySelector('.gazette').innerText, saved: JSON.parse(localStorage.getItem('jeju-fishing-save-v1')).gazette, now: globalThis.__state.gazette }));
  check(paper.saved.day === paper.now.day && paper.saved.headline === paper.now.headline && paper.saved.trending, `Today's paper isn't in the save: ${JSON.stringify(paper)}`);
  check(paper.text.includes(paper.now.headline) && /forecast/i.test(paper.text) && /trending fish/i.test(paper.text) && /seen around/i.test(paper.text), `The Gazette is missing a story: ${JSON.stringify(paper.text)}`);
  await exact('Go fishing');
  await page.waitForFunction(() => globalThis.__game.scene.getScene('Fishing').mode === 'ready');
  await page.evaluate(() => { globalThis.__state.specialOrders.orders = []; });
  await endDayWithFish({ page, click }, ['yellowtail', paper.now.trending]);
  await scene('CoolerSelect');
  await click(/Auto-Pack/);
  await page.waitForFunction(() => { const c = globalThis.__game.scene.getScene('CoolerSelect'); return !c.busy && c.pieces.every((p) => p.at); });
  await page.evaluate((hot) => { globalThis.__cooler = [['yellowtail', 3], [hot, globalThis.__state.caught.find((f) => f.species === hot).tier]].map(([species, tier], id) => ({ id: 9000 + id, species, tier })); }, paper.now.trending);
  await page.locator('.cl-leave').click();
  await scene('Transition');
  await page.evaluate(() => { globalThis.__state.cooler = globalThis.__cooler; globalThis.__state.shrimpStock = 0; });
  await page.keyboard.press('Space');

  await scene('FoodTruck');
  await page.evaluate(() => { globalThis.__dice = 0.4; }); // the line about the truck
  await click(/Quick bake/);
  await page.waitForFunction(() => { const s = globalThis.__game.scene.getScene('FoodTruck'); return s.serving && s.night.seats.filter(Boolean).length === 2; });
  await page.evaluate(() => { globalThis.__dice = undefined; });
  await page.waitForTimeout(600);
  await wideFont.evaluate((el) => { el.disabled = true; });
  await shot('regular-visit');
  const said = await page.locator('.regular-bubble').innerText();
  check(said.includes('Sora') && said.includes('coral red'), `Sora didn't mention the Coral Red truck: ${JSON.stringify(said)}`);
  await wideFont.evaluate((el) => { el.disabled = false; });
  check(await inside('.rb-card'), 'A regular\'s speech bubble runs off the screen in a wide font. FIX: shorten the line in regularsText.ts.');
  const seat = await page.evaluate(() => globalThis.__game.scene.getScene('FoodTruck').night.seats.findIndex((g) => g?.regular === 'sora'));
  for (const i of [seat, 1 - seat]) {
    await page.locator(`.truck-ticket.seat-${i}`).click();
    const order = await page.evaluate((n) => globalThis.__game.scene.getScene('FoodTruck').night.seats[n].order, i);
    await exact('Add filling');
    await exact(order.sauce);
    await exact(order.garnish);
    await exact('Serve');
    if (i !== seat) break;
    await page.waitForFunction(() => globalThis.__state.regulars.sora.points === 19);
    // Every frame until the wall's news is up: do the bubble, the tips, the news and the wall keep clear of each other?
    const covered = await page.evaluate(() => new Promise((done, fail) => {
      const scene = globalThis.__game.scene.getScene('FoodTruck'), found = new Set(), late = Date.now() + 10000;
      let tips = 0;
      const NEWS = '.toast-lane [data-tone="good"]';
      const look = () => {
        const c = scene.game.canvas.getBoundingClientRect(), k = c.width / 480;
        const boxes = ['.rb-card', NEWS].flatMap((sel) => [...document.querySelectorAll(sel)].map((el) => [sel, el.getBoundingClientRect()]));
        const wall = scene.wall.img;
        boxes.push(['the wall', new DOMRect(c.x + wall.x * k, c.y + wall.y * k, wall.width * k, wall.height * k)]);
        for (const o of scene.children.list) {
          if (o.type !== 'Container' || o.depth !== 47 || o.alpha < 0.3) continue;
          const b = o.getBounds();
          boxes.push(['a tip', new DOMRect(c.x + b.x * k, c.y + b.y * k, b.width * k, b.height * k)]);
          tips += 1;
        }
        boxes.forEach(([a, p], i) => boxes.slice(i + 1).forEach(([b, q]) => {
          if (a !== b && p.left < q.right - 1 && q.left < p.right - 1 && p.top < q.bottom - 1 && q.top < p.bottom - 1) found.add(`${a} over ${b}`);
        }));
        if (tips && document.querySelector(NEWS)) done([...found]);
        else if (Date.now() > late) fail(new Error(`No tip (${tips}) or no news from the wall after a gift.`));
        else requestAnimationFrame(look);
      };
      look();
    }));
    check(!covered.length, `Messages cover each other when a regular is served: ${covered.join(', ')}. FIX: tips go through RegularNight.tipX(), and LANES in toastData.ts keep clear of WALL_AT.`);
    await page.waitForTimeout(250);
    await shot('regular-served');
    await page.keyboard.press('n');
    await page.locator('.wall-reader').waitFor();
    check(await inside('.wr-dialog'), 'The wall\'s reader runs off the screen in a wide font. FIX: shorten the text in regularsText.ts.');
    const read = [];
    for (let n = 0; n < 4; n++) { read.push(await page.locator('.wr-stage').innerText()); await page.keyboard.press('n'); }
    check(await page.locator('.wall-reader').count() === 0 && read[1].includes('A note from Sora'), `N didn't step through the wall and close it: ${JSON.stringify(read)}`);
  }
  await scene('NightSummary');
  const receipt = await page.locator('.nt-rows').innerText();
  check(/Trending /.test(receipt) && receipt.includes('Tip from Sora'), `The receipt lacks its Trending or regular line: ${JSON.stringify(receipt)}`);
  await page.waitForTimeout(1200);
  await shot('receipt-trending');

  // The same wall hangs at the Beach Grill.
  await page.evaluate(() => {
    globalThis.__state.tonightLocation = 'grill';
    globalThis.__state.cooler = globalThis.__cooler;
    globalThis.__game.scene.getScene('NightSummary').scene.start('Cooking');
  });
  await scene('Cooking');
  await page.waitForFunction(() => globalThis.__game.scene.getScene('Cooking').seats.filter(Boolean).length === 2);
  await wideFont.evaluate((el) => { el.disabled = true; });
  await page.waitForFunction(() => !document.querySelector('.rb-card'));
  await shot('regulars-wall');
  const at = await page.evaluate(() => { const r = globalThis.__game.canvas.getBoundingClientRect(); return { x: r.x, y: r.y, k: r.width / 480 }; });
  await page.mouse.click(at.x + 112 * at.k, at.y + 79 * at.k);
  const first = await page.locator('.wr-stage').innerText();
  check(first.includes('A note from Captain Moon'), `Clicking the cork board opened ${JSON.stringify(first)}, expected Captain Moon's note.`);
  await page.keyboard.press('n');
  await page.waitForTimeout(250);
  await fadesOver(page);
  await shot('regular-note');
  await page.keyboard.press('Escape');
  // The board has two rows of two: Moon's note and Sora's, then Sora's Polaroid and keepsake.
  await page.mouse.click(at.x + 135 * at.k, at.y + 96 * at.k);
  const kept = await page.locator('.wr-count').innerText();
  check(kept === '4 of 4', `Clicking the keepsake on the cork board opened card ${kept}. ROOT CAUSE: the reader opens at the first card whatever was clicked. FIX: pass wallItemAt() to WallReader.show().`);
  await page.keyboard.press('Escape');

  await page.keyboard.press('Escape');
  await click('Fish Journal');
  await page.waitForFunction(() => globalThis.__game.scene.getScene('FishJournal').scene.isActive());
  await page.evaluate(() => { const j = globalThis.__game.scene.getScene('FishJournal'); j.tab = 'records'; j.showRegulars = true; j.drawTabs(); j.render(); });
  await page.waitForTimeout(500);
  await shot('logbook-regulars');
}

/** Spec 04: the shut box on Day 1, then on a finished save the open box, the crossing (quit partway and skipped), the cove and home. */
async function boxJourney({ page, scene, shot, click, url }) {
  const SECRET = /palawan|\bretire\b|retirement|20 feb 2020|golden years|without a clock/i; // whole word: Captain Moon is a "Retired ferry captain"
  const files = readdirSync('dist/assets').filter((f) => /\.(js|css|woff2?)$/.test(f)), holds = files.filter((f) => /\.(js|css)$/.test(f) && SECRET.test(readFileSync(`dist/assets/${f}`, 'utf8')));
  const named = files.filter((f) => /palawan|retire|cove|voyage|crossing|ending|tackle|polaroid/i.test(f));
  check(holds.length > 0, 'No built file holds the ending, so this check proves nothing. FIX: update SECRET to match the text in src/config/endingData.ts.');
  check(!named.length, `Built files give the ending away by name: ${named}. ROOT CAUSE: the build names a chunk after its module. FIX: load it through a module with a plain name (src/ui/ending/index.ts, src/render3d/Extras3D.ts).`);
  const fetched = new Set();
  page.on('request', (r) => fetched.add(r.url().split('/').pop()));
  const early = () => holds.filter((f) => fetched.has(f));
  const cont = async (key) => { await scene('Title'); await click(/^Continue/); await scene(key); };
  const saved = () => page.evaluate(() => JSON.parse(localStorage.getItem('jeju-fishing-save-v1')));
  const BOX = { x: 280, y: 198 };
  const pressBox = async () => { const p = await page.evaluate(({ x, y }) => { const r = globalThis.__game.canvas.getBoundingClientRect(); return [r.x + (x * r.width) / 480, r.y + (y * r.width) / 480]; }, BOX); await page.mouse.click(...p); };

  await page.goto(url);
  await cont('UpgradeShop');
  await page.waitForTimeout(600);
  await shot('tackle-box-day1');
  await pressBox();
  await page.getByText('Rusted shut. Something slides around inside.', { exact: true }).waitFor();
  check(await page.locator('.keepbox').count() === 0, 'The shut box opened on Day 1.');
  const said = await page.evaluate(() => document.getElementById('ui-root').innerText);
  check(!SECRET.test(said), 'The Harbor gives the ending away.');
  check(!early().length, `The ending was downloaded on Day 1: ${early()}. ROOT CAUSE: something in the main game imports src/ui/ending/ or endingData.ts at runtime. FIX: go through openOldBox() in src/ui/oldBox.ts.`);
  // The dock and the cat's bar grow with UI Scale and must never cover the box.
  for (let i = 0; i < UI_SCALES; i++) {
    await nextUiScale(page);
    const over = await page.evaluate(({ x, y }) => { const r = globalThis.__game.canvas.getBoundingClientRect(), el = document.elementFromPoint(r.x + (x * r.width) / 480, r.y + (y * r.width) / 480); return el === globalThis.__game.canvas ? null : el?.className; }, BOX);
    check(over === null, `The old box can't be pressed at UI Scale step ${i}: "${over}" covers it. ROOT CAUSE: a panel grew over the open view. FIX: cap its type in shopOverlay.css or catBar.css.`);
  }

  await page.evaluate((save) => localStorage.setItem('jeju-fishing-save-v1', save), SAVE_FINISHED);
  await page.goto(url);
  await cont('UpgradeShop');
  check((await saved()).oldBox === 'open', 'A finished save found the box shut.');
  check(!early().length, `The ending was downloaded before the box was opened: ${early()}.`);
  const before = await saved();
  const progress = ({ oldBox: _box, resumeAt: _at, ...rest }) => JSON.stringify(rest);
  // On a slow connection, pressing something else calls the box off.
  const lazy = (u) => holds.includes(u.pathname.split('/').pop()) && u.pathname.endsWith('.js');
  await page.route(lazy, async (r) => { await new Promise((ok) => { setTimeout(ok, 1200); }); await r.continue(); });
  const arrived = page.waitForResponse((r) => lazy(new URL(r.url())));
  await pressBox();
  await openSheet(page, 'Mini-Games');
  await (await arrived).finished();
  await page.waitForTimeout(400);
  check(await page.locator('.keepbox').count() === 0, 'The box opened on top of the Activities sheet. ROOT CAUSE: it opened when its download finished, whatever was pressed meanwhile. FIX: openBox() in UpgradeShopScene.ts drops a pending open on any other press.');
  await page.unroute(lazy);
  await page.keyboard.press('Escape');

  await pressBox();
  await page.locator('.keepbox').waitFor();
  await page.waitForFunction(() => document.fonts.check('24px "Nothing You Could Do"'));
  await page.waitForTimeout(500);
  await shot('tackle-box-open');
  const label = () => page.locator('.keep--photo').getAttribute('aria-label');
  check(await label() === 'Photo', `The photo gives its message away before it is turned over: ${JSON.stringify(await label())}.`);
  await page.locator('.keep--photo').click();
  await click('Turn it over');
  const written = await page.locator('.keep-writing').textContent();
  check(written === 'Let’s Retire here together… 20 Feb 2020' && (await label()).endsWith(written), `The back of the photo says ${JSON.stringify(written)}, and reads aloud as ${JSON.stringify(await label())}.`);
  await page.waitForTimeout(900); // the photo has finished turning
  const fits = await page.evaluate(() => { const card = document.querySelector('.keep-back'); return [...card.querySelectorAll('.keep-writing span')].every((s) => { const r = document.createRange(); r.selectNodeContents(s); const t = r.getBoundingClientRect(), c = card.getBoundingClientRect(); return t.left > c.left && t.right < c.right && t.top > c.top && t.bottom < c.bottom; }); });
  check(fits, 'The writing runs off the back of the photo. ROOT CAUSE: the text is sized for one font. FIX: size .keep-writing in ending.css to fit the card.');
  await shot('tackle-box-back');
  await page.locator('.keep--photo').click();
  check(await page.locator('.keep--photo').getAttribute('aria-pressed') === 'false' && await label() === 'Photo', "Pressing the back of the photo didn't put it down.");
  await page.locator('.keep--necklace').focus();
  await page.keyboard.press('Space');
  check(await page.locator('.keep--necklace').getAttribute('aria-pressed') === 'true', "Space didn't pick up the necklace. ROOT CAUSE: onKey() cancels Space, so a button never clicks itself. FIX: click the focused button in boxOverlay.ts.");
  await page.getByRole('button', { name: 'Not yet' }).dblclick({ delay: 40 });
  await page.locator('.keepbox').waitFor({ state: 'detached' });
  await page.waitForTimeout(300);
  const under = await page.evaluate(() => [...document.querySelectorAll('[role="dialog"]')].filter((d) => d.offsetParent !== null).map((d) => d.getAttribute('aria-label') ?? d.className));
  check(!under.length && await page.evaluate(() => globalThis.__game.scene.isActive('UpgradeShop')), `A double click on "Not yet" also pressed the Harbor behind it: ${JSON.stringify(under)}. ROOT CAUSE: the box's layer went away on the first click. FIX: close() in boxOverlay.ts keeps covering the Harbor for LID_SEC.`);
  await pressBox();
  await click('Set sail');

  await scene('Voyage');
  // Hold the clock in the middle of the night.
  await page.evaluate(() => { globalThis.__game.scene.getScene('Voyage').clock = 31; });
  await page.waitForTimeout(400);
  await shot('palawan-voyage');
  const partway = await saved();
  check(partway.resumeAt === 'harbor' && partway.oldBox === 'open', `Quitting partway would resume at ${partway.resumeAt} with the box ${partway.oldBox}.`);
  await page.reload();
  await cont('UpgradeShop');
  await pressBox();
  await click('Set sail');
  await scene('Voyage');
  await page.keyboard.down('Space');
  await page.waitForTimeout(700);
  await page.keyboard.up('Space');
  check(await page.evaluate(() => globalThis.__game.scene.getScene('Voyage').leaving) === false, 'A short press skipped the crossing. It takes a two-second hold.');
  await page.keyboard.down('Space');
  await scene('Cove');
  await page.keyboard.up('Space');
  await page.waitForTimeout(600);
  await shot('palawan-cove');
  const ashore = await saved();
  check(ashore.resumeAt === 'shore' && ashore.oldBox === 'sailed' && progress(ashore) === progress(before), 'Sailing changed something besides the box and where Continue picks up.');
  await page.reload();
  await cont('Cove');

  // Lie down, get up, then the photo by the door, the credits and home.
  const cove = (fn, arg) => page.waitForFunction(fn, arg);
  await page.evaluate(() => { globalThis.__game.scene.getScene('Cove').walk.x = 236; });
  await page.locator('.cove-act').focus();
  await page.keyboard.press('Space');
  check(await page.evaluate(() => globalThis.__game.scene.getScene('Cove').walk.mode) === 'sit', "Space on the focused button did nothing. ROOT CAUSE: onKey() cancels Space, so a button never clicks itself. FIX: click the focused button in the scene's key handler.");
  await click(/^Get up/);
  await page.evaluate(() => { globalThis.__game.scene.getScene('Cove').walk.x = 420; });
  await click(/^Look at the photo/);
  await page.evaluate(() => { globalThis.__game.scene.getScene('Cove').clock = 8; });
  await page.waitForTimeout(300);
  await shot('palawan-photo');
  await page.evaluate(() => { globalThis.__game.scene.getScene('Cove').clock = 11; });
  await cove(() => globalThis.__game.scene.getScene('Cove').act === 'credits');
  await page.evaluate(() => { globalThis.__game.scene.getScene('Cove').clock = 15; });
  await page.waitForTimeout(200);
  await shot('palawan-credits');
  const act = () => page.evaluate(() => globalThis.__game.scene.getScene('Cove').act);
  const onHome = async (when) => {
    const got = await page.waitForFunction(() => document.activeElement?.textContent === 'Sail home', null, { timeout: 5000 }).then(() => true, () => false);
    check(got, `"Sail home" has no keyboard focus ${when}. ROOT CAUSE: CoveScene still counts a key as down, or didn't ask for focus again. FIX: clear \`pressing\` whenever the scene can miss a key-up, and reset \`chosen\` while paused.`);
  };
  for (const key of ['Space', 'Enter', 'NumpadEnter']) {
    await page.evaluate(() => globalThis.__game.scene.getScene('Cove').roll());
    // Each further down() is a key repeat, as a keyboard sends while a key is held.
    const until = Date.now() + 15000;
    while (await act() === 'credits' && Date.now() < until) { await page.keyboard.down(key); await page.waitForTimeout(50); }
    for (let i = 0; i < 6; i++) { await page.keyboard.down(key); await page.waitForTimeout(50); }
    await page.keyboard.up(key);
    check(await act() === 'choice', `Skipping the credits with ${key} ended at "${await act()}", expected the choice. ROOT CAUSE: "Sail home" took focus while the key was still down, and its repeat pressed it. FIX: focus the choice only once every key in PRESS_KEYS is up.`);
    await onHome(`after skipping with ${key}`);
    if (key === 'NumpadEnter') break;
    await click('Stay a while');
  }
  await page.keyboard.press('Escape');
  await page.waitForTimeout(200);
  await page.keyboard.press('Escape');
  await onHome('after a pause');
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Fish Journal' }).focus();
  await page.keyboard.down('Enter');
  await scene('FishJournal');
  await page.keyboard.up('Enter'); // the Cove is paused by now, so it never hears this
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => !globalThis.__game.scene.isActive('FishJournal') && globalThis.__game.scene.isActive('Cove'));
  await page.keyboard.press('Escape');
  await onHome('after the Journal, opened with Enter');
  await page.getByRole('button', { name: 'Stay a while' }).focus();
  await page.keyboard.press('Space');
  await cove(() => globalThis.__game.scene.getScene('Cove').act === 'here');
  await page.evaluate(() => { globalThis.__game.scene.getScene('Cove').walk.x = 84; });
  await click(/^Sail home/);
  await scene('UpgradeShop');
  const home = await saved();
  check(progress(home) === progress(before), 'Coming home changed something besides the box and where Continue picks up.');
  await click(/^Head out/);
  await scene('Fishing');
}

/** Spec 10: the Harbor after the voyage, its keepsakes, a day with no clock and a night that grants a postcard's wish. */
async function goldenJourney({ page, scene, shot, click, url }) {
  const saved = () => page.evaluate(() => JSON.parse(localStorage.getItem('jeju-fishing-save-v1')));
  await page.goto(url);
  await scene('Title');
  await page.locator('.menu .tiny-sun').waitFor();
  await page.waitForTimeout(400);
  await shot('golden-title');
  await click(/^Continue/);
  await scene('UpgradeShop');
  await page.waitForFunction(() => globalThis.__game.scene.getScene('UpgradeShop').children.list.some((o) => o.texture?.key === 'harbor-dock-bg-late'));
  await openSheet(page, 'Customize');
  await page.getByRole('button', { name: 'Keepsakes', exact: true }).click();
  for (const price of ['$5,000', '$2,000', '$3,000']) await page.locator('.ks-buy', { hasText: price }).click();
  const after = await saved();
  check(after.money === 2400 && Object.values(after.keepsakes).every(Boolean), `Buying the keepsakes left $${after.money} and ${JSON.stringify(after.keepsakes)}, expected $2400 and all three.`);
  await page.waitForTimeout(300);
  await shot('golden-keepsakes');
  await page.keyboard.press('Escape');
  check(await page.locator('.ks-scrim').isHidden(), 'Escape left the keepsakes sheet open.');
  check(!await page.locator('.pier-scrim:not([hidden])').count(), 'Closing the keepsakes left the Customize sheet open. ROOT CAUSE: one sheet opened over another. FIX: close the first one on the way.');
  await harborChecks({ page, shot });
  await page.waitForTimeout(600);
  // Nothing in front of the window: the pier is drawn at 480 units across the canvas, and the panels are HTML over it.
  const hidden = await page.evaluate(() => {
    const c = globalThis.__game.canvas.getBoundingClientRect(), at = (x, y) => document.elementFromPoint(c.left + (x / 480) * c.width, c.top + (y / 270) * c.height);
    return [[204, 111], [222, 111], [204, 124], [222, 124]].filter(([x, y]) => at(x, y)?.closest('.glass'));
  });
  check(!hidden.length, `Something covers the boathouse window at ${JSON.stringify(hidden)}. FIX: keep the Harbor's panels clear of PANE in src/ui/ending/evening.ts.`);
  await shot('golden-harbor');

  await click(/^Head out/);
  await scene('Transition');
  await page.waitForTimeout(500);
  await shot('golden-morning');
  await page.keyboard.press('Space');
  await scene('Fishing');
  await page.locator('.pc-today').waitFor();
  await page.waitForTimeout(500);
  const paper = await page.evaluate(() => { const r = document.querySelector('.gazette').getBoundingClientRect(); return [Math.round(r.top), Math.round(innerHeight - r.bottom)]; });
  check(Math.min(...paper) >= 0, `The Gazette runs off the screen: ${paper} px left above and below. ROOT CAUSE: the postcard made it taller. FIX: fit() in src/ui/ending/paper.ts.`);
  await click('Album');
  check(await page.locator('.pc-card').count() === 1, 'The album does not show the one card kept.');
  await footersInPlace(page, 'the postcard album');
  await shot('golden-album');
  await page.keyboard.press('Escape');
  check(await page.locator('.pc-album').count() === 0, 'Escape left the album open.');
  await page.keyboard.press('KeyT');
  await page.waitForTimeout(300);
  await shot('golden-gazette');
  await page.keyboard.press('Space');
  await page.waitForFunction(() => globalThis.__game.scene.getScene('Fishing').mode === 'ready');
  await page.waitForTimeout(400);
  await shot('golden-slow-tide');
  // Four minutes of play, well past the longest day.
  const sea = await page.evaluate(() => {
    const s = globalThis.__game.scene.getScene('Fishing');
    let now = s.time.now;
    for (let i = 0; i < 240 * 20; i++) s.sys.step(now += 50, 50);
    return { mode: s.mode, atSea: Math.round(s.sea.atSea), clock: document.querySelector('.fh-clock').getClientRects().length, end: document.querySelector('.fh-end__label').textContent, wish: document.querySelector('.fh-wish').textContent };
  });
  check(sea.mode === 'ready' && sea.atSea >= 239 && sea.clock === 0 && sea.end === 'End day' && sea.wish.startsWith('Ha-neul'), `Slow tide after four minutes: ${JSON.stringify(sea)}, expected a day still going, with no clock, an End day button and the wish.`);
  await page.evaluate(() => { const s = globalThis.__state; s.specialOrders.orders = []; s.caught = []; for (const id of ['sardine', 'anchovy', 'croaker']) s.addCatch(id); });
  await click('End day');
  check(await page.locator('.ask-card').count() === 0, 'Slow tide asked before ending a day that has no clock. FIX: endDayQuestion() in src/systems/LeavingDay.ts.');

  await scene('CoolerSelect');
  await click(/Auto-Pack/);
  await page.waitForFunction(() => { const c = globalThis.__game.scene.getScene('CoolerSelect'); return !c.busy && c.pieces.every((p) => p.at); });
  await page.locator('.cl-leave').click();
  await scene('Transition');
  await page.keyboard.press('Space');
  await scene('Cooking');
  await page.waitForFunction(() => globalThis.__game.scene.getScene('Cooking').seats.some(Boolean));
  await page.locator('.cook-ticket:not([hidden])').first().click({ position: { x: 20, y: 40 } });
  await page.waitForFunction(() => {
    const s = globalThis.__game.scene.getScene('Cooking'), slot = s.grill.slots[0], order = s.seats[slot.seat]?.order;
    if (!order || !slot.fish) return false;
    order.doneness = 'Well-Blackened';
    Object.assign(slot, { cook: 72, seasoning: order.seasoning, topping: order.topping });
    s.grill.temp = 35;
    return true;
  });
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => globalThis.__state.served.length === 1);
  await page.evaluate(() => globalThis.__game.scene.getScene('Cooking').finish());
  await scene('NightSummary');
  await page.locator('.nt-fact').waitFor();
  const { postcards, day } = await saved();
  check(day === 65 && postcards.granted && postcards.album.length === 2, `After a night at the grill the save has day ${day} and ${JSON.stringify(postcards)}, expected day 65 and Ha-neul's card in the album.`);
  await page.waitForTimeout(1000);
  await shot('golden-night');
  await click('Visit the shop');
  await scene('UpgradeShop');
}

/** True once a plate has landed at the truck and its rating, tips and any award are off the screen. */
const TRUCK_CLEAR = `!document.querySelector('.award') && !globalThis.__game.scene.getScene('FoodTruck').children.list.some((o) => o.type === 'Container' && o.visible && o.depth >= 30)`;

/** A tournament from the pier: one rally by real keys, the rest played out fast, the cup at the Harbor, then the next day's paid match. */
async function volleyJourney({ page, scene, shot, click, url }) {
  const toBeach = async () => {
    await openSheet(page, 'Mini-Games');
    await page.locator('.pier-row', { hasText: 'Beach volleyball' }).getByRole('button').click();
    await scene('Volleyball');
    await page.locator('.vb-main').waitFor();
    await page.waitForTimeout(500); // the card settles
  };
  const phase = (p) => page.waitForFunction((want) => globalThis.__game.scene.getScene('Volleyball').phase === want, p);
  // Plays on with Perfect hits, faster than real time, to the match card.
  const finish = async (leaveEarly = false) => {
    const atOnce = await page.evaluate(() => {
      const s = globalThis.__game.scene.getScene('Volleyball'), m = s.match;
      for (let i = 0; i < 60_000 && s.phase === 'play'; i++) {
        if (m.phase === 'serve' || (m.yours && m.closing <= 0.02)) s.press();
        m.walkTo(m.yours ? m.ball.to.x : null);
        s.tell(m.update(1 / 60));
      }
      const { volleyball: { paidDay, titles, cup }, money } = JSON.parse(localStorage.getItem('jeju-fishing-save-v1'));
      return JSON.stringify([money, paidDay, titles, cup]);
    });
    // Escape between the last point and the card must not undo the match.
    if (leaveEarly) await page.keyboard.press('Escape');
    await phase('result');
    await page.waitForTimeout(600);
    const after = await page.evaluate(() => {
      const { match, mode } = globalThis.__game.scene.getScene('Volleyball'), { volleyball, money } = globalThis.__state;
      return { mode, score: match.score, stars: match.stars, winner: match.winner, volleyball, money };
    });
    const shown = JSON.stringify([after.money, after.volleyball.paidDay, after.volleyball.titles, after.volleyball.cup]);
    check(atOnce === shown, `The save held ${atOnce} as the last point landed, but the card showed ${shown}. ROOT CAUSE: the result was saved when its card opened, so closing the game before that lost it. FIX: save it in VolleyballScene.finish().`);
    return after;
  };
  const fits = async (what) => {
    const out = await page.evaluate(() => {
      const c = globalThis.__game.canvas.getBoundingClientRect(), b = document.querySelector('.vb-result, .vb-menu').getBoundingClientRect();
      return b.top < c.top - 1 || b.bottom > c.bottom + 1;
    });
    check(!out, `The ${what} is taller than the screen. FIX: see volleyballOverlay.css.`);
  };

  await page.goto(url);
  await scene('Title');
  await click(/Continue/);
  await scene('UpgradeShop');
  await toBeach();
  await footersInPlace(page, 'the volleyball card');
  await page.locator('.vb-main').click();
  await phase('play');

  // By real keys. The clock stops at each moment that matters, so a slow computer can't miss a ring.
  const next = () => page.waitForFunction(() => {
    const s = globalThis.__game.scene.getScene('Volleyball'), m = s.match;
    if (m.score.us > 0 || s.phase !== 'play') return 'done';
    if (m.phase === 'serve') return 'serve';
    if (!m.yours) return null;
    const dx = m.ball.to.x - m.players.you.x;
    let does = null;
    if (m.closing <= 0.05) does = 'hit';
    else if (Math.abs(dx) > 8) does = dx > 0 ? 'd' : 'a';
    else if (m.closing <= 0.45 && !globalThis.__rally) does = 'look';
    if (does === 'hit' || does === 'look') globalThis.__game.loop.sleep();
    return does;
  }, null, { polling: 'raf' }).then((v) => v.jsonValue());
  let held = null;
  const hold = async (key) => {
    if (key === held) return;
    if (held) await page.keyboard.up(held);
    if (key) await page.keyboard.down(key);
    held = key;
  };
  for (let does = await next(); does !== 'done'; does = await next()) {
    await hold(does === 'a' || does === 'd' ? does : null);
    if (does === 'look') {
      await page.evaluate(() => { globalThis.__rally = true; });
      await shot('volleyball-rally');
    }
    if (does === 'serve' || does === 'hit') await page.keyboard.press('Space');
    if (does === 'hit' || does === 'look') await page.evaluate(() => globalThis.__game.loop.wake());
  }
  await hold(null);
  const rally = await page.evaluate(() => {
    const { match } = globalThis.__game.scene.getScene('Volleyball');
    return { us: match.score.us, perfects: match.perfects, looked: globalThis.__rally };
  });
  check(rally.us === 1 && rally.perfects > 0 && rally.looked, `A rally by real keys ended as ${JSON.stringify(rally)}, expected a point with Perfect hits.`);

  const quarter = await finish();
  check(quarter.winner === 'us' && quarter.volleyball.cup.won === 1, `Perfect hits in the quarter-final gave ${JSON.stringify(quarter)}, expected a win.`);
  await fits('tournament board');
  await footersInPlace(page, 'the tournament board');
  await shot('volleyball-bracket');
  await click('Back to harbor');
  await scene('UpgradeShop');
  await page.locator('.pier-row', { hasText: 'Beach volleyball' }).getByRole('button').click();
  await scene('Volleyball');
  const resume = await page.locator('.vb-main').innerText();
  check(/semi-final/i.test(resume), `After a break the main button says "${resume}", expected the semi-final.`);
  for (const round of [2, 3]) {
    await page.locator('.vb-main').click();
    await phase('play');
    const r = await finish(round === 3);
    check(r.volleyball.cup.won === round, `Round ${round} of the tournament gave ${JSON.stringify(r)}, expected a win.`);
    if (round === 3) check(r.volleyball.titles === 1 && r.money === quarter.money + 200, `Winning the tournament gave ${JSON.stringify(r)}, expected one title and $200.`);
  }
  await fits('champions\' card');
  await click('Back to harbor');
  await scene('UpgradeShop');
  await closeSheet(page);
  await page.waitForTimeout(600);
  const dock = await page.evaluate(() => {
    const drawn = globalThis.__game.scene.getScene('UpgradeShop').children.list.filter((o) => o.visible).map((o) => o.texture?.key);
    return ['harbor-dock-cup', 'harbor-dock-banner'].filter((k) => drawn.includes(k));
  });
  check(dock.length === 2, `The champions' Harbor on a tournament day shows only ${JSON.stringify(dock)}. FIX: see placeHarborCup() in harborCup.ts.`);
  const hangs = await page.evaluate(() => {
    const c = globalThis.__game.canvas.getBoundingClientRect(), banner = globalThis.__game.scene.getScene('UpgradeShop').children.list.find((o) => o.texture?.key === 'harbor-dock-banner');
    return { words: c.top + (banner.y + 4) * (c.height / 270), head: document.querySelector('.head-pill--name').getBoundingClientRect().bottom };
  });
  check(hangs.head <= hangs.words, `The header's lower edge (${Math.round(hangs.head)}px) covers the tournament banner's words, which start at ${Math.round(hangs.words)}px. FIX: BANNER_AT in harborCup.ts.`);
  await shot('volleyball-trophy');

  await page.evaluate(() => { globalThis.__state.advanceDay(); });
  await toBeach();
  const before = await page.evaluate(() => globalThis.__state.money);
  await page.locator('.vb-main').click();
  await phase('play');
  const paid = await finish();
  check(paid.mode === 'paid' && paid.stars === 3 && paid.money === before + 45, `A paid match with Perfect hits gave ${JSON.stringify(paid)} from $${before}, expected three stars and $45.`);
  await fits('match card');
  await shot('volleyball-card');

  // Touch: the shadow is touched as soon as the ball is on its way, then the sand again as the ring closes.
  await page.locator('.vb-friendly').click();
  await phase('play');
  const touched = await page.evaluate(() => {
    const s = globalThis.__game.scene.getScene('Volleyball'), m = s.match, cv = globalThis.__game.canvas, r = cv.getBoundingClientRect();
    const touch = (x) => cv.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerType: 'touch', clientX: r.left + ((x + 240) / 480) * r.width, clientY: r.top + r.height * 0.8 }));
    touch(-60);
    const served = m.phase === 'rally';
    for (let i = 0; i < 6000 && !m.yours; i++) { if (m.phase === 'serve') touch(-60); s.tell(m.update(1 / 60)); }
    const to = m.ball.to.x, them = m.score.them;
    for (let i = 0; i < 600 && m.yours && m.closing > 0.02; i++) { if (i % 5 === 0 && m.closing > 0.4) touch(to); m.walkTo(s.point); s.tell(m.update(1 / 60)); }
    const waited = m.yours && m.score.them === them;
    touch(to);
    return { served, waited, perfects: m.perfects };
  });
  check(touched.served && touched.waited && touched.perfects > 0, `Playing by touch gave ${JSON.stringify(touched)}. ROOT CAUSE: touching the sand to move also swung at the ball. FIX: the pointerdown handler in VolleyballScene.bindInput() swings for a finger only when match.inTime.`);
  await page.keyboard.press('Escape'); // back to the menu
  await phase('menu');
  await page.keyboard.press('Escape');
  await scene('UpgradeShop');
}

/** The first festival: the Harbor, a festival fish on the line, one platter by real clicks at the truck, then its fireworks. */
async function festivalJourney({ page, scene, shot, click, url }) {
  const exact = (name) => page.getByRole('button', { name, exact: true }).click();
  await page.goto(url);
  await scene('Title');
  await click(/Continue/);
  await scene('UpgradeShop');
  const sign = await page.locator('.fest-sign').innerText();
  check(sign.includes('Tonight: Jeju Night Market'), `The Harbor's festival sign reads "${sign}" on Day 12, expected "Tonight: Jeju Night Market".`);
  await page.waitForTimeout(600);
  await shot('festival-harbor');

  // The day before has the fullest paper: the festival, the longer day and a Trending Fish.
  for (const [day, text] of [[11, 'The Jeju Night Market comes tomorrow'], [12, 'Tonight: Jeju Night Market']]) {
    await page.evaluate((d) => { const m = globalThis.__game.scene; globalThis.__state.day = d; for (const s of m.getScenes(true)) m.stop(s.scene.key); m.start('Fishing'); }, day);
    await scene('Fishing');
    await page.waitForTimeout(600); // the paper unfolds
    const paper = await page.evaluate(() => {
      const r = document.querySelector('.gazette').getBoundingClientRect(), c = globalThis.__game.canvas.getBoundingClientRect();
      return { festival: document.querySelector('.gz-festival')?.textContent, fits: r.top >= c.top && r.bottom <= c.bottom };
    });
    check(paper.festival === text && paper.fits, `The Gazette on Day ${day} is ${JSON.stringify(paper)}, expected "${text}" on a page that fits. ROOT CAUSE: the festival line is missing, or makes the paper too tall. FIX: see gazetteCard() in gazette.ts.`);
    if (day === 11) await shot('festival-gazette');
  }
  await page.keyboard.press('Space'); // close the briefing
  await page.waitForFunction(() => globalThis.__game.scene.getScene('Fishing').mode === 'ready');
  await page.keyboard.down('Space');
  await page.waitForFunction(() => globalThis.__game.scene.getScene('Fishing').mode === 'sinking');
  const visitors = await page.evaluate(() => {
    const s = globalThis.__game.scene.getScene('Fishing'), all = s.fish.filter((f) => f.festival), [first] = all;
    s.weather.plan = null;
    if (!first) return [];
    // Everything else swims clear of the line, and one festival fish waits below the hook.
    for (const f of s.fish) if (f !== first && Math.abs(f.sprite.x - s.hookX) < 90) f.sprite.x = s.hookX + 150;
    first.sprite.x = s.hookX;
    first.baseY = s.hookY + 120;
    first.speed = 0;
    return all.map((f) => f.species);
  });
  check(visitors.length >= 1 && visitors.length <= 3 && visitors.every((id) => ['moonlit-filefish', 'lantern-squid'].includes(id)), `Festival fish on a Night Market day: ${JSON.stringify(visitors)}, expected 1 to 3 of its own.`);
  await page.waitForFunction(() => { const s = globalThis.__game.scene.getScene('Fishing'); return s.mode === 'fighting' && s.minigame; });
  await page.keyboard.up('Space');
  await page.waitForTimeout(500);
  await shot('festival-fish');
  const line = await page.evaluate(() => { const s = globalThis.__game.scene.getScene('Fishing'), id = s.hooked?.species; s.minigame.result = 'caught'; return id; });
  check(visitors.includes(line), `The fish on the line is ${line}, not a festival fish.`);
  await page.waitForFunction((id) => globalThis.__state.caught.some((f) => f.species === id), line);
  await page.waitForFunction(() => globalThis.__game.scene.getScene('Fishing').mode === 'ready');
  await endDayWithFish({ page, click }, [line, ...EVERYDAY_FISH]);

  await scene('CoolerSelect');
  await click(/Auto-Pack/);
  await page.waitForFunction(() => { const c = globalThis.__game.scene.getScene('CoolerSelect'); return !c.busy && c.pieces.every((p) => p.at); });
  await page.locator('.cl-leave').click();
  await scene('Transition');
  await page.keyboard.press('Space');
  await scene('FoodTruck');
  await click(/Quick bake/);
  await page.waitForFunction(() => { const s = globalThis.__game.scene.getScene('FoodTruck'); return s.serving && s.night.seats.some((g) => g?.platter); });
  // The longest sauce and garnish names, so the ticket's width gets tested along with the dishes on it.
  const seat = await page.evaluate(() => {
    const { seats } = globalThis.__game.scene.getScene('FoodTruck').night, at = seats.findIndex((g) => g?.platter);
    for (const d of seats[at].platter.dishes) Object.assign(d.order, { sauce: 'Gochujang Mayo', garnish: 'Pickles' });
    return at;
  });
  const ticket = `.truck-ticket.seat-${seat}`;
  await page.locator(ticket).click({ position: { x: 20, y: 40 } });
  await platterFits(page, '.truck-ticket', 'truckOverlay');
  const served = () => page.evaluate(() => globalThis.__state.served.length);
  const build = async () => {
    const n = await served();
    await exact('Add filling');
    await exact('Gochujang Mayo');
    await exact('Pickles');
    await exact('Serve');
    await page.waitForFunction((was) => globalThis.__state.served.length === was + 1, n);
  };
  const records = () => page.evaluate(() => Object.fromEntries(Object.entries(globalThis.__state.journal.stats).map(([id, s]) => [id, s.bestPlatePayout ?? 0])));
  const old = await records();
  const dishes = await page.locator(`${ticket} .platter__dish`).count();
  await page.locator(`${ticket} .platter__dish`).last().click(); // any order: start from the last one
  await build();
  const now = await records(), first = await page.evaluate(() => globalThis.__state.served[0].species);
  const beaten = Object.keys(now).filter((id) => now[id] !== (old[id] ?? 0));
  check(beaten.join() === first, `Serving a ${first} from a platter changed the best-plate record of ${JSON.stringify(beaten)}. ROOT CAUSE: the scene read the guest's order after it moved on to the next dish. FIX: read plate.guest.order in FoodTruckScene.serve().`);
  await page.waitForFunction(TRUCK_CLEAR);
  await shot('festival-platter');
  check(await page.locator(`${ticket} .platter__dish.is-done`).count() === 1, 'A finished dish is not ticked off on its platter ticket.');
  while (await served() < dishes) await build();
  // The last dish of the platter sends up the show. It is over before the plate's rating, its tips and any awards leave the picture, so
  // the picture is of one more round, stepped by hand: a slow computer can't miss the moment.
  await page.waitForFunction(() => globalThis.__game.scene.getScene('FoodTruck').festival.fireworks.sky.bursts.length > 0);
  await page.waitForFunction(TRUCK_CLEAR);
  const lit = await page.evaluate((clear) => {
    const g = globalThis.__game, { fireworks } = g.scene.getScene('FoodTruck').festival, { sky } = fireworks;
    g.loop.sleep();
    for (let i = 0, now = g.loop.time; i < 60 * 30; i++) {
      if (sky.bursts.every((b) => b.at + b.life < sky.t)) fireworks.launch();
      g.step(now += 1000 / 60, 1000 / 60);
      if ((0, eval)(clear) && sky.live.length >= 2 && sky.live.some((l) => l.k > 0.1 && l.k < 0.5)) return true;
    }
    return false;
  }, TRUCK_CLEAR);
  check(lit, 'Half a minute of fireworks over the Food Truck never had two bursts open in a clear picture. ROOT CAUSE: the show is too thin, or something never leaves the screen. FIX: FIREWORKS in festivalData.ts, or what TRUCK_CLEAR finds.');
  await shot('festival-fireworks');
  await page.evaluate(() => globalThis.__game.loop.wake());
  const night = await page.evaluate(() => { const { served: plates, ledger } = globalThis.__state; return { served: plates, ledger }; }), paid = night.ledger.platters;
  check(paid.count === 1 && paid.tipEarned > 0, `A perfect platter put ${JSON.stringify(paid)} on the receipt, expected one with a bonus.`);

  // The same platters on the other two locations' tickets.
  for (const [key, tag, file, day] of [['Cooking', '.cook-ticket', 'cookingOverlay', 12], ['Sushi', '.sushi-tag', 'sushiOverlay', SURF_DAY]]) {
    await page.evaluate(([k, d]) => {
      const g = globalThis.__game;
      globalThis.__state.day = d;
      for (const s of g.scene.getScenes(true)) if (s.scene.key !== k) g.scene.stop(s.scene.key);
      g.scene.start(k);
    }, [key, day]);
    await scene(key);
    await page.waitForFunction((k) => { const s = globalThis.__game.scene.getScene(k); return (s.night?.seats ?? s.seats).some((g) => g?.platter); }, key);
    await page.waitForTimeout(600);
    await platterFits(page, tag, file);
    await shot(`festival-${key.toLowerCase()}`);
  }

  // Closing up after at least one plate ends the festival with a last show over the Night Summary.
  await page.evaluate((truck) => { const m = globalThis.__game.scene; Object.assign(globalThis.__state, truck); m.stop('Sushi'); m.start('NightSummary'); }, night);
  await scene('NightSummary');
  // Tonight's trophy notes come first and can outlast the show, so the picture is of one more round.
  await page.waitForFunction(() => globalThis.__game.scene.getScene('NightSummary').fireworks.sky.t > 0.3 && !document.querySelector('.award'), null, { timeout: 60000 });
  await page.evaluate(() => globalThis.__game.scene.getScene('NightSummary').fireworks.launch());
  // The panels are in and the total has counted up (0.9 s) before the picture.
  await page.waitForFunction(() => {
    const { sky } = globalThis.__game.scene.getScene('NightSummary').fireworks;
    const moving = document.getAnimations().some((a) => a.playState === 'running' && a.effect.getTiming().iterations !== Infinity);
    return sky.t > 1.1 && !moving && !document.querySelector('.award') && sky.live.length >= 2;
  }, null, { polling: 'raf' });
  await shot('festival-closing');
  const festivals = await page.evaluate(() => globalThis.__state.festivals);
  check(festivals.surf === 1, `A Surf Festival night with plates served was counted as ${JSON.stringify(festivals)}.`);
}

/** Every platter ticket keeps its text and dishes inside, at every UI Scale, in this computer's font and in a wider one. */
async function platterFits(page, ticket, file) {
  // The longest name, the most dishes and the ×2 tag for a craved fish, whoever came tonight and whatever they ordered.
  await page.evaluate(() => {
    globalThis.__state.craves = () => true;
    const s = globalThis.__game.scene.getScenes(true).find((o) => o.night?.seats ?? o.seats);
    for (const g of s.night?.seats ?? s.seats) if (g?.platter) g.name = 'Captain Moon';
  });
  await page.waitForFunction((sel) => [...document.querySelectorAll(`${sel}:not([hidden])`)].some((t) => t.textContent.includes('Captain Moon') && t.textContent.includes('×2')), ticket);
  await page.evaluate((sel) => {
    for (const p of document.querySelectorAll(`${sel}:not([hidden]) .platter`)) while (p.children.length < 3) p.append(Object.assign(p.children[0].cloneNode(true), { title: 'extra' }));
  }, ticket);
  let wideFont = null;
  for (let i = 0; i < UI_SCALES * 2; i++) {
    const wide = i >= UI_SCALES;
    if (i === UI_SCALES) wideFont = await page.addStyleTag({ content: `${ticket}, ${ticket} * { font-family: 'DejaVu Sans', sans-serif !important; letter-spacing: 0.08em; }` });
    await nextUiScale(page);
    const bad = [...await cutOff(page, `${ticket}:not([hidden]) *`), ...await page.evaluate((sel) => [...document.querySelectorAll(`${sel}:not([hidden])`)].flatMap((t) => {
      const box = t.getBoundingClientRect(), chips = [...t.querySelectorAll('.platter__dish')].map((c) => c.getBoundingClientRect());
      const platter = t.querySelector('.platter');
      return platter?.scrollWidth > platter?.clientWidth || chips.some((c) => c.left < box.left || c.right > box.right || c.top < box.top || c.bottom > box.bottom) ? [`dishes outside "${t.innerText.replace(/\s+/g, ' ')}"`] : [];
    }), ticket)];
    check(!bad.length, `A platter ticket doesn't fit at UI Scale step ${i % UI_SCALES}${wide ? ' in a wide font' : ''}: ${JSON.stringify(bad)}. ROOT CAUSE: the dishes leave too little room on the ticket's top line. FIX: let the dishes narrow in platterChips.css, or shorten that line in ${file}.ts.`);
  }
  await wideFont.evaluate((tag) => tag.remove());
  await page.evaluate(() => {
    delete globalThis.__state.craves;
    document.querySelectorAll('.platter__dish[title="extra"]').forEach((d) => d.remove());
  });
}

/** A truck the player painted: coral over canola, tea green and navy, with its rust sanded off. Only rows 11 to 55 are truck, so navy covers five of them. */
const PAINTED_TRUCK = (() => {
  const to565 = (c) => (((c >> 19) & 31) << 11) | (((c >> 10) & 63) << 5) | ((c >> 3) & 31), art = Buffer.alloc(128 * 64 * 2);
  for (let i = 0; i < 128 * 64; i++) { const y = i >> 7; art.writeUInt16LE(to565(y < 42 ? 0xe25a4c : y < 48 ? 0xf2cc3c : y < 51 ? 0x4f9a55 : 0x2f4f92), i * 2); }
  return { art: art.toString('base64'), wear: Buffer.alloc(128 * 8).toString('base64') };
})();

/** v14 save: match the boat to the painted truck, add a stroke by hand, and fly the flag in the Harbor. */
async function boatJourney({ page, scene, shot, click, url }) {
  const exact = (name) => page.getByRole('button', { name, exact: true }).click();
  const tab = (name) => page.getByRole('tab', { name }).click();
  await page.goto(url);
  await scene('Title');
  await click(/^Continue/);
  await scene('UpgradeShop');
  await openSheet(page, 'Customize');
  await exact('Boat Look');
  await scene('BoatCustomize');
  await footersInPlace(page, 'Boat Look');
  const money = await page.evaluate(() => globalThis.__state.money);
  await tab('Hull');
  await exact('Match your truck');
  const shelf = await page.getByRole('group', { name: 'Color' }).getByRole('button').evaluateAll((b) => b.slice(0, 4).map((e) => e.getAttribute('aria-label')));
  check(shelf.join() === 'Coral,Canola,Navy,Tea green', `Matching the truck put ${shelf} first on the shelf, expected Coral, Canola, Navy, Tea green. ROOT CAUSE: mainPaints() counts something other than the paint. FIX: src/systems/BoatMatch.ts.`);
  await exact('Paint to match');
  await footersInPlace(page, 'the boat studio');
  // One stroke by hand along the hull, and the same drag over the cabin's windows, which must miss.
  const at = await page.evaluate(() => { const r = globalThis.__game.canvas.getBoundingClientRect(); return { x: r.x, y: r.y, k: r.width / 480 }; });
  const drag = async (y) => { await page.mouse.move(at.x + 110 * at.k, at.y + y * at.k); await page.mouse.down(); await page.mouse.move(at.x + 260 * at.k, at.y + y * at.k, { steps: 8 }); await page.waitForTimeout(80); await page.mouse.up(); await page.waitForTimeout(150); };
  const art = () => page.evaluate(() => JSON.stringify(globalThis.__game.scene.getScene('BoatCustomize').studio.art));
  await click('Medium brush');
  const matched = await art();
  await drag(96);
  check(await art() === matched, 'A stroke over the cabin windows painted the hull. ROOT CAUSE: hullTones() lets paint land off the hull. FIX: src/ui/boat/boatModels.ts.');
  await page.getByRole('group', { name: 'Color' }).getByRole('button', { name: 'Shell white', exact: true }).click();
  await drag(136);
  check(await art() !== matched, "A stroke along the hull left no paint. ROOT CAUSE: BoatStudio's hand and the drawn hull disagree about where it is. FIX: local() and berth in src/ui/paint/boatStudio.ts.");
  await exact('Back to harbor');
  await page.getByRole('dialog', { name: 'Leave without saving?' }).waitFor();
  await footersInPlace(page, 'the boat studio\'s question');
  await exact('Keep painting');
  await exact('Undo');
  check(await art() === matched, 'Undo did not take back the stroke.');
  await exact('Save look');
  const kept = await page.evaluate(() => { const s = JSON.parse(localStorage.getItem('jeju-fishing-save-v1')); return { art: JSON.stringify({ hullArt: s.boatArt[s.boatLevel], flag: s.flag }), money: s.money }; });
  check(kept.art === matched && kept.money === money, 'Save look did not put the hull and flag in the save, or it charged for them.');
  await page.mouse.move(at.x + 20 * at.k, at.y + 20 * at.k);
  await page.waitForTimeout(300);
  await shot('boat-hull-flag');
  await exact('Back to harbor');
  await scene('UpgradeShop');
  const moored = await page.evaluate(() => { const { hullArt, flag } = globalThis.__game.scene.getScene('UpgradeShop').dock.boat.look; return JSON.stringify({ hullArt, flag }); });
  check(moored === matched, 'The boat at the dock does not wear the hull and flag that were saved.');
}

/** v14 save: a treat, the laser, a belly rub, a shell in the morning, a fish at the bowl and a chase at the grill. */
async function catJourney({ page, scene, shot, click, url }) {
  const go = async (x, y, steps = 1) => {
    const at = await page.evaluate(() => { const r = globalThis.__game.canvas.getBoundingClientRect(); return { x: r.x, y: r.y, k: r.width / 480 }; });
    await page.mouse.move(at.x + x * at.k, at.y + y * at.k, { steps });
  };
  /** Wait until the cat in scene `key` is doing one of `acts`, `sec` into it. With `name`, take that very frame's picture. */
  const doing = async (key, acts, sec = 0, name = '') => {
    await page.waitForFunction(([k, list, at, stop]) => {
      const c = globalThis.__game.scene.getScene(k).catPlay.chase;
      if (!list.includes(c.act) || c.t < at) return false;
      if (stop) globalThis.__game.loop.sleep();
      return true;
    }, [key, acts, sec, Boolean(name)], { polling: 'raf' });
    if (!name) return;
    await shot(name);
    await page.evaluate(() => globalThis.__game.loop.wake());
  };
  const care = () => page.evaluate(() => { const s = globalThis.__state; return { money: s.money, ...s.catCare }; });

  await page.goto(url);
  await scene('Title');
  await page.evaluate(() => { globalThis.__catMode = 3; }); // both cats sit in the clear
  await click(/Continue/);
  await scene('UpgradeShop');
  const start = await care();
  check(start.bond === 0 && start.treats === 3, `An older save starts with ${start.bond} bond points and ${start.treats} treats, expected 0 and 3.`);
  await cookAt(page, 'Beach Grill');

  await click('How your cat is doing');
  await click(/^Treats, Buy for/);
  await closeSheet(page);
  const bought = await care();
  check(bought.treats === 4 && bought.money === start.money - 3, `Buying a treat left ${bought.treats} treats and $${bought.money}, expected 4 and $${start.money - 3}.`);
  await page.locator('.cat-btn--treat').click();
  await doing('UpgradeShop', ['eat'], 0.45, 'cat-treat');
  const fed = await care();
  check(fed.treats === 3 && fed.bond === 2 && fed.today.food, `After a treat the cat has ${JSON.stringify(fed)}, expected 3 treats, 2 bond points and food today.`);

  await doing('UpgradeShop', ['happy']);
  await page.keyboard.press('v');
  await page.keyboard.press('v');
  await openSheet(page, 'Mini-Games');
  await page.keyboard.press('v');
  check(!await page.evaluate(() => globalThis.__game.scene.getScene('UpgradeShop').catPlay.laser), 'V switched the laser on behind the Activities sheet. ROOT CAUSE: live() in UpgradeShopScene.ts misses an open sheet. FIX: list it in `sheets` in shopOverlay.ts.');
  await page.keyboard.press('Escape');
  await page.keyboard.press('v');
  const strip = await page.evaluate(() => globalThis.__game.scene.getScene('UpgradeShop').catPlay.spot.strip);
  for (let n = 0; n < 3; n++) {
    await go(n % 2 ? strip.x1 - 14 : strip.x0 + 14, 170, 8);
    if (n === 2) await doing('UpgradeShop', ['pounce'], 0.12, 'cat-laser-harbor');
    await page.waitForFunction((had) => globalThis.__game.scene.getScene('UpgradeShop').catPlay.chase.pounces > had, n);
  }
  const played = await care();
  check(played.today.play && played.bond === 4, `Three pounces after real pointer moves gave ${JSON.stringify(played)}, expected play today and 4 bond points.`);
  await page.keyboard.press('v');
  await doing('UpgradeShop', ['sit', 'trot', 'routine']);
  const him = await page.evaluate(() => { const b = globalThis.__game.scene.getScene('UpgradeShop').dock.cats.info().hitboxes.tom; return [b.x + b.w / 2, b.y + b.h / 2]; });
  await go(...him);
  await page.mouse.down();
  await doing('UpgradeShop', ['belly'], 0.5, 'cat-belly-rub');
  await page.mouse.up();
  check((await care()).bond === 5, 'A belly rub did not add its bond point.');
  await toysNamed({ page, shot });
  await fetchByMouse({ page, shot });
  check((await care()).bond === 5, 'Fetch after the laser counted as play twice in one day.');

  // Tomorrow's gift is a roll of the day's own dice, so a shell is wrapped for it here.
  await page.evaluate(() => { const s = globalThis.__state; s.catCare.rolledDay = s.day; s.catCare.gift = { day: s.day, kind: 'shell', shell: 1, cash: 0, given: false }; });
  await page.locator('.head-out').click();
  await page.waitForFunction(() => {
    const s = globalThis.__game.scene.getScene('Transition');
    if (!s.scene.isActive() || s.t < 1.25) return false;
    globalThis.__game.loop.sleep();
    return true;
  }, null, { polling: 'raf' });
  await shot('cat-gift');
  await page.evaluate(() => globalThis.__game.loop.wake());
  await page.keyboard.press('Space');
  await scene('Fishing');
  check((await care()).shells.join() === '1', 'Skipping the morning lost the shell. ROOT CAUSE: the gift is handed over when the scene ends. FIX: call takeGift() in TransitionScene.create().');
  await page.keyboard.press('Space'); // close the briefing
  await page.waitForFunction(() => globalThis.__game.scene.getScene('Fishing').mode === 'ready');
  await endDayWithFish({ page, click });

  await scene('CoolerSelect');
  await page.waitForFunction(() => !globalThis.__game.scene.getScene('CoolerSelect').busy);
  const before = await page.evaluate(() => {
    const p = globalThis.__game.scene.getScene('CoolerSelect').pieces.find((q) => q.f.tier === 1);
    globalThis.__state.catCare.today.food = false; // he had today's meal at the Harbor
    return { caught: globalThis.__state.caught.length, at: [p.c.x + p.size / 2, p.c.y + p.size / 2] };
  });
  await go(...before.at);
  await page.mouse.down();
  await go(262, 226, 10);
  await page.waitForTimeout(250);
  await shot('cat-bowl');
  await page.mouse.up();
  await page.waitForFunction((n) => globalThis.__state.caught.length === n - 1 && globalThis.__state.catCare.today.food, before.caught);
  await click(/Auto-Pack/);
  await page.waitForFunction(() => { const c = globalThis.__game.scene.getScene('CoolerSelect'); return !c.busy && c.pieces.every((p) => p.at); });
  await page.locator('.cl-leave').click();
  await scene('Transition');
  await page.keyboard.press('Space');

  await scene('Cooking');
  await page.waitForFunction(() => globalThis.__game.scene.getScene('Cooking').seats.some(Boolean));
  await findCat(page, 'Cooking');
  await page.keyboard.press('v');
  await go(352, 112, 6);
  await doing('Cooking', ['pounce']);
  await go(284, 112, 6);
  await doing('Cooking', ['chase'], 0.35, 'cat-laser-grill');
}

/** Spec 10, part 2: an older save's one note, the Trophies tab, and a trophy's note at the Night Summary. */
async function trophyJourney({ page, scene, shot, click, url }) {
  const notes = page.locator('.award--trophy');
  await page.goto(url);
  await scene('Title');
  await click(/Continue/);
  await scene('UpgradeShop');
  await notes.waitFor();
  check(/\d+ trophies already earned/.test(await notes.innerText()) && await notes.count() === 1, `The older save's note says ${JSON.stringify(await notes.allInnerTexts())}.`);
  await notes.waitFor({ state: 'detached' });
  check(await page.evaluate(() => { const s = JSON.parse(localStorage.getItem('jeju-fishing-save-v1')); return s.version === 20 && Object.keys(s.trophies).length > 0; }), 'The trophies an older save was given are not in the save, so the note would come again. FIX: save in continueGame() in TitleScene.ts.');

  await page.evaluate(() => {
    const s = globalThis.__state;
    Object.assign(s.trophyCounts, { flips: 11, packedNights: 6, pours: 25, petDays: 4, weather: ['fog', 'squall'], trending: 7, photos: 9 });
    s.starStreak = s.bestStarStreak = 2;
  });
  await click('Fish Journal');
  await scene('FishJournal');
  await page.keyboard.press('6');
  await page.waitForTimeout(300);
  for (const key of ['ArrowRight', 'ArrowDown', 'ArrowDown']) await page.keyboard.press(key);
  // Every line keeps to its plaque however wide the device's serif font is.
  const wide = await page.evaluate(() => {
    const s = globalThis.__game.scene.getScene('FishJournal');
    return s.plaques.flatMap(({ x, y }) => s.page.filter((o) => o.type === 'Text' && o.x > x && o.x < x + 93 && o.y > y && o.y < y + 20 && o.x + o.displayWidth > x + 91).map((o) => o.text));
  });
  check(!wide.length, `Words run off their plaques: ${JSON.stringify(wide)}. FIX: fit() in FishJournalScene.ts.`);
  await page.mouse.move(640, 715);
  await shot('logbook-trophies');
  await footersInPlace(page, 'the Fish Journal');
  await page.keyboard.press('Escape');
  await scene('UpgradeShop');

  await page.evaluate(() => {
    const s = globalThis.__state, plate = (species, tier, payout) => ({ species, tier, payout, accuracy: 1, craving: false, doneness: 'Medium', targetDoneness: 'Medium', streak: 1 });
    s.startDay();
    s.served = [plate('sardine', 1, 9), plate('red-tilefish', 2, 24), plate('sea-bream', 3, 60)];
    s.ledger.fishSold = s.served.map((p) => ({ speciesId: p.species, name: { sardine: 'Sardine', 'red-tilefish': 'Red Tilefish', 'sea-bream': 'Red Sea Bream' }[p.species], count: 1, baseEarned: p.payout }));
    globalThis.__game.scene.getScene('UpgradeShop').scene.start('NightSummary');
  });
  await scene('NightSummary');
  await page.locator('.award--teal').waitFor(); // tonight also passes a rival, and that note comes first
  await notes.waitFor();
  await page.waitForTimeout(350);
  check(await page.locator('.award').count() === 1, 'Two notes are up at the Night Summary at once.');
  // At every UI Scale, and again in a font as wide as the ones on GitHub's runner. The scene stands still, so the note stays up.
  const over = await page.evaluate((sizes) => {
    globalThis.__game.scene.getScene('NightSummary').time.paused = true;
    const ui = document.getElementById('ui-root'), was = ui.style.getPropertyValue('--ui-scale'), out = [], wideFont = document.createElement('style');
    wideFont.textContent = '.toast-lane *, .night-ui * { letter-spacing: 0.08em; }';
    for (const wider of [false, true]) {
      if (wider) document.head.append(wideFont);
      for (const k of sizes) {
        ui.style.setProperty('--ui-scale', String(k));
        const el = document.querySelector('.toast-lane .award'), n = el.getBoundingClientRect();
        if (el.scrollWidth > el.clientWidth + 1) out.push(`words cut at ${k}${wider ? ' wide' : ''}`);
        for (const card of document.querySelectorAll('.nt-card')) { const c = card.getBoundingClientRect(); if (n.left < c.right && n.right > c.left && n.top < c.bottom && n.bottom > c.top) out.push(`${card.className} at ${k}${wider ? ' wide' : ''}`); }
      }
    }
    wideFont.remove();
    ui.style.setProperty('--ui-scale', was);
    return out;
  }, FACTORS);
  check(!over.length, `The trophy note covers a card at the Night Summary: ${JSON.stringify(over)}. FIX: its width in awards.css.`);
  await shot('trophy-toast');
  await page.evaluate(() => { globalThis.__game.scene.getScene('NightSummary').time.paused = false; });
  const first = await notes.innerText();
  await page.waitForFunction((was) => { const all = document.querySelectorAll('.award--trophy'); return all.length === 1 && all[0].innerText !== was; }, first);
}

const PAD_BUTTONS = ['A', 'B', 'X', 'Y', 'LB', 'RB', 'LT', 'RT', 'View', 'Menu', 'LS', 'RS', 'Up', 'Down', 'Left', 'Right'];
/** A pretend standard gamepad, plugged in before the game loads. Presses last whole frames, however slow the computer. */
async function plugIn(page) {
  await page.addInitScript(() => {
    globalThis.__pad = { index: 0, connected: true, mapping: 'standard', axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) };
    navigator.getGamepads = () => [globalThis.__pad];
    // Chromium reports the pointer once as the page loads, 0 px from where it was. Nobody moved anything then.
    globalThis.__otherInput = [];
    for (const kind of ['keydown', 'pointerdown', 'pointermove', 'wheel']) addEventListener(kind, (e) => { if (e.isTrusted && (kind !== 'pointermove' || e.movementX || e.movementY)) globalThis.__otherInput.push(`${kind} ${e.code ?? `${e.clientX},${e.clientY} moved ${e.movementX},${e.movementY}`} at ${Math.round(performance.now())} ms in ${globalThis.__game?.scene.getScenes(true).map((o) => o.scene.key)}`); }, true);
  });
  const set = (name, down) => page.evaluate(([i, on]) => { globalThis.__pad.buttons[i] = { pressed: on, value: on ? 1 : 0 }; }, [PAD_BUTTONS.indexOf(name), down]);
  const press = (name, ms = 0) => page.evaluate(async ([i, wait]) => {
    const frames = async (n) => { while (n--) await new Promise(requestAnimationFrame); };
    globalThis.__pad.buttons[i] = { pressed: true, value: 1 };
    await frames(2);
    if (wait) { await new Promise((done) => setTimeout(done, wait)); await frames(2); }
    globalThis.__pad.buttons[i] = { pressed: false, value: 0 };
    await frames(3);
  }, [PAD_BUTTONS.indexOf(name), ms]);
  const stick = (x, y) => page.evaluate((a) => { globalThis.__pad.axes = [...a, 0, 0]; }, [x, y]);
  /** Walk the focus ring to a control with the D-pad, one press at a time. */
  const walkTo = async (selector) => {
    const been = new Map();
    for (let i = 0; i < 40; i++) {
      const at = await page.evaluate((q) => {
        const a = document.activeElement, t = document.querySelector(q), from = a.getBoundingClientRect(), to = t.getBoundingClientRect();
        const dx = to.left + to.width / 2 - from.left - from.width / 2, dy = to.top + to.height / 2 - from.top - from.height / 2;
        const x = dx > 0 ? 'Right' : 'Left', y = dy > 0 ? 'Down' : 'Up';
        return { there: a === t, key: `${Math.round(from.left)},${Math.round(from.top)}`, ways: Math.abs(dx) > Math.abs(dy) ? [x, y] : [y, x] };
      }, selector);
      if (at.there) return;
      const tries = been.get(at.key) ?? 0;
      been.set(at.key, tries + 1);
      await press([...at.ways, 'Up', 'Down', 'Left', 'Right'][tries % 6]);
    }
    throw new Error(`The D-pad never reached ${selector}. ROOT CAUSE: the focus ring skips it. FIX: controlsIn() or nextSpot() in src/ui/dom/focus.ts.`);
  };
  return { set, press, stick, walkTo };
}

/** Spec 11: Title to the Night Summary and out into the next morning, with a gamepad and no other input. */
async function padJourney({ page, scene, shot, url }) {
  const { set, press, stick, walkTo } = await plugIn(page);
  const fishing = (what) => page.waitForFunction((w) => { const s = globalThis.__game.scene.getScene('Fishing'); return s.scene.isActive() && (w === 'deep' ? s.hookY > 110 : s.mode === w); }, what);
  await page.goto(url);
  await scene('Title');
  await press('Down');
  await page.waitForTimeout(600);
  check(await page.evaluate(() => /Continue/.test(document.activeElement.textContent)), 'The first pad press on the title did not put the focus ring on Continue.');
  await shot('v1-title');
  await press('A');
  await scene('UpgradeShop');
  await page.waitForTimeout(600);
  await walkTo('.shop-dock .dock-btn');
  await shot('gamepad-harbor');
  await press('A');
  await walkTo('.shop-ui .card button:not([disabled])');
  await press('B');
  check(await page.locator('.pier-scrim:not([hidden])').count() === 0, 'B did not close the Upgrades sheet.');
  await press('Right');
  await press('A');
  check(await page.getByRole('dialog', { name: 'Customize' }).isVisible(), 'Right from Upgrades, then A, did not open Customize. FIX: the order of the dock in shopOverlay.ts.');
  await shot('gamepad-customize');
  await press('B');
  await fetchByPad({ page, press, walkTo, aim: (x) => page.evaluate((v) => { globalThis.__pad.axes = [0, 0, v, 0]; }, x) });
  await walkTo('.head-out');
  await press('A');
  await scene('Transition');
  await press('A');
  await scene('Fishing');
  await page.waitForTimeout(500);
  await press('A'); // close the Gazette
  await fishing('ready');
  await set('RT', true);
  await fishing('deep');
  await set('RT', false);

  // Bring one small fish to the hook, then fight it with the stick and pop its bubbles.
  await page.evaluate(() => {
    const s = globalThis.__game.scene.getScene('Fishing'), f = s.fish.find((o) => o.tier === 1 && !o.hooked);
    f.sprite.x = s.hookX;
    f.baseY = s.hookY + 4;
    f.speed = 0;
  });
  await set('RT', true);
  await fishing('fighting');
  await set('RT', false);
  // A small fish on the best rod is landed before its first bubble, so bring the bubble forward.
  await page.evaluate(() => { const m = globalThis.__game.scene.getScene('Fishing').minigame; m.bubbleIn = 0.3; m.progress = 0.2; });
  let pictured = false;
  const before = await page.evaluate(() => globalThis.__state.caught.length);
  for (const end = Date.now() + STEP_TIMEOUT; ;) {
    check(Date.now() < end, 'A fight steered by the left stick never ended.');
    const f = await page.evaluate(() => { const s = globalThis.__game.scene.getScene('Fishing'), m = s.minigame; return m && s.mode === 'fighting' ? { off: m.zoneCenter() - m.needle.x, v: m.needle.v, ring: m.ringR() } : null; });
    if (!f) break;
    await stick(Math.max(-1, Math.min(1, f.off / 20 - f.v / 200)), 0);
    if (f.ring > 0 && !pictured) { pictured = true; await shot('gamepad-fishing'); } else if (f.ring > 0 && f.ring < 12) await press('A');
  }
  await stick(0, 0);
  check(pictured, 'No Tug Bubble came up in the fight, so there is no picture of its pad glyph.');
  check(await page.evaluate((n) => globalThis.__state.caught.length > n, before), 'The fish got away from a needle held on the green zone with the left stick.');
  await fishing('ready');
  await press('Y', 700);
  // The ring starts on the safe answer.
  await page.locator('.ask-card').waitFor();
  check(await page.evaluate(() => document.activeElement.dataset.foot) === 'back', 'The question before ending the day did not put the ring on Keep fishing. FIX: src/ui/dom/askFirst.ts.');
  await walkTo('.ask-card [data-foot="main"]');
  await press('A');

  await page.waitForFunction(() => ['SpecialOrders', 'CoolerSelect'].some((k) => globalThis.__game.scene.isActive(k)));
  if (await page.evaluate(() => globalThis.__game.scene.isActive('SpecialOrders'))) { await scene('SpecialOrders'); await page.waitForTimeout(500); await press('B'); }
  await scene('CoolerSelect');
  await page.waitForTimeout(500);
  await press('Y');
  await page.waitForFunction(() => { const c = globalThis.__game.scene.getScene('CoolerSelect'); return !c.busy && c.pieces.every((p) => p.at); });
  await press('Menu', 700);
  await scene('Transition');
  await press('A');

  await scene('Cooking');
  await page.waitForFunction(() => { const s = globalThis.__game.scene.getScene('Cooking'); return s.seats[s.pick]; });
  await press('A');
  const slot = (fn, arg) => page.evaluate(([f, a]) => { const s = globalThis.__game.scene.getScene('Cooking'); return (0, eval)(`(${f})`)(s.grill.slots[s.selected], s, a); }, [fn.toString(), arg]);
  const order = await page.evaluate(() => { const s = globalThis.__game.scene.getScene('Cooking'); return s.seats[s.pick].order; });
  for (const [button, part] of [['LB', 'seasoning'], ['RB', 'topping']]) {
    for (let i = 0; i < 6 && await slot((s, _, p) => s[p], part) !== order[part]; i++) await press(button);
    check(await slot((s, _, p) => s[p], part) === order[part], `${button} never reached the ${part} "${order[part]}".`);
  }
  await press('Y');
  check(await slot((_, s) => s.grill.lidClosed), 'Y did not close the lid.');
  await press('Y');
  await slot((s) => { s.cook = 40; });
  await page.waitForFunction(() => { const s = globalThis.__game.scene.getScene('Cooking'); return s.grill.flipRing(s.selected) !== null; });
  await shot('gamepad-cooking');
  await press('X');
  check(await slot((s) => Boolean(s.flip)), 'X did not flip the fish.');
  await slot((s, _, d) => { s.cook = { 'Light Sear': 30, Medium: 58, 'Well-Blackened': 80 }[d]; }, order.doneness);
  await page.waitForTimeout(400);
  await press('RT');
  await page.waitForFunction(() => globalThis.__state.served.length === 1);
  // The night ends by itself after its only guest.
  await scene('NightSummary');
  await page.locator('.award').first().waitFor({ state: 'detached' });
  await page.waitForTimeout(400);
  await press('A');
  await scene('UpgradeShop');
  await page.waitForTimeout(600);
  await walkTo('.head-out');
  await press('A');
  await scene('Transition');
  await press('A');
  await scene('Fishing');
  check(await page.evaluate(() => globalThis.__state.day) === 14, 'The pad did not reach the next morning.');
  const other = await page.evaluate(() => globalThis.__otherInput);
  check(!other.length, `The gamepad run used a mouse or a keyboard: ${JSON.stringify(other)}.`);
}

/** Spec 11: nothing moves when the prompts change, and the guide shows the device in your hands. */
async function promptsJourney({ page, scene, shot, url }) {
  const { press, walkTo } = await plugIn(page);
  await page.goto(url);
  await scene('Title');
  await press('Down');
  await press('A');
  const steady = async (where, cards) => {
    const boxes = () => page.evaluate((q) => [...document.querySelectorAll(q)].filter((e) => e.checkVisibility()).map((e) => { const r = e.getBoundingClientRect(); return [e.className, r.x, r.y, r.width, r.height].map((v) => (typeof v === 'number' ? Math.round(v * 10) / 10 : v)).join(' '); }), cards);
    const mode = () => page.evaluate(() => document.documentElement.classList.contains('pad-mode'));
    await press('LT');
    check(await mode(), `A pad press ${where} did not bring up the pad prompts.`);
    const pad = await boxes();
    await page.keyboard.press('Shift');
    await page.waitForTimeout(100);
    check(!await mode(), `A key press ${where} did not bring back the keyboard prompts.`);
    const keys = await boxes();
    check(pad.length > 3 && JSON.stringify(pad) === JSON.stringify(keys), `Cards move ${where} when the prompts change: ${JSON.stringify(pad.filter((b, i) => b !== keys[i]).slice(0, 4))}. ROOT CAUSE: the pad and key versions of a hint are not the same size. FIX: show both through prompt() or swap() from src/ui/dom/prompts.ts.`);
  };
  await scene('UpgradeShop');
  await page.waitForTimeout(600);
  await steady('at the Harbor', '.shop-ui .glass, .shop-ui button');

  await page.evaluate(() => {
    const s = globalThis.__state;
    s.caught = [];
    for (const id of ['jeju-mackerel', 'croaker', 'red-tilefish']) s.addCatch(id);
    s.cooler = s.caught;
    s.caught = [];
    globalThis.__game.scene.getScene('UpgradeShop').scene.start('Cooking');
  });
  await scene('Cooking');
  await page.waitForFunction(() => { const s = globalThis.__game.scene.getScene('Cooking'); return s.seats.filter(Boolean).length === 3 && !s.queue.length; });
  await page.waitForTimeout(600);
  await steady('at the grill', '#ui-root .glass, .cook-ticket, #ui-root button');

  await press('Menu');
  await page.getByRole('button', { name: 'Controls' }).evaluate((b) => { b.dataset.goal = 'guide'; });
  await walkTo('[data-goal="guide"]');
  await press('A');
  await page.locator('.cg-sheet').waitFor();
  check(/Beach Grill/i.test(await page.locator('.cg-sheet').innerText()), 'The Controls guide did not open on the grill it was opened from.');
  await page.waitForTimeout(300);
  await shot('controls-guide');
  await page.keyboard.press('Shift');
  await page.waitForTimeout(200);
  await shot('controls-guide-keyboard');
  await guideScrolls(page, (y) => page.evaluate((v) => { globalThis.__pad.axes = [0, 0, 0, v]; }, y));
  await guideReadable(page);
  await page.locator('[data-step="grill.cook"] .cg-row').last().evaluate((row) => row.scrollIntoView({ block: 'nearest' }));
  await page.waitForTimeout(500);
  await fadesOver(page);
  const lit = await page.evaluate(() => {
    const tabs = [...document.querySelectorAll('.cg-tab')], fill = (el) => { const s = getComputedStyle(el); return s.backgroundColor + s.backgroundImage; };
    const on = tabs.filter((el) => el.getAttribute('aria-pressed') === 'true'), rest = new Set(tabs.filter((el) => !on.includes(el)).map(fill));
    return { on: on.length, rest: rest.size, apart: !rest.has(fill(on[0])) };
  });
  check(lit.on === 1 && lit.rest === 1 && lit.apart, `The Controls guide's tabs are lit wrong: ${JSON.stringify(lit)}. ROOT CAUSE: a tab kept the fill of an earlier choice. FIX: style the tabs in controlsGuide.css by aria-pressed alone.`);
  await shot('controls-guide-cat');
}

/** Spec 12: a save goes out as a file and comes back from one, through the pause menu, which keeps its two ways out in reach. */
async function savesJourney({ page, scene, shot, click, url }) {
  const open = async () => {
    await scene('Title');
    await click(/^Continue/);
    await scene('UpgradeShop');
    await page.waitForTimeout(600);
    await click('Pause (Esc or P)');
    await page.waitForTimeout(300);
  };
  await page.goto(url);
  await open();
  for (let i = 0; i < UI_SCALES; i++) {
    await footersInPlace(page, 'the pause menu');
    await page.getByRole('button', { name: 'UI scale' }).click();
  }
  await shot('pause-saves');
  await saveFileWorks(page, open);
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
  startupIsSmall();
  const JOURNEYS = [[SAVE_V10, 'late', lateScenes], [SAVE_V10, 'pier', pierJourney], [SAVE, 'grill', grillJourney], [SAVE_V8, 'truck', truckJourney], [SAVE_V10, 'evening', eveningJourney], [SAVE_V11, 'sushi', sushiJourney], [SAVE_QUIET_DAY, 'photo', photoJourney], [SAVE, 'story', storyJourney], [SAVE_REGULARS, 'regulars', regularsJourney], [SAVE_DAY1, 'box', boxJourney], [SAVE_SAILED, 'golden', goldenJourney], [JSON.stringify(SAVE_V14), 'cat', catJourney], [SAVE_FESTIVAL, 'festival', festivalJourney], [SAVE_VOLLEY, 'volley', volleyJourney], [JSON.stringify({ ...SAVE_V14, truckLook: PAINTED_TRUCK }), 'boat', boatJourney], [JSON.stringify(SAVE_V17), 'trophies', trophyJourney], [JSON.stringify({ ...JSON.parse(readFileSync('tests/fixtures/save-v19.json', 'utf8')), resumeAt: 'harbor' }), 'toasts', toastsJourney], [SAVE_PAD, 'saves', savesJourney], [SAVE_PAD, 'pad', padJourney], [SAVE_PAD, 'prompts', promptsJourney]].filter(([, label]) => !ONLY || label === ONLY);
  const jobs = JOURNEYS.flatMap((j) => RUNS.map((run) => [run, ...j]));
  const done = jobs.map(() => null);
  let next = 0;
  const player = async () => { while (next < jobs.length) { const i = next++; done[i] = await play(browser, url, ...jobs[i]); } };
  await Promise.all(Array.from({ length: PAGES }, player));
  results = done;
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
