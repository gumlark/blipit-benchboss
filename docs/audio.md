# The Ice booth

Jules, Mara and the public-address voice are fictional. Their lines are synthetic, performed offline with stock voices from [Kitten TTS Nano 0.8 int8](https://huggingface.co/KittenML/kitten-tts-nano-0.8-int8) (KittenML, Apache 2.0). No human announcer recordings, private voices or model files ship. Original hockey scripts and this generated performance are provided under GPL-3.0-only.

## Rebuild

Normal development and deployment use the checked-in MP3 banks. Regeneration is optional and runs locally.

1. Use Node 24, the pinned Yarn release, an installed ffmpeg with libmp3lame (tested 9.1), and a separate Python 3.12 environment. Install numpy==2.5.4 onnxruntime==1.31.0 espeakng-loader==0.2.4. eSpeak NG supplies US English phonemes at build time only.
2. Obtain kitten_tts_nano_v0_8.onnx and voices.npz from [the pinned checkpoint](https://huggingface.co/KittenML/kitten-tts-nano-0.8-int8/tree/84781d74e29ee25217551556398b42f80593a813). Point ICE_VOICE_MODEL to their directory and ICE_PYTHON to your interpreter if it is not python. The builder verifies both SHA-256 digests.
3. Run `yarn voices`. scripts/build-voices.mjs reads the game script, generated club names and surnames. scripts/render-voices.py uses CPU inference, normalizes, pads for decoder delay, encodes short mono banks and emits the sample-indexed public/voices/manifest.json. Change the render cache version after changing synthesis. Check the output for pronunciation and remove superseded hash-named banks on a subsequent rebuild. Inference and encoder versions can change bytes.
4. Run `yarn test packages/broadcast/src/broadcast.test.ts`. Listen to the opening, a goal and the next analyst line in a game. Change modes during a call. In a clean browser context, block /voices/ to check local speech or text fallback.

## Playback

The pack has 536 clips in eight banks totaling 5,926,584 bytes before the crowd. Classic opens the audio graph only on unlock. The offline worker caches the assets separately from JavaScript. Narration prefers complete recordings, then an English local device voice and exact captions. Custom names without local speech can use a generic recorded alternative and the event log retains full names. Device voices and pronunciation vary. No club data goes to a remote speech service. PA, crowd, music, effects and alerts have separate levels. Replay suppresses live calls. Fast skips routine calls and analysis.

The radio writer includes rink direction, zone, team, time checks and score. Goals and penalties preempt routine speech. One critical follow-up can wait. On an immediate miss, the narrator finishes a recorded surname before moving straight to the result. If the original attempt had no airtime the result includes the shooter. The engine supplies stoppages and wave-offs. Commentary does not assume a rivalry without previous-meeting data.

## Goalie coverage

A goalie release uses the actual puck location and event type. Jules distinguishes a pass from a rim and the area behind the goal from the rest of the defensive zone. A brief pickup does not interrupt the preceding save. Mara uses forechecking and breakout analysis for these releases. A 12-game seeded check passed all 283 goalie releases through the radio writer with airtime available. All 47 from behind the net had a corresponding location call. A live audio queue can skip low-priority speech.

The rehearsal for `rush-3` uses a real release in both TV and Radio modes. Tests check the goalkeeper's surname against the game roster and verify every cue against the offline pack. All ten new lead calls and three analysis clips were auditioned from the final encoded bank. The first seven banks retained their previous content hashes.

## Source map

Adapted from [gumlark/blipit-legends](https://github.com/gumlark/blipit-legends/tree/1c3832f0ce59842c7b61b225787442f6e1cbc9e8), GPL-3.0-only, gumlark and contributors.

- packages/broadcast/src/audio/mixer.ts, variety.ts, effects/dsp.ts and crowd/bed.ts became sports-core/src/mixer.ts, variety.ts and sound/{dsp,bed}.ts. The new arena adapter supplies rink acoustics and effects.
- booth/voice/{deviceEngine,pausable}.ts, booth/recorded/{library,engine}.ts, booth/writer/words.ts and scripts/broadcast/voices/recorded/publish.py supplied local voice selection and pause logic, manifest keys, recording deadlines, text timing and publication conventions. Changes include the three speaker roles, local-only device selection and compact audio banks. Sports-core sound exports createNarrator(baseUrl, onCaption) for other games. Connect its booth and pa nodes to createMixer(context, hallSeconds). Submit cues via say([{speaker,parts,priority}]) in descending urgency. Priorities 3 and up preempt lower calls and 5 and up preserve one critical follow-up. The caller owns the audio context, pause, disposal and mixer levels.
- public/voices/{bed_low,bed_high,cheer_1–3,roar_1–2,groan_1–2,gasp_1–2}.mp3 are unchanged crowd mixes from Legends public/broadcast/audio. See [its asset ledger](https://github.com/gumlark/blipit-legends/blob/1c3832f0ce59842c7b61b225787442f6e1cbc9e8/docs/broadcast/assets.md) and [recording IDs](https://github.com/gumlark/blipit-legends/blob/1c3832f0ce59842c7b61b225787442f6e1cbc9e8/scripts/broadcast/audio/recordings.mjs). Mixes combine generated Qwen3-TTS VoiceDesign voices (Apache 2.0 model) and CC0 1.0 Freesound samples by eeease, FoolBoyMedia, cognito perceptu, phillyfan972, AlaskaRobotics, jayfrosting, jentlemen, HowardV, phmiller42, meisterleise and lafashion.

A standalone Docker Chromium check opened the real mixer, recorded Web Audio start calls, paused, resumed, and interrupted analysis with a goal. Both speakers produced decoded 44.1 kHz segments, with caption-only delivery under forced 404s and no uncaught exceptions. Six raw synthesis samples were auditioned. Full-game acoustic balance, every line pronunciation, real mobile devices and native voice quality still need human listening.

## Joining a shot and its result

During the first-period power play at 9:24 in winter0, Jensen shoots at tick 3278 and scores at tick 3280. The original TV playback cut his 716 ms recording off at 408 ms and repeated the start of his name. A recorded opening can now finish before the result. Only an actual playing clip can qualify. If the shot was declined, the name is still downloading, the clip finished, or speech is provided by the device, the result is complete. Credit for a different scorer, goalie or blocker is retained. Cues are generic in sports-core. The hockey writer chooses when a continuation makes sense.

The name caption appears at the start of a recorded shot. The attempted-shot phrase only appears when its own recording begins. Automatic TV replay retains the booth captions, while manual playback still suppresses the live call. A 22.4 second capture of the corrected recorded call contained one Jensen at 5.236 s and the result at 5.956 s, then the power-play call, color and arena announcement. The capture records the actual 3D scene and game mixer. It excludes HTML graphics. The local review gallery adds a timed English caption track for the video.

Regression checks are in handoff.test.ts and broadcast.test.ts. In a separate check, four seeded games (winter0, winter1, onair9, critic4) passed through the real narrator with muted speech on a virtual clock. The first implementation deferred 19 of 22 matched TV goal captions into the replay. After restricting the handoff to recorded playback, all 33 goals immediately showed the scorer in both muted TV and muted Radio. A separate speed switch between shot and result retained all 33 names in each mode.

## Shared player and private hockey rehearsal

The shipped booth and PA use the published [Core Voices](https://github.com/gumlark/blipit-core/tree/v0.13.2/packages/voices) clip player and keyOf. The bank builder passes those same keys to Python. No game needs a second clip player. The former silence-only slicer has no callers. Use Core's word alignment and cut checks for individual takes.

- Classic and 3D use the same narrator after unlock. TV and Radio choose words in the hockey writer. A single booth fader controls recordings. PA stays on its own input. A save or goal can interrupt analysis. Hockey retains its shot fragment handoff and captions.
- Hockey keeps /voices/, eight sample-indexed banks, a three-bank decoded cache, six-second requests and a 30-second retry delay. Routine cues get 580 ms and priority four or higher gets 1,300 ms. Existing local speech, generic calls, captions, replay and mute behavior stay in place.
- Legends uses Core's starter and full lists, individual files, rotating takes and a separate offline cache. A missing alternate can fall back to its primary. A missing primary drops the line. Core retries temporary download failures. Its background save after twelve lines and service worker cache need a separate hockey rollout. Never point that player at the bank manifest.

### Private listening

Walt Brannigan and Jim Calder are fictional AI voices. VibeVoice-1.5B by Microsoft (MIT) performed the lines. Qwen3-TTS VoiceDesign by the Qwen team (Apache-2.0) created Walt. Maya1 by Maya Research (Apache-2.0) and the SNAC decoder by Hubert Siuzdak (MIT) created Jim. No real person's voice is copied. These are model credits. The owner still needs to review recording terms, research-use guidance, quality and public credits before distribution.

Use only the [Core references and pack workflow](https://github.com/gumlark/blipit-core/tree/main/packages/voices/recorded/references) with hockey scripts. Keep the working folder outside the checkout. Record the greeting with BlipIt pronounced “Blip it”. The rehearsal array in packages/broadcast/src/rehearsal.ts gives the speaker and displayed words for each take. Prepare short mono MP3s with fresh 12-hex stems and map each speaker and keyOf(text) to its stem in a format 1 manifest for television and radio. Use the Core voice-packs script with hockey and its private, UNLICENSED defaults. Supply only hockey packs to copyVoices. Keep the hockey roster's surnames in a separate names pack.

Intercept /hockey-review/ in a local browser test with those assembled files. Call rehearse with the unlocked mixer.inputs.booth, style, caption callback and abort signal. It stops on incomplete coverage. The app never imports this fixture. The private five-line check covers the greeting, center matchup, save, goal and reaction. It omits the rink mix, live play and interruptions. Run yarn test packages/broadcast/src for the synthetic starter, missing file, caption and shot handoff checks.

Next recording draft for the winter0 power play at 9:24, period one

- Walt, before the shot — “Jensen. Shoots!” Cut the surname separately so the result can replace the shot.
- Walt, on the goal — “Scores! They strike on the power play!”
- Jim, on replay — “Watch the goalie’s feet. He’s still moving when Jensen lets it go.” Check the replay before using this observation.

Keep Jules and Mara until the full script and name coverage, offline upgrades, local fallback, speaker labels and listening checks in [the booth review](booth-identity.md) pass.
