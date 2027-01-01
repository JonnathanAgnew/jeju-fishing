# Jeju Fishing

A cozy pixel-art web game: fish by day, cook the catch by night, upgrade at the Harbor. Phaser 3.90, TypeScript and
Vite, with Three.js sets behind the scenes. Current version: **v1.0.4**, live on Vercel from `main`.

## The one command

```bash
npm run verify
```

It runs the type check, lint and repo rules, Vitest, the build, then a headless playthrough that saves screenshots
to `artifacts/verify/`. Nothing is done, and no pull request opens, until it passes. GitHub runs it again on every
pull request: merge only when its `verify` check is green. While working, run just the part you need:
`npm run typecheck`, `npm run lint`, `npm run test`, `npm run smoke` (needs a fresh `npm run build`; `-- truck` plays one journey).
Run `npm run verify:parity` (every screen, 3D against 2D Lite, all UI Scales; about 10 minutes) before a release and whenever a scene is
added; `node scripts/verify-parity.mjs harbor` checks one view.
On a new computer, run `npx playwright install chromium` once.

## How we work

1. **Checks before opinions.** If a script can decide it, a script decides it. Judgment is for what's left.
2. **Every bug caught in review becomes a new test or lint check** in the same pull request as its fix. Put game rules in
   `tests/`, code patterns in `eslint.config.js` (with a case in `tests/pitfalls.test.ts`), repo rules in
   `scripts/check-repo.mjs`. Every message states the ROOT CAUSE and the FIX.
3. **`tests/invariants.test.ts` is locked.** Add lines freely. Never change or remove one to get a pass: fix the game.
   Only the owner can approve a rule change, and only the owner sets `INVARIANTS_APPROVED`.
4. **Features come from `docs/QUEUE.md`**, top down, one spec per pull request. Write the spec's acceptance tests
   first. Tick the entry in the same pull request, once they pass.
5. **Get a second pair of eyes.** Before opening a pull request, have the `verifier` agent (`.claude/agents/verifier.md`)
   check it. It returns PASS or FAIL with evidence. Fix a FAIL, never argue with it.

## Rules of the game (locked by tests)

- Older saves always load and keep money, day, boat, rod and grill level. A new saved field means a new
  `SAVE_VERSION`, a step in `migrate()`, a clamp in `fromSave()` and a migration test.
- Guests never have patience timers. Cooking is about precision, not panic.
- Payout = list price x craving (2x) x accuracy, times one sum of streak, Fresh-Packed and Crispy Flip bonuses. Flat tips
  (juice, reef garnish, regulars, Trending Fish, platters) come after and never multiply. A Burnt plate pays $0.
- A grill tier changes the slot count and the art, nothing else.
- Without a graphics card or WebGL 2 the game runs in 2D Lite, with everything playable.

## Code comments

- Say why, or state a constraint the code can't show. If a comment repeats the code, delete it.
- No stale comments: when you change code, fix or delete every comment it makes untrue.
- No defensive comments: nothing that argues with a reviewer, excuses a shortcut, or tells the story of the change
  ("now uses", "fixed", "as requested", "should be safe"). That belongs in the commit message.
- No commented-out code, and no new version tags like "v0.8:". Git remembers.

## Architecture

```text
src/
  main.ts        Phaser setup, Boot and Title, 2x camera patch, debug handles (__game, __state, __audio, __ready)
  config/        Every tunable number and table. Balance changes happen here and nowhere else
  state/         GameState (the run, toSave / fromSave) and SaveSystem (storage, migrate, device settings)
  systems/       Rules with no drawing: payouts, grill, catch fight, journal, cooler packing, pier games
  scenes/        One Phaser scene per screen; they draw and take input, and ask systems/ for the rules. All but Boot and Title
                 load behind the title: a new one goes in parts/rest.ts
  ui/            Pixel art painters and the Phaser glass kit (widgets.ts)
  ui/dom/        The HTML glass overlay: UiOverlay.ts (mountSceneUi), glass.css, one overlay per scene
  render3d/      Three.js sets drawn behind Phaser, loaded lazily through backdrop.ts
  demo/          The /demo.html style showcase, separate from the game
tests/           invariants (locked), pitfalls (lint rules), fixtures/ (old saves)
scripts/         verify-smoke.mjs (headless playthrough), verify-parity.mjs (every screen, both modes), check-repo.mjs (repo rules)
docs/            QUEUE.md, specs/, BUILD-NOTES.md (how each scene was built, by version)
```

**Scene flow:** Boot -> Title -> Transition (morning) -> Fishing -> [Special Orders] -> Cooler Select -> Transition
(evening) -> Cooking, Food Truck or Sushi (`state.nightScene`) -> Night Summary -> Upgrade Shop (the Harbor) -> next morning. Pier side games open from the Harbor.
Story scenes run in `Cutscene`: New Game -> Cutscene -> Avatar -> morning; buying the truck -> Cutscene -> Truck Studio -> Harbor; buying
the restaurant -> Cutscene -> Harbor. Replays run on top of the paused scene.
The secret ending also starts there: Harbor -> Voyage -> Cove -> Harbor. It loads only through `src/ui/oldBox.ts`, and nothing outside
`src/ui/ending/` may name it on screen or in a built file.

## Patterns to follow

- **Navigation:** `goTo(this, key, data)` from `ui/widgets.ts`, never `scene.start()`.
- **Storage:** progress in `GameState`, device settings through `readPref` / `writePref`. Only `SaveSystem.ts` touches
  `localStorage`.
- **Time:** use the frame's `delta` for every timer, movement, heat and minigame.
- **Units:** the world is 480x270, drawn at 2x on a 960x540 canvas. `pointer.x / y` are canvas pixels: divide by
  `RENDER_ZOOM` or use `worldX / worldY`. No camera `setBounds`, and never hide a camera with `setVisible(false)`.
- **Controls:** every key, pad button and hint is a row in `config/controlsData.ts`. A scene names its step with `setSteps()`, listens with
  `onAction()` from `ui/actions.ts`, and shows keys with `prompt()` from `ui/dom/prompts.ts`. A new screen needs a step there and a place in `GUIDE`.
- **Sheets:** open one with `openSheet()`, so it takes the controls and gives the focus back when it closes. Lay out its buttons with
  `sheetFoot()`: the way out bottom left (Esc, pad B), the main action bottom right. Ask before losing progress with `askFirst()`.
- **Toasts:** `queueToast()` or `laneNote()` from `ui/dom/toastLane.ts`, never a box of your own. Shared words are in `config/copy.ts`.
- **UI:** HTML glass through `mountSceneUi()`, sized in `em` so it follows UI Scale. Scope CSS under the scene's layer class.
- **Photos:** Photo Mode works in every scene by itself. Mark HUD that Phaser draws with `asHud()` from `ui/hud.ts`, or it shows up in them.
- **3D:** Phaser keeps every rule, hitbox and gameplay sprite; a 3D set only draws scenery. Every scene must also look
  right in 2D Lite. `import type` only for Three.js outside `render3d/`.
- **People:** describe a `Person` in `ui/people/cast.ts` and paint it with `ui/people/` (`addPerson`, `ensureStill`, `personCanvas`), never pixel by
  pixel. Textures denser than the world go through `addHiResTexture()`.
- **Pier side games:** add an entry to `pierActivities()` and a scene that returns with
  `goTo(this, 'UpgradeShop', { pier: true })`. Rules go in `systems/`, tuning in `config/`.
- **Look:** 16-bit pixel art, integer scaling, dithered gradients. Use the `frontend-design` skill in `.claude/skills/` for
  visuals, UI and color. Copy is in sentence case.

## Handy for testing

- In the browser console: `__state.money = 5000`, `__catMode = 0..3` (cat routine), `__legendary = 'any'` (before the day),
  `__rival = 0..3` (before the day), `__weather = 'squall' | 'fog' | 'swell' | 'sunbreak'` (during it).
- `__state.regularRound = ['sora']` picks tonight's regular (ids in `regularsData.ts`).
- `?gfx=3d` or `?gfx=2d` forces a graphics mode for one visit.
- To step 3D frames by hand without a graphics card: `?gfx=3d`, `__stage3d.manual = true`, `__stage3d.step(0.05)`.
