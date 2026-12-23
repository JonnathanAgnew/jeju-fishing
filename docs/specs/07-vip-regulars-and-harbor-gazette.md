# 07. VIP Regulars and the Jeju Harbor Gazette

## Goal

Make the island feel like it knows you. Six locals keep coming back, remember what you served them, and leave something on your wall. Every
morning a small newspaper tells you what the sea, the market and the neighbors are up to.

Needs specs 01 to 03 for the locations, the drinks and the forecast, and spec 06 for the painted truck.

## Part 1: Six regulars

| Regular | Who | Favorite fish | Favorite fruit | Favorite at the bar |
| --- | --- | --- | --- | --- |
| Captain Moon | Retired ferry captain | Red Tilefish | Tangerine | Hallabong Highball |
| Bo-ra | The surfer from the Surfboard Shop | Flying Fish | Mango | Sunset Soju Mule |
| Baek | Picky food critic | Longtooth Grouper | Lime | Haenyeo Sour |
| Ha-neul | Late-night acoustic guitarist | Jeju Mackerel | Peach | Omija Spritz |
| Sora | Local artist | Yellowtail | Strawberry | Omija Spritz |
| Elder Go | Oldest person in the harbor | Yellow Croaker | Pineapple | Hallabong Highball, zero-proof |

- **One a night from Day 5**, at whichever location is open. They take the place of one of tonight's guests. All six visit once, in shuffled
  order, before anyone comes twice. Ha-neul is always the last guest of the night.
- **What they order:** their favorite fish if one is in the cooler, otherwise whatever a normal guest would. **No patience timers.** Not being
  served costs nothing: they wave, and come back in the next round.
- **Friendship** only goes up:

| Points a visit | | Rank | Points needed | What it brings |
| --- | --- | --- | --- | --- |
| Served any plate | 1 | 1. Familiar face | 2 | A handwritten note, framed on your wall |
| Favorite fish | +1 | 2. Regular | 5 | A flat $5 tip every visit |
| Favorite drink | +1 | 3. Friend | 9 | A framed Polaroid and a short story |
| Perfect plate | +1 | 4. Good friend | 13 | The tip becomes $10 |
| | | 5. Family | 18 | A keepsake for your wall, and a Gazette front page. The tip becomes $15 |

- **Drinks** count when the jug holds their fruit, a smoothie includes it, or they get their bar drink.
- **They notice things.** Each has lines about the truck, picked by its main paint color or its rust, and about your cat, picked by its breed.
  Sora also comments on surfboards, and Captain Moon on the boat. Every line is kind. Baek's are kind in spite of themselves.
- **Ha-neul plays.** After being served, a soft guitar layer joins the music until closing.
- **Your wall:** a cork board beside the grill, a strip inside the truck and frames in the restaurant. All three show the same notes, Polaroids and
  keepsakes. Click one to read it, or press **N** to step through them. The Logbook's Records tab shows each regular's rank and known favorites.
- **At the restaurant,** a Tier 1 favorite such as Jeju Mackerel comes as spec 03's small plate. It earns the favorite point, but not the perfect
  one, since nothing was sliced.
- **Favorites are found, not given.** The Logbook fills one in once you've served it. From rank 1, the regular drops a hint for the others.

## Part 2: The Gazette

A folded newspaper card opens each morning from Day 2, in place of today's briefing card. One press on Go fishing closes it. It holds:

- **Forecast:** today's sea condition, and the weather event from spec 02 if one is coming, without saying when. It is never wrong.
- **Taste of the Day**, as the briefing shows it now.
- **Trending Fish of the Day, from Day 10:** one species whose plates earn **1.5x** tonight.
- **Tonight's regular:** a small portrait and a rumor of who might drop by.
- **A headline and a line of buzz** about you and your rivals, built from what really happened: last night's stars, a rival passed, a legendary
  landed, a new location, a repainted truck. Teasing is gentle, and always aimed at both sides.

**How 1.5x is paid:** the plate pays as usual. A separate Trending line then adds half of its list price x location factor x accuracy.
Spec 03's Tier 1 small plate has a factor and an accuracy of 1. It comes after
every multiplier, like a tip, so it never stacks with streaks or Taste of the Day and the locked pay rule stays as it is. The trending species is never
in a tier that Taste of the Day already doubles, and is never a Legendary.

## Numbers (`src/config/regularsData.ts`, `src/config/gazetteData.ts`)

- First regular Day 5, first Gazette Day 2, first Trending Fish Day 10. The points, ranks and tips are in the tables above.
- Trending tiers by weight: Tier 1 30, Tier 2 35, Tier 3 25, Tier 4 10. Never Tier 5, and never the same species two days running.
- At least 40 headlines. None repeats within 10 days.
- **Save (next version):** `regulars` (id to points and favorites found), `regularRound` (who is left in this round), `gazette` (day, headline, buzz,
  trending species, and the last 10 days' headline ids), so reloading a morning shows the same paper.

## Where it goes

- `src/systems/Regulars.ts` (rounds, points, ranks, lines), `src/systems/Gazette.ts` (picks and pay line), `src/ui/regulars/` (portraits, wall),
  `src/ui/dom/gazette.ts`, and wall props in each location's 3D set.
- `FishingScene.showBriefing()` opens the Gazette. The tips and the Trending line go through the Night Receipt ledger.

## Out of scope

Romance, dialogue choices, regulars who leave or get upset, bad press, missable friendship, Gazette puzzles.

## Acceptance tests

Unit, in `tests/regulars.test.ts`:

- [ ] Nobody visits before Day 5. In any 6 visits that make up a round, all six appear once.
- [ ] On Ha-neul's night, Ha-neul is the last guest.
- [ ] At the restaurant, a Jeju Mackerel small plate gives Ha-neul 2 points: served and favorite.
- [ ] The number of guests in a night is the same with and without a regular.
- [ ] A favorite is ordered only if it's in the cooler, and the order can always be cooked.
- [ ] Each of the four points counts once a visit, and ranks arrive at exactly 2, 5, 9, 13 and 18.
- [ ] An imperfect plate, a Burnt plate or an unserved visit never lowers friendship.
- [ ] Ten minutes of game time with a regular waiting changes no guest and no order.
- [ ] Tips are added after the multipliers: a $132 plate for a Good friend totals $142.
- [ ] Every regular has a line for every truck paint, for a weathered truck, for no truck, and for every cat breed.
- [ ] A note earned at one location hangs at all three.
- [ ] A save from the version before loads with its progress intact and no friendships.

Unit, in `tests/gazette.test.ts`:

- [ ] The forecast matches what spec 02's `Weather.ts` does that day, on 1,000 days.
- [ ] The trending species is never Legendary, never in a doubled tier and never yesterday's, on 1,000 days.
- [ ] A perfect $55 Sea Bream that is trending pays $55 on its plate line and $28 on the Trending line. Its streak bonus is worked out from the $55.
- [ ] A trending Jeju Mackerel ($8) adds $4 at the grill and $4 as a small plate at the restaurant.
- [ ] A Burnt trending plate pays $0 on both lines.
- [ ] Every headline that names an event only runs when that event happened.
- [ ] There are at least 40 headlines, and none repeats within 10 days over 1,000 days, with a save and load every morning.
- [ ] Reloading the same morning shows the same paper.
- [ ] No headline, rumor, note, story or line contains a word on the secret list in `tests/secretWords.ts`.

Screenshots:

- [ ] `gazette-morning.png`: the whole paper, readable, with a forecast, Trending Fish, a regular and a headline.
- [ ] `regular-visit.png`: Sora at the truck window, commenting on its paint.
- [ ] `regulars-wall.png`: a wall with two notes, a Polaroid and a keepsake.
- [ ] `receipt-trending.png`: the Night Receipt with separate Trending and regular tip lines.
- [ ] The smoke run closes the Gazette, serves a regular their favorite and opens their note, with 0 errors.

By hand, in 3D: the wall at all three locations shows the same things as in Lite.

## Choices to confirm

The names, favorites and personalities, the friendship numbers, Trending paid as its own line, and the Day 2, 5 and 10 starts.
