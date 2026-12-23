// คู่มือเลือกภาพต้องตรงกับชิ้นในคลังจริง: ชื่อครบ จำนวนถูก และตำแหน่งข้อความตรงกับที่การทดสอบใช้
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const read = (file) => readFileSync(new URL(`../${file}`, import.meta.url), 'utf8');
const drawn = read('plugins/paper-collage/template/src/data/drawn.ts');
const guide = read('plugins/paper-collage/skills/make/references/pictures.md');
const library = [...drawn.matchAll(/^  (\w+): \{ kind: /gm)].map(([, name]) => name).filter((name) => !['wrapper_backdrop', 'before_sketch'].includes(name));

test('รายชื่อและจำนวนชิ้นในคู่มือตรงกับในคลัง', () => {
  const list = guide.slice(guide.indexOf('- **ฉากหลัง**'), guide.indexOf('ชิ้นที่มีที่ว่างให้วางข้อความ'));
  assert.deepEqual([...list.matchAll(/`(\w+)`/g)].map(([, name]) => name).sort(), [...library].sort());
  for (const file of ['plugins/paper-collage/skills/make/SKILL.md'])
    assert.match(read(file), new RegExp(`${library.length} ชิ้น|ชิ้นกระดาษ ${library.length}`), file);
  for (const file of ['README.md', 'plugins/paper-collage/README.md']) assert.match(read(file), new RegExp(`${library.length} paper pieces`), file);
});

test('ตำแหน่งข้อความบนชิ้นในคู่มือ ตรงกับที่ว่างที่การทดสอบใช้ตรวจ', () => {
  const rooms = Object.fromEntries([...drawn.matchAll(/^  (\w+): \{ kind: '\w+', room: \[(\d+), (\d+),/gm)].map(([, name, x, y]) => [name, `${x}, ${y}`]));
  const table = Object.fromEntries([...guide.matchAll(/^\| `(\w+)`[^|]*\| (\d+, \d+) \|/gm)].map(([, name, at]) => [name, at]));
  assert.ok(Object.keys(rooms).length >= 9);
  assert.deepEqual(table, rooms);
});
