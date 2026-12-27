# Rink organ

The rink uses the same Music slider as [First Shift](hockey-music.md). A live game takes over from the menu score. The rink organ answers a whistle, a home goal or a break. Live possession, rebounds, delayed calls, fights and shootout attempts get the ice sounds and crowd. The scoreboard, event log and captions cover the game facts independently of the music.

## What to listen for

- The welcome and intermission quote the BlipIt theme. C–E–G–A leads to G–E–D–C. The home club determines the registration and starting key. The game seed varies the order, finger timing and rotary speaker phase.
- A home goalie covering the puck earns a quick answer. Two home shots within 20 seconds without an intervening faceoff, or a tie or one-goal home deficit from the third period onward, can prompt a rally at the next whistle.
- The organist reads actual strength after penalties. A home advantage gets a rising fanfare and a penalty kill gets a minor-key response. Equal strength after the calls stays quiet.
- Home goals leave the first 2.65 seconds to the horn. A home win and a visiting win have different endings.

At normal speed, most whistles allow eight simulation ticks, or 1.6 seconds. The player waits 475 ms after the whistle starts and leaves at least 85 ms clear before the draw. It takes turns among complete phrases that fit. Ordinary stops have a 45-second rest and a 48% selection chance. Save and rally answers wait 28 seconds, penalty changes at least 14 seconds. The buzzer gets 1.04 seconds before an intermission tune. A short alternative fits Brisk intermissions. Fast and Instant skip the organ.

Commentary Off leaves the independent arena channels available. Radio lowers the organ behind the extra description. The shared mixer ducks music with recorded booth audio. A device speech synthesizer can play outside that graph. Mute, speed changes, next-play skips, puck drops, pauses and disposal release the keys. This follows the existing visibility rules, including background radio.

## Sources and checks

The [Legends organ](https://github.com/gumlark/blipit-legends/tree/aa096bb1c5ba5fa6d67ab8140eb01febbe8913f0/packages/broadcast/src/audio/organ) supplies the drawbar model, home registration idea, key rotation, two-manual playing style and time fitting. The 21 rink arrangements use Gumlark’s music under GPL-3.0-only. The game synthesizes them at 24 kHz from small wavetables, sends them through the arena horns and hall in the shared mixer, and needs no extra audio downloads.

Run `yarn test packages/broadcast/src/organ.test.ts` for timing, arrangement, rotation, signal and cancellation checks. For an audible check, choose the first two clubs, use game seed `organ-0` at normal speed and let the clock reach 17:30 in the first period. The first whistle follows the delayed high-sticking call. Compare Music muted and unmuted, then change commentary independently.

A local run of the first two clubs with seeds `organ-0` through `organ-11` used the simulation clock at 1×. Of 655 whistles, 351 received music. There were 124 home freezes, 45 power-play answers, 46 penalty-kill answers, 41 rallies and 95 ordinary responses. All settled before the available hold elapsed. Desktop and phone Chromium contexts verified scheduled source starts and stops. The listening check mixed the recorded booth, PA, crowd, whistle, horn and buzzer with the organ through the actual Web Audio mixer. Physical phone speakers and device speech were outside that check.
