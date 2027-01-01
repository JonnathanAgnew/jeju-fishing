# 09c. Interactive Harbor Cat Companion

## Goal

Your cat stops being scenery. Feed him, drive him wild with a laser dot, rub his belly. The better friends you are, the luckier you get. Skip it all
and he still loves you.

Needs spec 02b for expressions and fish stock, and spec 03 for the restaurant.

## Part 1: Treats and fish

- **Treats** cost **$3** at the Harbor, from a small jar on the dock. You can carry 9.
- **Fresh fish:** a small bowl sits beside the cooler while you pack. Drop in any Tier 1 fish you caught, and he eats it on the spot. A Tier 1 fish still in the
  cooler after you closed up early can be tossed to him at the Harbor. Fish already promised to tonight's guests are never offered.
- **Eating:** his eyes go **Big**, he crunches, then he's **Happy** for 4 seconds with hearts and a purr. After that, the face you picked comes back.
- **Beside your station** at night he takes a treat from your jar too, with the same button.
- **One meal a day.** After that he's full, sniffs politely, and nothing is used up.

## Part 2: Play

**Laser pointer.** Free from the start. Press **V** or the laser button, at the Harbor and beside your station at the grill, the truck and the restaurant.

- The red dot follows your pointer or stick along **his strip**: the open dock at the Harbor, a ledge beside your station at night. It never shows on a card, a button or
  food, and there it changes no clicks.
- **He chases.** He runs up to speed, skids when the dot doubles back, crouches and wiggles when it slows, then **pounces**. Land on the dot and he sits up, proud.
- Three pounces count as today's play, whether or not he catches it. You can keep going for fun.
- **At night the laser never pauses the kitchen.** Heat keeps moving, and every control works as before.

**Yarn ball.** $15 once, at the Harbor. Spec 14 turned it into a game of fetch: throw it, and he brings it back. The first one he brings back counts as today's play.

**Petting** keeps today's hearts, purrs and squint, for him and for the black cat on sunset days. New: hold for 0.5 seconds for a **belly rub**, and he rolls over. Afterward he
either settles into a **loaf** or gets the **zoomies**, two mad dashes along his strip. All of it works beside your station too.

His four daily routines stay. Food, play and petting interrupt them, and he goes back 4 seconds after you stop. The black cat, on sunset days and every night at the grill, watches the laser and leaves the chasing to him.

## Part 3: Bond and mood

**Bond only ever goes up.** Each kind of care counts once a day:

| Care | Points |
| --- | --- |
| A treat | 2 |
| A Tier 1 fish, in place of the treat | 3 |
| Play | 2 |
| Petting or a belly rub | 1 |

| Rank | Points | What's new |
| --- | --- | --- |
| 1. Curious | 0 | |
| 2. Friendly | 8 | Trots over when you arrive at the Harbor |
| 3. Close | 25 | Brings nicer gifts |
| 4. Best friends | 50 | Leans on your leg in the morning scene |
| 5. Family | 90 | A red collar with a gold bell, on or off as you like |

**Mood is for today.** He starts every day **Content**. One kind of care makes him **Happy**, and food plus play makes him **Overjoyed**. It counts at once and lasts through the next
night. `state.day` already turns over in the Night Summary, so care
at the Harbor counts for the day ahead: that morning's gift, that day's fishing and that night's guests. There is no lower mood than Content.

## Part 4: Perks

| | Content | Happy | Overjoyed |
| --- | --- | --- | --- |
| **Lucky charm:** extra fish of your rod's lucky tier | 0 | 1 | 2 |
| **Lucky charm:** weight of each tier's rarest species, ties included | x1 | x1.15 | x1.3 |
| **Lucky charm:** a Legendary today, from Day 10 | 15% | 17% | 20% |
| **Cat Charm:** guests who stop to admire him | None | 1 in 4 | 1 in 2 |
| **Morning gift** | None | 15% | 35% |

- **Lucky tier:** the hook can sink to the floor on any rod, so this follows what a rod can comfortably land: Tier 2 at Rod Lv.1, Tier 3 at Lv.2-3, Tier 4 at Lv.4-5 and Tier 5 at Lv.6. The extra
  fish are there from the start of the day, and come back like the others.
- **Legendaries:** the charm adds 2 or 5 points to the day's chance. Golden Retirement's 30% becomes 32% or 35%.
- **Cat Charm tip:** a flat $2, plus $1 for each rank after the first, so $2 to $6. It comes after every multiplier, on paid plates only, with its own line on the Night Receipt. The
  guest smiles at him and a small paw print floats up.
- **Morning gifts** wait on the dock as the day starts. He nudges one forward and it opens by itself, so skipping the scene never loses it. The morning scene has no cat today, so he joins it in
  3D and 2D Lite. A morning with a gift runs 1.5 seconds longer, and can be skipped like any other. At Close or higher, cash gifts are doubled.

| Gift | How often | What it is |
| --- | --- | --- |
| Shiny shell | 50% | One of 8, for a little shelf at the Harbor. A repeat becomes $5 |
| Treat | 30% | One treat. With a full jar it becomes $3 |
| Cash | 20% | $5 to $10 |

- After four Overjoyed mornings in a row without a gift, the fifth always brings one.

## No punishment, ever

- He is never hungry, sad, ill or gone. Bond never drops, and nothing says you forgot him.
- Without any care, the game plays exactly as it did before this spec. No upgrade, location, trophy or ending needs him.
- Nothing here has a timer you can lose to.

## Rules and numbers (`src/config/catCareData.ts`)

- All the tables above, and his chase: top speed 95 px/s, and half a second to reach it. He crouches once the dot has stayed within 24 px of him for 0.5 s. A pounce flies
  0.35 s, and landing within 8 px is a catch.
- Everything moves on the frame's delta. Gifts and admirers come from seeded dice, so a reload never changes them.
- **Save (next version):** `catCare`: bond points, treats, yarn ball, collar on or off, today's care, the mornings since a gift, shells, and today's gift with whether it has been given. Older saves
  and new games start at 0 points with 3 free treats. Broken values are clamped.

## Where it goes

- `src/systems/CatCare.ts` (care, bond, mood, perks, gifts) and `src/systems/CatChase.ts` (dot, chase, pounce), both without Phaser.
- `src/ui/cat/` for the new poses (run, skid, crouch, pounce, belly, loaf, eat), drawn by the same painter in 2D and 3D, on every breed and expression.
- `harborArt.ts` and `UpgradeShopScene` for the dock, `CoolerSelectScene` for the bowl, the morning transition for gifts, and one shared `src/ui/dom/catOverlay.ts` for the buttons.
- **At night in 2D Lite there is no cat today,** only in the 3D grill and truck. Lite gets him in the same places, and the black cat at the grill. The restaurant needs him added in both.
- `FishStock.ts`, `rollSpecies()` and the Legendary roll take the lucky charm as a number passed in, 1 or 0 for none. `NightLedger` gains `catTips`.
- The 3D sets draw him and the dot. Hit areas and rules stay in Phaser and `systems/`.

## Out of scope

More cats, cat clothes beyond the collar, cat skills, lasers during the day's fishing, selling shells.

## Acceptance tests

Unit, in `tests/catCare.test.ts`:

- [ ] A treat costs $3, the 10th can't be bought, and nothing is charged for it.
- [ ] A Tier 1 fish in the bowl leaves the catch and gives 3 points. A Tier 2 fish and a fish promised to a guest are refused.
- [ ] A second meal on the same day uses nothing up and adds no points. The same goes for play and petting points.
- [ ] Food makes him Happy, food and play Overjoyed, and petting with play only Happy. Mood holds through the next night and a reload, then is Content again at the Harbor.
- [ ] Ranks start at exactly 0, 8, 25, 50 and 90 points, and 200 days without care never lower the bond.
- [ ] With no care at all, a seeded run of 30 days has the same fish, Legendaries, guests and pay as with this feature left out.
- [ ] Lucky charm adds exactly 0, 1 or 2 fish of the tier listed for each rod level. In Golden Retirement the chances are 30%, 32% and 35%. Over 100,000 rolls Legendaries come at 15%, 17% and 20% (within 0.5), and never before Day 10.
- [ ] Each tier's lowest-weight species, both of them in Tier 5, get 1.15 and 1.3 times their weight. The others keep theirs.
- [ ] The Cat Charm tip is $2 at Curious and $6 at Family, after every multiplier: a $132 plate totals $138 at Family. An unpaid plate gets $0. The receipt still adds up.
- [ ] Over 10,000 seeded nights, 1 in 4 paid guests admires a Happy cat and 1 in 2 an Overjoyed one, within 2 points, and none a Content one. A reload changes nobody.
- [ ] Over 10,000 seeded mornings that aren't owed a gift, they come 15% and 35% of the time, within 2 points, and never when Content. The fifth Overjoyed morning after four empty ones always has one.
- [ ] A gift is given once, even after a reload or a skipped scene. A repeat shell pays $5, and a treat with a full jar $3.
- [ ] The yarn ball costs $15 once and is still owned after a reload. The first time he brings it back counts as play, once a day.
- [ ] Cash gifts double from Close. The trot starts at Friendly, the lean at Best friends and the collar at Family, and its switch survives a reload.
- [ ] Feeding asks for hearts and one purr, from the jar, the bowl, the leftovers and the station alike.
- [ ] Eating shows Big Eyes, then Happy, then the chosen expression, for all five expressions.
- [ ] A save from the version before, kept as a fixture in `tests/fixtures/`, loads with its progress and cat intact, 0 points and 3 treats. Broken care values are clamped.

Unit, in `tests/catChase.test.ts`:

- [ ] The same dot path gives the same number of pounces and catches at 30, 60 and 144 frames a second.
- [ ] A dot that stops is pounced on within 3 seconds from anywhere on the strip. A dot that doubles back makes him skid.
- [ ] He never leaves his strip, and the dot never shows off it, on a card or on food.
- [ ] Three pounces count as play, with or without a catch.
- [ ] Switching the laser off returns him to the day's routine after 4 seconds, for all four routines.
- [ ] Ten seconds of laser at the grill changes the heat and the fish exactly as ten seconds without it.
- [ ] A belly rub always ends in a loaf or two zoomies dashes. Both happen over 100 seeded rubs, and he stays on his strip.
- [ ] The laser key does nothing else in any scene that allows the laser.
- [ ] A click still pets and purrs, for both cats. A hold of 0.5 s is a belly rub and a shorter one is not.

Screenshots, in `scripts/verify-smoke.mjs`, in 3D and 2D Lite where the smoke run covers both:

- [ ] `cat-treat.png`: Big Eyes over a treat, with hearts and the jar's count.
- [ ] `cat-laser-harbor.png`: the dot on the dock and the cat in mid-pounce.
- [ ] `cat-laser-grill.png`: the cat chasing beside the station, with the tickets clear.
- [ ] `cat-belly-rub.png`: rolled over at the Harbor.
- [ ] `cat-bowl.png`: a Tier 1 fish over the bowl on the packing screen.
- [ ] `cat-gift.png`: a shell on the dock in the morning.
- [ ] The smoke run buys a treat, feeds him, and gets three pounces with real pointer moves, with 0 errors. It also finds the cat in every 2D Lite night scene.

By hand, in 3D: the dot under the pointer at the Harbor, the grill, the truck and the restaurant, and a chase from end to end.

## Choices to confirm

- Prices, points and ranks, one meal a day, and the size of each perk.
- Feeding fish while packing or from leftovers, and not from fish that tonight's guests are waiting for.
- The yarn ball, the 8 shells, the collar, and **V** for the laser, since **L** works the grill's lid and **C** opens Photo Mode.
