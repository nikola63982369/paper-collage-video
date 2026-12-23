// คำสั่งสร้างโปรเจกต์: ได้โปรเจกต์ครบ ไม่ทับงานเดิม และตัวอย่างใช้โครงเดียวกับเทมเพลต
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const SCRIPT = fileURLToPath(new URL('../plugins/paper-collage/scripts/new_project.mjs', import.meta.url));
const temp = (t) => {
  const dir = mkdtempSync(path.join(tmpdir(), 'paper collage '));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
};
const run = (cwd, ...args) => spawnSync(process.execPath, [SCRIPT, ...args], { cwd, encoding: 'utf8' });

test('สร้างโปรเจกต์เปล่า: ไฟล์ครบ ชื่อแพ็กเกจตามโฟลเดอร์ และบอกคำสั่งถัดไป', (t) => {
  const dir = temp(t);
  const out = run(dir, 'my-clip');
  assert.equal(out.status, 0, out.stderr);
  for (const f of ['package.json', 'package-lock.json', '.gitignore', 'facts.json', 'src/data/storyboard.ts', 'public/assets/balloon.webp', 'scripts/check_video.mjs', 'raw_fg/.gitkeep', 'LICENSE'])
    assert.ok(existsSync(path.join(dir, 'my-clip', f)), `ขาด ${f}`);
  assert.equal(JSON.parse(readFileSync(path.join(dir, 'my-clip', 'package.json'), 'utf8')).name, 'my-clip');
  assert.equal(JSON.parse(readFileSync(path.join(dir, 'my-clip', 'package-lock.json'), 'utf8')).packages[''].name, 'my-clip');
  assert.match(out.stdout, /npm install/);
  assert.match(out.stdout, /my-clip/);
});

test('ชื่อโฟลเดอร์ภาษาไทยหรือมีเว้นวรรค ได้ชื่อแพ็กเกจที่ npm รับได้', (t) => {
  const dir = temp(t);
  const out = run(dir, 'คลิป ร้านกาแฟ');
  assert.equal(out.status, 0, out.stderr);
  assert.match(JSON.parse(readFileSync(path.join(dir, 'คลิป ร้านกาแฟ', 'package.json'), 'utf8')).name, /^[a-z0-9][a-z0-9._-]*$/);
  assert.match(out.stdout, /cd "/, 'ชื่อมีเว้นวรรคต้องใส่เครื่องหมายคำพูดให้');
});

test('โฟลเดอร์ที่มีงานอยู่แล้วต้องไม่ถูกแตะ', (t) => {
  const dir = temp(t);
  mkdirSync(path.join(dir, 'used'));
  writeFileSync(path.join(dir, 'used', 'work.txt'), 'งานเดิม');
  const out = run(dir, 'used');
  assert.equal(out.status, 1);
  assert.match(out.stderr, /ไม่ว่าง/);
  assert.deepEqual(readdirSync(path.join(dir, 'used')), ['work.txt']);
  assert.doesNotMatch(out.stderr, /\n\s+at /);
  // ชื่อที่ให้มาเป็นไฟล์ ไม่ใช่โฟลเดอร์
  writeFileSync(path.join(dir, 'clip.mp4'), 'งานเดิม');
  const file = run(dir, 'clip.mp4');
  assert.equal(file.status, 1);
  assert.match(file.stderr, /clip\.mp4.*ใช้ชื่ออื่น/);
  assert.doesNotMatch(file.stderr, /\n\s+at /);
  assert.equal(readFileSync(path.join(dir, 'clip.mp4'), 'utf8'), 'งานเดิม');
});

test('ตัวอย่างร้านอาหาร: วางเนื้อหาทับเทมเพลต และมีเครดิตกับที่มาของข้อมูลติดไปด้วย', (t) => {
  const dir = temp(t);
  const out = run(dir, 'food', '--example', 'bangkok-thai-food');
  assert.equal(out.status, 0, out.stderr);
  const root = path.join(dir, 'food');
  assert.match(readFileSync(path.join(root, 'src/data/storyboard.ts'), 'utf8'), /ทิพย์สมัย/);
  for (const f of ['public/assets/padthai.webp', 'public/sfx/music_food.wav', 'public/sfx/whoosh_fast.wav', 'CREDITS.md', 'facts.json', 'src/MainVideo.tsx'])
    assert.ok(existsSync(path.join(root, f)), `ขาด ${f}`);
});

test('ไม่ใส่ชื่อ หรือขอตัวอย่างที่ไม่มี ต้องบอกวิธีใช้ ไม่สร้างอะไร', (t) => {
  const dir = temp(t);
  for (const args of [[], ['x', '--example', 'nope'], ['x', '--exmaple']]) {
    const out = run(dir, ...args);
    assert.equal(out.status, 1, args.join(' '));
    assert.match(out.stderr, /ใช้:|bangkok-thai-food/);
  }
  assert.deepEqual(readdirSync(dir), []);
});
