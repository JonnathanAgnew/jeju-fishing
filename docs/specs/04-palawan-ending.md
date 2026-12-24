# 04. Secret Endgame: Palawan Retirement Cove

## Goal

A quiet ending for someone who has done everything. A weathered tackle box has been by the dock since Day 1. When there's nothing
left to prove, it opens. This is the heart of the game, so it gets time, silence and care rather than rewards.

Needs specs 01 and 03.

## How it plays

1. **From Day 1** an old tackle box sits by the dock at the Harbor. It looks like scenery. Clicking it gives one short line and a small
   rattle: "Rusted shut. Something slides around inside." It has no glow, no badge and no tooltip.
   Spec 06 also leaves it in plain sight in the opening scene.
2. **When the last condition is met**, the next visit to the Harbor finds the latch hanging open. Nothing announces it.
3. **Opening it** dims the Harbor and stops the music. Two things lie on faded cloth, and each can be picked up:
   - a **necklace**
   - a **Polaroid**, showing the cove with the sun low between the palms. Turn it over to find handwriting on the back, exactly:

     > Let’s Retire here together… 20 Feb 2020

4. **"Set sail"** or **"Not yet"**. Not yet closes the lid, and it can be opened again any day.
5. **The voyage:** a slow, wordless crossing from Jeju to Palawan, from dusk through stars to dawn. Your own boat, fisher and cat are
   aboard. The necklace hangs in the cabin window.
6. **The cove:** limestone cliffs, a green lagoon, a hammock and a small house with a light on. You can walk, sit, fish with no timer or
   fight, and pet the cat. The Polaroid is pinned by the door, and the view from there matches it.
7. **Afterwards** the credits roll over the cove. Then you choose: stay, or sail home and keep playing. The cove can be revisited from the
   tackle box.

## Rules

- **Opens when all are true:** all three locations owned, Boat and Rod at Lv.6, all four rivals passed, and a rating of 4.5 or more on
  the day it's checked. Once open, it stays open.
- **It stays secret until the player has sailed.** Before that, the Journal, Harbor, pause menu, title, reviews and patch notes never mention it, and there's no "???" entry.
- **It gives nothing:** seeing the ending adds no money, medals, bonuses or stats. It costs nothing, and no day passes. What life is like
  afterwards, including more frequent Legendaries, belongs to spec 10.
- **It can't be spoiled by accident or lost.** Skipping needs a two-second hold. Quitting partway puts you back at the open box.
- **The inscription is fixed.** Keep the exact words, curly apostrophe, capital R, ellipsis and date. It is never reworded or translated.
- **Save (next version):** `oldBox: 'shut' | 'open' | 'sailed'`, and `resumeAt` gains `'shore'`. The names are plain because players can read their save.

## Where it goes

- `src/systems/TackleBox.ts` (the conditions and states), `src/config/endingData.ts` (inscription, lines, timings),
  `src/scenes/VoyageScene.ts`, `src/scenes/CoveScene.ts`, `src/ui/ending/` (box, necklace, Polaroid and cove art), 3D sets in
  `src/render3d/`. The Harbor draws the box in 2D and 3D.
- Load the art and scenes only when the box opens, in a chunk with a neutral name, so nobody finds it by browsing the files.

## Out of scope

New Game Plus, achievements, a different ending, naming or explaining who the Polaroid is from. The game doesn't say.

## Acceptance tests

Unit, in `tests/tackleBox.test.ts`:

- [ ] The inscription is exactly `Let’s Retire here together… 20 Feb 2020`, compared character by character.
- [ ] The box is shut on Day 1, and stays shut when any single condition is missing (one case for each).
- [ ] It opens when all are met, and stays open after the rating drops to 1.
- [ ] Opening, sailing, returning and sailing again change neither money, day, rating, journal nor gear.
- [ ] No text in the Journal, reviews, pier unlocks or shop data contains a word on the secret list in `tests/secretWords.ts`: "Palawan",
      "tackle", "retirement", "20 Feb 2020" and "retire" as a whole word, in any case. ("Retired" is fine: spec 07 has a retired captain.) Later specs test against the same list.
- [ ] A save from the version before loads with its progress intact and the box shut. One that already meets every condition finds it open.
- [ ] The JSON of a new save, and of one with the box open, contains none of those words either.
- [ ] Quitting during the voyage and continuing returns to the Harbor with the box open.

Screenshots, from a smoke run with a finished save:

- [ ] `tackle-box-day1.png`: the shut box on a Day 1 Harbor, looking like ordinary scenery.
- [ ] `tackle-box-open.png`: the necklace and the Polaroid, picture side up, on the cloth.
- [ ] `tackle-box-back.png`: the back of the Polaroid, with the whole inscription readable.
- [ ] `palawan-voyage.png`: the player's own boat, fisher and cat under the stars.
- [ ] `palawan-cove.png`: the lagoon, the house and the Polaroid by the door.
- [ ] The smoke run opens the box, sails, sails home and heads out for the next day with 0 errors.

The owner looks at all the screenshots before this merges. A passing verifier isn't enough for this one.

## Decided by the owner

- The Polaroid shows the cove's most beautiful view, and its message is on the back.
- The necklace is a cute heart for now.

## Choices to confirm

- The credits text, and the conditions for opening the box.
- This repository is public, so anyone reading it can find this file and the ending.
