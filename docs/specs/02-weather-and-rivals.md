# 02. Dynamic Weather Events and Day-Cycle Fishing Rivals

## Goal

Make the 90 seconds at sea less predictable. Weather changes the water partway through the day, and the rival restaurants from
the leaderboard turn up in their own boats to fish the same school.

## How it plays

**Weather.** Today's Sea Condition stays as it is. On some days an event rolls in on top of it. The sky changes and a pill counts
down 5 seconds before it starts, so it's never a surprise. Each event has an upside:

| Event | Lasts | Effect |
| --- | --- | --- |
| Rain Squall | 18 s | Fish swim 1.25x faster, and two extra Tier 2-3 fish rise to feed |
| Sea Fog | 20 s | Fish beyond 90 px of the hook fade to faint shapes. Catches during fog sell for 15% more tonight |
| Whale Swell | 12 s | The hook drifts 24 px/s, and deep fish are lifted one band up |
| Sunbreak | 15 s | Everything is easy to see, and fights are 10% calmer |

**Rivals.** Every third day from Day 8, one rival boat anchors on the far side. It fishes on its own line, with a marker showing which
fish it's after. Whoever hooks a fish first keeps it. At day's end, compare catch values: beat them for a cash bet and a line in the
Night Summary. Losing costs nothing.

## Rules and numbers (`src/config/weatherData.ts`, `src/config/rivalBoatData.ts`)

- **Weather days:** from Day 3, 45% of days, at most one event. It starts with 60 to 30 seconds left on the clock. The day's seed
  picks it, so reloading a morning gives the same weather.
- **Fair play:** an event never starts during a fight, never snaps a line, never takes a fish, and never shortens the day. If one is due
  while you're fighting, it waits.
- **Rival order:** Udo Peanut Fish Shack, Seongsan Sunrise Grill, Halla Hoe Hut, Grandma Kim Haenyeo Kitchen, then repeat.
- **Rival skill:** one catch every 22 / 18 / 15 / 12 seconds in that order. Each targets the tiers it can handle: 1-2, 1-3, 2-4, 3-5.
- **Limits on rivals:** they never take a fish you've hooked, never take a Legendary, and always leave at least 2 fish in every band.
- **Prize:** $15 / $25 / $40 / $60, once per race, on the Night Receipt. A win also stops that rival's rating rising that night.
- **Save (next version):** `rivalRaces: { wins: number[]; lastDay: number }`. Weather isn't saved, since the day's seed recreates it.

## Where it goes

- `src/systems/Weather.ts` (schedule and effects from the day and the clock) and `src/systems/RivalBoat.ts` (targeting, catches, result).
- `FishingScene` asks both each frame. Sky, rain, fog and rival boats are drawn in `src/ui/fishing/`, with a matching look in 3D.
- Fog value travels on the caught fish as `bonus: 'fog'`. It is paid as its own flat receipt line, not as another multiplier.

## Out of scope

Weather at night or at the Harbor, storms that end the day, sabotage, rivals in side games.

## Acceptance tests

Unit, in `tests/weather.test.ts`:

- [ ] The same day always gives the same event and start time. Days 1 and 2 never have one.
- [ ] Over Days 3-2002, 45% of days have an event (within 3 points), and none starts outside the 60 to 30 second window.
- [ ] An event due during a fight starts on the first frame after it, and still lasts its full time.
- [ ] No event changes the length of the day, the line buffer, or the list of caught fish.
- [ ] A fog catch of a $50 fish on a perfect plate adds a separate $8 line, and the plate's own pay is unchanged.

Unit, in `tests/rivalBoat.test.ts`:

- [ ] Rivals come on Days 8, 11, 14 and 17 in the listed order, and never on other days.
- [ ] A rival never catches a fish that is hooked by the player, or a Legendary, across 1,000 seeded days.
- [ ] Every band keeps at least 2 fish after a full 90 seconds with the best rival.
- [ ] A win pays once, even if the day's end runs twice. A loss changes neither money nor rating.
- [ ] A save from the version before loads with its progress intact and no races won.

Screenshots, using debug handles `__weather` and `__rival` to force each one:

- [ ] `weather-squall.png`: rain, a darker sky, and the weather pill with its time left.
- [ ] `weather-fog.png`: near fish clear, far fish faint, HUD fully readable.
- [ ] `rival-boat.png`: both boats, the rival's name, its line in the water and its target marker.
- [ ] The smoke run plays through a forced squall with a rival present and still reports 0 errors.

## Choices to confirm

The four events, how often they come, and the bet amounts.
