# Jeju Fishing — CLAUDE.md

## Project Overview
**Jeju Fishing** is a 2D pixel-art **day/night fishing and restaurant cooking** web game inspired by the 16/32-bit visual style and progression loop of *Dave the Diver*.

### Core Loop (Day → Cooler → Night → Upgrade)
1. **Morning Briefing & Day Cycle — Fishing (90-second timer):**
   - Before casting, show **Tonight's 2 Cravings** (2.0× sell bonus, weighted to roll Tier 1–3 fish more often than Tier 4–5 so lower/mid fish stay competitive).
   - Fish from your boat (starts as an Old Kayak with a Yeti-style **10-slot cooler**).
   - Drop your hook vertically through 5 ocean depth tiers (**all 5 tiers unlocked from Day 1**): Tier 1 at the surface → Tier 3 mid-depth → Tier 5 at the bottom.
   - **Hook Steering:** While sinking, the player can gently steer the hook left/right (`A`/`D` or mouse) to weave past unwanted fish and aim for specific silhouettes.
   - **Skill-Based Catching Minigame (Ramping Chaos):**
     - Keep the player-controlled needle inside the moving green zone while reeling up.
     - All fish start manageable, but higher-tier fish progressively ramp up in speed, erratic movement, and **violent bar shaking** as they get closer to the surface.
     - Leaving the green zone drains the line-tension buffer; if it empties, the line snaps and the fish escapes.
     - Even with a **Level 5 rod**, Tier 5 fish remain a genuine skill test (player skill > gear).
   - **End-of-Day Cooler Selection:** Players can catch more fish than their cooler holds during the 90s. At day's end, if total slots exceed capacity, they choose which fish to keep and which to release (with Tonight's Cravings highlighted).

2. **Night Cycle — Location 1: Beach Grill (No Customer Timers):**
   - Cook the fish from your cooler on a **3-slot beach grill** to serve up to 3 customers at once. **Do NOT add customer patience/countdown timers**—gameplay is about cooking precision, not panic.
   - **Open/Close Grill Lid Mechanic:**
     - **Closed Lid:** Rapidly raises grill temperature and cooks fish faster, but **hides the fish's exact cook bars** (player reads the outside thermometer gauge + smoke/sizzle visual cues).
     - **Open Lid:** Lowers grill temperature and reveals exact cook progress on all 3 slots.
   - **5 Cook Tiers:** `1. Raw` (undercooked fail) → `2. Light Sear` → `3. Medium` → `4. Well-Blackened` → `5. Burnt` (overcooked fail).
   - **5 Seasonings:** Plain, Salt & Pepper, Old Bay Spice, Garlic & Herb, Jeju Chili Rub.
   - **5 Toppings:** None, Soy Sauce, Mayo, Tartar Sauce, Citrus Ponzu.
   - Each customer orders a specific fish (from what's in your cooler), a target doneness (`Light Sear`, `Medium`, or `Well-Blackened`), a seasoning, and a topping.
   - Payout scales with fish base price × Craving bonus (2.0×) × order accuracy (doneness + seasoning + topping). Accuracy also drives **Customer Satisfaction**.

3. **Night Summary & Upgrade Shop:**
   - Display nightly earnings, 1–2 short funny Yelp/Google-style customer reviews, updated star rating, and a local leaderboard comparing your spot against 4 rival restaurants.
   - Spend earnings to upgrade:
     - **Boat & Cooler** (starts: Old Kayak, 10 slots → larger boats/coolers).
     - **Fishing Rod (Lv. 1–5)** (faster drop & reel speed, slightly calmer tempo/shake, stronger line-tension buffer).
   - Display **Location 2 (Food Truck — Fish Po'Boys)** and **Location 3 (Pier Sunset Restaurant — Sushi)** in the shop as locked "Coming Soon" previews for the Option A demo.
   - Persist progress in `localStorage`.

---

## Economy & Balance (Keep Tunable in `src/config/`)
- **Cooler Slot Size = Fish Tier** (`Lv.1 = 1 slot` ... `Lv.5 = 5 slots`).
- **Non-Linear Base Sell Prices (Lv.5 = 20× Lv.1):**
  - **Tier 1** (Jeju Mackerel — Surface): 1 slot, `$10` ($10/slot)
  - **Tier 2** (Red Tilefish — Shallows): 2 slots, `$30` ($15/slot)
  - **Tier 3** (Black Rockfish — Mid-Water): 3 slots, `$75` ($25/slot)
  - **Tier 4** (Giant Hairtail — Deep Reef): 4 slots, `$140` ($35/slot)
  - **Tier 5** (Jeju Bluefin Tuna — Abyss): 5 slots, `$200` ($40/slot)
- **Tonight's Cravings:** 2 distinct fish tiers per day, `2.0×` payout bonus, weighted heavily toward Tiers 1–3.

---

## MVP Scope (Option A) vs. Later Phases
**Build Now (Demo MVP):**
- Full Day (90s fishing + steering + ramping chaos catch minigame + cooler keep/release) → Night (Location 1 Beach Grill with lid heat, 3 slots, 5 seasonings, 5 toppings, 5 cook tiers, no timers) → Summary (reviews + star rating + rival leaderboard) → Upgrade Shop (Boat/Cooler + Rod, plus Locations 2 & 3 stubbed).

**Parked for Later Updates (Do NOT build yet):**
- Location 2 (Food Truck / Po'Boys + Shrimp) & Location 3 (Pier Sunset Restaurant / Sushi).
- Day-cycle fishing rivals.

---

## Tech Stack & Visual Rules
- **Engine:** Phaser 3 (Arcade Physics), **TypeScript**, **Vite**.
- **Art Pipeline:** Aseprite (`.aseprite` → `.png` + `.json` loaded via `this.load.aseprite`) and LDtk (`.ldtk` → `.png`/`.json`).
- **Visual Style:** 16/32-bit pixel art, layered parallax ocean depth (turquoise shallows → deep indigo abyss), sunlit god rays by day, warm beach-grill glow at night.
- **Resolution & Crisp Pixels:** `480x270` internal canvas, `16x16` tile grid, `pixelArt: true`, `antialias: false`, `roundPixels: true`, `image-rendering: pixelated`.
- **Placeholders:** Generate clean pixel-art placeholder textures in `BootScene` whenever art files are missing so the entire game runs out of the box.

---

## Project Structure & Conventions
```text
jeju-fishing/
├── assets/
│   ├── aseprite/
│   └── ldtk/
├── public/assets/
│   ├── sprites/
│   ├── levels/
│   └── audio/
└── src/
    ├── main.ts
    ├── state/       # GameState + SaveSystem (localStorage)
    ├── config/      # fishData.ts, upgradeData.ts, cookingData.ts, rivalData.ts
    ├── scenes/      # BootScene, TitleScene, FishingScene, CoolerSelectScene,
    │                # CookingScene, NightSummaryScene, UpgradeShopScene
    └── systems/     # CatchMinigame, GrillMinigame, RatingSystem


Use delta for all timers, movement, heat, and minigame physics.
After every change, run npx tsc --noEmit and npm run build to verify zero errors.