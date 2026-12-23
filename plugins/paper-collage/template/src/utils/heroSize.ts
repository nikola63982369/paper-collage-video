import WIDTHS from '../config/display_widths.json';
import { THEME } from '../config/theme';
import type { FontRole, SceneConfig } from '../types';
import { pieceOf } from './pieceOf';

/** ชั้นของคำใหญ่ขยับตามกล้อง 85% (ต้องเท่ากับ DEPTH.word ใน DepthScene.tsx) */
export const WORD_DEPTH = 0.85;
const TALLEST = 440; // คำสั้น ๆ ไม่โตจนกินที่ของภาพ
const EDGE = 24; // ห่างขอบซ้ายของจออย่างน้อยเท่านี้

const widthOf = (line: string): number =>
  [...line].reduce((sum, letter) => sum + ((WIDTHS as Record<string, number>)[letter] ?? 0.7), 0);

/** ฟอนต์อื่นกว้างกว่าฟอนต์คำใหญ่ราวเท่านี้ (วัดจากข้อความไทยและอังกฤษ แล้วปัดขึ้น) */
const WIDER: Record<FontRole, number> = { display: 1, serifItalic: 1.2, ui: 1.22 };
/** ความกว้างของบรรทัดที่ยาวที่สุด เป็นเท่าของขนาดตัวอักษร */
export const emOf = (text: string, font: FontRole = 'display'): number =>
  Math.max(...text.split('\n').map(widthOf)) * WIDER[font];

/** สีคำใหญ่: ใช้ค่าที่ตั้งไว้ หรือสีที่อ่านออกบนฉากหลังนั้น (ปกติแดง) */
export const heroColorOf = (scene: SceneConfig): string =>
  scene.heroWordColor ?? pieceOf(scene.bgSrc)?.wordColor ?? THEME.colors.vermilion;

/** ขอบซ้ายและขวาของสิ่งที่วางกลางชั้นคำใหญ่ ณ จังหวะหนึ่งของกล้อง (px บนจอ 1080) */
const edgesOf = ({ camera }: SceneConfig, width: number, at: 'from' | 'to'): [number, number] => {
  const zoom = 1 + ((at === 'to' ? camera.scaleTo : camera.scaleFrom) - 1) * WORD_DEPTH;
  const pan = ((at === 'to' ? camera.panXTo : camera.panXFrom) ?? 0) * WORD_DEPTH;
  const middle = 540 + (THEME.safe.left - THEME.safe.right) / 2 * zoom + pan;
  return [middle - (width * zoom) / 2, middle + (width * zoom) / 2];
};

export const heroEdges = (scene: SceneConfig, size: number, at: 'from' | 'to'): [number, number] =>
  edgesOf(scene, emOf(scene.heroWord ?? '') * size, at);

/** คำใหญ่ต้องอ่านได้เต็มคำและไม่ลอดใต้ปุ่มของแอป ตลอดการซูมของกล้อง */
export const heroFits = (scene: SceneConfig, size: number): boolean =>
  (['from', 'to'] as const).every((at) => {
    if (scene.isFlashBeat && at === 'from') return true; // ฉากแฟลชเริ่มใกล้แล้วถอยออก นับตอนนิ่ง
    const [left, right] = heroEdges(scene, size, at);
    return left >= EDGE && right <= 1080 - THEME.safe.right + 6;
  });

/** ขนาดคำใหญ่: ใช้ค่าที่ตั้งไว้ หรือขยายให้ใหญ่ที่สุดเท่าที่ยังพ้นขอบ (สองบรรทัดเล็กลงให้เหลือที่วางภาพ) */
export const heroSizeOf = (scene: SceneConfig): number => {
  if (scene.heroWordSize) return scene.heroWordSize;
  const lines = (scene.heroWord ?? '').split('\n').length;
  let size: number = lines > 1 ? 300 : TALLEST;
  while (size > 60 && !heroFits(scene, size)) size -= 2;
  return size;
};

/** ขอบซ้ายขวาของแถบกระดาษรวมกัน เป็นเท่าของขนาดตัวอักษร (ใช้วาดใน PaperText.tsx) */
export const STRIP_PAD = 0.84;
export const stripWidth = (text: string, size: number, font: FontRole = 'display'): number =>
  (emOf(text, font) + STRIP_PAD) * size;

/** แถบข้อความล่าง: ปกติ 78 ย่อเองเมื่อข้อความยาวจนปลายแถบเข้าใต้ปุ่มของแอป (เล็กสุด 56) */
export const labelSizeOf = (scene: SceneConfig): number => {
  if (scene.subtitleBottomSize) return scene.subtitleBottomSize;
  let size = 78;
  while (size > 56 && 540 + stripWidth(scene.subtitleBottom ?? '', size) / 2 > 1080 - THEME.safe.right) size -= 1;
  return size;
};

/** แถบข้อความบน: เหมือนกัน แต่ขยับตามกล้องไปพร้อมคำใหญ่ (ปกติ 66 เล็กสุด 46) */
export const topSizeOf = (scene: SceneConfig): number => {
  if (scene.subtitleTopSize) return scene.subtitleTopSize;
  const fits = (size: number) =>
    (['from', 'to'] as const).every((at) => {
      const [left, right] = edgesOf(scene, stripWidth(scene.subtitleTop ?? '', size, 'serifItalic'), at);
      return left >= EDGE && right <= 1080 - THEME.safe.right + 6;
    });
  let size = 66;
  while (size > 46 && !fits(size)) size -= 1;
  return size;
};

/** สระบนที่มีวรรณยุกต์ซ้อน (รื่ ปั้ กี่) หรือวรรณยุกต์เหนือสระอำ (น้ำ) สูงเกินกรอบบรรทัด */
const STACKED = /[\u0E31\u0E34-\u0E37\u0E47\u0E4D][\u0E48-\u0E4C]|[\u0E48-\u0E4B]\u0E33/;
/** บรรทัดแรกของข้อความมีวรรณยุกต์ซ้อน ต้องเผื่อที่ด้านบน */
export const stacked = (text = ''): boolean => STACKED.test(text.split('\n')[0]);

/** ระยะจากป้ายด้านบนถึงคำใหญ่ (px) เว้นเพิ่มให้เองเมื่อบรรทัดแรกมีวรรณยุกต์ซ้อน */
export const topGapOf = (scene: SceneConfig): number => {
  if (scene.subtitleTopGap !== undefined) return scene.subtitleTopGap;
  return 8 + (stacked(scene.heroWord) ? Math.ceil(heroSizeOf(scene) * 0.185) : 0);
};
