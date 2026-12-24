// Facts: every number a viewer sees or hears needs a source in facts.json, so no guessed or misremembered number gets through
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { allTexts, numbersIn, unbacked } from '../scripts/facts.mjs';
import { ROOT, loadTs } from '../scripts/load_ts.mjs';

const { SCENES, TITLE, WRAPPER_CONFIG } = await loadTs('src/data/storyboard.ts');
const book = JSON.parse(readFileSync(path.join(ROOT, 'facts.json'), 'utf8'));

test('every number in the clip has a source in facts.json', () => {
  const missing = unbacked({ TITLE, SCENES, WRAPPER_CONFIG }, book);
  assert.deepEqual(missing, [], 'Add the source to facts.json. If a number isn\'t a fact (a step number, for example), put it in notFacts');
});

test('every fact has a source and the date it was checked', () => {
  for (const f of book.facts) {
    assert.ok(f.claim?.trim(), JSON.stringify(f));
    assert.match(f.source ?? '', /^https?:\/\/\S+$|^provided by the user/, `"${f.claim}" needs a link to its source, or the words: provided by the user`);
    assert.match(f.checked ?? '', /^\d{4}-\d{2}-\d{2}$/, `"${f.claim}" needs the date it was checked, for example 2026-12-23`);
  }
});

test('the check finds numbers without a source, and leaves step numbers alone', () => {
  assert.deepEqual(numbersIn('ประมาณ 101–250 บาท/คน'), ['101', '250']);
  assert.deepEqual(numbersIn('ขายวันละ ๑,๒๐๐ ชาม'), ['1200']);
  assert.deepEqual(numbersIn('ลด 5% วันนี้'), ['5']);
  assert.deepEqual(numbersIn('ขั้นที่ 3 · ได้ไฟล์ MP4'), [], 'a single digit without a unit');
  assert.deepEqual(numbersIn('อร่อย 4.8 ดาว'), ['4.8']);
  assert.deepEqual(numbersIn('ใช้น้ำ 3 ถ้วย ชามละ 9 เหรียญ'), ['3', '9']);
  assert.deepEqual(numbersIn('ราคา45บาท ลด50%วันนี้ เปิดปี2499'), ['45', '50', '2499'], 'written right next to Thai words');
  for (const text of ['เปิด 8 โมงเช้า', 'น้ำ 6 ออนซ์', 'น้ำตาล 2 ช้อนโต๊ะ', 'เกลือ 1 ช้อนชา', 'ชาม 9 นิ้ว', 'อบที่ 5 องศา', 'สูง 7 ซม.', 'แถม 1 ชามฟรี', 'เพิ่มไข่ 1 ฟอง', 'ซื้อ 2 ชิ้น', 'รับ 3 กล่อง', 'มี 5 รสชาติ']) assert.equal(numbersIn(text).length, 1, text);
  assert.deepEqual(numbersIn('ซื้อ 1 แถม 1'), ['1', '1'], 'a buy one, get one free offer');
  for (const text of ['ทำเองใน 3 ขั้น', 'ตัดต่อ 8 ฉาก', '4 ร้านเด็ด', '5 ข้อควรรู้', '3 เมนู']) assert.deepEqual(numbersIn(text), [], text);
  // English clips: English units, and currency signs in front of the number
  for (const [text, want] of [['Only $5 a bag', ['5']], ['Ready in 4 minutes', ['4']], ['Boil 7 cups, 5 km away', ['7', '5']], ['Rated 5 stars', ['5']], ['7 Years in business', ['7']], ['฿9 / 8g', ['9', '8']],
    ['7 million fans', ['7']], ['5k followers', ['5']], ['3 grams', ['3']], ['2 L of water', ['2']], ['4 miles away', ['4']], ['3x faster', ['3']], ['6 oz mug', ['6']], ['8 tbsp', ['8']], ['2 tsp salt', ['2']],
    ['Boil at 6°C', ['6']], ['9 lb bag', ['9']], ['6 inches wide', ['6']], ['4 reviews', ['4']]])
    assert.deepEqual(numbersIn(text), want, text);
  for (const text of ['Step 3', '4 easy steps', 'MP4', 'H264', '5 good reasons', '3 mindful habits', '3 kinds of noodles', '2 lovely ideas', '4 xylophones']) assert.deepEqual(numbersIn(text), [], text);
  const scenes = [{ id: 'a', heroWord: 'ลด 70%', bgSrc: 'assets/bg_100.webp', props: [{ id: 'p12', texts: [{ text: 'เปิด 2465', xPercent: 50 }] }] }];
  assert.deepEqual(unbacked({ TITLE: '', SCENES: scenes }, { facts: [{ claim: 'ร้านลดราคา 70%' }] }), ['2465 (a: "เปิด 2465")']);
  assert.deepEqual(unbacked({ TITLE: '', SCENES: scenes }, { facts: [{ claim: 'เปิดปี 2465 ลด 70%' }] }), []);
  assert.deepEqual(unbacked({ TITLE: '', SCENES: scenes }, { facts: [], notFacts: ['70', '2465'] }), []);
  assert.deepEqual(unbacked({ TITLE: '', SCENES: scenes }, { facts: [{ claim: 'ราคา 700 บาท ปี 12465' }] }).length, 2, 'the whole number has to match, a part of it is not enough');
  // Viewers see the text in the BEFORE / AFTER frame too. Names of picture files don't count
  const WRAPPER_CONFIG = { mode: 'NONE', backdropSrc: 'assets/bg_100.webp', commentText: 'จริงเหรอ?', checklist: ['ตัดต่อ 8 ฉาก', 'ลด 70% ทั้งร้าน'], labels: { sketch: 'Sketch', camera: '30 cameras' } };
  assert.deepEqual(unbacked({ TITLE: '', SCENES: [], WRAPPER_CONFIG }, { facts: [] }), ['70 (BEFORE / AFTER frame: "ลด 70% ทั้งร้าน")', '30 (BEFORE / AFTER frame: "30 cameras")']);
  assert.deepEqual(allTexts({ TITLE: 'Clip', SCENES: [], WRAPPER_CONFIG }).at(-1)[1], ['จริงเหรอ?', 'ตัดต่อ 8 ฉาก', 'ลด 70% ทั้งร้าน', 'Sketch', '30 cameras']);
});
