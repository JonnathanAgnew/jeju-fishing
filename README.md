# Jeju Fishing

A cozy pixel-art game: fish by day, cook the catch by night, upgrade at the Harbor. Current version: **v1.0.2**. Phaser 3.90 + TypeScript + Vite.
Every sprite and background is generated in `src/scenes/BootScene.ts`, so it runs with no art files.

## Run it

```bash
npm install
npm run dev        # http://localhost:5173
npm run build      # tsc --noEmit + production build into dist/
npm run typecheck
npm run verify     # every check: types, lint, unit tests, build and a headless playthrough
npm run verify:parity   # every screen in 3D and 2D Lite, at every UI Scale (about 10 minutes)
```

`npm run verify` needs a browser for the playthrough. Run `npx playwright install chromium` once on a new computer.
It saves screenshots to `artifacts/verify/`. What's being built next is in `docs/QUEUE.md`.

## Controls

Play with a mouse and keyboard, or with a gamepad and nothing else. The hints on screen change by themselves to whatever you touched last.
The **Controls** page, in the pause menu and the title settings, lists every screen. Both it and the game read one table,
`src/config/controlsData.ts`.

| Where | Mouse and keyboard | Gamepad (Xbox names) |
| --- | --- | --- |
| Menus and the Harbor | Click, or Tab and Enter · Esc goes back | D-pad or left stick moves · A choose · B back · LB / RB jump between sections or tabs |
| Pause | Esc or P | Menu |
| Fishing | Hold Space or the mouse button to drop, let go to reel · A/D, arrows or the mouse steer | Hold RT or A to drop, let go to reel · left stick steers · hold Y ends the day |
| The fight | Mouse or A/D moves the needle · Space or click pops a Tug Bubble | Left stick moves the needle · A pops a Tug Bubble |
| Cooler | Drag fish, or Auto-Pack | Stick or D-pad moves the hand · A picks up and places · X turns · Y Auto-Pack · hold Menu to leave |
| Beach Grill | Click a guest to start their fish · Space lid · F flip · Enter serve · click a seasoning or topping | Left / right picks a guest · A starts · LB seasoning · RB topping · Y lid · X flip · LT fan · RT serve |
| Food Truck | Click a guest and their fillings · Enter serve | Left / right picks a guest · X filling · LB sauce · RB garnish · RT serve · View smoothies |
| Sushi | Swipe to slice · click the parts · Enter serve | Left stick moves the knife, right stick turns it · hold RT to cut · D-pad and A build · RT serve |
| Closing up | The Close up button | Hold Menu |
| Paint studios | Click and drag | Left stick moves the brush · RT paints · LB / RB tool · X undo |
| Photo Mode | C | Hold View |
| Skip a scene | Click, Space or Enter | A |

**On a handheld** such as the ROG Ally X, press F11 or pick Full screen in the browser's menu, and set the handheld's controls to gamepad mode.
A browser may keep the sound off until you tap the screen once. PlayStation button shapes and rumble are in the settings.

Progress saves to `localStorage` each night and after each purchase. In the browser console,
`__state` is the live game state (try `__state.money = 5000` before visiting the shop).

## Where to tune things (`src/config/`)

| File | What lives there |
| --- | --- |
| `gameConfig.ts` | Day lengths (90, 120 and 150 s), resolution, palette, save key |
| `fishData.ts` | Fish prices/slots, craving weights, ocean layout, per-tier catch difficulty, needle physics |
| `upgradeData.ts` | Boats/coolers, rods, Beach Grill tiers (1-3 slots) |
| `cookingData.ts` | Grill heat rates, doneness thresholds, seasonings/toppings, accuracy weights |
| `rivalData.ts` | Rival restaurants, star-rating blend, review text |
| `avatarData.ts` | Hairstyles, hair colors, skin tones, outfits, clothing colors |
| `boatCosmeticsData.ts` | Kayak paints ($100), decals per boat ($150), decal colors |
| `journalData.ts` | Fish Journal medals, rival milestone bonuses |
| `seaData.ts` | Daily Sea Conditions (Calm Seas, Strong Current, Tuna Run, Clear Waters) and their effects |

All sound is synthesized at runtime in `src/systems/AudioManager.ts` (Web Audio, no files).

### Defaults I chose where the design notes were silent

- **Cravings:** weights T1 30, T2 30, T3 25, T4 9, T5 6 (2 distinct tiers a day). A craving covers every species in that tier.
- **16 species (v0.3):** each tier's base fight is scaled per species in `fishData.ts` (`fight` multipliers). Darters (Sardine, Anchovy, Flying Fish, Spanish Mackerel, Yellowtail, Swordfish) move the green zone faster; heavy fish (Croaker, Sea Bream, Amberjack, Grouper, Hammerhead) drain line strength faster and reel slower.
- **Catch needle (v0.3):** follows the mouse X with no click, at up to 210 px/s and 900 px/s² with the first rod (same as A/D), so it never teleports. A/D or the arrows take over as soon as they are pressed.
- **Double-click serve (v0.3):** two clicks within 350 ms on a grilling fish or its guest serve it; one click only selects. Raw fish still can't be served.
- **Catch fight:** green zone 34% of the bar at T1 down to 18% at T5. Chaos (zone speed and dart frequency) ramps from 1x at the bite to 1.15x (T1) … 3.0x (T5) at the surface. Bar shake 0 px (T1) to 5 px (T5). Out of the zone the line loses 0.30-0.60 of its buffer per second; in the zone it regains 0.18/s.
- **Rods:** $0 / $120 / $320 / $1,200 / $3,500 / $7,000. Lv.6 sinks 130 px/s (vs 70), reels an empty hook up at 170 px/s (vs 100; v0.3 halved these), reels fish 1.5x, line buffer 1.6x, 15% calmer, +4% zone width. Each level also steers the hook faster sideways (70 to 110 px/s) and speeds up the catch line (1x to 1.5x). Tier 5 still ramps to 2.55x chaos with a Lv.6 rod.
- **Boats:** Plywood Raft 5 slots, Old Kayak 10 ($180), Dinghy 15 ($450), Skiff 22 ($1,600), Trawler 30 ($4,500), Island Cruiser 40 ($8,000).
- **Customers:** one guest per fish in the cooler, up to 3 seated. Empty cooler means a skipped night (1.5 stars).
- **Grill:** heat 35-100 (shown as 90-340 C). Lid closed +10/s up to 180 C, then a tapered, asymptotic rise (v0.3: 200 C at ~3 s, 280 C at ~8 s, 300 C at ~11 s, 320 C at ~20 s); open -5.5/s. Cook rate 9.5/s at max heat, 1.3x with the lid closed, slower for bigger fish. Stages start at Light Sear 22, Medium 50, Well-Blackened 68, Burnt 79, so the orderable windows narrow from 28 to 18 to 11 points.
- **Accuracy:** doneness 50% (one stage off earns 45% of that), seasoning 25%, topping 25%. Raw or Burnt earns 0 for doneness. Payout = species price x 2.0 craving x accuracy, never below 10%, except a Burnt plate, which pays $0 and scores 0% (v0.3).
- **Perfect-plate streak:** each consecutive 100% plate after the first adds +10% (2 in a row +10%, 3 in a row +20%, ...). Any imperfect plate resets it.
- **Catch shake:** high-tier shake now pushes the needle (70 px/s² per shake px) and jolts the green zone (2.4 px per shake px), on top of a smaller visual wobble.
- **Sea Conditions:** Calm Seas 0.85x fight chaos and swim speed; Strong Current 1.12x chaos, 1.4x swim, 16 px/s hook drift; Tuna Run +3 Jeju Bluefin; Clear Waters lighter deep silhouettes and a wider aim highlight.
- **Stars:** tonight = 1 + 4 x average accuracy, blended 40% into the running rating (starts at 3.0).
- **Rivals:** Grandma Kim Haenyeo Kitchen 4.6, Halla Hoe Hut 4.3, Seongsan Sunrise Grill 3.8, Udo Peanut Fish Shack 3.2, each drifting a little every day.

## Visual direction

Made with the frontend-design skill (`.claude/skills/frontend-design/`). The palette comes from Jeju itself:
basalt `#2a2630`, Hallabong tangerine `#f39a2b`, Seongsan turquoise `#3fc6c0`, canola `#f5d94a`, abyss indigo `#1d1b4a`, sea foam `#eaf4ef`.
The scenery keeps that Jeju palette in pixel art. Since v0.3 the UI is an iOS-style "Liquid Glass" ocean theme: frosted ice and sky-blue glass cards and pills, navy `#0c2a44` type, teal / ice / coral buttons (`src/ui/widgets.ts`, colors in `GLASS`). The canvas is 960x540 with the 480x270 world drawn at 2x, and UI text is crisp vector type, so it stays sharp at every UI Scale. Copy is in sentence case.
The one bold moment is the title: a golden-hour Florida lake with cypress and palms and boats casting (`src/ui/lake/lakeArt.ts`).
Gradients are banded with Bayer dithering for the 16-bit look.

## Swapping in real art

`BootScene` makes textures with these keys: `fish-1`..`fish-5`, `kayak`, `hook`, `cust-0`..`cust-5`, `ocean`, `cliffs`, `night`, `title-bg`, `kelp`, `smoke`, `flame`.
Load an Aseprite/LDtk export under the same key in a `preload()` and skip its generator.

## Graphics modes
The Title, Harbor, Fishing and Beach Grill scenes run over 3D HD-2D dioramas (Three.js behind the Phaser canvas).
**Graphics: 3D HD-2D / 2D Lite** is in the pause menu and the title settings. Machines without a graphics card start in
2D Lite, and the game switches to it by itself if 3D runs too slowly. `?gfx=3d` or `?gfx=2d` forces a mode.

## HD-2D style showcase (demo)

A playable side-by-side of three visual directions, separate from the game and its save. Run `npm run dev`, then open
`http://localhost:5173/demo.html` (or `http://localhost:5173/?demo=hd2d`).

- **Option A, 2D HD-2D** (`src/demo/flat/`): Phaser 3 plus shader passes (bloom, lamp light, caustics, sunbeams).
- **Option B, 3D HD-2D** (`src/demo/diorama/`): Three.js diorama with shadow maps, reflective water and tilt-shift blur.
- **Option C, Hybrid**: B for the harbor, A for Fishing and the Beach Grill.

Both renderers share the same rules and sprites (`src/demo/shared/`). Link straight to a view with
`demo.html?mode=a|b|c&scene=harbor|fishing|grill`. The 3D kit lives in `src/render3d/`, shared with the game.
