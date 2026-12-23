# 09. Polaroid Photo Mode, Trophy Wall and Boat Customizer

## Goal

Let players keep the good moments and show off what they made. A camera that works anywhere, a wall for the biggest catches, and a boat that matches
the truck.

Needs spec 03 for the wall, and spec 06 for the shared painting rules.

## Part 1: Polaroid Photo Mode

- **Open it** from the pause menu, or with **C**, in any scene. The game freezes and every bit of HUD disappears.
- **Frame the shot:** drag or arrow keys to move, wheel or `+` / `-` to zoom 1x, 2x or 3x. In 3D the camera can also swing up to 12° each way. It never
  shows the edge of the world.
- **Looks:** Plain, Warm, Faded and Moonlight. A white Polaroid border shows how the photo will come out.
- **Take it:** Space or a click. The photo slides out and develops, with "Harbor, Day 12" on the border. You can change the words, up to 40 characters.
- **Album:** a fifth Logbook tab (key `5`) with 6 photos a page. Open one to see it large, **Save as PNG** in one click, reword it or delete it.
- **Leaving** returns to the exact frame you froze. Taking photos earns nothing and uses no time.
- **When the album is full** at 60, it asks which photo to replace. Nothing is ever deleted by itself.
- **Photos that give away the ending** are hidden, with no gap or count, on any save that hasn't sailed: any taken with spec 04's box open, on the voyage, in the
  cove, or on a save that has already sailed. They come back once this save sails. If that makes more than 60, all are kept, and the next new photo asks which to
  replace.
- **If the browser won't store photos,** it says so, and Save as PNG still works.

## Part 2: Trophy Wall

One wall inside the Pier Sunset Restaurant holds a mount for each of the four Legendaries: the fish, and a brass plate with its name, weight and the day it
was caught. Each shows your **heaviest** one, and a heavier catch replaces it. A Legendary you haven't landed is a bare board with no name.

- Fish caught before this update keep their record weight. Their plate says "Before the wall" instead of a day.
- Click a mount to see it large. It is on the wall in 3D and 2D Lite, and in photos.

## Part 3: Boat hull and cabin flag

Boat Look at the Harbor gets two more tabs. The paints and decals already there, and what they cost, stay as they are.

- **Hull:** paint freehand over the current coat, with the same brushes, patterns and stamps as spec 06. Each boat keeps its own hull.
- **Flag:** paint a small flag. It flies from the cabin, or from a pole at the stern on boats without one, and moves with you to every boat.
- **Match:** pick your truck or a saved surfboard. Its four main colors move to the front of the paint shelf, and one press paints the hull and flag to match.
- Hull painting and flags are free. **Clear** goes back to the coat underneath.
- The boat looks the same at the Harbor, at sea, in the transitions and in spec 04's scenes.

## Numbers (`src/config/photoData.ts`, `src/config/boatCosmeticsData.ts`)

| Thing | Value |
| --- | --- |
| Photo size | 960 x 540 picture. The PNG adds the border: 1040 x 700 |
| Album | 60 photos, on this device |
| Hull picture | 96 x 24 pixels, about 6 KB in the save for each painted boat |
| Flag picture | 24 x 16 pixels, about 1 KB |

- **Save (next version):** `legendRecords` (species to weight and day), `boatArt` (boat level to picture) and `flag`. A damaged picture is dropped
  and touches nothing else.
- **Photos aren't in the save.** They're too big for it. They live in the browser's IndexedDB, and stay when a new game starts.

## Where it goes

- `src/systems/PhotoFrame.ts` (framing, limits, file names), `src/state/PhotoStore.ts` (the only file that touches `indexedDB`), `src/ui/photo/`
  (viewfinder, developing, album page), `src/systems/LegendWall.ts`, and the new tabs in `BoatCustomizeScene`.
- The photo combines the 3D canvas and the Phaser canvas in the same frame they're drawn. HTML never appears in it. HUD drawn in Phaser is tagged, so Photo Mode can
  hide it.
- A new lint rule, with a case in `tests/pitfalls.test.ts`: `indexedDB` only in `PhotoStore.ts`.

## Out of scope

Uploading or posting photos, video, selfies with poses, photo missions, mounting ordinary fish, painting other people's boats.

## Acceptance tests

Unit, in `tests/photoMode.test.ts`:

- [ ] Every scene in `main.ts` allows Photo Mode, except a short named list (Boot). A new scene can't be forgotten.
- [ ] Framing never leaves the world at 1x, 2x or 3x, and the 3D swing stops at 12°.
- [ ] Opening, taking a photo and leaving during a fight, a flip and a festival changes no timer, position, money or save field.
- [ ] The 61st photo asks which to replace. Cancelling keeps all 60.
- [ ] With storage refused, taking a photo and saving it as a PNG still work, and one clear message shows.
- [ ] A caption is cut at 40 characters, and shown as plain text even if it contains HTML.
- [ ] The file name is `jeju-day-12.png`, and a second one that day is `jeju-day-12-2.png`.
- [ ] A new game leaves the album as it was, except that photos taken with the box open, on the voyage, in the cove, or on a sailed save are hidden and uncounted
      until this save sails (one case for each).
- [ ] 60 visible and 5 hidden photos become 65 after sailing, with none lost, and the next photo asks which to replace.

Unit, in `tests/legendWall.test.ts`:

- [ ] A heavier catch replaces the mount and its day. A lighter or equal one doesn't.
- [ ] A save from the version before with a 210 kg record shows 210 kg and "Before the wall".
- [ ] A Legendary that was never landed shows no name or hint.

Unit, in `tests/boatPaint.test.ts`:

- [ ] Each of the six boats keeps its own hull through save and load, and the flag follows to every boat.
- [ ] The Harbor, the sea, the transitions, the customizer and spec 04's voyage all draw the same hull and flag, in 3D and Lite.
- [ ] Paints and decals already bought are still owned and still show under a cleared hull.
- [ ] Match picks the same four colors every time for the same truck or board, and works with a weathered truck.
- [ ] Paint never lands on windows, rails or the waterline.
- [ ] A damaged hull or flag picture falls back to the coat, with money, day and gear intact.
- [ ] Six hulls and a flag add at most 40 KB to the save.

Lint, with a case in `tests/pitfalls.test.ts`:

- [ ] `indexedDB` outside `PhotoStore.ts` is rejected, with a root cause and a fix.

Screenshots:

- [ ] `photo-viewfinder.png`: the Harbor framed at 2x, with no HUD.
- [ ] `photo-album.png`: a Logbook page of Polaroids with their captions.
- [ ] `trophy-wall.png`: two mounts with name, weight and day, and two bare boards.
- [ ] `boat-hull-flag.png`: a boat matched to the painted truck, with its flag flying.
- [ ] The smoke run takes a photo in the Harbor and at the grill, downloads one, and checks that the PNG is 1040 x 700, not blank, and holds no HUD.

By hand, in 3D: take a photo at the Harbor, at sea and at each location. The 3D set and the sprites must both be in it.

## Choices to confirm

The four looks, the 60-photo limit, photos staying on one device, and free hull painting beside the $100 paints that already exist.
