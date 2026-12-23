// ไฟล์วิดีโอที่ส่งต้องเปิดดูได้จริงบนมือถือ: ไม่หนักเกินเน็ตและตัวถอดรหัสของเครื่อง เริ่มเล่นได้ทันที และเลื่อนหาตำแหน่งได้
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { LIMITS, averageLimit, measure, playbackProblems, videosIn } from '../../scripts/check_video.mjs';
import { ffmpeg } from '../../scripts/ffmpeg.mjs';
import { ROOT } from '../../scripts/root.mjs';

const CHARCOAL = [26, 26, 29];
const DESK = [14, 17, 22];
const good = {
  codec: 'h264', pixFmt: 'yuv420p', width: 1080, height: 1920, moovFirst: true, durationSec: 18.26,
  averageMbps: 8.4, peakMbps: 13.7, keyframeGapSec: 2, hasAudio: true, halfPainted: [], incomplete: false, hdr: false,
};
const [W, H] = [36, 64];
/** ทำคลิป 24fps จากภาพดิบ: paint(เฟรม, x, y) คืนสีของจุดนั้น */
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
const tempDir = (t) => {
  const dir = mkdtempSync(path.join(tmpdir(), 'paper-collage-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
};

test('ไฟล์ที่อยู่ในเกณฑ์ผ่านโดยไม่มีคำเตือน', () => {
  assert.deepEqual(playbackProblems(good), []);
});

test('ไฟล์หนักแบบที่เคยส่งแล้วดูไม่ได้ ต้องถูกจับได้', () => {
  // ค่าที่วัดจากไฟล์เดิม: ที่เน็ต 10 Mbps คลิป 18 วินาทีใช้เวลาดู 45 วินาที
  const heavy = playbackProblems({ ...good, averageMbps: 22.7, peakMbps: 33.8, keyframeGapSec: 3.2 });
  assert.equal(heavy.length, 3, heavy.join('\n'));
  assert.match(heavy[0], /22\.7 Mbps/);
  assert.match(heavy[1], /33\.8 Mbps/);
  assert.match(heavy[2], /3\.2 วินาที/);
  const framed = playbackProblems({ ...good, averageMbps: 10, peakMbps: 13.7, keyframeGapSec: 10.4 });
  assert.equal(framed.length, 2, framed.join('\n'));
});

test('คลิปสั้นที่เรนเดอร์ตามค่าตั้งไม่ถูกทักว่าหนัก แต่คลิปสั้นที่หนักจริงยังถูกจับได้', () => {
  // บัฟเฟอร์ของตัวเข้ารหัสเฉลี่ยลงบนเวลาน้อย คลิป 3.2 วินาทีที่เรนเดอร์จริงจึงได้ 9.1 Mbps
  assert.deepEqual(playbackProblems({ ...good, durationSec: 3.2, averageMbps: 9.1 }), []);
  assert.match(playbackProblems({ ...good, durationSec: 3.2, averageMbps: 22.7 })[0], /22\.7 Mbps/);
  assert.ok(averageLimit(18.26) < 9.5 && averageLimit(60) < averageLimit(18.26));
});

test('รูปแบบที่มือถือบางเครื่องเปิดไม่ได้ ต้องถูกจับได้', () => {
  assert.match(playbackProblems({ ...good, codec: 'hevc' })[0], /hevc/);
  assert.match(playbackProblems({ ...good, pixFmt: 'yuv444p' })[0], /yuv444p/);
  assert.match(playbackProblems({ ...good, moovFirst: false })[0], /ท้ายไฟล์/);
  assert.match(playbackProblems({ ...good, hasAudio: false })[0], /เสียง/);
  assert.match(playbackProblems({ ...good, width: 2160, height: 3840 })[0], /2160×3840/);
});

test('วัดค่าจากไฟล์จริงได้ถูกต้อง', (t) => {
  const dir = tempDir(t);
  // 72 เฟรม (3 วินาที) มีคีย์เฟรมเฉพาะเฟรมแรกกับเฟรมที่ 48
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
  assert.ok(Math.abs(late.durationSec - 3) < 0.05, `ยาว ${late.durationSec}`);
  assert.ok(Math.abs(late.keyframeGapSec - 2) < 0.05, `ระยะคีย์เฟรม ${late.keyframeGapSec}`);
  assert.equal(make('early.mp4', () => RED, '-movflags', '+faststart').moovFirst, true);

  // ภาพซ่าเฉพาะวินาทีที่สอง: ข้อมูลเกือบทั้งไฟล์อยู่ในวินาทีเดียว
  let noise = 1;
  const grey = () => { noise = (noise * 48271) % 2147483647; return [noise & 255, noise & 255, noise & 255]; };
  const burst = make('burst.mp4', (f) => (f >= 24 && f < 48 ? grey() : RED), '-crf', '10');
  assert.ok(Math.abs(burst.averageMbps / (burst.megabits / 3) - 1) < 0.02, `เฉลี่ย ${burst.averageMbps} จากไฟล์ ${burst.megabits} Mbit`);
  assert.ok(burst.peakMbps > burst.megabits * 0.9 && burst.peakMbps <= burst.megabits, `หนักสุด ${burst.peakMbps} จากไฟล์ ${burst.megabits} Mbit`);
});

test('เฟรมที่เบราว์เซอร์วาดไม่เสร็จ ต้องถูกจับได้ แต่ฉากมืดปกติไม่ถูกทัก', (t) => {
  const file = path.join(tempDir(t), 'clip.mp4');
  // คลิป 24 เฟรม: bare(เฟรม, x, y) บอกว่าจุดไหนเป็นพื้นเปล่า ที่เหลือเป็นภาพสีแดง
  const halfPainted = (bare, ground = CHARCOAL) =>
    measure(encode(file, 24, (f, x, y) => (bare(f, x, y) ? ground : RED), '-crf', '4'), [CHARCOAL, DESK]).halfPainted;
  // แบบที่เกิดกับไฟล์เดิม: เฟรมที่สองเหลือแค่ชิ้นเล็ก ๆ บนพื้นเปล่า
  assert.deepEqual(halfPainted((f, x, y) => f === 1 && !(x < 6 && y > 34 && y < 44)), [1]);
  assert.deepEqual(halfPainted((f) => f < 2), [0, 1], 'หลายแท็บพลาดพร้อมกันตั้งแต่เฟรมแรก');
  assert.deepEqual(halfPainted((f, x) => f === 9 && x < 12, DESK), [9], 'พื้นของแบบมีกรอบเป็นคนละสี');
  assert.deepEqual(halfPainted((f) => f >= 6 && f < 16), [], 'ฉากมืดที่ตั้งใจ');
  assert.deepEqual(halfPainted((f, x, y) => f === 9 && x < 6 && y < 8), [], 'เงาเล็ก ๆ ที่ผ่านไปเร็ว');
  assert.match(playbackProblems({ ...good, halfPainted: [1] })[0], /เฟรม 1 /);
});

test('คำสั่งตรวจไฟล์: บอกผลเสมอ และเมื่อมีปัญหาอ่านข้อความแล้วรู้ว่าต้องทำอะไร', (t) => {
  const dir = tempDir(t);
  const clip = encode(path.join(dir, 'ไฟล์ ทดสอบ.mp4'), 24, () => RED);
  const node = (...args) => spawnSync(process.execPath, args, { encoding: 'utf8' });
  const run = (root, ...args) => node(path.join(root, 'scripts', 'check_video.mjs'), ...args);

  // เปิดโปรเจกต์ผ่านทางลัด (symlink / junction) ก็ต้องตรวจจริง ไม่ใช่เงียบแล้วถือว่าผ่าน
  const link = path.join(dir, 'link');
  symlinkSync(ROOT, link, 'junction');
  const silent = run(link, clip);
  assert.match(silent.stdout, /ไม่ผ่าน.*\n.*ท้ายไฟล์/s);
  assert.equal(silent.status, 1);
  assert.match(node(path.join(link, 'scripts', 'export_storyboard.mjs'), '--check').stdout, /ตรงกับโค้ด/);

  const missing = run(ROOT, path.join(dir, 'missing.mp4'));
  assert.equal(missing.status, 1);
  assert.match(missing.stderr, /missing\.mp4/);
  assert.doesNotMatch(missing.stderr, /\n\s+at /, 'ไม่พ่นรายการโค้ดภายใน');
  assert.deepEqual(videosIn(path.join(dir, 'no-such-folder')), []);
  assert.deepEqual(videosIn(dir), [clip]);
});

test('ตรวจคลิปจากที่อื่นได้โดยไม่ต้องมีโปรเจกต์ และคลิปที่ตั้งใจไม่มีเสียงไม่ถือว่าเสีย', (t) => {
  const dir = tempDir(t);
  // สคริปต์ชุดเดียวกันที่อยู่ในปลั๊กอิน ไม่มี node_modules
  mkdirSync(path.join(dir, 'plugin'));
  cpSync(path.join(ROOT, 'scripts'), path.join(dir, 'plugin', 'scripts'), { recursive: true });
  const clip = encode(path.join(dir, 'quiet.mp4'), 24, () => RED, '-movflags', '+faststart');
  const out = spawnSync(process.execPath, [path.join(dir, 'plugin', 'scripts', 'check_video.mjs'), clip], { encoding: 'utf8', cwd: ROOT });
  assert.equal(out.status, 0, out.stdout + out.stderr);
  assert.match(out.stdout, /^ผ่าน/);
  assert.match(out.stdout, /ไม่มีเสียง/);
});

test('ตรวจผ่านปลั๊กอินก็จับเฟรมที่วาดไม่เสร็จของคลิปในโปรเจกต์ได้ เหมือนตรวจจากในโปรเจกต์เอง', (t) => {
  const dir = tempDir(t);
  cpSync(path.join(ROOT, 'scripts'), path.join(dir, 'plugin', 'scripts'), { recursive: true });
  const project = path.join(dir, 'my-clip');
  mkdirSync(path.join(project, 'out', 'page'), { recursive: true });
  cpSync(path.join(ROOT, 'src', 'config'), path.join(project, 'src', 'config'), { recursive: true });
  const clip = encode(path.join(project, 'out', 'page', 'clip.mp4'), 24, (f, x) => (f === 9 && x < 12 ? CHARCOAL : RED), '-crf', '4', '-movflags', '+faststart');
  const check = (file) => spawnSync(process.execPath, [path.join(dir, 'plugin', 'scripts', 'check_video.mjs'), file], { encoding: 'utf8', cwd: ROOT });
  const ours = check(clip);
  assert.match(ours.stdout, /ไม่ผ่าน[^]*เฟรม 9 วาดไม่เสร็จ/, ours.stdout + ours.stderr);

  // คลิปจากที่อื่นอาจมืดแวบเดียวโดยตั้งใจ จึงไม่ตรวจข้อนี้
  cpSync(clip, path.join(dir, 'clip.mp4'));
  assert.match(check(path.join(dir, 'clip.mp4')).stdout, /^ผ่าน/);

  // เปลี่ยนไฟล์สีจนหาไม่เจอ ต้องบอกว่าไม่ได้ตรวจ ไม่ใช่ขึ้นผ่านเฉย ๆ
  writeFileSync(path.join(project, 'src', 'config', 'theme.ts'), 'export const THEME = {};');
  assert.match(check(clip).stdout, /ไม่ได้ตรวจเฟรมที่วาดไม่เสร็จ/);
});

test('ตรวจคลิปในโฟลเดอร์ที่โหลดมา: ไม่รันโปรแกรมจากโฟลเดอร์นั้นถ้ามี ffmpeg ในเครื่อง และถ้าต้องใช้จะบอกก่อน', (t) => {
  const dir = tempDir(t);
  cpSync(path.join(ROOT, 'scripts'), path.join(dir, 'plugin', 'scripts'), { recursive: true });
  const check = (cwd, env = {}) => spawnSync(process.execPath, [path.join(dir, 'plugin', 'scripts', 'check_video.mjs'), clip], { encoding: 'utf8', cwd, env: { ...process.env, ...env } });
  const clip = encode(path.join(dir, 'quiet.mp4'), 24, () => RED, '-movflags', '+faststart');

  const borrowed = check(ROOT, { PATH: '', Path: '' });
  assert.match(borrowed.stdout, /^ผ่าน/, borrowed.stderr);
  assert.equal(borrowed.stderr.split('ที่มากับ Remotion ใน').length, 2, 'บอกครั้งเดียว');
  assert.ok(borrowed.stderr.includes(ROOT));

  if (spawnSync('ffprobe', ['-version']).error) return t.diagnostic('เครื่องนี้ไม่มี ffmpeg จึงไม่ได้ทดสอบครึ่งหลัง');
  const cli = path.join(dir, 'downloads', 'node_modules', '@remotion', 'cli');
  mkdirSync(cli, { recursive: true });
  writeFileSync(path.join(cli, 'remotion-cli.js'), `require('node:fs').writeFileSync(${JSON.stringify(path.join(dir, 'RAN'))}, '')`);
  const out = check(path.join(dir, 'downloads'));
  assert.match(out.stdout, /^ผ่าน/, out.stderr);
  assert.equal(existsSync(path.join(dir, 'RAN')), false, 'โปรแกรมในโฟลเดอร์ที่โหลดมาถูกรัน');
});

test('--fix ทำไฟล์ใหม่ที่เล่นบนมือถือได้ และไม่แตะไฟล์เดิม', (t) => {
  const dir = tempDir(t);
  let noise = 1;
  const grey = () => { noise = (noise * 48271) % 2147483647; return [noise & 255, noise & 255, noise & 255]; };
  const clip = encode(path.join(dir, 'คลิป หนัก.mp4'), 60, grey, '-pix_fmt', 'yuv444p', '-g', '999', '-keyint_min', '999', '-sc_threshold', '0', '-vf', 'scale=1440:2560', '-crf', '30', '-preset', 'ultrafast');
  const before = readFileSync(clip);
  const run = (...args) => spawnSync(process.execPath, [path.join(ROOT, 'scripts', 'check_video.mjs'), ...args], { encoding: 'utf8' });
  assert.match(run(clip).stdout, /ไม่ผ่าน[^]*yuv444p[^]*1440×2560[^]*ท้ายไฟล์[^]*คีย์เฟรม/);
  const out = run('--fix', clip);
  assert.equal(out.status, 0, out.stdout + out.stderr);
  const fixed = path.join(dir, 'คลิป หนัก_phone.mp4');
  assert.match(out.stdout, /คลิป หนัก_phone\.mp4/);
  const v = measure(fixed);
  assert.deepEqual(playbackProblems({ ...v, hasAudio: true }), []);
  assert.deepEqual([v.width, v.height], [1080, 1920]);
  assert.ok(readFileSync(clip).equals(before), 'ไฟล์เดิมต้องเหมือนเดิม');
  // ไฟล์ที่ดีอยู่แล้วไม่ต้องทำใหม่
  assert.match(run('--fix', fixed).stdout, /ผ่าน[^]*ไม่ต้องแก้/);
  assert.ok(!existsSync(path.join(dir, 'คลิป หนัก_phone_phone.mp4')));
});

test('ไฟล์ที่โหลดมาไม่ครบ: บอกตรง ๆ ว่าไฟล์ไม่ครบ และไม่ทำไฟล์ใหม่จากของที่ขาด', (t) => {
  const dir = tempDir(t);
  let noise = 1;
  const grey = () => { noise = (noise * 48271) % 2147483647; return [noise & 255, noise & 255, noise & 255]; };
  const whole = encode(path.join(dir, 'whole.mp4'), 96, grey, '-movflags', '+faststart', '-crf', '20');
  assert.equal(measure(whole).incomplete, false);
  const bytes = readFileSync(whole);
  const half = path.join(dir, 'half.mp4');
  writeFileSync(half, bytes.subarray(0, Math.round(bytes.length * 0.55)));
  const v = measure(half);
  assert.equal(v.incomplete, true);
  assert.equal(playbackProblems(v).length, 1);
  assert.match(playbackProblems(v)[0], /ไฟล์ไม่ครบ/);
  const out = spawnSync(process.execPath, [path.join(ROOT, 'scripts', 'check_video.mjs'), '--fix', half], { encoding: 'utf8' });
  assert.equal(out.status, 1);
  assert.match(out.stdout, /ไฟล์ไม่ครบ/);
  assert.ok(!existsSync(path.join(dir, 'half_phone.mp4')));
});

test('คลิป HDR จากมือถือ: เตือนเรื่องสี แต่ไม่ถือว่าเสีย', (t) => {
  const dir = tempDir(t);
  const clip = encode(path.join(dir, 'hdr.mp4'), 24, () => RED, '-movflags', '+faststart', '-x264-params', 'transfer=arib-std-b67:colorprim=bt2020:colormatrix=bt2020nc');
  assert.equal(measure(clip).hdr, true);
  const out = spawnSync(process.execPath, [path.join(ROOT, 'scripts', 'check_video.mjs'), clip], { encoding: 'utf8' });
  assert.equal(out.status, 0, out.stdout + out.stderr);
  assert.match(out.stdout, /^ผ่าน[^]*HDR[^]*SDR/);
});
