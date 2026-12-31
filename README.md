<p align="center">
  <picture>
    <source media="(prefers-reduced-motion: reduce)" srcset="https://github.com/nikola63982369/paper-collage-video/raw/main/docs/hero-still.webp">
    <img src="https://github.com/nikola63982369/paper-collage-video/raw/main/docs/hero.webp" width="100%" alt="The words Paper Collage Video cut out of paper on a cutting mat, beside a paper phone playing a sample clip with Thai text">
  </picture>
</p>

<h1 align="center">Type a topic, get a paper-collage video</h1>

<p align="center">
  One command in Claude Code makes a vertical 9:16 clip for TikTok, Reels or Shorts.<br>
  The kit is free to use, change and share. Claude Code itself needs a paid Claude plan or a Console account.<br>
  Without Claude, it works as a plain <a href="https://www.remotion.dev">Remotion</a> template (<a href="#licenses">some organizations need a Remotion license</a>).
</p>

<p align="center">
  <a href="#licenses"><img src="docs/tag-mit.webp" height="40" alt="Code under the MIT license"></a>
  <a href="#get-started"><img src="docs/tag-claude-code.webp" height="40" alt="Claude Code plugin"></a>
  <a href="#licenses"><img src="docs/tag-remotion.webp" height="40" alt="Built on Remotion"></a>
  <a href="https://nodejs.org"><img src="docs/tag-node.webp" height="40" alt="Needs Node.js 22 or later"></a>
</p>

## Get started

You need [Claude Code](https://code.claude.com/docs/en/quickstart) and [Node.js](https://nodejs.org) 22 or later. Open a terminal, run `claude`, and paste this line once to install the plugin:

```
/plugin install paper-collage --marketplace nikola63982369/paper-collage-video
```

Then tell it what the clip is about:

```
/paper-collage:make How to brew pour-over coffee in 4 steps
```

Once it's installed, the plugin also works in the Claude desktop app and in VS Code on the same computer.

To use photos of your own shop or product, put them in the folder where you opened Claude Code and say so. The same command also edits clips you've made with this kit. Cutting out photos and drawing new pieces takes Python 3.10 or later as well.

<details>
<summary>If your Claude Code is older than 2.1.275, install with these two commands</summary>

```
/plugin marketplace add nikola63982369/paper-collage-video
```

```
/plugin install paper-collage@paper-collage-video
```

</details>

## How it works

<p align="center"><img src="docs/steps.webp" width="100%" alt="Four steps joined by a dashed line: a speech bubble, a notebook of sketched scenes, paper pieces with scissors, and a phone playing the finished clip"></p>

1. **You give it a topic.** The text on screen can be Thai or English.
2. **Claude looks up the facts and sketches the scenes.** Every number on screen needs a source in `facts.json`.
3. **It picks the pictures.** These can be paper pieces from the library, your own photos, or free photos that come with their credit line.
4. **It renders the clip and checks the file.** You get an MP4 that plays on phones.

## Examples

### 4 Thai restaurants in Bangkok

<p align="center"><img src="docs/example-food.webp" width="100%" alt="Six scenes from the restaurant clip, with Thai text: tuk-tuks in front of Wat Arun, pad thai, Mama noodles, a red card asking if you're hungry yet, a newspaper page listing the four restaurants, and a request for comments"></p>

This clip is built mostly from real photos, and the full project is included so you can open it and change it. The restaurant details and prices were checked on Wongnai on December 23, 2026. The restaurants didn't pay for this example and have no connection to it. Two of the four dishes are stand-in photos from elsewhere, and the clip labels them as such. Check the details again before you post, and credit the photos as listed in [CREDITS.md](plugins/paper-collage/examples/bangkok-thai-food/CREDITS.md).

### Pour-over coffee in 4 steps

<p align="center"><img src="docs/example-coffee.webp" width="100%" alt="Six scenes from the coffee clip, with English text: the opening, weighing the coffee, the bloom, the pour, a newspaper page with the four steps, and a request for comments"></p>

This one came from a single command and uses only pieces from the library. Each run turns out differently, so yours won't be identical.

```
/paper-collage:make How to brew pour-over coffee in 4 steps
```

### A hungry cat and a noodle cart

The kit has a second look: drawn characters in front of painted skies, with light, steam and petals between the layers. This example has 21 or 22 layers in every scene, and its text is in English. Every drawing and every sound in it is made by code, so you can use them as freely as the paper pieces. Ask for "the anime look" in Claude Code, or start from the project itself:

```
node paper-collage-video/plugins/paper-collage/scripts/new_project.mjs my-clip --example evening-noodles
```

## 63 paper pieces

<p align="center"><img src="docs/pieces.webp" width="100%" alt="All 63 paper pieces laid out on a cutting mat: backgrounds, skies, cities, everyday objects, coffee gear, food, flowers and notepaper"></p>

Every piece is drawn by code. You can use them in your own videos and pictures without giving credit. Another picture shows [what each piece is called](plugins/paper-collage/skills/make/references/pieces.jpg).

## What it takes care of

- **Thai text stays intact.** Vowels and tone marks sit where they should and never get cut off. Big words scale to fit the screen.
- **Music and sound effects are made by code** and timed to what happens in the picture.
- **Text stays clear of the app's buttons** and on screen long enough to read. A test warns you when it doesn't.
- **Captions follow your voice.** Record the lines on your phone, and the words light up as you say them. This works in Thai too.
- **Your own video clips can be a layer,** as a background, as a cut-out piece, or inside a paper frame.
- **The file plays on phones.** Bitrate, keyframes and format are set for phones, then checked after every render.
- **You can finish it in another program.** `npm run handoff` saves the picture, the voice, the music and the effects separately, with a timeline that DaVinci Resolve opens.

## Cutting your own footage

You can also start from a recording, such as a talk, an interview or a lesson:

```
/paper-collage:cut talk.mov
```

Claude reads what is said, takes out the pauses, the slips and the repeated takes, puts the best parts in order, and plans pictures to go on top. You get a timeline and captions to open in DaVinci Resolve, where you finish the color and the sound. Apart from Claude Code, every tool on the way is free: the words are transcribed on your computer, and the free edition of Resolve exports up to 4K without a watermark. On Linux, that edition can't open what most phones and cameras record. [The guide](plugins/paper-collage/skills/cut/references/editors.md) shows how to install the tools, what each one is best at, and what to do on Linux.

We haven't been able to open a timeline in DaVinci Resolve ourselves. We've checked it against the definition of the format, and with another program that reads it. If something looks wrong in yours, [tell us](https://github.com/nikola63982369/paper-collage-video/issues).

## Commands in Claude Code

| Command | What it does |
|---|---|
| `/paper-collage:make topic` | Makes a clip from start to finish, or edits one you've made with this kit |
| `/paper-collage:cut recording.mov` | Cuts recorded footage, and writes a timeline and captions for DaVinci Resolve |
| `/paper-collage:check file.mp4` | Finds out why an MP4 won't play on a phone and makes a copy that will. It works on clips from any program |
| `/paper-collage:share file.mp4` | Builds a web page where people can play and download the clip |

`cut`, `check` and `share` need ffmpeg. Either install it on your computer, or run them from a clip folder where you've already run `npm install`.

## Other coding agents

Codex, Cursor, GitHub Copilot and other agents that can run commands can follow the same guides. Clone this repository, open its folder in your agent, and ask for a clip about your topic. It finds the instructions in [AGENTS.md](AGENTS.md). For Gemini CLI, first add `AGENTS.md` to `context.fileName` in its settings. So far we've only tried the kit with Claude Code.

## Without Claude

```
git clone https://github.com/nikola63982369/paper-collage-video
node paper-collage-video/plugins/paper-collage/scripts/new_project.mjs my-clip
cd my-clip
npm install
npm run render
```

This renders the sample clip, which has Thai text, to `out/paper_collage.mp4` and checks that the file will play on phones. To start from the restaurant project instead, add `--example bangkok-thai-food` to the `new_project.mjs` command.

You can change the text, the timing and any piece from the library in one file, `src/data/storyboard.ts`. A new picture also needs an entry in `src/data/pieces.ts` and its source in `src/data/credits.ts`.

| Command | What it does |
|---|---|
| `npm run dev` | Opens a preview in your browser, where you can scrub through the clip |
| `npm run sheet` | Puts the cover and every scene into one picture, `out/sheet.jpg` |
| `npm run strip` | Shows six moments of every scene in `out/strip.jpg` |
| `npm run storyboard`, then `npm test` | Checks that people have time to read the text, that it stays inside the safe area, that photos are credited, and that every number on screen has a source in `facts.json` |
| `npm run qa` | Runs the three checks above in one go |
| `npm run render` | Renders the clip and checks the file |
| `npm run render:workspace` | Renders the version with a BEFORE / AFTER frame around it |
| `npm run photos "coffee cup"` | Finds free photos you're allowed to use, each with its credit line |
| `npm run photos background "night sky"` | Finds only photos that are large enough to fill the screen |
| `npm run clips` | Gets the video clips in `raw_fg/` ready to be a layer |
| `npm run voice` | Turns the recordings in `raw_voice/` into a voiceover with captions |
| `npm run handoff` | Saves the picture and the sounds separately, with a timeline for an editing program |
| `npm run cut talk.mov` | Lists the parts of a recording in which someone talks. `npm run cut cut_list.json` turns the list into a timeline and captions |

Rendering doesn't use Python. You need it only to cut out photos, draw new pieces, make new sounds, change the font of the big words, or redraw the BEFORE sketch for your own clip. The model that cuts out photos takes about 10 GB of memory. If the photo has a plain white background, `python scripts/remove_bg.py --white` does the job without the model.

## Where your data goes

Rendering, cutting, file checks, voice, captions and clips are all handled on your computer. These are the only steps that go online:

| When | What happens |
|---|---|
| You use it in Claude Code | Your text and any pictures Claude looks at are sent to Claude as usual, and Claude searches the web for facts about your topic |
| You run `npm install`, or render for the first time | The programs it needs are downloaded |
| You run `npm run dev` | It asks npm whether there's a newer version of Remotion, and asks Remotion's site (bugs.remotion.dev) about known bugs in the version you have |
| You set up photo cut-outs | Python packages and a model of about 1 GB are downloaded |
| You cut footage with `cut` | A speech model of about 600 MB is downloaded once. The recording itself isn't uploaded, unless you choose to use Cardboard. But Claude reads what is said in it and looks at some of its pictures, so those are sent to Claude |
| You search for photos | Your search words go to Openverse and Wikimedia Commons. Small previews of the results are downloaded, and so is the photo you pick, from the sites that host them |
| You make a page with `share` | The clip goes online as a link only after you say yes. The page loads a font from Google Fonts when someone opens it |

## Licenses

- **Remotion has its own license.** It's free for individuals, nonprofits and companies of up to 3 people. Larger companies need to buy a [Company License](https://www.remotion.dev/docs/license). Government bodies, educational institutions, commercial subsidiaries and trade associations need written permission from Remotion before they use the free license.
- **The code, drawn pieces, music and sound effects** are under the [MIT License](LICENSE). You can use the pieces, music and sounds in your own videos and pictures without giving credit or including the license text.
- **The fonts** are under the SIL Open Font License 1.1.
- **The photos in the restaurant example** belong to the people who took them. They're shared under CC BY or CC0, or are in the public domain. If you reuse them, give credit as listed in [CREDITS.md](plugins/paper-collage/examples/bangkok-thai-food/CREDITS.md).

The full list is in [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).

## Changing and testing the kit

```
node plugins/paper-collage/scripts/new_project.mjs /tmp/try
cd /tmp/try && npm install && npm test
```

If you change the file checker, the photo finder, the paper texture over the clip, the messages or the tests themselves, run `npm run test:kit` in that project too. The tests for the project maker and the player page are in `tests/`. To run them, install ffmpeg first, then run `node --test tests/*.test.mjs` from the repository folder.

People who already have the plugin get your change only if you raise `version` in `plugins/paper-collage/.claude-plugin/plugin.json`.

To report a problem or suggest a change, [open an issue](https://github.com/nikola63982369/paper-collage-video/issues) or send a pull request.
