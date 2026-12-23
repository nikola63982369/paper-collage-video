// storyboard.json, assets_manifest.json และ CREDITS.md: ครบตามเทมเพลต และตรงกับโค้ดเสมอ
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { buildFiles, replacedPieces, staleFiles } from '../scripts/export_storyboard.mjs';
import { ROOT, loadTs } from '../scripts/load_ts.mjs';

const { SCENES, WRAPPER_CONFIG } = await loadTs('src/data/storyboard.ts');
const { PIECES } = await loadTs('src/data/pieces.ts');
const { DRAWN } = await loadTs('src/data/drawn.ts');
const { CREDITS } = await loadTs('src/data/credits.ts');
const { wipeOf } = await loadTs('src/utils/timeline.ts');
const files = await buildFiles();
const storyboard = JSON.parse(files['storyboard.json']);
const manifest = JSON.parse(files['assets_manifest.json']);
const stem = (src) => path.basename(src).replace(/\.\w+$/, '');

const imagesOf = (value) => {
  const found = new Set();
  JSON.stringify(value, (k, v) => {
    if (typeof v === 'string' && v.startsWith('assets/')) found.add(v);
    return v;
  });
  return found;
};
/** ภาพทั้งหมดที่ฉากใช้ รวมดอกไม้ปาดฉากที่ระบบเลือกให้ */
const picturesOf = (scene) => new Set([...imagesOf(scene), wipeOf(scene)].filter(Boolean));
const allPictures = [...SCENES.flatMap((s) => [...picturesOf(s)]), ...imagesOf(WRAPPER_CONFIG)];
/** ช่องข้อความเครดิตพร้อมวาง */
const block = (md, name) => md.match(new RegExp(`### ${name}[^\\n]*\\n[^]*?\`\`\`text\\n([^]*?)\\n\`\`\``))?.[1];

test('storyboard.json ใช้โครงเดียวกับเทมเพลต และเวลาต่อกันจนจบคลิป', () => {
  const p = storyboard.project;
  assert.deepEqual(Object.keys(p), ['title', 'preset', 'wrapperMode', 'resolution', 'fps', 'posterizeFps', 'totalDurationSec']);
  assert.equal(p.preset, 'PAPER_COLLAGE');
  assert.deepEqual(p.resolution, { width: 1080, height: 1920 });
  assert.equal(storyboard.scenes.length, SCENES.length);
  assert.equal(storyboard.scenes[0].startSec, 0);
  assert.equal(storyboard.scenes.at(-1).endSec, p.totalDurationSec);
  for (const [i, s] of storyboard.scenes.entries()) {
    for (const key of ['id', 'startSec', 'endSec', 'startFrame', 'endFrame', 'voiceover', 'heroWord', 'subtitle', 'camera', 'layers', 'transitionOut', 'sfx']) {
      assert.ok(key in s, `${s.id} ขาด ${key}`);
    }
    assert.ok(s.camera.type && s.camera.jitterEnabled === true, s.id);
    assert.ok(s.layers.bgPlate.file && s.layers.bgPlate.prompt.includes('{{bgSuffix}}'), s.id);
    if (SCENES[i].fgSrc) assert.match(s.layers.fgSubject.prompt, /\{\{\w+Suffix\}\}$/, s.id); // ตัวเอกเป็นของชิ้นเล็กหรือรูปทั้งใบก็ได้
    for (const cue of s.sfx) assert.ok(cue.atSec >= 0 && cue.atSec <= s.endSec - s.startSec, `${s.id} ${cue.file}`);
    if (i > 0) assert.ok(s.startFrame <= storyboard.scenes[i - 1].endFrame, `${s.id} มีช่องว่าง`);
  }
});

test('ทุกภาพในสตอรีบอร์ดมีพรอมป์พร้อมใช้ใน assets_manifest.json และไม่สั่งให้มีตัวหนังสือในภาพ', () => {
  for (const [i, scene] of manifest.scenes.entries()) {
    const listed = [scene.bg_plate, scene.midground, scene.fg_subject, scene.wipe, ...scene.props].filter(Boolean);
    assert.deepEqual(new Set(listed.map((a) => a.file)), picturesOf(SCENES[i]), scene.id);
    for (const a of listed) {
      assert.match(a.prompt, /\bNO text\b/i, a.file);
      assert.doesNotMatch(a.prompt, /[\u0E00-\u0E7F]|\{\{/, a.file);
      if (a.removeBackground) assert.match(a.prompt, /#FFFFFF.*NO (ground )?shadow/i, a.file);
      else assert.doesNotMatch(a.prompt, /#FFFFFF/, a.file);
    }
    assert.match(scene.bg_plate.prompt, /vertical 9:16/);
  }
});

test('ทุกภาพบอกที่มา และภาพถ่ายทุกใบมีเครดิต สัญญาอนุญาต กับลิงก์ใน CREDITS.md', () => {
  const md = files['CREDITS.md'];
  for (const src of allPictures) {
    const piece = PIECES[stem(src)];
    assert.ok(piece, `ไม่มี ${src} ใน pieces.ts`);
    for (const key of piece.from ?? []) {
      const c = CREDITS[key];
      assert.ok(c, `${src}: ไม่มีเครดิต ${key}`);
      for (const field of ['title', 'author', 'license']) assert.ok(c[field], `${key} ขาด ${field}`);
      assert.ok(c.page || ['OWN', 'PERMISSION', 'AI'].includes(c.license), `${key} ภาพสัญญา ${c.license} ต้องมีลิงก์หน้าต้นทาง (page)`);
      assert.ok(md.includes(c.page ?? c.title), `CREDITS.md ขาด ${key}`);
    }
  }
});

/** ข้อความเครดิตต้องครบตามเงื่อนไข CC BY และไม่ยาวเกินช่องที่จะวาง */
const checkPaste = (md, credits) => {
  const cc = Object.values(credits).filter((c) => c.license.startsWith('CC BY'));
  const short = block(md, 'แบบสั้น');
  const full = block(md, 'แบบเต็ม');
  if (cc.length === 0) return assert.equal(short ?? full, undefined, 'ไม่มีภาพที่ต้องให้เครดิต ก็ไม่ต้องมีช่องให้วาง');
  for (const c of cc) {
    const [, group] = short.match(new RegExp(`${c.license.replace(/[ .]/g, '\\$&')}[^:]*: ([^]*?)(?=\\nCC BY|$)`)) ?? [];
    assert.ok(group?.includes(c.author), `แบบสั้น: ${c.author} ต้องอยู่ในกลุ่ม ${c.license}`);
    if (c.website) for (const text of [short, full]) assert.ok(text.includes(c.website), c.website);
    const line = full.split('\n').find((l) => l.includes(c.page));
    assert.ok(line?.includes(c.author) && line.includes(c.title.slice(0, 40)), `แบบเต็ม: ${c.page}`);
  }
  for (const text of [short, full]) {
    for (const c of cc) assert.ok(text.includes(`creativecommons.org/licenses/by/${c.license.slice(6)}`), `ขาดลิงก์สัญญา ${c.license}`);
    assert.match(text, /ตัดพื้นหลัง/, 'ต้องบอกว่าดัดแปลงภาพแล้ว');
  }
  assert.ok(short.length <= 1500, `แบบสั้นยาว ${short.length} ตัวอักษร (แคปชัน Instagram รับได้ 2,200)`);
  assert.ok(full.length <= 4900, `แบบเต็มยาว ${full.length} ตัวอักษร (คำอธิบาย YouTube รับได้ 5,000)`);
};

test('ข้อความเครดิตพร้อมวาง: ครบตามเงื่อนไข CC BY และไม่ยาวเกินช่องที่จะวาง', () => checkPaste(files['CREDITS.md'], CREDITS));

test('เครดิตถูกต้องกับภาพทุกแบบสัญญา และไม่อ้างเว็บที่ไม่ได้ใช้', async () => {
  const camera = { scaleFrom: 1, scaleTo: 1.05 };
  const scene = (id, more) => ({ id, voiceover: '', camera, bgSrc: 'assets/bg_day.webp', beats: 4, transitionOut: 'SMASH_CUT', sfx: [], ...more });
  const project = (credits, scenes, facts = []) => ({
    TITLE: 'ทดสอบ', AUDIO: { bedSrc: 'sfx/a.wav', bedVolume: 1, musicSrc: 'sfx/b.wav', musicVolume: 1 }, WRAPPER_CONFIG: { mode: 'NONE' }, SCENES: scenes, CREDITS: credits, FACTS: facts,
    PIECES: { ...DRAWN, ...Object.fromEntries(Object.keys(credits).map((k) => [`p_${k}`, { kind: 'fg', prompt: 'a thing', from: [k] }])) },
  });
  const credits = {
    a: { title: 'Cat', author: 'Ann', license: 'CC BY 2.0', page: 'https://www.flickr.com/photos/a/1' },
    b: { title: 'Dog | big', author: 'Bob', license: 'CC BY 3.0', page: 'https://commons.wikimedia.org/wiki/File:Dog.jpg', website: 'bob.example' },
    c: { title: 'Sea', author: 'Museum', license: 'CC0', page: 'https://museum.example/sea' },
    d: { title: 'ร้านของเรา', author: 'เจ้าของร้าน', license: 'OWN' },
    e: { title: 'ภาพโปรโมต', author: 'แบรนด์', license: 'PERMISSION' },
    f: { title: 'ไข่ในรังนก', author: 'เจนด้วยเครื่องมือของเรา', license: 'AI' },
    g: { title: 'ไม่ได้ใช้', author: 'Nobody', license: 'CC BY 4.0', page: 'https://www.flickr.com/photos/g/7' },
  };
  const used = Object.keys(credits).filter((k) => k !== 'g');
  const facts = [{ claim: 'เปิดปี 2500', source: 'https://example.com/1', checked: '2026-12-23' }, { claim: 'ลด 10%', source: 'ผู้ใช้ให้มา', checked: '2026-12-23' }];
  const md = (await buildFiles(project(credits, used.map((k) => scene(`s_${k}`, { fgSrc: `assets/p_${k}.webp` })), facts)))['CREDITS.md'];
  const { g, ...rest } = credits;
  checkPaste(md, rest);
  assert.match(block(md, 'แบบสั้น'), /Flickr และ Wikimedia Commons/);
  for (const k of used) assert.ok(md.includes(credits[k].title.replace('|', '\\|')), k);
  assert.doesNotMatch(md, /Nobody|ไม่ได้ใช้/, 'ภาพที่ไม่ได้ใช้ต้องไม่อยู่ในเครดิต');
  assert.doesNotMatch(md, /undefined|null|\]\(\)/);
  assert.match(md, /เปิดปี 2500 \(\[ที่มา\]\(https:\/\/example\.com\/1\), ตรวจ 2026-12-23\)/);
  assert.match(md, /ลด 10% \(ผู้ใช้ให้มา/);

  // คลิปที่ใช้แค่ชิ้นในคลัง: ไม่มีเครดิตให้วาง และดอกไม้ปาดฉากที่ระบบเลือกเองต้องถูกนับ
  const plain = await buildFiles(project({}, [scene('s1', { transitionOut: 'BOTANICAL_WIPE' }), scene('s2', {})]));
  checkPaste(plain['CREDITS.md'], {});
  assert.doesNotMatch(plain['CREDITS.md'], /Flickr|undefined|\| ภาพ \|/);
  assert.match(plain['CREDITS.md'], /ชิ้นที่วาดด้วยโค้ด: .*wipe/);
  assert.equal(JSON.parse(plain['assets_manifest.json']).scenes[0].wipe.file, 'assets/wipe.webp');
  assert.equal(JSON.parse(plain['storyboard.json']).scenes[0].layers.wipe.file, 'assets/wipe.webp');
  await assert.rejects(buildFiles(project({}, [scene('s1', { fgSrc: 'assets/nope.webp' })])), /nope.*pieces\.ts/);
});

test('คลิปภาษาอังกฤษ: ข้อความเครดิตพร้อมวางเป็นอังกฤษทั้งหมด', async () => {
  const project = (heroWord, author) => ({
    TITLE: 'Pour-over coffee', AUDIO: { bedVolume: 1, musicVolume: 1 }, WRAPPER_CONFIG: { mode: 'NONE' }, FACTS: [],
    SCENES: [{ id: 's1', voiceover: 'Boil the water', heroWord, camera: { scaleFrom: 1, scaleTo: 1.05 }, bgSrc: 'assets/bg_day.webp', fgSrc: 'assets/my_cup.webp', beats: 4, transitionOut: 'SMASH_CUT' }],
    CREDITS: { cup: { title: 'Cup', author, license: 'CC BY 2.0', page: 'https://www.flickr.com/photos/a/1' } },
    PIECES: { ...DRAWN, my_cup: { kind: 'fg', prompt: 'a cup', from: ['cup'] } },
  });
  const texts = async (...of) => { const md = (await buildFiles(project(...of)))['CREDITS.md']; return [block(md, 'แบบสั้น'), block(md, 'แบบเต็ม')]; };
  for (const text of await texts('Brew', 'Ann')) {
    assert.doesNotMatch(text, /[\u0E00-\u0E7F]/);
    assert.match(text, /Flickr \(background removed, recoloured/, 'ต้องบอกว่าดัดแปลงภาพแล้ว');
    assert.match(text, /creativecommons\.org\/licenses\/by\/2\.0/);
  }
  assert.match((await texts('Brew', 'Ann'))[1], /^• "Cup" by Ann https:\/\/www\.flickr\.com\/photos\/a\/1$/m);
  assert.match((await texts('ชงกาแฟ', 'Ann'))[1], /^• Cup โดย Ann /m);
});

test('ภาพถ่ายที่มาแทนชิ้นในคลังโดยไม่บอกที่มา: จับได้ก่อนเครดิตจะเขียนผิดว่าวาดด้วยโค้ด', (t) => {
  const dir = mkdtempSync(path.join(tmpdir(), 'pieces-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const print = (text) => createHash('sha256').update(text).digest('hex').slice(0, 16);
  for (const [name, text] of [['cup', 'photo'], ['star', 'drawn'], ['moon', 'drawn again'], ['sun', 'photo']]) writeFileSync(path.join(dir, `${name}.webp`), text);
  const made = { cup: print('drawn'), star: print('drawn'), moon: print('drawn'), sun: print('drawn') };
  const mine = { ...DRAWN, sun: { kind: 'prop', prompt: 'Real sun', from: ['sun'] }, moon: { kind: 'prop', prompt: 'My own drawing' } };
  const names = ['cup', 'star', 'moon', 'sun', 'not_in_library'];
  assert.deepEqual(replacedPieces(names, mine, DRAWN, { made, assets: dir }), ['cup'], 'star ยังเป็นของเดิม moon กับ sun บอกที่มาแล้ว');
});

test('ภาพของเราเองที่ไม่ได้ใช้ไม่ค้างอยู่ในโปรเจกต์ (ชิ้นในคลังเก็บไว้ใช้ได้)', () => {
  const used = new Set(allPictures.map(stem));
  const extra = readdirSync(path.join(ROOT, 'public', 'assets')).map(stem).filter((n) => !used.has(n) && !(n in DRAWN) && !/^grain_\d$/.test(n));
  assert.deepEqual(extra, [], 'ลบไฟล์นี้ หรือใช้ในสตอรีบอร์ด');
  const credited = new Set([...used].flatMap((n) => PIECES[n]?.from ?? []));
  assert.deepEqual(Object.keys(CREDITS).filter((k) => !credited.has(k)), [], 'ลบเครดิตของภาพที่ไม่ได้ใช้');
});

test('ไฟล์ที่ส่งออกไว้ตรงกับสตอรีบอร์ดล่าสุด (ถ้าไม่ตรงให้รัน npm run storyboard)', () => {
  assert.deepEqual(staleFiles(files), []);
});

test('git บน Windows แปลงบรรทัดเป็น CRLF: ไม่ถือว่าไฟล์เก่า แต่เนื้อหาต่างหรือไฟล์หายต้องจับได้', (t) => {
  const dir = mkdtempSync(path.join(tmpdir(), 'export-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  for (const [name, content] of Object.entries(files)) writeFileSync(path.join(dir, name), content.replaceAll('\n', '\r\n'));
  assert.deepEqual(staleFiles(files, dir), []);
  writeFileSync(path.join(dir, 'storyboard.json'), files['storyboard.json'].replace('1080', '1081'));
  rmSync(path.join(dir, 'CREDITS.md'));
  assert.deepEqual(staleFiles(files, dir), ['storyboard.json', 'CREDITS.md']);
});
