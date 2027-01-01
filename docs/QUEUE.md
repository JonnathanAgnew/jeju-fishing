# Feature queue: the road to v1.0.0

Work from the top. One spec per pull request. Every spec lists the unit tests and screenshots that must pass before its pull
request can open. Tick the box in the same pull request: `npm run lint` rejects a tick whose tests or screenshots don't exist.

- [x] `docs/specs/01-location2-food-truck.md` — Location 2: Coastal Food Truck (Fish & Shrimp Po'Boys, bread-baking minigame, Smoothie Station drink upgrade)
- [x] `docs/specs/02-weather-and-rivals.md` — Dynamic Weather Events & Day-Cycle Fishing Rivals
- [x] `docs/specs/02b-qa-polish-and-derby-overhaul.md` — Playtest QA Polish, Casting Derby Overhaul & Cat Expressions (ticket and guest highlight, everyday names, faster rods, longer days, favorite fish always out, 3 derby rivals, 5 cat faces, flat $150 crab pots, one Batch Bake a night at the truck)
- [x] `docs/specs/03-location3-sushi-bar.md` — Location 3: Pier Sunset Restaurant (Sushi slicing/assembly + Full Bar cocktail station)
- [x] `docs/specs/04-palawan-ending.md` — Secret Endgame: Palawan Retirement Cove (weathered Day-1 tackle box, necklace, Polaroid: "Let’s Retire here together… 20 Feb 2020")
- [ ] `docs/specs/05-audio-overhaul.md` — Cozy Soundtrack & Reactive Soundscape Overhaul
- [x] `docs/specs/06-storyline-cutscenes-and-truck-studio.md` — Storyline Cutscenes & Food Truck Paint Studio (resignation intro, Marketplace truck, ribbon cutting, your painted truck and first grill outside Location 3, Replay Cutscenes)
- [x] `docs/specs/07-vip-regulars-and-harbor-gazette.md` — VIP Regular Customers & Harbor Morning Gazette (six locals with favorites, friendship ranks and framed notes; forecast, 1.5x Trending Fish and headlines)
- [x] `docs/specs/08-seasonal-festivals-and-night-markets.md` — Seasonal Festivals & Night Markets (lanterns and fireworks every 7-10 days, festival fish, combo platters)
- [x] `docs/specs/09-photo-mode-trophy-wall-and-boat-customizer.md` — Cozy Polaroid Photo Mode, Trophy Wall & Boat Customization (Logbook album with PNG export, mounted Legendaries, hull and flag painting)
- [x] `docs/specs/09b-beach-volleyball-and-tournaments.md` — Beach Volleyball Minigame & Non-Event Day Tournaments (two-on-two on the Miami-style beach, cash and stars, eight-team brackets on quiet days)
- [x] `docs/specs/09c-interactive-cat-companion.md` — Interactive Harbor Cat Companion (treats and fish, laser pointer, yarn ball and belly rubs, a bond that only grows, a lucky charm, Cat Charm tips and morning gifts)
- [x] `docs/specs/10-progression-economy-and-achievements.md` — Economy Balance, Trophy Log & Endless Retirement (pacing pass over locations, festivals, regulars and upgrades; Trophies in the Navigator's Logbook; "Golden Retirement" mode)
- [x] `docs/specs/11-v1-launch-polish-and-gamepad.md` — v1.0.0 Launch Polish & ROG Ally X Gamepad Support (auto-swapping prompts, controls guide, 3D + 2D Lite parity, `v1.0.0`)
- [x] `docs/specs/12-ui-navigation-overhaul.md` — v1.0.1 UI, Menu Navigation & Ship-Readiness Overhaul (Customize menu, one footer, toast lane, readable Controls guide, save export and import, faster startup)
- [x] `docs/specs/13-hd2d-people.md` — v1.0.3 HD-2D People (Your Fisher, regulars, guests, rivals and crowds in the detail of the Harbor cat, in 3D and 2D Lite)
- [x] `docs/specs/14-open-scenic-harbor.md` — v1.0.4 Open Scenic Harbor (no standing cards, one dock with a sheet behind each button, clickable world, yarn fetch on the open pier, three UI Scales)

## True for every spec

- `npm run verify` passes, with every line already in `tests/invariants.test.ts` unchanged.
- Rules live in `src/systems/` with no Phaser drawing, so Vitest can test them. Numbers live in `src/config/`.
- New screens work in 3D and in 2D Lite, at every UI Scale. The smoke run covers 2D Lite; check 3D by hand and say so in the PR.
- New screenshots are taken by `scripts/verify-smoke.mjs`, in both its runs (`name.png` and `no-webgl-name.png`).
- "Next save version" means whatever comes after `SAVE_VERSION` on the day the work starts. Each one adds a save fixture of the
  version before it to `tests/fixtures/`.
- Sections called "Choices to confirm" hold numbers and details the owner didn't specify. Build the listed default unless told otherwise.
