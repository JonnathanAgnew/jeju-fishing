// Opens every scene, and the states of it that matter, in 3D and in 2D Lite, at all four UI Scales, at 1280x720 and at 1920x1080,
// with key prompts and with pad prompts. It fails when words or buttons leave the screen or run into each other, when words are too
// small to read on a handheld, when 3D and Lite say different things, and when a gamepad can't get to a button.
// `npm run verify:parity` builds and checks everything. `node scripts/verify-parity.mjs harbor` checks one view of the last build.
// One contact sheet for each UI Scale goes to artifacts/parity/, Lite on the left and 3D on the right of each pair.
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { chromium } from 'playwright';
import { build, preview } from 'vite';
import { ALLOWED, audit, COVERS, MAY_DIFFER, ROLLS, walk } from './parity/audit.mjs';
import { VIEWS } from './parity/views.mjs';

const OUT = 'artifacts/parity';
const DIST = process.env.PARITY_DIST ?? 'dist';
const PORT = 4340;
const ONLY = process.argv[2];
const STEP_TIMEOUT = 45_000;
/** Pages open at once. 3D is drawn by the processor here, so more than this only makes each of them slower. */
const PAGES = 3;
const MODES = [{ id: '2d', name: '2D Lite' }, { id: '3d', name: '3D' }];
const SIZES = [{ width: 1280, height: 720 }, { width: 1920, height: 1080 }];
/** In the order of UI_SCALES in src/ui/uiScale.ts. `min` is the smallest text allowed, in px on the screen. */
const SCALES = [{ id: 'mini', name: 'Mini', min: 9 }, { id: 'normal', name: 'Normal', min: 11 }, { id: 'large', name: 'Large', min: 11 }, { id: 'extra-large', name: 'Extra large', min: 11 }];
const PAD = ['A', 'B', 'X', 'Y', 'LB', 'RB', 'LT', 'RT', 'View', 'Menu', 'LS', 'RS', 'Up', 'Down', 'Left', 'Right'];

/** Runs before the game's own code: a save, dice that can be put back to the start, a pretend pad, and a 3D stage that only draws when told to. */
function prepare({ save }) {
  if (save && !localStorage.getItem('jeju-fishing-save-v1')) localStorage.setItem('jeju-fishing-save-v1', save);
  // Dice that don't notice how many frames went by: every place in the code that rolls has its own row of numbers, so sparks and
  // bubbles, which 3D and Lite draw a different number of, never change who comes to dinner.
  let rows = new Map();
  globalThis.__reseed = () => { rows = new Map(); };
  Math.random = () => {
    const from = new Error().stack, row = rows.get(from) ?? { n: 0, hash: [...from].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619), 20260) };
    rows.set(from, row);
    let t = Math.imul(row.hash + Math.imul(++row.n, 0x6d2b79f5), 1);
    t = Math.imul(t ^ (t >>> 15), 1 | t);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const pad = { index: 0, connected: true, mapping: 'standard', axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) };
  globalThis.__pad = pad;
  navigator.getGamepads = () => [pad];
  let stage;
  Object.defineProperty(globalThis, '__stage3d', { configurable: true, enumerable: true, get: () => stage, set: (s) => { stage = s; s.manual = true; } });
}

/** The game's own focus ring rules, for the page to use. */
async function ringRules() {
  const [{ output }] = [await build({ configFile: false, logLevel: 'error', build: { write: false, minify: false, copyPublicDir: false, lib: { entry: 'src/ui/dom/focus.ts', formats: ['iife'], name: '__ring' } } })].flat();
  return `${output[0].code};globalThis.__ring = __ring;`;
}

/** What a view uses to get where it wants to be. */
function hands(page, url, mode) {
  const run = (fn, arg) => page.evaluate(fn, arg);
  const until = (fn, arg) => page.waitForFunction(fn, arg);
  const t = {
    page, run, until, mode,
    wait: (ms) => page.waitForTimeout(ms),
    key: (k) => page.keyboard.press(k),
    click: (name, exact = false) => page.getByRole('button', { name, exact }).first().click(),
    press: (selector) => page.locator(selector).first().click(),
    /** Wait until a scene is up, its fade-in is over and, in 3D, its set stands. */
    async scene(key, set = true) {
      await until((k) => { const s = globalThis.__game?.scene.getScene(k); return s?.sys.isActive() && !s.cameras.main.fadeEffect.isRunning && document.querySelector('#ui-root'); }, key);
      if (mode === '3d' && set) await until((k) => globalThis.__stage3d?.owner?.scene.key === k, key);
      await t.wait(450);
    },
    async title() {
      await page.goto(`${url}?gfx=${mode}`);
      await t.scene('Title');
    },
    /** Load the save the way Continue does, then go straight to a scene. `state` is put on top of the save first. */
    async start(key, { state = {}, data, set = true } = {}) {
      await run(() => globalThis.__ready);
      await run(([k, over, d]) => {
        const g = globalThis.__game.scene, title = g.getScene('Title');
        if (title.sys.isActive()) title.continueGame();
        for (const s of g.getScenes(true)) g.stop(s.scene.key);
        const { caught, ...rest } = over, st = globalThis.__state;
        Object.assign(st, rest);
        if (caught) { st.caught = []; st.cooler = []; caught.forEach((id) => st.addCatch(id)); st.cooler = [...st.caught]; }
        globalThis.__reseed();
        g.start(k, d);
      }, [key, state, data]);
      await t.scene(key, set);
    },
    /** Do something to a running scene: `fn(scene, arg)`. */
    on: (key, fn, arg) => run(([k, f, a]) => (0, eval)(`(${f})`)(globalThis.__game.scene.getScene(k), a), [key, fn.toString(), arg]),
    /** Wait for something about a running scene. */
    when: (key, fn, arg) => until(([k, f, a]) => (0, eval)(`(${f})`)(globalThis.__game.scene.getScene(k), a), [key, fn.toString(), arg]),
  };
  return t;
}

const frames = (page, n = 2) => page.evaluate((k) => new Promise((ok) => { const f = () => (k-- > 0 ? requestAnimationFrame(f) : ok()); f(); }), n);
const freeze = (page, on) => page.evaluate((stop) => { const { loop } = globalThis.__game; if (stop) loop.sleep(); else loop.wake(); }, on);

/** Lay a frozen game out again for a UI Scale, a window size and the prompts of one device. */
async function dress(page, scale, size) {
  if (JSON.stringify(page.viewportSize()) !== JSON.stringify(size)) {
    await page.setViewportSize(size);
    await page.evaluate(() => { const { scale: s } = globalThis.__game; s.getParentBounds(); s.refresh(); });
    await frames(page);
  }
  await page.evaluate((i) => {
    const g = globalThis.__game;
    globalThis.__ui.setScale(i);
    // A frame of no length: scenes put their words where they belong and nothing moves on.
    for (let i = 0; i < 2; i++) g.step(g.loop.time, 0);
    for (const a of document.getAnimations()) if (a.effect?.getTiming().iterations === Infinity) a.pause(); else a.finish();
  }, scale);
  await frames(page);
}
/** Blurred glass and the canvases take the processor most of a second for every frame, so they are only on for the pictures. */
const looks = (page, on) => page.evaluate((glass) => document.documentElement.classList.toggle('parity-plain', !glass), on);
const prompts = (page, pad) => page.evaluate((on) => document.documentElement.classList.toggle('pad-mode', on), pad);

/** Press the pad's own buttons along a way the ring's rules found, and see that the ring ends where they say. */
async function walkByPad(page) {
  const way = await page.evaluate(walk);
  if (!way) return null;
  const press = (name) => page.evaluate(async (i) => {
    const wait = async (n) => { while (n-- > 0) await new Promise(requestAnimationFrame); };
    // Frames are slow here, and a button held that long would press again.
    const now = performance.now();
    performance.now = () => now;
    globalThis.__pad.buttons[i] = { pressed: true, value: 1 }; await wait(2);
    globalThis.__pad.buttons[i] = { pressed: false, value: 0 }; await wait(2);
    delete performance.now;
  }, PAD.indexOf(name));
  for (const dir of way.dirs) await press(dir);
  const at = await page.evaluate(() => globalThis.__goal === document.activeElement ? null : (document.activeElement?.getAttribute('aria-label') ?? document.activeElement?.textContent ?? 'nothing').slice(0, 50));
  await page.mouse.move(3 + Math.random() * 20, 3);
  await page.mouse.move(60, 40, { steps: 3 });
  await page.evaluate(() => { document.activeElement?.blur?.(); });
  return at === null ? null : `the pad pressed ${way.dirs.join(', ')} to get to "${way.goal}" and the ring stood on "${at}"`;
}

/** One view in one mode: go to each of its states and look at it every way. */
async function visit(browser, url, rules, view, mode) {
  const found = [], pictures = [], says = {};
  const context = await browser.newContext({ viewport: SIZES[0], reducedMotion: view.motion ? 'no-preference' : 'reduce' });
  await context.addInitScript(prepare, { save: view.save });
  await context.addInitScript({ content: rules });
  await context.route((u) => u.origin !== new URL(url).origin && u.protocol.startsWith('http'), (r) => r.fulfill({ status: 200, contentType: 'text/css', body: '' }));
  const page = await context.newPage();
  page.setDefaultTimeout(STEP_TIMEOUT);
  let at = 'start';
  const tell = (kind, text, where) => found.push({ view: `${view.name}/${at}`, mode: mode.name, kind, text, where });
  page.on('console', (m) => { if (m.type() === 'error') tell('error', `console: ${m.text()}`, ''); });
  page.on('pageerror', (e) => tell('error', `page: ${e.stack ?? e.message}`, ''));
  try {
    const t = hands(page, url, mode.id);
    await t.title();
    await page.addStyleTag({ content: '.parity-plain * { backdrop-filter: none !important; } .parity-plain #stage3d { visibility: hidden !important; } .parity-plain canvas { opacity: 0 !important; }' });
    await looks(page, false);
    for (const state of view.states) {
      at = state.name;
      await state.go(t);
      if (mode.id === '3d' && !view.flat && !(await page.evaluate(() => globalThis.__stage3d?.cur))) throw new Error('No 3D set is up, so this proves nothing about 3D.');
      await freeze(page, true);
      // Some buttons stand where the 3D camera sees something, and it has to have looked once.
      await page.evaluate(() => globalThis.__stage3d?.step(0));
      says[at] = {};
      for (const size of SIZES) for (const [s, scale] of SCALES.entries()) {
        await dress(page, s, size);
        for (const pad of [false, true]) {
          await prompts(page, pad);
          const where = `${scale.name}, ${size.width}x${size.height}, ${pad ? 'pad' : 'keys'}`;
          const seen = await page.evaluate(audit, { min: scale.min, allowed: ALLOWED, covers: COVERS, rolls: ROLLS });
          for (const p of seen.problems) tell(p.kind, p.text, where);
          says[at][where] = { words: seen.words, buttons: seen.buttons };
        }
        if (size === SIZES[0]) {
          await looks(page, true);
          // The set behind the cards looks the same at every UI Scale.
          if (mode.id === '3d' && s === 0) await page.evaluate(() => { for (let i = 0; i < 2; i++) globalThis.__stage3d?.step(0.05); });
          pictures.push({ scale: s, label: `${view.name} / ${at}`, mode: mode.name, jpg: (await page.screenshot({ type: 'jpeg', quality: 72 })).toString('base64') });
          await looks(page, false);
        }
        await prompts(page, false);
      }
      await dress(page, 1, SIZES[0]);
      if (mode.id === '2d') { const lost = await walkByPad(page); if (lost) tell('pad', lost, 'Normal, 1280x720, pad'); }
      await freeze(page, false);
    }
  } catch (e) {
    tell('stuck', e.message.split('\n').slice(0, 4).join(' '), '');
    const file = `${OUT}/failed-${view.name}-${mode.id}.png`;
    await page.screenshot({ path: file }).catch(() => {});
  }
  await context.close();
  return { view: view.name, mode: mode.id, found, pictures, says };
}

/** What one mode says and the other doesn't. */
function differences(a, b) {
  const out = [];
  for (const [state, wheres] of Object.entries(a.says)) for (const [where, one] of Object.entries(wheres)) {
    const two = b.says[state]?.[where];
    if (!two) continue;
    for (const what of ['words', 'buttons']) {
      const both = (list) => list.filter((w) => !MAY_DIFFER.some(([is]) => is.test(w))), left = both(one[what]), right = [];
      for (const w of both(two[what])) { const i = left.indexOf(w); if (i < 0) right.push(w); else left.splice(i, 1); }
      if (left.length || right.length) out.push({ view: `${a.view}/${state}`, mode: 'both', kind: 'differs', text: `${what}: only in Lite ${JSON.stringify(left)}, only in 3D ${JSON.stringify(right)}`, where });
    }
  }
  return out;
}

const WHY = {
  screen: ['a card or a line is wider or taller than the screen at this UI Scale', 'cap its size or let it wrap in the overlay\'s css'],
  cut: ['the box is smaller than its words', 'shorten the words, or give the box room in the overlay\'s css'],
  overlap: ['two things grew into the same place at this UI Scale', 'move or cap one of them in the overlay\'s css. If they belong on top of each other, add the pair to ALLOWED in scripts/parity/audit.mjs with the reason'],
  small: ['a font-size in em comes out too small at this UI Scale', 'put a floor under it in the overlay\'s css with max(), or raise it'],
  differs: ['words or a button are drawn by only one of the two modes, or depend on a roll of the dice', 'put them in the scene\'s overlay, which both modes share'],
  reach: ['the button is under something, inert, or not a control', 'move what covers it, or make it a <button>'],
  ring: ['no direction leads to it from the other controls', 'see nextSpot() in src/ui/dom/focus.ts, or line the button up with its neighbors'],
  pad: ['the ring moved by the pad disagrees with its own rules', 'see FocusRing in src/ui/dom/focus.ts and pollPads() in src/ui/actions.ts'],
  error: ['the game reported an error', 'open that view and fix it'],
  stuck: ['the view could not be reached, or changed its fields', 'open it by hand, then fix the game or its steps in scripts/parity/views.mjs'],
};

/** Every scene must have a view, so a new one can't be forgotten. */
function unseen() {
  const keys = readdirSync('src/scenes').filter((f) => f.endsWith('.ts')).flatMap((f) => [...readFileSync(`src/scenes/${f}`, 'utf8').matchAll(/super\('(\w+)'\)/g)].map((m) => m[1]));
  const seen = new Set(VIEWS.flatMap((v) => v.scenes));
  return keys.filter((k) => k !== 'Boot' && !seen.has(k));
}

/** All the pictures of one UI Scale on one page. */
async function sheet(browser, scale, results) {
  const pictures = results.flatMap((r) => r.pictures).filter((p) => p.scale === scale);
  const labels = [...new Set(pictures.map((p) => p.label))];
  if (!labels.length) return null;
  const pic = (label, mode) => { const p = pictures.find((q) => q.label === label && q.mode === mode); return p ? `<img src="data:image/jpeg;base64,${p.jpg}">` : '<i>no picture</i>'; };
  const page = await browser.newPage({ viewport: { width: 1960, height: 900 } });
  await page.setContent(`<style>body{margin:0;padding:12px;background:#15181d;color:#e8edf2;font:600 14px sans-serif}h1{font-size:20px;margin:4px 0 12px}
    main{display:grid;grid-template-columns:1fr 1fr;gap:14px 20px}figure{margin:0}figcaption{display:flex;justify-content:space-between;padding:0 0 4px}div{display:grid;grid-template-columns:1fr 1fr;gap:6px}
    img,i{width:100%;aspect-ratio:16/9;display:block;background:#333}small{opacity:.7}</style><h1>UI Scale: ${SCALES[scale].name}, 1280x720</h1>
    <main>${labels.map((l) => `<figure><figcaption>${l}<small>${MODES.map((m) => m.name).join(' | ')}</small></figcaption><div>${MODES.map((m) => pic(l, m.name)).join('')}</div></figure>`).join('')}</main>`);
  await page.waitForFunction(() => [...document.images].every((i) => i.complete));
  const file = `${OUT}/scale-${SCALES[scale].id}.png`;
  await page.screenshot({ path: file, fullPage: true });
  await page.close();
  return file;
}

if (!existsSync(`${DIST}/index.html`)) {
  console.error('✖ No build to check. ROOT CAUSE: the check looks at the built game. FIX: npm run build, or npm run verify:parity, which does it for you.');
  process.exit(1);
}
const views = VIEWS.filter((v) => !ONLY || v.name === ONLY);
if (!views.length) {
  console.error(`✖ No view is called "${ONLY}". The views are ${VIEWS.map((v) => v.name).join(', ')}.`);
  process.exit(1);
}
mkdirSync(OUT, { recursive: true });
const missing = unseen();
if (missing.length) {
  console.error(`✖ No view opens ${missing.join(', ')}. ROOT CAUSE: a scene was added without one. FIX: add it to VIEWS in scripts/parity/views.mjs.`);
  process.exit(1);
}

const started = Date.now();
const server = await preview({ build: { outDir: DIST }, preview: { port: PORT, strictPort: false, host: '127.0.0.1' }, logLevel: 'error' });
let browser;
try {
  browser = await chromium.launch();
  const url = server.resolvedUrls.local[0], rules = await ringRules();
  const jobs = MODES.toReversed().flatMap((mode) => views.map((view) => [view, mode])), results = [];
  let next = 0;
  const worker = async () => {
    while (next < jobs.length) {
      const [view, mode] = jobs[next++], from = Date.now(), r = await visit(browser, url, rules, view, mode);
      results.push(r);
      console.log(`${r.found.length ? '✖' : '✓'} ${view.name}, ${mode.name}: ${view.states.length} states, ${((Date.now() - from) / 1000).toFixed(0)} s`);
    }
  };
  await Promise.all(Array.from({ length: PAGES }, worker));
  const found = results.flatMap((r) => r.found);
  for (const v of views) { const [a, b] = MODES.map((m) => results.find((r) => r.view === v.name && r.mode === m.id)); found.push(...differences(a, b)); }
  // The same trouble at several scales, sizes or modes is told once.
  const told = new Map();
  for (const f of found) { const key = `${f.view}|${f.kind}|${f.text}`; (told.get(key) ?? told.set(key, { ...f, at: new Set() }).get(key)).at.add(`${f.mode}${f.where ? `: ${f.where}` : ''}`); }
  for (const f of told.values()) {
    const at = [...f.at];
    console.error(`✖ ${f.view}: ${f.text}\n    ${at.slice(0, 3).join(' | ')}${at.length > 3 ? ` and ${at.length - 3} more` : ''}\n    ROOT CAUSE: ${WHY[f.kind][0]}. FIX: ${WHY[f.kind][1]}.`);
  }
  for (let s = 0; s < SCALES.length; s++) await sheet(browser, s, results.toSorted((a, b) => VIEWS.findIndex((v) => v.name === a.view) - VIEWS.findIndex((v) => v.name === b.view)));
  writeFileSync(`${OUT}/report.json`, `${JSON.stringify([...told.values()].map(({ at, where: _where, mode: _mode, ...f }) => ({ ...f, at: [...at] })), null, 2)}\n`);
  const states = views.reduce((n, v) => n + v.states.length, 0);
  console.log(`${told.size ? '✖' : '✓'} ${told.size} problems in ${states} states of ${views.length} views. Contact sheets are in ${OUT}/ (${((Date.now() - started) / 1000).toFixed(0)} s)`);
  if (told.size) process.exitCode = 1;
} catch (e) {
  console.error(/Executable doesn't exist/.test(e.message) ? '✖ Playwright has no browser on this computer yet. Run once: npx playwright install chromium' : `✖ ${e.stack}`);
  process.exitCode = 1;
} finally {
  await browser?.close();
  await server.close();
}
