---
name: share
description: 'Make a web page where people can play an MP4 clip and actually download it, then publish it as a link. Use when someone wants to send a clip as a link, or says the download button on a video page or Claude artifact does nothing.'
argument-hint: file.mp4 [other-version.mp4]
---

# A web page to play and download a clip

File: $ARGUMENTS

Talk to the user in their own language. If they didn't name a file, use `out/paper_collage.mp4`.

Publishing sends the clip off the user's computer. Before step 2, every time, tell them which file goes where and who can open it, and wait for a yes. Always start with a private page. When to open it up to others is the user's decision.

## 1. Check the file, then build the page

```
node "${CLAUDE_PLUGIN_ROOT}/template/scripts/check_video.mjs" "file.mp4"
node "${CLAUDE_PLUGIN_ROOT}/scripts/build_page.mjs" "file.mp4" --title "Title of the clip" --credits CREDITS.md --out out/page
```

If the file fails the check, repair it first with `/paper-collage:check`. The page builder converts formats that some phones can't open, but other problems can stay in the file that people download.

- For several versions of the same clip (up to 3), list all the files. Name their buttons with `--label` in the same order, and add a note under each clip with `--note`. Don't call a button "Full screen", because people will expect it to enlarge the picture. "Without frame" is clearer.
- Add `--credits` when the project has a `CREDITS.md`. CC BY pictures require a credit, and so does most free music.
- `--cover 2` takes the cover picture from 2 seconds into the clip. The default is 1.7 seconds, when all the text of the first scene is up.
- `--lang th` puts the page's own text in Thai. Use it when the people who open the page read Thai.
- `--out` is a new folder, or one that this command made before. If other files are in it, the command stops.
- The page is laid out for vertical clips. Horizontal clips play too, but they're small.

You get a folder with `index.html`, the cover picture, a light file for playing and a file for posting, and a list of the files as JSON. A clip in a format that some phones can't open, such as HEVC, is converted, and a clip larger than 16 MB is compressed, unless it's so long that it would look blocky. That takes about a minute and can run in the background. The command prints what it changed and why, and for a compressed clip the size before and after.

Open the cover picture before you publish and make sure it can be read. If you have a tool that takes screenshots of web pages, look at the whole page too.

## 2. Publish

**If you have a tool for Claude artifacts:**

1. Publish all the files in the list together, under the names in `as`. Don't embed the video in the page as a data URI.
2. Declare the `downloads` capability for the page: `{"downloads": {}}`. Without it, the download button doesn't work.
3. When you have the link, build the page again with `--link "that link"` and publish it over the first one. People who open the page in an app that can't save files then get a button that copies the link, so they can open it in a browser.

**If you don't**, upload the whole folder to a static web host the user already has. The same page works there right away, and the download button behaves as it does on any website. To look at it on your own computer first, open it through a web server, such as `npx serve out/page`.

## 3. Tell the user

Give them the link and say who can open it. If the file was converted or compressed, say that the sharpest version is the original on their computer. Explain how to save it on an iPhone: press download, confirm in the window that opens, then choose "Save Video". If you haven't tried it on a real phone, say so.

## Why the page is written this way

Each of these comes from a problem that people had with a clip they were sent. Keep them all working when you change the page.

- Inside a Claude artifact, `<a download>` links, opening a new tab, and the video player's own download menu are **all blocked**. The only way through is `(await claude.use('downloads')).save({ filename, data })`.
- One press is enough to get the file only if `save` is called at the moment of the press and the file is no larger than 16 MiB. Anything larger opens a window that asks for confirmation first. So the page fetches the file ahead of time, and the file is compressed to fit.
- `claude.use()` sometimes doesn't answer, and some apps can't save files at all. So the page always says what it's doing, and offers to copy the link as a way out.
- A video sometimes fails to start streaming and gives no error. If no data arrives for 8 seconds, the page downloads the whole file itself.
- File names on the page are in English only, because some devices garble Thai names when they save a file.
