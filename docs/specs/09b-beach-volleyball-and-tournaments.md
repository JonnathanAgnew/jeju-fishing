# 09b. Beach Volleyball and Tournaments

## Goal

Something light and sunny to do between the fish. A quick two-on-two on warm sand, easy to pick up, and on quiet days a proper tournament with
the neighbors watching.

Needs spec 06 for its Miami-style beach, spec 07 for the regulars and the Gazette, and spec 08 for the festival dates.

## Part 1: A match

- **Where:** the beach from the opening scene. Pastel lifeguard tower, palms, a net, the sea behind. Seen from the side, in 3D and 2D Lite.
- **Teams:** you and Nico, the lifeguard, against two locals. Your cat keeps score from the top of the tower.
- **Opens** on Day 10 at the pier, after the last of the other side games. One paid match a day, and as many friendly ones as you like.

**How to play:** move, and press one button.

1. A shadow on the sand shows where the ball will land, and a ring closes on it.
2. **Move** into the shadow with A / D, the arrow keys, or by pointing.
3. **Hit** with Space or a click as the ring closes. The game picks the right shot: a dig off a serve or a spike, a set when Nico is up front, a spike when the
   ball is high at the net.
4. **Aim** a spike or a serve by holding toward the near or far court as you hit.

| Hit | Timing | What it does |
| --- | --- | --- |
| Perfect | Within 0.08 s | Goes where you aimed, and is harder to return |
| Good | Within 0.18 s | Goes near where you aimed |
| Loose | Within 0.32 s | High and slow. The rally goes on, and the locals get an easy ball |
| Miss | Later, or more than 28 px from the shadow | They win the point |

- **First to 7,** two clear, and 9 at most. About two minutes.
- **Nobody rushes you:** the next serve waits for your press. Losing costs nothing.

## Part 2: Rewards

| Match | Cash | Stars |
| --- | --- | --- |
| Lost | $10 | 0 |
| Won | $25 | 1 |
| Won by 3 or more | $35 | 2 |
| Won by 3 or more, with 5 Perfect hits | $45 | 3 |

- Stars go on the match card and your best is kept. They aren't restaurant stars and never touch your rating.
- Friendly matches show stars but pay nothing.

## Part 3: Tournaments

- **When:** on **quiet days**, from Day 15. A quiet day has no festival, derby or rival-boat race, and no festival the day after. Days already full of something else never get one.
- **How often:** the first quiet day at least 5 days after the last tournament. In practice every 5 to 10 days, starting with Day 15 itself.
- **You know ahead:** the Gazette announces it the day before, and that day a banner flies at the Harbor.
- **Eight teams, three rounds:** quarter-final, semi-final, final. Yours, and seven local pairs:

| Team | Skill |
| --- | --- |
| Captain Moon and Elder Go · Sora and Ha-neul · Udo Peanut Fish Shack | Easy |
| Bo-ra and Baek · Seongsan Sunrise Grill | Medium |
| Halla Hoe Hut · Grandma Kim Haenyeo Kitchen | Hard |

- **The draw** comes from the day, and always gets harder: Easy, then Medium, then Hard. The other matches are settled by skill and shown on the board.
- **One entry a day.** It takes the place of the day's paid match. Take a break between rounds, or even close the game, and the bracket waits until you sleep. A match cut
  short starts again at 0-0.

| Finish | Prize |
| --- | --- |
| Out in the quarter-final | $20 |
| Out in the semi-final | $50 |
| Runner-up | $100 |
| Champion | $200 and a trophy |

- **The trophy** stands on the Harbor counter with the number of titles on its plate. After the first title, champions also get a new ball design each time, up to 5.
- **Skipping is fine.** Nothing here is needed for an upgrade, a location or the ending.

## Rules and numbers (`src/config/volleyballData.ts`)

- **Skill** sets how fast locals run and how often they return a ball. Easy: 110 px/s, 72%. Medium: 130 px/s, 80%. Hard: 145 px/s, 86%. A Perfect spike takes 20 points off
  that chance.
- **Digging a spike** is where you lose points. Locals spike every ball they return. A Perfect dig holds 95% of the time, Good 85%, Loose 60%. Otherwise the ball flies off
  the court and they score. Digs off a serve, and sets, always hold, for both teams.
- **A Loose spike** adds 10 points to their chance.
- **You** run at 150 px/s. Nico runs at 140, always digs what's on his side as Good, and always sets.
- **Ball:** 1.3 s in the air for a set, 1.1 s for a serve, 0.85 s for a spike. Never less than 0.8 s, so every ball can be reached.
- Everything runs on the frame's delta, and the match's dice are seeded.
- **Save (next version):** `volleyball`: last paid day, best stars, titles, ball designs, and today's bracket.

## Where it goes

- `src/systems/Volleyball.ts` (rally, timing, scoring, locals), `src/systems/VolleyballCup.ts` (dates, draw, prizes), `src/scenes/VolleyballScene.ts`,
  `src/ui/volleyball/` (players, ball, net), `src/ui/dom/volleyballOverlay.ts` (score, bracket, card).
- An entry in `pierActivities()` and one in `PIER_UNLOCKS`. Reuse spec 06's beach set in `src/render3d/`. Don't build a second one.
- `VolleyballCup.ts` asks spec 08's `Festivals.ts`, `DERBY_EVERY` and `raceOnDay()` for the calendar. It keeps no dates of its own.

## Out of scope

Online or local two-player, choosing a partner, player stats to level up, injuries, betting.

## Acceptance tests

Unit, in `tests/volleyball.test.ts`:

- [ ] A hit at 0.08 s is Perfect, 0.18 s Good, 0.32 s Loose and 0.33 s a Miss, early or late.
- [ ] A hit from 28 px away counts, and from 29 px is a Miss.
- [ ] A match ends at 7-5, not at 7-6, and always by 9.
- [ ] Every ball can be reached from anywhere on your half, across 10,000 seeded shots, and none is in the air for less than 0.8 s.
- [ ] The same match played at 30, 60 and 144 frames a second ends with the same score.
- [ ] Over 5,000 seeded matches, a made-up player hitting Good every time beats Easy in 85-96% of them, Medium in 65-80% and Hard in 36-52%. One hitting Perfect beats Hard in at least 90%.
- [ ] Volleyball opens at the pier on Day 10 and not before, and no other pier activity opens that day.
- [ ] Waiting ten minutes before a serve changes nothing.
- [ ] Each row of the rewards table pays its cash and stars, once a day. A friendly pays $0.
- [ ] Losing changes neither rating, gear nor day.

Unit, in `tests/volleyballCup.test.ts`:

- [ ] Over 2,000 days, no tournament falls on a festival, the day before one, a derby or a rival-boat race.
- [ ] The first is on Day 15, and every gap after it is 5 to 10 days.
- [ ] The Gazette announces each one the day before, and never one that doesn't come. The Harbor banner flies on that day only.
- [ ] The three opponents are Easy, Medium and Hard in that order, no team appears twice, and the same day gives the same draw.
- [ ] Each finish pays its prize once, even after a reload. A tournament day can't also pay a normal match.
- [ ] Closing the game between rounds keeps the bracket. The next morning it is gone, and the best finish so far has been paid.
- [ ] A title raises the count on the trophy by one, and gives a new ball until all 5 are owned.
- [ ] A save from the version before loads with its progress intact and no titles.

Screenshots:

- [ ] `volleyball-rally.png`: the beach, both teams, the ball in the air with its shadow and closing ring.
- [ ] `volleyball-card.png`: the match card with stars and cash.
- [ ] `volleyball-bracket.png`: the board after a quarter-final, with all eight teams readable.
- [ ] `volleyball-trophy.png`: the trophy on the Harbor counter.
- [ ] The smoke run wins one rally by real keys and finishes a match with 0 errors.

By hand, in 3D: a full match and a tournament, with the shadow, the ring and the ball lined up.

## Choices to confirm

- Two-on-two with Nico, the timing windows, matches to 7, and the Day 10 and Day 15 starts.
- The prizes, stars staying apart from the restaurant's rating, and the ball designs.
- Rival-boat race days counting as a special event, so they never get a tournament.
