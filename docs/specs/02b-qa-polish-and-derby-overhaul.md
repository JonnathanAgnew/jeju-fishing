# 02b. Playtest QA Polish, Casting Derby Overhaul and Cat Expressions

## Goal

Fix what playtesting turned up. You always know whose fish you're cooking, better rods feel better in your hands, today's favorite fish is always out
there, and the derby becomes a contest instead of a twitch test.

Needs specs 01 and 02, which are built.

## Part 1: The grill

- **Whose fish is this?** Select a grill slot with a fish on it, and its **ticket** lifts and gets a bright glowing border in that seat's color, while its
  **guest** gets a spotlight, a ring at their feet and a small marker overhead in the same color. The other tickets dim slightly but stay readable. The other guests don't
  change. With nothing selected, nothing is lit or dimmed.
- It works the other way too: clicking a ticket or a guest lights all three. The lid being shut doesn't hide the link.
- **All three requests in one row:** cook level, seasoning, topping, in that order, as equal pills. The fish keeps its own line. Nothing in the row wraps or is
  cut off, at any UI Scale. The cook pill keeps its color.
- **Everyday names from around the world.** One shared list for the grill and the truck replaces both lists there now:
  Bob, Johnny, Emma, Sofia, Lucas, Grace, Oliver, Mia, Layla, Fatima, Omar, Tariq, Yasmin, Hassan, Noor, Ali, Lee, Kenji, Mei, Priya, Arjun, Hana, Ravi, Lin,
  Kenya, Amara, Kwame, Zuri, Kofi, Nia, Tunde, Ada.

## Part 2: At sea

**Rods are faster sideways.** Each level speeds up the hook in the water and the line you steer in the catch fight, for mouse and keys alike:

| Rod | Lv.1 | Lv.2 | Lv.3 | Lv.4 | Lv.5 | Lv.6 |
| --- | --- | --- | --- | --- | --- | --- |
| Hook, side to side (px/s, was 70 for all) | 70 | 78 | 86 | 94 | 102 | 110 |
| Catch fight line, speed and acceleration | x1 | x1.1 | x1.2 | x1.3 | x1.4 | x1.5 |

- In the fight, the multiplier covers acceleration, both top speeds and the mouse's pull. The braking when you let go rises with it, so a better rod gets there
  sooner **without sliding further**. The fish, the green zone and the bubbles don't change.
- The rod's Harbor card says so in one line.

**The day grows with you:** Days 1-5 last 90 seconds, Days 6-10 last 120, and Day 11 onward 150. The first morning of a longer day says so. Weather still
starts with 60 to 30 seconds left. A rival boat fishes for the whole day, as you do.

**More small fish, and today's favorite always there:**

- Tier 1 goes from 7 fish to 9, Tier 2 from 6 to 7, and both come back after 3 seconds instead of 4.
- Taste of the Day picks two **tiers**. Each gets 2 extra fish, wears a soft gold shimmer in the water, and is replaced after 2 seconds.
- **There are always at least 3 of each favorite tier in the water** that you could hook, from the first second to the last. The one
  on your line and one that just snapped it don't count. If the number drops below 3, a new fish fades in at once, already in view and at least 80 px from the hook,
  without waiting for the 2 seconds. Rivals never take a favorite that would leave fewer than 3.
- **One favorite is always easy to reach.** At least one of the two tiers is Tier 1-3, at every rod and boat level. A saved day with two deep favorites keeps its first one and
  rerolls the second.

## Part 3: Casting Derby

**Best of 3 becomes three rings, up to three casts each.**

1. Start at the near ring. You have 3 chances, and the ring keeps your **best** one.
2. **A gold center moves you on at once.** Otherwise you move on after the third cast. Then the middle ring, then the far ring: 3 to 9 casts in all.
3. Your score is the sum of your three bests. Only the ring you're on counts, and the other two are dimmed. A miss scores 0 and costs nothing else.
4. The wind holds for all your casts at a ring, so the second one can use what the first one taught you. It changes at the next ring.

**Three rivals cast beside you:** Layla, Kenji and Kwame stand along the pier with their own rods, bobbers and colors, and quick-cast while you aim.

- They play the same three rings by the same rules and in the same wind. The day and the number of the round decide everything random in a scored round: ring positions, wind and
  their throws. Their results are worked out when the round starts, against the ring as it floats at a fixed moment, so your pace can't change them.
- What you see is a quick-cast: a flick, a half-second flight and a splash on the right spot of the ring, one rival after another while you aim.
- A live board shows all four scores and places. When you finish a ring, any casts they have left splash down together within a second. Nobody ever waits, and nobody hurries you.
- Kwame is the easiest, Layla is steady, and Kenji is hard to beat. Beating them is for pride: the purse still depends only on your own score.

**A slower power bar.** Holding for the near ring takes about **2 seconds**, the middle ring about 3, the far ring about 3.6 and a full bar 4.2. The bar's
"no wind" tick still shows where to stop.

**Liquid Glass selector.** Power and angle become one frosted glass panel beside the angler: a thick liquid-filled power tube with the no-wind tick, and a curved
glass dial for the angle, with the same light edge, blur and type as the rest of the HUD. The step you're on glows and the other rests. It never covers the
ring you're aiming at.

**Practice** stays: any ring, no limit, no rivals, no score.

## Part 4: Cat expressions

A new row in the cat customizer: **Normal, Happy, Angry, Grumpy, Big Eyes.** The live cat changes as you pick. It's saved, and shows everywhere your cat does, in 3D and
2D Lite. It changes the resting eyes, brows and mouth. Blinks, sleep and being petted still play over it, then the face comes back. Other cats keep their own faces.

## Rules and numbers

| Where | What |
| --- | --- |
| `src/config/guestNames.ts` | The 32 names |
| `src/config/upgradeData.ts` | `steerSpeed` and `fightSpeed` for each rod |
| `src/config/gameConfig.ts` | `DAY_LENGTHS`. `DAY_LENGTH_SECONDS` stays as the shortest day, since `weather.test.ts` and `rivalBoat.test.ts` use it. Both also get the longer days |
| `src/config/fishData.ts` | Fish in each band, return times, 2 extra favorites, at least 3 |
| `src/config/derbyData.ts` | 3 rings x 3 casts, rivals, a 4.2 s fill |
| `src/config/catCosmeticsData.ts` | The 5 expressions |

- **Power curve:** the bar fills evenly, and the cast's power is `fill ^ 2.5`. Reach at a given power doesn't change.
- **Purses:** the best possible score falls from 1,950 to 1,800, so Bronze, Silver and Gold move to 450 / 900 / 1,400. They still pay $75 / $160 / $300.
- **Derby rivals:** median scores of about 550 (Kwame), 850 (Layla) and 1,150 (Kenji), set by how far each one's aim strays.
- **Save (next version):** `catCosmetics.expression` (0-4, Normal for older saves). `derbyBestScore` is multiplied by 0.8 (1,400 / 1,750), and `DERBY_MAX_SCORE` in
  `GameState.ts` drops from 1,950 to 1,800.

## Where it goes

- `src/systems/TicketLink.ts` (which seat is lit), `src/systems/FishStock.ts` (what each band needs and when), `src/systems/DayClock.ts`, `src/systems/FightNeedle.ts`
  (the steering, moved out of `CatchMinigame.ts` so it can be tested), `src/systems/DerbyCast.ts` and `src/systems/DerbyRivals.ts`.
- `CookingScene` and `cookingOverlay.ts` for the ticket and spotlight, `CastingDerbyScene` and `derbyOverlay.ts` for the selector and board, `paintCat.ts` for the faces.
- Copy that says "best 3 casts", "cast as often as you like" or "90 seconds" changes with the rules, on the Harbor card, the derby card and in comments.

## Out of scope

Changes to pay, cooking or craving rules, new fish, new derby purses, betting on rivals, renaming order clients, surfers, rival restaurants or spec 07's regulars.

## Acceptance tests

Unit, in `tests/ticketLink.test.ts`:

- [ ] Selecting each slot lights exactly the ticket and the guest whose fish is on it, on all three grills, lid open or shut.
- [ ] Clicking a ticket or a guest with a fish cooking lights the same three things.
- [ ] An empty slot, or no selection, lights nothing and dims nothing. Serving the fish clears the link.
- [ ] The list has 32 different names, all 16 the owner gave among them, and the grill and the truck both use it. No two guests in a night share a name until all 32 are used.

Unit, in `tests/rodFeel.test.ts`:

- [ ] Every rod moves the hook faster sideways than the one before: 70 at Lv.1, 110 at Lv.6, both sinking and reeling.
- [ ] Holding a key for a second in a fight, each rod's line moves faster than the last one's, and Lv.6 is at least 1.4 times Lv.1. The same is true chasing the mouse.
- [ ] Every rod's Harbor card mentions the faster steering.
- [ ] After letting go at full speed, no rod's line slides further than Lv.1's (within 1 px).
- [ ] Lv.1 feels as it does today: the same position after 2 seconds of the same keys.
- [ ] Stepped at 60 and 144 frames a second, one second of the same keys lands within 10 px.

Unit, in `tests/daySpawns.test.ts`:

- [ ] Days 1 and 5 last 90 seconds, 6 and 10 last 120, 11 and 500 last 150.
- [ ] The mornings of Days 6 and 11 announce the longer day, once each, and no other morning does.
- [ ] Every weather event still starts with 60 to 30 seconds left, on all three day lengths.
- [ ] On 1,000 seeded days, each favorite tier has at least 3 fish that could be hooked at every moment, at all rod and boat levels, with the best rival fishing and a player who fights a favorite for
      5 seconds, then lands it or snaps the line, over and over.
- [ ] On 1,000 rolls, at least one favorite is Tier 1-3. A saved day with Tiers 4 and 5 loads with one of them and one from Tiers 1-3.
- [ ] Tiers 1 and 2 start with 9 and 7 fish on a day without favorites. The other tiers start with as many as before.
- [ ] A Legendary never counts toward the 3.
- [ ] Days 1-5 still have no favorites, no shimmer and no extra fish for them.

Unit, in `tests/derby.test.ts`:

- [ ] Three casts at a ring keep the best one. A gold on the first cast moves on at once, and on the second too.
- [ ] A round is never fewer than 3 or more than 9 casts, and three golds end it at 3.
- [ ] Landing in a ring other than the one you're on scores 0.
- [ ] The wind is the same for every cast at one ring.
- [ ] In calm air at a middle angle, the hold that reaches the near ring is 1.7 to 2.3 seconds, wherever it floats. The middle and far rings each take longer.
- [ ] In calm air at a middle angle, holding for under 1.5 seconds never reaches the near ring.
- [ ] Rivals follow the same limits, and a day's round gives the same rival scores whether the player takes 20 seconds or 5 minutes. Over 1,000 days their median scores are in the listed order, each within 100 of its number.
- [ ] Every rival finishes a ring within 1 second of the player, and the player never waits for one.
- [ ] Purses are $75, $160 and $300 at 450, 900 and 1,400, whatever the rivals score. Leaving early pays for the rings already scored, once.
- [ ] An older best of 1,750 loads as 1,400, and 1,950 as 1,560. A current save claiming 9,999 loads as 1,800.
- [ ] Practice allows 20 casts at any ring, with no rivals, no score and nothing saved.

Unit, in `tests/catExpression.test.ts`:

- [ ] There are 5 expressions, and each paints different pixels from the others on every breed, seen from the front.
- [ ] A blink, sleep and petting look the same whatever the expression, and the expression returns after.
- [ ] A save from the version before loads with its progress and cat intact, and a Normal face. A broken value becomes Normal.

Screenshots:

- [ ] `ticket-link.png`: the second of three guests selected, their ticket glowing, spotlight and ring on the guest, the other tickets dimmer but readable, and each ticket's three
      requests in one row.
- [ ] `favorite-fish.png`: a favorite tier shimmering beside other fish.
- [ ] `derby-rivals.png`: the player and three rivals on the pier, two bobbers in the air, and the live board.
- [ ] `derby-selector.png`: the glass power tube part full with its tick, and the angle dial.
- [ ] `cat-expressions.png`: the customizer with its five faces and Grumpy picked.
- [ ] `cat-grumpy-harbor.png`: the same cat on the Harbor.
- [ ] The smoke run checks that no ticket pill wraps or is cut off for the longest order, and that the derby selector never overlaps any of the three
      rings, at all four UI Scales. Then it plays one derby round by real holds and clicks, with 0 errors.

By hand, in 3D: the spotlight on the right guest, the rivals on the pier, and the cat's face at the Harbor, the grill and the truck.

## Choices to confirm

- The rod speeds, the shimmer on favorites, and always having one favorite in Tier 1-3.
- Wind holding still for each ring, the new purse scores, and rivals not affecting the prize.
- The rivals' names, and the 16 names added to the owner's list.
