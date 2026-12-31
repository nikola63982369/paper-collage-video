# This folder holds one video clip

It's a vertical 9:16 clip (1080×1920, 24 frames a second) made with Remotion. It comes from the kit [Paper Collage Video](https://github.com/nikola63982369/paper-collage-video). For anything larger than a small change, read the guide `SKILL.md` and its `references` in [plugins/paper-collage/skills/make](https://github.com/nikola63982369/paper-collage-video/tree/main/plugins/paper-collage/skills/make) first.

## Where things are

| What | File |
|---|---|
| Text, pictures, positions, timing and sound | `src/data/storyboard.ts` |
| What every setting does | `src/types.ts` |
| Pictures and clips that aren't from the kit | `src/data/pieces.ts` |
| Who made them, and their license | `src/data/credits.ts` |
| The facts in the clip, each with its source | `facts.json` |
| Colors, fonts and the beat of the music | `src/config/theme.ts` |

`storyboard.json`, `assets_manifest.json` and `CREDITS.md` are written by `npm run storyboard`. Don't edit them.

## How to work

1. Edit `src/data/storyboard.ts`.
2. Run `npm run qa`. It checks the clip and makes two pictures, `out/sheet.jpg` and `out/strip.jpg`. Open both and look at them.
3. Run `npm run render`. The clip is `out/paper_collage.mp4`, and the last lines have to say `PASS`.

| Command | What it does |
|---|---|
| `npm run dev` | Opens a preview in the browser |
| `npm run still -- --frame=44` | Draws one frame at full size, `out/still.png` |
| `npm run photos "coffee cup"` | Finds free photos, each with its credit |
| `npm run clips` | Gets video clips from `raw_fg/` ready to be a layer |
| `npm run voice` | Makes a voiceover with captions from the recordings in `raw_voice/` |
| `npm run handoff` | Saves the picture and the sounds of the clip separately in `out/handoff/`, with a timeline for an editing program |
| `npm run cut talk.mov` | Starts a rough cut of recorded footage. The guide is [plugins/paper-collage/skills/cut](https://github.com/nikola63982369/paper-collage-video/tree/main/plugins/paper-collage/skills/cut) |

## Rules

- When a check finds something, fix the cause. Don't change the check.
- Don't guess facts, and don't make up reviews, prices or awards. No source, no claim.
- Text always goes in the storyboard and never into a picture, so it can be changed and Thai text stays correct.
- What's drawn depends on the frame number and on nothing else: no `Math.random()`, no clock, no CSS transitions.
- Use only pictures, clips, music and voices that the user has the rights to, and credit them.
- Don't remove `-maxrate` or `setGopSize` from `remotion.config.ts`. Without them, phones can't play the file.
