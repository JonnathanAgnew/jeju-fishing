# Jeju Fishing: build notes

How each version was built, moved here from CLAUDE.md. Look up the section for the scene you're changing.
Where sections disagree, the newest one wins, and the code wins over all of them.

**Current version: `v1.0.4`** (everything below).

## Project Overview
**Jeju Fishing** is a 2D pixel-art **day/night fishing and restaurant cooking** web game inspired by the 16/32-bit visual style and progression loop of *Dave the Diver*.

### Core Loop (Day → Cooler → Night → Upgrade)
1. **Morning Briefing & Day Cycle — Fishing (a 90-second timer, 120 from Day 6 and 150 from Day 11):**
   - Before casting, show **Tonight's 2 Cravings** (2.0× sell bonus, weighted to roll Tier 1–3 fish more often than Tier 4–5 so lower/mid fish stay competitive).
   - Fish from your boat (starts as a Plywood Raft with a **5-slot Lunchbox**; v0.4).
   - Drop your hook vertically through 5 ocean depth tiers (**all 5 tiers unlocked from Day 1**): Tier 1 at the surface → Tier 3 mid-depth → Tier 5 at the bottom.
   - **Hook Steering:** While sinking, the player can gently steer the hook left/right (`A`/`D` or mouse) to weave past unwanted fish and aim for specific silhouettes.
   - **Skill-Based Catching Minigame (Ramping Chaos):**
     - Keep the player-controlled needle inside the moving green zone while reeling up.
     - All fish start manageable, but higher-tier fish progressively ramp up in speed, erratic movement, and **violent bar shaking** as they get closer to the surface.
     - Leaving the green zone drains the line-tension buffer; if it empties, the line snaps and the fish escapes.
     - Even with a **Level 5 rod**, Tier 5 fish remain a genuine skill test (player skill > gear).
   - **End-of-Day Cooler Selection:** Players can catch more fish than their cooler holds during the 90s. At day's end, if total slots exceed capacity, they choose which fish to keep and which to release (with Tonight's Cravings highlighted).

2. **Night Cycle — Location 1: Beach Grill (No Customer Timers):**
   - Cook the fish from your cooler on a beach grill with **1 to 3 slots** (grill tier, v0.7), with up to 3 customers seated at once. **Do NOT add customer patience/countdown timers**—gameplay is about cooking precision, not panic.
   - **Open/Close Grill Lid Mechanic:**
     - **Closed Lid:** Rapidly raises grill temperature and cooks fish faster, but **hides the fish's exact cook bars** (player reads the outside thermometer gauge + smoke/sizzle visual cues).
     - **Open Lid:** Lowers grill temperature and reveals exact cook progress on every slot.
   - **5 Cook Tiers:** `1. Raw` (undercooked fail) → `2. Light Sear` → `3. Medium` → `4. Well-Blackened` → `5. Burnt` (overcooked fail).
   - **5 Seasonings:** Plain, Salt & Pepper, Old Bay Spice, Garlic & Herb, Jeju Chili Rub.
   - **5 Toppings:** None, Soy Sauce, Mayo, Tartar Sauce, Citrus Ponzu.
   - Each customer orders a specific fish (from what's in your cooler), a target doneness (`Light Sear`, `Medium`, or `Well-Blackened`), a seasoning, and a topping.
   - Payout scales with fish base price × Craving bonus (2.0×) × order accuracy (doneness + seasoning + topping). Accuracy also drives **Customer Satisfaction**.

3. **Night Summary & Upgrade Shop:**
   - Display nightly earnings, 1–2 short funny Yelp/Google-style customer reviews, updated star rating, and a local leaderboard comparing your spot against 4 rival restaurants.
   - Spend earnings to upgrade:
     - **Boat & Cooler** (starts: Plywood Raft, 5 slots → larger boats/coolers, 6 levels).
     - **Fishing Rod (Lv. 1–6)** (faster drop & reel speed, slightly calmer tempo/shake, stronger line-tension buffer).
     - **Beach Grill (Lv. 1–3)** (v0.7: 1 → 2 → 3 grill slots, nothing else changes).
   - Display **Location 2 (Food Truck — Fish Po'Boys)** and **Location 3 (Pier Sunset Restaurant — Sushi)** in the shop as locked "Coming Soon" previews for the Option A demo.
   - Persist progress in `localStorage`.

---

## v0.2 Alpha (built)
**Pass 1, gameplay feel:** hold-to-drop / release-to-reel hook that also snags fish on the way up; Tier 1 spawns kept clear of the boat; rod level scales drop and empty-reel speed; high-tier bar shake is real needle/zone turbulence; depth-band labels plus a live tier badge; End Day Early; daily **Sea Conditions** (Calm Seas, Strong Current, Tuna Run, Clear Waters; `src/config/seaData.ts`). Grill heat changes at half speed, the doneness windows narrow (Light Sear 28 → Medium 18 → Well-Blackened 11), Raw fish can't be served, the night auto-ends when every fish is served, and consecutive perfect plates earn a +10%-per-plate streak bonus. Harbor stat comparison (yellow now / green upgrade), pixel-art stars, Pause menu, procedural Web Audio (`src/systems/AudioManager.ts`), and bite/landing/PERFECT juice.

**Pass 2, customization and progression:**
- **Title:** `v0.2 Alpha` badge. New Game opens the Avatar Customization screen first.
- **Avatar (`24×32` world units):** painted by `src/ui/people/` (Spec 13); idle breathing + blink, walk and sit animations (`src/ui/avatarArt.ts`). `AvatarCustomizeScene`: Male/Female, 10 hairstyles each, 8 hair colors, 8 skin tones, 5 fisher outfits (Beach Tee & Board Shorts, Fisherman's Vest & Cargo Shorts, Striped Sailor Shirt & Overalls, Harbor Rain Slicker & Waders, Jeju Diver Wetsuit) with top/bottom colors. Shown on the boat, in the vignettes and at the grill. Reachable from the Harbor anytime.
- **Boats:** redrawn with 3-tone shading, outlines, wave bob and animated foam (`src/ui/boatArt.ts`, `src/ui/boat/`): Old Kayak `56×22` (paddle + strapped Yeti-style cooler) up to Island Cruiser `96×36`. `BoatCustomizeScene` (Harbor > Boat look): 10 kayak paints at $100 each; 3 themed decals per upgraded boat ($150) with free decal colors. Everything owned stays owned.
- **Transition vignettes (`TransitionScene`, ~2.5 s, click/Space to skip):** morning (avatar boards the boat at the dock and heads out) and evening (returns at sunset and opens the Beach Grill).
- **Fish Journal (`FishJournalScene`, from the Harbor and Pause menu):** 5 species, total caught, best single-plate payout, perfect plates, and milestone medals with cash bonuses (`src/config/journalData.ts`, `src/systems/JournalSystem.ts`).
- **Rival Milestones:** passing each of the 4 rivals' ratings gives a one-time popup + a cooler sticker shown on the boat and the night summary.
- **UI Scale (Pause menu):** Compact 85% / Normal 100% / Large 115% / Extra Large 130%, applied live to the HUD, buttons, depth meter, cooler tiles and order tickets (`src/ui/uiScale.ts`). Groups that would leave the screen or cover the grill are capped at the largest size that fits.
- **Save data:** `GameState` + `SaveSystem` persist avatar, boat cosmetics, journal and rival milestones in `localStorage` (avatar also under its own key; UI scale and audio mutes under theirs).

---

## v0.3 Alpha, Pass 1 (built)
- **Catch controls:** the needle follows the mouse X automatically (no click), with capped speed and acceleration toward the cursor so it never teleports; `A`/`D` and arrows take over when pressed (`MINIGAME.pointer*` in `fishData.ts`). Empty-hook reel-back speed halved (Rod Lv.1 100 → Lv.5 170 px/s). Day 1 shows a fading control hint card.
- **Beach Grill:** closed-lid heat rises at full speed to ~180°C, then tapers asymptotically toward max (`GRILL.taper*` in `cookingData.ts`). Double-click a grilling fish or its guest to plate and serve instantly (fly-to-guest animation + rating popup); a single click only selects. A Burnt plate pays `$0` and scores 0% satisfaction.
- **Soft-lock fix:** `goTo` ignores a second navigation while a fade is running and stops overlays; the Title screen stops any leftover paused scene. Continue returns to the Harbor Shop if you quit from there (`resumeAt` in the save).
- **Harbor gear previews:** Boat and Rod cards show pixel-art Now → Next windows (your boat's real paint, decals and stickers) via `src/ui/gearPreview.ts`.
- **16 species** (`SPECIES` in `fishData.ts`): each tier's base fight is scaled by species traits (darters speed up the green zone, heavy fish drain line strength). Cravings stay per tier. Journal tracks species with tier tabs; v0.2 saves migrate to the classic species of each tier.

## v0.3 Alpha, Pass 2 (built): crisp high-res UI + Liquid Glass ocean theme
- **Resolution:** the world is still laid out in `480×270` units, but the canvas is `960×540`. Every scene's main camera is zoomed `RENDER_ZOOM = 2` from the top-left (patched once in `main.ts`), so pixel art renders at a crisp 2× integer scale. Rules: never set camera zoom to 1 or use camera `setBounds` (Fishing clamps scroll by hand); `pointer.x/y` are canvas px, so divide by `RENDER_ZOOM` (or use `worldX/worldY`); 0.5 world px = 1 canvas px hairline.
- **Text:** `text()` in `widgets.ts` returns a vector `Phaser.GameObjects.Text` (system UI font, rasterized at 4× and smoothed), sharp at every UI Scale (85/100/115/130%). The `scale` option sets font size; object scale stays free for UI Scale. The old 5×7 pixel font is no longer used for UI.
- **Glass UI kit (`widgets.ts`, colors in `GLASS` in `gameConfig.ts`):** `glassPanel` (ice/sky/deep/navy tones, rounded, sheen, specular top edge, ocean-blue shadow), `glassPill`, and `button` variants primary ocean-teal / secondary frosted ice / danger coral. Navy `#0c2a44` text on light glass, white on deep glass or scenery. `stonePanel` remains as a legacy alias that draws ice glass.
- **Title:** pixel-art Florida Lake at golden hour (`src/ui/lake/lakeArt.ts`): dithered sky, cypress and palm treeline, reflections, four boats with anglers casting on staggered timers, egret, birds, dragonflies, lily pads. Glass title card, `v0.3 Alpha` badge and a "Vibe Coded by Jay Jay" credit pill.
- **All screens** (Fishing HUD and briefing, catch bar, cooler, Harbor and customization, grill tickets and HUD, night summary, Fish Journal, Pause menu, transitions, award toasts) use the glass theme.

## v0.3 Alpha, Pass 3 (built): native-DPI HTML Liquid Glass overlay
- **Overlay (`src/ui/dom/UiOverlay.ts`, `src/ui/dom/glass.css`):** `#ui-root` (in `index.html`) is kept on the canvas's exact CSS rect (ResizeObserver + window/visualViewport resize + Phaser scale resize). It sets `--k` (canvas width / 960) and `--ui-scale`; root font-size is `16px × --k × --ui-scale`, so DOM UI sized in `em` scales with the canvas and UI Scale. The root is `pointer-events: none`; only buttons, `.ui-interactive` and dialogs take clicks, so canvas play passes through. `mountSceneUi(scene, theme)` mounts a per-scene layer that is removed on shutdown/destroy, hidden on pause/sleep (e.g. under the Fish Journal overlay) and fades with the camera fade. Glass buttons drop focus after mouse clicks so game keys (Space/Enter) never re-press them.
- **Fonts:** Google Fonts `Fredoka` 600/700 (display titles) and `Plus Jakarta Sans` 500/600/700 with tabular numbers (HUD, buttons).
- **Themes:** `.theme-lake-dusk` (Title), `.theme-nautical` (Fishing), `.theme-boathouse` (Harbor Shop, ready for migration), `.theme-ember` (Beach Grill). Real `backdrop-filter: blur(16px) saturate(145%)`, soft top-to-bottom reflection, 1px themed rim.
- **UI Scale default is now Compact 85%** (key `jeju-fishing-ui-scale-v2`).
- **Title screen** and **Pause menu** are HTML glass. The Phaser canvas keeps only the pixel-art lake. Title settings gear opens Sound / Music / UI Scale. Other scenes still use the Phaser glass kit in `widgets.ts`.

## v0.3 Alpha, Pass 4 (built): glass HUDs + new pixel-art sets on the 3 core screens
- **Fishing:** Jeju coast backdrop (`src/ui/fishing/coastArt.ts`: Hallasan, Seongsan, basalt sea stacks, clouds, gulls, boat ripples; kelp/bubbles T1-T2, coral + sunken stone lantern T3-T4, volcanic trench + glowing specks T5; haenyeo / turtle / Calm-Seas dolphin cameos). DOM HUD `src/ui/dom/fishingHud.ts` (+ `.css`, `.theme-nautical`): day/clock, sea pill, cravings chips, cooler pill, brass depth finder, depth-tier tag, hint, End day early, briefing and end-of-day cards.
- **Harbor Shop:** golden-hour dock (`src/ui/shop/harborArt.ts`: boathouse, pilings, swaying lanterns, the player's real boat on a cleat, dock cat that hops up after a purchase, "Jay's Bait & Tackle" chalkboard, gulls). DOM UI `src/ui/dom/shopOverlay.ts` (`.theme-boathouse`): wallet, Boat & Cooler and Fishing Rod cards with crisp RenderTexture-snapshot previews, Locations strip, bottom nav.
- **Beach Grill:** moonlit charcoal shack (`src/ui/cooking/shackArt.ts`: string lights, flickering neon fish sign, spice shelf, coals and embers that follow grill temp, crab / boombox / cooler eggs). DOM UI `src/ui/dom/cookingOverlay.ts` (`.theme-ember`): top bar with Pause, 3 order tickets (click = click that guest; no timers; nothing leaks while the lid is closed), temp gauge + lid toggle + Serve, seasoning/topping trays. PauseMenu's own HUD button is hidden on this scene by scoped CSS.
- **Award toasts** (`milestonePopup.ts`) are DOM now (`src/ui/dom/awards.css`), so they show above the HUD layers.
- Each scene's CSS is scoped under its own layer class; workers never edit `glass.css`, `UiOverlay.ts` or `uiScale.ts`.
- Still Phaser UI: Avatar customize, Night summary, Fish Journal, Transition vignettes, catch minigame bar. (Boat Look went DOM in v0.4 Pass 1; Cooler select is a Phaser grid with a DOM side panel since v0.4 Pass 2.)

## v0.4 Alpha, Pass 1 (built): starter gear, slower economy, Tug Bubbles
- **6-level gear ladders** (`upgradeData.ts`): new Lv.1 `Plywood Raft` (Lunchbox, 5 slots, pixel raft on blue drums in `boatModels.ts`) and `Stick & String` rod (crooked branch + knotted string in `gearPreview.ts` / `boatArt.ts`). Old Kayak $180 → Island Cruiser $3800; Bamboo $120 → Halla Master $2800.
- **Save format v4** (`SaveData.version`): `SaveSystem.migrate()` moves v0.3 saves up one boat and rod level, turns the kayak `paint` into per-boat `paints`, and shifts decals from levels 2-5 to 3-6. `fromSave` only clamps.
- **Economy:** tier bases $8 / $20 / $50 / $105 / $170. **Taste of the Day** (2× cravings) is locked on Days 1-5 (`CRAVINGS_UNLOCK_DAY` in `GameState.ts`, `rollCravings()` returns `[]`): no cravings pill, a "New in town · Day X/5" note in the briefing, and a Day 6 celebration banner.
- **Tug Bubble QTE** (`CatchMinigame.ts`, `MINIGAME.bubble`): while you hold the green zone a bubble rides it; Space / click as the shrinking ring crosses outer / middle / core = Good 2× / Great 2.5× / Perfect 3× reel burst. Missing or ignoring it costs nothing.
- **Hull paint on every boat** (`BoatCosmetics.paints` per level, owned paints shared). Boat Look screen is DOM glass (`src/ui/dom/boatLookOverlay.ts` + `boatLook.css`, `.theme-boathouse`) with Hull Paint and Decals tabs over a full-screen pixel harbor.
- **Fixes:** serving is blocked while the grill lid is closed (lid rattle + "Open the lid first"); one bottom hint pill on Day 1; "Last Cast": nightfall waits for a hooked fish; camera leads upward while reeling an empty hook (`OCEAN.reelLookAhead`).
- **Dark glass:** new `night` / `slate` glass tones and a `glass` button variant in `widgets.ts`; catch bar, plate popup, Avatar, Night Summary and Fish Journal use them. Beach Grill tickets are denser.

## v0.4 Alpha, Pass 2 (built): Pack the Cooler + Harbor cats
- **Pack the Cooler** (`CoolerSelectScene.ts`, `src/systems/CoolerPacker.ts`, `src/config/coolerData.ts`, DOM panel `src/ui/dom/coolerOverlay.ts` + `.css`, `.theme-nautical`): every day with a catch ends here. Grids by boat level: 3×2 (ice pack bottom-right), 5×2, 5×3, 6×4 (2 corner ice packs), 6×5, 8×5. Each fish is a polyomino by tier/species (`SHAPES`, `SPECIES_SHAPE`). Drag and drop, right-click or `R` rotates, green snap outline when it fits, red shake when blocked. Unpacked fish are released. Filling 100% of usable tiles sets `state.tightPack` (reset in `startDay`), which adds `TIGHT_PACK_TIP` (+10%, `cookingData.ts`) to every plate that night. **Auto-Pack** is a value-first branch-and-bound solver; "Auto-Pack on arrival" (`state.autoPackOnArrival`, saved) unlocks at Boat Lv.3.
- **Harbor cats** (`harborArt.ts`, `UpgradeShopScene.ts`): a pettable dock cat with a 4-day pier routine by `day % 4` (0 Cooler Nap, 1 Pier Stroll, 2 Pier Fishing with a sardine, 3 Sunset Hangout with his black-cat girlfriend; both pettable). Petting gives squint/stretch, hearts and a purr; ambient meows every ~14-22 s. Clicks reach the canvas through `#ui-root`. Debug: `window.__catMode = 0..3` before entering the Harbor. The cooler on the pier is now drawn live with the cats.
- **Audio** (`AudioManager.ts`): procedural `purr(kind)` and `meow(kind, volume)` (tom lower, queen higher) on the SFX bus, silent when Sound is off.

## v0.5 Alpha, Pass 1 (built): slower start, itemized receipt, juicier tug, hands-on grill
- **Economy:** `STARTING_RATING` 1.5 (a perfect Night 1 lands ~2.9, below every rival). Bounties trimmed in `journalData.ts`: discovery $5/8/15/25/40, Bronze species badges halved (Silver/Gold unchanged), `PERFECT_GOALS` [[10,40],[30,150]], `BEST_PLATE_GOALS` [[150,40],[350,120]], `RIVAL_PASS_CASH` 25. Cooking accuracy / perfect / streak / tight-pack multipliers are unchanged.
- **Night Receipt:** `state.ledger` (`NightLedger` in `GameState.ts`) records fish sold at list price, the missed-details adjustment, Taste of the Day bonus, perfect-streak tips, Crispy Flip tips, Fresh-Packed tips and every bounty since the morning (`JournalSystem.grant` / rival passes). Plate pieces always sum to the payout (`CookingScene.recordReceipt`). `NightSummaryScene` shows it line by line, folding long nights into "+N more", then Night Total and Jar balance.
- **Day 1:** the briefing is a How to Fish card (`fishingHud.ts showTutorial`) with a "Got it — Cast Out!" button; Days 2-5 keep "New in town".
- **Tug QTE:** bubble radii 1.8× (`MINIGAME.bubble`), luminous contracting ring + glow pulse. Grade juice tunables `hitStopMs` / `yank` / `camKick` / `zoomKick`; banners GOOD! / GREAT! / PERFECT!! in `CatchMinigame.banner`; shockwaves, flash, shake and zoom punch in `FishingScene.tugPop` (zoom punch re-centres by scrolling, camera follow lives in `camY`). Richer `audio.tugPop`.
- **Cooler:** tray fish rotate (↻ badge, right-click, or R while hovering) and keep that rotation when dragged onto the ice.
- **Beach Grill:** shaker + flakes ("EVEN COAT!"), zigzag sauce drizzle (also drag across a sauced fillet to paint), spatula flip ring from 36% to the 50% sweet spot (`FLIP`, click or F; CRISPY FLIP = `CRISPY_FLIP_TIP` +5%; late or no flip never burns), bamboo fan (+25°C, `FAN`), Tier 4-5 trophy cutting board (`PREP`, the grill pauses while you fillet). Props drawn in `shackArt.ts`; new SFX `shaker/drizzle/flip/fan/chop`.

## v0.5 Alpha, Pass 2 (built): Your Cat, Legendary Abyss fish, Navigator's Logbook
- **Save format v5** (`SAVE_VERSION` in `GameState.ts`): adds `catCosmetics` and `journal.stats` (per species `count`, `maxWeightKg`, `fastestCatchSec`, `bestPlatePayout`). v4 saves load with the classic orange tabby and records built from their species tallies (0 = not recorded yet).
- **Your Cat** (`CatCustomizeScene.ts`, DOM `src/ui/dom/catLookOverlay.ts` + `catLook.css`, `.theme-boathouse`; data `src/config/catCosmeticsData.ts`): Harbor nav button "Your Cat". 10 breeds (ears, tail, face, eye color, fluff, signature colors), 4 sizes (Small, Medium, Fluffy, Chonk), 6 fur patterns, 7 pattern colors, 7 base coats. Free, saves on every pick, Randomize / Classic tom. Big live preview on a sunset pier (Sit / Stroll / Nap, blink, tail swish, click to pet = hearts + purr, idle meows). `src/ui/shop/catStyle.ts` restyles the harbor sprite rows (ears, tail plume, face, pattern recolor, size widen/shrink, fluff fringe); `harborArt.ts` draws the player's cat in all 4 pier routines (the black queen is unchanged). `drawCatPose` / `drawHeart` are exported for the preview.
- **Legendary fish** (`LEGENDARIES` + `LEGENDARY` tuning in `fishData.ts`, kept out of `SPECIES` so normal rolls, badges and the 16-species chart are unchanged): Goliath Grouper $340, Giant Bluefin Tuna $380, Super Swordfish $410, Tiger Shark $450 (Tier 5 depth and cooler size). Day 10+, 15% a day, at most one, cruising near the Abyss floor as a dark silhouette with a gold / crimson additive shimmer, sonar pings (`audio.sonar`) and ring pulses. Debug: `window.__legendary = '<id>'` before the day. Fight (`CatchMinigame`, `legendary`): stamina bar plate above the catch bar; cycles Fighting -> Diving (crimson zone; reeling inside it drains the line up to 2x after a 0.7 s warning ramp, red sparks + "DON'T REEL — DIVING!"; one-at-a-time rhythm bubbles anywhere on the bar chunk stamina 12/17/24%, misses cost nothing) -> Tired at 0 stamina (wide calm emerald zone, 1.6x reel, rising bubbles, the only phase it can be landed in) -> refill and repeat. New SFX `sonar/legendHook/dive/strain/rhythmCue/tired/legendLand`. Landing pays a one-time $75 `LEGEND_CASH` bounty (`legend-<id>` badge, on the Night Receipt).
- **Catch records:** every landed fish rolls a weight (`rollWeightKg`, `WEIGHT_KG` per tier) shown in the catch toast; fight time comes from `CatchMinigame.elapsed`; `recordPlate` now takes the species.
- **Navigator's Logbook** (`FishJournalScene.ts`, Phaser canvas art, serif ink text): leather book on a walnut desk, aged parchment pages with worn edges, stitched spine, compass-rose watermark, crimson ribbon, brass Close plate. Leather side tabs (1-4): Species (4x4 card grid, uncaught = sepia "???" + depth hint; field-guide entry with depth gauge, flavor + fight note from `SPECIES_FLAVOR`, records, Bronze/Silver/Gold wax seals + progress), Legendaries (crimson-and-gold trophy plates, Legendary wax seal once landed), Records (totals, record holders, medal shelf with captions), Rivals. Still opens as an overlay from the Pause menu.

## v0.6 Alpha, Pass 1 (built): Pier Activities, Special Orders, crab pots, 2x Tug Bubble
- **Save format v6:** `specialOrders`, `crabTraps` (also `deployedDay` and `shrimpLogged`), `sideActivityDays`, `hallabongStock`, `reefLuxuryToppings`, `lastSurfboard`, `derbyBestScore`. All default safely in `fromSave()`.
- **Pier Activities hub** (`src/ui/dom/pierHub.ts` + `.css`): button on the Harbor's Locations strip with a live pill, opening one glass sheet. All rules (money, readiness, statuses, saving) live in `src/systems/PierActivities.ts`; add a side game by adding an entry to `pierActivities()`. Side scenes get `{ from: 'harbor' }` and return with `goTo(this, 'UpgradeShop', { pier: true })`.
- **Special Orders** (`SpecialOrdersScene`, `ordersData.ts`, `src/ui/orders/boardArt.ts`, `ordersOverlay.ts`): 3 orders a day at 1.5-2x list price, tiers gated by day and rod (`TIER_ACCESS`). Read them at the Harbor; after fishing, the board opens by itself before Pack the Cooler when the catch matches an order. Each fish pays its share at once, so part deliveries count. Day hand-ins show on the Night Receipt. Fish that never reached the grill stay raw in `state.cooler` until you head out, and can be handed in at the Harbor.
- **Crab & shrimp pots** (`TrapHaulScene`, `trapData.ts`, Phaser-free physics in `src/systems/TrapHaul.ts`, art in `src/ui/traps/`): up to 3 pots ($120 / $260 / $450), dropped free from the hub, ready the next morning. Hold or tap to crank; the green tension band reels fastest, swells yank the rope, a snap loses that pot's catch only. `beginHaul()` spends the haul on the first crank; `sellHaul()` runs exactly once. Average about $25 / $40 / $60 per pot.
- **Tug Bubble** (`MINIGAME.bubble`): radii 43 / 27 / 17 / 8.5 with the same grade timing. It floats `floatY` (50) above the bar, or `floatYLegend` (84) above the legendary stamina plate, with a light tether down.
- `goTo()` always passes start data: Phaser otherwise reuses a scene's previous data.

## v0.6 Alpha, Pass 2 (built): metal detector, Hallabong Ade, custom surfboards
- **Daily side games** share helpers in `PierActivities.ts`: `playedToday(key)`, `beginDaily(key)` (on the first real action, so quitting can't re-roll; leaving before it keeps today's go) and `payDaily(cash)` (once per game). The hub sheet is a two-column grid whose type is capped to fit every UI Scale.
- **Beach Metal Detector** (`MetalDetectorScene`, `detectorData.ts`, Phaser-free rules in `systems/DetectorHunt.ts`, art in `ui/detector/`): 4-5 targets, 46 s battery (paused while digging), an empty hole costs 4 s. LED meter plus `audio.detectorBeep(signal)`. Median session about $57.
- **Hallabong Press** (`HallabongPressScene`, `hallabongData.ts`, art in `ui/hallabong/`): 15 s of slicing and pumping for up to 8 glasses (`state.hallabongStock`, emptied by `advanceDay`). At the grill each paid plate takes a glass and adds a flat $6-$10 (`ADE_TIP`) after every multiplier. Burnt plates pay $0 and take no glass; best-plate records leave the drink out. Receipt line "Hallabong Ade Pairings" (`ledger.adePairings`).
- **Surfboard Shop** (`SurfboardShopScene`, `surfboardData.ts`, `ui/surf/`): an order seeded by day, then sand, paint and polish. Pays $40-140 plus a $5-15 tip when every order detail matches (average about $79). `state.lastSurfboard` (also `decal`, `fins`) is drawn by `ui/surf/boardArt.ts` leaning in the Harbor and at the Beach Grill.

## v0.6 Alpha, Pass 3 (built): Haenyeo reef dive, Casting Derby, Luxury Reef Garnish
- **Haenyeo Reef Dive** (`ReefDiveScene`, `reefData.ts`, Phaser-free rules in `systems/ReefDive.ts`, art in `ui/reef/`): once a day, one 36 s breath. Hold to pry and let go on the gold; jellyfish stings cost air; blacking out loses the haul. The sorting card sells finds or keeps abalone and uni (`stockReef`, `state.reefLuxuryToppings`, no expiry). About $67 a typical dive.
- **Casting Derby** (`CastingDerbyScene`, `derbyData.ts`, `systems/DerbyCast.ts`, art in `ui/derby/`): every 7th day (`DERBY_EVERY`), 5 casts at drifting rings in shifting wind. Bronze 500 / Silver 1,400 / Gold 2,750 points pay $75 / $160 / $300; best score in `state.derbyBestScore`. Other days (and after the derby) are free practice with no purse.
- **Luxury Reef Garnish** (`REEF_GARNISH_TIP` 0.25): toggle in the grill tray (click or `G`), only on nights that start with abalone or uni, off by default. While on, each paid plate uses one (abalone first) and adds 25% of its base price as a separate piece, never multiplied by other tips. Burnt plates use none. Receipt line "Luxury Reef Garnish" (`ledger.reefGarnish`).

## v0.7 Alpha, Pass 1 (built): Beach Grill tiers
- **Save format v7:** `state.grillLevel` (1-3, getter `state.grill`). Older saves start on Lv.1.
- **`GRILL_UPGRADES`** (`upgradeData.ts`): Portable Camping Grill (free, 1 slot), Backyard Kettle Grill ($70, 2 slots), Beachfront Charcoal Station ($300, 3 slots). A tier only changes the slot count and the art: heat, lid, fan, flip, seasoning, prep and payout rules are identical, and up to 3 guests are still seated.
- **Grill scene:** `GrillMinigame(slotCount)`; slot positions, props and art per tier live in `src/ui/cooking/grillTierArt.ts` (`GRILL_LAYOUTS`, `makeGrillTierArt`). Never hard-code 3 slots.
- **Harbor:** the Beach Grill card sits under the Boat card; `fitColumn()` in `shopOverlay.ts` sizes that column. Preview art in `src/ui/shop/grillPreview.ts`.

## v0.7 Alpha, Pass 2 (built): 3D HD-2D dioramas behind the core scenes
- **Two graphics modes** (`src/render3d/graphicsMode.ts`, key `jeju-fishing-graphics`): `3d` (HD-2D) and `2d` (Lite, the original pixel backdrops, unchanged). Default is 3D; software WebGL (SwiftShader, llvmpipe) defaults to Lite, no WebGL 2 forces Lite, and a watchdog drops to Lite for the visit when 3D stays too slow. `?gfx=3d|2d` pins a mode for a visit and turns the watchdog off. Toggle row (`src/ui/dom/graphicsRow.ts`) in the Pause menu and Title settings, applied live mid-scene.
- **Stage:** `Stage3D.ts` is one Three.js canvas behind the transparent Phaser canvas, drawn on Phaser's `POST_RENDER`, never taking the pointer. `RenderCore.ts` (bloom, tilt-shift lens, adaptive resolution) is shared with `demo.html`. All 3D code is a lazy chunk; keep `three` out of the main bundle (`import type` only in scenes, `backdrop.ts` and `graphicsMode.ts`).
- **Rule:** Phaser keeps every rule, hitbox, timer and gameplay sprite. A `Backdrop3D` (`backdrop.ts`: `mount`, `update`, `syncState`, `dispose`) only draws the set. Scenes call `attachBackdrop()`; its `on3d(on)` hides or restores the 2D art with `captureArt` / `showArt` and may fire at any moment. Camera-filtered objects get no pointer input.
- **`WindowCamera`** (`windowCamera.ts`): plane z = 0 is the Phaser world to the pixel through scroll, zoom and shake (16 px = 1 unit). Used by Fishing and the Beach Grill; Harbor and Title use a free camera.
- **Sets:** `HarborBackdrop3D` (Harbor and Title; cats still run on the 2D dock's routine and are painted into the set), `FishingBackdrop3D`, `GrillBackdrop3D` (3 grill models by `grillLevel`; `COAL_GLOW` 0.8 tunes the coal light). Shared pieces: `kit3d.ts`, `art/` (`gameArt.ts` = the player's boat and cat as canvases). `src/demo/` re-exports from here.
- **Testing without a GPU:** `?gfx=3d`, set `__stage3d.manual = true`, then `__stage3d.step(0.05)` draws one frame.
- Side games, cooler, customizers, journal, transitions and night summary stay 2D.

## v0.8 Alpha, Pass 1 (built): unlock ladder, juicer stand, surfboard rack, UI scale rebase
Where this section disagrees with an older one, this one is right.
- **Save format v8:** `hasJuicer`, `savedSurfboards` (3 slots of `CustomSurfboardData | null`), `selectedFruitId`, `unlocksSeenDay`, `crabTraps.spots`. `hallabongStock` is gone (`migrate()` pays $8 a leftover glass).
- **Pier unlock ladder** (`PIER_UNLOCKS` in `PierActivities.ts`): Day 4 Special Orders, 5 Metal Detector, 6 Casting Derby, 7 Surfboard Shop, 8 Reef Dive, 9 Crab & Shrimp Pots. Gate with `isUnlocked(id)`; pots someone already owns stay usable. `showUnlockNews()` (`ui/dom/unlockToast.ts`) announces each once when the Harbor opens.
- **Harbor:** Special Orders and Crab & Shrimp Pots have their own buttons (`ordersActivity()`, `potsActivity()`); the Pier Activities sheet lists the other four. `create({ pier: true })` / `({ pots: true })` reopens a sheet. Esc / P opens the shared `PauseMenu` here too.
- **Layers:** an open pause menu is z-index 50 and makes every other layer `inert`; toasts 5, sheets 5-6. Presses on DOM UI never reach Phaser (`UiOverlay.ts`).
- **UI Scale** (key `...-v3`): Mini 50% (factor 0.425), Normal 100% (0.85, default), Large 120% (1.02), Extra large 150% (1.275). `uiScale()` returns the raw factor. Old choices carry over.
- **Fruit Juicer Stand** (`JUICER`, $100, replaces the Hallabong Press): `fruitStandData.ts` (10 fruits), `ui/fruit/` art, `ui/cooking/juicerStand.ts`, close-up `ui/dom/juicerOverlay.ts`. Click the stand or `J` at night: pick a fruit, cut 7, press them into one jug. The grill freezes meanwhile and nothing can fail. Then every paid plate adds a flat `JUICE_TIP` ($7-12) after all multipliers (`ledger.juiceTips`). Burnt plates take no glass.
- **Surfboard rack:** rules in `systems/SurfboardRack.ts`, Harbor sheet `ui/SurfboardCustomizeModal.ts` (inspect, rename, put on show), painter `ui/surf/rackArt.ts`, 3D `render3d/surfRack3d.ts`. "On show" = `state.lastSurfboard`; in 2D it lies above the shop sign, in 3D it leans on the mast. Freehand paint is a 32x160 RGB565 snapshot in `SurfboardDesign.art` (`encodeBoardArt` / `sampleBoardArt`), drawn by `drawBoard` everywhere.

## v0.8 Alpha, Pass 2 (built): five side games reworked
Replaces the v0.6 descriptions of these games.
- **Beach Metal Detector:** free-roam 1440x640 Miami-style beach (WASD, arrows, click or hold to walk). Rules in `DetectorHunt.ts` (burying, collision, path finding, signal), layout and tuning in `detectorData.ts` (`HUNT.battery` 48 s, 6-8 targets), art and crowd in `ui/detector/`. Median about $62.
- **Surfboard Shop:** a free paint studio with no doneness, sanding, polishing or grading. Paint engine `ui/surf/workBoard.ts`, patterns `ui/surf/patterns.ts`, tools and pay in `surfboardData.ts`: flat $70, +$5 when shape and fins match the wish, +$5 when the wished color shows. Pays once at Finish (or on leaving after the first paint). The finish card saves into any of the 3 rack slots.
- **Casting Derby:** three rings with up to three casts each (the sum of each ring's best, a gold center moves on at once) against three rivals, and Practice, offered every day; the purse is paid once, on derby days. Bronze 450 / Silver 900 / Gold 1,400, maximum 1,800 (`DERBY_MAX_SCORE` in `GameState.ts` must match `derbyData.ts`).
- **Haenyeo Reef Dive:** separate Air (22 s) and Time (80 s) meters. Surfacing refills the air; the dive ends when time runs out (haul kept), on purpose at the surface, or by running out of air underwater (haul lost). About $73 a typical dive.
- **Crab & Shrimp Pots:** `TrapHaulScene` opens the placement game (`ui/traps/potPlacement.ts`, rules `systems/PotSpots.ts`, map seeded by day) when pots are on deck, and the haul when they're ready. Clues meeting in one place grade a drop Low / Good / Perfect, saved by `dropPots(spots)` in `crabTraps.spots`, hauled worst ground first. Every pot costs $150 and holds the same kind of haul for its ground (`POT_HAULS`): about $15 / $30 / $47 before the clean-haul bonus.

## v0.8 Alpha, Pass 3 (built): HD-2D look everywhere
Every scene now has a 3D set and a 2D Lite version, so "side games and other screens stay 2D" in v0.7 no longer holds.
- **Shared light (`kit3d.ts`):** `lightRig(scene, 'morning' | 'sunset' | 'night' | 'underwater' | 'beach')` adds sky, fog, sun or moon with shadows, fill and rim from `RIGS`; `rigWater`, `contactShadow`, `setRim` / `rimLit` go with it. `RenderCore` grades with ACES plus split toning (`Grade.cool` / `warm`, 0x808080 = no change).
- **Stage stack:** a set mounted over another (Fish Journal over a paused day) puts the one below back when it unmounts.
- **Sets:** `ScreenBackdrops3D.ts` + `screens/` (transitions, cooler, journal, customizers, night summary), `MinigameBackdrops3D.ts` + `minigames/` (six side games; TrapHaul has two).
- **Never `setVisible(false)` a camera** to hide 2D art: its fades stop as well and `goTo()` then never leaves the scene. Use alpha 0 with a clear background.
- **2x sprites (`src/ui/hires.ts`):** `addHiResTexture` registers a canvas at 2 px per world unit that still measures its world size. Read sizes from `textures.getFrame(key)`, not `getSourceImage()`; never `setCrop` one.
- **Cats:** painter `ui/cat/paintCat.ts`, cached by `catStyle.ts`; `drawCatPose` is unchanged for callers. In 3D, scale a `playerCat` billboard by 1 / `CAT_DENSITY`.
- **Fish:** `ui/fish/` (`fishSpecs.ts`, `paintFish.ts`). `fishFrame()` gives the 4 swim frames, `cookedFish()` the 5 doneness looks; both are painted on first use.
- **Glass:** cards and buttons take `--rim-light`, `--depth`, `--depth-sm` and `--sheen` from `glass.css` (warm rim per theme) instead of their own white hairlines.
- **Night Summary** cards are DOM glass (`ui/screens/nightOverlay.ts`).
- **Evening drive to the Food Truck:** `ShoreSet` parks `screens/foodTruck.ts` where the shack stands when the next scene is `FoodTruck`.

## Spec 01 (built): Location 2, the Coastal Food Truck
- **Rules** in `systems/FoodTruck.ts` (guests, scoring, pay, buying, tonight's location, shrimp pantry, blending),
  numbers in `config/truckData.ts`, tests in `tests/foodTruck.test.ts`. Po'Boys pay through `platePay()` with a `listPrice`
  (fish list price x 1.2, Shrimp $24) and the same craving, streak and Fresh-Packed rules; the smoothie tip is flat, after them.
- **Save format v9:** `truckOwned`, `tonightLocation`, `shrimpStock`, `hasSmoothieStation`. v8 saves stock the pantry from
  `crabTraps.shrimpLogged` (up to 30); `fromSave` opens at the Beach Grill unless the truck is owned. Hauls keep selling shrimp and
  also stock the pantry (`sellHaul`).
- **Harbor:** the Locations strip buys the truck ($1,800) and the Smoothie Station ($250) and picks tonight's location
  (`fitStrip()` in `shopOverlay.ts` keeps it inside the view at every UI Scale). Evening Transition drives to the parked truck when
  `next` is `FoodTruck`.
- **Scene** `FoodTruckScene` (key `FoodTruck`): the view from inside the kitchen through the serving window. Layout shared by the 2D
  art (`ui/truck/`), the scene and the 3D set (`render3d/TruckBackdrop3D.ts`) lives in `ui/truck/layout.ts`. DOM: `truckOverlay.ts`
  (HUD, tickets, trays) and `smoothieOverlay.ts` (pick two fruits, hold Blend, stop on the line).
- **Bread** is one Batch Bake at the start of the night: see Spec 02b.

## Spec 02 (built): weather events and rival boats
- **Rules** in `systems/Weather.ts` (which day gets which event, the 5 s warning, waiting out a fight, effects, the fog tip) and
  `systems/RivalBoat.ts` (race days, targeting, catches, settling the race), numbers in `config/weatherData.ts` and
  `config/rivalBoatData.ts`, tests in `tests/weather.test.ts` and `tests/rivalBoat.test.ts`. Both roll from a seed made of the
  day number, so a reloaded morning brings the same weather; neither touches `Math.random`.
- **Save format v10:** `rivalRaces` (`wins` per rival in race order, `lastDay` = the last day one was won). Weather isn't saved.
- **Fishing:** `FishingScene` runs both on the day's clock (`updateSea`, `drawSea`). A fog catch lands as `bonus: 'fog'` and pays
  `fogTip()` (15% of the dish's list price) as its own receipt line at the grill and the truck. A won race pays into the jar on the
  spot and shows under Bounties; `rivalBeatenTonight` keeps that rival from climbing in `advanceDay()` that night. Art: `ui/fishing/weatherArt.ts` (sky
  wash, rain, fog banks, swell crests, sun rays, drawn over both looks) and `ui/fishing/rivalBoatArt.ts`; the 3D sea's
  `weather()` dims the light, thickens the haze and speeds the water. HUD: the weather pill in `fishingHud.ts`.
- **Debug:** `__weather = 'squall' | 'fog' | 'swell' | 'sunbreak'` brings an event in during the day; `__rival = 0..3` before
  the day starts brings that rival out.

## Spec 02b (built): playtest polish, derby overhaul, cat expressions, crab pots and the Batch Bake
- **Save format v11:** `bakedBefore` (Quick bake is offered) and `catCosmetics.expression` (0-4). `derbyBestScore` is multiplied by 0.8.
  `derbyRounds` and `batchTonight` last for the day only and are never saved.
- **Grill:** `systems/TicketLink.ts` says whose fish is selected; `ui/cooking/guestSpotlight.ts` draws the beam, ring and marker as Phaser
  images, so both graphics modes share them. Guests' names come from `config/guestNames.ts` through `systems/GuestLine.ts`.
- **At sea:** `systems/DayClock.ts` sets the day's length. `systems/FishStock.ts` decides what swims in; `FishingScene.restock()` runs every frame
  and right after each hook, snap and catch, because a hit-stop can end the frame early. Favorites shimmer through
  `ui/fishing/favoriteShimmer.ts`, a painted rim and not a tint, since Phaser ignores tints without WebGL.
- **Derby:** `systems/DerbyCast.ts` plays a round and `systems/DerbyRivals.ts` works out the rivals' whole round when it starts. The day and
  the number of the round seed everything random. A round counts from its first cast. `ui/derby/glassSelector.ts` is the power tube and
  angle dial, and `scene.ringBoxes` holds the rings' bounds it must stay clear of.
- **Colors without WebGL:** Phaser's Canvas renderer ignores tints. Art whose color carries meaning (the bread, the lit guest) goes through
  `dyed()` in `ui/dye.ts`, which draws a colored copy of the texture; lint blocks `setTint` there.
- **Cat expressions:** `paintCat.ts` changes the face only while the eyes are open, and the expression is part of a cat's cache key.
- **Batch Bake:** rules in `systems/BatchBake.ts`, played in `ui/truck/bakeView.ts` (art in `bakeArt.ts`, the panel in `bakeCard.ts`, the
  window in `windowSash.ts`). `press(since)` takes the time since the last frame, so grades don't depend on the frame rate.

## Spec 03 (built): Location 3, the Pier Sunset Restaurant
- **Rules** in `systems/SushiCounter.ts` (buying, guests, slicing, building, pay) and `systems/Bar.ts` (drinks, pours, tips), numbers in
  `config/sushiData.ts` and `config/barData.ts`, tests in `tests/sushi.test.ts` and `tests/bar.test.ts`. Plates pay through `platePay()` with
  a `listPrice` (list price x 1.6). The drink tip is flat and has its own receipt line.
- **Save format v12:** `sushiOwned`, `hasFullBar`, and `tonightLocation: 'sushi'`. `fromSave` drops the restaurant without the truck, and the bar
  without the restaurant.
- **Slicing:** `slashFrom()` fits a straight line to a drag, weighted by height travelled, so speed and pointer rate don't change the score.
  A cut counts for the nearest guide line; one that lands on a finished line, or doesn't cross the fillet, changes nothing.
- **Small plates:** up to three Tier 1 fish share one, at the sum of their list prices. It counts as 100% accurate but leaves the streak alone.
- **Pours** settle on their line once scored, so one slip never spoils the next. A plate goes out only once its drink is made.
- **Scene** `SushiScene` (key `Sushi`): the 2D art (`ui/sushi/`), the scene and the 3D set (`render3d/SushiBackdrop3D.ts`) share `ui/sushi/layout.ts`.
  DOM: `sushiOverlay.ts` (order tags and tray) and `barOverlay.ts` (the bar up close). Knife strokes use the browser's own pointer events, which
  carry every sample between two frames. The sun sinks with the share of guests served.
- **Evening Transition:** `ShoreState.location` picks the grill, the truck or the restaurant (`screens/sushiHouse.ts`).

## Spec 04 (built): the old tackle box and the Palawan ending
- **Rules** in `systems/TackleBox.ts` (when the box opens, sailing, coming home), `systems/Voyage.ts` (shot timing, hold to skip) and
  `systems/CoveWalk.ts` (walking, sitting, fishing, petting), tests in `tests/tackleBox.test.ts`. Opening conditions are in
  `config/oldBoxData.ts`; everything seen after that, credits included, is in `config/endingData.ts`.
- **Save format v13:** `oldBox` (`shut`, `open`, `sailed`) and `resumeAt: 'shore'`, which only loads on a save that has sailed. Leaving during the
  voyage saves nothing, so Continue finds the box still open.
- **Keeping it secret:** the main game holds only the box's scenery and its shut line. `ui/oldBox.ts` loads `ui/ending/index.ts` when the box opens
  (or on Continue at the cove), and that adds the Voyage and Cove scenes. Its `backdropModule`s are declared inside those scenes, because
  `preloadBackdrops()` fetches every one it knows. Lazy modules get plain names, since Vite names built files after them. The smoke run checks
  file names, file contents and what the browser downloads.
- **Photo and necklace** are painted in `ui/ending/keepsakes.ts` and used everywhere from there: the box, the cabin window and the wall by the door.
  The message is only on the photo's back (`polaroidBack()`), which the box shows when the photo is turned over.
  The photo is painted from the cove's own layout, and `PHOTO_VIEW` moves the camera until the scene behind it lines up.
- **Scenes** `VoyageScene` and `CoveScene` run on their own `clock`. Their 3D sets are in `render3d/screens/crossing.ts` and `cove.ts`, loaded
  together through `render3d/Extras3D.ts`.

## Spec 06 (built): story scenes and the truck paint studio
- **Story scenes** play in `CutsceneScene` on one delta clock. `systems/Cutscene.ts` `stageAt(id, clock)` says what stands where, and both
  `ui/story/storyStage.ts` (2D) and `render3d/screens/story.ts` (3D) draw exactly that, so they can't drift apart. Beat lengths and every
  written word are in `config/storyData.ts`. Tests in `tests/cutscenes.test.ts`.
- **When they play:** `beginRun()`, `buyLocation()` and `firstShowing()` decide, and the save is written before a scene starts, so quitting
  partway loses nothing. A replay runs on top of the paused scene (`over`) and saves nothing. The list is `ui/dom/replayList.ts`, opened from the
  pause menu and the Logbook.
- **Save format v14:** `scenesSeen`, `truckLook` (the painted picture, packed, under `TRUCK_SAVE_MAX`) and `resumeAt: 'newFisher'`, which brings
  Continue back to character creation after a new game is quit early. Older saves keep a truck they own, weathered until it is painted, and
  never see a scene for something they already have.
- **One truck everywhere:** `ui/truck/truckPicture.ts` draws the 128x64 picture from `state.truckLook`; the scenes, the Harbor tile, the evening
  drive, the road mirror at the truck's own night and the sushi counter's side window all use it, in 2D and 3D. The camping grill is shared
  the same way through `ui/truck/campingGrill.ts`.
- **Paint studio** (`TruckStudioScene`) and the Surfboard Shop share `ui/paint/paintLayer.ts` (pixels, wear, undo), `ui/paint/paintHand.ts` (mouse
  and keyboard strokes) and `ui/dom/paintTray.ts`. The truck's shape, factory colors, rust and decals are in `config/truckStudioData.ts`.
- **Sound** for the scenes goes through `ui/story/sceneSound.ts` and nowhere else.

## Spec 07 (built): VIP regulars and the Jeju Harbor Gazette
- **Who comes:** `systems/Regulars.ts`. `nextRegular()` is tonight's regular all day, from the saved `regularRound`, so the paper's rumor is
  always right. `seatRegular()` runs once per night, in `FoodTruckNight`, `SushiNight` and `CookingScene.create()`. It gives a guest already in line
  to the regular, preferring one whose dish has their favorite fish, so the line and the orders never change size. At the restaurant they ask for
  their own drink once there is a Full Bar.
- **Friendship:** `recordVisit()` counts the four points once a visit and returns the tip, the new rank and what was found out. The tip uses the
  rank after the visit. A Burnt plate still earns the point for being served, and nothing else.
- **What they say:** words are in `config/regularsText.ts`. The truck line goes by the hull paint nearest to the color most of the truck wears.
  From rank 1, half of arrivals are a hint while something is still unknown.
- **The wall:** `wallOf(state)` is the one list all three locations draw, in 2D through `WallView` and in 3D through each set's `wall` state.
  Placement for both is `WALL_AT` in `ui/regulars/wallArt.ts`. `ui/regulars/regularNight.ts` holds everything the three night scenes share:
  speech, extra tips, the reader (N or a click) and Ha-neul's guitar. The kitchen waits while the reader is open.
- **The Gazette:** `systems/Gazette.ts` prints one paper a day into the save, and `FishingScene.showBriefing()` saves it at once. Day 1 keeps How to
  Fish. Anything newsworthy calls `noteNews()` in `systems/News.ts`; the most important news with a rested headline leads, and the rest is dropped.
- **Trending Fish:** `trendingPay()` is a flat extra on top of the plate, like the regulars' tips. Both have their own receipt line, and plate
  records leave them out.
- **Save v15:** `regulars`, `regularRound` and `gazette`. A paper whose headline is missing prints again.
- **Testing:** `npm run smoke -- regulars` plays only that journey. `__state.regularRound = ['sora']` picks who comes tonight.

## Spec 08: seasonal festivals

- **Dates** come from the day number alone (`systems/Festivals.ts`): `festivalOn(day)`, `festivalNotice(day)` and `festivalFishFor(day)`. The save
  keeps only how many of each festival were played. A season belongs to a festival, not to a day, and moves on with each one.
- **Festival fish** are in `FESTIVAL_FISH`, never in `SPECIES`, so anything that picks from `SPECIES` (orders, bands, Logbook medals) can't pick
  one. Ask `state.craves(fish)`, not the tier, whether a caught fish is a craving.
- **Platters** (`systems/Platters.ts`) are one guest with several dishes. Every location works on the current dish through the guest's own `order`, so
  its rules don't know about platters; `plateDish()` moves to the next dish and returns the bonus with the last one.
- **Regulars** with a platter count one visit, with its last dish: `countPlate()` in `systems/Regulars.ts` adds the dishes up.
- **News:** `festivalNews(day)` is the line in the Gazette and on the Harbor's sign.
- **Fireworks:** `systems/Fireworks.ts` times and sizes every burst, `ui/festival/fireworksView.ts` draws them. The first finished platter sends up a
  show, and the closing one plays over the Night Summary.
- **Decorations:** `ui/festival/decor.ts` in 2D and `render3d/festival3d.ts` in 3D, both placed by `ui/festival/place.ts`.

## Spec 09c (built): the interactive cat companion
- **Rules:** `systems/CatCare.ts` (meals, bond, mood, perks, gifts) and `systems/CatChase.ts` (dot, chase, pounce, yarn, belly rub), both without
  Phaser. The chase runs in fixed 1/120 s steps inside the frame's delta, so the frame rate can't change it. Numbers are in `config/catCareData.ts`.
- **One controller:** `ui/cat/catPlay.ts` (`CatPlay`) joins the pointer, the rules, sounds and paint. The Harbor and `ui/cat/nightCat.ts` (`NightCat`, all
  three night scenes) each own one with their strip and floor. `ui/dom/catOverlay.ts` holds the treat and laser buttons, and the **V** key.
- **Lucky charm** goes into `FishStock`, `rollSpecies()` and `legendaryToday()` as plain numbers that do nothing at 0 or 1. Admirers and gifts are seeded by day.
- **Which fish he may have:** `snackFish()`. While packing, the day's catch; at the Harbor, what's left in the cooler after closing; at night, none.
  The cooler isn't saved, so leftovers last until the game is closed.
- **Morning gift:** rolled, handed over and saved in `TransitionScene.create()`, then shown. Skipping the scene can't lose it.
- **2D and 3D:** the same painter draws both. At night the 3D sets paint him on `render3d/catLedge.ts`, over the same pixels. The Harbor's 3D set has its own strip
  (`HARBOR_STRIP_3D`), so `CatSpot.toSpot` and `toScreen` map the pointer there.
- **Save format v16:** `catCare`. Older saves start at 0 points with 3 treats.

## Spec 09 (built): Photo Mode, the trophy wall and the boat's hull and flag
- **Photo Mode** is one object, not a scene (`ui/photo/photoMode.ts`, started in `main.ts`). It listens for C ahead of every scene, really pauses
  whatever is running (`freeze.ts`), and keeps keys and pointer to itself (`inputGate.ts`). A held key let go meanwhile is let go again afterwards.
  `NO_PHOTOS` scenes in `config/photoData.ts` are the only ones without it.
- **The picture** (`picture.ts`) is the Phaser canvas copied inside POST_RENDER over the 3D canvas. `Stage3D.still(degrees)` redraws the frozen set
  from the side. HUD drawn in Phaser must be marked with `asHud()` (`ui/hud.ts`) or it shows up in photos; `text()`, `button()` and `glassPanel()`
  mark their own.
- **The album** lives in IndexedDB through `state/PhotoStore.ts`, per device, and never in the save. `systems/PhotoFrame.ts` decides which photos a save
  shows (`group`), what counts toward 60, and the file names.
- **Trophy wall:** `systems/LegendWall.ts` keeps `state.legendRecords`; `ui/sushi/trophyWallArt.ts` draws the boards for both 2D and 3D. The plates on
  the wall have room for the weight only. Name, weight and day are on the large view (`ui/dom/trophyWallOverlay.ts`), which shows one catch big and all four in a row
  below it. It is not the regulars' wall, which hangs lower.
- **Hull and flag:** pictures are packed by `systems/BoatPaint.ts` with one "painted" bit a pixel, so the coat and decal underneath survive.
  `currentBoatLook()` carries them to every scene. `ui/boat/boatModels.ts` says which pixels take paint and where each boat flies its flag.
  `ui/paint/boatStudio.ts` is the studio, on the truck studio's layer, hand and tray. `systems/BoatMatch.ts` picks the four matching colors.
- **Save format v17:** `legendRecords`, `boatArt`, `flag`. Older saves hang their logbook records with no day.

## Spec 09b (built): beach volleyball and tournaments

- **Rules:** `systems/Volleyball.ts` (`VolleyMatch`) and `systems/VolleyballCup.ts`, both without Phaser. Court pixels are measured from the net, ours
  negative. `update(dt)` splits each frame at every contact and rolls its dice per hit, so the frame rate can't change a score. Numbers are in
  `config/volleyballData.ts`.
- **Events, not callbacks:** `hit()` and `update()` return what happened, and `VolleyballScene.tell()` turns it into sound, words and art.
- **Nico's spike takes the grade of your set.**
- **Dates:** a tournament day is worked out from the festival, derby and race calendars and nothing else, so `cupNews(day)` (the Gazette) and
  `isCupDay(day)` (the Harbor's banner) can't disagree. The save holds only today's bracket.
- **A result is saved as the last point lands,** before its card opens. **Prizes** are paid when you go out or win, or by `closeCup()` in `advanceDay()` if you sleep mid-bracket.
- **A match cut short:** a paid one counts as a loss, from its first serve on. A tournament one starts again at 0-0.
- **Touch:** a finger both moves and hits, so a touch swings only when `match.inTime`.
- **One beach:** `render3d/screens/volley.ts` reuses spec 06's set. Phaser draws the players, ball, shadow and ring in 2D and 3D. The trophy and the
  banner at the Harbor come from `ui/volleyball/harborCup.ts` for both.
- **Save format v19:** `volleyball` (last paid day, best stars, titles, chosen ball, bracket). The balls you own follow from the titles.

## Spec 10: trophies
- **Rules:** `systems/Trophies.ts`, names and goals in `config/trophyData.ts`. `HAVE` reads each trophy's progress from the save, so `trophyCounts` holds only
  what nothing else keeps. `checkTrophies()` is the one way to win: the Night Summary calls it through `settleTrophyNight()`, and the Logbook as it opens.
- **Counting:** flips in `CookingScene.doFlip()`, pours in `barOverlay.ts`, the cat in `catPlay.ts`, photos in `photoMode.ts`, weather in `FishingScene.endFight()`.
  Everything about a whole night (stars, streak, Fresh-Packed, Golden Batch, Trending Fish, platters) is read from the night's receipt in one place.
- **Five-star nights** go by the stars as shown, to one decimal: 4.8 with 3 plates or more.
- **Notes:** `ui/trophies/trophyNotes.ts`, in the award toasts' queue. A won trophy sits in `trophyCounts.waiting` until its note comes up at the Night Summary, so
  leaving early loses none. An older save is told once, at the Harbor or on the morning's briefing.
- **"Odd jobs"** counts `sideActivityDays`, and a test keeps that list equal to `pierActivities()`. A new side game needs both, and then counts by itself.
- **The shelf** is Phaser, like the Logbook's other pages: `trophySpread()` with plaques from `ui/trophies/plaqueArt.ts`. The Album is on key 7.
- **Save format v20:** day 0 means won before the shelf was there.

## Spec 10 (built): life after the voyage
- **Rules** in `systems/GoldenRetirement.ts` (tests in `tests/goldenRetirement.test.ts`), numbers in `config/quietData.ts`. There is no field for the
  mode: `sailedHome()` is true when `oldBox` is `sailed`. Both files are in the main game, so they keep to plain words.
- **Keeping it secret:** every word and price is in `config/afterData.ts` and everything a player sees is in `ui/ending/`, in the same lazy chunk as the
  ending. Screens ask for it with `withOldBox(scene, use)` from `ui/oldBox.ts`, which fetches nothing before sailing. A screen that gets it late dresses up
  then, and one that never gets it looks as it does for everyone else.
- **Slow tide:** `SeaDay` in `systems/DayClock.ts` is the day's clock. On an open day weather runs on `weatherLeft`, a mirrored countdown, so
  the same plan starts 30 to 60 seconds in, and the rival `packUp()`s after the usual length with the race frozen as it stood.
- **Postcards:** `todaysCard()` picks one wish a day from `CARDS`, only among those today can grant. `wishedFish()` keeps a wished-for species in the water.
  Fish wishes are granted as the fish lands, evening ones when Night Summary opens, before the day turns.
- **Golden evening:** `HarborDock.wear()` and `HarborState.evening` take another sky, light and window picture from `ui/ending/evening.ts`.
- **Keepsakes** are looks only. The trim is part of `BoatLook`, the hat comes with `catLookOf(state)` (use it, not `state.catCosmetics`, to draw the cat), and
  the lanterns are `ui/pierLights.ts` in 2D and `PaperString` in 3D. The painted title, night and evening scenes have no pier, so no lanterns.

## Economy & Balance (Keep Tunable in `src/config/`)
- **Cooler Slot Size = Fish Tier** (`Lv.1 = 1 slot` ... `Lv.5 = 5 slots`).
- **Non-Linear Base Sell Prices (Lv.5 ≈ 21× Lv.1), 16 species (v0.4 retune):**
  - **Tier 1** (Surface, 1 slot): Sardine `$7`, Anchovy `$6`, Jeju Mackerel `$8`, Yellow Croaker `$10`
  - **Tier 2** (Shallows, 2 slots): Flying Fish `$18`, Red Tilefish `$20`, Spanish Mackerel `$23`
  - **Tier 3** (Mid-Water, 3 slots): Black Rockfish `$50`, Red Sea Bream `$55`, Yellowtail `$46`
  - **Tier 4** (Deep Reef, 4 slots): Giant Hairtail `$105`, Amberjack `$98`, Longtooth Grouper `$112`
  - **Tier 5** (Abyss, 5 slots): Jeju Bluefin Tuna `$175`, Swordfish `$170`, Hammerhead Shark `$160`
- **Taste of the Day (Cravings):** from Day 6, 2 distinct fish tiers per day, `2.0×` payout bonus, weighted heavily toward Tiers 1–3. None on Days 1–5.

---

## MVP Scope (Option A) vs. Later Phases
**Build Now (Demo MVP):**
- Full Day (90s fishing + steering + ramping chaos catch minigame + cooler keep/release) → Night (Location 1 Beach Grill with lid heat, 3 slots, 5 seasonings, 5 toppings, 5 cook tiers, no timers) → Summary (reviews + star rating + rival leaderboard) → Upgrade Shop (Boat/Cooler + Rod, plus Locations 2 & 3 stubbed).

**Parked for Later Updates (Do NOT build yet):**
- Location 2 (Food Truck / Po'Boys + Shrimp) & Location 3 (Pier Sunset Restaurant / Sushi).
- Day-cycle fishing rivals.

---

## Tech Stack & Visual Rules
- **Engine:** Phaser 3 (Arcade Physics), **TypeScript**, **Vite**; Three.js for the HD-2D backdrops (`src/render3d/`).
- **Art Pipeline:** Aseprite (`.aseprite` → `.png` + `.json` loaded via `this.load.aseprite`) and LDtk (`.ldtk` → `.png`/`.json`).
- **Visual Style:** 16/32-bit pixel art, layered parallax ocean depth (turquoise shallows → deep indigo abyss), sunlit god rays by day, warm beach-grill glow at night.
- **Resolution & Crisp Pixels:** `480x270` world units on a `960x540` canvas (2× camera zoom), `16x16` tile grid, `pixelArt: true`, `antialias: false`, `roundPixels: true`, `image-rendering: pixelated`.
- **Placeholders:** Generate clean pixel-art placeholder textures in `BootScene` whenever art files are missing so the entire game runs out of the box.

---

## Project Structure & Conventions
```text
jeju-fishing/
├── assets/
│   ├── aseprite/
│   └── ldtk/
├── public/assets/
│   ├── sprites/
│   ├── levels/
│   └── audio/
└── src/
    ├── main.ts
    ├── state/       # GameState + SaveSystem (localStorage)
    ├── config/      # fishData, upgradeData, cookingData, rivalData, seaData,
    │                # avatarData, boatCosmeticsData, journalData, coolerData, ordersData, trapData,
    │                # detectorData, fruitStandData, surfboardData, reefData, derbyData
    ├── scenes/      # BootScene, TitleScene, FishingScene, CoolerSelectScene,
    │                # CookingScene, NightSummaryScene, UpgradeShopScene,
    │                # AvatarCustomizeScene, BoatCustomizeScene, TransitionScene, FishJournalScene, CatCustomizeScene,
    │                # SpecialOrdersScene, TrapHaulScene, MetalDetectorScene, SurfboardShopScene, ReefDiveScene, CastingDerbyScene
    ├── render3d/    # Stage3D, backdrop contract, kit3d, WindowCamera, graphicsMode, Harbor/Fishing/Grill backdrops, art/
    ├── systems/     # CatchMinigame, GrillMinigame, RatingSystem, AudioManager, JournalSystem, CoolerPacker, PierActivities, TrapHaul, DetectorHunt, ReefDive, DerbyCast, SurfboardRack, PotSpots
    └── ui/          # dom/ (HTML glass overlay + glass.css), widgets (Phaser glass kit), PauseMenu, uiScale, avatarArt, boatArt, gearPreview, lake/, milestonePopup, stickers

```

## Spec 11 (built): gamepad, Controls guide, parity check

- **One table.** `config/controlsData.ts` lists steps ("the counter", "slicing") and each step's actions with keys, mouse words and pad buttons.
  Game code, prompts, the guide and the tests all read it. Within a step an input has one job; a tap and a hold of one button count as two.
- **Flow.** `systems/GamepadInput.ts` turns pad snapshots into presses (dead zone, trigger hysteresis, repeats) and presses into actions
  (tap on release, hold after 0.5 s). `ui/actions.ts` polls it, adds keys, and sends the actions to whoever holds the controls: the top
  sheet, else the scene. An action held by two inputs ends when the last one lets go.
- **Focus.** The ring is real DOM focus, moved by `ui/dom/focus.ts`. Things that are only drawn in the picture, like the cat or the old box, get
  an invisible button from `ui/dom/worldSpots.ts`. The first press on a new screen shows where the ring is and doesn't move it.
- **Prompts.** `prompt('step/action')` puts the key cap and the pad glyph in the same grid cell and CSS shows one, so nothing moves on a swap.
  Phaser text uses `promptWord()` with `onPrompts()`.
- **Unplugging** the active pad freezes the game under a sheet that any button closes. In Photo Mode it waits until the mode is left.
- **Parity.** `scripts/verify-parity.mjs` freezes each screen and compares 3D with 2D Lite at four UI Scales and two window sizes. Overlaps that
  belong are listed with a reason in `scripts/parity/audit.mjs`. It doesn't read text painted into textures. `--tiny` in `glass.css` is the
  smallest type any overlay may use.
- **Not proven by scripts:** 3D frame rate and feel on a real graphics card, rumble strength, and browsers that hold sound back from a pad press.

## Spec 12 (built): menus, toasts, startup and saves

- **Footers.** `ui/dom/sheetFoot.ts` marks its two buttons `data-foot`, and `scripts/smoke/footers.mjs` measures them on each screen at every UI
  Scale, with keys and with a pad. Screens drawn by Phaser name theirs `foot-back` and `foot-main`.
- **Toast lane.** `ui/dom/toastLane.ts` holds one queue for each scene. It tries the Harbor's `.toast-slot`, then the scene's bands in
  `config/toastData.ts`, and takes the first where the toast covers no control, title, ticket or tray. With no room, or under an open sheet, it waits.
  The kitchens' `flash()` is a plain note there, so a line has 53 letters at most (`tests/toastLane.test.ts`).
- **Startup.** Vite gives Phaser its own chunk. `scenes/sceneLoader.ts` fetches `scenes/parts/` once the title is up, and `goTo()` waits for a
  scene's code. `__ready` resolves when every scene is registered. The size budget is checked by `scripts/smoke/startup.mjs`.
- **Saves as files.** `SaveSystem.readFile()` checks a file on a throwaway state. `replaceWith()` keeps the old game under its own key and holds all
  saving until the scene that asked is gone, so the live run can't write over the import.
- **Spaces.** Plus Jakarta Sans has a 0.175 em space. `uiFont()` in `ui/screens/shine.ts` opens it to 0.25 em for text drawn by Phaser.
- **Under 44 px on purpose:** grill and truck ingredient chips and the dish chips on tickets, where taller ones would cover the counter or the ticket.

## Spec 13 (built): people in HD-2D

- **One painter for everyone:** `src/ui/people/`. A `Person` (`person.ts`) is a description: body, skin, hair, hat, clothes, things held.
  `paintPerson(person, pose, density, frame)` builds rounded solids (`solids.ts`), lights them from one side and returns pixels, so a pose
  or a density is never drawn by hand. `hair.ts`, `clothes.ts`, `face.ts` and `extras.ts` hold the parts; `lying.ts` turns someone on their
  side with the light kept in place.
- **Who is who:** `cast.ts`. Your Fisher comes from the saved look through `personOf()`; the save didn't change.
- **Density:** 2 pixels per world unit on the canvas (1:1 on screen), 4 for figures shown large, 1.5 for a festival crowd. `hires.ts`
  makes a dense texture measure its world size, and lets `setCrop` take world units.
- **Cost:** about 5 ms per picture at density 2. Scenes paint a person once and keep the texture; volleyball paints one pose a frame
  before the match.
- **3D sets** use the same pictures on their billboards (`render3d/art/sprites.ts`), scaled by `SPRITE_DENSITY`.
- **The diver** in the reef (`reef/diverArt.ts`) swims sideways with bending limbs and keeps a painter of its own, at the same density.

## Spec 14 (built): the open Harbor

- **Overlay.** `ui/dom/shopOverlay.ts` draws only the header, the dock and the cat bar. Each dock button opens a `HarborSheet`: `gearSheet.ts`
  (Upgrades), `customizeSheet.ts`, `placesSheet.ts` (Locations) and `pierHub.ts` (Activities & Calendar).
- **Closing.** A click outside closes a sheet only if the press began outside too, so a slip off a button doesn't.
- **Badges.** `systems/HarborCalls.ts` decides what is in reach, what calls from the pier, and the week ahead. It only reads the run.
- **World doors.** The 2D dock and the 3D set each report where the boat, the shop and the surfboard rack are (`doors()`). The scene asks every
  frame, because the 3D camera moves, and `worldSpots.ts` gives each an invisible button, a light and a name. The old box gets none of these.
- **The cat.** His strip spans the open pier (`HARBOR_STRIP`). On a long strip he runs faster (`CHASE.longStrip`): he must
  catch a still dot from either end in 3 s.
- **Fetch.** `systems/YarnBall.ts` moves the ball; `CatChase.ts` runs the cat (`wait`, `fetch`, `leap`, `carry`, `drop`) and steps both at 120 a
  second. `catPlay.ts` turns clicks, drags and the pad into throws in the coordinates of his strip, so both renderers share them. Tuning is `FETCH`.
- **UI Scale** (key `...-v4`): 0.425, 0.6375 (default) and 0.85. `savedScale()` maps older choices. Scripts take the list from `smoke/scales.mjs`.
- **Keepsakes** and other rare buttons go in the overlay's `more` slot, at the end of Customize.
