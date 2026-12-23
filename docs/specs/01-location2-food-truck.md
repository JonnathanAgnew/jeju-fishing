# 01. Location 2: Coastal Food Truck

## Goal

A second place to spend the night. The Beach Grill is about reading heat; the truck is about bread. You bake the roll, build the
Po'Boy, and hand it through the window. It finally gives the shrimp from the crab pots a use.

## How it plays

1. The Food Truck card on the Harbor's Locations strip can be bought. Once owned, the strip picks tonight's location. The choice is saved.
2. After Pack the Cooler, the evening transition drives to the chosen location. The truck uses the same cooler.
3. Up to 3 guests stand at the window. Each ticket shows a filling (a fish from the cooler, or shrimp), a crust, a sauce and a
   garnish. **No patience timers.**
4. **Bake:** put a roll in the oven. Crust climbs from 0 to 100 and slows while the door is open. With the door closed you see
   only the window glow and the steam; with it open you see the exact crust bar. Pull it out in the ordered band.
5. **Build:** drag the filling onto the roll, then pick sauce and garnish. Order doesn't matter, and nothing times out.
6. **Serve** through the window. The Night Receipt and the reviews work as they do at the grill.

## Rules and numbers (`src/config/truckData.ts`)

| Thing | Value |
| --- | --- |
| Truck price | $1,500 |
| Oven | 2 rolls at a time. Crust gains 8 a second closed, 3 a second open |
| Crust bands | Soft 30-50, Golden 50-70, Crunchy 70-85. Under 30 is Doughy and can't be served. 85 and up is Burnt |
| Burnt roll | Thrown away and replaced free. It never costs the fish or a guest |
| Sauces | Remoulade, Gochujang Mayo, Hallabong Tartar, Plain |
| Garnishes | Slaw, Pickles, Perilla, None |
| Accuracy | Crust 40% (the next band over earns 45% of that), sauce 30%, garnish 30% |
| Fish Po'Boy | List price x 1.2, then craving and accuracy as at the grill |
| Shrimp Po'Boy | $24, uses 3 shrimp. Shrimp are never a craving |
| Bonuses | Perfect streak and Fresh-Packed as at the grill. There is no Crispy Flip here |
| Smoothie Station | $250, needs the truck. Pick 2 fruits, hold to blend, stop on the line. It fills a jug for the night |
| Smoothie tip | Flat $9-14 a paid plate, after every multiplier |

- **Shrimp pantry:** hauled shrimp still sell for cash, and also fill `shrimpStock`, up to 30. If at least 3 are in stock, about
  one guest in four orders shrimp.
- **Save (next version):** `truckOwned`, `tonightLocation`, `shrimpStock`, `hasSmoothieStation`. Migration sets `shrimpStock` to
  `min(crabTraps.shrimpLogged, 30)`, since those shrimp were logged for the truck.

## Where it goes

- `src/config/truckData.ts`, `src/systems/FoodTruck.ts` (oven, orders, scoring, pay), `src/scenes/FoodTruckScene.ts`,
  `src/ui/truck/` (art), `src/ui/dom/truckOverlay.ts` (tickets, trays), a 3D set in `src/render3d/`.
- `LOCKED_LOCATIONS` keeps only the Pier Sunset Restaurant.
- Draw the truck's service side from one replaceable picture, in 2D and 3D. Spec 06 lets the player paint it.
- Reuse `platePay()`, the Night Receipt ledger and the juicer's jug. Don't copy them.

## Out of scope

Driving the truck, staff, running two locations in one night, any change to the Beach Grill's rules.

## Acceptance tests

Unit, in `tests/foodTruck.test.ts`:

- [ ] Crust 49 is Soft, 50 is Golden, 70 is Crunchy, 85 is Burnt, and 29 can't be served.
- [ ] A closed oven bakes 0 to 50 in 6.25 s of game time, whether stepped at 16 ms or 50 ms (within one step).
- [ ] A perfect Red Sea Bream Po'Boy ($55) pays $66, and $132 as a craving. With the wrong sauce it pays $46.
- [ ] A perfect Shrimp Po'Boy pays $24, uses exactly 3 shrimp, and can't be ordered with 2 in stock.
- [ ] A Burnt roll changes neither the cooler, the shrimp, the queue nor the money.
- [ ] The smoothie tip is added after the multipliers: a $132 plate with a $10 smoothie totals $142.
- [ ] Ten minutes of game time with three guests waiting changes no guest and no order.
- [ ] A save from the version before loads with its progress intact, no truck, tonight at the Beach Grill, and 6 logged shrimp as `shrimpStock` 6.
- [ ] A save that names the truck as tonight's location without owning it opens at the Beach Grill.

Screenshots, from a smoke run that owns the truck and the station:

- [ ] `truck-harbor.png`: the Locations strip with the truck owned and picked for tonight.
- [ ] `truck-oven.png`: one roll in the open oven with its crust bar in Golden, and three tickets readable.
- [ ] `truck-service.png`: a finished Po'Boy ready to serve, sauce and garnish visible, smoothie jug full.
- [ ] The smoke run serves one perfect Po'Boy by real clicks and still reports 0 errors.

## Choices to confirm

The $1,500 price, the 1.2 price factor, the sauce and garnish lists, and opening one location a night.
