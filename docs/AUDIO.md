# Audio

## Composition (core)

A song (`packages/core/src/music/songs.ts`) is four eight-bar sections. Each section declares chords with their
lengths in beats, pads, a bass style, arpeggios, melody and counter-melody written as `note:beats` text,
percussion, clock ticks and a Shepard-Risset rising line.

`composeScore(song, options)` turns that into timed events with MIDI note numbers. It is pure: the same song and
variation always give the same score, which is why every piece can be tested for exact section lengths, playable
notes and in-range velocities.

## Playback (client)

- `orchestra.ts` builds the instruments and master bus: EQ, warmth filter, compressor, stereo width, delay,
  convolution reverb, limiter and volume, with a meter per channel.
- `AudioEngine.ts` owns the transport. It schedules one `Tone.Part` per instrument, loops the piece or moves to
  the next, keeps your position when you change performance settings, and records the master bus.
- `ambience.ts` is procedural sound that follows the world: wind with altitude and speed, water near the lake,
  rain and thunder, birds by day, aurora shimmer at night, the gate's chord, crystal chimes in the current key.

Settings changed before the music starts are stored and applied when the audio graph is created.

## Adding a piece

1. Add a `Song` to `songs.ts`. Chord lengths and each melody line must total `bars × 4` beats.
2. Run `npm test`: the song tests check lengths and that every event is playable.
3. Update the piece count in `music.test.ts`, and the goal and hint of the `programme` discovery in `journal.ts`.
4. Optionally point a preset's `track` at it in `presets.ts`.
