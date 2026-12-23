# 03. Location 3: Pier Sunset Restaurant

## Goal

The top of the ladder: a small sushi counter over the water at golden hour. The skill here is a steady hand. You slice the fish,
build the plate, and later mix drinks at a full bar.

Needs spec 01, which adds the nightly choice of location.

## How it plays

1. Buy the restaurant at the Harbor once you own the Food Truck and your rating has reached 4.0.
2. Three guests sit at the counter. Each orders a style (Nigiri, Maki or Sashimi), a fish from your cooler, a cut and a finish.
   **No patience timers.**
3. **Slice:** the fillet lies on the board with faint guide lines. Drag across each one. Angle and spacing are scored, not speed.
   You can wipe the board and use a fresh fillet once per plate.
4. **Assemble:** Nigiri is rice, wasabi, slice. Maki is nori, rice, filling, roll. Sashimi is slices fanned on ice. Tap the parts in
   order. A wrong part drops back in its tray and costs nothing.
5. **Finish:** brush on Soy, Yuzu or Chili Oil, or leave it plain.
6. **Full Bar** (upgrade): some guests also order a drink. Pour each part to its line, shake or stir, add the garnish.

## Rules and numbers (`src/config/sushiData.ts`, `src/config/barData.ts`)

| Thing | Value |
| --- | --- |
| Restaurant price | $6,000, needs the Food Truck and a 4.0 rating. The rating only matters when buying |
| Cuts | Thin (6 slices), Classic (4), Thick (3) |
| Slice score | Starts at 1. Loses 0.02 per degree past 5° off the line, and 0.05 per pixel past 2 px off its spacing. Never below 0 |
| Accuracy | Slicing 50% (average of all slices), style 30%, finish 20% |
| Pay | List price x 1.6, then craving and accuracy as at the grill |
| Perfect plate | Every slice at least 0.95, with the right style and finish. Its accuracy then counts as 1 |
| Bonuses | Perfect streak and Fresh-Packed as at the grill |
| Full Bar | $1,200, needs the restaurant |
| Drinks | Hallabong Highball, Omija Spritz, Haenyeo Sour, Sunset Soju Mule. Each has a zero-proof version, and guests order either |
| Pour score | Full marks within 4% of the line, falling to 0 at 20% off |
| Drink tip | Flat $12-20 by pour score, after every multiplier. A bad pour still earns the $12 |

- Only fish of Tier 2 and up become sushi. Tier 1 fish in the cooler are served as a mixed small plate at list price with no slicing.
- **Save (next version):** `sushiOwned` and `hasFullBar`, and `tonightLocation` gains `'sushi'`.

## Where it goes

- `src/systems/SushiCounter.ts` (slice scoring, assembly order, pay), `src/systems/Bar.ts` (pours, tips),
  `src/scenes/SushiScene.ts`, `src/ui/sushi/` (art), `src/ui/dom/sushiOverlay.ts`, a sunset 3D set in `src/render3d/`.
- `LOCKED_LOCATIONS` goes away once this ships.
- Slicing takes mouse, touch and keyboard: arrows move the knife, Space cuts straight down at the current angle.

## Out of scope

Hiring staff, choosing a menu, drunk guests or drinking effects of any kind, raw-fish safety mechanics.

## Acceptance tests

Unit, in `tests/sushi.test.ts`:

- [ ] A cut 5° off and 2 px out scores 1. A cut 15° off scores 0.8. A cut 12 px out scores 0.5. No cut scores under 0.
- [ ] The same drag scores the same when sampled at 30, 60 and 144 points a second (within 0.01).
- [ ] A perfect Longtooth Grouper plate ($112) pays $179, and $358 as a craving. With the wrong finish it pays $143.
- [ ] Six slices at 0.95 with the right style and finish are a perfect plate. One at 0.94 is not.
- [ ] A wrong part changes neither the plate nor its score.
- [ ] The restaurant can't be bought without the truck, under a 4.0 rating, or with $5,999. It stays owned if the rating falls later.
- [ ] A save from the version before loads with its progress intact and neither upgrade owned.

Unit, in `tests/bar.test.ts`:

- [ ] A pour 4% off scores 1, 20% off scores 0, and the tip is always a whole number from 12 to 20.
- [ ] The tip is added after the multipliers: a $358 plate with a $15 drink totals $373.
- [ ] Every drink has a zero-proof version with the same steps and tip.
- [ ] Ten minutes of game time with three guests waiting changes no guest and no order.

Screenshots, from a smoke run that owns the restaurant and the bar:

- [ ] `sushi-slicing.png`: the fillet, guide lines, two finished cuts and the knife.
- [ ] `sushi-counter.png`: three guests at sunset, readable tickets, one finished Nigiri plate.
- [ ] `sushi-bar.png`: a drink mid-pour with its target line and the garnish tray.
- [ ] The smoke run serves one plate and one drink by real drags and clicks and still reports 0 errors.

## Choices to confirm

The $6,000 and $1,200 prices, the 1.6 price factor, the drink names, and the 4.0 rating to buy it.
