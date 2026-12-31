// The video file has to really play on phones: light enough for the connection and the phone's decoder, quick to start, and easy to seek
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { chmodSync, cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { HIT_FRAMES, LIMITS, averageLimit, measure, playbackProblems, videosIn } from '../../scripts/check_video.mjs';
import { ffmpeg, installed } from '../../scripts/ffmpeg.mjs';
import { ROOT, loadTs } from '../../scripts/load_ts.mjs';

const CHARCOAL = [26, 26, 29];
const DESK = [14, 17, 22];
const good = {
  container: 'mov,mp4,m4a,3gp,3g2,mj2', codec: 'h264', pixFmt: 'yuv420p', width: 1080, height: 1920, moovFirst: true, durationSec: 18.26,
  averageMbps: 8.4, peakMbps: 13.7, keyframeGapSec: 2, hasAudio: true, halfPainted: [], leftover: [], flashes: [], incomplete: false, hdr: false,
};
const [W, H] = [36, 64];
/** Makes a 24fps clip from raw pixels: paint(frame, x, y) returns the color of that point */
const encode = (file, frames, paint, ...options) => {
  const pixels = Buffer.alloc(frames * W * H * 3);
  for (let i = 0; i < frames * W * H; i++) pixels.set(paint(Math.floor(i / (W * H)), i % W, Math.floor(i / W) % H), i * 3);
  const made = ffmpeg('ffmpeg', ['-v', 'error', '-y', '-f', 'image2pipe', '-frame_size', String(W * H * 3),
    '-c:v', 'rawvideo', '-pix_fmt', 'rgb24', '-video_size', `${W}x${H}`, '-framerate', '24', '-i', 'pipe:0',
    '-c:v', 'libx264', '-pix_fmt', 'yuv420p', ...options, file], { input: pixels });
  assert.equal(made.status, 0, String(made.stderr));
  return file;
};
const RED = [200, 60, 40];
/** Puts a tone of this many seconds under a clip, whose picture is copied as it is */
const addSound = (clip, seconds, file, ...options) => {
  const tone = Buffer.from(Int16Array.from({ length: 48000 * 2 * seconds }, (_, i) => 6000 * Math.sin((i >> 1) / 17)).buffer);
  const made = ffmpeg('ffmpeg', ['-v', 'error', '-y', '-i', clip, '-f', 's16le', '-ar', '48000', '-ac', '2', '-i', 'pipe:0', '-map', '0:v', '-map', '1:a', '-c:v', 'copy', '-c:a', 'aac', ...options, file], { input: tone });
  assert.equal(made.status, 0, String(made.stderr));
  return file;
};
const tempDir = (t) => {
  const dir = mkdtempSync(path.join(tmpdir(), 'paper-collage-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
};

test('a file within the limits passes without a warning', () => {
  assert.deepEqual(playbackProblems(good), []);
});

test('a file as heavy as the one that nobody could play is caught', () => {
  // Measured on that file: on a 10 Mbps connection, an 18-second clip took 45 seconds to watch
  const heavy = playbackProblems({ ...good, averageMbps: 22.7, peakMbps: 33.8, keyframeGapSec: 3.2 });
  assert.equal(heavy.length, 3, heavy.join('\n'));
  assert.match(heavy[0], /22\.7 Mbps/);
  assert.match(heavy[1], /33\.8 Mbps/);
  assert.match(heavy[2], /3\.2 seconds/);
  const framed = playbackProblems({ ...good, averageMbps: 10, peakMbps: 13.7, keyframeGapSec: 10.4 });
  assert.equal(framed.length, 2, framed.join('\n'));
});

test('a short clip rendered with our settings isn\'t called heavy, but a short clip that really is heavy still gets caught', () => {
  // The encoder's buffer is spread over little time, so a real 3.2-second render came to 9.1 Mbps
  assert.deepEqual(playbackProblems({ ...good, durationSec: 3.2, averageMbps: 9.1 }), []);
  assert.match(playbackProblems({ ...good, durationSec: 3.2, averageMbps: 22.7 })[0], /22\.7 Mbps/);
  assert.ok(averageLimit(18.26) < 9.5 && averageLimit(60) < averageLimit(18.26));
});

test('formats that some phones can\'t play are caught', () => {
  assert.match(playbackProblems({ ...good, codec: 'hevc' })[0], /hevc/);
  assert.match(playbackProblems({ ...good, pixFmt: 'yuv444p' })[0], /yuv444p/);
  assert.deepEqual(playbackProblems({ ...good, pixFmt: 'yuvj420p' }), [], 'many phone cameras save their own clips like this');
  assert.match(playbackProblems({ ...good, moovFirst: false })[0], /end of the file/);
  assert.deepEqual(playbackProblems({ ...good, container: 'matroska,webm', moovFirst: false }).map((p) => p.slice(0, 31)), ['The file type is matroska,webm,'], 'an index at the start is a matter of MP4 files');
  assert.match(playbackProblems({ ...good, hasAudio: false })[0], /no sound track/);
  assert.match(playbackProblems({ ...good, width: 2160, height: 3840 })[0], /2160×3840/);
  assert.match(playbackProblems({ ...good, soundCodec: 'ac3' })[0], /sound.*ac3.*--audio-codec=aac/);
  assert.deepEqual(playbackProblems({ ...good, soundCodec: 'aac' }), []);
});

test('sound that some phones can\'t play is found in a real file, a cover picture isn\'t taken for part of the clip, and --fix deals with both', (t) => {
  const dir = tempDir(t);
  const run = (tool, ...args) => { const done = ffmpeg(tool, ['-v', 'error', ...args]); assert.equal(done.status, 0, String(done.stderr)); };
  const quiet = encode(path.join(dir, 'quiet.mp4'), 72, () => RED);
  writeFileSync(path.join(dir, 'tone.raw'), Buffer.from(Int16Array.from({ length: 48000 * 2 * 3 }, (_, i) => 6000 * Math.sin((i >> 1) / 17)).buffer));
  // A cover of about 3 MB. If its size counted as video, the first second would seem to need 25 Mbps
  let noise = 1;
  const grain = Buffer.from({ length: 1000 * 1000 * 3 }, () => { noise = (noise * 48271) % 2147483647; return noise & 255; });
  writeFileSync(path.join(dir, 'cover.rgb'), grain);
  run('ffmpeg', '-f', 'image2pipe', '-frame_size', String(grain.length), '-c:v', 'rawvideo', '-pix_fmt', 'rgb24', '-video_size', '1000x1000', '-i', path.join(dir, 'cover.rgb'), '-frames:v', '1', '-c:v', 'png', path.join(dir, 'cover.png'));
  const clip = path.join(dir, 'clip.mp4');
  run('ffmpeg', '-i', quiet, '-f', 's16le', '-ar', '48000', '-ac', '2', '-i', path.join(dir, 'tone.raw'), '-i', path.join(dir, 'cover.png'), '-map', '0:v', '-map', '1:a', '-map', '2:v',
    '-c', 'copy', '-c:a', 'libmp3lame', '-disposition:v:1', 'attached_pic', '-movflags', '+faststart', clip);
  const v = measure(clip);
  assert.equal(v.soundCodec, 'mp3');
  assert.ok(v.peakMbps < 1, `the heaviest second is ${v.peakMbps} Mbps`);
  assert.deepEqual([v.codec, v.width, v.incomplete], ['h264', W, false]);
  const fixed = spawnSync(process.execPath, [path.join(ROOT, 'scripts', 'check_video.mjs'), '--fix', clip], { encoding: 'utf8' });
  assert.equal(fixed.status, 0, fixed.stdout + fixed.stderr);
  assert.match(fixed.stdout, /FAIL[^]*mp3[^]*PASS/);
  assert.equal(measure(path.join(dir, 'clip_phone.mp4')).soundCodec, 'aac');
});

test('a clip whose sound goes on after the picture isn\'t blamed for it, because its picture has all the keyframes it needs', (t) => {
  const dir = tempDir(t);
  const picture = encode(path.join(dir, 'picture.mp4'), 72, () => RED, '-g', '48', '-keyint_min', '48', '-sc_threshold', '0');
  const v = measure(addSound(picture, 5, path.join(dir, 'clip.mp4'), '-movflags', '+faststart'));
  assert.ok(Math.abs(v.durationSec - 5) < 0.05, `length ${v.durationSec}`);
  assert.ok(Math.abs(v.keyframeGapSec - 2) < 0.05, `keyframe distance ${v.keyframeGapSec}`);
  assert.deepEqual(playbackProblems(v), []);
});

test('a screen recording, which is no MP4 and doesn\'t say how long it is, can be checked and fixed', (t) => {
  const dir = tempDir(t);
  const whole = addSound(encode(path.join(dir, 'picture.mp4'), 72, () => RED), 3, path.join(dir, 'whole.mp4'));
  // Written to a pipe, as browsers and OBS do it: the length is only known at the end, when the start of the file can't be changed anymore
  const { stdout, stderr } = ffmpeg('ffmpeg', ['-v', 'error', '-i', whole, '-c', 'copy', '-f', 'matroska', 'pipe:1']);
  const clip = path.join(dir, 'recording.webm');
  writeFileSync(clip, stdout);
  const v = measure(clip);
  assert.ok(Math.abs(v.durationSec - 3) < 0.1, `length ${v.durationSec} ${stderr}`);
  const out = spawnSync(process.execPath, [path.join(ROOT, 'scripts', 'check_video.mjs'), '--fix', clip], { encoding: 'utf8' });
  assert.equal(out.status, 0, out.stdout + out.stderr);
  assert.match(out.stdout, /FAIL.*\n.*The file type is matroska,webm, .*MP4\n[^]*PASS/);
  assert.doesNotMatch(out.stdout, /NaN|end of the file/);
});

test('a picture that stands still for a while needs no keyframes in that time, and a recording with such a part can be fixed', (t) => {
  const dir = tempDir(t);
  const moving = encode(path.join(dir, 'moving.mp4'), 96, () => RED, '-g', '48', '-keyint_min', '48', '-sc_threshold', '0', '-bf', '0');
  /** Like a screen recording in which nothing moves for 5 seconds: until the picture with this number, no picture is saved */
  const still = (name, next, ...options) => {
    const file = path.join(dir, name);
    const made = ffmpeg('ffmpeg', ['-v', 'error', '-i', moving, '-c', 'copy', '-bsf:v', `setts=ts='if(gte(N,${next}),TS+5/TB,TS)'`, ...options, file]);
    assert.equal(made.status, 0, String(made.stderr));
    return file;
  };
  const v = measure(still('still.mp4', 48, '-movflags', '+faststart'));
  assert.ok(Math.abs(v.durationSec - 9) < 0.1, `length ${v.durationSec}`);
  assert.deepEqual(playbackProblems({ ...v, hasAudio: true }), []);
  const out = spawnSync(process.execPath, [path.join(ROOT, 'scripts', 'check_video.mjs'), '--fix', still('recording.webm', 60, '-f', 'matroska')], { encoding: 'utf8' });
  assert.equal(out.status, 0, out.stdout + out.stderr);
  assert.match(out.stdout, /FAIL[^]*PASS/);
});

test('the measurements of a real file are right', (t) => {
  const dir = tempDir(t);
  // 72 frames (3 seconds) with keyframes only at the first frame and frame 48
  const make = (name, paint, ...options) => {
    const file = encode(path.join(dir, name), 72, paint, '-g', '48', '-keyint_min', '48', '-sc_threshold', '0', ...options);
    return { ...measure(file, [CHARCOAL]), megabits: (statSync(file).size * 8) / 1e6 };
  };
  const late = make('late.mp4', () => RED);
  assert.equal(late.codec, 'h264');
  assert.equal(late.pixFmt, 'yuv420p');
  assert.deepEqual([late.width, late.height], [W, H]);
  assert.equal(late.hasAudio, false);
  assert.equal(late.moovFirst, false);
  assert.ok(Math.abs(late.durationSec - 3) < 0.05, `length ${late.durationSec}`);
  assert.ok(Math.abs(late.keyframeGapSec - 2) < 0.05, `keyframe distance ${late.keyframeGapSec}`);
  assert.equal(make('early.mp4', () => RED, '-movflags', '+faststart').moovFirst, true);

  // Noise only in the second second, so almost all of the file's data falls into one second
  let noise = 1;
  const grey = () => { noise = (noise * 48271) % 2147483647; return [noise & 255, noise & 255, noise & 255]; };
  const burst = make('burst.mp4', (f) => (f >= 24 && f < 48 ? grey() : RED), '-crf', '10');
  assert.ok(Math.abs(burst.averageMbps / (burst.megabits / 3) - 1) < 0.02, `average ${burst.averageMbps} for a file of ${burst.megabits} Mbit`);
  assert.ok(burst.peakMbps > burst.megabits * 0.9 && burst.peakMbps <= burst.megabits, `peak ${burst.peakMbps} for a file of ${burst.megabits} Mbit`);
});

test('frames that the browser didn\'t finish painting are caught, and an ordinary dark scene is left alone', (t) => {
  const file = path.join(tempDir(t), 'clip.mp4');
  // A clip of 24 frames: bare(frame, x, y) says which points show the bare background. The rest is red
  const halfPainted = (bare, ground = CHARCOAL) =>
    measure(encode(file, 24, (f, x, y) => (bare(f, x, y) ? ground : RED), '-crf', '4'), [CHARCOAL, DESK]).halfPainted;
  // What happened to a real file: the second frame had only a few small pieces on the bare background
  assert.deepEqual(halfPainted((f, x, y) => f === 1 && !(x < 6 && y > 34 && y < 44)), [1]);
  assert.deepEqual(halfPainted((f) => f < 2), [0, 1], 'several tabs failed together, from the first frame on');
  assert.deepEqual(halfPainted((f, x) => f === 9 && x < 12, DESK), [9], 'the version with the frame has another background color');
  assert.deepEqual(halfPainted((f) => f >= 6 && f < 16), [], 'a scene that is meant to be dark');
  assert.deepEqual(halfPainted((f, x, y) => f === 9 && x < 6 && y < 8), [], 'a small shadow that passes quickly');
  assert.match(playbackProblems({ ...good, halfPainted: [1] })[0], /^Frame 1 wasn't fully painted/);
});

test('a strip left over from an earlier frame is caught, and real movement isn\'t taken for one', (t) => {
  const file = path.join(tempDir(t), 'clip.mp4');
  // Two scenes with a pattern that moves: the second one starts at frame 12
  const scene = (f, x, y) => {
    const at = f >> 1; // 12 different pictures a second, as in the template
    const wave = Math.sin((x + 2 * y) / 9 - at / 2);
    return (f < 12 ? [90 + 60 * wave, 90, 200 - y] : [190, 70 - 50 * wave, 40 + x]).map(Math.round);
  };
  const leftover = (paint) => measure(encode(file, 30, paint, '-crf', '4'), [CHARCOAL, DESK]).leftover;
  assert.deepEqual(leftover(scene), [], 'a cut from one scene to the next');
  // What happened in a real render on a busy computer: the lowest fifth of the frame still showed the frame that the same tab had drawn before
  assert.deepEqual(leftover((f, x, y) => scene(f === 14 && y >= 51 ? 8 : f, x, y)), [14]);
  assert.deepEqual(leftover((f, x, y) => scene(f === 13 && y < 16 ? 9 : f === 20 ? 6 : f, x, y)), [13, 20], 'at the top, and a whole frame');
  assert.deepEqual(leftover((f, x, y) => scene(f >= 14 && f < 16 ? 8 : f, x, y)), [], 'a picture that comes back for longer than one frame was meant to');
  assert.match(playbackProblems({ ...good, leftover: [14] })[0], /^Frame 14 still shows a part of an earlier frame.*busy.*--concurrency=1/);
});

test('the check command always gives a result, and when something is wrong its message says what to do', (t) => {
  const dir = tempDir(t);
  const clip = encode(path.join(dir, 'ไฟล์ ทดสอบ.mp4'), 24, () => RED);
  const node = (...args) => spawnSync(process.execPath, args, { encoding: 'utf8' });
  const run = (root, ...args) => node(path.join(root, 'scripts', 'check_video.mjs'), ...args);

  // Opened through a shortcut (symlink / junction), it still has to check, and not stay silent as if everything had passed
  const link = path.join(dir, 'link');
  symlinkSync(ROOT, link, 'junction');
  const silent = run(link, clip);
  assert.match(silent.stdout, /FAIL.*\n.*end of the file/s);
  assert.equal(silent.status, 1);
  assert.match(node(path.join(link, 'scripts', 'export_storyboard.mjs'), '--check').stdout, /match the code/);

  const missing = run(ROOT, path.join(dir, 'missing.mp4'));
  assert.equal(missing.status, 1);
  assert.match(missing.stderr, /missing\.mp4/);
  assert.doesNotMatch(missing.stderr, /\n\s+at /, 'no dump of internal code');
  assert.deepEqual(videosIn(path.join(dir, 'no-such-folder')), []);
  assert.deepEqual(videosIn(dir), [clip]);
});

test('a clip from elsewhere can be checked without a project, and a clip that is meant to be silent doesn\'t count as damaged', (t) => {
  const dir = tempDir(t);
  // The same scripts as they are in the plugin, where there is no node_modules
  mkdirSync(path.join(dir, 'plugin'));
  cpSync(path.join(ROOT, 'scripts'), path.join(dir, 'plugin', 'scripts'), { recursive: true });
  const clip = encode(path.join(dir, 'quiet.mp4'), 24, () => RED, '-movflags', '+faststart');
  const out = spawnSync(process.execPath, [path.join(dir, 'plugin', 'scripts', 'check_video.mjs'), clip], { encoding: 'utf8', cwd: ROOT });
  assert.equal(out.status, 0, out.stdout + out.stderr);
  assert.match(out.stdout, /^PASS/);
  assert.match(out.stdout, /has no sound/);
});

test('run from the plugin, the check finds frames of a project\'s clip that weren\'t fully painted, just as it does inside the project', (t) => {
  const dir = tempDir(t);
  cpSync(path.join(ROOT, 'scripts'), path.join(dir, 'plugin', 'scripts'), { recursive: true });
  const project = path.join(dir, 'my-clip');
  mkdirSync(path.join(project, 'out', 'page'), { recursive: true });
  cpSync(path.join(ROOT, 'src', 'config'), path.join(project, 'src', 'config'), { recursive: true });
  const clip = encode(path.join(project, 'out', 'page', 'clip.mp4'), 24, (f, x) => (f === 9 && x < 12 ? CHARCOAL : RED), '-crf', '4', '-movflags', '+faststart');
  const check = (file) => spawnSync(process.execPath, [path.join(dir, 'plugin', 'scripts', 'check_video.mjs'), file], { encoding: 'utf8', cwd: ROOT });
  const ours = check(clip);
  assert.match(ours.stdout, /FAIL[^]*Frame 9 wasn't fully painted/, ours.stdout + ours.stderr);

  // A clip from elsewhere may go dark for a moment on purpose, so this isn't checked there
  cpSync(clip, path.join(dir, 'clip.mp4'));
  assert.match(check(path.join(dir, 'clip.mp4')).stdout, /^PASS/);

  // When the colors can't be found in the file anymore, it has to say that it didn't check, and not just print PASS
  writeFileSync(path.join(project, 'src', 'config', 'theme.ts'), 'export const THEME = {};');
  assert.match(check(clip).stdout, /check for frames that weren't fully painted is incomplete/);
});

test('a dark photo that flies past in a transition isn\'t taken for the bare background', (t) => {
  const dir = tempDir(t);
  // Seen in a real clip: a blurred photo of a crowd passed through the background's color in many small spots, never as one flat area
  const shade = (x, y) => 8 + ((x * 3 + y * 2) % 48);
  const photo = encode(path.join(dir, 'photo.mp4'), 24, (f, x, y) => (f === 9 || f === 10 ? [shade(x, y), shade(x, y), shade(x, y) + 3] : RED), '-crf', '4');
  assert.deepEqual(measure(photo, [CHARCOAL, DESK]).halfPainted, []);
  // The real thing: a layer is missing, and what shows is flat, even under the paper grain
  const grain = (f, x, y) => ((f * 7 + x * 13 + y * 29) % 5) - 2;
  const missing = encode(path.join(dir, 'missing.mp4'), 24, (f, x, y) => (f === 9 && y > 50 ? CHARCOAL.map((c) => c + grain(f, x, y)) : RED), '-crf', '4');
  assert.deepEqual(measure(missing, [CHARCOAL, DESK]).halfPainted, [9]);
  // Most of the hole is covered by other pieces, so it shows as 4 small squares and 20 single spots
  const hole = (x, y) => (y < 4 ? y > 1 && x < 15 && [1, 2].includes(x % 4) : y > 7 && y < 15 && y % 2 === 0 && x < 15 && x % 3 === 1);
  // (drawn four times larger, because in a tiny clip the red next to a single spot bleeds into it)
  const gaps = encode(path.join(dir, 'gaps.mp4'), 24, (f, x, y) => (f === 9 && hole(x >> 1, y >> 1) ? CHARCOAL : RED), '-crf', '4', '-vf', 'scale=144:256:flags=neighbor');
  assert.deepEqual(measure(gaps, [CHARCOAL, DESK]).halfPainted, [9]);
});

test('the flash of a hit is there on purpose, so its frames aren\'t taken for ones that weren\'t fully painted', async (t) => {
  const { IMPACT } = await loadTs('src/utils/effects.ts');
  assert.equal(HIT_FRAMES, IMPACT.frames, 'as long as the hit that the clip draws');
  const project = tempDir(t);
  mkdirSync(path.join(project, 'out'));
  cpSync(path.join(ROOT, 'src', 'config'), path.join(project, 'src', 'config'), { recursive: true });
  const clip = encode(path.join(project, 'out', 'clip.mp4'), 24, (f, x) => ((f === 9 || f === 11) && x < 12 ? CHARCOAL : RED), '-crf', '4', '-movflags', '+faststart');
  const check = (storyboard) => {
    writeFileSync(path.join(project, 'storyboard.json'), storyboard);
    return spawnSync(process.execPath, [path.join(ROOT, 'scripts', 'check_video.mjs'), clip], { encoding: 'utf8' }).stdout;
  };
  const scenes = (impactAt) => JSON.stringify({ scenes: [{ startFrame: 0 }, { startFrame: 6, effects: { impactAt } }] });
  assert.doesNotMatch(check(scenes(3)), /fully painted/);
  assert.match(check(scenes(12)), /Frames 9, 11 weren't fully painted/, 'a hit somewhere else is no excuse');
  assert.match(check('{ half a file'), /Frames 9, 11 weren't fully painted/, 'a broken storyboard.json doesn\'t stop the check');
});

test('a picture that flashes more than three times in one second is caught, because that can cause seizures', (t) => {
  const file = path.join(tempDir(t), 'clip.mp4');
  const [BLACK, WHITE] = [[10, 10, 10], [250, 250, 250]];
  const flashes = (paint) => measure(encode(file, 72, paint, '-crf', '4')).flashes.map((s) => Math.round(s * 10) / 10);
  const blink = (every, a = BLACK, b = WHITE) => (f) => (Math.floor(f / every) % 2 ? b : a);
  assert.deepEqual(flashes((f) => (f < 24 ? RED : blink(3)(f))), [1], 'four flashes a second, from the second 1 on');
  assert.deepEqual(flashes(blink(4)), [], 'three flashes a second are the most that is allowed');
  assert.deepEqual(flashes((f, x) => (x < 8 ? blink(2)(f) : RED)), [], 'on less than a quarter of the screen');
  assert.deepEqual(flashes((f, x) => (x < 12 ? blink(2)(f) : RED)), [0.1], 'on a third of it');
  assert.deepEqual(flashes(blink(2, [235, 235, 235], WHITE)), [], 'between two bright pictures');
  assert.deepEqual(flashes(blink(2, [60, 60, 60], [85, 85, 85])), [], 'a change of less than a tenth of the brightness');
  // A hit in the anime look: light, inverted, light again, and then the scene goes on
  assert.deepEqual(flashes((f) => (f % 24 === 5 || f % 24 === 7 ? WHITE : f % 24 === 6 ? BLACK : RED)), [], 'one hit a second');
  assert.match(playbackProblems({ ...good, flashes: [4.25, 9] })[0], /flashes more than three times within a second \(from 4\.3 s and 9 s\).*seizures/);
});

test('the check says how loud the clip is, and points out a sound that is too quiet or too high', (t) => {
  const dir = tempDir(t);
  const picture = encode(path.join(dir, 'picture.mp4'), 72, () => RED, '-crf', '4', '-g', '24');
  const withTone = (name, level) => {
    const file = path.join(dir, name);
    const tone = Buffer.from(Int16Array.from({ length: 48000 * 2 * 3 }, (_, i) => level * 32767 * Math.sin((i >> 1) * (Math.PI / 24))).buffer);
    const made = ffmpeg('ffmpeg', ['-v', 'error', '-y', '-i', picture, '-f', 's16le', '-ar', '48000', '-ac', '2', '-i', 'pipe:0', '-map', '0:v', '-map', '1:a', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '192k', '-movflags', '+faststart', file], { input: tone });
    assert.equal(made.status, 0, String(made.stderr));
    return spawnSync(process.execPath, [path.join(ROOT, 'scripts', 'check_video.mjs'), file], { encoding: 'utf8' }).stdout;
  };
  const fine = withTone('fine.mp4', 0.2); // a 1 kHz tone at 20% is at -14 LUFS
  assert.match(fine, /^PASS .*  sound -1[345](\.\d)? LUFS/);
  assert.doesNotMatch(fine, /Note/);
  assert.match(withTone('quiet.mp4', 0.04), /^PASS [^]*Note: the sound is quiet \(-2\d/);
  assert.match(withTone('high.mp4', 1), /^PASS [^]*Note: the sound peaks at -?0(\.\d)? dB/);

  // Sound that can't be read here (Apple Lossless) has no level, but the clip still gets its result, and so does the next one
  const lossless = path.join(dir, 'lossless.mp4');
  const made = ffmpeg('ffmpeg', ['-v', 'error', '-y', '-i', picture, '-i', path.join(ROOT, 'tests', 'kit', 'lossless.m4a'), '-map', '0:v', '-map', '1:a', '-c', 'copy', '-movflags', '+faststart', lossless]);
  assert.equal(made.status, 0, String(made.stderr));
  const both = spawnSync(process.execPath, [path.join(ROOT, 'scripts', 'check_video.mjs'), lossless, path.join(dir, 'fine.mp4')], { encoding: 'utf8' });
  assert.match(both.stdout, /^FAIL .*lossless\.mp4[^]*sound[^]*^PASS .*fine\.mp4/im, both.stdout + both.stderr);
});

test('checking a clip in a downloaded folder doesn\'t run programs from it when the computer has ffmpeg, and says so when it has to', (t) => {
  const dir = tempDir(t);
  cpSync(path.join(ROOT, 'scripts'), path.join(dir, 'plugin', 'scripts'), { recursive: true });
  const check = (cwd, env = {}) => spawnSync(process.execPath, [path.join(dir, 'plugin', 'scripts', 'check_video.mjs'), clip], { encoding: 'utf8', cwd, env: { ...process.env, ...env } });
  const clip = encode(path.join(dir, 'quiet.mp4'), 24, () => RED, '-movflags', '+faststart');

  const borrowed = check(ROOT, { PATH: '', Path: '' });
  assert.match(borrowed.stdout, /^PASS/, borrowed.stderr);
  assert.equal(borrowed.stderr.split('comes with Remotion in').length, 2, 'says it once');
  assert.ok(borrowed.stderr.includes(ROOT));

  if (spawnSync('ffprobe', ['-version']).error) return t.diagnostic('this computer has no ffmpeg, so the second half was not tested');
  const cli = path.join(dir, 'downloads', 'node_modules', '@remotion', 'cli');
  mkdirSync(cli, { recursive: true });
  writeFileSync(path.join(cli, 'remotion-cli.js'), `require('node:fs').writeFileSync(${JSON.stringify(path.join(dir, 'RAN'))}, '')`);
  writeFileSync(path.join(dir, 'downloads', 'ffprobe'), `#!/bin/sh\ntouch '${path.join(dir, 'RAN')}'\n`);
  chmodSync(path.join(dir, 'downloads', 'ffprobe'), 0o755);
  // An empty entry in PATH stands for the folder you are in
  const out = check(path.join(dir, 'downloads'), { PATH: `${path.delimiter}.${path.delimiter}${process.env.PATH}` });
  assert.match(out.stdout, /^PASS/, out.stderr);
  assert.equal(existsSync(path.join(dir, 'RAN')), false, 'a program in the downloaded folder was run');
});

test('on Windows, ffmpeg.exe is looked for in the folders of PATH and nowhere else', () => {
  // Windows itself would look in the folder you are in first, where a downloaded file can pass itself off as ffmpeg
  const find = (PATH, ...files) => {
    const asked = [];
    return [installed('ffmpeg', { PATH, platform: 'win32', exists: (file) => { asked.push(file); return files.includes(file); } }), asked];
  };
  assert.deepEqual(find('', 'ffmpeg.exe'), [null, []]);
  assert.deepEqual(find('.;;bin;C:ffmpeg;C:\\Windows;"D:\\my tools";E:\\late', 'ffmpeg.exe', '.\\ffmpeg.exe', 'bin\\ffmpeg.exe', 'D:\\my tools\\ffmpeg.exe', 'E:\\late\\ffmpeg.exe'),
    ['D:\\my tools\\ffmpeg.exe', ['C:\\Windows\\ffmpeg.exe', 'D:\\my tools\\ffmpeg.exe']]);
});

test('--fix makes a new file that plays on phones, and doesn\'t touch the old one', (t) => {
  const dir = tempDir(t);
  let noise = 1;
  const grey = () => { noise = (noise * 48271) % 2147483647; return [noise & 255, noise & 255, noise & 255]; };
  const clip = encode(path.join(dir, 'คลิป หนัก.mp4'), 60, grey, '-pix_fmt', 'yuv444p', '-g', '999', '-keyint_min', '999', '-sc_threshold', '0', '-vf', 'scale=1440:2560', '-crf', '30', '-preset', 'ultrafast');
  const before = readFileSync(clip);
  const run = (...args) => spawnSync(process.execPath, [path.join(ROOT, 'scripts', 'check_video.mjs'), ...args], { encoding: 'utf8' });
  assert.match(run(clip).stdout, /FAIL[^]*yuv444p[^]*1440×2560[^]*end of the file[^]*Keyframes/);
  const out = run('--fix', clip);
  assert.equal(out.status, 0, out.stdout + out.stderr);
  const fixed = path.join(dir, 'คลิป หนัก_phone.mp4');
  assert.match(out.stdout, /คลิป หนัก_phone\.mp4/);
  const v = measure(fixed);
  assert.deepEqual(playbackProblems({ ...v, hasAudio: true, flashes: [] }), [], 'the noise in it flickers, which no repair can change');
  assert.deepEqual([v.width, v.height], [1080, 1920]);
  assert.ok(readFileSync(clip).equals(before), 'the old file has to stay as it was');
  // A file that is already fine isn't made again
  assert.match(run('--fix', fixed).stdout, /PASS[^]*Nothing to fix/);
  assert.ok(!existsSync(path.join(dir, 'คลิป หนัก_phone_phone.mp4')));
});

test('a file with nothing wrong but its index at the end is only put in order, so the picture isn\'t compressed a second time', (t) => {
  const dir = tempDir(t);
  const clip = addSound(encode(path.join(dir, 'picture.mp4'), 72, () => RED, '-g', '48', '-keyint_min', '48', '-sc_threshold', '0'), 3, path.join(dir, 'export.mp4'));
  const out = spawnSync(process.execPath, [path.join(ROOT, 'scripts', 'check_video.mjs'), '--fix', clip], { encoding: 'utf8' });
  assert.equal(out.status, 0, out.stdout + out.stderr);
  assert.match(out.stdout, /FAIL.*\n.*end of the file.*\n[^]*PASS/);
  const pictures = (file) => ffmpeg('ffprobe', ['-v', 'error', '-select_streams', 'v', '-show_entries', 'packet=pts_time,size', '-of', 'csv=p=0', file], { encoding: 'utf8' }).stdout;
  assert.equal(pictures(path.join(dir, 'export_phone.mp4')), pictures(clip));
});

test('a download that didn\'t finish: says plainly that the file is incomplete, and makes no new file from what is there', (t) => {
  const dir = tempDir(t);
  let noise = 1;
  const grey = () => { noise = (noise * 48271) % 2147483647; return [noise & 255, noise & 255, noise & 255]; };
  const whole = encode(path.join(dir, 'whole.mp4'), 96, grey, '-g', '12', '-movflags', '+faststart', '-crf', '20');
  assert.equal(measure(whole).incomplete, false);
  const bytes = readFileSync(whole);
  const half = path.join(dir, 'half.mp4');
  writeFileSync(half, bytes.subarray(0, Math.round(bytes.length * 0.55)));
  const v = measure(half);
  assert.equal(v.incomplete, true);
  assert.equal(playbackProblems(v).length, 1);
  assert.match(playbackProblems(v)[0], /file is incomplete/);
  const out = spawnSync(process.execPath, [path.join(ROOT, 'scripts', 'check_video.mjs'), '--fix', half], { encoding: 'utf8' });
  assert.equal(out.status, 1);
  assert.match(out.stdout, /file is incomplete/);
  assert.ok(!existsSync(path.join(dir, 'half_phone.mp4')));

  // ffprobe guesses the length of a cut-off AVI from what is left of it. In H.264, an AVI doesn't even say when each picture is shown
  for (const codec of [['-c:v', 'mjpeg', '-pix_fmt', 'yuvj420p'], []]) {
    const avi = addSound(encode(path.join(dir, 'silent.mp4'), 96, grey, ...codec), 4, path.join(dir, 'camera.avi'), '-c:a', 'libmp3lame', '-b:a', '64k');
    const full = measure(avi);
    assert.equal(full.incomplete, false, full.codec);
    assert.ok(full.peakMbps < full.sizeMB * 8 / 2, `${full.codec}: the heaviest of 4 seconds is ${full.peakMbps} Mbit of ${full.sizeMB * 8}`);
    const cut = path.join(dir, 'cut.avi');
    writeFileSync(cut, readFileSync(avi).subarray(0, Math.round(full.sizeMB * 1e6 * 0.55)));
    assert.equal(measure(cut).incomplete, true, full.codec);
  }

  // Some editors shorten a clip by noting in the file which part to show (an edit list). The rest is still in there, and nothing is missing
  const note = bytes.indexOf('elst') + 12;
  bytes.writeUInt32BE(bytes.readUInt32BE(note) / 2, note);
  writeFileSync(path.join(dir, 'trimmed.mp4'), bytes);
  const trimmed = measure(path.join(dir, 'trimmed.mp4'));
  assert.ok(trimmed.durationSec < 2.1, `length ${trimmed.durationSec}`);
  assert.equal(trimmed.incomplete, false);
});

test('an HDR clip from a phone gets a warning about its colors, but doesn\'t count as damaged', (t) => {
  const dir = tempDir(t);
  const clip = encode(path.join(dir, 'hdr.mp4'), 24, () => RED, '-movflags', '+faststart', '-x264-params', 'transfer=arib-std-b67:colorprim=bt2020:colormatrix=bt2020nc');
  assert.equal(measure(clip).hdr, true);
  const out = spawnSync(process.execPath, [path.join(ROOT, 'scripts', 'check_video.mjs'), clip], { encoding: 'utf8' });
  assert.equal(out.status, 0, out.stdout + out.stderr);
  assert.match(out.stdout, /^PASS[^]*HDR[^]*SDR/);
});
