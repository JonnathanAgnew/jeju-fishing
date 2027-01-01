# 13: HD-2D People (v1.0.3)

The owner's request of 1 January 2027. Every person in the game is drawn in the detail of the Harbor cat and the fish. Nothing here
changes a rule of play, a price or the save format.

## Part 1: Your Fisher

- Twice the pixels of the old sprite: eyes and brows with a mood, hair in layers with highlights, folds, seams and straps on the
  clothes, a soft rim light and dark outlines tinted by the color they surround. No outline is pure black.
- Every body, skin tone, hairstyle, hair color, outfit and cloth color of Your Fisher is still there and can be told apart.
- The same look fishes, rows, walks, sits, casts in the derby, sweeps the beach, plays volleyball, dives and cuts the ribbon. The
  opening scene's office suit is drawn the same way.

## Part 2: Everyone else

- The six regulars have their own faces, hats, jackets and things to carry, on the sprite and on the portrait.
- The guests of all three kitchens, the derby rivals, the beach, both volleyball teams, the festival crowds, the stall sellers, the
  rival cooks and the anglers on the title's lake are all different people: within a group no two share body, hair, hat, top and skin.
- A festival crowd never puts someone beside their double.

## Part 3: Both renderers

- People are sharp and whole in the 3D sets and in 2D Lite, with or without WebGL: nobody is cut off by their frame, and a cropped
  sprite (the sushi bar's guests behind the counter) shows the right part.

## Acceptance tests

`tests/people.test.ts` and `tests/hires.test.ts`. The looks themselves are checked by eye: `fisher-footer.png`, `regular-visit.png` and the other
screenshots of `npm run verify` and `npm run verify:parity`.

## Choices to confirm

- Names, personalities and favorites of the regulars are unchanged; only their looks are new.
- Distant crowds have one and a half times the old pixels instead of two, so they sit behind the guests.
