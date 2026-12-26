# Ice broadcast

Use createBooth(onCaption), configure(defaultAudio) and unlock() in a user gesture. Supply play(event, game) once per live event in order. During replays or pauses, pause(true) holds narration and quiets the rink. Use chime() for a decision, even while paused. Dispose on unmount. Instant simulation omits play entirely.

The hockey writer consumes frozen event facts and current game counters. The shared @blipit/sports-core/sound package owns playback and mixing. See [voice production, attribution and tests](../../docs/audio.md).
