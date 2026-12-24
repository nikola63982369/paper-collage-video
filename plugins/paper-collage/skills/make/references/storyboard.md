# Storyboard: scenes with depth that people have time to read

The whole clip is described in `src/data/storyboard.ts`. Every field name is explained in `src/types.ts`. The scenes in the template have passed all the checks, so it's quicker to copy the closest one and change it than to write a new one.

Contents: [Timing](#timing), [Screen layout](#screen-layout), [Depth](#depth), [Scene recipes](#scene-recipes), [Text to change every time](#text-to-change-every-time), [When a test fails](#when-a-test-fails)

## Timing

- Count in beats of the music with `beats`. One beat is 0.625 seconds, and the cuts land on the beat by themselves.
- A normal scene is `beats: 4` (2.5 seconds), or 5–6 when there's more to read. A flash scene is `beats: 1` with `isFlashBeat: true`.
- Eight scenes of 4 beats each make a clip of about 20 seconds.
- Viewers read about 14 characters per second. In Thai, vowels above and below the line and tone marks don't count. Every text has to stay still for at least 1.3 seconds, and the big word and the bottom label for 1.6 seconds.
- The letters stay large up to 7 characters per line in the big word and 20 in the bottom label (counted the same way, and in English every character counts). Beyond 28 the label runs off the screen.
- `delayFrames`, `fgDelay` and `heroWordDelay` set the order in which pieces appear (24 frames = 1 second): big word 5, subject 5–7, number badge 9, bottom label 13. A negative number starts a piece before the scene does. The opening scene uses `heroWordDelay: -14`, so the whole word is there from the first frame and the frame works as a cover picture.

## Screen layout

The screen is 1080×1920. `xPercent` / `yPercent` give the center of the piece (0,0 = top left corner).

| Area (y) | What goes there |
|---|---|
| 0–12% | Covered by the app's buttons at the top. Only sky, clouds and string lights |
| 12–38% | The top label (`subtitleTop`) and the big word (`heroWord`) |
| 38–72% | The subject. It may cover a sliver of the big word's lower edge, so the word looks like it's behind |
| 72–78% | The bottom label (`subtitleBottom`) |
| 78–100% | Covered by the app's caption. Ground, a tablecloth or flowers, to fill the picture, but no text |
| The right-hand 11% | Covered by the like and comment buttons. No text |

`fgBottomPercent` is the distance from the bottom of the screen to the bottom of the subject, normally 28–31 when there's a bottom label. `fgScale` is its width relative to the screen (0.8 = 80%).

`heroWordYPercent` and `midgroundYPercent` are measured in % of the screen's **width** (1% = 10.8 px), although they set the distance from the top. The big word normally sits at 24–26.

With a background from the library you don't have to set the color of the big word. The layout picks one that can be read: normally red, white on red or orange, yellow on a night sky. For a dark or reddish background of your own, set `wordColor` in `pieces.ts` or `heroWordColor` in the scene.

## Depth

The picture looks deep because each layer moves by a different amount when the camera moves. A good scene has all five layers:

1. `bgSrc`: a sky or a sheet of paper that fills the screen
2. `midgroundSrc`: mountains or a city, or pieces with `layer: 'back'`, such as clouds
3. `heroWord`: the big word
4. Pieces with `layer: 'mid'`, such as the ground or a tablecloth, and the subject `fgSrc` on top of them
5. Pieces right at the front (no `layer`), such as flowers in the corners or a price tag

Give ground and sky pieces `entry: 'NONE'`, so they're there from the start. Pieces that should bounce in need nothing, because `SNAP_POP` is the default. Let leaves or flowers spill a little over the bottom corners, so the picture doesn't look empty.

Between 3 and 6 pieces bouncing in is about right for one scene. The eye can't follow more.

## Scene recipes

| Scene | What it's made of | Example |
|---|---|---|
| Opening | A big word with `heroWordDelay: -14`, a subject that shows the topic, a top label that draws people in | `s01_hook` |
| Point N | A number `badge` with `STAMP`, a big word, a subject, a bottom label | `s02_story`, `s05_render` |
| Choosing or comparing pictures | Polaroids with `frame: 'print'`, each tilted a different way | `s03_pictures` |
| Flash | A strong background color, one word, a subject that rushes in, and the music stops dead. No pictures that need an "Illustration" label | `s04_flash` |
| Price | A `tag` with `STAMP`, its text placed with `texts` at the position given in [pictures.md](pictures.md#the-library) | The restaurant example (it has its own tag, so the position differs a little) |
| Summary | `isFlatLay: true` with `newspaper`: short items, no more than 4 columns. When the text gets longer, the picture on the page shrinks to make room. The picture (`photoSrc`) can be any piece, and `photoCaption` has to match it | `s06_news` |
| Invitation | A question on the top label, a big word that says what to do, and a heart that bounces in after it | `s07_cta` |

Text on a paper piece, such as the number on a badge or a price, goes in that piece's `texts` and never into the picture. That way you can always change it, and Thai text stays correct. `size` is a % of the piece's width.

Don't give neighboring scenes a background of the same color, and don't use the same subject twice in a row.

## Text to change every time

Text from the template easily slips into a new clip. Check all of it: `TITLE`, `voiceover` in every scene (the clip has no voice until you set `AUDIO.voiceSrc`, but this narration ends up in `storyboard.json`), the text in `newspaper`, and `WRAPPER_CONFIG` with its `labels` if you use the BEFORE / AFTER frame. The user name and the comment in the frame have to be clearly made up. Don't use a real person's name.

## When a test fails

| Message | What to do |
|---|---|
| `is on screen for … s and needs at least …` | Shorten the text first. If it can't get any shorter, add `beats` or lower the delay |
| `too close to the left edge` / `under the app's buttons. Remove heroWordSize` | Remove `heroWordSize` so the layout works out the size, or use a shorter word |
| `reaches x=…, past …` | The label runs under the app's buttons. Shorten it, or remove `subtitleBottomSize` / `subtitleTopSize` so it shrinks by itself |
| `is under the app's caption` / `is under the app's buttons` / `runs off the left edge` | Move the label or piece the way the message says. The contact sheet (`out/sheet.jpg`) doesn't show the app's buttons, so trust the message |
| `Thai vowel typed as two characters` | Type the word again. You can't spot this mistake by eye |
| `ends partway down the screen` | Use the numbers in the message. Ground and tablecloths have to reach past the bottom of the screen. Enlarge them and don't move them down, or the things standing on them will float |
| `the newspaper page has too much text` | Cut the headline or the text in the columns until there's room for the picture |
| `is too big for the space` / `runs past the edge of the space` | The text doesn't fit on the tag or display. Use the value in the message |
| `needs an "Illustration" sticker` | Add `stickers: [{ id: 'demo', text: 'Illustration', xPercent: 18, yPercent: 66, size: 32 }]`. In a Thai clip, use the word in [thai-text.md](thai-text.md) |
| `No longer the library's own pictures` | Paste the line from the message into `src/data/pieces.ts`, then add the source to `credits.ts` |
| `didn't come with this kit` | Say who made the music or the sound: add the line from the message to `AUDIO` in `src/data/storyboard.ts` |
| `isn't in public/assets/` / `have the same name` | Move or rename the picture the way the message says, then change its path in `src/data/storyboard.ts` |
| `Add the source to facts.json` | Add the source of that number, or take the number out |
| `plays at frame …, but the scene only appears at frame …` | Raise the delay of the first piece that bounces in. A scene that enters with a whip pan needs 5 or more |
| `peaks at … dBFS` | Set `musicVolume` or `voiceVolume` to the value in the message, or shift the delay of pieces that land together by 4–5 frames |
| `so its end is cut off` | The voiceover is longer than the clip. Give scenes more `beats`, or record it again with fewer words |
| `must be a 48 kHz WAV` | Convert the file with the command in the message |
| `the camera doesn't move` | Give `scaleFrom` and `scaleTo` different values, such as 1.0 → 1.06, or pan or rotate a little |
| `Out of date` | Run `npm run storyboard` |
