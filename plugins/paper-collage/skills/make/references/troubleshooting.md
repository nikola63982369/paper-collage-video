# When something goes wrong

Read the error message to the end first. Most messages say plainly what the cause is. Fix the cause, and don't switch off a test or the file check.

## Installing and rendering

| What you see | Cause and fix |
|---|---|
| `npm install` fails, or `Unsupported engine` | Node.js is older than 22. Install the LTS version from https://nodejs.org |
| The first render hangs or can't download something | Remotion is downloading the browser it draws with, which happens once per clip folder. Try `npx remotion browser ensure`. If a company network blocks it, allow the sites listed at https://www.remotion.dev/docs/miscellaneous/chrome-headless-shell |
| `Failed to launch the browser process` on Linux or WSL | System libraries are missing. Install the ones listed at https://www.remotion.dev/docs/miscellaneous/linux-dependencies |
| The computer freezes or runs out of memory, or `Target closed` | Too many frames are being drawn at once. Run `npm run render -- --concurrency=2`, and if that's still too much, use 1 |
| In PowerShell, the part after `--` does nothing (`npm run still -- --frame=44` shows frame 0) | An older npm loses the two dashes there. Update Node.js to 22.18, 24.3 or newer, or put the dashes in quotes: `npm run still "--" --frame=44` |
| `FAIL … fully painted` or `FAIL … a part of an earlier frame` | The computer was too busy during the render. Some frames have a strip of bare background or of an older picture in them, and the clip seems to flash. Close other programs and render again with `--concurrency=1`. That draws one frame at a time, so it's slower |
| `FAIL … flashes more than three times within a second` | Fast flashes can cause seizures. Leave out one of the hits (`impactAt`), or let a smaller part of the picture blink |
| `Note: the sound is quiet` | The clip will seem faint next to others. Raise `musicVolume`, then run `npm test`, which tells you when it's too much |
| A picture doesn't show, `404` | The file name in `src` doesn't match the one in `public/`. Upper and lower case matter |
| A command can't find a file that exists (mostly on Windows) | Move the project to a folder with an English name and a short path, outside OneDrive, such as `C:\clips\my-clip` |

## The clip won't play on a phone

This happened with a real file. The first clip made in this style was 49 MB and peaked at 34 Mbps, and phones couldn't open it. The paper texture changes every 2 frames, and nothing limited the encoder's bitrate. The template now keeps it in check in `remotion.config.ts`, so don't remove `-maxrate` or `setGopSize`.

`npm run render` checks for you that the file is H.264 yuv420p with AAC sound, no larger than 1080×1920, has its index at the start (so it plays as soon as you tap it), has a keyframe every 2 seconds, and stays within a bitrate phones can handle.

Files from other programs can be checked and repaired too, with `/paper-collage:check file.mp4`.

If a file passes and still won't play, the way it was sent is usually to blame. Some chat apps don't play large files inside the chat. Send the clip as a file, or make a web page with `/paper-collage:share`.

## Clips and recordings

| What you see | Cause and fix |
|---|---|
| `raw_voice/… should have … lines, but it only has … pauses` | The pauses in `all.m4a` are too short or missing. Read it again with half a second after each line, or record every scene by itself |
| A scene begins or ends with words of its neighbor | A pause inside a line is as long as the ones between the lines, so `all.m4a` was cut there. Record that line by itself and put it next to `all.m4a` under the name of its scene |
| `The kit works out the times itself` | The JSON file with the word times belongs to another recording, or has no word times in it. The start of the message says which. The clip still works |
| `was made from the recording you had before` | You recorded again, but `all.json` still has the old word times. Make it again from the new recording, or delete it |
| `The sound of … can't be read` | This kit can't open Apple Lossless, AIFF, WMA and AMR. Save the recording as M4A (AAC), MP3 or WAV |
| Captions come a little early or late | Put a JSON file with exact word times next to the recording ([motion-sound.md](motion-sound.md#a-voice)) |
| `damaged or not a clip` | The file didn't finish downloading, or isn't a video. Export it again as MP4 |
| `so it can't start at …` or `so it can't start there` | The new clip is shorter than the one before, and the start you chose for that one was remembered. Run `npm run clips street 0` with the name of your clip |
| A clip that should be see-through has a black or white background | It was exported without transparency. MP4 can't hold any. Use `.webm` (VP8 or VP9) or ProRes 4444 |

## A clip made with an older version of the kit

Every clip folder has its own copy of the code. Updating the plugin doesn't change it, so a command named in these guides may be missing there. For a small change, keep working in that folder. If it has no `npm run qa`, run `npm run storyboard`, `npm test` and `npm run sheet` instead.

To add something the old version can't do, such as a voice, captions or clips as layers, move the clip:

1. Create a new project under another name, with the same `--example` if the old one started from an example, and run `npm install` in it.
2. Copy these from the old folder over the new ones: `facts.json`, `src/config/theme.ts`, the whole `public` folder, and `storyboard.ts`, `pieces.ts` and `credits.ts` from `src/data`.
3. If `storyboard.ts` has no `FILM`, add `FilmConfig` to its import from `../types`, and below the imports this line: `export const FILM: FilmConfig = { look: 'paper' };`
4. Run `npm run qa`. The clip should look the same as before. Keep the old folder until the user is happy with the new one.

## Python (only for adding pictures or making new sounds)

| What you see | Fix |
|---|---|
| `python` isn't found | Use `py` on Windows, `python3` on macOS and Linux |
| `externally-managed-environment` | Run `python3 -m venv .venv`, then `.venv/bin/python -m pip install …` (on Windows, `.venv\Scripts\python`) |
| `ModuleNotFoundError` | Install the packages into the same Python that runs the script |
| On a Mac with an Intel processor, the packages won't install or start to compile | Use Python 3.13 or older and run `python3 -m pip install --only-binary=:all: -r scripts/requirements.txt`. The newest versions of some packages aren't made for these Macs anymore, and this picks the last ones that were |
| The model that removes backgrounds won't download | Use pictures on a white background with `--white`, which doesn't need the model |
| Background removal stops by itself (`Killed`) or the computer freezes | There isn't enough memory. The model uses about 10 GB. Close other programs or use `--white`. The pieces it had reported as done are fine |
| Thai text looks like `?` or gibberish in a Windows terminal | Only the display is wrong. The file is fine. Run `chcp 65001` first |
