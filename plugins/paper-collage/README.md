# Paper Collage

Type a topic and get a finished vertical 9:16 paper-collage video as an MP4. You need Claude Code and Node.js 22 or later. In a terminal, run `claude` and paste this line:

```
/plugin install paper-collage --marketplace nikola63982369/paper-collage-video
```

- `/paper-collage:make topic` looks up the facts, writes the storyboard, picks the pictures, checks every scene and renders the clip.
- `/paper-collage:check file.mp4` finds out why an MP4 won't play on a phone and makes a copy that will.
- `/paper-collage:share file.mp4` builds a web page where people can play and download the clip.

`check` and `share` need ffmpeg. Either install it on your computer, or run them from a clip folder where you've already run `npm install`. Cutting out photos and drawing new pieces takes Python 3.10 or later.

`template/` is the Remotion project that `make` copies for each new clip. It comes with 63 paper pieces drawn by code, plus music and sound effects. `examples/` holds a restaurant clip built mostly from real photos.

## Where your data goes

Rendering and file checks happen on your computer. When you use the plugin in Claude Code, your text and any pictures Claude looks at are sent to Claude as usual, and Claude searches the web for facts about your topic. Beyond that, these are the only steps that go online:

- `npm install` and the first render download the programs they need.
- `npm run dev` asks npm whether there's a newer version of Remotion, and asks Remotion's site (bugs.remotion.dev) about known bugs in the version you have.
- Setting up photo cut-outs downloads Python packages and a model of about 1 GB.
- A photo search sends your search words to Openverse and Wikimedia Commons. It downloads small previews of the results, and then the photo you pick, from the sites that host them.
- `share` puts a clip online as a link only after you say yes. The page it makes loads a font from Google Fonts when someone opens it.

## Licenses

The code, drawn pieces, music and sound effects are under the MIT License. You can use the pieces, music and sounds in your own videos and pictures without giving credit or including the license text. The fonts, the example photos and Remotion keep their own licenses, listed in [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).

Remotion is free for individuals, nonprofits and companies of up to 3 people. Larger companies need to buy a license. Government bodies, educational institutions, commercial subsidiaries and trade associations need written permission from Remotion before they use the free license.
