# 08. Seasonal Festivals and Night Markets

## Goal

Something to look forward to. Every week or so the pier fills with lanterns, strange fish come close to shore, and everyone is hungry at once. The best
night of the week, and never a stressful one.

Needs specs 01 to 03, and spec 07 for the Gazette.

## How it plays

- **Two festivals take turns:** the **Jeju Night Market** (paper lanterns, stalls, drums) and the **Summer Surf Festival** (bunting, boards, bonfires).
- **When:** the first is on Day 12, then every 7 to 10 days, picked by the day's seed.
- **You always know.** The Gazette announces it two days ahead and again the day before, and the Harbor hangs its lanterns that morning.
- **Seasons:** each festival's decorations move on one season from the last: canola flowers, summer blues, silver grass, camellias. Only the look changes.
- **By day,** 1 to 3 festival fish join the usual ones.
- **By night,** the festival comes to whichever location you chose. Lanterns, stalls and a crowd surround it.
- **Platters:** a festival guest may order 2 or 3 dishes for one table. Cook each as usual, in any order. A finished dish rests on the platter with
  its score locked, and won't cool, burn or spoil. **No patience timers**, no countdown and no rush bonus.
- **Fireworks** go up after the first finished platter and again at closing.

## Rules and numbers (`src/config/festivalData.ts`)

| Festival fish | Festival | Tier | List price |
| --- | --- | --- | --- |
| Moonlit Filefish | Night Market | 3 | $75 |
| Lantern Squid | Night Market | 4 | $130 |
| Sunray Dorado | Surf Festival | 3 | $80 |
| Painted Sailfish | Surf Festival | 4 | $140 |

| Thing | Value |
| --- | --- |
| Platters a night | Up to 3, as the cooler allows |
| Platter bonus | Flat: 80% of the dishes' list prices for 2 dishes, 120% for 3, times their average accuracy and the location's price factor (grill 1, truck 1.2, restaurant 1.6) |
| Whole night | 1.4 to 2 times a normal night for the same player, at any location, with one festival fish in the cooler |
| Fireworks | At most 3 flashes a second, none covering more than a quarter of the screen |

- **A platter is always possible.** It is made only from fish in tonight's cooler, and those fish are set aside for it.
- **Each dish pays by itself** when it's plated, as any plate at that location does. The bonus comes on top, after every multiplier, on its own receipt line. An
  unfinished platter keeps what its dishes earned and only misses the bonus.
- **A Burnt dish** counts as accuracy 0 in the average and still completes the platter.
- **Festival fish** cook, pack and slice like others of their tier. They're never a craving, a Trending Fish, a regular's favorite or a Special Order.
- **They have their own Logbook page.** Existing counts, medals and seals don't need them, so nothing already finished becomes unfinished.
- **A festival on a derby or race day** keeps both. Spec 09b's tournaments stay out of a festival's way.
- **Skipping is fine.** Nothing at a festival is needed for an upgrade, a location or the ending. Everything comes round again.
- **Calm motion:** with the device's reduced motion setting on, fireworks are slow glows with no flash.
- **Save (next version):** `festivals: { market: number; surf: number }` (nights played). Dates come from the seed. Festival fish use the journal's existing species records.

## Where it goes

- `src/systems/Festivals.ts` (dates, seasons, spawns), `src/systems/Platters.ts` (orders, dishes, bonus), `src/ui/festival/` (lanterns, stalls,
  crowd, fireworks), and one lantern-and-stall kit in `src/render3d/` that every location's set can add.
- The grill, truck and sushi scenes ask `Platters.ts` for orders. Don't write platters three times.

## Out of scope

Minigames at stalls, a separate festival map, tickets or tokens, limited-time items, real calendar dates.

## Acceptance tests

Unit, in `tests/festivals.test.ts`:

- [x] The first festival is Day 12. Every gap after it, over 2,000 days, is 7 to 10 days, and the two take turns.
- [x] The same day always gives the same festival and season. Seasons go round in order.
- [x] The Gazette announces every festival two days ahead and the day before, and never one that doesn't come.
- [x] 1 to 3 festival fish appear on a festival day, all from that festival, and none on any other day.
- [x] Festival fish are never a craving, Trending, a favorite or a Special Order, on 1,000 days.
- [x] A Logbook that was complete before is still complete, with the same medals.
- [x] A save from the version before loads with its progress intact and no festivals played.

Unit, in `tests/platters.test.ts`:

- [x] Every platter can be made from the cooler, for 1,000 random coolers, and no fish is promised twice. A cooler with one fish gives none.
- [x] A perfect $55 and $8 pair at the grill pays $63 for its dishes and $50 on the platter line. With one dish at 50% the platter line is $38.
- [x] The same perfect pair adds $60 at the truck and $81 at the restaurant.
- [x] Over 1,000 seeded nights at each location, a typical player's median festival night with one festival fish earns 1.4 to 2 times a normal one.
- [x] A finished dish keeps its score through ten minutes of game time, and so do the waiting guests and their orders.
- [x] Closing early pays every finished dish and no bonus.
- [x] The bonus is worked out from list prices, so streaks, cravings and Trending never raise it.
- [x] A platter can be finished on a Lv.1 grill with one slot, in the truck and at the sushi counter.
- [x] Fireworks never flash more than 3 times in any second, and not at all with reduced motion on.

Screenshots, from a smoke run on a festival day:

- [x] `festival-harbor.png`: the pier by morning with lanterns up and the festival named.
- [x] `festival-fish.png`: a festival fish on the line.
- [x] `festival-platter.png`: a platter ticket with one of its dishes done, the lantern crowd behind, everything readable.
- [x] `festival-fireworks.png`: fireworks over the truck, with the tickets still readable.
- [x] The smoke run finishes one platter by real clicks and still reports 0 errors.

By hand, in 3D: both festivals at all three locations, with a steady frame rate.

## Choices to confirm

The Day 12 start, the four festival fish and their prices, the platter bonus, and the festival coming to your location rather than having its own.
