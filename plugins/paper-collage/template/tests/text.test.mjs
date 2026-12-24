// Text: the big word is as large as the screen allows, stacked tone marks don't touch the label, and Thai is never split inside a letter group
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

test('without a size, the big word gets the largest size at which it still fits on the screen', () => {
  for (const word of ['คลิปกระดาษ', 'คิดเรื่อง', 'Bangkok', 'สวัสดี\nปีใหม่']) {
    const size = heroSizeOf(scene(word));
    assert.ok(heroFits(scene(word), size), `${word} ${size}`);
    assert.ok(size >= 100, `${word} is too small: ${size}`);
    const biggest = word.includes('\n') ? 300 : 440;
    if (size < biggest) assert.ok(!heroFits(scene(word), size + 2), `${word} could be larger than ${size}`);
  }
  assert.equal(heroSizeOf(scene('ฉับ!')), 440, 'a short word doesn\'t take the space of the picture');
  assert.equal(heroSizeOf(scene('คลิปกระดาษ', { heroWordSize: 180 })), 180, 'a size that was set by hand is used');
});

test('wherever the camera pans, the edge of the word stays clear of the app\'s buttons on the right', () => {
  for (const panXTo of [-60, 0, 60]) {
    const s = scene('คอมเมนต์', { camera: { scaleFrom: 1, scaleTo: 1.1, panXFrom: 0, panXTo } });
    for (const at of ['from', 'to']) {
      const [left, right] = heroEdges(s, heroSizeOf(s), at);
      assert.ok(left >= 24 && right <= 1080 - THEME.safe.right + 6, `${panXTo} ${at}: ${left.toFixed(0)}–${right.toFixed(0)}`);
    }
  }
});

test('without a color, the big word gets one that can be read on the library backgrounds, never red on red', () => {
  const on = (bg, more) => heroColorOf(scene('Word', { bgSrc: `assets/${bg}.webp`, ...more }));
  const red = THEME.colors.vermilion;
  const want = { bg_red: '#FAF6EE', bg_sunset: '#FAF6EE', bg_night: '#F4C430', bg_morning: red, bg_day: red, bg_rays: red, bg_kraft: red };
  // A background that this project has replaced with its own picture doesn't count
  for (const [bg, color] of Object.entries(want)) if (JSON.stringify(PIECES[bg]) === JSON.stringify(DRAWN[bg])) assert.equal(on(bg), color, bg);
  assert.equal(on('bg_my_own'), red);
  assert.equal(on('bg_red', { heroWordColor: '#000000' }), '#000000', 'a color that was set by hand is used');
});

test('on the newspaper page a photo fills its frame, while a cut-out is shown whole', () => {
  assert.equal(photoFit('assets/newsphoto.webp'), 'cover');
  assert.equal(photoFit('assets/photo_of_mine.jpg'), 'cover', 'not registered yet = a whole photo');
  for (const name of ['noodle_boat', 'shop', 'cup']) assert.equal(photoFit(`assets/${name}.webp`), 'contain', name);
});

test('a word with a tone mark stacked on an upper vowel gets extra room below the label above it', () => {
  // Measured in the real font: a tone mark on top of a vowel rises 0.181 of the font size above the line
  for (const word of ['คิดเรื่อง', 'ปั้นดิน', 'น้ำตก', 'กี่บาท']) {
    const s = scene(word);
    assert.ok(topGapOf(s) >= heroSizeOf(s) * 0.181, `${word} ${topGapOf(s)}`);
  }
  for (const word of ['เลือกภาพ', 'ร้านเด็ด', 'เรนเดอร์', 'Bangkok']) assert.ok(topGapOf(scene(word)) <= 12, word);
  assert.equal(topGapOf(scene('คิดเรื่อง', { subtitleTopGap: 3 })), 3, 'a gap that was set by hand is used');
  // The newspaper headline follows the same rule. Only its first line counts
  assert.equal(stacked('เรื่องนี้\nต้องรู้'), true);
  assert.equal(stacked('ชามละ 45\nเรื่องนี้'), false);
  assert.equal(stacked(undefined), false);
});

test('a long label shrinks to stay clear of the app\'s buttons, and a short one keeps the normal size', () => {
  const right = 1080 - THEME.safe.right;
  const label = (subtitleBottom, more) => scene('', { subtitleBottom, ...more });
  assert.equal(labelSizeOf(label('อาหารไทยในกรุงเทพฯ')), 78);
  for (const text of ['15 g coffee, medium grind', 'ก๋วยเตี๋ยวเรือสูตรคุณยายอร่อยมาก']) {
    const size = labelSizeOf(label(text));
    assert.ok(size < 78 && size >= 56, `${text} ${size}`);
    assert.ok(540 + stripWidth(text, size) / 2 <= right, `${text} ${size}`);
  }
  assert.equal(labelSizeOf(label('15 g coffee, medium grind', { subtitleBottomSize: 90 })), 90, 'a size that was set by hand is used');
  assert.equal(topSizeOf(scene('', { subtitleTop: 'ขั้นที่ 1' })), 66);
  const size = topSizeOf(scene('', { subtitleTop: 'What nobody tells you about it' }));
  assert.ok(size < 66 && size >= 46, String(size));
});

test('on the newspaper page longer text makes the picture smaller, so the text never runs off the paper', () => {
  const page = (headline, meta, more = {}) => ({ kicker: 'ฉบับทำเอง', headline, photoCaption: 'ภาพประกอบ', columns: Array.from({ length: 4 }, () => ({ heading: '1 Weigh', meta, ...more })) });
  const normal = photoRoomOf(page('4 ร้านดัง\nต้องไปลอง!', 'ไข่ฟูปู'));
  assert.ok(normal > 36 && normal < 38, String(normal));
  assert.ok(photoRoomOf(page('สามขั้น\nได้คลิป', 'ไข่ฟูปู')) < normal - 2, 'stacked tone marks take more room');
  const wrapped = photoRoomOf(page('Four steps\nto a good cup', '15 g coffee, 240 g water'));
  assert.ok(wrapped > 20 && wrapped < normal - 10, String(wrapped));
  assert.ok(photoRoomOf(page('4 ร้านดัง\nต้องไปลอง!', 'ไข่ฟูปู', { body: 'เปิดทุกวัน\nหยุดวันพุธ' })) < normal - 15);
});

test('when the big word is split into letters, vowels above and below the line and tone marks stay with their consonant', () => {
  assert.deepEqual(splitClusters('เรื่อง'), ['เ', 'รื่', 'อ', 'ง']);
  assert.deepEqual(splitClusters('คู่กุ้ง'), ['คู่', 'กุ้', 'ง']);
  for (const word of ['น้ำพริกกุ้งเสียบ', 'ผู้ใหญ่บ้าน', 'เปิดวาร์ป'])
    for (const part of splitClusters(word)) assert.doesNotMatch(part, /^[ัิ-ฺ็-๎]/, `${word}: ${part}`);
});

test('แ and ำ are typed as one character: typed as two they look the same, but in a big word that moves letter by letter they come apart', async () => {
  const board = await loadTs('src/data/storyboard.ts');
  const wrong = allTexts(board).flatMap(([where, texts]) => texts.filter(splitVowels).map((text) => `${where}: "${text}"`));
  assert.deepEqual(wrong, [], 'Thai vowel typed as two characters. Type แ as one letter, not เ twice, and ำ as one letter, not ํ and า');
  // เ twice, ํ and า, and the forms with a tone mark in between, in both orders
  for (const text of ['\u0E40\u0E40\u0E15\u0E48\u0E07', '\u0E17\u0E4D\u0E32', '\u0E19\u0E4D\u0E49\u0E32', '\u0E19\u0E49\u0E4D\u0E32']) assert.ok(splitVowels(text), text);
  for (const text of ['แต่ง', 'ทำ', 'น้ำ', 'เเ'.slice(1) + 'ก้าอี้', 'ข้าว', 'Coffee']) assert.ok(!splitVowels(text), text);
});
