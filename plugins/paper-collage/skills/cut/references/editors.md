# Free tools, Cardboard and DaVinci Resolve

Contents: [The free route](#the-free-route), [Install](#install), [Transcripts](#transcripts), [Which tool for what](#which-tool-for-what), [Connect Cardboard](#connect-cardboard), [In DaVinci Resolve](#in-davinci-resolve), [On Linux](#on-linux), [Vertical 4K](#vertical-4k), [A clip from this kit in an editing program](#a-clip-from-this-kit-in-an-editing-program), [Let Claude control DaVinci Resolve](#let-claude-control-davinci-resolve), [When something goes wrong](#when-something-goes-wrong)

What the tools cost and what their menus are called was checked on the makers' own pages in December 2026. The people who make this kit had neither a Cardboard account nor DaVinci Resolve at hand. They checked the timelines against Apple's definition of the format, had another program (OpenTimelineIO) read them, and put videos together from what it read. So if something in Resolve looks different from what's written here, trust Resolve.

## The free route

```mermaid
flowchart LR
  raw["01_RAW<br>your recordings"] --> words["What is said, and when<br>auto-editor or Cardboard"]
  words --> list["cut_list.json<br>Claude picks the parts"]
  broll["02_BROLL<br>this kit, HyperFrames,<br>stock footage, Google Vids"] --> list
  list --> files["rough_cut.fcpxml<br>captions.srt"]
  files --> resolve["DaVinci Resolve, free<br>picture, sound, music"]
  raw -. "read from your disk, in full quality" .-> resolve
  resolve --> done["04_FINAL_RENDER<br>checked for phones"]
```

Every tool does what it's best at, and the footage itself never goes through an upload or a second compression on its way to DaVinci Resolve.

## Install

Only Node.js and ffmpeg are always needed.

**macOS,** with [Homebrew](https://brew.sh):

```
brew install node ffmpeg auto-editor
brew install --cask losslesscut
```

**Windows,** in PowerShell. Open a new window afterwards, or the commands aren't found:

```
winget install -e --id OpenJS.NodeJS.LTS
winget install -e --id Gyan.FFmpeg
winget install -e --id ch.LosslessCut
```

auto-editor isn't in there. Download its program from the Releases page that [auto-editor.com/installing](https://auto-editor.com/installing) links to, rename it to `auto-editor.exe`, and put it into the folder of your video. In that folder it's called `.\auto-editor`. Windows and macOS may warn about an unknown developer, because the program isn't signed.

**Linux:** install ffmpeg with your package manager, and Node.js 22 or later from [nodejs.org](https://nodejs.org). Download auto-editor from the same Releases page, rename it to `auto-editor`, put it into the folder of your video and run `chmod +x auto-editor` there. In that folder it's called `./auto-editor`. The one that apt installs is very old. DaVinci Resolve has [limits of its own on Linux](#on-linux).

**DaVinci Resolve** comes from [Blackmagic Design](https://www.blackmagicdesign.com/products/davinciresolve). "DaVinci Resolve" is the free edition, and "DaVinci Resolve Studio" is the paid one.

The folders for a video, all at once: `mkdir 01_RAW 02_BROLL 03_AUDIO 04_FINAL_RENDER`. In PowerShell, put commas between them.

## Transcripts

auto-editor uses Whisper, which needs a model. Download one, once, into the folder of the video:

```
curl -L -o ggml-large-v3-turbo-q5_0.bin https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-large-v3-turbo-q5_0.bin
```

On Windows, write `curl.exe`. The file is 574 MB. There is a smaller one of 190 MB, `ggml-small-q5_1.bin`, but it misspelled a lot of Thai when we tried it, and the large one hardly any. For the next video, move the model into its folder (on Windows `auto-editor.exe` as well), or write its full path in the command. You don't need to download it again.

```
auto-editor whisper 01_RAW/talk.mov ggml-large-v3-turbo-q5_0.bin -l th --split-words -o 01_RAW/talk.json
```

- Without a fast graphics card, the large model takes about as long as the recording, and the small one a third of that.
- `--prompt "Wattana Panich, Khao San Road"` helps it spell names. With a few filler words in it, it may write down more of them.
- In English it saves the time of each word, and in Thai of each phrase between two spaces. Both are close enough, because the cut command listens for the pauses itself.
- A sentence that was said twice often comes out only once, because Whisper hears half a minute at a time. `cut.mjs hear` in [step 3](../SKILL.md#3-make-the-first-list) finds most of them.
- If a quiet recording gives an empty transcript, add `-t 0.005`. auto-editor passes over anything softer than 0.04 of the loudest sound a file can hold.
- `-o 01_RAW/talk.srt`, without `--split-words`, gives subtitles instead. The cut command reads those too, but there are fewer times in them, so a part may get a few words of the next one.
- On macOS 26 and later, `apple` in place of the model uses the one that comes with macOS, and nothing has to be downloaded. We haven't tried it.
- If you only want the pauses gone, auto-editor does that alone: `auto-editor talk.mov --margin 0.2s --export resolve`

## Which tool for what

| Tool | Use it for | What's free |
|---|---|---|
| [LosslessCut](https://losslesscut.app/) | Trimming hours of footage first. It takes seconds and doesn't touch the quality, but a cut begins at the keyframe before the place you chose, up to a few seconds early | All of it, from its own site. The app stores charge for it |
| [auto-editor](https://auto-editor.com) | Transcripts on your own computer | All of it |
| [Cardboard](https://www.cardboard.ai/pricing) | Finding words and scenes in footage by asking for them | The Lite plan in the Mac app, with credits you get once. It has three exports in all, with a watermark, so let Resolve do the export |
| This kit | Animated clips with numbers, steps, big words and drawn scenes, and the cut list | All of it, apart from [Remotion's license](https://www.remotion.dev/docs/license) for larger companies |
| [HyperFrames](https://hyperframes.heygen.com/) | Charts, websites and app screens, made from HTML | All of it, for companies too (Apache 2.0). `npx skills add heygen-com/hyperframes` gives Claude the instructions for it, and `npx hyperframes telemetry disable` stops it from sending usage data |
| [Google Vids](https://blog.google/products-and-platforms/products/workspace/google-vids-updates-lyria-veo/) | AI video of something nobody can film, made with Veo 3.1 | 10 videos a month with a Google account. The same model costs money in Google AI Studio and the Gemini API |
| [Pexels](https://www.pexels.com) and [Pixabay](https://pixabay.com) | Real places, food and people | All of it. Read the license of the clip, and don't suggest that the people in it recommend something |
| DaVinci Resolve | Color, sound, music and the export | Up to 3840 x 2160 at 60 frames a second, without a watermark as long as you leave out the effects of the Studio edition |

## Connect Cardboard

This lets Claude read what is said in the footage of a Cardboard project. It isn't needed for the free route.

1. Open [claude.ai/customize/connectors](https://claude.ai/customize/connectors) and look for Cardboard in the directory. If it isn't there, choose Add custom connector, name it Cardboard and paste this address: `https://mcp.cardboard.ai/claude`. ([Cardboard's own instructions](https://docs.cardboard.ai/mcp))
2. Choose Connect, sign in with your Cardboard account, and allow Claude to use it. There is no key to copy.
3. In a chat, check that Cardboard is turned on in the menu for connectors. In a team, an owner may have to add it first.

Claude Code uses the connectors of the Claude account you're signed in with. Start it again, and `/mcp` lists Cardboard. ([Details](https://code.claude.com/docs/en/mcp#use-mcp-servers-from-claude-ai))

The address is for Claude and not for a browser. If you open it, it says "Missing Authorization header", which is right. The address that ends in `/mcp` is the one for ChatGPT.

Files you attach to a chat don't reach Cardboard. Ask for its upload card, and pick the footage there.

## In DaVinci Resolve

**Import the timeline**

1. Make a new project, and don't add anything yet. The frame rate of a project is locked as soon as there is something in it.
2. Press Shift-Command-I, or Ctrl-Shift-I on Windows, and pick `rough_cut.fcpxml`. In the menu it's under File > Import Timeline, in older versions under File > Import. If there are several entries, take the one with XML in its name.
3. Leave these boxes checked: "Automatically set project settings", "Automatically import source clips into media pool" and "Use sizing information". The last one brings in the zooms.
4. If it can't find the recordings, for example because they're on another drive now, it asks for their folder.
5. If the cut command said that the footage is HDR, which is how many phones film, open Project Settings > Color Management. Set the color science to DaVinci YRGB Color Managed, and leave Automatic Color Management checked, with SDR as its processing mode. Without that, the colors look wrong, and no amount of correcting makes them right.

**Captions**

Right-click in the Media Pool, choose Import Subtitle and pick `captions.srt`. Then right-click it there and choose "Insert Selected Subtitles to Timeline Using Timecode". If you drag it to the timeline yourself, the first caption lands where you drop it, so all of them may be late. To change how they look, click one and open the Inspector.

**A checklist for the finish.** All of it works in the free edition.

- Watch it once from start to end, with sound. Fix cuts where you hear half a breath or the picture jumps.
- If wide footage became a vertical video and the person isn't in the middle, move the picture: click a clip, open the Inspector and change Position X. To give the other clips the same position, click this one and press Command-C (Ctrl-C on Windows), select the others, choose Edit > Paste Attributes, check the position and click Apply.
- Even out the voice: turn on Dialogue Leveler in the Inspector or on the track.
- Put the music on a track of its own, and pull it down until every word is easy to understand.
- Correct one clip first, brightness and white balance, and copy that to the others in the same way, with the box for the color checked.
- Then give the whole video one look: on the Color page, switch the Node Editor from Clip to Timeline, and put a LUT there. A LUT is a file with a color recipe. Half of its strength is often enough.
- Keep captions and faces away from the places where the app puts its buttons: the top, the right edge, and the bottom quarter of a vertical video.
- Turn on the Limiter for the whole mix in the Mixer of the Fairlight page, at −1 dB.

**Export**

On the Deliver page, choose the H.264 Master preset, MP4, and the size and the frame rate of the timeline. Limit the bitrate ("Restrict to"): 8000 Kb/s for 1080p and 45000 for 4K ([YouTube's recommendations](https://support.google.com/youtube/answer/1722171)). At 50 or 60 frames a second, YouTube recommends half as much again. For chat apps and mobile connections, stay at 8000 all the same. For captions in the picture, turn on Export Subtitle and "Burn into video". Otherwise, upload `captions.srt` to YouTube.

Check the file with `/paper-collage:check`, which also says how loud it is. If it's −20 LUFS and you want −15, make the voice and the music 5 dB louder on their own tracks and export again. Don't use the fader of the whole mix for that, because it comes after the Limiter and lifts the peaks over its limit.

**What needs the Studio edition:** sizes over 3840 x 2160, more than 60 frames a second, Voice Isolation, video noise reduction, Film Grain, Motion Blur, Magic Mask, Smart Reframe, Speed Warp, and subtitles made from the sound. If you use one of the Studio effects in the free edition, a watermark covers the picture. On Windows, the free edition exports H.264 without the help of the graphics card, which takes longer. ([Features](https://documents.blackmagicdesign.com/SupportNotes/DaVinci_Resolve_Studio_21_Features.pdf) and [formats](https://documents.blackmagicdesign.com/SupportNotes/DaVinci_Resolve_21_Supported_Codec_List.pdf) of both editions)

## On Linux

There, the free edition can neither open nor export H.264 and H.265, which is what phones and most cameras record, and no edition reads AAC sound. Do the part in DaVinci Resolve on a Mac or a Windows computer. Or convert the recordings before you make the list, which makes them much larger:

```
ffmpeg -i talk.mp4 -c:v prores_ks -profile:v 3 -pix_fmt yuv422p10le -c:a pcm_s16le talk.mov
```

Then move the old files out of `01_RAW`, or everything that's said comes twice in the list.

For the same reason, the export can't be an H.264 file. Export a QuickTime file with DNxHR HQX 10-bit and Linear PCM sound, and turn that into an MP4: `ffmpeg -i export.mov -c:v libx264 -crf 18 -g 48 -pix_fmt yuv420p -c:a aac -b:a 320k -movflags +faststart video.mp4`

## Vertical 4K

1080 x 1920 is what TikTok, Reels and Shorts show, so use it unless the user asks for more. The free edition exports pictures up to 2160 high, and vertical 4K is 3840 high. There is a way around that, in which the video lies on its side while you edit it:

1. In `cut_list.json`, set `"width": 2160, "height": 3840` and `"vertical_4k_hack": true`, and make the timeline. It's 3840 x 2160, with every clip turned.
2. Finish it in Resolve, but leave out the captions and any text, because they would stand across the picture.
3. Export it at 3840 x 2160, and turn it upright: `node "${CLAUDE_PLUGIN_ROOT}/template/scripts/cut.mjs" upright export.mp4`
4. Upload `captions.srt` with the video, or add the captions in the app.

Turning compresses the video once more, at a high quality. Writing only a note into the file that says "turned" would be faster, but not every app reads it.

## A clip from this kit in an editing program

In the folder of the clip:

```
npm run handoff
```

`out/handoff` then holds the picture in high quality (ProRes, about 16 MB a second), the voice, the music and the effects as separate files, the captions, and `timeline.fcpxml`, which puts them on top of each other with a marker for every scene. Import it like the timeline above, but leave out `captions.srt`, because the captions are in the picture already. That file is for YouTube. To add them in the editing program instead, set `captions: false` in `FILM` (`src/data/storyboard.ts`) and run `npm run handoff` again. Now the music can be changed or turned down without rendering the clip again.

To use the clip as B-roll in a longer video, add `out/handoff/picture.mov` to the assets of the cut list. It's 24 frames a second, so set `"fps": 24` if the clip matters more than the footage. Otherwise its movement can stutter a little.

The other way around works as well: put a piece of finished video into `raw_fg/` of a clip and run `npm run clips`, and it becomes a layer ([pictures.md](../../make/references/pictures.md)).

## Let Claude control DaVinci Resolve

Since version 21.1, DaVinci Resolve Studio connects to Claude, Claude Code and ChatGPT Codex by itself: File > Setup AI Assistants ([report](https://digitalproduction.com/2026/09/08/resolve-21-1-adds-mcp-and-finally-gets-presets/)). The free edition doesn't have that, and since 21.1 it doesn't run Python scripts from outside either, so community programs that control Resolve need Studio as well. For the free edition, the timeline file is the way in.

## When something goes wrong

| What you see | Cause and fix |
|---|---|
| `needs a correction, so nothing was written` | The lines below it name every mistake in the list. Correct them and run the command again |
| `nothing but silence or noise in it` | The recording is very quiet, or a noise as loud as the voice goes on all the time. Write the parts to keep into the list yourself |
| `There is no transcript next to it` | The transcript has to have the same name as the recording (`talk.json` or `talk.srt` for `talk.mov`) and be in the same folder. Delete the list, and make it again |
| `There are no words with times in` | The transcript is only text. Have the recording transcribed again, with times |
| `goes over … so it was cut out` | The words that this clip on top belongs to are gone. Give it another moment of the recording, or take it out of `b_roll` |
| `so movement may stutter` | The footage and the timeline run at different speeds. Use the speed that the message names, unless most of the footage has the other one. If it names none, there is no better one |
| `This build of auto-editor has no whisper support` | It comes from a package that left it out. Use the program from [auto-editor.com/installing](https://auto-editor.com/installing) |
| Clips are red in Resolve, or say "Media Offline" | It doesn't find the recordings. Select them in the Media Pool, right-click, and choose "Relink Selected Clips" |
| The colors look pale or harsh in Resolve | The footage is HDR. See step 5 of [the import](#in-davinci-resolve) |
| The captions come too late in Resolve | They were dragged to the timeline. Undo that, and insert them by timecode |
| The video says something twice, but the captions don't | The recognizer wrote the sentence once. Run `cut.mjs hear` ([step 3](../SKILL.md#3-make-the-first-list)) with the number of that part. If it still says that the part is right, make two parts of it where the sentence begins again. Then take out the one you don't want |
| A part begins or ends in the middle of a word | Change its `start` or `end` by 0.2 seconds and make the timeline again, or drag the edge of the clip in Resolve |
