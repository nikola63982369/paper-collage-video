// ข้อความ: คำใหญ่ขยายเต็มที่โดยไม่ล้นจอ วรรณยุกต์ซ้อนไม่ชนป้าย และภาษาไทยไม่ถูกตัดกลางตัว
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { allTexts, splitVowels } from '../scripts/facts.mjs';
import { loadTs } from '../scripts/load_ts.mjs';

const { heroColorOf, heroSizeOf, heroFits, heroEdges, stacked, topGapOf, labelSizeOf, topSizeOf, stripWidth } = await loadTs('src/utils/heroSize.ts');
const { splitClusters } = await loadTs('src/components/PaperText.tsx');
const { photoFit, photoRoomOf } = await loadTs('src/components/Newspaper.tsx');
const { THEME } = await loadTs('src/config/theme.ts');
const { DRAWN } = await loadTs('src/data/drawn.ts');
const { PIECES } = await loadTs('src/data/pieces.ts');
const scene = (heroWord, more = {}) => ({ heroWord, camera: { scaleFrom: 1, scaleTo: 1.07, panXFrom: 14, panXTo: -14 }, ...more });

test('ไม่ใส่ขนาด: ได้ขนาดใหญ่ที่สุดที่ยังอยู่เต็มคำในจอ', () => {
  for (const word of ['คลิปกระดาษ', 'คิดเรื่อง', 'Bangkok', 'สวัสดี\nปีใหม่']) {
    const size = heroSizeOf(scene(word));
    assert.ok(heroFits(scene(word), size), `${word} ${size}`);
    assert.ok(size >= 100, `${word} เล็กเกินไป ${size}`);
    const biggest = word.includes('\n') ? 300 : 440;
    if (size < biggest) assert.ok(!heroFits(scene(word), size + 2), `${word} ยังขยายได้อีกจาก ${size}`);
  }
  assert.equal(heroSizeOf(scene('ฉับ!')), 440, 'คำสั้นไม่โตจนกินที่ของภาพ');
  assert.equal(heroSizeOf(scene('คลิปกระดาษ', { heroWordSize: 180 })), 180, 'ค่าที่ตั้งเองต้องถูกใช้');
});

test('กล้องแพนไปทางไหน ขอบคำก็ต้องพ้นปุ่มของแอปทางขวา', () => {
  for (const panXTo of [-60, 0, 60]) {
    const s = scene('คอมเมนต์', { camera: { scaleFrom: 1, scaleTo: 1.1, panXFrom: 0, panXTo } });
    for (const at of ['from', 'to']) {
      const [left, right] = heroEdges(s, heroSizeOf(s), at);
      assert.ok(left >= 24 && right <= 1080 - THEME.safe.right + 6, `${panXTo} ${at}: ${left.toFixed(0)}–${right.toFixed(0)}`);
    }
  }
});

test('ไม่ใส่สีคำใหญ่: ได้สีที่อ่านออกบนพื้นหลังในคลัง ไม่ใช่แดงบนแดง', () => {
  const on = (bg, more) => heroColorOf(scene('คำ', { bgSrc: `assets/${bg}.webp`, ...more }));
  const red = THEME.colors.vermilion;
  const want = { bg_red: '#FAF6EE', bg_sunset: '#FAF6EE', bg_night: '#F4C430', bg_morning: red, bg_day: red, bg_rays: red, bg_kraft: red };
  // ฉากหลังที่โปรเจกต์นี้เปลี่ยนเป็นภาพของตัวเองแล้วไม่นับ
  for (const [bg, color] of Object.entries(want)) if (JSON.stringify(PIECES[bg]) === JSON.stringify(DRAWN[bg])) assert.equal(on(bg), color, bg);
  assert.equal(on('bg_ของฉันเอง'), red);
  assert.equal(on('bg_red', { heroWordColor: '#000000' }), '#000000', 'ค่าที่ตั้งเองต้องถูกใช้');
});

test('ภาพในหน้าหนังสือพิมพ์: ภาพถ่ายเต็มช่อง ส่วนชิ้นตัดแปะใส่ทั้งชิ้น ไม่ถูกตัดหัวตัดท้าย', () => {
  assert.equal(photoFit('assets/newsphoto.webp'), 'cover');
  assert.equal(photoFit('assets/photo_ของฉัน.jpg'), 'cover', 'ยังไม่ลงทะเบียน = รูปถ่ายทั้งใบ');
  for (const name of ['noodle_boat', 'shop', 'cup']) assert.equal(photoFit(`assets/${name}.webp`), 'contain', name);
});

test('คำที่มีสระบนกับวรรณยุกต์ซ้อนกัน เว้นที่จากป้ายด้านบนให้เอง', () => {
  // วัดจากฟอนต์จริง: วรรณยุกต์ที่ซ้อนบนสระสูงเกินกรอบบรรทัด 0.181 เท่าของขนาดตัวอักษร
  for (const word of ['คิดเรื่อง', 'ปั้นดิน', 'น้ำตก', 'กี่บาท']) {
    const s = scene(word);
    assert.ok(topGapOf(s) >= heroSizeOf(s) * 0.181, `${word} ${topGapOf(s)}`);
  }
  for (const word of ['เลือกภาพ', 'ร้านเด็ด', 'เรนเดอร์', 'Bangkok']) assert.ok(topGapOf(scene(word)) <= 12, word);
  assert.equal(topGapOf(scene('คิดเรื่อง', { subtitleTopGap: 3 })), 3, 'ค่าที่ตั้งเองต้องถูกใช้');
  // พาดหัวหนังสือพิมพ์ใช้กฎเดียวกัน ดูเฉพาะบรรทัดแรก
  assert.equal(stacked('เรื่องนี้\nต้องรู้'), true);
  assert.equal(stacked('ชามละ 45\nเรื่องนี้'), false);
  assert.equal(stacked(undefined), false);
});

test('แถบข้อความยาวย่อตัวเองให้พ้นปุ่มของแอป แถบสั้นได้ขนาดปกติ', () => {
  const right = 1080 - THEME.safe.right;
  const label = (subtitleBottom, more) => scene('', { subtitleBottom, ...more });
  assert.equal(labelSizeOf(label('อาหารไทยในกรุงเทพฯ')), 78);
  for (const text of ['15 g coffee, medium grind', 'ก๋วยเตี๋ยวเรือสูตรคุณยายอร่อยมาก']) {
    const size = labelSizeOf(label(text));
    assert.ok(size < 78 && size >= 56, `${text} ${size}`);
    assert.ok(540 + stripWidth(text, size) / 2 <= right, `${text} ${size}`);
  }
  assert.equal(labelSizeOf(label('15 g coffee, medium grind', { subtitleBottomSize: 90 })), 90, 'ค่าที่ตั้งเองต้องถูกใช้');
  assert.equal(topSizeOf(scene('', { subtitleTop: 'ขั้นที่ 1' })), 66);
  const size = topSizeOf(scene('', { subtitleTop: 'What nobody tells you about it' }));
  assert.ok(size < 66 && size >= 46, String(size));
});

test('หน้าหนังสือพิมพ์: ข้อความยาวขึ้น ภาพหดลงให้ ข้อความจึงไม่ล้นกระดาษ', () => {
  const page = (headline, meta, more = {}) => ({ kicker: 'ฉบับทำเอง', headline, photoCaption: 'ภาพประกอบ', columns: Array.from({ length: 4 }, () => ({ heading: '1 Weigh', meta, ...more })) });
  const normal = photoRoomOf(page('4 ร้านดัง\nต้องไปลอง!', 'ไข่ฟูปู'));
  assert.ok(normal > 36 && normal < 38, String(normal));
  assert.ok(photoRoomOf(page('สามขั้น\nได้คลิป', 'ไข่ฟูปู')) < normal - 2, 'วรรณยุกต์ซ้อนใช้ที่เพิ่ม');
  const wrapped = photoRoomOf(page('Four steps\nto a good cup', '15 g coffee, 240 g water'));
  assert.ok(wrapped > 20 && wrapped < normal - 10, String(wrapped));
  assert.ok(photoRoomOf(page('4 ร้านดัง\nต้องไปลอง!', 'ไข่ฟูปู', { body: 'เปิดทุกวัน\nหยุดวันพุธ' })) < normal - 15);
});

test('แยกคำใหญ่เป็นตัวตัดแปะ: สระบน สระล่าง และวรรณยุกต์ติดกับพยัญชนะเสมอ', () => {
  assert.deepEqual(splitClusters('เรื่อง'), ['เ', 'รื่', 'อ', 'ง']);
  assert.deepEqual(splitClusters('คู่กุ้ง'), ['คู่', 'กุ้', 'ง']);
  for (const word of ['น้ำพริกกุ้งเสียบ', 'ผู้ใหญ่บ้าน', 'เปิดวาร์ป'])
    for (const part of splitClusters(word)) assert.doesNotMatch(part, /^[ัิ-ฺ็-๎]/, `${word}: ${part}`);
});

test('สระแอและสระอำพิมพ์เป็นตัวเดียว: พิมพ์แยกสองตัวตามองไม่ออก แต่คำใหญ่ที่ขยับทีละตัวจะหลุดเป็นคนละชิ้น', async () => {
  const board = await loadTs('src/data/storyboard.ts');
  const wrong = allTexts(board).flatMap(([where, texts]) => texts.filter(splitVowels).map((text) => `${where}: "${text}"`));
  assert.deepEqual(wrong, [], 'พิมพ์ แ เป็นตัวเดียว ไม่ใช่ เ สองตัว และพิมพ์ ำ เป็นตัวเดียว ไม่ใช่ ํ กับ า');
  // เ สองตัว, ํ กับ า, และแบบที่มีวรรณยุกต์คั่นทั้งสองลำดับ
  for (const text of ['\u0E40\u0E40\u0E15\u0E48\u0E07', '\u0E17\u0E4D\u0E32', '\u0E19\u0E4D\u0E49\u0E32', '\u0E19\u0E49\u0E4D\u0E32']) assert.ok(splitVowels(text), text);
  for (const text of ['แต่ง', 'ทำ', 'น้ำ', 'เเ'.slice(1) + 'ก้าอี้', 'ข้าว', 'Coffee']) assert.ok(!splitVowels(text), text);
});
