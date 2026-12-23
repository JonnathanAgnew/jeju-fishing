# 06. Storyline Cutscenes and Food Truck Paint Studio

## Goal

Give the climb a story, told in pictures. Someone quits their job on a beach, finds a stick with a string on it, and ends up with a
restaurant. The truck in the middle of that story should be yours, painted by hand, and still parked outside at the end.

Needs specs 01 and 03 for the truck and the restaurant, and spec 04 for the box.

## Part 1: The three scenes

All are HD-2D, wordless apart from what's written on props, and skippable. Times are in seconds.

**Intro (14 s).** New Game plays it before Character Customization. A Miami-style beach at sunset: palms, a pastel lifeguard tower, a long pier.

| Time | What happens |
| --- | --- |
| 0-3 | Someone in a corporate suit walks out onto the sand with a briefcase and a sheet of paper |
| 3-5.5 | Close-up of the paper: a resignation letter |
| 5.5-8 | They open their hand. The wind carries the letter across the sun and into the sea |
| 8-9.5 | They set the briefcase down and walk on without it |
| 9.5-11.5 | A stick with a string tied to it lies on the sand. A rusted tackle box sits near the edge of the frame |
| 11.5-14 | They pick up the stick and walk toward the water. Straight cut to Character Customization |

- **The figure** is backlit and seen from behind or the side, with the face and hair in shadow, because the player hasn't chosen a look yet.
- **The stick** is the Lv.1 rod, Stick & String, drawn with the same art the player fishes with on Day 1.
- **The box** is the shut box from spec 04, with the same art. It gets no glow, sound, camera move, caption or tooltip, and nobody touches it.

**The truck (13 s).** Buying the Food Truck plays it.

| Time | What happens |
| --- | --- |
| 0-3 | Evening in the boathouse. The player's own fisher scrolls a phone, past "Slightly haunted kayak" and "Free seagull, must catch" |
| 3-7 | The thumb stops on "Used Coastal Food Truck — Needs Love", with a photo and the price |
| 7-9 | A tap on Buy, and a Sold stamp |
| 9-13 | The truck coughs its way up to the pier, paint peeling, and its hatch drops open by itself |

- **The marketplace is made up:** "Tidepool Marketplace", with its own look. No real company's name, logo, colors or layout.
- **The price is the real one.** The listing reads the truck's price from config, so a price change can't leave it wrong.

**The ribbon (12 s).** Buying the Pier Sunset Restaurant plays it, at golden hour.

| Time | What happens |
| --- | --- |
| 0-3 | A red ribbon across the restaurant's door. The fisher walks up with oversized scissors, the cat behind |
| 3-5 | The four rival chefs wait at the side, one still in an apron |
| 5-7 | Snip. The ribbon falls and the chefs clap |
| 7-9 | The lamps inside come on, one after another |
| 9-12 | The view drifts to the painted truck and the old camping grill parked outside, and rests there |

### Rules for scenes

- **Skipping:** a Skip button is there from the start. A click on it, Space, Enter or Esc skips at once. Input in the first 0.5 s is ignored, so the
  press that started the scene can't also end it.
- **Skipping loses nothing.** The purchase is paid for and saved before its scene starts. Watching, skipping and closing the game all end with
  the same money and the same upgrade.
- **Afterwards:** the intro leads to Character Customization, the truck to the paint studio, the ribbon back to the Harbor.
- **Closing the game during the intro or Character Customization:** Continue opens Character Customization, not Day 1 with a stranger.
- **Each plays by itself once a run.** Older saves that already own a location aren't interrupted. Its scene is waiting in the replay list.
- **Sound:** the intro has waves, wind and gulls only. The truck and ribbon scenes use the Harbor track from spec 05.

### Replay Cutscenes

- A **Replay Cutscenes** button in the pause menu opens a list with a small picture of each unlocked scene. The Logbook's Records tab links to the same list.
- The intro is unlocked for every save. The others unlock with their location.
- Locked scenes aren't listed, and there's no "???" or count. Spec 04's scenes are never listed, even after sailing.
- A replay runs on top of the paused game and returns to exactly where it was. It changes and saves nothing.
- The ribbon scene always shows the truck as it's painted today.

## Part 2: Food Truck Paint & Decal Studio

The truck arrives with rust, faded paint and peeling edges. The studio opens after its scene, and from then on from the truck's Harbor card, as
often as you like. It is free, has no timer, pays nothing and never judges.

- **Same feel as the Surfboard Shop:** the same paints, brushes, spray, opacity steps, patterns, stamps, undo depth and controls.
- **Sanding** is the one new tool. It clears rust and peeling under the brush. **Restore all** does the whole truck in one press.
- **Paint goes on anywhere.** Over rust it keeps a chipped texture until that spot is sanded, so a scruffy truck is a fair choice.
- **New truck decals:** shrimp, wave, tangerine, anchor and palm, beside the four surfboard stamps.
- **What you paint:** the whole service side, cab included. Glass, tires, lights and the open hatch stay clean. The other side is never shown.
- **Save look** keeps it. **Leave** asks first if there are changes. A truck nobody painted stays weathered, and works just as well.

**Where your paint shows:** the Harbor card, the evening drive, the truck at night, the ribbon scene, and outside the restaurant.

## Part 3: The tribute outside Location 3

Your truck, with your paint and decals, is parked on the boardwalk beside the restaurant. Next to it stands the **Lv.1 Portable Camping
Grill**, clean and unlit, whatever grill you own now. Both are there in 3D and 2D Lite:

- in the ribbon scene
- when the evening transition arrives at the restaurant
- through the side window while you work the counter

They are scenery. No tooltip, no bonus, and the grill at the beach isn't affected.

## Numbers (`src/config/storyData.ts`, `src/config/truckStudioData.ts`)

| Thing | Value |
| --- | --- |
| Scene lengths | Intro 14 s, truck 13 s, ribbon 12 s |
| Input ignored at the start | 0.5 s |
| Truck picture | 128 x 64 pixels in RGB565, about 22 KB in the save |
| Rust and peeling | One bit a pixel, about 1.4 KB |
| Chipped texture | 35% of the pixels in an unsanded spot show rust through the paint |

- **Save (next version):** `scenesSeen` (ids), `truckLook: { art, wear } | null`, and `resumeAt` gains `'newFisher'`. Null means weathered, as bought. A
  damaged or wrong-sized picture loads as null and touches nothing else.

## Where it goes

- `src/systems/Cutscene.ts`: turns a scene's beat list and the clock into what's on stage. No drawing, so 3D and Lite can't drift apart.
- `src/systems/TruckLook.ts`: sanding, packing and checking the picture.
- `src/scenes/CutsceneScene.ts` plays any of the three. `src/scenes/TruckStudioScene.ts` is the studio.
- `src/ui/story/` for 2D art, `src/ui/dom/replayList.ts` for the list, and lazily loaded 3D sets in `src/render3d/`.
- The painting rules move out of `src/ui/surf/workBoard.ts` into `src/ui/paint/`, and both studios use them. Don't copy them.
- Files, ids and debug names call the box a prop number, never what it is. Players can read the bundle.

## Out of scope

Dialogue, voices, choices in scenes, painting the truck's other side, typed lettering, decals that cost money, more scenes than these three.

## Acceptance tests

Unit, in `tests/cutscenes.test.ts`:

- [ ] Each scene lasts 12 to 15 s, and its beats follow each other with no gap or overlap.
- [ ] Stepped at 16 ms and at 50 ms, each scene passes through the same beats and ends at the same time (within one step).
- [ ] Input at 0.4 s does nothing. At 0.6 s it skips.
- [ ] Watching, skipping and reloading halfway through each purchase scene give the same money, upgrades and day.
- [ ] The listing's title is exactly `Used Coastal Food Truck — Needs Love`, and changing the truck's price in config changes the price it shows.
- [ ] Every prop in every beat has both a 2D and a 3D version.
- [ ] The intro's stick uses the Lv.1 rod's art.
- [ ] No caption, label, id, alt text or replay entry contains a word on the secret list in `tests/secretWords.ts`, and the box has no label at all.
- [ ] A new save lists only the intro. One that owns the truck lists two, both locations three. One that has sailed still lists three.
- [ ] Replaying each scene leaves the JSON of the save unchanged.
- [ ] Each scene plays by itself once a run. A save from the version before that owns both locations starts none.
- [ ] Closing the game in the intro and continuing opens Character Customization.

Unit, in `tests/truckStudio.test.ts`:

- [ ] A new truck is weathered. Restore all clears every worn pixel and changes no paint.
- [ ] Sanding clears wear only under the brush, and undo brings it back.
- [ ] Paint never lands on glass, tires, lights or the hatch.
- [ ] A painted truck survives a save and load with the same picture and wear, and takes at most 24 KB of the save.
- [ ] A missing, cut-off or wrong-sized picture loads as the weathered truck, with money, day and gear intact.
- [ ] Opening, painting, saving and leaving change no money, day or side-game turn.
- [ ] The Harbor card, the evening drive, the truck at night and the ribbon scene all draw the saved picture, in 3D and Lite.
- [ ] The same strokes on a surfboard give the same board as before the painting rules moved.
- [ ] A save from the version before loads with its progress intact and a weathered truck.

Unit, in `tests/tribute.test.ts`:

- [ ] The restaurant's 3D and 2D Lite sets both hold the truck and a Lv.1 grill, at every grill level the player can own.
- [ ] Repainting the truck changes the one outside the restaurant, in both.
- [ ] Neither changes a plate's pay, the grill level or its slots.

Screenshots, from smoke runs that start a new game, buy the truck and buy the restaurant:

- [ ] `story-letter.png`: the close-up, with the letter readable at a glance.
- [ ] `story-stick.png`: the stick and string on the sand, the briefcase left behind, and the box looking like ordinary beach clutter.
- [ ] `story-listing.png`: the listing, its photo and the exact price.
- [ ] `truck-studio-before.png`: the weathered truck with every tool in view.
- [ ] `truck-studio-after.png`: the same truck sanded, repainted and wearing two decals.
- [ ] `story-ribbon.png`: the ribbon mid-fall, with that same painted truck and the camping grill outside.
- [ ] `sushi-tribute.png`: the counter at work, with the truck and the grill through the side window.
- [ ] `replay-list.png`: the list in the pause menu with all three scenes.
- [ ] The smoke run sands, paints, places a decal and saves by real drags and clicks, skips one scene, watches one to its end, and still
      reports 0 errors.

By hand, in 3D: watch all three scenes and stand at the counter. Everything on stage in Lite is there in 3D, in the same place.

## Choices to confirm

- The letter's words. The default is short and names nobody: "I resign, effective sunset."
- How the box gets from that beach to the Jeju dock. The default is that the game never says.
- The studio being free, the five new decals, and the made-up marketplace's name and jokes.
- Rival chefs at the ribbon cutting, and the unpainted truck staying weathered there.
