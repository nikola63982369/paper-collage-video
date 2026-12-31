// Cutting raw footage (npm run cut): a list of the parts to keep becomes a timeline for a video editing program, and captions that fit it
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { chmodSync, copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { after, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { ffmpeg } from '../../scripts/ffmpeg.mjs';
import { RATE, wavOf } from '../../scripts/loudness.mjs';
import { ROOT } from '../../scripts/root.mjs';
import { secondsAt } from '../../scripts/timeline_file.mjs';
import { captions, near, read, whole } from './timeline_reader.mjs';

const run = (tool, args, options) => {
  const done = ffmpeg(tool, ['-v', 'error', ...args], options);
  assert.equal(done.status, 0, String(done.stderr));
  return done.stdout;
};

/** Plain pictures, one after another, from this test */
const raw = (colors, W, H, fps, bytes) => ['-f', 'image2pipe', '-frame_size', String(W * H * bytes), '-c:v', 'rawvideo', '-pix_fmt', colors, '-video_size', `${W}x${H}`, '-framerate', fps, '-i', 'pipe:0'];

const shelf = mkdtempSync(path.join(tmpdir(), 'footage-'));
after(() => rmSync(shelf, { recursive: true, force: true }));
/** A pretend recording, gray and tiny. sound = one channel, or a tone all the way through. late = how many seconds it starts after the picture */
const film = (name, { seconds, fps, size: [W, H] = [32, 18], sound = true, late = 0, options = [] }) => {
  const file = path.join(shelf, name);
  const [n, d = 1] = fps.split('/').map(Number);
  const wav = path.join(shelf, `${path.parse(name).name}.wav`);
  if (sound) writeFileSync(wav, wavOf([sound === true ? Float32Array.from({ length: seconds * RATE }, (_, i) => Math.sin(i / 20) / 4) : sound]));
  run('ffmpeg', ['-y', ...raw('yuv420p', W, H, fps, 1.5), ...(sound ? ['-itsoffset', String(late), '-i', wav, '-c:a', 'aac'] : []), '-c:v', 'libx264', ...options, file],
    { input: Buffer.alloc((Math.round((seconds * n) / d) * W * H * 3) / 2, 128) });
  return file;
};

// A camera that counts the time of day, a phone held upright, and a chart without sound
const CAM = film('cam.mov', { seconds: 12, fps: '30000/1001', options: ['-timecode', '10:20:30;00'] });
run('ffmpeg', ['-y', '-display_rotation:v:0', '-90', '-i', film('flat.mov', { seconds: 8, fps: '30' }), '-c', 'copy', path.join(shelf, 'phone.mov')]);
const PHONE = path.join(shelf, 'phone.mov');
const CHART = film('chart.mp4', { seconds: 5, fps: '25', sound: false });
/** One second of sound between two of silence, like someone saying a few words */
const TALK = film('few_words.mov', { seconds: 3, fps: '30', sound: Float32Array.from({ length: 3 * RATE }, (_, i) => (i > RATE && i < 2 * RATE ? Math.sin(i / 20) / 4 : 0)) });

const CUT = path.join(ROOT, 'scripts', 'cut.mjs');
/** A folder with recordings in it. files = { name in the folder: recording }, npm = as if it was started with npm run cut */
const folder = (t, files = {}, npm = false) => {
  const dir = mkdtempSync(path.join(tmpdir(), 'cut-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  for (const [name, from] of Object.entries(files)) copyFileSync(from, path.join(dir, name));
  const at = (name) => path.join(dir, name);
  const go = (...args) => spawnSync(process.execPath, [CUT, ...args], { encoding: 'utf8', cwd: dir, env: { ...process.env, npm_lifecycle_event: npm ? 'cut' : 'test:kit' } });
  const cut = (list) => {
    writeFileSync(at('cut_list.json'), typeof list === 'string' ? list : JSON.stringify(list));
    const done = go('cut_list.json');
    return { ...done, xml: existsSync(at('rough_cut.fcpxml')) && readFileSync(at('rough_cut.fcpxml'), 'utf8'), srt: existsSync(at('captions.srt')) && readFileSync(at('captions.srt'), 'utf8') };
  };
  return { dir, at, go, cut };
};

const LIST = {
  project_name: 'EP01 <"&">', fps: 30, width: 1080, height: 1920,
  assets: [{ id: 'cam', file: 'กล้อง 1 & 2.mov', duration_sec: 999, has_audio: true }, { id: 'phone', file: 'phone.mov' }, { id: 'chart', file: 'chart.mp4' }],
  a_roll: [
    { asset_id: 'phone', start: 0.5, end: 3, text: 'สวัสดีครับ' },
    { asset_id: 'cam', start: 2, end: 6.5 },
    { asset_id: 'phone', start: 4, end: 7, text: 'ขอบคุณ & ลาก่อน' },
  ],
  b_roll: [{ asset_id: 'chart', timeline_start: 1, start: 1, duration: 3 }, { asset_id: 'cam', timeline_start: 6, start: 8, duration: 2, lane: 2, mute: false }, { asset_id: 'phone', timeline_start: 5, duration: 1 }],
};
const FILES = { 'กล้อง 1 & 2.mov': CAM, 'phone.mov': PHONE, 'chart.mp4': CHART };

test('npm run cut: every part of the list plays at the right time, from the right place in its file', (t) => {
  const { at, cut } = folder(t, FILES);
  const done = cut(LIST);
  assert.equal(done.status, 0, done.stderr);
  const line = read(done.xml);
  assert.deepEqual([line.fps, line.size, line.seconds], [30, [1080, 1920], 10]);
  const want = [ // when, which file, from where in the file, how long, on which track
    [0, 'phone.mov', 0.5, 2.5, 0], [1, 'chart.mp4', 1, 3, 1], [2.5, 'กล้อง 1 & 2.mov', 2, 4.5, 0], [5, 'phone.mov', 0, 1, 1], [6, 'กล้อง 1 & 2.mov', 8, 2, 2], [7, 'phone.mov', 4, 3, 0],
  ];
  assert.equal(line.clips.length, want.length);
  want.forEach(([when, file, from, seconds, lane], i) => {
    const clip = line.clips[i];
    assert.deepEqual([fileURLToPath(clip.source.file), clip.lane], [at(file), lane]);
    near(clip.at, when, 1e-6, `clip ${i} on the timeline`);
    near(clip.seconds, seconds, 1e-6, `clip ${i} length`);
    near(clip.from, from, 0.02, `clip ${i} in its file`); // the nearest picture of the file
    whole(clip.from * line.formatOf(clip).fps, `clip ${i} in pictures of its file`);
  });
  // A clip on top is silent, unless the list says that it isn't. Turned down, not taken away, so its sound can be brought back
  assert.deepEqual(line.clips.map((c) => c.volume), [undefined, undefined, undefined, '-96dB', undefined, undefined]);
  assert.match(done.xml, /project name="EP01 &lt;&quot;&amp;&quot;&gt;"/);
});

test('npm run cut: every file keeps its own size, frame rate, length and timecode, whatever the list says', (t) => {
  const { cut } = folder(t, FILES);
  const line = read(cut(LIST).xml);
  const [phone, chart, cam] = line.clips;
  assert.deepEqual(line.formatOf(phone), { fps: 30, size: [18, 32] }); // held upright
  assert.deepEqual(line.formatOf(chart), { fps: 25, size: [32, 18] });
  near(line.formatOf(cam).fps, 30000 / 1001, 1e-6, 'the frame rate of the camera');
  near(line.lengthOf(cam), 12, 0.05, 'the length of the camera file');
  // Editing programs look for a part of a file by its timecode, so a file that starts at 10:20:30 can't be said to start at 0
  near(line.startOf(cam), secondsAt('10:20:30;00', [30000, 1001]), 1e-6, 'the timecode of the camera file');
  assert.equal(line.startOf(phone), 0);
  assert.deepEqual([chart.source.hasAudio, cam.source.hasAudio, cam.tcFormat, phone.tcFormat], [undefined, '1', 'DF', 'NDF']);
});

test('npm run cut: a recording of another shape fills the screen, and a part can be shown larger', (t) => {
  const { cut } = folder(t, FILES);
  const scales = (list) => read(cut({ ...LIST, b_roll: [], ...list }).xml).clips.map((c) => Number(c.transform?.scale.split(' ')[0] ?? 1));
  const across = (1920 / 18) / (1080 / 32); // a wide clip in an upright video, larger than one that shows all of it
  const near4 = (got, want) => got.forEach((s, i) => near(s, want[i], 1e-4, `scale ${i}`));
  near4(scales({ a_roll: [{ asset_id: 'phone', start: 0, end: 1 }, { asset_id: 'phone', start: 2, end: 3, zoom: 1.12 }, { asset_id: 'cam', start: 2, end: 3 }, { asset_id: 'cam', start: 4, end: 5, fit: true }] }), [1, 1.12, across, 1]);
  near4(scales({ a_roll: LIST.a_roll.slice(0, 1), b_roll: [{ asset_id: 'chart', timeline_start: 1, duration: 1, zoom: 1.5 }] }), [1, across * 1.5]);
  assert.match(cut({ ...LIST, a_roll: [{ asset_id: 'phone', start: 0, end: 1, zoom: 'big' }] }).stderr, /a_roll 1: .*zoom/);
  // Cutting off the sides of a talk can cut off the person, so it says that it does
  assert.match(cut({ ...LIST, a_roll: LIST.a_roll.slice(1, 2), b_roll: [] }).stdout, /"fit": true/);
  // The same goes for a chart on top, which loses its numbers. Shown as a whole, it loses nothing
  const chart = (more) => cut({ ...LIST, a_roll: LIST.a_roll.slice(0, 1), b_roll: [{ asset_id: 'chart', timeline_start: 1, duration: 1, ...more }] }).stdout;
  assert.match(chart(), /chart\.mp4 is 32 x 18.*cut off/);
  assert.doesNotMatch(chart({ fit: true }), /cut off/);
});

test('npm run cut: says when the footage is HDR, because its colors look wrong in a normal project', (t) => {
  const hdr = film('hdr.mov', { seconds: 3, fps: '30', options: ['-x264-params', 'transfer=arib-std-b67:colorprim=bt2020:colormatrix=bt2020nc'] });
  const { cut } = folder(t, { 'IMG 1.MOV': hdr, 'chart.mp4': CHART });
  const list = { assets: [{ id: 'phone', file: 'IMG 1.MOV' }, { id: 'chart', file: 'chart.mp4' }], a_roll: [{ asset_id: 'phone', start: 0, end: 2 }] };
  assert.match(cut(list).stdout, /IMG 1\.MOV.*HDR.*Color Management/);
  assert.doesNotMatch(cut({ ...list, a_roll: [{ asset_id: 'chart', start: 0, end: 2 }] }).stdout, /HDR/);
});

test('a timecode is counted in the pictures of its file', () => {
  const hours = (timecode, rate) => secondsAt(timecode, rate) / 3600;
  near(hours('01:00:00:00', [24, 1]), 1, 1e-9, '24');
  near(hours('01:00:00:00', [24000, 1001]), 1.001, 1e-9, '23.976');
  near(hours('10:00:00;00', [30000, 1001]), 10, 2e-5, '29.97 with numbers left out'); // still a picture off after ten hours, which is normal
  near(hours('10:00:00;00', [60000, 1001]), 10, 2e-5, '59.94 with numbers left out');
  near(secondsAt('00:01:00;02', [30000, 1001]), 60.06, 1e-6, 'the first number after the ones that are left out');
});

test('npm run cut: a list for a single recording works too, and the timeline runs as fast as the footage does', (t) => {
  const { cut } = folder(t, { 'cam.mov': CAM });
  const done = cut({ project_name: 'EP02', source_video: 'cam.mov', fps: 30, width: 1080, height: 1920, total_source_duration_sec: 12, segments: [{ start: 1, end: 3, text: 'หนึ่ง' }, { start: 5, end: 9.99, text: 'สอง' }] });
  assert.equal(done.status, 0, done.stderr);
  const line = read(done.xml);
  near(line.fps, 30000 / 1001, 1e-6, 'the frame rate');
  assert.match(done.stdout, /29\.97/);
  // With numbers left out, the timecode runs like a clock. Without that it's 3.6 seconds behind after an hour, and captions that are placed by timecode would be too
  assert.match(done.xml, /<sequence [^>]*tcFormat="DF"/);
  assert.deepEqual(line.clips.map((c) => c.lane), [0, 0]);
  whole(line.clips[1].at * line.fps, 'the second part in pictures of the timeline');
  // Without size and frame rate, the timeline is like the first recording
  const same = read(cut({ source_video: 'cam.mov', segments: [{ start: 1, end: 3 }] }).xml);
  near(same.fps, 30000 / 1001, 1e-6, 'the frame rate');
  assert.deepEqual(same.size, [32, 18]);
});

test('npm run cut: the captions follow the new timeline, and a long line is cut into short ones between words', (t) => {
  const { at, cut } = folder(t, { 'cam.mov': CAM });
  const long = 'วันนี้จะพาไปกินก๋วยเตี๋ยวเรือสามร้านที่อยู่ใกล้รถไฟฟ้า ร้านแรกเปิดมาสี่สิบปีแล้ว น้ำซุปเข้มข้นมาก';
  const list = { source_video: 'cam.mov', fps: 29.97, width: 1080, height: 1920, segments: [{ start: 0, end: 1 }, { start: 2, end: 8, text: long }, { start: 9, end: 10.5, text: ' จบ\nแล้ว ' }] };
  const said = captions(cut(list).srt);
  assert.ok(said.length >= 4, `${said.length} captions`);
  near(said[0][0], 1, 0.04, 'the first caption');
  near(said[said.length - 2][1], 7, 0.04, 'the end of the long line');
  assert.equal(said[said.length - 1][2], 'จบ แล้ว');
  said.forEach(([from, to, text], i) => {
    assert.ok(to - from > 0.7 && (!i || from >= said[i - 1][1]), `caption ${i + 1}: ${from} to ${to}`);
    assert.ok(text.replace(/\p{M}/gu, '').length <= 28, text); // a vertical video has room for fewer letters
  });
  assert.equal(said.slice(0, -1).map((c) => c[2]).join('').replaceAll(' ', ''), long.replaceAll(' ', ''));
  // With the times of the words next to the recording, a caption comes when its words are said
  const words = [...new Intl.Segmenter('th', { granularity: 'word' }).segment(long)].filter((w) => w.isWordLike).map((w) => w.segment);
  writeFileSync(at('cam.json'), JSON.stringify({ words: words.map((word, i) => ({ word, start: 2 + (i < 6 ? i * 0.1 : 4.5 + i * 0.05), end: 2.05 + (i < 6 ? i * 0.1 : 4.5 + i * 0.05) })) }));
  const heard = captions(cut(list).srt);
  near(heard[1][0], 1 + 4.5, 0.6, 'the second caption, whose words come after a long pause');
});

test('npm run cut: mistakes in the list are named, all of them at once, and nothing is written', (t) => {
  const { at, go, cut } = folder(t, { 'cam.mov': CAM });
  const missing = go();
  assert.equal(missing.status, 1);
  assert.match(missing.stderr, /cut_list\.json/);
  assert.match(cut('{ "assets": [ ').stderr, /cut_list\.json/);
  const assets = [{ id: 'cam', file: 'cam.mov' }];
  const wrong = cut({
    assets: [...assets, { id: 'gone', file: 'gone.mov' }],
    a_roll: [{ asset_id: 'cam', start: 1, end: 3 }, { asset_id: 'camera', start: 1, end: 3 }, { asset_id: 'cam', start: 5, end: 4 }, { asset_id: 'cam', start: 5, end: 40 }, { asset_id: 'cam', start: '0:05', end: 7 }],
    b_roll: [{ asset_id: 'cam', timeline_start: 300, duration: 2 }, { asset_id: 'cam', timeline_start: 0, start: 11, duration: 5 }],
  });
  assert.equal(wrong.status, 1);
  for (const [who, why] of [['gone', /gone\.mov/], ['a_roll 2', /camera/], ['a_roll 3', /end/], ['a_roll 4', /12\.0 s/], ['a_roll 5', /start/], ['b_roll 1', /300/], ['b_roll 2', /12\.0 s/]]) {
    const row = wrong.stderr.split('\n').find((l) => l.trim().startsWith(`${who}:`));
    assert.match(row ?? '', why, `${who} in:\n${wrong.stderr}`);
  }
  assert.ok(!existsSync(at('rough_cut.fcpxml')) && !existsSync(at('captions.srt')));
  assert.match(cut({ assets }).stderr, /a_roll/);
  // With two recordings of the same name, the parts would come from the wrong one
  const twice = cut({ assets: [...assets, { id: 'cam', file: 'cam.mov' }], a_roll: [{ asset_id: 'cam', start: 1, end: 3 }] });
  assert.match(twice.stderr, /assets 2: .*"cam".*twice/);
  const a_roll = [{ asset_id: 'cam', start: 1, end: 9 }];
  for (const [row, why] of [[{ timeline_start: 0 }, /"duration"/], [{ timeline_start: 0, duration: '2' }, /"duration"/], [{ duration: 2 }, /"over".*"timeline_start"/], [{ over: 2, timeline_start: 1, duration: 2 }, /"over".*"timeline_start"/], [{ over: 'start', duration: 2 }, /"over"/], [{ over: 9.5, duration: 2 }, /9\.5 s.*cut out/]]) {
    assert.match(cut({ assets, a_roll, b_roll: [{ asset_id: 'cam', ...row }] }).stderr, new RegExp(`b_roll 1: .*${why.source}`), JSON.stringify(row));
  }
});

test('npm run cut: a clip on top stays with the words it goes with when the cut changes', (t) => {
  const { cut } = folder(t, { 'cam.mov': CAM, 'phone.mov': PHONE, 'chart.mp4': CHART });
  const assets = [{ id: 'cam', file: 'cam.mov' }, { id: 'phone', file: 'phone.mov' }, { id: 'chart', file: 'chart.mp4' }];
  const parts = [{ asset_id: 'cam', start: 1, end: 3 }, { asset_id: 'cam', start: 4, end: 6 }, { asset_id: 'cam', start: 7, end: 11 }];
  const chart = { asset_id: 'chart', over: 8, duration: 1.5 };
  const when = (a_roll, row = chart) => {
    const done = cut({ assets, fps: 29.97, width: 1080, height: 1920, a_roll, b_roll: [row] });
    assert.equal(done.status, 0, done.stderr);
    return read(done.xml).clips.find((c) => c.lane === 1).at;
  };
  near(when(parts), 5, 0.04, 'the clip'); // two parts of 2 s come before the one it belongs to
  near(when(parts.slice(1)), 3, 0.04, 'the clip, without the first part');
  near(when([parts[2], parts[0]]), 1, 0.04, 'the clip, with its part at the start');
  // The recording has to be named if there is more than one
  const both = [parts[2], { asset_id: 'phone', start: 0, end: 4 }];
  near(when(both, { ...chart, over: 2, over_id: 'phone' }), 6, 0.04, 'the clip over the second recording');
  assert.match(cut({ assets, a_roll: both, b_roll: [chart] }).stderr, /b_roll 1: .*"over_id"/);
  // If a moment plays twice, the clip comes in the first time
  near(when([parts[2], parts[0], parts[2]]), 1, 0.04, 'the clip whose part comes twice');
  // Only a moment that was taken out is called one
  assert.match(cut({ assets, a_roll: parts.slice(0, 2), b_roll: [chart] }).stderr, /b_roll 1: goes over 8 s of the recording, .*cut out/);
  const misnamed = cut({ assets, a_roll: both, b_roll: [{ ...chart, over_id: 'camera' }] }).stderr;
  assert.match(misnamed, /b_roll 1: .*no recording with the id "camera".*cam, phone, chart/);
  assert.doesNotMatch(misnamed, /cut out/);
  const mistaken = cut({ assets, a_roll: [parts[0], { ...parts[2], end: 40 }], b_roll: [chart] }).stderr;
  assert.match(mistaken, /a_roll 2: /);
  assert.doesNotMatch(mistaken, /b_roll 1/, 'the mistake is in the part, and not in the clip that goes with it');
});

test('npm run cut: clips on top can follow each other without a gap', (t) => {
  const { cut } = folder(t, { 'phone.mov': PHONE });
  // Rounded on its own, the length of the first clip would be a picture too long or too short
  for (const [first, long, next] of [[1.25, 2.45, 3.7], [0.49, 0.55, 1.04], [1.01, 1.01, 2.02]]) {
    const row = (timeline_start, duration) => ({ asset_id: 'phone', timeline_start, duration });
    const done = cut({ assets: [{ id: 'phone', file: 'phone.mov' }], a_roll: [{ start: 0, end: 6 }], b_roll: [row(first, long), row(next, 1)] });
    assert.equal(done.status, 0, done.stderr);
    const [a, b] = read(done.xml).clips.filter((c) => c.lane);
    near(a.at + a.seconds, b.at, 1e-6, 'the end of the first clip');
  }
  const row = (timeline_start, duration) => ({ asset_id: 'phone', timeline_start, duration });
  const crowded = cut({ assets: [{ id: 'phone', file: 'phone.mov' }], a_roll: [{ start: 0, end: 6 }], b_roll: [row(0, 1.5), row(1, 1), row(3, 1), row(3.5, 1)] });
  assert.match(crowded.stderr, /b_roll 2: .*b_roll 1 .*\n.*b_roll 4: .*b_roll 3 /);
});

test('npm run cut: captions of an earlier cut are not taken for the ones of this timeline', (t) => {
  const { cut } = folder(t, { 'cam.mov': CAM });
  const list = { source_video: 'cam.mov', segments: [{ start: 1, end: 3, text: 'hello' }] };
  assert.doesNotMatch(cut(list).stdout, /earlier cut/);
  assert.match(cut({ ...list, segments: [{ start: 1, end: 3 }] }).stdout, /captions\.srt.*earlier cut/);
});

test('npm run cut: footage at an unusual speed gets a timeline that editing programs know', (t) => {
  const sound = Float32Array.from({ length: 3 * RATE }, (_, i) => (i > RATE && i < 2 * RATE ? Math.sin(i / 20) / 4 : 0));
  const { at, go, cut } = folder(t, { 'webcam.mp4': film('webcam.mp4', { seconds: 3, fps: '15', sound }), 'old.mov': film('old.mov', { seconds: 3, fps: '2997/100' }), 'phone.mov': PHONE, 'chart.mp4': CHART });
  // A webcam with 15 pictures a second: each of them is shown twice, and nothing stutters
  assert.equal(go('webcam.mp4').status, 0);
  assert.equal(JSON.parse(readFileSync(at('cut_list.json'), 'utf8')).fps, 30);
  const webcam = go();
  assert.equal(webcam.status, 0, webcam.stderr);
  assert.doesNotMatch(webcam.stdout, /stutter/);
  near(read(readFileSync(at('rough_cut.fcpxml'), 'utf8')).fps, 30, 1e-9, 'the timeline of the webcam');
  // A program that writes 29.97 as 2997/100 means 30000/1001
  const old = cut({ source_video: 'old.mov', fps: 29.97, segments: [{ start: 0, end: 2 }] });
  near(read(old.xml).fps, 30000 / 1001, 1e-9, 'the timeline of the old file');
  assert.match(old.xml, /<sequence [^>]*tcFormat="DF"/);
  assert.doesNotMatch(old.stdout, /29\.97 frames a second and/);
  const says = (file, fps) => cut({ source_video: file, fps, segments: [{ start: 0, end: 2 }] }).stdout;
  assert.doesNotMatch(says('phone.mov', 60), /stutter/);
  assert.match(says('chart.mp4', 30), /25 frames a second and the timeline 30, so movement may stutter\. With "fps": 25/);
  assert.match(says('phone.mov', 24), /stutter/);
  // Screens run at speeds that no editing program knows. Showing every second, third or fourth picture is even
  for (const [fps, best] of [[90, 30], [144, 48], [75, 25], [240, 60]]) {
    copyFileSync(film(`screen${fps}.mp4`, { seconds: 3, fps: `${fps}`, sound }), at(`screen${fps}.mp4`));
    rmSync(at('cut_list.json'));
    go(`screen${fps}.mp4`);
    assert.equal(jsonIn(at('cut_list.json')).fps, best, `${fps} pictures a second`);
    assert.doesNotMatch(go().stdout, /stutter/, `${fps} pictures a second`);
  }
  // Nothing is even for 45, so no speed is named that wouldn't help either
  copyFileSync(film('odd.mp4', { seconds: 3, fps: '45' }), at('odd.mp4'));
  assert.match(says('odd.mp4', 48), /may stutter$/m);
});

test('npm run cut: says what to do with a recording that does not say how long it is', (t) => {
  const { at, go } = folder(t);
  writeFileSync(at('from a browser.webm'), run('ffmpeg', ['-i', TALK, '-c', 'copy', '-f', 'matroska', 'pipe:1']));
  const done = go('from a browser.webm');
  assert.equal(done.status, 1);
  assert.match(done.stderr, /from a browser\.webm .*how long.*move the old one out of the folder/);
  assert.doesNotMatch(done.stderr, /still picture/);
  // Its advice works
  run('ffmpeg', [...done.stderr.match(/: ffmpeg (.*)/)[1].matchAll(/"([^"]*)"|(\S+)/g)].map(([, quoted, word]) => (quoted === undefined ? word : at(quoted))));
  assert.equal(go('from a browser.mp4').status, 0);
  run('ffmpeg', ['-y', '-i', TALK, '-frames:v', '1', at('photo.png')]);
  rmSync(at('cut_list.json'));
  assert.match(go('photo.png').stderr, /still picture/);
});

test('npm run cut: a recording on another computer can be cut if the list says how long it is', (t) => {
  const { at, cut } = folder(t);
  const file = 'D:\\Video Projects\\EP01\\talk.mov';
  const list = { fps: 25, width: 1080, height: 1920, assets: [{ id: 'talk', file }, { id: 'b', file: 'b.mov', duration_sec: 9, fps: 50, width: 1920, height: 1080, timecode: '01:00:00:00', has_audio: false }], a_roll: [{ asset_id: 'talk', start: 1, end: 3 }, { asset_id: 'b', start: 1, end: 3 }] };
  assert.match(cut(list).stderr, /talk: .*duration_sec/);
  list.assets[0].duration_sec = 60;
  const done = cut(list);
  assert.equal(done.status, 0, done.stderr);
  const [talk, b] = read(done.xml).clips;
  assert.equal(talk.source.file, 'file:///D:/Video%20Projects/EP01/talk.mov');
  assert.equal(fileURLToPath(b.source.file), at('b.mov'));
  const line = read(done.xml);
  assert.deepEqual([line.formatOf(talk), line.formatOf(b), line.startOf(b), b.source.hasAudio], [{ fps: 25, size: [1080, 1920] }, { fps: 50, size: [1920, 1080] }, 3600, undefined]);
  assert.match(done.stdout, /talk\.mov/);
});

test('npm run cut with a recording: makes a first list of everything that is said, without the pauses', (t) => {
  const says = [[1, 3], [3.25, 5], [6.5, 8]];
  const sound = Float32Array.from({ length: 10 * RATE }, (_, i) => (says.some(([a, b]) => i / RATE >= a && i / RATE < b) ? Math.sin(i / 20) / 4 : 0));
  const { at, go } = folder(t, { 'talk.mov': film('talk.mov', { seconds: 10, fps: '30', sound }) });
  writeFileSync(at('talk.json'), JSON.stringify({ segments: [{ words: [{ word: ' Hello', start: 1, end: 1.4 }, { word: ' there.', start: 1.5, end: 2 }, { word: ' Bye.', start: 6.6, end: 7 }] }] }));
  const done = go('talk.mov');
  assert.equal(done.status, 0, done.stderr);
  const { assets, a_roll: parts } = JSON.parse(readFileSync(at('cut_list.json'), 'utf8'));
  assert.deepEqual(assets, [{ id: 'talk', file: 'talk.mov' }]);
  assert.equal(parts.length, 2); // a short pause stays
  for (const [i, [from, to, text]] of [[1, 5, 'Hello there.'], [6.5, 8, 'Bye.']].entries()) {
    assert.ok(parts[i].start < from && parts[i].start > from - 0.3 && parts[i].end > to && parts[i].end < to + 0.3, JSON.stringify(parts[i]));
    assert.equal(parts[i].text, text);
  }
  assert.match(done.stdout, /10\.0 s/);
  // The list may have been worked on, so it's never replaced
  const again = go('talk.mov');
  assert.equal(again.status, 1);
  assert.match(again.stderr, /cut_list\.json/);
  assert.equal(go('cut_list.json').status, 0);
});

test('npm run cut with a folder: takes all the recordings in it by name, and the ones without sound wait for a place on top', (t) => {
  const { dir, at, go } = folder(t);
  mkdirSync(at('01_RAW'));
  for (const name of ['take10.mov', 'take2.mov']) copyFileSync(TALK, at(path.join('01_RAW', name)));
  copyFileSync(CHART, at(path.join('01_RAW', 'a chart.mp4')));
  for (const name of ['._take2.mov', 'notes.txt', 'take2.srt']) writeFileSync(at(path.join('01_RAW', name)), '1\n00:00:01,000 --> 00:00:02,000\nสวัสดี\n');
  const done = go('01_RAW');
  assert.equal(done.status, 0, done.stderr);
  // The list goes where the command is run, and not in with the footage
  const list = JSON.parse(readFileSync(at('cut_list.json'), 'utf8'));
  assert.deepEqual(list.assets, [{ id: 'a chart', file: '01_RAW/a chart.mp4' }, { id: 'take2', file: '01_RAW/take2.mov' }, { id: 'take10', file: '01_RAW/take10.mov' }]);
  assert.deepEqual(list.a_roll.map((p) => [p.asset_id, p.text]), [['take2', 'สวัสดี'], ['take10', undefined]]);
  assert.deepEqual([list.width, list.height, list.fps], [32, 18, 30], 'the timeline is like the first recording in which someone talks');
  assert.match(done.stdout, /a chart\.mp4.*no sound.*b_roll/);
  assert.equal(go().status, 0);
  assert.ok(existsSync(path.join(dir, 'rough_cut.fcpxml')));
  mkdirSync(at('empty'));
  assert.match(go('empty').stderr, /empty/);
  assert.match(go(path.join('01_RAW', 'a chart.mp4')).stderr, /cut_list\.json is there already/);
  rmSync(at('cut_list.json'));
  assert.match(go(path.join('01_RAW', 'a chart.mp4')).stderr, /nothing to hear/);
});

test('npm run cut: footage on another drive stays there, and the list still goes where the command is run', (t) => {
  const drive = folder(t, { 'กล้อง A.mov': TALK });
  const { at, go } = folder(t);
  const done = go(drive.dir);
  assert.equal(done.status, 0, done.stderr);
  const { assets } = JSON.parse(readFileSync(at('cut_list.json'), 'utf8'));
  // A full path, so it still fits when the folder of the video is moved
  assert.deepEqual(assets, [{ id: 'กล้อง A', file: drive.at('กล้อง A.mov').replaceAll('\\', '/') }]);
  assert.equal(go().status, 0);
  assert.equal(fileURLToPath(read(readFileSync(at('rough_cut.fcpxml'), 'utf8')).clips[0].source.file), drive.at('กล้อง A.mov'));
  assert.deepEqual(readdirSync(drive.dir), ['กล้อง A.mov']);
});

test('npm run cut: the messages name the command the way it was started, so it can be copied from them', (t) => {
  const plain = folder(t);
  assert.ok(plain.go().stderr.includes(`node "${CUT}" 01_RAW`), plain.go().stderr); // from the plugin, in a folder that has no package.json
  assert.match(folder(t, {}, true).go().stderr, /npm run cut 01_RAW/);
});

test('npm run cut with a recording: every line of an .srt finds its part, although its times are half a second off', (t) => {
  // The sound starts 0.4 s after the picture, which happens in videos from phones
  const says = [[0.6, 2.6], [3.2, 5], [5.5, 7]];
  const sound = Float32Array.from({ length: 8 * RATE }, (_, i) => (says.some(([a, b]) => i / RATE >= a && i / RATE < b) ? Math.sin(i / 20) / 4 : 0));
  const { at, go } = folder(t, { 'late.mov': film('late.mov', { seconds: 9, fps: '30', sound, late: 0.4 }) });
  writeFileSync(at('late.srt'), `\uFEFF${[['00:00:00,500 --> 00:00:03,300', 'หนึ่ง ร้านแรก'], ['00:00:02,800 --> 00:00:05,000', '<i>สอง</i> ร้าน\r\nต่อไป'], ['00:00:05,200 --> 00:00:08,500', 'three, the end']].map(([times, text], i) => `${i + 1}\r\n${times}\r\n${text}\r\n`).join('\r\n')}`);
  const done = go('late.mov');
  assert.equal(done.status, 0, done.stderr);
  const { a_roll: parts } = JSON.parse(readFileSync(at('cut_list.json'), 'utf8'));
  assert.deepEqual(parts.map((p) => p.text), ['หนึ่ง ร้านแรก', 'สอง ร้าน ต่อไป', 'three, the end']);
  parts.forEach(({ start, end }, i) => assert.ok(start < says[i][0] + 0.4 && start > says[i][0] + 0.2 && end > says[i][1] + 0.4 && end < says[i][1] + 0.7, `part ${i + 1}: ${start} to ${end}`));
  // How long a pause has to be to be cut out can be set
  rmSync(at('cut_list.json'));
  assert.equal(go('late.mov', '0.8').status, 0);
  assert.equal(JSON.parse(readFileSync(at('cut_list.json'), 'utf8')).a_roll.length, 1);
});

test('npm run cut with a recording: reads the words of auto-editor, one a line and in thousandths of a second', (t) => {
  const says = [[1, 3], [4, 6]];
  const sound = Float32Array.from({ length: 7 * RATE }, (_, i) => (says.some(([a, b]) => i / RATE >= a && i / RATE < b) ? Math.sin(i / 20) / 4 : 0));
  const { at, go } = folder(t, { 'talk.mov': film('words.mov', { seconds: 7, fps: '30', sound }) });
  const cues = [[1000, 1400, 'So'], [1500, 2900, 'welcome.'], [2900, 4900, '1.'], [4900, 6000, 'ร้านแรก เปิดเช้า']]; // the 1. is said after the pause, and its time takes in the pause
  writeFileSync(at('talk.json'), cues.map(([start, end, text]) => `${JSON.stringify({ start, end, text })}\n`).join(''));
  assert.equal(go('talk.mov').status, 0);
  assert.deepEqual(JSON.parse(readFileSync(at('cut_list.json'), 'utf8')).a_roll.map((p) => p.text), ['So welcome.', '1. ร้านแรก เปิดเช้า']);
  // Other programs put spaces in between
  writeFileSync(at('talk.json'), cues.map(([start, end, text]) => `{ "start": ${start}, "end": ${end}, "text": "${text}" }\n`).join(''));
  rmSync(at('cut_list.json'));
  assert.equal(go('talk.mov').status, 0);
  assert.equal(JSON.parse(readFileSync(at('cut_list.json'), 'utf8')).a_roll[0].text, 'So welcome.');
  writeFileSync(at('talk.json'), '{"start":1000,"end":14');
  rmSync(at('cut_list.json'));
  assert.match(go('talk.mov').stderr, /talk\.json/);
});

test('npm run cut with a recording: reads words that come without spaces, and transcripts that only have the times of whole lines', (t) => {
  const says = [[1, 3], [4, 6]];
  const sound = Float32Array.from({ length: 7 * RATE }, (_, i) => (says.some(([a, b]) => i / RATE >= a && i / RATE < b) ? Math.sin(i / 20) / 4 : 0));
  const { at, go } = folder(t, { 'talk.mov': film('spaces.mov', { seconds: 7, fps: '30', sound }) });
  const texts = (transcript) => {
    writeFileSync(at('talk.json'), JSON.stringify(transcript));
    rmSync(at('cut_list.json'), { force: true });
    const done = go('talk.mov');
    assert.equal(done.status, 0, done.stderr);
    return [JSON.parse(readFileSync(at('cut_list.json'), 'utf8')).a_roll.map((p) => p.text), done.stdout];
  };
  const word = (text, start, end) => ({ word: text, start, end });
  // The way the guide asks for it. Thai is written without spaces between words, and no language has one before a full stop
  assert.deepEqual(texts([word('Hello', 1, 1.4), word('there', 1.5, 1.9), word('friends', 2, 2.8), word('.', 2.8, 2.9), word('สวัสดี', 4, 4.4), word('ครับ', 4.4, 4.8), word('render', 5, 5.5), word('3', 5.6, 5.9)])[0], ['Hello there friends.', 'สวัสดีครับ render 3']);
  // Whisper without the times of the words
  assert.deepEqual(texts({ text: '', segments: [{ start: 1, end: 3, text: ' Hello there friends.' }, { start: 4, end: 6, text: ' Good coffee.' }] })[0], ['Hello there friends.', 'Good coffee.']);
  // There is a transcript, so it can't say that there is none
  const [none, said] = texts({ text: 'Hello there friends.' });
  assert.deepEqual(none, [undefined, undefined]);
  assert.match(said, /no words with times in talk\.json/);
  assert.doesNotMatch(said, /There is no transcript/);
  // What a recognizer writes about noises isn't something that someone said
  assert.deepEqual(texts([word(' [Music]', 1, 2), word(' Hello', 2, 2.4), word(' there', 2.5, 2.9), word(' (engine', 4, 4.5), word(' revs)', 4.5, 5), word(' ♪', 5, 6)])[0], ['Hello there', undefined]);
  // Some recognizers don't know when a number is said. It's still a word
  const numbers = { segments: [{ start: 1, end: 3, words: [word('We', 1, 1.2), word('sold', 1.3, 1.6), { word: '50' }, word('cups', 2, 2.3), word('in', 2.4, 2.6), { word: '2026.' }] }, { start: 4, end: 6, words: [{ word: '3' }, word('more', 4.6, 5), word('today.', 5.2, 5.9)] }] };
  assert.deepEqual(texts(numbers)[0], ['We sold 50 cups in 2026.', '3 more today.']);
  assert.equal(go().status, 0);
  const [[, until, text]] = captions(readFileSync(at('captions.srt'), 'utf8'));
  assert.equal(text, 'We sold 50 cups in 2026.');
  near(until, 2.1, 0.12, 'the end of a caption whose last word has no time');
});

test('npm run cut with a recording: an empty transcript comes from a quiet recording, and the message says what helps', (t) => {
  const { at, go } = folder(t, { 'talk.mov': TALK });
  writeFileSync(at('talk.json'), '');
  const done = go('talk.mov');
  assert.equal(done.status, 0, done.stderr);
  assert.match(done.stdout, /talk\.json is empty.*-t 0\.005/);
});

/** Someone who talks at these times, [[from, to]], as an even tone */
const tones = (seconds, says, loud = 0.25) => Float32Array.from({ length: seconds * RATE }, (_, i) => (says.some(([a, b]) => i / RATE >= a && i / RATE < b) ? Math.sin(i / 20) * loud : 0));
const PRETEND = { skip: process.platform === 'win32' && 'the pretend transcriber is a script' };
/** Starts npm run cut hear with a pretend auto-editor, which writes down what it was asked (asked.json) and answers with the next line. answers = null: there is no auto-editor */
const listener = ({ dir, at }, answers) => {
  const bin = at('bin');
  mkdirSync(bin, { recursive: true });
  writeFileSync(at('model.bin'), '');
  if (answers) {
    writeFileSync(path.join(bin, 'auto-editor'), `#!/usr/bin/env node
      const fs = require('node:fs');
      const args = process.argv.slice(2);
      const wav = fs.readFileSync(args[1]);
      let loudest = 0;
      for (let i = 44; i < wav.length; i += 2) loudest = Math.max(loudest, Math.abs(wav.readInt16LE(i)) / 32768);
      const asked = fs.existsSync('asked.json') ? JSON.parse(fs.readFileSync('asked.json', 'utf8')) : [];
      fs.writeFileSync(args[args.indexOf('-o') + 1], ${JSON.stringify(answers)}[asked.length] ?? '');
      fs.writeFileSync('asked.json', JSON.stringify([...asked, { args: [args[0], args[2], args[args.indexOf('-l') + 1]], seconds: (wav.length - 44) / 2 / ${RATE}, loudest }]));
    `);
    chmodSync(path.join(bin, 'auto-editor'), 0o755);
  }
  return (...more) => spawnSync(process.execPath, [CUT, 'hear', 'model.bin', 'en', ...more], { encoding: 'utf8', cwd: dir, env: { ...process.env, PATH: `${bin}${path.delimiter}${path.dirname(process.execPath)}` } });
};
const jsonIn = (file) => JSON.parse(readFileSync(file, 'utf8'));
/** The way auto-editor writes a transcript: one line for each [from, to, text], in seconds */
const transcript = (cues) => cues.map(([from, to, text]) => `${JSON.stringify({ start: from * 1000, end: to * 1000, text })}\n`).join('');

test('npm run cut hear: finds out what is really said in parts that share a sentence', PRETEND, (t) => {
  const box = folder(t, { 'talk.mov': film('twice.mov', { seconds: 13, fps: '30', sound: tones(13, [[1, 2], [3, 5], [6, 8], [9, 9.3], [10, 12]], 0.01) }) }); // a quiet recording
  const { at, go } = box;
  // Someone begins a sentence, stops and says it again. The recognizer heard both in one go and wrote the sentence once
  writeFileSync(at('talk.json'), transcript([[1, 1.9, 'This'], [3, 5, 'is how it works.'], [6, 8, 'Next up is the good coffee.'], [10, 12, 'And that was all of it']]));
  const first = go('talk.mov');
  assert.match(first.stdout, /In 4 of the 5 parts, .*5 to 30 seconds for each \(en is the language\): .* hear ggml-.*\.bin en$/m, 'the first list says that there is something to find out, how long it takes, and in which language');
  const usage = go('hear');
  assert.equal(usage.status, 1);
  assert.match(usage.stderr, /hear ggml-.*\.bin th/);
  assert.match(go('hear', 'gone.bin', 'en').stderr, /gone\.bin/);
  assert.match(listener(box, null)().stderr, /auto-editor/, 'without a transcriber');
  const hear = listener(box, ['This is how it', ' This is how it works.\n', ' (door slams) [BOOM]\n', 'and that wos all of it.']);
  const list = () => jsonIn(at('cut_list.json'));
  const before = list();
  assert.deepEqual(before.a_roll.map((p) => p.text), ['This', 'is how it works.', 'Next up is the good coffee.', undefined, 'And that was all of it']);
  const done = hear();
  assert.equal(done.status, 0, done.stderr);
  const asked = jsonIn(at('asked.json'));
  // The third part is a whole sentence, so there is nothing to find out about it
  assert.equal(asked.length, 4);
  for (const { args, seconds, loudest } of asked) {
    assert.deepEqual(args, ['whisper', 'model.bin', 'en']);
    assert.ok(seconds >= 2, `${seconds} s, and Whisper passes over anything shorter than one`);
    assert.ok(loudest > 0.3, `the loudest moment is ${loudest}, and auto-editor passes over quiet recordings`);
  }
  // The last part is spelled differently, but it says the same, and the text from the whole recording is usually the better one
  const after = list();
  assert.deepEqual(after.a_roll.map((p) => p.text), ['This is how it', 'This is how it works.', 'Next up is the good coffee.', undefined, 'And that was all of it']);
  assert.deepEqual({ ...after, a_roll: after.a_roll.map(({ text, ...row }) => row) }, { ...before, a_roll: before.a_roll.map(({ text, ...row }) => row) }, 'everything else stays as it was');
  assert.match(done.stdout, /1: "This" is really "This is how it"/);
  assert.match(done.stdout, /4: has no words in it/, 'a description of a noise is nothing that someone said');
  // One letter can turn "can" into "can't", so a difference is always shown
  assert.match(done.stdout, /5: stays as it is\. By itself it sounds like "and that wos all of it\."/);
  // Only some of the parts, by their numbers
  rmSync(at('asked.json'));
  assert.equal(hear('5').status, 0);
  assert.equal(jsonIn(at('asked.json')).length, 1);
});

test('npm run cut hear: names the parts that it cannot hear, leaves their text alone, and goes on with the others', PRETEND, (t) => {
  const box = folder(t, { 'talk.mov': film('goes_on.mov', { seconds: 13, fps: '30', sound: tones(13, [[1, 2], [3, 5], [6, 8]]) }), 'screen.mp4': CHART });
  const { at, go } = box;
  const assets = [{ id: 'talk', file: 'talk.mov' }, { id: 'gone', file: 'gone.mov' }, { id: 'screen', file: 'screen.mp4' }];
  const a_roll = [
    { asset_id: 'gone', start: 1, end: 3, text: 'one' }, { asset_id: 'screen', start: 1, end: 3, text: 'two' }, { asset_id: 'talk', start: 3, end: 5, text: 'three' }, { asset_id: 'talk', start: 32.1, end: 44.6, text: 'four' },
    { start: 3, end: 5, text: 'five' }, { asset_id: 'talk', start: 5, end: 3, text: 'six' }, { asset_id: 'talk', start: 6, end: 8, text: 'And this is the seventh one' },
  ];
  writeFileSync(at('cut_list.json'), JSON.stringify({ assets, a_roll }));
  const hear = listener(box, ['Something else is said here', 'and this is the seventh one.']);
  const done = hear();
  assert.equal(done.status, 0, done.stderr);
  for (const [n, why] of [[1, /there is no gone\.mov/], [2, /screen\.mp4 has no sound/], [4, /44\.6 s.*13\.0 s/], [5, /id.*talk, gone, screen/], [6, /"end" \(3\).*"start" \(5\)/]]) {
    assert.match(done.stdout.split('\n').find((line) => line.startsWith(`${n}: can't be heard`)) ?? '', why, `${n} in:\n${done.stdout}`);
  }
  assert.match(done.stdout, /3: "three" is really "Something else is said here"/);
  assert.match(done.stdout, /7: is right/);
  assert.match(done.stdout, /Transcribed 2 of 7 parts/);
  assert.deepEqual(jsonIn(at('cut_list.json')).a_roll.map((p) => p.text), ['one', 'two', 'Something else is said here', 'four', 'five', 'six', 'And this is the seventh one']);
  const far = hear('3', '40');
  assert.equal(far.status, 1);
  assert.match(far.stderr, /no part 40\. .*7/);
  // A list with a mistake gets the same message as from the next step
  for (const wrong of ['{ "assets": [ ', JSON.stringify({ assets: assets.slice(0, 1) })]) {
    writeFileSync(at('cut_list.json'), wrong);
    const [said, next] = [hear(), go()];
    assert.equal(said.status, 1);
    assert.match(next.stderr, /complete JSON|a_roll: is empty/);
    assert.equal(said.stderr, next.stderr);
  }
});

test('npm run cut hear: a sentence that is begun twice in one go stands out, because it takes longer to say', PRETEND, (t) => {
  // Three sentences of the same length. The second one is begun, and a quarter of a second later begun again. Pauses that short aren't cut out, and the recognizer writes the sentence once however often it's asked
  const box = folder(t, { 'talk.mov': film('again.mov', { seconds: 12, fps: '30', sound: tones(12, [[1, 3], [4, 5.2], [5.45, 7.45], [8.5, 10.5]]) }) });
  const { at, go } = box;
  const sentences = ['This is how all of it works.', 'Here is how all of it looks.', 'That is how all of it ended.'];
  writeFileSync(at('talk.json'), transcript([[1, 3, sentences[0]], [4, 7.45, sentences[1]], [8.5, 10.5, sentences[2]]]));
  assert.match(go('talk.mov').stdout, /In 1 of the 3 parts, /);
  const done = listener(box, [sentences[1]])();
  assert.equal(done.status, 0, done.stderr);
  assert.equal(jsonIn(at('asked.json')).length, 1);
  assert.match(done.stdout, /^2: .*longer.*5\.3\d? s/m, done.stdout);
  assert.doesNotMatch(done.stdout, /is right/);
  assert.deepEqual(jsonIn(at('cut_list.json')).a_roll.map((p) => p.text), sentences);
});

test('npm run cut: a cut in the middle of a word moves to the quiet moment next to it', (t) => {
  // "well um yes": three words with 0.06 s between them, and the list cuts out the second one, 0.08 s off on both sides
  const says = [[1, 2], [2.06, 2.5], [2.56, 4]];
  const sound = Float32Array.from({ length: 6 * RATE }, (_, i) => (says.some(([a, b]) => i / RATE >= a && i / RATE < b) ? Math.sin(i / 20) / 4 : 0));
  const { cut } = folder(t, { 'um.mov': film('um.mov', { seconds: 6, fps: '50', sound }) });
  const { clips } = read(cut({ source_video: 'um.mov', segments: [{ start: 0.9, end: 1.95, text: 'well' }, { start: 2.61, end: 4.1, text: 'yes' }] }).xml);
  near(clips[0].from, 0.9, 0.011, 'a cut in a pause');
  near(clips[0].from + clips[0].seconds, 2.03, 0.021, 'the end of the first word');
  near(clips[1].from, 2.53, 0.021, 'the start of the last word');
  near(clips[1].from + clips[1].seconds, 4.1, 0.021, 'the other cut in a pause');
});

test('npm run cut: says when a timeline is more than the free edition of DaVinci Resolve can export', (t) => {
  const { cut } = folder(t, { 'cam.mov': CAM, 'chart.mp4': CHART });
  const list = { source_video: 'chart.mp4', segments: [{ start: 0, end: 2 }] };
  assert.doesNotMatch(cut({ ...list, width: 1080, height: 1920, fps: 60 }).stdout, /free edition/);
  assert.match(cut({ ...list, width: 2160, height: 3840, fps: 25 }).stdout, /free edition.*vertical_4k_hack/s);
  assert.match(cut({ ...list, width: 4096, height: 2160, fps: 25 }).stdout, /free edition.*3840/s);
  assert.match(cut({ ...list, width: 1080, height: 1920, fps: 120 }).stdout, /free edition.*60/s);
});

test('npm run cut: vertical 4K lies on its side for the free edition, fills the frame, and comes back upright', (t) => {
  const { at, go, cut } = folder(t, { 'phone.mov': PHONE, 'chart.mp4': CHART });
  const list = { fps: 30, width: 2160, height: 3840, vertical_4k_hack: true, assets: [{ id: 'phone', file: 'phone.mov' }, { id: 'chart', file: 'chart.mp4' }], a_roll: [{ asset_id: 'phone', start: 0, end: 4, text: 'hi' }], b_roll: [{ asset_id: 'chart', timeline_start: 1, duration: 1 }, { asset_id: 'chart', timeline_start: 2, duration: 1, fit: true }] };
  const done = cut(list);
  assert.equal(done.status, 0, done.stderr);
  const line = read(done.xml);
  assert.deepEqual(line.size, [3840, 2160]);
  // An upright clip fitted into a wide frame is 1215 px across, and has to become 2160 px. A wide clip fits already, and is enlarged to fill the screen, or made smaller to be seen as a whole
  for (const [clip, scale] of [[line.clips[0], 3840 / 2160], [line.clips[1], 3840 / 2160], [line.clips[2], 2160 / 3840]]) {
    assert.equal(clip.transform.rotation, '-90'); // clockwise
    for (const s of clip.transform.scale.split(' ').map(Number)) near(s, scale, 1e-3, 'the scale');
  }
  // What the export looks like if red is at the top of the picture and blue at the bottom: turned clockwise, the top is on the right
  const [W, H] = [64, 36];
  const pixels = Buffer.alloc(W * H * 3 * 5);
  for (let i = 0; i < W * H * 5; i++) pixels.set(i % W >= W / 2 ? [200, 40, 40] : [50, 90, 180], i * 3);
  run('ffmpeg', ['-y', ...raw('rgb24', W, H, '30', 3), '-c:v', 'libx264', '-pix_fmt', 'yuv420p', at('my export.mp4')], { input: pixels });
  const up = go('upright', 'my export.mp4');
  assert.equal(up.status, 0, up.stderr);
  assert.match(up.stdout, /upright "my export\.mp4" flip/, 'a name with a space needs quotes in a command');
  const picture = run('ffmpeg', ['-i', at('my export_upright.mp4'), '-frames:v', '1', '-pix_fmt', 'rgb24', '-c:v', 'rawvideo', '-f', 'image2pipe', 'pipe:1']);
  const at36 = (y) => [...picture.subarray((y * H + 18) * 3, (y * H + 18) * 3 + 3)]; // the picture is 36 px across now
  assert.ok(at36(4)[0] > 150 && at36(4)[2] < 90, `the top is ${at36(4)}`);
  assert.ok(at36(60)[2] > 130 && at36(60)[0] < 100, `the bottom is ${at36(60)}`);
});
