# 14: Open Scenic Harbor (v1.0.4)

The owner's request of 1 January 2027. Nothing here changes a rule of play, a price or the save format.

## Part 1: An open view

- No card stands over the Harbor by itself. The screen has a slim header (`Harbor · Day N`, the festival of the day, the money, hide, Photo
  Mode and pause), one glass dock along the bottom and a small bar with the cat's toys.
- More than 70% of the middle of the screen is free of panels at every UI Scale.
- `H` hides the header, the dock and the toys. One small button, `H` or Esc brings them back.
- `Return to title` is in the pause menu only. Toasts show in the header's gap and cover no button.

## Part 2: The dock

- `Upgrades`, `Customize`, `Locations`, `Mini-Games`, `Fish Journal` and the one primary button, `Head out for Day N`.
- `Upgrades` opens one sheet, without tabs: the boat and cooler, the rod, the grill, the kitchens, the drink stations and the pots. A dot shows
  while something new can be paid for.
- `Customize` opens your fisher, your cat, the surfboards, the boat's look and the truck's paint studio.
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

## Part 5: The cat's toys

- Each picture button names itself under the mouse and with the keyboard's focus: `Pet`, `Give treat`, `Laser` with its `V`, `Roll yarn`. The paw at
  the end opens `Your cat`.
- With the jar empty, `Give treat` offers one for $3 on the spot.
- `Roll yarn` takes the ball out. A click on the pier lobs it there along the arc that shows, and a drag lifts it and flicks it. On a pad, `Y` on the
  cat takes it out, the right stick aims, `A` throws and `B` puts it away; on the keyboard the arrows aim, Space throws and Esc puts it away.
- The ball arcs, bounces and rolls, and the ends of the pier turn it back. The cat sprints after it with Big Eyes, leaps on it, trots back with it in
  his mouth and lays it at your feet, Happy, with hearts, a purr and a meow. It can be thrown again at once, for as long as you like.
- The first one he brings back counts as today's play with him. More of them are for fun, so nobody has to throw it forty times for the bond.

## Part 6: UI Scale

- Three sizes: `Mini 50%` as before, `Normal 100%` at three quarters of the old 100% and the one to start with, and `Large` at the old 100%.
- A size chosen before keeps its look: 50% stays 50% and 100% becomes Large. The two bigger ones become Large, the nearest there is.
- The smallest words stay 11 px at Normal and Large and 9 px at Mini. Words in capitals on pills stand clearly apart.

## Acceptance tests

- `tests/openHarbor.test.ts`: no card in the open view, the dock's buttons and badges, and each sheet's contents and ways to close.
- `tests/customizeMenu.test.ts`: the Customize sheet and where each of its tiles goes.
- `tests/harborCalls.test.ts`: what lights the dots, and the week ahead.
- `tests/catChase.test.ts`: the cat catches the dot within 3 seconds from any end of the longer strip.
- `tests/yarnFetch.test.ts`: the ball's arc, bounces, roll and edges; waiting, sprint, leap, carry and drop, again and again; the bond once a day.
- `tests/uiScale.test.ts`: the three sizes and what becomes of every older choice.
- `scripts/smoke/fetch.mjs`: the toys' names (`cat-toy-tip.png`), the empty jar (`cat-treat-offer.png`), and fetch by mouse and by pad
  (`yarn-aim.png`, `yarn-throw.png`, `yarn-carry.png`, `yarn-drop.png`).
- `scripts/smoke/harbor.mjs`: measures the free middle (`harbor-open.png`), overlaps, 44 px, and that the sheets fit (`harbor-upgrades.png`,
  `harbor-customize.png`, `harbor-locations.png`, `harbor-mini-games.png`); closes each one by a click outside; hovers and clicks the world's doors
  (`harbor-hover-boat.png`); hides the buttons (`harbor-hidden.png`).
