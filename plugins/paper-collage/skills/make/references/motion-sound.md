# Camera, transitions and sound

## How things move

The clip renders at 24 frames per second, but the picture inside a scene changes only every 2 frames (12 fps), so it looks as if it had been photographed one frame at a time. During a transition the camera still moves smoothly at 24. The setting is `THEME.timing.posterizeFps`. The paper trembles a little, and in exactly the same way every time you render.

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
- To add a voiceover, convert the file first, then set `AUDIO.voiceSrc`. The music drops to −18 dB and the sound effects to half by themselves. It starts with the clip and has to finish before the clip ends, and `npm test` checks that. Let the user record it, or use a voice you have the rights to. Don't imitate a real person's voice.
- Audio files have to be 48 kHz stereo WAV. Convert an MP3 or M4A with `npx remotion ffmpeg -i song.mp3 -ar 48000 -ac 2 -c:a pcm_s16le public/sfx/my_music.wav`
- The mix has to peak at −1.2 dBFS or lower. Run `npm test` after you change a sound. If the mix is too loud, the test tells you which `musicVolume` or `voiceVolume` to use.
