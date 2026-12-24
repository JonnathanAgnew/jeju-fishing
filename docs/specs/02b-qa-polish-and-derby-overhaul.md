# 02b. Playtest QA Polish, Casting Derby Overhaul and Cat Expressions

## Goal

Fix what playtesting turned up. You always know whose fish you're cooking, better rods feel better in your hands, today's favorite fish is always out
there, crab pots pay for themselves, the truck starts its night with one good bake, and the derby becomes a contest instead of a twitch test.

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

## Part 5: Crab and shrimp pots

- **Every pot costs a flat $150:** the first, second and third. Three pots are $450 in all, down from $830. Pots already owned stay owned, with no refund.
- **Every pot holds the same kind of haul.** What it holds depends only on the ground it sat on, no longer on which pot it is. The second and third pots still sit deeper and pull harder.
- **A Perfect spot pays about $50.** So three Perfect placements pay for a pot, whether that's one pot over three days or three pots in one.

| Ground | What a pot holds, one row picked at random | Worth | With the clean-haul bonus |
| --- | --- | --- | --- |
| Low | 1 crab · 1 crab, 1 shrimp · 5 shrimp · 1 crab, 2 shrimp | $12-18 | Up to $20 |
| Good | 2 crab, 1 shrimp · 2 crab, 3 shrimp · 1 lobster, 1 shrimp · 1 crab, 6 shrimp | $27-33 | Up to $37 |
| Perfect | 1 lobster, 1 crab, 2 shrimp · 1 lobster, 1 crab, 3 shrimp · 1 lobster, 6 shrimp · 3 crab, 4 shrimp · 2 crab, 7 shrimp | $45-49 | Up to $55 |

- The clean-haul bonus stays at up to 12%, and loot prices don't change. A snapped rope still loses the pot's haul and never the pot.
- The Harbor card says "$150 each. About three Perfect spots pay one back."

## Part 6: The Batch Bake

One bake at the start of the truck's night replaces baking a roll for each order. It's quick and hands-on, takes about 25 seconds, and comes before any Po'Boy or smoothie. Guests wait at the
closed window, cheerful, for as long as you like.

1. **Knead and shape:** four folds. A marker glides back and forth across the dough, and you press as it crosses the middle. The dough squashes, puffs, then rounds into loaves.
2. **Score:** three loaves. A blade glides along each one, and you press on the dotted line to slash it.
3. **Butter and bake:** hold to brush until the tops shine, which can't go wrong. Slide the tray in and watch the loaves color. Pull it out in the **golden-brown** band.

- One button throughout: Space or a click. Each step starts on your press, and the markers keep gliding until you press again.
- Each press is Perfect (2 points), Good (1) or Rough (0). Each step scores the average of its presses, so a bake scores 0 to 6.

| Batch | Score | Fresh-bread tip on every paid Po'Boy tonight |
| --- | --- | --- |
| Golden Batch | 4.5 or more | $8 |
| Warm Batch | 2.5 or more | $5 |
| Homemade Batch | Anything less | $2 |

- **You can't fail.** Every batch gives enough rolls for the whole night. A tray left in comes out by itself, dark but fine, as Rough.
- **The tip is flat:** it comes after every multiplier, like the smoothie's, and has its own line on the Night Receipt. An unpaid plate earns none.
- **Better bread shows:** a Golden Batch is glossy and steaming on the counter and in every Po'Boy, and guests mention it in their reviews.
- **Tickets lose the crust.** Guests now ask for a filling, a sauce and a garnish. The roll's 40% of accuracy is always earned, so a plate pays what it paid before with the right crust.
- **An empty night** with no guests skips the bake, as it skips service today.
- **Quick bake:** from the second truck night, a button skips to a Homemade Batch.
- The oven door, crust bands and burnt rolls go away. This replaces step 4 of spec 01, and that spec's "Crust" rows no longer apply.

## Rules and numbers

| Where | What |
| --- | --- |
| `src/config/guestNames.ts` | The 32 names |
| `src/config/upgradeData.ts` | `steerSpeed` and `fightSpeed` for each rod |
| `src/config/gameConfig.ts` | `DAY_LENGTHS`. `DAY_LENGTH_SECONDS` stays as the shortest day, since `weather.test.ts` and `rivalBoat.test.ts` use it. Both also get the longer days |
| `src/config/fishData.ts` | Fish in each band, return times, 2 extra favorites, at least 3 |
| `src/config/derbyData.ts` | 3 rings x 3 casts, rivals, a 4.2 s fill |
| `src/config/catCosmeticsData.ts` | The 5 expressions |
| `src/config/trapData.ts` | `TRAP_COSTS` of 150, 150, 150, and the haul table |
| `src/config/truckData.ts` | The three steps, their windows, batch scores and tips. `OVEN`, `CRUSTS` and what depends on them go |

- **Power curve:** the bar fills evenly, and the cast's power is `fill ^ 2.5`. Reach at a given power doesn't change.
- **Purses:** the best possible score falls from 1,950 to 1,800, so Bronze, Silver and Gold move to 450 / 900 / 1,400. They still pay $75 / $160 / $300.
- **Derby rivals:** median scores of about 550 (Kwame), 850 (Layla) and 1,150 (Kenji), set by how far each one's aim strays.
- **Bake timing:** folds and cuts are Perfect within 0.08 s of the mark and Good within 0.18 s. A marker takes 1.1 s to cross. The crust climbs 0 to 100 in 7 s. Pulling at 62-72 is
  Perfect, 52-82 is Good, anything else Rough. The tray comes out by itself at 100.
- **Not saved:** a truck night that starts over bakes again, as it refills its smoothie jug. `NightLedger` gains `breadTips`, and `bakedBefore` turns true when a truck night with a bake is
  paid out, so restarting the first night doesn't offer Quick bake.
- **Served plates** still need `doneness` and `targetDoneness`. At the truck both are `Golden`, so reviews never call a roll raw or burnt. The scene makes sure the bake comes first.
- **Save (next version):** `bakedBefore` (false for older saves), `catCosmetics.expression` (0-4, Normal for older saves). `derbyBestScore` is multiplied by 0.8 (1,400 / 1,750), and `DERBY_MAX_SCORE` in
  `GameState.ts` drops from 1,950 to 1,800.

## Where it goes

- `src/systems/TicketLink.ts` (which seat is lit), `src/systems/FishStock.ts` (what each band needs and when), `src/systems/DayClock.ts`, `src/systems/FightNeedle.ts`
  (the steering, moved out of `CatchMinigame.ts` so it can be tested), `src/systems/DerbyCast.ts` and `src/systems/DerbyRivals.ts`.
- `src/systems/BatchBake.ts` (steps, scoring, tip), `FoodTruck.ts` without its oven, and the bake drawn in `FoodTruckScene`, `src/ui/truck/` and the truck's 3D set.
- `src/systems/TrapHaul.ts` for the haul table. Text about bigger pots holding more, in `trapData.ts`, `potPlacement.ts` and `docs/BUILD-NOTES.md`, changes with it.
- `RatingSystem.ts` and the review lines in `rivalData.ts` for the fresh-bread reviews.
- `CookingScene` and `cookingOverlay.ts` for the ticket and spotlight, `CastingDerbyScene` and `derbyOverlay.ts` for the selector and board, `paintCat.ts` for the faces.
- Copy that says "best 3 casts", "cast as often as you like" or "90 seconds" changes with the rules, on the Harbor card, the derby card and in comments.

## Out of scope

Changes to the grill's pay, to cooking or craving rules, new fish, new derby purses, a separate bread shop, betting on rivals, renaming order clients, surfers, rival restaurants or spec 07's regulars.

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
- [ ] In calm air at a middle angle, the hold that lands on the near ring's center is 1.7 to 2.3 seconds, wherever it floats. The middle and far rings each take longer.
- [ ] In calm air at a middle angle, holding for under 1.1 seconds never scores at the near ring.
- [ ] Rivals follow the same limits, and a day's round gives the same rival scores whether the player takes 20 seconds or 5 minutes. Over 1,000 days their median scores are in the listed order, each within 100 of its number.
- [ ] Every rival finishes a ring no later than 1 second after the player, and the player never waits for one.
- [ ] Purses are $75, $160 and $300 at 450, 900 and 1,400, whatever the rivals score. Leaving early pays for the rings already scored, once.
- [ ] An older best of 1,750 loads as 1,400, and 1,950 as 1,560. A current save claiming 9,999 loads as 1,800.
- [ ] Practice allows 20 casts at any ring, with no rivals, no score and nothing saved.

Unit, in `tests/catExpression.test.ts`:

- [ ] There are 5 expressions, and each paints different pixels from the others on every breed, seen from the front.
- [ ] A blink, sleep and petting look the same whatever the expression, and the expression returns after.
- [ ] A save from the version before loads with its progress and cat intact, and a Normal face. A broken value becomes Normal.

Unit, in `tests/crabPots.test.ts`:

- [ ] The first, second and third pots each cost exactly $150, and there is no fourth.
- [ ] Every haul in the Perfect row is worth $45 to $55, with no clean-haul bonus and with all of it.
- [ ] Over 10,000 seeded sets of three Perfect placements with a 60% clean haul, the average is $145 to $155, and every set is between $135 and $165.
- [ ] The same holds for three pots in one day and for one pot over three days.
- [ ] Low hauls are worth $12-18 and Good ones $27-33 before the bonus, and each ground only ever gives a row from its table.
- [ ] The pots' Harbor card names the $150 price and the three Perfect spots.
- [ ] Perfect always pays more than Good, and Good more than Low, whatever is rolled.
- [ ] A save with 2 pots keeps them and its cash, and the third costs $150.

Unit, in `tests/batchBake.test.ts`:

- [ ] All Perfect scores 6, all Good 3 and all Rough 0. Exactly 4.5 is a Golden Batch and exactly 2.5 a Warm one.
- [ ] A press at 0.08 s is Perfect, at 0.18 s Good and at 0.19 s Rough, early or late. A tray pulled at 62 and 72 is Perfect, at 52 and 82 Good, at 51 and 83 Rough.
- [ ] The bake gives the same grades for the same presses at 30, 60 and 144 frames a second.
- [ ] No order, fish or smoothie can be started before the bake is done, and nothing asks for bread after it.
- [ ] The worst bake still serves a full cooler plus every shrimp order.
- [ ] Ten minutes at any step before a press changes no guest, order or score. A forgotten tray ends as Rough.
- [ ] The tip is $8, $5 or $2, added after every multiplier: a $132 plate with a $10 smoothie and a Golden Batch totals $150. An unpaid plate gets $0.
- [ ] The receipt's lines add up to what guests paid, with the bread on its own line.
- [ ] Quick bake is missing on the first truck night and there from the second. It gives a Homemade Batch. Restarting the first night doesn't show it.
- [ ] `bakedBefore` survives a save and a load, and is false for a save from the version before.
- [ ] After a Golden Batch night the reviews can mention the bread. After any other batch they never do.

Changes to existing tests: `tests/foodTruck.test.ts` loses its cases for crust bands, oven speed, the open door and burnt rolls, since the rules they check are gone. Its other cases, and the truck
case in `tests/weather.test.ts`, keep their dollar amounts and drop the oven steps: `serve()` takes the bread tip as an option, as it does the smoothie, and those cases leave it out. The
receipt case passes one and adds the bread line to its sum. The save-version checks move up as usual. The invariants don't mention any of this.

Screenshots, all taken by `scripts/verify-smoke.mjs`:

- [ ] `ticket-link.png`: the second of three guests selected, their ticket glowing, spotlight and ring on the guest, the other tickets dimmer but readable, and each ticket's three
      requests in one row.
- [ ] `favorite-fish.png`: a favorite tier shimmering beside other fish.
- [ ] `derby-rivals.png`: the player and three rivals on the pier, two bobbers in the air, and the live board.
- [ ] `derby-selector.png`: the glass power tube part full with its tick, and the angle dial.
- [ ] `cat-expressions.png`: the customizer with its five faces and Grumpy picked.
- [ ] `cat-grumpy-harbor.png`: the same cat on the Harbor.
- [ ] `pot-prices.png`: the pots' Harbor card with its $150 price.
- [ ] `truck-knead.png`, `truck-score.png` and `truck-bake.png`: each step of the bake, the last with the loaves golden and the band showing.
- [ ] `truck-service.png` now shows a Po'Boy on a Golden Batch roll. `truck-oven.png` is retired, and `truck-bake.png` takes its place in the smoke run.
- [ ] The smoke run bakes a Golden Batch by real presses, then serves a perfect Po'Boy that earns its $8.
- [ ] The smoke run checks that no ticket pill wraps or is cut off for the longest order, and that the derby selector never overlaps any of the three
      rings, at all four UI Scales. Then it plays one derby round by real holds and clicks, with 0 errors.

By hand, in 3D: the bake's three steps, the spotlight on the right guest, the rivals on the pier, and the cat's face at the Harbor, the grill and the truck.

## Choices to confirm

- The rod speeds, the shimmer on favorites, and always having one favorite in Tier 1-3.
- Wind holding still for each ring, the new purse scores, and rivals not affecting the prize.
- Equal hauls for all three pots, and no refund for pots bought at the old prices.
- Fresh-bread tips of $8 / $5 / $2, dropping the crust from truck orders, and Quick bake.
- The rivals' names, and the 16 names added to the owner's list.
