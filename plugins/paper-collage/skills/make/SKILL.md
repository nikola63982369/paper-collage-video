---
name: make
description: 'Make a vertical 9:16 paper-collage or anime-look video (2.5D layers) from a topic, all the way to an MP4 ready for TikTok, Reels or Shorts, or edit a clip made with this kit. Use whenever someone wants a short vertical video made with code: paper-collage or Vox-style explainers, 2.5D anime-style scenes with parallax, shop, food or product promos, listicles, how-tos, with or without a voiceover and captions, in Thai or English, even if they don''t name this command.'
argument-hint: topic
---

# Make a clip from one topic

The user's topic: $ARGUMENTS

The job is done when `out/paper_collage.mp4` exists and has passed its check, and you have looked at every scene with your own eyes. Working code is only half of it.

The usual look is cut paper. The kit also has an anime look: drawn characters in front of painted skies. Choose it when the user asks for anime, or for a story with a drawn character.

Many users don't write code. Talk to them in their own language, keep them posted in short lines, make the design decisions yourself and tell them what you chose. The text on screen can be Thai or English. Use the one the user writes in, unless they ask for the other. Ask only about things that they alone know and the clip can't do without, such as the prices or opening hours of their own shop, and ask everything in one go. If there is no topic yet, ask for it first.

## 1. Set up the project

Look at the current folder and the folders directly inside it. If one of them has `src/data/storyboard.ts` and `remotion.config.ts`, it holds a clip that already exists. When the user wants that clip changed, edit it there and go to step 2. If it was made with an older version of this kit and has no `npm run qa`, see [references/troubleshooting.md](references/troubleshooting.md#a-clip-made-with-an-older-version-of-the-kit). A new topic gets a new folder.

Before you create one, check that `node --version` is 22 or later. If Node.js is missing or older, ask the user to install the LTS version from https://nodejs.org and wait until they have. Then create the project. Name the folder in English, after the topic.

```
node "${CLAUDE_PLUGIN_ROOT}/scripts/new_project.mjs" folder-name
```

Run `npm install` in that folder in the background. You can start on step 2 while it works.

For a clip in the anime look, add `--example evening-noodles` to that command. For a clip built mostly from real photos, see `${CLAUDE_PLUGIN_ROOT}/examples/bangkok-thai-food/src/data/storyboard.ts`.

## 2. Get the facts before you write

A wrong price or number hurts the reputation of whoever posts the clip, so find out what is true first.

- Start from what the user told you and look up the rest on the web. Record each fact in `facts.json`: `claim` (the statement), `source` (a link, or the words `provided by the user`) and `checked` (the date, written like 2026-01-31).
- If you can't find a source, leave it out of the clip. Don't guess, and don't make up reviews, sales numbers or awards.
- `npm test` catches numbers on screen that aren't in this file, but only numbers with two or more digits, or with a unit or a currency sign. Check claims without numbers yourself. A number that isn't a fact, such as the one in a model name, goes in the `notFacts` list.

## 3. Write the storyboard

Read three guides first, because every scene needs all of them: [references/storyboard.md](references/storyboard.md) for timing and layout, [references/pictures.md](references/pictures.md) for the pieces and the sizes that suit them, and [references/motion-sound.md](references/motion-sound.md) for the camera, the transitions and the music. If the text is in Thai, read [references/thai-text.md](references/thai-text.md) too. Read [references/layers.md](references/layers.md) for the anime look, or when the user wants more depth, light, weather, or lines drawn by hand. Then edit one file, `src/data/storyboard.ts`.

A structure that works is 6–9 scenes, 15–25 seconds in all:

1. **Opening.** A big word says what the clip is about from the first frame. People scroll past within 1–2 seconds.
2. **Content.** One point per scene, with a big word of 1–2 words and one line of detail.
3. **Flash.** One beat in the middle, so the rhythm isn't flat. This one is optional.
4. **Summary.** A newspaper page or an overview, something people will want to save.
5. **Invitation.** A question that anyone can answer right away.

If the user wants a voice, write the `voiceover` lines so they can be said aloud, and give the user the list of lines to record. The steps are in [references/motion-sound.md](references/motion-sound.md#a-voice). The clip works without one.

## 4. Choose the pictures

Choose in this order. The details are in [references/pictures.md](references/pictures.md).

1. **The user's own pictures** show the real thing and raise no rights questions. For a shop or a product, ask for them first.
2. **Paper pieces from the library.** All 63 pieces are ready to use, and their names are in `src/data/drawn.ts`: backgrounds, everyday objects, food, coffee and shop fronts. Other topics usually need photos, or new pieces drawn with code (which takes Python).
3. **Photos with a license that allows it.** `npm run photos "search words in English"`. For a background that fills the screen, `npm run photos background "search words"`
4. **Generated pictures.** Use the prompts in `assets_manifest.json` if the user has a tool of their own.

A short video clip can be a layer too: `npm run clips` gets it ready. If the user has long recordings of someone talking and wants those edited, that's `/paper-collage:cut`.

A photo or generated picture that doesn't show the real thing the clip talks about needs an "Illustration" label ([references/thai-text.md](references/thai-text.md) has the Thai word). Every photo needs a credit in `src/data/credits.ts`.

## 5. Test it, then look at it

```
npm run qa
```

This runs four commands and stops at the first one that finds something. While you're fixing it, run that one alone.

- `npm run storyboard` writes `storyboard.json`, the prompts and the credits.
- `npm test` tells you which text is gone before anyone can read it, which word runs off the screen and which picture has no credit. Fix the cause and leave the test alone.
- `npm run sheet` puts the cover and every scene into one picture, `out/sheet.jpg`.
- `npm run strip` shows six moments of every scene in `out/strip.jpg`, so you can see what comes in when.

In a new clip folder, the first `npm run sheet` also downloads the browser that Remotion draws with (100–150 MB, once per folder). On a slow connection, run it in the background.

Then **open `out/sheet.jpg` and `out/strip.jpg` and really look at them**. The tests can't see whether the clip looks good, and they don't notice when the subject covers the big word. Go through the sheet picture by picture:

- Does the cover, the first picture, already show the big word, the top label and the whole subject? Apps show this frame before the clip plays.
- Can you read the big word at a glance? The subject may cover too much of it, or a dark leaf behind the letters may make them hard to read.
- Does the subject stand out in the middle of the picture? Is anything floating in the wrong place, piled up, or cut in half by accident?
- Is the bottom of the screen too empty? The app puts its caption over the very bottom, but the picture should still look full.
- Are the backgrounds of neighboring scenes different enough to show that the scene changed?

On the strip, check that nothing shows up before it should, that words aren't covered while a piece flies past, and that the picture isn't empty for long at the start of a scene.

If the user asked for a preview, send `out/sheet.jpg` or a first render and wait for the answer.

Fix what you find and make new pictures until nothing bothers you. This usually takes 2–3 rounds. To see one frame at full size, run `npm run still -- --frame=44`.

## 6. Render

```
npm run render
```

This takes about 1–4 minutes, longer in the anime look or with clips as layers, and can run in the background. The file is then checked automatically: whether it plays on phones, whether every frame was painted, whether the picture flashes too fast, and how loud it is. The result has to be `PASS`. If it says `FAIL`, or the render doesn't work, read [references/troubleshooting.md](references/troubleshooting.md).

If the user wants the version inside a BEFORE / AFTER frame that looks like a desk, first change the texts in `WRAPPER_CONFIG` and redraw the sketch of the opening scene as described at the top of `scripts/make_wrapper_art.py`. Then run `npm run render:workspace`.

## 7. Hand it over

Tell the user, briefly:

- where the file is, how many seconds long and how big it is. If you have a tool for sending files, send the file itself too.
- the name of this clip's folder. To change the clip later, they open Claude Code in that folder.
- what you chose for them that they may want to change, and which scenes use stand-in pictures.
- which facts to check before posting, prices above all.
- the credit text from `CREDITS.md`, if the clip uses other people's pictures, music or sounds: the short version for a caption, the full version for YouTube or a web page. For a clip in Thai the file has a Thai caption as well.
- that `/paper-collage:share` makes a web page where people can play and download the clip.
- if they want to change the music or go on in an editing program: `npm run handoff` saves the picture, the voice, the music and the effects separately, with a timeline that DaVinci Resolve opens ([how to import it](../cut/references/editors.md#in-davinci-resolve)).

When they ask for changes later, change only that part, run steps 5 and 6 again, and say what changed. If you removed or reordered scenes, check that the scenes now next to each other don't share a background, a subject or a transition. When real photos arrive to replace stand-ins, follow the list at the end of "Register the picture" in [references/pictures.md](references/pictures.md).
