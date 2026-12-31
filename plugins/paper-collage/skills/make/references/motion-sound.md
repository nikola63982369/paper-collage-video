# Camera, transitions, sound and voice

Contents: [How things move](#how-things-move), [Camera](#camera), [How pieces enter](#how-pieces-enter-entry), [Transitions](#transitions-transitionout), [Sound](#sound), [A voice](#a-voice)

## How things move

The clip renders at 24 frames per second, but the picture inside a scene changes only every 2 frames (12 fps), so it looks as if it had been photographed one frame at a time. During a transition the camera still moves smoothly at 24. The setting is `THEME.timing.posterizeFps`. The paper trembles a little, and in exactly the same way every time you render. The anime look has a camera that moves on every frame and nothing that trembles ([layers.md](layers.md)).

## Camera

- Every scene has to move, but only a little. `scaleFrom: 1.0, scaleTo: 1.06` is enough. Alternate between zooming in and zooming out (1.06 → 1.0) so it doesn't get repetitive.
- A small sideways pan (`panXFrom` → `panXTo`, such as 14 → -14) is enough to show that the layers are separate. Scenes seen from above use `rotateFrom` / `rotateTo`, no more than 1 degree.
- A flash scene starts close and pulls back: `scaleFrom: 1.16, scaleTo: 1.0`

## How pieces enter (`entry`)

| Value | Use it for |
|---|---|
| `SNAP_POP` | Most things. They bounce up |
| `STAMP` | Number badges, price tags and stamps (with a thud) |
| `SLIDE_UP` `SLIDE_LEFT` `SLIDE_RIGHT` | Things that point somewhere: cars, planes, pencils |
| `DROP_DOWN` | Things that hang, such as string lights |
| `FADE` | Water, light, smoke, and anything that shouldn't travel across other pieces |
| `NONE` | Ground, sky, and anything that's there from the start |

`SLIDE_LEFT` means the piece travels to the left, so it comes in from the right.

## Transitions (`transitionOut`)

| Value | What it feels like |
|---|---|
| `WHIP_PAN_LEFT/RIGHT/UP/DOWN` | Fast, on to the next point. Vary the direction |
| `ZOOM_PUSH` | Dives into the story. Use it before the summary or a highlight |
| `BOTANICAL_WIPE` | Flowers sweep across the screen. Softer, once per clip |
| `SMASH_CUT` | An instant cut, for getting into and out of a flash scene and for the last scene |

A transition takes 6–10 frames. Use at least 3 kinds in one clip, and never the same kind twice in a row, apart from the `SMASH_CUT` on both sides of a flash scene.

## Sound

- Sound effects come from what happens in the scene. When you change a piece's delay, its sound moves with it, so you don't have to write `sfx` yourself. To give a prop a pop sound, add `sound: true`, on 1–3 pieces per scene.
- The music makes room for the big sounds at the cuts by itself, and stops dead in a flash scene (`muteOnFlash`).
- All the music and sounds that come with the kit are made with code (`scripts/make_sfx.py`), so there's no copyright to worry about.
- To use other music, convert the file first and set `AUDIO.musicSrc`. In `musicCredit`, write the title, the owner, the license and a link. If the license is CC BY, also write that the music was changed, for example "shortened and faded". `npm run storyboard` puts it into the texts to paste, and stops if it's missing. Then change `beatFrames` in `src/config/theme.ts` to 24 × 60 ÷ BPM. Decimals are fine, and the cuts stay on the beat. With music slower than 80 BPM, flash scenes use `beats: 0.5`. Being able to add a hit song to a post inside an app doesn't mean you may build it into the file.
- A background sound or an effect from somewhere else works the same way. Its credit goes in `AUDIO.soundCredit`.
- Audio files have to be 48 kHz stereo WAV. Convert an MP3 or M4A with `npx remotion ffmpeg -i song.mp3 -ar 48000 -ac 2 -c:a pcm_s16le public/sfx/my_music.wav`
- The mix has to peak at −1.2 dBFS or lower. Run `npm test` after you change a sound. If the mix is too loud, the test tells you which `musicVolume` or `voiceVolume` to use.
- The check after the render also prints how loud the clip is. Clips on phones are usually around −16 to −14 LUFS, and the template's clip has −15.

## A voice

A clip has no voice until you add one. What it says in each scene is `voiceover` in `src/data/storyboard.ts`.

1. **Get a recording.** The user can record the lines on a phone. A voice they have the rights to works too, but not an imitation of a real person. If a voice service makes it, check that its terms allow videos that are posted in public. This kit doesn't make voices.
2. **Put it in `raw_voice/`.** M4A, MP3, WAV and most other kinds of files work. Apple Lossless, AIFF, WMA and AMR don't, so save those as M4A first. Name each recording after its scene, such as `s01_hook.m4a`. Or put all the lines in one file, `all.m4a`, read in order with a pause of about half a second after each.
3. **Run `npm run voice`.** It cuts the lines out, brings them to −16 LUFS and says for every scene whether the line fits. If one is too long, it tells you how many `beats` the scene needs.
4. **Listen to it** with `npm run dev`, then run `npm test`.

While the voice speaks, the music drops by 18 dB and the sound effects play at half their level.

**Captions** appear by themselves and fill with color as the words are said. They sit in one place for the whole clip, just above the bottom label, so keep stickers and small pieces away from there. A scene with a newspaper page has none, and neither has a scene whose big word already says the same. `captions: false` turns them off for one scene, or for the whole clip in `FILM`.

- A caption starts a new line at a space if it can. Thai is written without spaces between words, so put one in `voiceover` wherever the speaker takes a breath.
- The kit works out the time of each word from the pauses in the recording, which is about 0.1 seconds off on average. For exact times, put the word times from a speech recognizer or a voice service next to the recording, as `s01_hook.json` or `all.json`. It understands Whisper's JSON with word times, Remotion's captions, and services that give a time for every letter.
- After you change a `voiceover` line, record it again. `npm test` notices when the recording says something else than the storyboard.
- To redo one line, record it by itself and put it next to `all.m4a` under the name of its scene (`s03_pictures.m4a`). It takes the place of that line, and the others stay as they are. A file with word times belongs to one recording, so make a new one when you record again.
- A voice that was made is never thrown away, even if its recording is gone. To leave one out, delete its file in `public/voice/` and run `npm run voice` again.

A finished track for the whole clip, already mixed, goes in `AUDIO.voiceSrc` instead. It has to be a 48 kHz WAV, starts with the clip, and gets no captions.
