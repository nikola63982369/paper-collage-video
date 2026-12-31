// Getting clips ready to be layers (npm run clips): upright, 24 frames a second, ordinary colors, and no longer than a scene can use
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { ffmpeg } from '../../scripts/ffmpeg.mjs';
import { ROOT, loadTs } from '../../scripts/load_ts.mjs';

const { clipFrame, isClip } = await loadTs('src/utils/clip.ts');

const run = (tool, args, options) => {
  const done = ffmpeg(tool, ['-v', 'error', ...args], options);
  assert.equal(done.status, 0, String(done.stderr));
  return done.stdout;
};

/** A pretend clip: paint(seconds, x, y) gives the color [r, g, b, a] of a point, with x and y from 0 to 1 */
const film = (file, paint, { seconds = 1, fps = 24, size: [W, H] = [96, 64], options = ['-c:v', 'libx264', '-pix_fmt', 'yuv420p'] } = {}) => {
  const frames = Math.round(seconds * fps);
  const pixels = Buffer.alloc(frames * W * H * 4);
  for (let i = 0; i < frames * W * H; i++) pixels.set(paint(Math.floor(i / (W * H)) / fps, ((i % W) + 0.5) / W, ((Math.floor(i / W) % H) + 0.5) / H), i * 4);
  run('ffmpeg', ['-y', '-f', 'image2pipe', '-frame_size', String(W * H * 4), '-c:v', 'rawvideo', '-pix_fmt', 'rgba', '-video_size', `${W}x${H}`, '-framerate', String(fps), '-i', 'pipe:0', ...options, file], { input: pixels });
};

const about = (file) => {
  const { streams } = JSON.parse(run('ffprobe', ['-count_packets', '-show_streams', '-of', 'json', file]));
  const v = streams.find((s) => s.codec_type === 'video');
  return { codec: v.codec_name, size: [v.width, v.height], fps: v.avg_frame_rate, frames: Number(v.nb_read_packets), sound: streams.some((s) => s.codec_type === 'audio'), transfer: v.color_transfer, turned: v.side_data_list?.some((d) => d.rotation) ?? false };
};

/** The color [r, g, b, a] of a point in one frame */
const look = (file, frame, points) => {
  const { codec, size: [W, H] } = about(file);
  const raw = run('ffmpeg', [...(codec === 'vp8' ? ['-c:v', 'libvpx'] : []), '-i', file, '-frames:v', String(frame + 1), '-pix_fmt', 'rgba', '-c:v', 'rawvideo', '-f', 'image2pipe', 'pipe:1']);
  return points.map(([x, y]) => [...raw.subarray((frame * H + Math.floor(y * H)) * W * 4 + Math.floor(x * W) * 4).subarray(0, 4)]);
};
const near = (got, want, most = 14, what = '') => assert.ok(want.every((v, i) => Math.abs(got[i] - v) <= most), `${what} is ${got} and should be about ${want}`);

/** A project of its own, with nothing in raw_fg/ */
const project = (t) => {
  const dir = mkdtempSync(path.join(tmpdir(), 'clips-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  for (const f of ['scripts', 'src', 'package.json', 'tsconfig.json']) cpSync(path.join(ROOT, f), path.join(dir, f), { recursive: true });
  symlinkSync(path.join(ROOT, 'node_modules'), path.join(dir, 'node_modules'), 'junction');
  mkdirSync(path.join(dir, 'raw_fg'));
  mkdirSync(path.join(dir, 'public', 'assets'), { recursive: true });
  const go = (...args) => spawnSync(process.execPath, [path.join(dir, 'scripts', 'clips.mjs'), ...args], { encoding: 'utf8', cwd: dir });
  const saved = () => JSON.parse(readFileSync(path.join(dir, 'src', 'data', 'clips.json'), 'utf8'));
  return { dir, go, saved, raw: (name) => path.join(dir, 'raw_fg', name), asset: (name) => path.join(dir, 'public', 'assets', name) };
};

const RED = [200, 40, 40, 255];
const GREEN = [60, 140, 90, 255];
const BLUE = [50, 90, 180, 255];
const CREAM = [240, 225, 200, 255];
const corners = (t, x, y) => (y < 0.5 ? (x < 0.5 ? RED : GREEN) : x < 0.5 ? BLUE : CREAM);

test('a clip plays from its first picture, then stands still on the last one, or starts again with loop', () => {
  assert.deepEqual([-3, 0, 5, 9, 10, 40].map((at) => clipFrame(at, 10)), [0, 0, 5, 9, 9, 9]);
  assert.deepEqual([-3, 0, 5, 9, 10, 43].map((at) => clipFrame(at, 10, true)), [0, 0, 5, 9, 0, 3]);
  assert.deepEqual(['assets/a.mp4', 'assets/b.webm', 'assets/c.webp', 'assets/d.png'].map(isClip), [true, true, false, false]);
});

test('npm run clips: a clip from a phone comes out upright, silent and at 24 frames a second, and see-through parts stay see-through', (t) => {
  const { dir, go, saved, raw, asset } = project(t);
  const empty = go();
  assert.equal(empty.status, 1);
  assert.match(empty.stderr, /raw_fg/, 'without a clip it says where to put one');

  // Recorded on its side at 30 frames a second, with sound, the way phones do it
  const flat = path.join(dir, 'flat.mp4');
  film(flat, corners, { seconds: 2, fps: 30 });
  run('ffmpeg', ['-y', '-display_rotation:v:0', '-90', '-i', flat, '-f', 'lavfi', '-i', 'sine=frequency=440:duration=2', '-c:v', 'copy', '-c:a', 'aac', raw('street.MOV')]);
  // A wide one for the background, and two with see-through parts
  film(raw('bg_lane.mp4'), (s, x) => (x > 0.4 && x < 0.6 ? RED : BLUE), { size: [192, 108] });
  const spot = (s, x, y) => ((x - 0.5) ** 2 + (y - 0.5) ** 2 < 0.1 ? [240, 180, 40, 255] : [0, 0, 0, 0]);
  film(raw('smoke.webm'), spot, { size: [80, 80], options: ['-c:v', 'libvpx', '-pix_fmt', 'yuva420p', '-auto-alt-ref', '0', '-b:v', '2M'] });
  film(raw('coin.mov'), spot, { size: [81, 61], options: ['-c:v', 'prores_ks', '-profile:v', '4444', '-pix_fmt', 'yuva444p10le'] });
  writeFileSync(raw('cup.jpg'), 'a picture, for remove_bg.py');

  const out = go();
  assert.equal(out.status, 0, out.stderr);
  const clips = saved();
  assert.deepEqual(Object.keys(clips).sort(), ['assets/bg_lane.mp4', 'assets/coin.webm', 'assets/smoke.webm', 'assets/street.mp4']);

  const street = about(asset('street.mp4'));
  assert.deepEqual(street, { codec: 'h264', size: [64, 96], fps: '24/1', frames: 48, sound: false, transfer: 'bt709', turned: false });
  assert.deepEqual(clips['assets/street.mp4'], { frames: 48, width: 64, height: 96 });
  // Turned a quarter to the right: what was at the bottom left is at the top left now
  look(asset('street.mp4'), 40, [[0.25, 0.25], [0.75, 0.25], [0.25, 0.75], [0.75, 0.75]]).forEach((got, i) => near(got, [BLUE, RED, CREAM, GREEN][i], 14, `corner ${i}`));

  // The background is cropped to the shape of the screen, from the middle
  const lane = about(asset('bg_lane.mp4'));
  assert.ok(Math.abs(lane.size[1] / lane.size[0] - 16 / 9) < 0.06 && lane.size[1] === 108, String(lane.size));
  near(look(asset('bg_lane.mp4'), 3, [[0.5, 0.5]])[0], RED, 14, 'the middle of the background');

  for (const name of ['smoke.webm', 'coin.webm']) {
    const [middle, corner] = look(asset(name), 5, [[0.5, 0.5], [0.04, 0.04]]);
    near(middle, [240, 180, 40, 255], 14, `the middle of ${name}`);
    assert.ok(corner[3] < 8, `the corner of ${name} should be see-through, but its alpha is ${corner[3]}`);
    assert.equal(about(asset(name)).fps, '24/1');
  }
  // What to write into pieces.ts
  assert.match(out.stdout, /bg_lane: \{ kind: 'bg'/);
  assert.match(out.stdout, /street: \{ kind: 'photo'/);
  assert.match(out.stdout, /coin: \{ kind: 'fg'/);
  assert.match(out.stdout, /credits\.ts/);
});

test('npm run clips: a clip of 30, 60 or 25 frames a second keeps its speed', (t) => {
  const { go, saved, raw, asset } = project(t);
  for (const fps of [25, 30, 60]) film(raw(`fps${fps}.mp4`), (s) => (s < 1.5 ? RED : BLUE), { seconds: 2, fps, size: [32, 32] });
  const out = go();
  assert.equal(out.status, 0, out.stderr);
  for (const fps of [25, 30, 60]) {
    const { frames } = saved()[`assets/fps${fps}.mp4`];
    assert.ok(Math.abs(frames - 48) <= 1, `2 seconds at ${fps} frames a second became ${frames} frames`);
    const file = asset(`fps${fps}.mp4`);
    near(look(file, 35, [[0.5, 0.5]])[0], RED, 14, `${fps} frames a second, just before the change`);
    near(look(file, 37, [[0.5, 0.5]])[0], BLUE, 14, `${fps} frames a second, just after the change`);
  }
});

test('npm run clips: a long clip is cut to what a scene can use, from the second you ask for, and the next run remembers that', (t) => {
  const { go, saved, raw, asset } = project(t);
  film(raw('walk.mp4'), (s) => (s < 6 ? RED : BLUE), { seconds: 14, size: [32, 32] });
  const first = go();
  assert.equal(first.status, 0, first.stderr);
  assert.equal(saved()['assets/walk.mp4'].frames, 288);
  assert.match(first.stdout, /first 12 s.*14\.0 s.*npm run clips walk/s, first.stdout);
  near(look(asset('walk.mp4'), 0, [[0.5, 0.5]])[0], RED);

  const later = go('walk', '6.5');
  assert.equal(later.status, 0, later.stderr);
  assert.deepEqual(saved()['assets/walk.mp4'], { frames: 180, width: 32, height: 32, from: 6.5 });
  near(look(asset('walk.mp4'), 0, [[0.5, 0.5]])[0], BLUE);
  assert.equal(go().status, 0);
  assert.equal(saved()['assets/walk.mp4'].from, 6.5);

  const past = go('walk', '20');
  assert.equal(past.status, 1);
  assert.match(past.stderr, /walk\.mp4.*14\.0 s/);
  assert.equal(saved()['assets/walk.mp4'].from, 6.5, 'the one that was there stays');
  assert.match(past.stderr, /npm run clips walk 0/);
  const typo = go('wolk');
  assert.equal(typo.status, 1);
  assert.match(typo.stderr, /wolk.*walk/s);
});

test('npm run clips: a clip whose sound goes on after its picture can\'t start there, and the one from before stays', (t) => {
  const { dir, go, saved, raw, asset } = project(t);
  film(raw('street.mp4'), () => RED, { size: [32, 32] });
  assert.equal(go().status, 0);
  const good = readFileSync(asset('street.mp4'));
  // The new one is 1 second of picture with 4 seconds of sound. A .webm only says how long the two are together
  rmSync(raw('street.mp4'));
  film(path.join(dir, 'silent.webm'), () => BLUE, { size: [32, 32], options: ['-c:v', 'libvpx', '-pix_fmt', 'yuv420p', '-b:v', '1M'] });
  run('ffmpeg', ['-y', '-i', path.join(dir, 'silent.webm'), '-f', 'lavfi', '-i', 'sine=frequency=440:duration=4', '-c:v', 'copy', '-c:a', 'libopus', raw('street.webm')]);
  const late = go('street', '2.5');
  assert.equal(late.status, 1);
  assert.match(late.stderr, /street\.webm: .*no more picture.*npm run clips street 0/);
  assert.deepEqual(readFileSync(asset('street.mp4')), good, 'the clip that was there is still the same');
  assert.deepEqual(saved()['assets/street.mp4'], { frames: 24, width: 32, height: 32 });
  assert.equal(go('street', '0').status, 0);
  near(look(asset('street.mp4'), 0, [[0.5, 0.5]])[0], BLUE);
});

test('npm run clips: a clip that a phone named after the date can be pasted into pieces.ts as it is printed', (t) => {
  const { go, raw } = project(t);
  film(raw('20260415_183022.mp4'), () => RED, { size: [32, 32] });
  const line = go().stdout.split('\n').find((l) => l.includes('describe the clip'));
  assert.deepEqual(Object.keys(new Function(`return { ${line} }`)()), ['20260415_183022'], line);
});

test('npm run clips: nothing outside public/assets/ is ever deleted, whatever clips.json says', (t) => {
  const { dir, go, raw } = project(t);
  film(raw('street.mp4'), () => RED, { size: [32, 32] });
  const mine = path.join(dir, 'street.mp4');
  writeFileSync(mine, 'a file of my own');
  writeFileSync(path.join(dir, 'src', 'data', 'clips.json'), JSON.stringify({ '../street.mp4': { frames: 1, width: 2, height: 2 } }));
  assert.equal(go().status, 0);
  assert.ok(existsSync(mine));
});

test('npm run clips: a clip that doesn\'t say how its colors are written still gets the right ones', (t) => {
  const { go, raw, asset } = project(t);
  const few = { seconds: 3 / 24, size: [720, 720] };
  film(raw('ghost.webm'), () => RED, { ...few, options: ['-c:v', 'libvpx', '-pix_fmt', 'yuva420p', '-auto-alt-ref', '0', '-b:v', '4M'] });
  film(raw('street.mp4'), () => RED, { ...few, options: ['-vf', 'scale=out_color_matrix=bt709', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-bsf:v', 'h264_metadata=matrix_coefficients=2'] });
  const out = go();
  assert.equal(out.status, 0, out.stderr);
  near(look(asset('ghost.webm'), 1, [[0.5, 0.5]])[0], RED, 6, 'a .webm (VP8 is always bt601)');
  // look() reads the finished clip with its own label, bt709
  near(look(asset('street.mp4'), 1, [[0.5, 0.5]])[0], RED, 6, 'an HD .mp4 (bt709)');
});

test('npm run clips: HDR from a phone keeps its brightness and its skin tones', (t) => {
  const { go, raw, asset } = project(t);
  // The same colors in HLG, the way a phone writes them: light measured against white paper at 203 nits
  const LEVELS = { 'white paper': [191, 191, 191], skin: [173, 154, 129], grey: [120, 120, 120] };
  const patches = Object.values(LEVELS);
  film(raw('beach.mov'), (s, x) => [...patches[Math.floor(x * 3)], 255], {
    options: ['-vf', 'format=gbrp,zscale=min=gbr:rin=pc:tin=arib-std-b67:pin=bt2020:m=bt2020nc:r=tv:t=arib-std-b67:p=bt2020,format=yuv422p10le', '-c:v', 'prores_ks', '-profile:v', '3'],
  });
  assert.equal(about(raw('beach.mov')).transfer, 'arib-std-b67');
  const out = go();
  assert.equal(out.status, 0, out.stderr);
  assert.equal(about(asset('beach.mp4')).transfer, 'bt709');
  const seen = look(asset('beach.mp4'), 2, [[1 / 6, 0.5], [0.5, 0.5], [5 / 6, 0.5]]);
  near(seen[0], [234, 234, 234], 8, 'white paper');
  near(seen[1], [224, 172, 140], 12, 'skin');
  near(seen[2], [128, 128, 128], 12, 'grey');
});

test('npm run clips: what it can\'t use is explained, and the other clips are still done', (t) => {
  const { dir, go, saved, raw } = project(t);
  film(raw('good.mp4'), corners);
  film(raw('still.gif'), corners, { seconds: 1 / 24, options: [] });
  film(raw('twice.mp4'), corners);
  cpSync(raw('twice.mp4'), raw('twice.mov'));
  cpSync(raw('twice.mp4'), raw('my clip 1.mp4'));
  cpSync(raw('twice.mp4'), raw('cup.mp4'));
  writeFileSync(path.join(dir, 'public', 'assets', 'cup.webp'), 'a picture');
  writeFileSync(raw('broken.mov'), 'not a clip at all');
  run('ffmpeg', ['-f', 'lavfi', '-i', 'sine=frequency=440:duration=1', '-c:a', 'aac', raw('talk.mp4')]);
  const out = go();
  assert.equal(out.status, 1);
  const said = out.stdout + out.stderr;
  assert.deepEqual(Object.keys(saved()), ['assets/good.mp4']);
  assert.match(said, /still\.gif: .*only one picture.*PNG/);
  assert.match(said, /twice\.mov and twice\.mp4: |twice\.mp4 and twice\.mov: /);
  assert.match(said, /my clip 1\.mp4: .*English letters, digits and _/);
  assert.match(said, /cup\.mp4: .*cup\.webp/);
  assert.match(said, /broken\.mov: /);
  assert.match(said, /talk\.mp4: .*sound/);
  assert.ok(!existsSync(path.join(dir, 'public', 'assets', 'broken.mp4')));
});
