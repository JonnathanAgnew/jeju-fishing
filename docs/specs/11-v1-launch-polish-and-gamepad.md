# 11. v1.0 Launch Polish and Gamepad

## Goal

Pick up a handheld, press Continue, and never need to touch the screen. The Asus ROG Ally X is the machine to design for: a 7-inch
1080p screen, sticks, triggers and Xbox buttons. Then a last pass over every screen, and the badge says `v1.0.0`.

Last in the queue: it covers every scene the other specs add.

## Part 1: Controller

**One vocabulary.** Scenes stop asking which key was pressed and ask for an action: `confirm`, `back`, `cast`, `tug`, `lid` and so on. Keyboard,
mouse and pad all feed the same actions, so a pad can never do less than a keyboard.

Buttons follow the browser's standard gamepad layout, named here as on the Ally:

| Where | Controls |
| --- | --- |
| Menus and the Harbor | D-pad or left stick moves the focus ring · **A** choose · **B** back · **LB / RB** switch tabs · **View** Logbook · **Menu** pause |
| Fishing | Hold **RT** or **A** to drop, let go to reel · left stick or D-pad steers · hold **Y** to end the day |
| The fight | Left stick moves the needle · **A** pops the Tug Bubble |
| Pack the Cooler | Stick or D-pad moves the hand · **A** pick up and place · **X** rotate · **Y** Auto-Pack · the cat's bowl is one more place to put a fish · **B** put back · hold **Menu** to leave |
| Beach Grill | Left / right picks a guest · **A** starts their fish · **LB** next seasoning · **RB** next topping · **Y** lid · **X** flip · **LT** fan · **RT** serve · **D-pad up** reef garnish · **View** juicer · hold **Menu** to close up |
| Cutting board, juicer | Left stick moves the knife or fruit · hold **RT** to cut or press |
| Batch Bake | **A** folds, cuts, slides the tray in and pulls it out · hold **A** to brush · **X** Quick bake |
| Food Truck | Left / right picks a guest · **X** filling · **LB** sauce · **RB** garnish · **RT** serve · **View** smoothies · hold **Menu** to close up |
| Smoothie Station | Left / right picks a fruit · **A** adds or removes it · hold **RT** to blend · **B** back to the window |
| Sushi: the counter | Left / right picks a guest · **A** starts their plate · **View** goes to the bar and back · hold **Menu** to close up |
| Sushi: slicing | Left stick moves the knife, right stick turns it · hold **RT** to cut · **X** wipe the board · **A** done |
| Sushi: assembling | D-pad picks a part · **A** adds it · **LB / RB** finish · **RT** serve |
| Full Bar | Hold **RT** to pour, in the recipe's order · **X** shake · **Y** stir · **LB / RB** garnish · **A** hand it over |
| Casting Derby | Hold **A** or **RT** for power, let go · press again for the angle · in Practice, D-pad picks a ring · **B** leaves, after asking |
| Volleyball | Left stick or D-pad moves and aims · **A** hits and serves · **B** leaves, after asking |
| Other side games | Left stick moves · **A** or **RT** is the main action · **B** leaves, after asking |
| Surfboard, truck, hull and flag studios | Left stick moves the brush · **RT** paints, harder is thicker · **LB / RB** tool, sanding included · D-pad picks a paint or decal · **X** undo · **Y** Restore all or Match · hold **X** Clear · **View** Hull or Flag · **Menu** save or leave |
| The cat, at the Harbor | Move the focus ring to him · **A** pets · hold **A** for a belly rub · **X** gives a treat or leftover fish · **Y** rolls the yarn |
| The cat, beside your station | In the step where you pick a guest: press the **left stick** to pet, hold it for a belly rub · hold the **right stick** in to give a treat |
| Laser pointer | Press the **right stick** to switch it on or off, at the Harbor or where you pick a guest · right stick moves the dot |
| Skipping scenes | **A** skips the morning, the evening and spec 06's cutscenes |
| Replay Cutscenes | D-pad picks a scene · **A** plays it · **B** back |
| Gazette | **A** goes fishing · **Y** Slow tide, once it exists · **X** the postcard album, once it exists |
| Your wall, the Trophy Wall | **D-pad down** opens it at any location, in the step where you pick a guest. At the restaurant **D-pad up** opens the Trophy Wall · D-pad moves between frames · **A** looks closer · **B** back |
| Photo Mode | Hold **View** for 0.5 s in any scene that allows it · left stick frames · right stick swings the 3D camera · **LT / RT** zoom · **LB / RB** look · **A** takes it · **B** leaves |
| Album | D-pad picks a photo · **A** opens it · **X** Save as PNG · **Y** caption · **View** deletes, after asking · **B** back |
| Spec 04's scenes | Hold **A** for 2 seconds to skip the crossing · left stick walks · **A** sits, casts, or pets the cat · **B** stands up · **Menu** pauses |

- **Typing** a photo caption or a board's name uses the handheld's own on-screen keyboard. Skipping it keeps the suggested words.
- **Platters** need no extra buttons: each dish is cooked and served like any other.
- **Tap or hold:** where a button has both, the tap fires when it's let go and the hold after 0.5 s, never both. Holding View for Photo Mode doesn't open the
  Logbook, and holding X to clear doesn't undo. A tap and a hold count as separate inputs below.
- **One job at a time:** a button may do different things in different steps, such as slicing and serving, but never two in the same step. The
  action table lists the step for every binding, and the prompts on screen show only the current one.
- **Feel:** stick dead zone 0.18, rescaled so movement starts from zero. The needle obeys the same top speed and acceleration as the
  mouse and keys, so no device has an edge. Triggers press at 0.5 and release at 0.35.
- **Moving around menus:** the focus ring goes to the nearest control in the direction pressed. It never gets lost, never lands under an
  open sheet, and returns to where it was when a sheet closes. Holding repeats after 0.4 s, then every 0.12 s.
- **Prompts swap by themselves.** Press a pad button and every hint shows pad glyphs. Touch a key, or move the mouse more than 6 px, and they
  change back. Stick drift inside the dead zone never swaps them. Nothing on screen moves when they swap.
- **Glyphs** are our own pixel art, 16x16 at 2x: A, B, X, Y, LB, RB, LT, RT, View, Menu, stick and D-pad. Xbox letters by default, with a
  Settings choice for PlayStation shapes.
- **Rumble:** a short tick for a bite, a stronger one for PERFECT, a low growl during a legendary dive. A Settings switch turns it off.
- **Unplugging** the active pad pauses the game and says so. Any button on any pad resumes.
- **Sound:** browsers differ on whether a pad press may start audio. Try on the first press. If the browser refuses, show one small line, "Tap the
  screen once for sound", and never block play.

## Part 2: Polish

- **Controls guide:** a Controls page in the pause menu and the title settings. It opens on the current scene's controls, shows the device in
  your hands, and has tabs for the rest. It is built from the same action table the game uses, so it can't be wrong.
  Spec 04's scenes stay out of it, with no gap or hint, until the save has sailed.
- **Parity check:** `npm run verify:parity` visits every scene in 3D and 2D Lite at all four UI Scales, at 1280x720 (the Ally at 150% Windows
  scaling) and 1920x1080. For each view it fails when:
  - text or a button leaves the screen, or two cards overlap that aren't meant to
  - text is smaller than 11 px at Normal scale or 9 px at Mini
  - the words and buttons differ between 3D and Lite
  - an action has no control that can be focused and pressed
- It takes longer than `npm run verify`, so it runs for this pull request, for releases, and whenever a scene is added.
- **Version:** `package.json` holds `1.0.0` and the title badge reads `v1.0.0` from it. CLAUDE.md and the README say so too. No "Alpha" is left on
  screen.
- **The credit stays:** the title screen keeps the pill "Vibe Coded by Jay Jay", word for word, in the same corner.
- README gets a controls table for both devices and a line on playing full screen on a handheld.

## Where it goes

- `src/config/controlsData.ts`: every action, its keys, its pad buttons and its words. The only place bindings live.
- `src/systems/GamepadInput.ts` (dead zones, presses, repeats) and `src/systems/ActiveDevice.ts` (which prompts to show). Plain numbers in,
  actions out, no Phaser.
- `src/ui/actions.ts` (`onAction(scene, fn)`, replacing `onKey()` scene by scene), `src/ui/dom/focus.ts`, `src/ui/dom/prompts.ts` (`prompt('cast')`),
  `src/ui/dom/controlsGuide.ts`, `scripts/verify-parity.mjs`.
- New lint rules, each with a case in `tests/pitfalls.test.ts`: `navigator.getGamepads` only in `GamepadInput.ts`, `e.code` only in
  `actions.ts`, and `<kbd>` only through `prompt()`.
- **Save:** no change to the run. Glyph style and rumble are device settings through `writePref`.

**Two pull requests.** The owner's check on a real handheld comes before the badge changes, so everything here ships first with the old
version number. `1.0.0`, `tests/release.test.ts` and this spec's tick in the queue follow in their own small pull request.

## Out of scope

Rebinding buttons, two players, gyro aiming, an installable or store version, new gameplay.

## Acceptance tests

Unit, in `tests/gamepad.test.ts`:

- [ ] A stick at 0.18 gives 0, at 1.0 gives 1, and rises smoothly between. A resting stick that wobbles by 0.1 never moves or swaps prompts.
- [ ] A trigger wobbling between 0.4 and 0.45 after a press stays pressed. It releases at 0.35.
- [ ] A press shorter than one frame at 30 fps, seen in a single poll, still fires exactly once.
- [ ] Holding the D-pad for 0.95 s moves the focus 6 times (the press and 5 repeats) at 30, 60 and 144 fps.
- [ ] A needle driven by a full stick never beats the top speed or acceleration of one driven by keys.
- [ ] Unplugging the active pad mid-hold releases every action and pauses the game. Unplugging an idle one does neither.
- [ ] After that pause, any button on any pad resumes.
- [ ] Every button has a glyph in both the Xbox and the PlayStation set, and the choice survives a reload.
- [ ] When the browser refuses to start sound, the "Tap the screen once" line shows once, goes away on a tap, and never blocks a button.
- [ ] With rumble off, nothing asks the pad to vibrate.

Unit, in `tests/controls.test.ts`:

- [ ] Every action has a key or mouse control, a pad control and a label.
- [ ] No step of any scene gives one input two jobs. A tap and a hold are separate inputs, and a hold never also fires its tap.
- [ ] Every action in specs 01, 02b, 03, 04 and 06 to 10, 09b and 09c included, has a pad binding in its step, including picking a guest or fruit, opening the bar, wiping the board, sanding the truck, replaying a scene, opening the notes wall and the Trophy Wall, opening the postcard album, taking and exporting a photo, clearing a hull, switching Slow tide, and closing up.
- [ ] Photo Mode opens with a pad in every scene that allows it. A tap of View under 0.5 s never opens it, and a hold never does View's other job.
- [ ] Every scene in `main.ts` is listed in the controls guide, except spec 04's on a save that hasn't sailed. Leaving any other out fails.
- [ ] On that save, the guide contains none of spec 04's secret words, and nothing about an ending.
- [ ] From every control on a made-up page of cards, each direction moves to the nearest one, and never to one under an open sheet.
- [ ] Closing a sheet puts the focus back where it was.
- [ ] Prompts swap on a pad press, swap back on a key or 7 px of mouse movement, and ignore 5 px.

Lint, with cases in `tests/pitfalls.test.ts`:

- [ ] `navigator.getGamepads`, `e.code` and a hand-made `<kbd>` are each rejected outside their one file, with a root cause and a fix.

Unit, in `tests/release.test.ts`:

- [ ] `package.json`, `package-lock.json` and the title badge all say `1.0.0`, and no string in `src/` outside `src/demo/` says "Alpha".
- [ ] The title screen contains exactly `Vibe Coded by Jay Jay`.

Screenshots, using a pretend standard-layout pad in the smoke run:

- [ ] `v1-title.png`: the `v1.0.0` badge and the credit, with the focus ring on Continue.
- [ ] `gamepad-harbor.png`: the focus ring on an upgrade, with pad glyphs along the bottom.
- [ ] `gamepad-fishing.png`: a fight with the A glyph on the Tug Bubble hint.
- [ ] `gamepad-cooking.png`: the grill with pad glyphs on Lid, Flip and Serve.
- [ ] `controls-guide.png`: the guide opened from the pause menu, showing the pad.
- [ ] `controls-guide-keyboard.png`: the same page after one key press.
- [ ] In the Harbor and at the grill, every card has the same position and size before and after the prompts swap.
- [ ] A smoke run plays Title to Night Summary to the next morning with the pad alone, no mouse or keyboard, and 0 errors.
- [ ] `npm run verify:parity` passes, and saves one contact sheet for each UI Scale to `artifacts/parity/`.

By hand, by the owner on a real ROG Ally X, before the badge changes: one full day and night in 3D, prompts and text comfortable to read at arm's
length, rumble and sound working, and a steady frame rate. A pretend pad can't prove any of these.

## Choices to confirm

The button layout, Xbox glyphs by default, rumble on by default, and leaving out rebinding for v1.0.
