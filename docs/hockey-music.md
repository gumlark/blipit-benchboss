# First Shift

First Shift is Hockey Dynasty’s arrangement of the BlipIt theme. The [Legends score](https://github.com/gumlark/blipit-legends/blob/aa096bb1c5ba5fa6d67ab8140eb01febbe8913f0/scripts/music/score.py) supplies the tune, thirds, chord voicings and singing middle. The [note table](https://github.com/gumlark/blipit-legends/blob/aa096bb1c5ba5fa6d67ab8140eb01febbe8913f0/src/features/gameplay/utils/homeMusicNotes.ts) and the [TV break arrangement](https://github.com/gumlark/blipit-legends/blob/aa096bb1c5ba5fa6d67ab8140eb01febbe8913f0/scripts/music/songs.py) carry the same opening. The original composition and hockey arrangement are under GPL-3.0-only.

## What to listen for

The organ states C–E–G–A in quarter notes, then G–E as two eighth notes, D for a beat and C for two. It sits an octave below the written melody. The right hand uses a warm drawbar sound, a slow rotating speaker effect and a brief third harmonic at the start of each note. The lower manual answers off the beat. The recording moves at 112.5 beats per minute in four. Legends starts at 116 and varies the tempo.

| Time    | Phrase                                                                 |
| ------- | ---------------------------------------------------------------------- |
| 0:00    | Organ and strings, with harp and glockenspiel marking the longer notes |
| 0:08.53 | Violin and horn pick up the tune over a light timpani pulse            |
| 0:17.07 | Horn call, organ answer and a quiet cello lead into F                  |
| 0:29.87 | Eight bars of strings and harp, leaving the organ silent               |
| 0:46.93 | The tune returns in C and the last held G becomes the seventh of A7    |
| 0:55.47 | A lift into D, then C and G under a held A to lead back to the opening |
| 1:04    | The next loop starts with the previous bar’s reverberation             |

A short rink cue can quote the first four notes, or answer them with the descending second bar. The upward version starts D–F♯–A–B. These are suggestions for a live organist. The menu track carries no game information and should be silent during play.

## Player

[homeMusic.ts](../packages/broadcast/src/homeMusic.ts) waits for the studio intro, a user gesture, a focused visible page and positive music volume. Mute, blur or hiding the page suspends playback. A second player takes over the current position. A missing, incomplete or slow recording switches to the same [score](../packages/broadcast/src/homeScore.ts) with synthesized instruments. The deadline is 2.5 seconds, and a late decoder cannot start another loop. The recording and fallback use the same drawbar synthesis.

## Rebuild the recording

The acoustic parts use [Versilian Studios Chamber Orchestra 2 Community Edition](https://github.com/sgossner/VSCO-2-CE/tree/6dd651d5), the same library and revision as Legends. The [CC0 1.0 dedication](https://github.com/sgossner/VSCO-2-CE/blob/6dd651d5/LICENSE) applies to the recordings. Sam Gossner and Simon Dalzell recorded them and Elan Hickler of Soundemote cut the samples. Only the stereo mix ships. A normal game build does not require the library or audio tools.

For a new render use Node 24, FFmpeg with libmp3lame and a separate checkout of the SFZ branch at `6dd651d5` outside this repository. From the game root, pass the directory containing the SFZ maps and an output filename. The renderer reads the quieter layer of each instrument, measures attacks and loudness, then mixes the bowed strings, horn, harp, glockenspiel, timpani and synthesized organ with a stereo room return.

```sh
node packages/broadcast/renderHomeScore.mjs /path/to/VSCO-2-CE packages/broadcast/src/homeScore.mp3
ffmpeg -hide_banner -i packages/broadcast/src/homeScore.mp3 -af ebur128=peak=true:framelog=verbose -f null -
node .yarn/releases/yarn-4.19.0.cjs test packages/broadcast/src/homeMusic.test.ts
```

The reference mix uses FFmpeg 9.1 at 48 kHz and 112 kbps. The 64-second file measures −20.8 LUFS integrated with a true peak of −7.7 dBTP. That matches the playback level of the Legends recording at its internal gain of 0.6. Check the transition across the one-minute mark and the loop in a browser after replacing the MP3.
