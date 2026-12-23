<p align="center">
  <picture>
    <source media="(prefers-reduced-motion: reduce)" srcset="https://github.com/nikola63982369/paper-collage-video/raw/main/docs/hero-still.en.webp">
    <img src="docs/hero.en.webp" width="100%" alt="The name Paper Collage Video cut out of paper on a cutting mat, next to a paper phone playing an example clip about pour-over coffee">
  </picture>
</p>

<h1 align="center">Type a topic, get a paper-collage clip ready to post</h1>

<p align="center">
  Vertical 9:16 video for TikTok, Reels and Shorts, from one command in Claude Code.<br>
  Also works as a plain <a href="https://www.remotion.dev">Remotion</a> template. Free to use, change and share (<a href="#licences">some organisations need a Remotion licence</a>).
</p>

<p align="center">
  <a href="#licences"><img src="docs/tag-mit.webp" height="40" alt="Code under the MIT licence"></a>
  <a href="#get-started"><img src="docs/tag-claude-code.webp" height="40" alt="Claude Code plugin"></a>
  <a href="#licences"><img src="docs/tag-remotion.webp" height="40" alt="Built on Remotion"></a>
  <a href="https://nodejs.org"><img src="docs/tag-node.webp" height="40" alt="Needs Node.js 22 or later"></a>
</p>

<p align="center"><a href="README.md">ภาษาไทย</a> | <b>English</b></p>

## Get started

You need [Node.js](https://nodejs.org) 22 or later. Install once, inside Claude Code:

```
/plugin install paper-collage --marketplace nikola63982369/paper-collage-video
```

Then say what the clip is about:

```
/paper-collage:make How to brew pour-over coffee in 4 steps
```

Have photos of your own shop or product? Put them in the folder and say so. The same command also edits a clip you already have. On-screen text can be Thai or English; messages and comments in the code are in Thai.

<details>
<summary>Claude Code older than 2.1.275: install with these two commands</summary>

```
/plugin marketplace add nikola63982369/paper-collage-video
```

```
/plugin install paper-collage@paper-collage-video
```

</details>

## How it works

<p align="center"><img src="docs/steps.en.webp" width="100%" alt="Four steps joined by a dashed line: a speech bubble, a notebook with sketched scenes, paper pieces with scissors, and a phone playing the finished clip"></p>

1. **Say the topic.** On-screen text can be Thai or English.
2. **Facts and storyboard.** Figures on screen need a source in `facts.json`.
3. **Pictures.** Paper pieces from the library, your own photos, or free photos you may use, with the credit line.
4. **Render and check.** You get an MP4 that plays on phones.

## Examples

### Pour-over coffee in 4 steps

<p align="center"><img src="docs/example-coffee.webp" width="100%" alt="Six scenes from the coffee clip: opening, weigh, bloom, pour, a newspaper page with all four steps, and a call to comment"></p>

Made with the single `/paper-collage:make` command under [Get started](#get-started), using only pieces from the library. Every run turns out a little different.

### 4 Thai restaurants in Bangkok

<p align="center"><img src="docs/example-food.webp" width="100%" alt="Six scenes from the restaurant clip in Thai: tuk-tuks at Wat Arun, pad thai, Mama noodles, a hungry-yet flash, a newspaper page with all four restaurants, and a call to comment"></p>

Built mostly from real photographs, with the full project included. Prices were checked on Wongnai on 23 December 2026 and the restaurants are not affiliated with it. Check them again before you post, and keep the [photo credits](plugins/paper-collage/examples/bangkok-thai-food/CREDITS.md).

## 63 paper pieces

<p align="center"><img src="docs/pieces.webp" width="100%" alt="All 63 paper pieces laid out on a cutting mat: backgrounds, skies, cities, everyday objects, coffee gear, food, flowers and notepaper"></p>

All drawn by code. Use them in your own videos and pictures without credit. See the [name of each piece](plugins/paper-collage/skills/make/references/pieces.jpg).

## What it takes care of

- **Thai text that stays intact.** Vowels and tone marks keep their place and are never cut off; big words resize to fit the screen.
- **Music and sound effects** made by code, landing on the beat the picture lands on.
- **Text clear of the app's buttons** and on screen long enough to read, with tests that warn you.
- **A file that plays on phones.** Bitrate, keyframes and format are controlled, then checked after every render.

## Commands in Claude Code

| Command | What it does |
|---|---|
| `/paper-collage:make topic` | Makes a clip from start to finish, or edits one you already have |
| `/paper-collage:check file.mp4` | Finds out why an MP4 won't play on a phone and writes a copy that does. Works on clips from any program |
| `/paper-collage:share file.mp4` | Builds a page where people can play and download the clip |

## Without Claude

```
git clone https://github.com/nikola63982369/paper-collage-video
node paper-collage-video/plugins/paper-collage/scripts/new_project.mjs my-clip
cd my-clip
npm install
npm run render
```

The file is `out/paper_collage.mp4`. The render ends with the playback check: `ผ่าน` means the file passed, `ไม่ผ่าน` means it failed and the reasons follow. Edit text, pictures and timing in one file, `src/data/storyboard.ts`. To start from the restaurant project, add `--example bangkok-thai-food` to the `new_project.mjs` command.

| Command | What it does |
|---|---|
| `npm run dev` | Preview and scrub in the browser |
| `npm run sheet` | Every scene in one picture, `out/sheet.jpg` |
| `npm run storyboard`, then `npm test` | Checks reading time, safe zones, photo credits, and that figures on screen have a source in `facts.json` |
| `npm run render` | Renders, then checks the file |
| `npm run render:workspace` | The version inside a BEFORE / AFTER frame |
| `npm run photos -- "coffee cup"` | Finds free photos you may use, with the credit line |

Python is needed only to cut out your own photos, draw new pieces or make new sounds. Rendering does not use it.

## Where your data goes

Rendering and file checks run on your computer. Only these go online:

| When | What happens |
|---|---|
| Using it in Claude Code | Your text and the pictures Claude looks at are sent to Claude as usual, and Claude searches the web for facts about your topic |
| `npm install` and the first render | Download the programs they need |
| `npm run dev` | Asks npm whether a newer Remotion exists |
| Removing a photo's background | Downloads a model of about 1 GB |
| Searching for photos | Sends your search words to Openverse and Wikimedia Commons, then downloads the photo you pick from the site that hosts it |
| Making a page with `share` | Puts the clip online as a link only after you say yes. The page loads a font from Google Fonts when someone opens it |

## Licences

- **Remotion has its own licence.** It is free for individuals, non-profits and companies of up to 3 people. Larger companies need a [Company License](https://www.remotion.dev/docs/license). Government bodies, educational institutions, commercial subsidiaries and trade associations need written permission from Remotion before using the free licence.
- **Code, drawn pieces, music and sounds** are [MIT](LICENSE). You may use the pieces, music and sounds in your own videos and pictures without credit or licence text.
- **Fonts** are SIL Open Font License 1.1.
- **Photographs in the restaurant example** belong to their photographers under CC BY, CC0 or public domain. Keep the [credits](plugins/paper-collage/examples/bangkok-thai-food/CREDITS.md) if you reuse them.

Details are in [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).

## Changing and testing the kit

```
node plugins/paper-collage/scripts/new_project.mjs /tmp/try
cd /tmp/try && npm install && npm test
```

If you change the file checker, the photo finder or the messages, also run `npm run test:kit` in that project. Tests for the project maker and the player page are in `tests/`: install ffmpeg first, then run `node --test tests/*.test.mjs` from the repository folder.

Report problems or send changes on the project's GitHub page.
