// Checks that a video file really plays on phones, and that every frame of a clip from this project was fully painted (npm run render runs this every time)
//   node scripts/check_video.mjs                         checks every file in out/
//   node scripts/check_video.mjs clip.mp4                checks any file, from this project or from elsewhere
//   node scripts/check_video.mjs --fix clip.mp4          if it fails, makes a new file named clip_phone.mp4 (the old one isn't touched)
import { closeSync, existsSync, openSync, readFileSync, readSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';
import { ffmpeg } from './ffmpeg.mjs';
import { ROOT, isMain } from './root.mjs';

export const LIMITS = {
  steadyMbps: 8.4, // YouTube recommends 8 Mbps of video for 1080p at 24–30 fps, and sound adds a little
  burstMbit: 12, // the buffer in remotion.config.ts: the most the encoder can go over the cap in the whole clip
  peakMbps: 20, // the Android standard requires phones to decode 1080p at up to 20 Mbps
  keyframeGapSec: 2, // Apple recommends a keyframe every 2 seconds
};

/** Highest average bitrate for a clip of this length. A short clip may average more, because the same buffer is spread over less time */
export const averageLimit = (durationSec) => LIMITS.steadyMbps + LIMITS.burstMbit / durationSec;

// The index (moov) has to come before the picture (mdat). Otherwise the whole file has to download before it starts to play
const moovComesFirst = (file) => {
  const size = statSync(file).size;
  const fd = openSync(file, 'r');
  try {
    const head = Buffer.alloc(16);
    for (let at = 0; at + 8 <= size;) {
      readSync(fd, head, 0, 16, at);
      const type = head.toString('latin1', 4, 8);
      if (type === 'moov') return true;
      if (type === 'mdat') return false;
      const length = head.readUInt32BE(0) === 1 ? Number(head.readBigUInt64BE(8)) : head.readUInt32BE(0);
      if (length < 8) return false;
      at += length;
    }
    return false;
  } finally {
    closeSync(fd);
  }
};

const CELLS = 18 * 32; // shrinks the picture to 18×32 cells, each one 60×60 pixels of a 1080×1920 picture

// The browser can be captured before it has finished painting (seen when full Chrome rendered in several tabs). Such a frame shows the bare background behind all the layers
// A frame counts as damaged when the bare background shows on more than 5% of the screen and is gone within 4 frames. A scene that is meant to be dark lasts longer
const halfPaintedFrames = (file, grounds) => {
  const read = ffmpeg('ffmpeg', ['-v', 'error', '-i', path.resolve(file),
    '-vf', 'scale=18:32:flags=area', '-pix_fmt', 'rgb24', '-c:v', 'rawvideo', '-f', 'image2pipe', 'pipe:1']);
  if (read.status !== 0) throw new Error(`Can't read the picture: ${file}\n${read.stderr}`);
  const count = read.stdout.length / (CELLS * 3);
  const showsThrough = (frame, ground) => {
    const distance = (at, cell) => Math.max(...ground.map((c, k) => Math.abs(read.stdout[(at * CELLS + cell) * 3 + k] - c)));
    const paintedSoon = (cell, step) => [1, 2, 3, 4].some((k) => {
      const near = frame + k * step;
      return near < 0 || near >= count || distance(near, cell) > 24;
    });
    let bare = 0;
    for (let cell = 0; cell < CELLS; cell++) {
      if (distance(frame, cell) <= 6 && paintedSoon(cell, -1) && paintedSoon(cell, 1)) bare++;
    }
    return bare > CELLS * 0.05;
  };
  return Array.from({ length: count }, (_, frame) => frame).filter((frame) => grounds.some((ground) => showsThrough(frame, ground)));
};

/** grounds = the bottommost background colors of the project's clips, each as [red, green, blue], for finding frames that weren't fully painted (leave out for clips from elsewhere) */
export const measure = (file, grounds = []) => {
  if (!existsSync(file)) throw new Error(`File not found: ${file}`);
  const probe = ffmpeg('ffprobe', ['-v', 'error',
    '-show_entries', 'stream=codec_type,codec_name,width,height,pix_fmt,nb_frames,color_transfer:format=duration:packet=codec_type,pts_time,size,flags',
    '-of', 'json', path.resolve(file)], { encoding: 'utf8' });
  if (/moov atom not found|Invalid data found/.test(probe.stderr) && probe.status !== 0) throw new Error(`The file is incomplete, or it isn't a video: ${file}. Download or export it again`);
  if (probe.status !== 0) throw new Error(`Can't read the file: ${file}\n${probe.stderr}`);
  const { streams, format, packets } = JSON.parse(probe.stdout);
  const video = streams.find((s) => s.codec_type === 'video');
  if (!video) throw new Error(`There is no picture in ${file}`);
  const duration = Number(format.duration);
  const timed = packets.map((p) => ({ at: Number(p.pts_time), bits: Number(p.size) * 8, key: p.codec_type === 'video' && p.flags.includes('K') }))
    .sort((a, b) => a.at - b.at);

  let peak = 0;
  let inWindow = 0;
  for (let first = 0, last = 0; last < timed.length; last++) {
    inWindow += timed[last].bits;
    while (timed[last].at - timed[first].at >= 1) inWindow -= timed[first++].bits;
    peak = Math.max(peak, inWindow);
  }
  const keys = [...timed.filter((p) => p.key).map((p) => p.at), duration];
  return {
    codec: video.codec_name,
    pixFmt: video.pix_fmt,
    width: video.width,
    height: video.height,
    hasAudio: streams.some((s) => s.codec_type === 'audio'),
    moovFirst: moovComesFirst(file),
    sizeMB: statSync(file).size / 1e6,
    durationSec: duration,
    averageMbps: (statSync(file).size * 8) / duration / 1e6,
    peakMbps: peak / 1e6,
    keyframeGapSec: Math.max(...keys.slice(1).map((at, i) => at - keys[i])),
    halfPainted: grounds.length ? halfPaintedFrames(file, grounds) : [],
    // The header gives a number of frames, but the file holds fewer: a download or an export that didn't finish
    incomplete: packets.filter((p) => p.codec_type === 'video').length < 0.98 * (Number(video.nb_frames) || 0),
    hdr: ['arib-std-b67', 'smpte2084'].includes(video.color_transfer),
  };
};

const show = (n) => String(Math.round(n * 10) / 10);

export const playbackProblems = (v) => {
  if (v.incomplete) return ['The file is incomplete. It holds less video than its header says, usually because a download or an export didn\'t finish. Download or export it again'];
  const found = [];
  if (v.codec !== 'h264') found.push(`The picture is encoded as ${v.codec}, which some phones can't play. Use --codec=h264`);
  if (v.pixFmt !== 'yuv420p') found.push(`The pixel format is ${v.pixFmt}, which some phones can't play. Use --pixel-format=yuv420p`);
  if (Math.min(v.width, v.height) > 1080 || Math.max(v.width, v.height) > 1920) found.push(`The picture is ${v.width}×${v.height}, larger than 1080×1920`);
  if (!v.hasAudio) found.push('There is no sound track');
  if (!v.moovFirst) found.push('The index is at the end of the file, so the whole file has to download before it starts to play');
  const average = averageLimit(v.durationSec);
  if (v.averageMbps > average) found.push(`The average is ${show(v.averageMbps)} Mbps, over the limit of ${show(average)} Mbps, so it will stall on a mobile connection`);
  if (v.peakMbps > LIMITS.peakMbps) found.push(`The heaviest second is ${show(v.peakMbps)} Mbps, over the ${LIMITS.peakMbps} Mbps that phones are sure to handle`);
  if (v.keyframeGapSec > LIMITS.keyframeGapSec + 0.05) found.push(`Keyframes are ${show(v.keyframeGapSec)} seconds apart, over the limit of ${LIMITS.keyframeGapSec} seconds, so seeking will be slow`);
  if (v.halfPainted.length) found.push(`${v.halfPainted.length === 1 ? `Frame ${v.halfPainted[0]} wasn't` : `Frames ${v.halfPainted.join(', ')} weren't`} fully painted, and the bare background shows for a moment. Render again (if you used --browser-executable, leave it out)`);
  return found;
};

/** Every video in a folder (before the first render there is no out/ folder yet) */
export const videosIn = (folder) =>
  existsSync(folder) ? readdirSync(folder).filter((name) => name.endsWith('.mp4')).map((name) => path.join(folder, name)) : [];

/** Makes a new file that phones are sure to play, next to the old one */
const repair = (file) => {
  const { dir, name } = path.parse(path.resolve(file));
  const target = path.join(dir, `${name}_phone.mp4`);
  if (existsSync(target)) throw new Error(`${target} already exists. Move or delete it, then run this again`);
  const done = ffmpeg('ffmpeg', ['-v', 'error', '-i', path.resolve(file), '-map', '0:v:0', '-map', '0:a:0?',
    // Shrink to 1080p at most, whether the clip is vertical or horizontal. Both sides have to be even numbers
    '-vf', "scale='trunc(iw*min(1,min(1080/min(iw,ih),1920/max(iw,ih)))/2)*2':'trunc(ih*min(1,min(1080/min(iw,ih),1920/max(iw,ih)))/2)*2',format=yuv420p",
    '-c:v', 'libx264', '-crf', '20', '-maxrate', '8M', '-bufsize', '12M', '-force_key_frames', 'expr:gte(t,n_forced*2)',
    '-c:a', 'aac', '-b:a', '160k', '-movflags', '+faststart', target], { encoding: 'utf8' });
  if (done.status !== 0) throw new Error(`Couldn't convert the file: ${file}\n${done.stderr}`);
  return target;
};

/** The project that rendered this clip (the clip is in its out/ folder). null for a clip from elsewhere */
const projectOf = (file) => {
  for (let dir = path.dirname(path.resolve(file)); dir !== path.dirname(dir); dir = path.dirname(dir)) {
    const root = path.dirname(dir);
    if (path.basename(dir) === 'out' && existsSync(path.join(root, 'src', 'config', 'theme.ts'))) return root;
  }
  return null;
};

/** The bottommost background colors of the project, read as text, so no code in that folder runs */
const projectGrounds = (root) =>
  [...readFileSync(path.join(root, 'src', 'config', 'theme.ts'), 'utf8').matchAll(/^\s*(?:charcoal|desk): ['"]#([0-9a-f]{6})['"]/gim)]
    .map(([, hex]) => [0, 2, 4].map((at) => parseInt(hex.slice(at, at + 2), 16)));

if (isMain(import.meta.url)) {
  try {
    const args = process.argv.slice(2);
    const fix = args.includes('--fix');
    const named = args.filter((a) => a !== '--fix');
    const out = path.join(ROOT, 'out');
    const files = named.length ? named : videosIn(out);
    if (!files.length) throw new Error('There is no .mp4 in out/ yet. Run npm run render first, or name the file you want to check');
    const inspect = async (file) => {
      // A clip rendered from one of this kit's projects has to have sound, and is also checked for frames that weren't fully painted
      const ours = projectOf(file);
      const grounds = ours ? projectGrounds(ours) : [];
      const v = measure(file, grounds);
      const problems = playbackProblems(ours ? v : { ...v, hasAudio: true });
      console.log(`${problems.length ? 'FAIL' : 'PASS'}  ${path.relative(process.cwd(), file)}  ${show(v.sizeMB)} MB  average ${show(v.averageMbps)} Mbps  peak ${show(v.peakMbps)} Mbps${ours || v.hasAudio ? '' : '  (this clip has no sound)'}`);
      for (const problem of problems) console.log(`        - ${problem}`);
      if (ours && grounds.length < 2) console.log('        Note: src/config/theme.ts is missing the color charcoal or desk, so the check for frames that weren\'t fully painted is incomplete');
      if (v.hdr) console.log('        Note: this clip is HDR, and its colors can look wrong on some devices. To get the same colors everywhere, export the original as SDR');
      return { good: problems.length === 0, fixable: !v.incomplete };
    };
    for (const file of files) {
      const { good, fixable } = await inspect(file);
      if (fix && good) console.log('        This file is fine. Nothing to fix');
      if (fix && !good && fixable) {
        const fixed = repair(file);
        console.log(`Made a new file: ${fixed}`);
        if (!(await inspect(fixed)).good) process.exitCode = 1;
      } else if (!good) process.exitCode = 1;
    }
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
