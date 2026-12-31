// Checks that a video file really plays on phones, how loud it is, that it doesn't flash too fast, and that every frame of a clip from this project was fully painted (npm run render runs this every time)
//   node scripts/check_video.mjs                         checks every file in out/
//   node scripts/check_video.mjs clip.mp4                checks any file, from this project or from elsewhere
//   node scripts/check_video.mjs --fix clip.mp4          if it fails, makes a new file named clip_phone.mp4 (the old one isn't touched)
import { closeSync, existsSync, openSync, readFileSync, readSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';
import { ffmpeg } from './ffmpeg.mjs';
import { decode, loudnessOf } from './loudness.mjs';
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

const [COLUMNS, ROWS] = [18, 32];
const CELLS = COLUMNS * ROWS;
/** The cells to the left, to the right, above and below each cell */
const BESIDE = Array.from({ length: CELLS }, (_, cell) =>
  [cell % COLUMNS ? cell - 1 : -1, (cell + 1) % COLUMNS ? cell + 1 : -1, cell - COLUMNS, cell + COLUMNS].filter((near) => near >= 0 && near < CELLS));

/** Every frame of the clip, shrunk to 18×32 cells. In a 1080×1920 picture, each cell stands for 60×60 pixels. ffmpeg shrinks it to twice that size, because it gets the colors wrong when it shrinks a picture 60 times in one step */
const shrink = (file) => {
  const read = ffmpeg('ffmpeg', ['-v', 'error', '-i', path.resolve(file),
    '-vf', `scale=${COLUMNS * 2}:${ROWS * 2}:flags=area`, '-pix_fmt', 'rgb24', '-c:v', 'rawvideo', '-f', 'image2pipe', 'pipe:1']);
  if (read.status !== 0) throw new Error(`Can't read the picture: ${file}\n${read.stderr}`);
  const [points, row] = [read.stdout, COLUMNS * 2 * 3];
  const cells = new Uint8Array(points.length / 4);
  for (let i = 0; i < cells.length; i++) {
    const [column, k] = [Math.floor((i % (COLUMNS * 3)) / 3), i % 3];
    const at = Math.floor(i / (COLUMNS * 3)) * 2 * row + column * 6 + k; // the first of the four points in this cell
    cells[i] = (points[at] + points[at + 3] + points[at + row] + points[at + row + 3] + 2) / 4;
  }
  return cells;
};

// The browser can be captured before it has finished painting (seen when full Chrome rendered in several tabs). Such a frame shows the bare background behind all the layers
// A frame counts as damaged when the bare background shows on more than 5% of the screen and is gone within 4 frames. A scene that is meant to be dark lasts longer
// The bare background is flat, even where other pieces cover most of it. A dark photo that flies past in a transition holds the same color too, but in scattered spots, where the cells next to each other differ
// Measured, the share of those cells with at least two neighbors that look the same: 42% or more in damaged frames, 19% or less in good ones
const halfPaintedFrames = (cells, grounds) => {
  const count = cells.length / (CELLS * 3);
  const showsThrough = (frame, ground) => {
    const distance = (at, cell) => Math.max(...ground.map((c, k) => Math.abs(cells[(at * CELLS + cell) * 3 + k] - c)));
    const paintedSoon = (cell, step) => [1, 2, 3, 4].some((k) => {
      const near = frame + k * step;
      return near < 0 || near >= count || distance(near, cell) > 24;
    });
    const bare = Array.from({ length: CELLS }, (_, cell) => distance(frame, cell) <= 6 && paintedSoon(cell, -1) && paintedSoon(cell, 1));
    const shown = bare.filter(Boolean).length;
    if (shown <= CELLS * 0.05) return false;
    const alike = (a, b) => [0, 1, 2].every((k) => Math.abs(cells[(frame * CELLS + a) * 3 + k] - cells[(frame * CELLS + b) * 3 + k]) <= 4);
    const flat = bare.filter((shows, cell) => shows && BESIDE[cell].filter((near) => bare[near] && alike(near, cell)).length >= 2);
    return flat.length > shown * 0.3;
  };
  return Array.from({ length: count }, (_, frame) => frame).filter((frame) => grounds.some((ground) => showsThrough(frame, ground)));
};

// On a busy computer, a strip of a frame can also be left over from the frame that the same browser tab drew before (seen in about 1 of 1,000 frames)
// Such a strip looks just like an earlier frame, and nothing like the frame before it or after it. Real movement doesn't do that
const leftoverFrames = (cells) => {
  const count = cells.length / (CELLS * 3);
  const row = COLUMNS * 3;
  /** How much two frames differ in each strip of 4 rows, from the top down (0–255 on average) */
  const strips = (a, b) => {
    const rows = Array.from({ length: ROWS }, (_, r) => {
      let sum = 0;
      for (let i = 0; i < row; i++) sum += Math.abs(cells[a * CELLS * 3 + r * row + i] - cells[b * CELLS * 3 + r * row + i]);
      return sum / row;
    });
    return Array.from({ length: ROWS - 3 }, (_, r) => (rows[r] + rows[r + 1] + rows[r + 2] + rows[r + 3]) / 4);
  };
  return Array.from({ length: count }, (_, frame) => frame).filter((frame) => {
    if (frame < 2) return false;
    const before = strips(frame, frame - 1);
    const after = frame + 1 < count ? strips(frame, frame + 1) : before;
    const odd = before.map((d, r) => Math.min(d, after[r]));
    if (Math.max(...odd) < 16) return false; // hardly anyone would see it
    // Up to 16 frames back, because a computer with many cores draws many frames side by side
    for (let old = frame - 2; old >= Math.max(0, frame - 16); old--) {
      // Measured: at least 27 times in a damaged frame, and at most 4.4 times in thousands of good ones
      if (strips(frame, old).some((d, r) => odd[r] >= 16 && odd[r] >= 10 * (d + 1))) return true;
    }
    return false;
  });
};

/** How bright each value from 0 to 255 looks on a screen, from 0 to 1 */
const BRIGHT = Float64Array.from({ length: 256 }, (_, v) => (v <= 10 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4));

// WCAG 2.3.1 and ITU-R BT.1702: a flash is a change of brightness of at least 10% and back again, where the darker picture is below 80%.
// More than three of them within one second, on more than a quarter of the screen, can cause seizures
/** The seconds from which on the picture flashes that fast */
const tooManyFlashes = (cells, durationSec) => {
  const count = cells.length / (CELLS * 3);
  const second = Math.max(1, Math.round(count / durationSec));
  const turns = new Uint8Array(count * CELLS); // 1 = here the brightness of this cell turns around
  for (let cell = 0; cell < CELLS; cell++) {
    const brightness = (frame) => {
      const at = (frame * CELLS + cell) * 3;
      return 0.2126 * BRIGHT[cells[at]] + 0.7152 * BRIGHT[cells[at + 1]] + 0.0722 * BRIGHT[cells[at + 2]];
    };
    let [low, high, rising] = [brightness(0), brightness(0), null];
    for (let frame = 1; frame < count; frame++) {
      const now = brightness(frame);
      if (rising !== true && now >= low + 0.1 && low < 0.8) [turns[frame * CELLS + cell], rising, high] = [1, true, now];
      else if (rising !== false && now <= high - 0.1 && now < 0.8) [turns[frame * CELLS + cell], rising, low] = [1, false, now];
      [low, high] = [Math.min(low, now), Math.max(high, now)];
    }
  }
  const inSecond = new Uint8Array(CELLS);
  const found = [];
  for (let last = 0, until = -1; last < count; last++) {
    let flashing = 0;
    for (let cell = 0; cell < CELLS; cell++) {
      inSecond[cell] += turns[last * CELLS + cell] - (last >= second ? turns[(last - second) * CELLS + cell] : 0);
      if (inSecond[cell] > 6) flashing++;
    }
    if (flashing <= CELLS / 4) continue;
    // Named by the first flash of this second
    const turning = (frame) => turns.subarray(frame * CELLS, (frame + 1) * CELLS).reduce((sum, t) => sum + t, 0) > CELLS / 4;
    let first = Math.max(0, last + 1 - second);
    while (first < last && !turning(first)) first++;
    if (last > until) found.push(first / second);
    until = last + second; // the same flashes, seen one frame later
  }
  return found;
};

/** grounds = the bottommost background colors of the project's clips, each as [red, green, blue], for finding frames that weren't fully painted (leave out for clips from elsewhere). hits = the frames of its flashes that are there on purpose */
export const measure = (file, grounds = [], hits = []) => {
  if (!existsSync(file)) throw new Error(`File not found: ${file}`);
  const probe = ffmpeg('ffprobe', ['-v', 'error',
    '-show_entries', 'stream=index,codec_type,codec_name,width,height,pix_fmt,duration,nb_frames,time_base,color_transfer:stream_disposition=attached_pic:format=format_name,duration:packet=stream_index,pts_time,dts_time,duration_time,size,flags',
    '-of', 'json', path.resolve(file)], { encoding: 'utf8' });
  if (/moov atom not found|Invalid data found/.test(probe.stderr) && probe.status !== 0) throw new Error(`The file is incomplete, or it isn't a video: ${file}. Download or export it again`);
  if (probe.status !== 0) throw new Error(`Can't read the file: ${file}\n${probe.stderr}`);
  const { streams, format, packets } = JSON.parse(probe.stdout);
  const isCover = (s) => s.disposition?.attached_pic === 1; // a still picture that players show as the file's icon
  const video = streams.find((s) => s.codec_type === 'video' && !isCover(s));
  const sound = streams.find((s) => s.codec_type === 'audio');
  if (!video) throw new Error(`There is no video in ${file}`);
  const covers = streams.filter(isCover).map((s) => s.index);
  const timed = packets.filter((p) => !covers.includes(p.stream_index))
    // An AVI with H.264 in it only says when each picture is decoded, which is nearly the same
    .map((p) => ({ at: Number(p.pts_time ?? p.dts_time), length: Number(p.duration_time) || 0, bits: Number(p.size) * 8, picture: p.stream_index === video.index, key: p.flags.includes('K') }))
    .sort((a, b) => a.at - b.at);
  const endOf = (list) => list.reduce((end, p) => Math.max(end, p.at + p.length), 0);
  const duration = Number(format.duration) || endOf(timed); // recordings made in a browser don't say how long they are
  const pictures = timed.filter((p) => p.picture);
  // How long the picture has to be. For a cut-off AVI, ffprobe gives a length that it guessed from what is left, but still the number of frames from the header
  const [top, bottom] = video.time_base.split('/');
  const promised = format.format_name === 'avi' ? (Number(video.nb_frames) * top) / bottom : Number(video.duration);

  let peak = 0;
  let inWindow = 0;
  for (let first = 0, last = 0; last < timed.length; last++) {
    inWindow += timed[last].bits;
    while (timed[last].at - timed[first].at >= 1) inWindow -= timed[first++].bits;
    peak = Math.max(peak, inWindow);
  }
  const cells = shrink(file);
  const byAccident = (frame) => !hits.includes(frame);
  // The longest time from a keyframe to the last picture before the next one, because a player has to decode everything in between. While a picture stands still, there is nothing to decode
  let gap = 0;
  let key = pictures[0]?.at;
  for (const p of pictures) {
    if (p.key) key = p.at;
    gap = Math.max(gap, p.at - key);
  }
  return {
    container: format.format_name,
    codec: video.codec_name,
    pixFmt: video.pix_fmt,
    width: video.width,
    height: video.height,
    hasAudio: Boolean(sound),
    soundCodec: sound?.codec_name,
    moovFirst: moovComesFirst(file),
    sizeMB: statSync(file).size / 1e6,
    durationSec: duration,
    averageMbps: (statSync(file).size * 8) / duration / 1e6,
    peakMbps: peak / 1e6,
    keyframeGapSec: gap,
    halfPainted: halfPaintedFrames(cells, grounds).filter(byAccident),
    leftover: grounds.length ? leftoverFrames(cells).filter(byAccident) : [],
    flashes: tooManyFlashes(cells, endOf(pictures) - (pictures[0]?.at ?? 0) || duration),
    // The picture ends before the time that the header gives: a download or an export that didn't finish
    incomplete: endOf(pictures) < 0.98 * (promised || 0),
    hdr: ['arib-std-b67', 'smpte2084'].includes(video.color_transfer),
  };
};

const show = (n) => String(Math.round(n * 10) / 10);

const isMp4 = (v) => v.container.split(',').includes('mp4');

/** What can keep a phone from opening the file at all */
export const formatProblems = (v) => [
  !isMp4(v) && `The file type is ${v.container}, which some phones can't open. It has to be an MP4`,
  v.codec !== 'h264' && `The picture is encoded as ${v.codec}, which some phones can't play. Use --codec=h264`,
  // yuvj420p is the same format with the full range of brightness, the way many phone cameras save it
  !/^yuvj?420p$/.test(v.pixFmt) && `The pixel format is ${v.pixFmt}, which some phones can't play. Use --pixel-format=yuv420p`,
  v.soundCodec && v.soundCodec !== 'aac' && `The sound is encoded as ${v.soundCodec}, which some phones can't play. Use --audio-codec=aac`,
].filter(Boolean);

export const playbackProblems = (v) => {
  if (v.incomplete) return ['The file is incomplete. It holds less video than its header says, usually because a download or an export didn\'t finish. Download or export it again'];
  const found = formatProblems(v);
  if (Math.min(v.width, v.height) > 1080 || Math.max(v.width, v.height) > 1920) found.push(`The picture is ${v.width}×${v.height}, larger than 1080×1920`);
  if (!v.hasAudio) found.push('There is no sound track');
  if (isMp4(v) && !v.moovFirst) found.push('The index is at the end of the file, so the whole file has to download before it starts to play');
  const average = averageLimit(v.durationSec);
  if (v.averageMbps > average) found.push(`The average is ${show(v.averageMbps)} Mbps, over the limit of ${show(average)} Mbps, so it will stall on a mobile connection`);
  if (v.peakMbps > LIMITS.peakMbps) found.push(`The heaviest second is ${show(v.peakMbps)} Mbps, over the ${LIMITS.peakMbps} Mbps that phones are sure to handle`);
  if (v.keyframeGapSec > LIMITS.keyframeGapSec + 0.05) found.push(`Keyframes are ${show(v.keyframeGapSec)} seconds apart, over the limit of ${LIMITS.keyframeGapSec} seconds, so seeking will be slow`);
  if (v.halfPainted.length) found.push(`${v.halfPainted.length === 1 ? `Frame ${v.halfPainted[0]} wasn't` : `Frames ${v.halfPainted.join(', ')} weren't`} fully painted, and the bare background shows for a moment. Render again (if you used --browser-executable, leave it out)`);
  if (v.leftover.length) found.push(`${v.leftover.length === 1 ? `Frame ${v.leftover[0]} still shows` : `Frames ${v.leftover.join(', ')} still show`} a part of an earlier frame, because the computer was too busy. Close other programs and render again with --concurrency=1`);
  if (v.flashes.length) found.push(`The picture flashes more than three times within a second (from ${v.flashes.map((s) => `${show(s)} s`).join(' and ')}). That can cause seizures in people with photosensitive epilepsy. Let less of the picture blink, or leave more time between the flashes`);
  return found;
};

/** What to know about the sound of the clip */
const soundNotes = ({ lufs, peakDb }) => [
  lufs < -20 && `the sound is quiet (${show(lufs)} LUFS). Clips on phones are usually around -16 to -14, so this one will seem faint next to them`,
  peakDb > -0.5 && `the sound peaks at ${show(peakDb)} dB, so loud moments can crackle. Keep it below -1 dB`,
].filter(Boolean);

/** Every video in a folder (before the first render there is no out/ folder yet) */
export const videosIn = (folder) =>
  existsSync(folder) ? readdirSync(folder).filter((name) => name.endsWith('.mp4')).map((name) => path.join(folder, name)) : [];

/** ffmpeg filter that shrinks a clip to 1080p at most, whether it's vertical or horizontal. Both sides have to be even numbers */
export const FIT = "scale='trunc(iw*min(1,min(1080/min(iw,ih),1920/max(iw,ih)))/2)*2':'trunc(ih*min(1,min(1080/min(iw,ih),1920/max(iw,ih)))/2)*2',format=yuv420p";

/** Makes a new file that phones are sure to play, next to the old one. inOrder = nothing is wrong except where the index is, so the picture doesn't have to be compressed again */
const repair = (file, inOrder) => {
  const { dir, name } = path.parse(path.resolve(file));
  const target = path.join(dir, `${name}_phone.mp4`);
  if (existsSync(target)) throw new Error(`${target} already exists. Move or delete it, then run this again`);
  // V = a real video, and not a cover picture
  const how = inOrder ? ['-c', 'copy'] : ['-vf', FIT, '-c:v', 'libx264', '-crf', '20', '-maxrate', '8M', '-bufsize', '12M', '-force_key_frames', 'expr:gte(t,n_forced*2)', '-c:a', 'aac', '-b:a', '160k'];
  const done = ffmpeg('ffmpeg', ['-v', 'error', '-i', path.resolve(file), '-map', '0:V:0', '-map', '0:a:0?', ...how, '-movflags', '+faststart', target], { encoding: 'utf8' });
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

/** How many frames the flash of a hit takes (IMPACT in src/utils/effects.ts) */
export const HIT_FRAMES = 3;
/** How loud the clip is, or null for a kind of sound that can't be read here (playbackProblems says what to do about it) */
const loudness = (file) => {
  try {
    return loudnessOf(decode(file));
  } catch {
    return null;
  }
};

/** The frames of the clip in which something hits and the picture flashes on purpose, from the project's storyboard.json */
const projectHits = (root) => {
  try {
    return JSON.parse(readFileSync(path.join(root, 'storyboard.json'), 'utf8')).scenes
      .filter((s) => Number.isInteger(s.effects?.impactAt))
      .flatMap((s) => Array.from({ length: HIT_FRAMES }, (_, i) => s.startFrame + s.effects.impactAt + i));
  } catch {
    return []; // no storyboard.json, or not one of ours
  }
};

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
      const v = measure(file, grounds, ours ? projectHits(ours) : []);
      // A clip from elsewhere can't be changed here, so its flashes are only pointed out
      const about = ours ? v : { ...v, hasAudio: true, flashes: [] };
      const problems = playbackProblems(about);
      const sound = v.hasAudio ? loudness(file) : null;
      console.log(`${problems.length ? 'FAIL' : 'PASS'}  ${path.relative(process.cwd(), file)}  ${show(v.sizeMB)} MB  average ${show(v.averageMbps)} Mbps  peak ${show(v.peakMbps)} Mbps${sound && Number.isFinite(sound.lufs) ? `  sound ${show(sound.lufs)} LUFS` : ''}${ours || v.hasAudio ? '' : '  (this clip has no sound)'}`);
      for (const problem of problems) console.log(`        - ${problem}`);
      if (ours && grounds.length < 2) console.log('        Note: src/config/theme.ts is missing the color charcoal or desk, so the check for frames that weren\'t fully painted is incomplete');
      if (sound) for (const note of soundNotes(sound)) console.log(`        Note: ${note}`);
      if (!ours && v.flashes.length) console.log(`        Note: ${playbackProblems({ ...v, incomplete: false }).find((p) => p.startsWith('The picture flashes'))}`);
      if (v.hdr) console.log('        Note: this clip is HDR, and its colors can look wrong on some devices. To get the same colors everywhere, export the original as SDR');
      return { good: problems.length === 0, fixable: !v.incomplete, inOrder: playbackProblems({ ...about, moovFirst: true }).length === 0 };
    };
    for (const file of files) {
      const { good, fixable, inOrder } = await inspect(file);
      if (fix && good) console.log('        This file is fine. Nothing to fix');
      if (fix && !good && fixable) {
        const fixed = repair(file, inOrder);
        console.log(`Made a new file: ${fixed}${inOrder ? '  (only put in order, so it looks exactly the same)' : ''}`);
        if (!(await inspect(fixed)).good) process.exitCode = 1;
      } else if (!good) process.exitCode = 1;
    }
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
