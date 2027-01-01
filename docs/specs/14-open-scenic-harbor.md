# 14: Open Scenic Harbor (v1.0.4)

The owner's request of 1 January 2027. Nothing here changes a rule of play, a price or the save format.

## Part 1: An open view

- No card stands over the Harbor by itself. The screen has a slim header (`Harbor · Day N`, the festival of the day, the money, hide, Photo
  Mode and pause), one glass dock along the bottom and a small bar with the cat's toys.
- More than 70% of the middle of the screen is free of panels at every UI Scale.
- `H` hides the header, the dock and the toys. One small button, `H` or Esc brings them back.
- `Return to title` is in the pause menu only. Toasts show in the header's gap and cover no button.

## Part 2: The dock

- `Upgrades`, `Locations`, `Mini-Games`, `Fish Journal` and the one primary button, `Head out for Day N`.
- `Upgrades` opens a sheet with two tabs. Upgrades has the boat and cooler, the rod, the grill, the kitchens, the drink stations and the pots.
  Customize has your fisher, your cat, the surfboards, the boat's look and the truck's paint studio. A dot shows while something new can be paid for.
- `Locations` says tonight's place under its name. Its sheet picks the place, sells the next one and goes on to what belongs to each: the grill's
  upgrades, the truck's paint studio, the restaurant's drinks.
- `Mini-Games` opens Activities & Calendar: the week ahead, Special Orders, the pots and the five side games. A dot shows while pots are ready, an
  order is waiting, or a cup or festival is on.

## Part 3: The world itself

- The boat opens its card in Upgrades, which has a `Repaint` button. Jay's Bait & Tackle opens Upgrades, the surfboard rack opens the boards, and
  the cat is petted where he stands. Each lights up and names itself under the pointer and is a stop for the keyboard and the pad.
- The weathered tackle box behaves as before and still gives no hint that it can be pressed.
- The cat chases the laser over the whole open pier.

## Part 4: Sheets

- The Harbor is dimmed and blurred only while a sheet is open. A click outside it, `Close` at the bottom left, Esc and the pad's `B` all close it.
- Every sheet fits its window without scrolling at every UI Scale, in 3D and in 2D Lite, with controls of 44 px or more.

## Acceptance tests

- `tests/openHarbor.test.ts`: no card in the open view, the dock's buttons and badges, and each sheet's contents and ways to close.
- `tests/customizeMenu.test.ts`: the Customize tab and where each of its tiles goes.
- `tests/harborCalls.test.ts`: what lights the dots, and the week ahead.
- `tests/catChase.test.ts`: the cat catches the dot within 3 seconds from any end of the longer strip.
- `scripts/smoke/harbor.mjs`: measures the free middle (`harbor-open.png`), overlaps, 44 px, and that the sheets fit (`harbor-upgrades.png`,
  `harbor-customize.png`, `harbor-locations.png`, `harbor-mini-games.png`); closes each one by a click outside; hovers and clicks the world's doors
  (`harbor-hover-boat.png`); hides the buttons (`harbor-hidden.png`).
