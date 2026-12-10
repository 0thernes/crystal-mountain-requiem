# Audit of the original single-file version

The original (`legacy/crystal-mountain-requiem.v0.html`) started and rendered when served over HTTP. These are
the defects found in it and what 1.0.0 does instead. Line numbers refer to the original file.

## Confirmed by running it

| #   | Defect                                                                                                   | Cause                                                                                                              | Fix                                                                              |
| --- | -------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------- |
| 1   | The water-level slider did nothing and threw an error                                                    | `getWater()` was never defined (line 2579)                                                                         | `World.setWaterLevel`, covered by a browser test                                 |
| 2   | **Timpani never played in any piece**                                                                    | Note names were passed on as strings, transposition turned `"D2"` into `"D20"`, then into `NaN` (lines 2083, 2124) | Scores carry MIDI numbers only; a test asserts every pitched event is an integer |
| 3   | Lights piled up with every world switch (9, 10, 11, …), forcing shader recompiles and eventually failing | Landmark lights were added on every build and never removed (lines 423–424)                                        | A fixed pool of lights; a browser test checks the count                          |
| 4   | You started inside a tree                                                                                | Fixed spawn point (line 2400)                                                                                      | Spawn search for a spot with an open view                                        |
| 5   | Status text and key hints overlapped                                                                     | Two absolutely positioned strings                                                                                  | Flexbox footer                                                                   |

## Found by reading the code

| #   | Defect                                                                                      | Lines                                       | Fix                                                           |
| --- | ------------------------------------------------------------------------------------------- | ------------------------------------------- | ------------------------------------------------------------- |
| 6   | After releasing gamepad A or B you kept rising or falling forever                           | 2451                                        | Held buttons are read fresh every frame                       |
| 7   | Crystal chimes panned to the wrong side; jelly sounds ignored your heading                  | 2605, 2607                                  | Pan from the camera's right vector                            |
| 8   | The Film button's tooltip said `F`, which actually looks down                               | 175                                         | `C` everywhere                                                |
| 9   | Slider readouts stayed stale after switching builds                                         | 2383                                        | One `set` updates thumb and readout                           |
| 10  | The loop button was silently reset by track changes and edits; progress broke with loop off | 2129, 2157                                  | Loop is a stored setting; position comes from transport ticks |
| 11  | Mixer changes made before the music started were lost                                       | 2290–2308                                   | Settings are stored and applied at startup                    |
| 12  | Pressing music twice quickly could build two orchestras                                     | 2132                                        | Single-flight initialisation                                  |
| 13  | Shortcuts worked before the world existed                                                   | 2419                                        | Input is enabled only in the world                            |
| 14  | A stutter at sunrise and sunset                                                             | 460: hiding the sun changed the light count | Fade intensity instead                                        |
| 15  | Quality changes could draw unplaced grass at the origin                                     | 2560                                        | Thinning is limited to placed blades                          |
| 16  | The singularity drifted with frame rate                                                     | 1795                                        | Position computed from time                                   |
| 17  | Reseeding repeatedly grew the name ("… · reseeded · reseeded")                              | 2354                                        | Suffix replaced                                               |
| 18  | Distant ranges flickered in the corners                                                     | 620–630                                     | Overlapping vertices sunk below the terrain                   |
| 19  | Track list and seek bar could not be used from the keyboard                                 | 2275–2283                                   | Buttons and a range input                                     |
| 20  | Zooming was blocked on phones                                                               | 5 (`user-scalable=no`)                      | Removed                                                       |

## Promises the original text made but did not keep

| Claim                                              | Reality                            | Now                                            |
| -------------------------------------------------- | ---------------------------------- | ---------------------------------------------- |
| "watch wavefunctions collapse as you look at them" | Collapse depended only on distance | Looking at a cloud collapses it                |
| "walk with crystal stags"                          | There was no walking               | Walk mode; stags let a gentle visitor approach |
| A rain control                                     | No rain fell                       | Rain streaks                                   |

## Dependencies

Three.js, Tone.js and fonts were loaded from public CDNs, so the page failed offline or when a CDN did. They are
now bundled.
