# 10. Progression, Economy and Achievements

## Goal

Tune the whole climb, from a raft and a camping grill to a sunset restaurant, so there is always something worth buying soon and never
a week of repeating the same night. Give the Logbook a page to be proud of. And after the secret ending, let the game go on
gently for as long as anyone wants.

Needs specs 01 to 09c, since it balances everything they add.

## Part 1: Economy and unlock pacing

Every upgrade, location and drink station together costs about $37,600, leaving out crab pots, boat paint and decals. Spec 06's truck studio is free, so it doesn't count. At the earlier $22,400 the
simulator had a typical player owning it all by Day 23, a week too soon, so the dearer half of each ladder went up. The first grill upgrade came down, so there is something to buy on Day 2.

| Price | Was | Is |
| --- | --- | --- |
| Backyard Kettle Grill | $100 | $70 |
| Jeju Skiff · Haenyeo Trawler · Island Cruiser | $1,000 · $2,000 · $3,800 | $1,600 · $4,500 · $8,000 |
| Graphite · Carbon · Halla Master Rod | $750 · $1,500 · $2,800 | $1,200 · $3,500 · $7,000 |
| Coastal Food Truck | $1,500 | $1,800 |
| Pier Sunset Restaurant | $6,000 | $7,000 |
| Platter bonus for 2 dishes, for 3 | 60%, 80% | 80%, 120% |

**The simulator.** `src/systems/EconomySim.ts` plays whole runs without drawing: catch, pack, cook, tip, side games, regulars, Trending Fish, festivals, volleyball, cat care, shop. It reads
the real config tables and calls the real pay functions, so a changed price changes its answer. Three players, 200 seeded runs each:

| Player | Fish per 90 seconds at sea | Plate accuracy | Side games | Regulars and festivals |
| --- | --- | --- | --- | --- |
| Casual | 5 | 75%, rising to 92% by Day 25 | One every third day | Serves whoever comes, ignores favorites |
| Typical | 7 | 87%, rising to 95% by Day 20 | Two days in three | Hits a favorite or Trending Fish one night in three |
| Skilled | 10 | 97% | Every day | Hits one most nights, finishes every platter |

At the truck the roll's 40% is always earned, so only the sauce and garnish can miss. Accuracy varies by up to 8 points from night to night, so ratings rise and fall as they would for a person. What the table leaves open, such as which depths they fish, is in `src/config/economySimData.ts`. Each buys whatever is cheapest, but saves for the next location once it costs less than four nights' income.

**Targets (median run):**

| Milestone | Casual | Typical | Skilled |
| --- | --- | --- | --- |
| First upgrade of any kind | Day 3 at the latest | Day 2 | Day 2 |
| Food Truck | Day 14-20 | Day 11-15 | Day 8-12 |
| Pier Sunset Restaurant | Day 28-36 | Day 22-28 | Day 17-22 |
| Everything needed for the ending | Day 45 at the latest | Day 30-38 | Day 24 at the earliest |
| Longest wait between purchases | 5 days | 4 days | 3 days |

- **What may change:** prices of boats, rods, grills, locations and drink stations; when they become available; side-game pay;
  smoothie, fresh-bread, bar and Cat Charm tips; regulars' tips; festival fish prices and the platter bonus. Spec 06's truck listing reads its price from config, so it follows by itself. If a number from another spec moves, its spec and tests move with it in the same pull request.
- **What may not:** fish list prices, the cooking and location pay factors, juice tips, the 1.5x Trending Fish, and every line in `tests/invariants.test.ts`.
- **No dominant job.** Side games together earn at most 40% of a typical player's income in any ten days. Drink tips earn at most 25%.
- **Longer days count.** Spec 02b's days run 90, 120, then 150 seconds, so the same player lands more fish later on, up to what the cooler holds.
- **The cat is a bonus.** The casual player never cares for him, the typical one keeps him Happy, and the skilled one Overjoyed. Targets still hold for a typical player who skips him.
- **Volleyball counts as a side game,** tournament prizes included, inside the 40%.
- **Festivals are a treat, not a chore.** A festival night with a festival fish earns 1.4 to 2 times a normal one. A typical player who skips every festival and serves no regular
  still has everything for the ending by Day 42.
- **Every purchase shows.** The Harbor card says what gets better in one line, and the next night's receipt makes it visible.
- **Rivals stay beatable.** Rival ratings wander at random every day and can drift up to 5.0, where nobody can pass them. Keep each within 0.2 of
  its starting rating and never above 4.7, so three perfect nights in a row beat anyone from a 4.0 rating.
- **Already bought stays bought.** Older saves keep their gear and money. Lower prices aren't refunded.

## Part 2: Trophies in the Navigator's Logbook

A sixth tab, **Trophies** (key `6`), shows a shelf of 28 carved plaques. Locked ones are bare wood with their name and progress
("Seven straight, 3 of 7"). Earned ones are brass, with the day they were won. Existing medals, badges and wax seals stay where they are.

| Group | Trophies |
| --- | --- |
| Kitchen | Opening night (first plate) · Clean plates (a night of 5 or more, all perfect) · Five-star night · Hat trick (3 in a row) · Seven straight (7 in a row) · Crispy business (25 Crispy Flips) · Packed tight (10 Fresh-Packed nights) |
| Sea | First keeper · The deep end (first Tier 5) · A legend (first Legendary) · All four legends · Golden tide (Gold seals on 5 species) · Rain or shine (a catch in each weather event) · Fair race (beat all four rival boats) |
| Places | On the road (own the truck) · Golden hour (own the restaurant) · Three kitchens (a five-star night at each) · Baker (10 Golden Batches) · Bartender (25 full-mark pours) · Top of the island (pass all four rivals) |
| Harbor | The full set (Boat Lv.6, Rod Lv.6, Grill Lv.3) · Odd jobs (play every pier activity) · Derby gold · Old friend (pet the cat on 10 different days) |
| Friends | Family table (all six regulars at rank 5) · Front page (serve 10 Trending Fish) · Festival season (finish a platter at both festivals) · Say cheese (take 10 photos) |

- **Five-star night:** 4.8 stars or more, with at least 3 plates served. A night with fewer than 3 plates neither adds to a streak nor
  breaks it. Any other night resets it to 0.
- **No cash.** Trophies pay nothing, so they can't upset Part 1. The bounties already in `journalData.ts` stay.
- **Credit where it's due.** On the first load, anything the save can prove is awarded at once, in one quiet "7 trophies already earned" note.
- **The ending stays secret.** No trophy, blank plaque or count hints that anything exists past these 28.
- One toast at a time, never during a fight or a flip. They wait for the Night Summary.

## Part 3: Golden Retirement

Starts when the player sails home from the cove (spec 04). The save is the same run: same money, gear, cat and day count.

- **It looks different.** The Harbor keeps a long golden evening, and a small framed Polaroid hangs in the boathouse window. The title's Continue
  button shows a tiny gold sun.
- **Slow tide:** a switch on the morning Gazette that turns off the day's clock (key **T**). The day ends when you say so. It holds at most 40 fish.
  Weather runs on time spent at sea instead of time left: an event starts 30 to 60 seconds in, at most one a day. A rival boat packs up after
  the day's usual length, and the race counts only what you both caught by then.
- **Postcards:** each morning one of spec 07's regulars writes with a small wish, tucked into the Gazette, such as "Cook something from the reef tonight" or "Land a Sardine over 0.4 kg".
  Granting it adds the card to an album, opened from the Gazette. Ignoring it does nothing, and none is ever lost.
- **Legendaries** appear on 30% of days instead of 15%. This is a deliberate gift of the mode, not a reward for watching the ending.
- **The island carries on:** regulars, the Gazette and festivals continue as before.
- **Something to spend on:** gold trim over any hull paint ($5,000), a straw hat for the cat ($2,000), lanterns along the pier ($3,000). Looks only.
- **Nothing gets harder**, nothing expires, and there's no second ending. The cove can be visited any evening.
- **Still a secret to everyone else.** Its text and art live with the ending's own lazily loaded files, and its save fields have plain names. The gold sun and the
  Polaroid only ever appear on a save that has sailed.

## Save (next version)

`trophies` (id to day earned), `trophyCounts` (flips, packed nights, golden batches, pours, pet days, weather seen, locations starred, Trending served, platters by festival, photos), `starStreak`,
`bestStarStreak`, `slowTide`, `postcards`, `keepsakes` (gold trim, hat, lanterns). The mode itself has no field: it is on when `oldBox` is `'sailed'`.

## Where it goes

- `src/systems/EconomySim.ts`, `src/systems/Trophies.ts`, `src/systems/GoldenRetirement.ts`.
- `src/config/trophyData.ts` for the 28 definitions. Golden Retirement's words and prices go beside `endingData.ts`.
- `GameState.advanceDay()` for the rival limits, `FishJournalScene` for the tab, and the Harbor, Gazette and title for the golden touches.

## Out of scope

Online leaderboards, Steam or Xbox achievements, New Game Plus, new fish, new locations.

## Acceptance tests

Unit, in `tests/economy.test.ts` (seeded, under 5 seconds in all):

- [x] Every cell of the targets table holds for the median of 200 runs.
- [x] In at least 90% of runs, every player's longest wait is no more than 2 days over its target.
- [x] Side games stay at or under 40% of a typical player's income in every ten-day window, and drink tips at or under 25%.
- [x] At each location, a festival night with a festival fish earns 1.4 to 2 times the same player's median normal night.
- [x] A typical player who skips festivals and regulars still has everything for the ending by Day 42.
- [x] Every purchase has a one-line benefit for its Harbor card.
- [x] The simulator's pay for a given plate equals `platePay()`, and doubling a price in config delays that purchase.
- [x] After 1,000 days no rival is over 4.7 or more than 0.2 from its starting rating.
- [x] From a 4.0 rating, three 5.0-star nights in a row beat a rival at the 4.7 limit.

Unit, in `tests/trophies.test.ts`:

- [x] There are exactly 28, with unique ids, and each has a test that earns it and one that just misses.
- [x] Star streak: 4.8 with 3 plates counts, 4.7 resets, and 5.0 with 2 plates leaves it unchanged.
- [x] Each trophy is awarded once, keeps its first day, and changes no money.
- [x] A save that owns both locations and has passed all rivals gets those trophies on its first load, in one note, and none on its second.
- [x] A trophy won during a fight or a flip is held back, and shown at the Night Summary with any others, one at a time.
- [x] No trophy name, hint or count contains "golden years" or a word on the secret list in `tests/secretWords.ts`.

Unit, in `tests/goldenRetirement.test.ts`:

- [x] It is off until the player has sailed home, and then stays on through save and load.
- [x] A Slow tide day has at most one weather event, starting 30 to 60 seconds in, and a rival catches nothing after the day's usual length.
- [x] Over 2,000 days Legendaries appear on 30% of them (within 3 points), and on 15% before sailing, with a Content cat.
- [x] The typical player still meets every target with cat care turned off in the simulator.
- [x] The title's gold sun shows for a save that has sailed, and for no other.
- [x] The JSON of a save that hasn't sailed contains none of the words the trophies avoid.
- [x] Turning it on changes no money, day, gear, rating or trophy.
- [x] With Slow tide on, ten minutes of game time doesn't end the day. The 41st fish is refused kindly. With it off, the day has its usual length.
- [x] A granted postcard joins the album once, and the Gazette has a button for the album on a sailed save only. An ignored one changes nothing.
- [x] Three hundred days in a row each offer a postcard the player can grant with the gear they own.
- [x] A save from the version before loads with its progress intact.

Screenshots:

- [x] `logbook-trophies.png`: the Trophies tab partly filled, with brass and bare plaques and readable progress.
- [x] `trophy-toast.png`: a trophy note at the Night Summary, clear of the receipt and the stars.
- [x] `golden-harbor.png`: the golden Harbor with the framed Polaroid, gold trim and the cat's hat.
- [x] `golden-slow-tide.png`: a day at sea with no clock, the postcard pill and the End day button.
- [x] The smoke run opens the Logbook, plays one golden day and night with 0 errors.

## Choices to confirm

The pacing targets, the 28 trophies and their names, trophies paying no cash, the Slow tide switch, and the three golden cosmetics.
