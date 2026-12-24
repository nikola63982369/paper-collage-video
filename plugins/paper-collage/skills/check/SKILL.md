---
name: check
description: 'Find out why an MP4 won''t play on a phone, and make a copy that will. Use when a video won''t play, stutters, shows black, or is too heavy to send or post, whatever program made it.'
argument-hint: file.mp4
---

# Check and repair a video file

File: $ARGUMENTS

Talk to the user in their own language. If they didn't name a file, look for the newest .mp4 in this folder and in `out/`. If there are several and it isn't clear which one they mean, ask.

1. Check the file. This only reads it.

   ```
   node "${CLAUDE_PLUGIN_ROOT}/template/scripts/check_video.mjs" "file.mp4"
   ```

   This needs ffmpeg on the computer. Without it, run the command from a project folder where `npm install` has been run. If it says it can't find ffmpeg, explain how to install it on the user's system.

2. `PASS` means that ordinary phones can play it. If the user still can't open it, the trouble is in how it was sent and the file itself is fine. Ask which app they open it in and what message they get. Then suggest sending it as an attachment, uploading it to a file storage service, or making a web page with `/paper-collage:share`.

3. `FAIL` means it needs a repair. Explain the cause in plain words, then run:

   ```
   node "${CLAUDE_PLUGIN_ROOT}/template/scripts/check_video.mjs" --fix "file.mp4"
   ```

   You get a new file next to the old one, with a name that ends in `_phone.mp4`. The old file isn't touched. The command checks the new file as well, and only a `PASS` there means you're done.

   If it says the file is incomplete, the download or export never finished and the file can't be repaired. Ask the user to download or export it again.

   A clip that comes from one of this kit's projects is better rendered again with `npm run render`, because then the picture isn't compressed twice. This matters most when some frames weren't fully painted or show a part of an earlier frame: a repair can't bring back a damaged picture.

Report briefly: which file it was, whether it passed and why, where the new file is, and the size before and after.

This check reads the file. It doesn't play it on a real phone, so don't say it was tested on one.
