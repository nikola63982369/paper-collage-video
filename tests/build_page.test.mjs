// ตัวสร้างหน้าเล่นคลิป: ได้ไฟล์ครบ ขนาดพอดีกับการดาวน์โหลดครั้งเดียว ข้อความถูกต้อง และไม่ทับงานเดิม
// ต้องมี ffmpeg ติดตั้งในเครื่อง
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { randomFillSync } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { measure, playbackProblems } from '../plugins/paper-collage/template/scripts/check_video.mjs';
import { ffmpeg } from '../plugins/paper-collage/template/scripts/ffmpeg.mjs';

const SCRIPT = fileURLToPath(new URL('../plugins/paper-collage/scripts/build_page.mjs', import.meta.url));
const temp = (t) => {
  const dir = mkdtempSync(path.join(tmpdir(), 'page test '));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
};
/** คลิปทดสอบ 24fps จากภาพดิบ ใช้ได้ทั้ง ffmpeg ของเครื่องและตัวที่มากับ Remotion ซึ่งมีตัวกรองน้อยกว่า */
const clip = (dir, name, { seconds = 3, size = '270:480', sound = true, noise = false, paint, extra = [] } = {}) => {
  const file = path.join(dir, name);
  const [w, h, frames] = [noise ? 180 : 36, noise ? 320 : 64, seconds * 24];
  const pixels = Buffer.alloc(w * h * 3 * frames);
  if (noise) randomFillSync(pixels); // ภาพซ่า บีบแทบไม่ลง จึงได้ไฟล์หนักตามที่สั่ง
  else if (paint) for (let i = 0; i < pixels.length; i += 3) pixels.set(paint(Math.floor(i / (w * h * 3)) / 24), i);
  else for (let i = 0; i < pixels.length; i += 3) {
    const f = Math.floor(i / (w * h * 3));
    pixels.set([(i / 3 + f * 5) % 256, (f * 9) % 256, (i / 90) % 256], i);
  }
  const tone = path.join(dir, `${name}.wav`);
  const head = Buffer.alloc(44);
  const bytes = seconds * 48000 * 2;
  head.write('RIFF'); head.writeUInt32LE(36 + bytes, 4); head.write('WAVEfmt ', 8); head.writeUInt32LE(16, 16); head.writeUInt16LE(1, 20); head.writeUInt16LE(1, 22);
  head.writeUInt32LE(48000, 24); head.writeUInt32LE(96000, 28); head.writeUInt16LE(2, 32); head.writeUInt16LE(16, 34); head.write('data', 36); head.writeUInt32LE(bytes, 40);
  writeFileSync(tone, Buffer.concat([head, Buffer.from(Int16Array.from({ length: bytes / 2 }, (_, i) => 6000 * Math.sin(i / 17)).buffer)]));
  const made = ffmpeg('ffmpeg', ['-v', 'error', '-y', '-f', 'image2pipe', '-frame_size', String(w * h * 3), '-c:v', 'rawvideo', '-pix_fmt', 'rgb24', '-video_size', `${w}x${h}`, '-framerate', '24', '-i', 'pipe:0',
    ...(sound ? ['-i', tone, '-c:a', 'aac'] : []), '-vf', `scale=${size}:out_color_matrix=bt709:out_range=tv`, '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-g', '48', '-movflags', '+faststart', ...extra, file], { input: pixels });
  rmSync(tone);
  assert.equal(made.status, 0, String(made.stderr));
  return file;
};
const run = (cwd, ...args) => spawnSync(process.execPath, [SCRIPT, ...args], { cwd, encoding: 'utf8' });
const page = (dir) => readFileSync(path.join(dir, 'index.html'), 'utf8');
const clipsIn = (html) => JSON.parse(html.match(/const films = (\[.*\]);/)[1]);

test('คลิปเดียว: ไม่มีแท็บ ข้อความบอกความยาวจริง และไฟล์พร้อมอัปโหลด', (t) => {
  const dir = temp(t);
  clip(dir, 'คลิป ร้านกาแฟ.mp4');
  const out = run(dir, 'คลิป ร้านกาแฟ.mp4', '--title', 'กาแฟ <เช้า> & "บ่าย"', '--out', 'หน้าเว็บ');
  assert.equal(out.status, 0, out.stderr);
  const site = path.join(dir, 'หน้าเว็บ');
  const html = page(site);
  assert.doesNotMatch(html, /__[A-Z]+__|\/\*(CLIPS|SIZES)\*\//, 'ยังมีช่องที่ไม่ได้เติม');
  assert.match(html, /<title>กาแฟ &lt;เช้า&gt; &amp; &quot;บ่าย&quot;<\/title>/);
  assert.match(html, /ยาว 3 วินาที มีเสียง/);
  assert.doesNotMatch(html, /class="tabs"|เครดิตภาพ/);
  const [c, ...more] = clipsIn(html);
  assert.equal(more.length, 0);
  assert.match(c.post, /^[\w.-]+\.mp4$/, 'ชื่อไฟล์ในหน้าเว็บต้องเป็นอังกฤษล้วน');
  for (const f of [c.play, c.post, c.cover]) assert.ok(existsSync(path.join(site, f)), f);
  assert.ok(statSync(path.join(site, c.cover)).size > 1000);
  // รายการไฟล์ให้เครื่องมือเผยแพร่ใช้ต่อได้ทันที
  const list = JSON.parse(out.stdout.slice(out.stdout.indexOf('[')));
  assert.deepEqual(list.map((f) => f.as).sort(), readdirSync(site).sort());
  for (const f of list) assert.ok(path.isAbsolute(f.path) && existsSync(f.path));
});

test('สองแบบ: มีแท็บ ชื่อ หมายเหตุ เครดิต และลิงก์ตามที่สั่ง', (t) => {
  const dir = temp(t);
  clip(dir, 'a.mp4');
  clip(dir, 'b.mp4', { seconds: 4, sound: false });
  writeFileSync(path.join(dir, 'CREDITS.md'), '# เครดิต\n\n### แบบเต็ม สำหรับ YouTube\n\n```text\nภาพต้นทางจาก Flickr (ตัดพื้นหลังแล้ว)\n\nCC BY 2.0 https://creativecommons.org/licenses/by/2.0/\n• Cat <b> โดย Ann https://www.flickr.com/photos/a/1/\n• Dog โดย Bob https://www.flickr.com/photos/b/2/\n```\n');
  const out = run(dir, 'a.mp4', 'b.mp4', '--title', 'แมว', '--label', 'ไม่มีกรอบ', '--label', 'มีกรอบ', '--note', '', '--note', 'คอมเมนต์ในกรอบแต่งขึ้น', '--credits', 'CREDITS.md', '--link', 'https://claude.ai/artifact/abc', '--out', 'site');
  assert.equal(out.status, 0, out.stderr);
  const html = page(path.join(dir, 'site'));
  const [a, b] = clipsIn(html);
  assert.match(html, new RegExp(`<button id="${a.id}"[^>]*aria-pressed="true">ไม่มีกรอบ</button>`));
  assert.match(html, new RegExp(`<button id="${b.id}"[^>]*aria-pressed="false">มีกรอบ</button>`));
  assert.equal(b.note, 'คอมเมนต์ในกรอบแต่งขึ้น');
  assert.match(b.start, /ยาว 4 วินาที$/, 'คลิปไม่มีเสียงต้องไม่บอกว่ามีเสียง');
  assert.match(html, /<p id="link">https:\/\/claude\.ai\/artifact\/abc<\/p>/);
  assert.match(html, /<li><a href="https:\/\/www\.flickr\.com\/photos\/a\/1\/">Cat &lt;b&gt;<\/a> โดย Ann<\/li>/);
  assert.equal(html.match(/<li>/g).length, 2);
});

test('คลิปหนัก: ไฟล์ดาวน์โหลดไม่เกิน 16 MiB ไฟล์เล่นเบากว่า และเล่นบนมือถือได้', (t) => {
  const dir = temp(t);
  const heavy = clip(dir, 'heavy.mp4', { size: '720:1280:flags=neighbor', noise: true, extra: ['-b:v', '60M', '-maxrate', '60M', '-bufsize', '30M', '-preset', 'ultrafast'] });
  assert.ok(statSync(heavy).size > 17e6, String(statSync(heavy).size));
  const out = run(dir, 'heavy.mp4', '--title', 'หนัก', '--out', 'site');
  assert.equal(out.status, 0, out.stderr);
  const [c] = clipsIn(page(path.join(dir, 'site')));
  const at = (f) => path.join(dir, 'site', f);
  assert.ok(statSync(at(c.post)).size <= 16_777_216, String(statSync(at(c.post)).size));
  assert.ok(statSync(at(c.play)).size < statSync(at(c.post)).size);
  for (const f of [c.play, c.post]) assert.deepEqual(playbackProblems(measure(at(f))), [], f);
  assert.match(c.save, new RegExp(`\\(${Math.round(statSync(at(c.post)).size / 1e6)} MB\\)`));
  // คนที่สั่งต้องรู้ว่าไฟล์ในหน้านี้ถูกบีบแล้ว ไม่ใช่ไฟล์ต้นฉบับ และรู้ว่าโปรแกรมกำลังทำอะไร
  assert.match(out.stdout, new RegExp(`heavy\\.mp4 .*${Math.round(statSync(at(c.post)).size / 1e6)} MB .*ต้นฉบับ ${Math.round(statSync(heavy).size / 1e6)} MB`));
  assert.match(out.stdout, /กำลังบีบ[^]*กำลังทำไฟล์เบา/);
});

test('ภาพปกที่ไม่ได้ระบุเวลา: เป็นฉากแรกที่ข้อความขึ้นครบแล้ว และสีตรงกับในคลิป', (t) => {
  const dir = temp(t);
  const [red, blue] = [[217, 56, 41], [20, 60, 200]];
  clip(dir, 'a.mp4', { seconds: 20, paint: (second) => (second >= 1.2 && second < 2.2 ? red : blue) });
  const out = run(dir, 'a.mp4', '--title', 'x', '--out', 'site');
  assert.equal(out.status, 0, out.stderr);
  const cover = ffmpeg('ffmpeg', ['-v', 'error', '-i', path.join(dir, 'site', 'clip1_cover.jpg'), '-vf', 'scale=1:1:flags=area', '-pix_fmt', 'rgb24', '-c:v', 'rawvideo', '-f', 'image2pipe', 'pipe:1']);
  red.forEach((want, i) => assert.ok(Math.abs(cover.stdout[i] - want) <= 8, `สีปก ${[...cover.stdout]} ในคลิป ${red}`));
});

test('บอกวิธีใช้เมื่อสั่งผิด และไม่ทับโฟลเดอร์ที่มีงานอื่นอยู่', (t) => {
  const dir = temp(t);
  clip(dir, 'a.mp4');
  for (const args of [[], ['a.mp4'], ['missing.mp4', '--title', 'x'], ['a.mp4', '--title']]) {
    const out = run(dir, ...args);
    assert.equal(out.status, 1, args.join(' '));
    assert.match(out.stderr, /ใช้:|ไม่พบไฟล์/);
    assert.doesNotMatch(out.stderr, /\n\s+at /);
  }
  writeFileSync(path.join(dir, 'งาน.txt'), 'x');
  const out = run(dir, 'a.mp4', '--title', 'x', '--out', '.');
  assert.equal(out.status, 1);
  assert.match(out.stderr, /มีไฟล์อื่น/);
  // สร้างซ้ำที่เดิมได้ (เช่น ใส่ลิงก์หลังเผยแพร่)
  assert.equal(run(dir, 'a.mp4', '--title', 'x', '--out', 'site').status, 0);
  assert.equal(run(dir, 'a.mp4', '--title', 'y', '--out', 'site', '--link', 'https://example.com').status, 0);
  assert.match(page(path.join(dir, 'site')), /<title>y<\/title>/);
});

test('วิดีโอของผู้ใช้ในโฟลเดอร์ปลายทางต้องไม่หาย และทำหน้าใหม่ไม่สำเร็จ หน้าเดิมต้องยังอยู่', (t) => {
  const dir = temp(t);
  clip(dir, 'a.mp4');
  mkdirSync(path.join(dir, 'clips'));
  writeFileSync(path.join(dir, 'clips', 'wedding.mp4'), 'งานแต่ง');
  const mixed = run(dir, 'a.mp4', '--title', 'x', '--out', 'clips');
  assert.equal(mixed.status, 1);
  assert.match(mixed.stderr, /มีไฟล์อื่น.*--out/);
  assert.deepEqual(readdirSync(path.join(dir, 'clips')), ['wedding.mp4']);
  assert.equal(readFileSync(path.join(dir, 'clips', 'wedding.mp4'), 'utf8'), 'งานแต่ง');

  // หน้าเว็บของผู้ใช้เอง หรือหน้าที่แก้จนอ่านรายการไม่ออก ก็ต้องไม่ถูกแทนที่
  for (const [i, own] of ['<h1>เว็บของฉัน</h1>', 'const films = [พัง];'].entries()) {
    const site = path.join(dir, `own${i}`);
    mkdirSync(site);
    writeFileSync(path.join(site, 'index.html'), own);
    const out = run(dir, 'a.mp4', '--title', 'x', '--out', site);
    assert.equal(out.status, 1);
    assert.match(out.stderr, /มีไฟล์อื่น.*--out/);
    assert.equal(page(site), own);
  }

  // วางวิดีโอตัวเองเพิ่มในหน้าที่เคยสร้างไว้ก็ต้องไม่หาย
  assert.equal(run(dir, 'a.mp4', '--title', 'x', '--out', 'site').status, 0);
  writeFileSync(path.join(dir, 'site', 'wedding.mp4'), 'งานแต่ง');
  assert.equal(run(dir, 'a.mp4', '--title', 'y', '--out', 'site').status, 1);
  assert.ok(existsSync(path.join(dir, 'site', 'wedding.mp4')));
  rmSync(path.join(dir, 'site', 'wedding.mp4'));

  const before = readdirSync(path.join(dir, 'site')).map((f) => [f, readFileSync(path.join(dir, 'site', f)).length]);
  writeFileSync(path.join(dir, 'broken.mp4'), 'ไม่ใช่วิดีโอ');
  const broken = run(dir, 'broken.mp4', '--title', 'z', '--out', 'site');
  assert.equal(broken.status, 1);
  assert.doesNotMatch(broken.stderr, /\n\s+at /);
  assert.deepEqual(readdirSync(path.join(dir, 'site')).map((f) => [f, readFileSync(path.join(dir, 'site', f)).length]), before);
  assert.deepEqual(readdirSync(dir).sort(), ['a.mp4', 'broken.mp4', 'clips', 'own0', 'own1', 'site'], 'ไม่ทิ้งโฟลเดอร์ชั่วคราวไว้');
});

test('--lang en: ข้อความทั้งหน้าเป็นอังกฤษ รวมถึงข้อความสถานะและข้อความเมื่อดาวน์โหลดไม่ได้', (t) => {
  const dir = temp(t);
  clip(dir, 'a.mp4');
  writeFileSync(path.join(dir, 'CREDITS.md'), '### แบบเต็ม\n\n```text\nภาพต้นทางจาก Flickr (ตัดพื้นหลัง ปรับสี และใส่ขอบกระดาษแล้ว)\n\nCC BY 2.0 https://creativecommons.org/licenses/by/2.0/\n• Cat โดย Ann https://www.flickr.com/photos/a/1/\n```\n');
  const out = run(dir, 'a.mp4', '--title', 'Morning coffee', '--lang', 'en', '--credits', 'CREDITS.md', '--out', 'site');
  assert.equal(out.status, 0, out.stderr);
  const html = page(path.join(dir, 'site'));
  assert.match(html, /<html lang="en">/);
  assert.deepEqual(html.match(/[^\n]*[\u0E00-\u0E7F][^\n]*/g) ?? [], [], 'รวมถึงคอมเมนต์ในโค้ด คนที่เปิดดูต้นฉบับหน้าเว็บก็เห็น');
  assert.match(html, /Download video \(\d+ MB\)/);
  assert.match(html, /Tap the clip to play. 3 seconds, with sound/);
  assert.match(html, />Cat<\/a> by Ann/);
  // คลิปอังกฤษ: CREDITS.md เขียนส่วนนี้เป็นอังกฤษมาแล้ว
  writeFileSync(path.join(dir, 'CREDITS.md'), '### แบบเต็ม\n\n```text\nSource pictures from Flickr (background removed)\n\nCC BY 2.0 https://creativecommons.org/licenses/by/2.0/\n• "Down by the sea" by Ann https://www.flickr.com/photos/a/1/\n```\n');
  assert.equal(run(dir, 'a.mp4', '--title', 'x', '--lang', 'en', '--credits', 'CREDITS.md', '--out', 'site').status, 0);
  assert.match(page(path.join(dir, 'site')), /<li><a href="https:\/\/www\.flickr\.com\/photos\/a\/1\/">Down by the sea<\/a> by Ann<\/li>/);
  assert.equal(run(dir, 'a.mp4', '--title', 'x', '--lang', 'fr', '--out', 'other').status, 1);
});
