// Finds the numbers in everything a viewer sees or hears, and compares them with facts.json (used in tests/facts.test.mjs)
const UNIT = 'บาท|%|°|เปอร์เซ็นต์|ปี|เดือน|วัน|ชั่วโมง|ชม|โมง|ทุ่ม|นาที|วินาที|คน|ล้าน|แสน|หมื่น|พัน|ร้อย|ครั้ง|เท่า|เมตร|กม|ซม|มม|นิ้ว|กิโล|กก|กรัม|ลิตร|ออนซ์|ช้อน|องศา|ดาว|สาขา|แคล|ถ้วย|แก้ว|ชาม|จาน|ชิ้น|ฟอง|กล่อง|ถุง|ห่อ|ขวด|ซอง|แพ็ก|คู่|รส|แถม|เหรียญ'
  + '|(?:percent|stars?|reviews?|followers?|views?|seconds?|secs?|minutes?|mins?|hours?|hrs?|days?|weeks?|months?|years?|am|pm|people|times|x|k|hundred|thousand|million|billion'
  + '|cups?|tbsp|tsp|tablespoons?|teaspoons?|km|cm|mm|miles?|inch(?:es)?|feet|ft|kg|g|grams?|oz|ounces?|lbs?|pounds?|ml|l|lit(?:er|re)s?|degrees?|dollars?|baht)(?![a-z])';
const NUMBER = new RegExp(`(?<![\\p{Script=Latin}\\d.])([$€£¥฿]\\s*)?(\\d[\\d,]*(?:\\.\\d+)?)(\\s*(?:${UNIT}))?`, 'giu');

/** Numbers that look like facts: two digits or more, a decimal point, a unit after the number or a currency sign in front (single-digit step numbers and digits inside a word such as MP4 don't count) */
export const numbersIn = (text) => {
  const plain = String(text).replace(/[๐-๙]/g, (d) => String(d.charCodeAt(0) - 0x0e50));
  return [...plain.matchAll(NUMBER)]
    .filter(({ index, 1: money, 2: n, 3: unit }) => money || unit || n.replace(/\D/g, '').length >= 2 || /แถม\s*$/.test(plain.slice(0, index)))
    .map(([, , n]) => n.replaceAll(',', ''));
};

/** All the text in a scene, without file names, colors and ids */
const TEXT_KEYS = new Set(['voiceover', 'heroWord', 'subtitleTop', 'subtitleBottom', 'text', 'kicker', 'headline', 'photoCaption', 'heading', 'meta', 'body']);
export const textsOf = (scene) => {
  const found = [];
  JSON.stringify(scene, (key, value) => {
    if (TEXT_KEYS.has(key) && typeof value === 'string') found.push(value.replaceAll('\n', ' '));
    return value;
  });
  return found;
};

/** Everything in the clip that a viewer sees or hears, and where it is: [place, texts[]] */
export const allTexts = ({ TITLE, SCENES, WRAPPER_CONFIG = {} }) => [
  ['clip title', [TITLE]],
  ...SCENES.map((s) => [s.id, textsOf(s)]),
  ['BEFORE / AFTER frame', Object.entries(WRAPPER_CONFIG).filter(([key]) => !/Src$|^mode$/.test(key)).flatMap(([key, text]) => (key === 'labels' ? Object.values(text) : text))],
];

/** แ typed as two เ, or ำ typed as ํ and า (also with a tone mark in between) */
export const splitVowels = (text) => /\u0E40\u0E40|\u0E4D[\u0E48-\u0E4B]?\u0E32/.test(text);

/** Numbers in the clip that have no source */
export const unbacked = (board, book) => {
  const known = new Set([...(book.notFacts ?? []).map(String), ...book.facts.flatMap((f) => allNumbers(f.claim))]);
  return allTexts(board).flatMap(([where, texts]) =>
    texts.flatMap((text) => numbersIn(text).filter((n) => !known.has(n)).map((n) => `${n} (${where}: "${text}")`)));
};

const allNumbers = (text) =>
  String(text).replace(/[๐-๙]/g, (d) => String(d.charCodeAt(0) - 0x0e50)).match(/\d[\d,]*(?:\.\d+)?/g)?.map((n) => n.replaceAll(',', '')) ?? [];
