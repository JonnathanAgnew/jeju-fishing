# Feature queue: the road to v1.0.0

Work from the top. One spec per pull request. Every spec lists the unit tests and screenshots that must pass before its pull
request can open. Tick the box in the same pull request: `npm run lint` rejects a tick whose tests or screenshots don't exist.

- [ ] `docs/specs/01-location2-food-truck.md` — Location 2: Coastal Food Truck (Fish & Shrimp Po'Boys, bread-baking minigame, Smoothie Station drink upgrade)
- [ ] `docs/specs/02-weather-and-rivals.md` — Dynamic Weather Events & Day-Cycle Fishing Rivals
- [ ] `docs/specs/03-location3-sushi-bar.md` — Location 3: Pier Sunset Restaurant (Sushi slicing/assembly + Full Bar cocktail station)
- [ ] `docs/specs/04-palawan-ending.md` — Secret Endgame: Palawan Retirement Cove (weathered Day-1 tackle box, necklace, Polaroid: "Let’s Retire here together… 20 Feb 2020")
- [ ] `docs/specs/05-audio-overhaul.md` — Cozy Soundtrack & Reactive Soundscape Overhaul
- [ ] `docs/specs/06-progression-economy-and-achievements.md` — Progression, Economy & Achievements (full pacing pass across Locations 1-3, Trophy Log in the Navigator's Logbook, endless "Golden Retirement" mode)
- [ ] `docs/specs/07-v1-launch-polish-and-gamepad.md` — v1.0 Launch Polish & Gamepad (full controller support for handhelds like the ROG Ally X, auto-swapping prompts, controls guide, 3D + 2D Lite parity, `v1.0.0`)

## True for every spec

- `npm run verify` passes, with every line already in `tests/invariants.test.ts` unchanged.
- Rules live in `src/systems/` with no Phaser drawing, so Vitest can test them. Numbers live in `src/config/`.
- New screens work in 3D and in 2D Lite, at every UI Scale. The smoke run covers 2D Lite; check 3D by hand and say so in the PR.
- New screenshots are taken by `scripts/verify-smoke.mjs`, in both its runs (`name.png` and `no-webgl-name.png`).
- "Next save version" means whatever comes after `SAVE_VERSION` on the day the work starts. Each one adds a save fixture of the
  version before it to `tests/fixtures/`.
- Sections called "Choices to confirm" hold numbers and details the owner didn't specify. Build the listed default unless told otherwise.
