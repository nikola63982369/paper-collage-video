---
name: cut
description: 'Cut recorded footage into a finished edit with free tools: transcribe it on the computer, take out pauses, filler words and bad takes, put the best parts in order, plan the B-roll, and write a timeline and captions that open in DaVinci Resolve, the free edition included. Use when someone has video recordings to edit (a talking head, an interview, a lesson, a podcast, a vlog, a livestream, an event) for YouTube, TikTok, Reels or Shorts, in Thai or English, or mentions a rough cut, dead air, a cut list, FCPXML, DaVinci Resolve or Cardboard, even if they don''t name this command.'
argument-hint: recording.mov or a folder
---

# Cut footage into a video

What the user gave you: $ARGUMENTS

You do the cutting, and the user finishes the video in a program where they can see and hear it. The job is done when two files are there and the user knows what to do with them: `rough_cut.fcpxml`, a timeline that DaVinci Resolve opens, and `captions.srt`. The recordings stay where they are. They're never changed or copied, so the video comes out in full quality.

Many users don't write code. Talk to them in their own language, keep them posted in short lines, and make the editing decisions yourself. If there is no recording, and they want a clip made from a topic, that's `/paper-collage:make`.

## 1. Set up

Check `node --version` (22 or later) and `ffmpeg -version`. If something is missing, [references/editors.md](references/editors.md#install) has the commands to install it. On Linux, the free edition of DaVinci Resolve can't open what most phones and cameras record, so read [what to do about that](references/editors.md#on-linux) before you start.

Every video gets a folder of its own. Make the parts that are missing, and ask the user to put their recordings into the first one:

| Folder | What goes in |
|---|---|
| `01_RAW` | The recordings |
| `02_BROLL` | Clips that go on top of them |
| `03_AUDIO` | Music and sound effects |
| `04_FINAL_RENDER` | The finished video |

Recordings that are somewhere else already, such as on an external drive, can stay there. The command takes any path.

Ask what you can't know, all in one go: where the video will be posted, roughly how long it should be, and whether the user wants to approve the cut before you go on. TikTok, Reels and Shorts are vertical, 1080 x 1920. If they don't say, keep the shape of the footage. Tell them that you'll read what is said and look at some pictures of the recording, so both are sent to Claude, while the file itself stays on their computer.

Then look at the footage. This puts 20 moments of a recording into one picture. Change `1/30` (one picture every 30 seconds) to suit its length:

```
ffmpeg -v error -y -i 01_RAW/talk.mov -vf "fps=1/30,scale=480:-2,tile=5x4" -frames:v 1 look.jpg
```

If wide footage has to become a vertical video, only the middle third of the picture is left. If the person isn't in it, tell the user now that they'll have to move the picture in DaVinci Resolve, and don't zoom in on those parts. Delete `look.jpg` when you're done.

A recording of an hour or more takes long to transcribe. Ask the user which part matters, and let them trim it first ([LosslessCut](references/editors.md#which-tool-for-what) does that in seconds, without losing quality).

## 2. Get the words

You choose by reading, so you need to know what is said and when. Take the first of these that's possible:

1. **A transcript that's there already:** `talk.srt` or `talk.json` next to `talk.mov`.
2. **Cardboard,** if you have its tools, the recording is in one of its projects, and the user agrees. It uses up credits, which the free plan gives only once, and auto-editor below costs nothing. Have it transcribe the recording, and save the time of every word as `01_RAW/talk.json`, in seconds from the start of the recording: `[{ "word": "Hello", "start": 0.42, "end": 0.8 }]`. Don't export the video there. The free plan has three exports in all, with a watermark.
3. **auto-editor.** It transcribes on this computer, and nothing is uploaded:

   ```
   auto-editor whisper 01_RAW/talk.mov ggml-large-v3-turbo-q5_0.bin -l th --split-words -o 01_RAW/talk.json
   ```

   `-l` is the language, such as `th` or `en`. The times in the file are thousandths of a second. The program and the model it needs are in [references/editors.md](references/editors.md#transcripts). It can take as long as the recording itself, so run it in the background.
4. **Neither.** Go on without. The pauses are found all the same, but you can't tell the parts apart by what is said, and there will be no captions. Ask the user which parts are good.

## 3. Make the first list

```
node "${CLAUDE_PLUGIN_ROOT}/template/scripts/cut.mjs" 01_RAW
```

Run it in the folder of the video. It takes single recordings as well, and it saves `cut_list.json` there, with everything that's said, in parts, without the pauses longer than 0.4 seconds. For a fast clip, put `0.3` at the end. The list looks like this:

```json
{
 "project_name": "talk",
 "fps": 29.97,
 "width": 3840,
 "height": 2160,
 "assets": [
  {"id":"talk","file":"01_RAW/talk.mov"}
 ],
 "a_roll": [
  {"asset_id":"talk","start":2.42,"end":7.9,"text":"Good coffee starts with fresh beans."}
 ],
 "b_roll": []
}
```

**Then find out what is really said.** When someone stops in the middle of a sentence and says it again, recognizers often write it only once. The list then spreads it over both takes, so it reads well and still has the slip in it. This transcribes the parts that aren't whole sentences one at a time, and corrects their text in the list:

```
node "${CLAUDE_PLUGIN_ROOT}/template/scripts/cut.mjs" hear ggml-large-v3-turbo-q5_0.bin th
```

It needs auto-editor. In Thai, which has no full stops, it goes through all the parts. Each one takes a few seconds, or up to half a minute on a slow computer, so run it in the background and wait for it before you change the list. With more than about 50 parts, choose the ones to keep first ([step 4](#4-edit-it)), and then run it for those. You can also use the small model, or put the numbers of the parts that matter at the end (`hear ggml-large-v3-turbo-q5_0.bin th 4 5 12`).

It shows the old and the new text of every part it corrects. The new one has the right words, and the old one is often spelled better. Two more things can come up:

- **"Stays as it is":** both texts say almost the same, so the list keeps its own. Compare the two all the same, because a single letter can turn "can't" into "can".
- **"Takes longer to say than its words need":** the sentence may be begun twice within that part. Make two parts of it that meet at one of the pauses it names, and run `hear` again with the numbers of both.

Without auto-editor, ask the user to listen to the parts that share a sentence with the one before or after them.

## 4. Edit it

This is the real work. Read all the parts the way an editor would, then change the list. The order in `a_roll` is the order of the video.

- **Take out** repeated takes (keep the last complete one, or the livelier one), false starts, words to the crew, and anything that leads away from the point. A part that has no text, or is shorter than a second, is usually a breath, a noise or an "um".
- **Take out filler words** inside a part by making two parts of it: one ends before the word, the other starts after it. In English the transcript has the times. In Thai it has only those of whole phrases, so transcribe a second or two around the word by itself to find it, or leave it in and tell the user where it is. A cut that falls into a word is moved to the quietest moment close by, so you don't need to be exact to the hundredth. Speech recognizers leave most filler words out, so say that some may be left.
- **Open with the strongest sentence,** even if it was said last. People decide within a few seconds whether they stay.
- **Leave a pause that does something,** such as the one before a punch line. Put its two parts together again: the start of the first, the end of the second.
- **Keep what the person means.** Don't put halves of sentences together into something they never said, and don't take out a "not", a condition or a doubt.
- **Hide the jumps.** When two parts of the same take follow each other, the picture jumps. Give every second one `"zoom": 1.12`, or cover the cut with B-roll.
- **Correct the text** where names and words were misheard. The captions are made from it.

| Setting of a part | What it does |
|---|---|
| `start`, `end` | Seconds in the recording |
| `text` | What is said. Without it, the part has no captions |
| `zoom` | `1.12` shows the picture 12% larger |
| `fit` | `true` shows a picture of another shape as a whole, with bars. Otherwise it fills the screen and loses its edges |

For a vertical video, set `"width": 1080, "height": 1920`.

Tell the user how long the video was and is now, what you took out and why, and what comes when, in one short line per part. If they want to approve the cut, wait for their answer.

## 5. Plan the B-roll

Use it where a picture says more than the face does: a number, a place, a product, a step, a name. Make a table with the words it goes with, what is seen, where it comes from and how many seconds it stays. **Show it to the user and wait for a yes** before you make or download anything, because it takes their time and uses up what they get for free.

| What it shows | Where it comes from |
|---|---|
| The real thing | The user's own clips and photos. Ask for them first |
| Numbers, steps, big words, a drawn scene | A clip from this kit, made with `/paper-collage:make` |
| A chart, a website, an app | HyperFrames |
| Places, food, people | Pexels or Pixabay |
| Something nobody can film | Google Vids, which makes a few AI videos a month for free |

[references/editors.md](references/editors.md#which-tool-for-what) says what is free about each of them. Save the clips in `02_BROLL`, look at every one before you use it, and note where it came from and under which license. If a picture stands in for the real thing, say so on screen.

Add each clip to `assets`, and say in `b_roll` when it comes in:

```json
"assets": [ …, { "id": "chart", "file": "02_BROLL/chart.mp4" } ],
"b_roll": [ { "asset_id": "chart", "over": 4.5, "duration": 3 } ]
```

`over` is a moment in the recording, in seconds, the same as `start` and `end` in `a_roll`. The clip comes in when that moment plays, so it stays with its words when you change the cut. If you take those words out, the command says so. With more than one recording in `a_roll`, add which one you mean: `"over_id": "talk"`.

| Setting of a clip | What it does |
|---|---|
| `over` | The moment in the recording at which it comes in. If you use that moment twice, it comes in the first time |
| `timeline_start` | In place of `over`: the moment on the finished video, whatever is said there |
| `start`, `duration` | How many seconds of its beginning to skip, and how long it stays |
| `mute` | `false` lets it be heard |
| `lane` | `2` puts it on a track above the others, for two clips at the same time |
| `zoom`, `fit` | The same as for a part |

## 6. Make the timeline

```
node "${CLAUDE_PLUGIN_ROOT}/template/scripts/cut.mjs" cut_list.json
```

`rough_cut.fcpxml` and `captions.srt` are saved next to the list. If something in the list is wrong, the command names every mistake and writes nothing. Correct the list and run it again. Read the notes at the end as well: they say what the free edition of DaVinci Resolve can't export, which recordings lose their edges, and which are in HDR and need a setting for their colors.

Read `captions.srt` once from start to end, to find missing words and doubled sentences. It shows the text of the list, not the sound, so a part that wasn't transcribed by itself can still hold a slip. Correct mistakes in the `text` of `cut_list.json` and not in `captions.srt`, because every run writes a new `captions.srt` over the old one.

## 7. Over to DaVinci Resolve

You can't do this part, because the free edition can't be controlled from outside. Give the user these steps in their language, with the real names of their files:

1. Make a new project. Before you add anything, choose File > Import Timeline (Shift-Command-I on a Mac, Ctrl-Shift-I on Windows) and pick `rough_cut.fcpxml`. Leave the boxes in the window checked. If it asks where the recordings are, choose the folder with `01_RAW` in it.
2. Right-click in the Media Pool, choose Import Subtitle and pick `captions.srt`. Then right-click it there and choose "Insert Selected Subtitles to Timeline Using Timecode". That puts every line where it belongs.
3. If the person isn't in the middle of a vertical video, click a clip, open the Inspector and change Position X until they are. Do the same for the other clips.
4. Add the music from `03_AUDIO`, and finish the picture and the sound.
5. On the Deliver page, export an MP4 (H.264) to `04_FINAL_RENDER`.

The details are in [references/editors.md](references/editors.md#in-davinci-resolve), with a checklist for the finish. Read it and pass on what this video needs. For vertical 4K, which the free edition doesn't export by itself, read [the part on that](references/editors.md#vertical-4k) before step 6.

## 8. Check the finished video

When the user has exported it:

```
node "${CLAUDE_PLUGIN_ROOT}/template/scripts/check_video.mjs" 04_FINAL_RENDER/video.mp4
```

`PASS` means that phones can play it. The line also says how loud it is, and between −16 and −14 LUFS is right for phones.

If it says `FAIL`, run it again with `--fix` in front of the name. That makes a second file and leaves the original alone. When only the index is at the end of the file, which is common in exports from editing programs, the copy is put in order and looks exactly the same. A 4K file always gets a `FAIL` for its size. That doesn't matter for YouTube, and the copy is a lighter one in 1080p for phones and chat apps.

## What to tell the user at the end

- where the timeline and the captions are, how long the video was before and is now, and how many cuts it has
- what you took out that they may miss, and which names in the captions to check
- where the B-roll came from, and the credits it needs
- that you haven't seen the timeline in DaVinci Resolve, so they should watch it once from start to end before they export

When they ask for changes, edit `cut_list.json` and do step 6 again. Clips that use `over` move along with their words. Look up the ones with `timeline_start` in the new `captions.srt`, and correct them. Importing the new timeline makes a second one in Resolve and doesn't touch the first, so work they've already done there has to be copied over. Settle the cut first, and do the finish after that.
