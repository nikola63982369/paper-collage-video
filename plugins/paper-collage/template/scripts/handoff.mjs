// Hands the clip over to a video editing program, in parts that can still be changed there: npm run handoff
//   out/handoff/picture.mov       the picture in high quality, without sound. About 16 MB a second
//   out/handoff/voice.wav, music.wav, effects.wav   the sound in separate tracks. Played together, they are the sound of the clip
//   out/handoff/captions.srt      what is said, if the clip has a voiceover. YouTube and Facebook read it as well
//   out/handoff/timeline.fcpxml   puts all of them on a timeline, with a marker at the start of every scene
// Anything after -- goes to Remotion: npm run handoff -- --concurrency=1
import { spawnSync } from 'node:child_process';
import { mkdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { ROOT, isMain, loadTs } from './load_ts.mjs';
import { RATE, decode, wavOf } from './loudness.mjs';
import { writeSrt } from './srt.mjs';
import { fcpxml, probe } from './timeline_file.mjs';

const OUT = path.join(ROOT, 'out', 'handoff');
const TRACKS = { voice: 'dialogue', music: 'music', effects: 'effects' }; // with the name that editing programs use for this kind of sound

/** The picture in ProRes 422. It keeps twice as much of the original as the MP4 does, and every edition of DaVinci Resolve can read it */
export const renderPicture = (file, options = []) => {
  const done = spawnSync(process.execPath, [path.join(ROOT, 'node_modules', '@remotion', 'cli', 'remotion-cli.js'), 'render', 'PaperCollageVideo', file, '--codec=prores', '--prores-profile=standard', '--muted', ...options], { cwd: ROOT, stdio: 'inherit' });
  if (done.error) throw done.error;
  if (done.status !== 0) throw new Error('The picture couldn\'t be rendered. The reason is above');
};

/** The sound of the clip, one track for each kind, mixed the way src/components/SoundTrack.tsx does it: { voice: [left, right], … } */
const soundTracks = async ({ items, totalFrames }, lines, audio, fps) => {
  const { musicVolumeAt, sfxVolumeOf } = await loadTs('src/utils/sound.ts');
  const perFrame = RATE / fps;
  const [files, tracks] = [new Map(), {}];
  const lay = (track, src, atFrame, level, loop = false) => {
    if (!files.has(src)) files.set(src, decode(path.join(ROOT, 'public', src)));
    const [left, right = left] = files.get(src);
    const [L, R] = tracks[track] ??= [0, 1].map(() => new Float32Array(totalFrames * perFrame));
    const start = Math.round(atFrame * perFrame);
    const turn = loop ? Math.floor(left.length / perFrame) * perFrame : left.length; // Remotion starts a loop again on a whole frame
    const end = loop ? L.length : Math.min(L.length, start + turn);
    for (let i = start; i < end; i++) {
      const frame = Math.floor(i / perFrame);
      const [now, into] = [level(frame), i - frame * perFrame];
      const volume = into < 240 && frame ? now + (level(frame - 1) - now) * (1 - into / 240) : now; // changes over 5 ms, so it doesn't click
      const k = (i - start) % turn;
      L[i] += left[k] * volume;
      R[i] += right[k] * volume;
    }
  };
  const voice = () => audio.voiceVolume ?? 1;
  if (audio.voiceSrc) lay('voice', audio.voiceSrc, 0, voice);
  for (const line of lines) lay('voice', line.voice.file, line.from, voice);
  const music = Array.from({ length: totalFrames }, (_, frame) => musicVolumeAt(frame, items, audio, lines));
  if (audio.musicSrc) lay('music', audio.musicSrc, 0, (frame) => music[frame], true);
  if (audio.bedSrc) lay('effects', audio.bedSrc, 0, () => audio.bedVolume, true);
  for (const { scene, from } of items) for (const cue of scene.sfx ?? []) lay('effects', cue.src, Math.max(0, from + cue.atFrame), () => sfxVolumeOf(cue, audio, lines));
  return tracks;
};

/** render(file) makes the picture. voices = the lines that npm run voice has saved. Gives the names of the files, in the order of the tracks */
export const handoff = async ({ folder = OUT, render = renderPicture, voices } = {}) => {
  const { SCENES, AUDIO } = await loadTs('src/data/storyboard.ts');
  const { THEME: { timing: { fps } } } = await loadTs('src/config/theme.ts');
  const { computeTimeline } = await loadTs('src/utils/timeline.ts');
  const { voiceLines } = await loadTs('src/utils/voice.ts');
  const { pagesOf, textOf } = await loadTs('src/utils/captions.ts');
  const timeline = computeTimeline(SCENES);
  const { items, totalFrames } = timeline;
  const lines = voiceLines(items, voices);

  mkdirSync(folder, { recursive: true });
  const at = (name) => path.join(folder, name);
  for (const name of ['picture.mov', ...Object.keys(TRACKS).map((track) => `${track}.wav`), 'captions.srt', 'timeline.fcpxml']) rmSync(at(name), { force: true });

  // The sound comes first, because it's quick and shows whether every file is there
  const tracks = await soundTracks(timeline, lines, AUDIO, fps);
  const names = Object.keys(TRACKS).filter((track) => tracks[track]);
  for (const track of names) writeFileSync(at(`${track}.wav`), wavOf(tracks[track]));
  const captions = lines.flatMap(({ voice, from }) => pagesOf(voice).map((page) => ({ from: from / fps + page.from, to: from / fps + page.to, text: textOf(page.words) })));
  if (captions.length) writeFileSync(at('captions.srt'), writeSrt(captions));

  render(at('picture.mov'));
  const picture = probe(at('picture.mov'));
  if (picture.pictures !== totalFrames) throw new Error(`picture.mov has ${picture.pictures} frames, and the clip has ${totalFrames}, so something went wrong while it was rendered. Run npm run handoff again`);
  const file = (name, about) => ({ name: path.parse(name).name, url: pathToFileURL(at(name)).href, ...about });
  const whole = { from: 0, at: 0, length: totalFrames };
  writeFileSync(at('timeline.fcpxml'), fcpxml({
    name: path.basename(ROOT),
    rate: picture.rate,
    size: picture.size,
    clips: [
      { file: file('picture.mov', picture), ...whole },
      ...names.map((track, i) => ({ file: file(`${track}.wav`, { rate: picture.rate, pictures: totalFrames, size: null, sound: { sides: 2, rate: RATE }, role: TRACKS[track] }), ...whole, lane: -1 - i })),
    ],
    markers: items.map(({ scene, from }, i) => ({ at: from, name: `${i + 1} ${scene.id}` })),
  }));
  return ['picture.mov', ...names.map((track) => `${track}.wav`), ...(captions.length ? ['captions.srt'] : []), 'timeline.fcpxml'];
};

if (isMain(import.meta.url)) {
  try {
    const files = await handoff({ render: (file) => renderPicture(file, process.argv.slice(2)) });
    const size = (name) => { const mb = statSync(path.join(OUT, name)).size / 1e6; return mb < 1 ? 'under 1 MB' : `${Math.round(mb)} MB`; };
    console.log(`\n${path.relative(process.cwd(), OUT)}${path.sep}\n${files.map((name) => `  ${name.padEnd(17)} ${size(name)}`).join('\n')}

In DaVinci Resolve, make a new project and choose File > Import Timeline before you add anything else. Pick timeline.fcpxml.${files.includes('captions.srt') ? '\nThe captions are in the picture already. Keep captions.srt for YouTube, or set captions: false in FILM (src/data/storyboard.ts) and run this again to add them in the program.' : ''}`);
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
