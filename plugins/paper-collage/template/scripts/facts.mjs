// หาตัวเลขในข้อความที่คนดูเห็นหรือได้ยิน แล้วเทียบกับ facts.json (ใช้ใน tests/facts.test.mjs)
const UNIT = 'บาท|%|°|เปอร์เซ็นต์|ปี|เดือน|วัน|ชั่วโมง|ชม|โมง|ทุ่ม|นาที|วินาที|คน|ล้าน|แสน|หมื่น|พัน|ร้อย|ครั้ง|เท่า|เมตร|กม|ซม|มม|นิ้ว|กิโล|กก|กรัม|ลิตร|ออนซ์|ช้อน|องศา|ดาว|สาขา|แคล|ถ้วย|แก้ว|ชาม|จาน|ชิ้น|ฟอง|กล่อง|ถุง|ห่อ|ขวด|ซอง|แพ็ก|คู่|รส|แถม|เหรียญ'
  + '|(?:percent|stars?|reviews?|followers?|views?|seconds?|secs?|minutes?|mins?|hours?|hrs?|days?|weeks?|months?|years?|am|pm|people|times|x|k|hundred|thousand|million|billion'
  + '|cups?|tbsp|tsp|tablespoons?|teaspoons?|km|cm|mm|miles?|inch(?:es)?|feet|ft|kg|g|grams?|oz|ounces?|lbs?|pounds?|ml|l|lit(?:er|re)s?|degrees?|dollars?|baht)(?![a-z])';
const NUMBER = new RegExp(`(?<![\\p{Script=Latin}\\d.])([$€£¥฿]\\s*)?(\\d[\\d,]*(?:\\.\\d+)?)(\\s*(?:${UNIT}))?`, 'giu');

/** ตัวเลขที่ดูเป็นข้อเท็จจริง: สองหลักขึ้นไป มีจุดทศนิยม มีหน่วยต่อท้าย หรือมีสัญลักษณ์เงินนำหน้า (เลขลำดับหลักเดียวและเลขในคำอย่าง MP4 ไม่นับ) */
export const numbersIn = (text) => {
  const plain = String(text).replace(/[๐-๙]/g, (d) => String(d.charCodeAt(0) - 0x0e50));
  return [...plain.matchAll(NUMBER)]
    .filter(({ index, 1: money, 2: n, 3: unit }) => money || unit || n.replace(/\D/g, '').length >= 2 || /แถม\s*$/.test(plain.slice(0, index)))
    .map(([, , n]) => n.replaceAll(',', ''));
};

/** ข้อความทุกชิ้นของฉาก ไม่รวมชื่อไฟล์ สี และรหัส */
const TEXT_KEYS = new Set(['voiceover', 'heroWord', 'subtitleTop', 'subtitleBottom', 'text', 'kicker', 'headline', 'photoCaption', 'heading', 'meta', 'body']);
export const textsOf = (scene) => {
  const found = [];
  JSON.stringify(scene, (key, value) => {
    if (TEXT_KEYS.has(key) && typeof value === 'string') found.push(value.replaceAll('\n', ' '));
    return value;
  });
  return found;
};

/** ข้อความทั้งคลิปที่คนดูเห็นหรือได้ยิน พร้อมบอกว่าอยู่ตรงไหน: [ที่อยู่, ข้อความ[]] */
export const allTexts = ({ TITLE, SCENES, WRAPPER_CONFIG = {} }) => [
  ['ชื่อคลิป', [TITLE]],
  ...SCENES.map((s) => [s.id, textsOf(s)]),
  ['กรอบ BEFORE / AFTER', Object.entries(WRAPPER_CONFIG).filter(([key]) => !/Src$|^mode$/.test(key)).flatMap(([, text]) => text)],
];

/** สระแอพิมพ์เป็น เ สองตัว หรือสระอำพิมพ์เป็น ํ กับ า (มีวรรณยุกต์คั่นก็นับ) */
export const splitVowels = (text) => /\u0E40\u0E40|\u0E4D[\u0E48-\u0E4B]?\u0E32/.test(text);

/** ตัวเลขในคลิปที่ไม่มีที่มา */
export const unbacked = (board, book) => {
  const known = new Set([...(book.notFacts ?? []).map(String), ...book.facts.flatMap((f) => allNumbers(f.claim))]);
  return allTexts(board).flatMap(([where, texts]) =>
    texts.flatMap((text) => numbersIn(text).filter((n) => !known.has(n)).map((n) => `${n} (${where}: "${text}")`)));
};

const allNumbers = (text) =>
  String(text).replace(/[๐-๙]/g, (d) => String(d.charCodeAt(0) - 0x0e50)).match(/\d[\d,]*(?:\.\d+)?/g)?.map((n) => n.replaceAll(',', '')) ?? [];
