# Paper Collage Video

This kit turns a topic into a vertical 9:16 video with code, using Remotion. Claude Code installs it as a plugin. Any other coding agent that can read files and run commands can follow the same guides.

## Making a clip

Follow `plugins/paper-collage/skills/make/SKILL.md` from step 1.

- Where it says `${CLAUDE_PLUGIN_ROOT}`, use the full path of the folder `plugins/paper-collage`.
- Where it says `$ARGUMENTS`, use the topic the user gave you.
- Make the clip in a new folder outside this repository.

Three more guides work the same way:

- `plugins/paper-collage/skills/cut/SKILL.md` cuts recorded footage, and writes a timeline and captions for DaVinci Resolve.
- `plugins/paper-collage/skills/check/SKILL.md` finds out why an MP4 won't play on a phone, and makes a copy that will.
- `plugins/paper-collage/skills/share/SKILL.md` builds a web page where people can play and download a clip.

## Changing the kit

| Folder | What's in it |
|---|---|
| `plugins/paper-collage/skills` | The guides, for people and for agents |
| `plugins/paper-collage/template` | The Remotion project that every new clip starts from |
| `plugins/paper-collage/examples` | Two finished clips. Only the files that differ from the template |
| `plugins/paper-collage/scripts` | The program that creates a project from the template and an example |
| `tests` | Checks for the guides, the front page, the project maker and the share page |

Test a change in a fresh project, because the template has no `node_modules` of its own:

```
node plugins/paper-collage/scripts/new_project.mjs /tmp/try
cd /tmp/try
npm install
npm test
npm run test:kit
```

Then run `node --test tests/*.test.mjs` in this repository. It needs ffmpeg. Render a clip and look at it as well, because the tests can't see whether it looks good.

- Write the check first, and see it fail before you fix the cause. Never loosen one to get it to pass.
- The template has to run on Windows, macOS and Linux with nothing but Node.js. Python is only for preparing pictures and sounds.
- What's drawn depends on the frame number and on nothing else: no `Math.random()`, no clock, no CSS transitions. Two renders have to give the same pictures.
- Don't remove `-maxrate` or `setGopSize` from `remotion.config.ts`. Without them, phones can't play the file.
- The guides, comments and messages are in simple English. A message says what to do next.
- Add only pictures, sounds and fonts whose license allows it, and list them in `THIRD_PARTY_NOTICES.md`.
- People who have the plugin get a change only when `version` in `plugins/paper-collage/.claude-plugin/plugin.json` goes up.
