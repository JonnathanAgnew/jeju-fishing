// The screens scripts/verify-parity.mjs looks at. A view starts on a fresh page with its own save and walks through `states` in order;
// each `go` leaves the game standing on the screen to check. `scenes` names the scenes it opens.
// `flat` marks a scene that has no 3D set.
// Fields are set on the running scene wherever playing up to that point would take longer than looking at it.
import { readFileSync } from 'node:fs';

const saved = (name, over = {}) => JSON.stringify({ ...JSON.parse(readFileSync(`tests/fixtures/${name}.json`, 'utf8')), ...over });
/** Far along: every place, boat and tool, a cat that knows you, and money in the jar. */
const RICH = { resumeAt: 'harbor', crabTraps: { owned: 2, deployed: false, lastHaulDay: 13, deployedDay: 12, shrimpLogged: 6, spots: ['good', 'perfect'] } };
const SAVE = saved('save-v19', RICH);
/** Home from the voyage, with a wish on tonight's postcard. */
const SAILED = saved('save-v19', {
  ...RICH, version: 20, day: 64, money: 12400, boatLevel: 6, rivalsPassed: [0, 1, 2, 3], oldBox: 'sailed', tonightLocation: 'grill',
  postcards: { day: 64, wish: 'haneul-grill', granted: false, album: [{ id: 'bora-cat', day: 58 }] },
});
const NEW = saved('save-v19', { version: 12, day: 1, money: 60, boatLevel: 1, rodLevel: 1, grillLevel: 1, truckOwned: false, sushiOwned: false, hasFullBar: false, hasJuicer: false, hasSmoothieStation: false, tonightLocation: 'grill', resumeAt: 'harbor' });

/** A festival night with the longest fish names, so there are platters. */
const CATCH = ['spanish-mackerel', 'giant-hairtail', 'black-rockfish', 'jeju-mackerel', 'jeju-mackerel', 'spanish-mackerel', 'black-rockfish', 'spanish-mackerel', 'giant-hairtail'];
const MARKET_DAY = 12, SURF_DAY = 20, QUIET_DAY = 13, CUP_DAY = 15;

const pause = async (t) => { await t.press('.pause-hud'); await t.page.locator('.sheet').waitFor(); };

/** An older save's trophies are announced once. 3D runs slower here, so that is waited out by what is on screen and not by the clock. */
const toastsGone = async (t) => { await t.page.locator('.award').waitFor(); await t.until(() => !document.querySelector('.award, .lane-note')); await t.wait(200); };
/** The platter hint's own time is over, and it has left. A slow machine keeps it up for longer than its 4.5 seconds. */
const hintGone = async (t) => { await t.wait(4500); await t.until(() => !document.querySelector('.lane-note')); };

const plate = (species, tier, payout) => ({ species, tier, payout, accuracy: 1, craving: tier === 3, doneness: 'Well-Blackened', targetDoneness: 'Well-Blackened', streak: 3 });

/** The fight's first moments, then a stop before the fish can win. */
const hold = (s) => { s.hitStop = 0; for (let i = 0; i < 6; i++) s.update(s.time.now, 16); s.hitStop = 1e9; };
/** Any regular's bubble, holding a long line for as long as the picture takes. */
const speak = (s) => s.regulars.bubble.say({ seat: 0, name: 'Captain Moon', portrait: 'data:,', text: 'Your truck has some rust. So do I. We both still float, in our own way.', rank: null, ms: 1e7 });

export const VIEWS = [
  {
    name: 'title', scenes: ['Title'], save: SAILED, states: [
      { name: 'menu', go: () => undefined },
      { name: 'settings', go: (t) => t.press('.gear') },
      { name: 'controls', go: (t) => t.click('Controls', true) },
    ],
  },
  { name: 'title-new', scenes: ['Title'], save: null, states: [{ name: 'menu', go: () => undefined }] },
  {
    name: 'story', scenes: ['Cutscene'], save: SAVE, states: [['intro', 4.6], ['truck', 5.4], ['ribbon', 5.7]].map(([id, sec]) => ({
      name: id, async go(t) { await t.start('Cutscene', { data: { id } }); await t.on('Cutscene', (s, at) => { s.player.clock = at; }, sec); await t.wait(200); },
    })),
  },
  {
    name: 'morning', scenes: ['Transition'], save: SAILED, states: ['morning', 'evening'].map((kind) => ({
      name: kind, async go(t) { await t.start('Transition', { data: { kind, next: kind === 'morning' ? 'Fishing' : 'Cooking' } }); },
    })),
  },
  {
    name: 'fisher', scenes: ['AvatarCustomize'], save: SAVE, states: [
      { name: 'body', go: (t) => t.start('AvatarCustomize', { data: { returnTo: 'UpgradeShop' } }) },
      { name: 'hair', go: (t) => t.key('2') },
      { name: 'outfit', go: (t) => t.key('3') },
    ],
  },
  {
    name: 'cat', scenes: ['CatCustomize'], save: SAVE, states: [
      { name: 'first tab', go: (t) => t.start('CatCustomize', { data: { returnTo: 'UpgradeShop' } }) },
      { name: 'second tab', go: (t) => t.page.getByRole('tab').nth(1).click() },
    ],
  },
  {
    name: 'boat', scenes: ['BoatCustomize'], save: SAVE, states: [
      { name: 'paint', go: (t) => t.start('BoatCustomize', { data: { returnTo: 'UpgradeShop' } }) },
      { name: 'hull', go: (t) => t.page.getByRole('tab', { name: 'Hull' }).click() },
      { name: 'flag', go: (t) => t.page.getByRole('tab', { name: 'Flag' }).click() },
    ],
  },
  {
    name: 'truck-studio', scenes: ['TruckStudio'], save: SAVE, flat: true, states: [
      { name: 'sanding', go: (t) => t.start('TruckStudio', { set: false }) },
      { name: 'leaving', go: (t) => t.on('TruckStudio', (s) => { s.pattern('stripes'); s.leave(); }) },
    ],
  },
  {
    name: 'surfboard', scenes: ['SurfboardShop'], save: SAVE, states: [
      { name: 'shaping', go: (t) => t.start('SurfboardShop') },
      { name: 'asking', go: (t) => t.on('SurfboardShop', (s) => s.ask()) },
      { name: 'sold', async go(t) { await t.on('SurfboardShop', (s) => { s.keepPainting(); s.finish(); }); await t.when('SurfboardShop', (s) => s.phase === 'card'); await t.wait(1200); } },
    ],
  },
  {
    name: 'gazette', scenes: ['Fishing'], save: SAILED, states: [
      { name: 'before a festival', async go(t) { await t.start('Fishing', { state: { day: 11 } }); await t.wait(700); } },
      { name: 'golden day', async go(t) { await t.start('Fishing', { state: { day: 64 } }); await t.page.locator('.pc-today').waitFor(); await t.wait(700); } },
      { name: 'postcards', async go(t) { await t.click('Album'); await t.wait(300); } },
    ],
  },
  {
    name: 'fishing', scenes: ['Fishing'], save: SAVE, states: [
      { name: 'first day', async go(t) { await t.start('Fishing', { state: { day: 1 } }); await t.on('Fishing', (s) => s.dismissBriefing()); await toastsGone(t); } },
      { name: 'ready', async go(t) { await t.start('Fishing', { state: { day: QUIET_DAY } }); await t.on('Fishing', (s) => s.dismissBriefing()); await t.wait(500); } },
      { name: 'fight', async go(t) { await t.on('Fishing', (s) => s.startFight(s.fish.find((f) => !f.hooked && f.tier === 4) ?? s.fish.find((f) => !f.hooked))); await t.on('Fishing', hold); await t.wait(300); } },
      { name: 'legendary fight', async go(t) {
        await t.run(() => { globalThis.__legendary = 'goliath-grouper'; });
        await t.start('Fishing', { state: { day: QUIET_DAY } });
        await t.on('Fishing', (s) => { s.dismissBriefing(); s.startFight(s.fish.find((f) => f.legendary)); });
        await t.on('Fishing', hold);
        await t.wait(300);
      } },
      { name: 'paused', async go(t) { await t.key('Escape'); await t.page.locator('.sheet').waitFor(); } },
      { name: 'controls', go: (t) => t.click('Controls', true) },
    ],
  },
  {
    name: 'orders', scenes: ['SpecialOrders'], save: SAVE, states: [
      { name: 'from the harbor', go: (t) => t.start('SpecialOrders', { data: { from: 'harbor' } }) },
      { name: 'after the day', go: (t) => t.start('SpecialOrders', { data: { from: 'day' }, state: { caught: CATCH } }) },
    ],
  },
  {
    name: 'cooler', scenes: ['CoolerSelect'], save: SAVE, states: [
      { name: 'unpacked', async go(t) { await t.start('CoolerSelect', { state: { caught: CATCH } }); await t.when('CoolerSelect', (s) => !s.busy); } },
      { name: 'packed', async go(t) { await t.click(/Auto-Pack/); await t.when('CoolerSelect', (s) => !s.busy); await t.wait(2500); } },
    ],
  },
  {
    name: 'grill', scenes: ['Cooking'], save: SAVE, states: [
      { name: 'guests', async go(t) {
        await t.start('Cooking', { state: { day: MARKET_DAY, cravings: [1, 2, 3, 4, 5], caught: CATCH, tonightLocation: 'grill', reefLuxuryToppings: { abalone: 3, uni: 2 } } });
        await t.when('Cooking', (s) => s.seats.every(Boolean));
        await hintGone(t);
        await t.on('Cooking', (s) => {
          for (const g of s.seats) { g.name = 'Captain Moon'; for (const o of [g.order, ...(g.platter?.dishes.map((d) => d.order) ?? [])]) Object.assign(o, { doneness: 'Well-Blackened', seasoning: 'Salt & Pepper', topping: 'Tartar Sauce' }); }
        });
        await t.when('Cooking', (s) => s.grill.tempC === 90); // the coals settle
        await t.on('Cooking', speak);
        await t.wait(300);
      } },
      { name: 'cooking', async go(t) {
        // A tier 4 or 5 fish would open the cutting board instead.
        await t.on('Cooking', (s) => { s.pick = s.seats.findIndex((g) => g.fish.tier < 4); });
        await t.key('e');
        await t.wait(600);
        await t.on('Cooking', (s) => { Object.assign(s.jug, { fruit: 'passionfruit', pressed: 7 }); s.jug.cut?.fill?.(true); s.showJug(); s.streak = 12; });
        await t.wait(200);
      } },
      { name: 'wall', async go(t) { await t.key('n'); await t.page.locator('.wall-reader').waitFor(); } },
      { name: 'juicer', async go(t) { await t.key('Escape'); await t.on('Cooking', (s) => { s.jug.pressed = 0; s.jug.cut?.fill?.(false); s.showJug(); s.openJuicer(); }); await t.wait(400); } },
      { name: 'fillet', async go(t) { await t.key('Escape'); await t.on('Cooking', (s) => s.openPrep(0)); await t.wait(400); } },
      { name: 'closed', go: (t) => t.start('Cooking', { state: { caught: [] } }) },
    ],
  },
  {
    name: 'truck', scenes: ['FoodTruck'], save: SAVE, states: [
      { name: 'baking', go: (t) => t.start('FoodTruck', { state: { day: MARKET_DAY, cravings: [1, 2, 3, 4, 5], caught: CATCH, tonightLocation: 'truck' } }) },
      { name: 'guests', async go(t) {
        await t.click(/Quick bake/);
        await t.when('FoodTruck', (s) => s.serving && s.night.seats.every(Boolean));
        await hintGone(t);
        await t.on('FoodTruck', (s) => {
          for (const g of s.night.seats) { g.name = 'Captain Moon'; for (const o of [g.order, ...(g.platter?.dishes.map((d) => d.order) ?? [])]) Object.assign(o, { sauce: 'Gochujang Mayo', garnish: 'Pickles' }); }
          Object.assign(s.jug, { fruit: 'passionfruit', pressed: 7, mix: 'watermelon' }); s.jug.cut?.fill?.(true); s.showJug(); s.night.streak = 12;
        });
        await t.on('FoodTruck', speak);
        await t.wait(300);
      } },
      { name: 'smoothies', async go(t) { await t.on('FoodTruck', (s) => { s.jug.pressed = 0; s.jug.cut?.fill?.(false); s.showJug(); s.openStation(); }); await t.wait(400); } },
      { name: 'closed', go: (t) => t.start('FoodTruck', { state: { caught: [] } }) },
    ],
  },
  {
    name: 'sushi', scenes: ['Sushi'], save: SAVE, states: [
      { name: 'guests', async go(t) {
        await t.start('Sushi', { state: { day: SURF_DAY, cravings: [1, 2, 3, 4, 5], caught: CATCH, legendRecords: { 'goliath-grouper': { weight: 210, day: null }, 'tiger-shark': { weight: 412.7, day: 23 } } } });
        await t.when('Sushi', (s) => s.night.seats.every(Boolean));
        await hintGone(t);
        await t.on('Sushi', (s) => {
          for (const g of s.night.seats) { g.name = 'Captain Moon'; for (const o of [g.order, ...(g.platter?.dishes.map((d) => d.order) ?? [])]) if (o.kind === 'sushi') Object.assign(o, { style: 'Sashimi', finish: 'Chili Oil' }); }
        });
        await t.on('Sushi', speak);
        await t.wait(300);
      } },
      { name: 'assembling', async go(t) {
        await t.on('Sushi', (s) => { const at = s.night.seats.findIndex((g) => g.order.kind === 'sushi'); s.select(at); const p = s.night.plates[at]; p.slices = p.slices.map(() => ({ score: 1 })); });
        await t.wait(400);
      } },
      { name: 'trophies', async go(t) { await t.on('Sushi', (s) => s.trophies.view()); await t.wait(400); } },
      { name: 'wall', async go(t) { await t.key('Escape'); await t.key('n'); await t.page.locator('.wall-reader').waitFor(); } },
      { name: 'bar', async go(t) {
        await t.key('Escape');
        await t.on('Sushi', (s) => { s.selected = s.night.drinks.findIndex(Boolean); s.openBar(); });
        await t.wait(400);
      } },
      { name: 'closed', go: (t) => t.start('Sushi', { state: { caught: [] } }) },
    ],
  },
  {
    name: 'night', scenes: ['NightSummary'], save: SAILED, states: [
      { name: 'receipt', async go(t) {
        const served = [plate('sardine', 1, 9), plate('red-tilefish', 2, 24), plate('sea-bream', 3, 60), plate('spanish-mackerel', 3, 88)];
        await t.run((names) => {
          for (const [i, species] of names.entries()) globalThis.__state.ledgerPlate({ species, listPrice: 30 + i, accuracyAdjust: -4, craving: 30, streak: 12, flip: 8, tight: 6, juice: 9, fog: 5, cat: 4, regular: 7, trending: 6, garnish: 5, platter: 10, perfect: i % 2 === 0, missed: i % 2 === 1 });
        }, CATCH);
        await t.start('NightSummary', { state: { day: MARKET_DAY, served, unserved: 2, regularTonight: { id: 'sora', served: true } } });
        // The night wins a trophy: let its toast come and go.
        await t.until(() => document.querySelector('.award'));
        await t.until(() => !document.querySelector('.award'));
      } },
    ],
  },
  {
    name: 'harbor', scenes: ['UpgradeShop'], save: SAVE, states: [
      { name: 'open view', async go(t) { await t.start('UpgradeShop'); await t.until(() => !document.querySelector('.award')); await t.wait(500); } },
      { name: 'hidden buttons', async go(t) { await t.key('h'); await t.wait(400); } },
      { name: 'upgrades', async go(t) { await t.key('h'); await t.wait(400); await t.click('Upgrades', true); await t.wait(300); } },
      { name: 'customize', async go(t) { await t.key('ArrowRight'); await t.wait(300); } },
      { name: 'locations', async go(t) { await t.key('Escape'); await t.click('Locations', true); await t.wait(300); } },
      { name: 'activities', async go(t) { await t.key('Escape'); await t.click('Mini-Games', true); await t.wait(300); } },
      { name: 'your cat', async go(t) { await t.key('Escape'); await t.click('How your cat is doing', true); await t.wait(300); } },
      { name: 'surfboards', async go(t) { await t.key('Escape'); await t.click('Upgrades', true); await t.key('ArrowRight'); await t.click('Surfboards', true); await t.wait(300); } },
      { name: 'paused', async go(t) { await t.key('Escape'); await pause(t); } },
      { name: 'replays', async go(t) { await t.click('Replay cutscenes'); await t.wait(200); } },
      { name: 'controls', async go(t) { await t.key('Escape'); await t.click('Controls', true); } },
    ],
  },
  {
    name: 'harbor-new', scenes: ['UpgradeShop'], save: NEW, states: [
      { name: 'open view', async go(t) { await t.start('UpgradeShop'); await t.until(() => !document.querySelector('.award')); await t.wait(500); } },
      { name: 'upgrades', async go(t) { await t.click('Upgrades', true); await t.wait(300); } },
      { name: 'locations', async go(t) { await t.key('Escape'); await t.click('Locations', true); await t.wait(300); } },
      { name: 'activities', async go(t) { await t.key('Escape'); await t.click('Mini-Games', true); await t.wait(300); } },
    ],
  },
  {
    name: 'harbor-late', scenes: ['UpgradeShop'], save: SAILED, states: [
      { name: 'open view', async go(t) { await t.start('UpgradeShop', { state: { day: MARKET_DAY } }); await t.until(() => document.querySelector('.ks-scrim') && !document.querySelector('.award')); await t.wait(500); } },
      { name: 'keepsakes', async go(t) { await t.click('Upgrades', true); await t.key('ArrowRight'); await t.press('.ks-open'); await t.wait(300); } },
      { name: 'old box', async go(t) { await t.key('Escape'); await t.on('UpgradeShop', (s) => s.openBox()); await t.page.locator('.keepbox').waitFor(); await t.wait(900); } },
    ],
  },
  {
    name: 'logbook', scenes: ['FishJournal'], save: SAVE, states: [
      { name: 'species', go: (t) => t.start('FishJournal', { data: { returnTo: 'UpgradeShop' } }) },
      ...['legendaries', 'records', 'rivals', 'festivals', 'trophies', 'album'].map((name, i) => ({ name, async go(t) { await t.key(String(i + 2)); await t.wait(300); } })),
      { name: 'regulars', async go(t) { await t.key('3'); await t.on('FishJournal', (s) => s.turnRecords()); await t.wait(200); } },
      { name: 'replays', async go(t) { await t.on('FishJournal', (s) => s.openReplays()); await t.wait(200); } },
    ],
  },
  {
    name: 'pots', scenes: ['TrapHaul'], save: SAVE, states: [
      { name: 'placing', go: (t) => t.start('TrapHaul', { data: { from: 'harbor' } }) },
      { name: 'hauling', go: (t) => t.start('TrapHaul', { state: { crabTraps: { owned: 2, deployed: true, lastHaulDay: 9, deployedDay: 10, shrimpLogged: 6, spots: ['good', 'perfect'] } } }) },
      { name: 'leaving', go: (t) => t.on('TrapHaul', (s) => s.askLeave()) },
      { name: 'sold', async go(t) { await t.on('TrapHaul', (s) => { s.leaveCard.close?.(); s.begun = true; s.landed = { ...s.pots[0].loot }; s.showSummary(); }); await t.wait(900); } },
    ],
  },
  {
    name: 'detector', scenes: ['MetalDetector'], save: SAVE, states: [
      { name: 'sweeping', go: (t) => t.start('MetalDetector') },
      { name: 'leaving', go: (t) => t.on('MetalDetector', (s) => s.askLeave()) },
      { name: 'finds', async go(t) { await t.key('Escape'); await t.on('MetalDetector', (s) => { s.begin(); for (const f of s.hunt.targets.slice(0, 5)) s.hunt.finds.push(f); s.showSummary(); }); await t.wait(900); } },
    ],
  },
  {
    name: 'reef', scenes: ['ReefDive'], save: SAVE, states: [
      { name: 'start', go: (t) => t.start('ReefDive') },
      { name: 'diving', async go(t) { await t.on('ReefDive', (s) => { s.start(); s.sim.breath = 30; s.runDive(0.01); s.say('Hold Space or the mouse button, let go on the gold'); }); await t.wait(300); } },
      { name: 'leaving', go: (t) => t.on('ReefDive', (s) => s.askLeave()) },
      { name: 'sorting', async go(t) { await t.key('Escape'); await t.on('ReefDive', (s) => { s.sim.haul.push({ kind: 'abalone', cash: 0 }, { kind: 'uni', cash: 0 }, { kind: 'uni', cash: 0 }, { kind: 'pearl', cash: 90 }); s.sim.over = 'safe'; s.showSummary(); }); await t.wait(900); } },
    ],
  },
  {
    name: 'derby', scenes: ['CastingDerby'], save: SAVE, states: [
      { name: 'modes', go: (t) => t.start('CastingDerby') },
      { name: 'practice', async go(t) { await t.on('CastingDerby', (s) => s.play('practice')); await t.wait(400); } },
      { name: 'round', async go(t) { await t.on('CastingDerby', (s) => { s.menu(); s.play('best3'); }); await t.wait(400); } },
      { name: 'leaving', go: (t) => t.on('CastingDerby', (s) => s.askLeave()) },
      { name: 'results', async go(t) { await t.key('Escape'); await t.on('CastingDerby', (s) => { s.begun = true; s.showSummary(); }); await t.wait(1200); } },
    ],
  },
  {
    name: 'volleyball', scenes: ['Volleyball'], save: SAVE, states: [
      { name: 'card', go: (t) => t.start('Volleyball', { state: { day: QUIET_DAY } }) },
      { name: 'match', async go(t) { await t.on('Volleyball', (s) => s.play('friendly')); await t.wait(300); } },
      { name: 'leaving', go: (t) => t.on('Volleyball', (s) => s.askLeave()) },
      { name: 'result', async go(t) { await t.key('Escape'); await t.on('Volleyball', (s) => { s.begun = true; s.match.score = { us: 7, them: 5 }; s.match.phase = 'over'; s.finish(); s.result(); }); await t.wait(500); } },
      { name: 'tournament', go: (t) => t.start('Volleyball', { state: { day: CUP_DAY, volleyball: { paidDay: 0, bestStars: 2, titles: 1, ball: 1, cup: null } } }) },
    ],
  },
  {
    name: 'photo', scenes: [], save: SAVE, states: [
      { name: 'framing', async go(t) { await t.start('UpgradeShop'); await t.until(() => !document.querySelector('.award')); await t.key('c'); await t.page.locator('.photo-ui .polaroid canvas').waitFor(); await t.wait(200); } },
      { name: 'the print', async go(t) { await t.key('Space'); await t.click('Save as PNG').catch(() => undefined); await t.wait(3200); } },
    ],
  },
  {
    name: 'crossing', scenes: ['Voyage', 'Cove'], save: saved('save-v19', { ...JSON.parse(SAILED), resumeAt: 'shore' }), states: [
      { name: 'ashore', async go(t) { await t.key('Enter'); await t.scene('Cove'); await t.when('Cove', (s) => s.t > 2.5); await t.wait(300); } },
      { name: 'by the hammock', async go(t) { await t.on('Cove', (s) => { s.walk.x = 236; }); await t.wait(200); } },
      { name: 'the photo', async go(t) { await t.on('Cove', (s) => { s.begin('photo'); s.clock = 6; }); await t.wait(200); } },
      { name: 'credits', async go(t) { await t.on('Cove', (s) => { s.clock = 1000; }); await t.when('Cove', (s) => s.act === 'credits'); await t.on('Cove', (s) => { s.clock = 15; }); await t.wait(200); } },
      { name: 'the choice', async go(t) { await t.on('Cove', (s) => { s.clock = 1000; }); await t.when('Cove', (s) => s.act === 'choice'); await t.wait(400); } },
      { name: 'paused', async go(t) { await pause(t); } },
      { name: 'at sea', async go(t) { await t.start('Voyage'); await t.on('Voyage', (s) => { s.clock = 31; }); await t.wait(200); } },
    ],
  },
  {
    name: 'unplugged', scenes: [], save: SAVE, states: [
      { name: 'notice', async go(t) {
        await t.start('UpgradeShop');
        await t.until(() => !document.querySelector('.award'));
        await t.run(async () => {
          // The game reads the pad once a frame, so a press lasts frames, not milliseconds.
          const wait = async () => { for (let i = 0; i < 2; i++) await new Promise(requestAnimationFrame); }, { buttons } = globalThis.__pad;
          buttons[13] = { pressed: true, value: 1 }; await wait(); buttons[13] = { pressed: false, value: 0 }; await wait();
          navigator.getGamepads = () => [];
        });
        await t.page.locator('.pad-lost').waitFor();
      } },
    ],
  },
];
