# 12: UI, Menu Navigation & Ship-Readiness Overhaul (v1.0.1)

The owner's request of 31 December 2026. Nothing here changes a rule of play, a price or the save format.

## Part 1: The Harbor

- One `Customize` button opens a sheet with Your Fisher, Boat Look, Your Cat and Surfboards. None of the four stays on the bottom bar.
- `Head out for Day N` is the only large primary button on the bottom bar.
- The cooking places are clearly sized, readable buttons, beside the pier activities.

## Part 2: One footer, one set of words

- In every studio, overlay and sheet, the way out (`Back`, `Leave`, `Close`) is at the bottom left, on `Esc` and the pad's `B`. The main
  action (`Save`, `Finish`, `Confirm`) is at the bottom right. `sheetFoot()` in `src/ui/dom/sheetFoot.ts` lays it out.
- The way home reads "Back to harbor" everywhere. The logbook is the "Fish Journal" everywhere. Both are in `src/config/copy.ts`.
- Icon-only brushes, patterns, stamps and decals name themselves in a tooltip.

## Part 3: The toast lane

- Awards, trophies, unlocks, journal badges, studio notes and the kitchens' own messages share one queue and one lane (`src/ui/dom/toastLane.ts`): one at a time,
  never taking the pointer, never over a button, a card's title, an order ticket or an ingredient. Callouts that belong to a spot in the picture stay there: a fish at the
  hook, a tip over a guest, a cut on the board.

## Part 4: Controls guide and handhelds

- Every row of the guide can be read at every UI Scale, and none runs under its footer line.
- The cat's buttons at the Harbor show their keys. `C` for Photo Mode is pointed out once per device.
- The Harbor's cat buttons and the pause button are at least 44 px at 1280x720 and up, at every UI Scale (`--tap` in `glass.css`).
- `End day early`, and `Return to Title` while a day or a night is under way, ask first.

## Part 5: Words and receipts

- No glued words on the morning and evening cards or on the fisher's tabs.
- The sushi receipt keeps the space after `×`, shows its longest line whole, and counts guests nobody got to as "left unserved". Guests still never have a timer.
- The festival fireworks step of the smoke run passes every time.

## Part 6: Startup and saves

- The title screen downloads only what it needs; the other scenes arrive behind it. `chunkSizeWarningLimit` drops to match.
- Settings can export the save as a JSON file and import one. An import is checked and asked about before it replaces anything.

## Acceptance tests

- `tests/copy.test.ts`: the shared words are the only ones used for the way home and the Fish Journal; brushes, patterns and decals have names.
- `tests/toastLane.test.ts`: toasts queue, show one at a time and never take the pointer.
- `tests/saveFile.test.ts`: an exported save comes back unchanged, an older one is migrated, and a broken one changes nothing.
- `tests/receipt.test.ts`: the receipt's lines and its unserved guests.
- `scripts/verify-smoke.mjs`: toasts are measured against every button and title (`toast-lane.png`), the guide's rows against its footer
  (`controls-guide-cat.png`), and the footers' corners (`harbor-customize.png`, `fisher-footer.png`). A save goes out and back in (`pause-saves.png`).
- `scripts/smoke/startup.mjs`: the title's JavaScript, Phaser aside, stays under its budget, and a scene that is late or fails to load can be waited for or tried again.
