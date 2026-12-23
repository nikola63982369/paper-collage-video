// หน้าแรกบน GitHub มีสองภาษา: คำสั่งต้องตรงกัน ลิงก์กับภาพต้องมีจริง และภาพใน docs ต้องไม่มีใบที่ไม่ได้ใช้
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { test } from 'node:test';

const root = new URL('../', import.meta.url);
const read = (file) => readFileSync(new URL(file, root), 'utf8');
const pages = { thai: read('README.md'), english: read('README.en.md') };

/** หัวข้อเป็น id แบบเดียวกับที่ GitHub ทำ */
const slug = (heading) => heading.replace(/<[^>]*>|[*`]/g, '').trim().toLowerCase().replace(/[^\p{L}\p{M}\p{N}\s_-]/gu, '').replace(/\s/g, '-');

test('คำสั่งในหน้าไทยกับหน้าอังกฤษตรงกันทุกคำสั่ง', () => {
  const commands = (page) => {
    const blocks = [...page.matchAll(/^```\w*\n([\s\S]*?)^```/gm)].flatMap(([, block]) => block.trim().split('\n'));
    const inline = [...page.replace(/^```[\s\S]*?^```/gm, '').matchAll(/`((?:npm|node|\/plugin|\/paper-collage)[^`]*)`/g)].map(([, code]) => code);
    // หัวข้อคลิปกับชื่อไฟล์ต่างกันตามภาษาได้ ตัวคำสั่งต้องเหมือนกัน
    return [...new Set([...blocks, ...inline].map((line) => line.replace(/^(\/paper-collage:\w+).*/, '$1')))].sort();
  };
  assert.ok(commands(pages.thai).length >= 14, commands(pages.thai).join('\n'));
  assert.deepEqual(commands(pages.english), commands(pages.thai));
});

test('ลิงก์และภาพในหน้าแรกมีจริงทุกอัน', () => {
  for (const [name, page] of Object.entries(pages)) {
    const targets = [...page.matchAll(/\]\(([^)\s]+)\)|(?:href|src|srcset)="([^"]+)"/g)].map(([, a, b]) => a ?? b);
    const anchors = new Set([...page.matchAll(/^#{2,4} (.+)$/gm)].map(([, heading]) => slug(heading)));
    assert.ok(targets.length > 15, name);
    for (const target of targets) {
      if (/^https:/.test(target)) continue;
      if (target.startsWith('#')) assert.ok(anchors.has(decodeURIComponent(target.slice(1))), `${name}: ${target}`);
      else assert.ok(existsSync(new URL(target.split('#')[0], root)), `${name}: ${target}`);
    }
  }
});

// GitHub หา src แบบสั้นให้ แต่ srcset ใน <source> มีรายงานว่าหาไม่เจอ และถ้าหาไม่เจอ เบราว์เซอร์จะไม่ถอยกลับไปใช้ <img>
test('ภาพนิ่งสำหรับคนที่ปิดการเคลื่อนไหวใช้ที่อยู่เต็ม และมีไฟล์จริง', () => {
  const { repository } = JSON.parse(read('plugins/paper-collage/.claude-plugin/plugin.json'));
  const raw = `${repository}/raw/main/`;
  for (const [name, page] of Object.entries(pages)) {
    const stills = [...page.matchAll(/<source media="\(prefers-reduced-motion: reduce\)" srcset="([^"]+)">/g)].map(([, address]) => address);
    assert.equal(stills.length, 1, name);
    assert.ok(stills[0].startsWith(raw), `${name}: ${stills[0]}`);
    assert.ok(existsSync(new URL(stills[0].slice(raw.length), root)), `${name}: ${stills[0]}`);
  }
});

test('ภาพทุกใบมีคำบรรยาย และภาพใน docs ใช้จริงและไม่หนักเกินไป', () => {
  for (const [name, page] of Object.entries(pages)) for (const [tag] of page.matchAll(/<img [^>]*>/g)) assert.match(tag, / alt="[^"]{4,}"/, `${name}: ${tag}`);
  for (const file of readdirSync(new URL('docs/', root))) {
    assert.ok(file === 'social-preview.jpg' || Object.values(pages).some((page) => page.includes(`docs/${file}`)), `ไม่มีหน้าไหนใช้ docs/${file}`);
    assert.ok(statSync(new URL(`docs/${file}`, root)).size < 4e6, `docs/${file}`);
  }
  assert.ok(statSync(new URL('docs/social-preview.jpg', root)).size < 1e6);
});
