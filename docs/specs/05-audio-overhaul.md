# 05. Cozy Soundtrack and Reactive Soundscape Overhaul

## Goal

Give Jeju a sound of its own. Warm, unhurried music in each place, and a soundscape that answers what you do: the water closes over
as the hook sinks, the band leans in during a fight, the coals speak up as the grill heats.

**Settle pull request #3 first.** It is still open from v0.2 and adds recorded sound effects, volume steps and a synth fallback to the
same file. Its recordings and fallback are the right starting point. Bring them into this work on today's `AudioManager`, then close it.

## How it sounds

| Place | Music | Reacts to |
| --- | --- | --- |
| Title | Solo guitar, slow, a lake at dusk | Nothing |
| Harbor | Guitar, brushed drums, soft accordion | Quieter while a sheet or the pause menu is open |
| Fishing | Marimba and warm pads | Hook depth muffles the mix and brings in a low drone; a fight adds percussion that builds with strain |
| Beach Grill and other locations | Upright bass, brushes, Rhodes piano | Grill heat raises the coals and sizzle; a perfect streak adds a melody layer |
| Night Summary | A short resolving phrase, by tonight's stars | Star rating |
| Side games | The Harbor track, thinned out | Nothing |
| Palawan (spec 04) | One slow piano piece, heard nowhere else | Nothing |

Between tracks there are gaps of 20 to 40 seconds with only waves, wind and gulls, so nothing wears out its welcome.

## Rules and numbers (`src/config/audioData.ts`)

- **Layers:** each track is up to 4 stems of the same length, started together. Reacting means changing stem volume and filters, never
  restarting.
- **Depth filter:** low-pass from 18 kHz at the surface to 900 Hz at the Abyss floor, following the hook within 0.4 s.
- **Fight layer:** volume = line strain from 0 to 1, up over 0.5 s and down over 1.5 s.
- **Ducking:** music drops 6 dB under PERFECT, legendary and award sounds, and is back within 0.8 s.
- **Scene changes:** a 1.2 s crossfade. Two tracks are never both above half volume.
- **Settings:** separate Music, Sound and Ambience sliders from 0 to 100, defaulting to 60, 80 and 70. Old mutes become 0.
- **Size:** all audio at most 6 MB, at most 1.5 MB for any one scene, loaded after the scene is on screen.
- **Always playable:** if a file is missing or won't decode, its synth version plays, and the game never waits for audio.
- **Rights:** every file is listed in `public/assets/audio/CREDITS.md` with its source and licence. No file goes in without one.

## Where it goes

- `src/systems/MusicDirector.ts`: pure rules from game state to target volumes and filters. No Web Audio in this file.
- `src/systems/AudioManager.ts`: plays what the director asks for. Scenes report facts (`depth`, `strain`, `heat`, `streak`) and
  never pick volumes.
- Sliders go in the pause menu and the title settings, replacing the two switches, and are saved with `writePref`.

## Out of scope

Voice acting, a music player, calling any audio service while the game runs.

## Acceptance tests

Unit, in `tests/musicDirector.test.ts`:

- [ ] Depth 0 gives 18 kHz and the Abyss floor gives 900 Hz, falling steadily in between.
- [ ] Strain from 0 to 1 raises the fight layer within 0.5 s, and it is silent 1.5 s after the fight ends, at 16 ms and 50 ms steps alike.
- [ ] At every moment of a crossfade, at most one track is above half volume.
- [ ] Music under a PERFECT sound is 6 dB down, and back within 0.8 s, even when three land in a row.
- [ ] Every scene in the game maps to a track or to deliberate silence, so a new scene can't be forgotten.
- [ ] A slider at 0 is true silence. An old save of `{ sfx: true, music: false }` mutes gives Sound 0 and Music 60.

Unit, in `tests/audioFiles.test.ts`:

- [ ] Every file named in `audioData.ts` exists, and every audio file on disk is used.
- [ ] Every audio file has a source and licence in `CREDITS.md`.
- [ ] Total size is at most 6 MB, and no scene needs more than 1.5 MB.

Screenshots:

- [ ] `audio-settings.png`: the pause menu with three sliders at different values, all labels readable at Extra large UI Scale.
- [ ] The smoke run clicks once, then checks in every scene that audio is running, the expected track is playing, and its volume is above 0.
- [ ] A smoke run with every audio file blocked still reaches the Beach Grill, with the synth playing and no page errors. The blocked
      requests themselves are the only errors allowed.

The owner listens to a full day and night before this merges. No test can hear whether it's cozy.

## Choices to confirm

The instruments, the slider defaults, and where the music comes from: generated with ElevenLabs, licensed, or composed.
