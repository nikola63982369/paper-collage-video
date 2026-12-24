# When something goes wrong

Read the error message to the end first. Most messages say plainly what the cause is. Fix the cause, and don't switch off a test or the file check.

## Installing and rendering

| What you see | Cause and fix |
|---|---|
| `npm install` fails, or `Unsupported engine` | Node.js is older than 22. Install the LTS version from https://nodejs.org |
| The first render hangs or can't download something | Remotion is downloading the browser it draws with, which happens once. Try `npx remotion browser ensure`. If a company network blocks it, allow the sites listed at https://www.remotion.dev/docs/miscellaneous/chrome-headless-shell |
| `Failed to launch the browser process` on Linux or WSL | System libraries are missing. Install the ones listed at https://www.remotion.dev/docs/miscellaneous/linux-dependencies |
| The computer freezes or runs out of memory, or `Target closed` | Too many frames are being drawn at once. Run `npm run render -- --concurrency=2`, and if that's still too much, use 1 |
| `FAIL … fully painted` | The computer was too busy during the render, and some frames show strips of bare background. Close other programs and render again with `--concurrency=2` |
| A picture doesn't show, `404` | The file name in `src` doesn't match the one in `public/`. Upper and lower case matter |
| A command can't find a file that exists (mostly on Windows) | Move the project to a folder with an English name and a short path, outside OneDrive, such as `C:\clips\my-clip` |

## The clip won't play on a phone

This happened with a real file. The first clip made in this style was 49 MB and peaked at 34 Mbps, and phones couldn't open it. The paper texture changes every 2 frames, and nothing limited the encoder's bitrate. The template now keeps it in check in `remotion.config.ts`, so don't remove `-maxrate` or `setGopSize`.

`npm run render` checks for you that the file is H.264 yuv420p, no larger than 1080×1920, has its index at the start (so it plays as soon as you tap it), has a keyframe every 2 seconds, stays within a bitrate phones can handle, and has sound.

Files from other programs can be checked and repaired too, with `/paper-collage:check file.mp4`.

If a file passes and still won't play, the way it was sent is usually to blame. Some chat apps don't play large files inside the chat. Send the clip as a file, or make a web page with `/paper-collage:share`.

## Python (only for adding pictures or making new sounds)

| What you see | Fix |
|---|---|
| `python` isn't found | Use `py` on Windows, `python3` on macOS and Linux |
| `externally-managed-environment` | Run `python3 -m venv .venv`, then `.venv/bin/python -m pip install …` (on Windows, `.venv\Scripts\python`) |
| `ModuleNotFoundError` | Install the packages into the same Python that runs the script |
| The model that removes backgrounds won't download | Use pictures on a white background with `--white`, which doesn't need the model |
| Background removal stops by itself (`Killed`) or the computer freezes | There isn't enough memory. The model uses about 10 GB. Close other programs or use `--white`. The pieces it had reported as done are fine |
| Thai text looks like `?` or gibberish in a Windows terminal | Only the display is wrong. The file is fine. Run `chcp 65001` first |
