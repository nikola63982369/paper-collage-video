#!/usr/bin/env node
// สร้างโปรเจกต์คลิปกระดาษใหม่จากเทมเพลต ใช้ได้ทั้ง Windows, macOS และ Linux
//   node new_project.mjs <โฟลเดอร์ใหม่>
//   node new_project.mjs <โฟลเดอร์ใหม่> --example bangkok-thai-food
import { copyFileSync, cpSync, existsSync, mkdirSync, readFileSync, readdirSync, renameSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const PLUGIN = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const EXAMPLES = path.join(PLUGIN, 'examples');

const fail = (message) => {
  console.error(message);
  process.exit(1);
};
const examples = readdirSync(EXAMPLES, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name);
const usage = `ใช้: node new_project.mjs <โฟลเดอร์ใหม่> [--example ${examples.join(' | ')}]`;

const args = process.argv.slice(2);
const at = args.indexOf('--example');
const example = at < 0 ? null : args[at + 1];
const rest = args.filter((_, i) => at < 0 || (i !== at && i !== at + 1));
if (rest.length !== 1 || rest[0].startsWith('-')) fail(usage);
if (at >= 0 && !examples.includes(example)) fail(`ไม่มีตัวอย่างชื่อ "${example ?? ''}"\n${usage}`);

const target = path.resolve(rest[0]);
if (existsSync(target)) {
  if (!statSync(target).isDirectory()) fail(`${target} เป็นไฟล์ที่มีอยู่แล้ว ใช้ชื่ออื่น`);
  if (readdirSync(target).length > 0) fail(`โฟลเดอร์ ${target} ไม่ว่าง ใช้ชื่ออื่น จะได้ไม่ทับงานเดิม`);
}

const skip = /[\\/](node_modules|out|\.venv|__pycache__)([\\/]|$)/;
const copy = (from) => cpSync(from, target, { recursive: true, filter: (src) => !skip.test(src.slice(from.length)) });
mkdirSync(target, { recursive: true });
copy(path.join(PLUGIN, 'template'));
if (example) copy(path.join(EXAMPLES, example));
copyFileSync(path.join(PLUGIN, 'LICENSE'), path.join(target, 'LICENSE'));
// เก็บเป็น gitignore ในปลั๊กอิน เพราะบางเครื่องมือตัดไฟล์ที่ขึ้นต้นด้วยจุดทิ้งตอนแพ็ก
if (existsSync(path.join(target, 'gitignore'))) renameSync(path.join(target, 'gitignore'), path.join(target, '.gitignore'));

// npm รับเฉพาะชื่ออังกฤษตัวเล็ก
const name = path.basename(target).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'paper-collage-clip';
for (const file of ['package.json', 'package-lock.json']) {
  const where = path.join(target, file);
  if (!existsSync(where)) continue;
  const data = JSON.parse(readFileSync(where, 'utf8'));
  data.name = name;
  if (data.packages?.['']) data.packages[''].name = name;
  writeFileSync(where, `${JSON.stringify(data, null, 2)}\n`);
}

const shown = path.relative(process.cwd(), target) || '.';
console.log(`สร้างโปรเจกต์แล้วที่ ${target}

ขั้นต่อไป
  cd ${/[^\w./\\-]/.test(shown) ? `"${shown}"` : shown}
  npm install          ติดตั้งครั้งแรกราว 1 นาที (ต้องมี Node.js 22 ขึ้นไป)
  npm run dev          เปิดดูตัวอย่างในเบราว์เซอร์
  npm run sheet        ดูทุกฉากในภาพเดียวที่ out/sheet.jpg
  npm run render       ได้คลิปที่ out/paper_collage.mp4

แก้เนื้อหาที่ src/data/storyboard.ts`);
