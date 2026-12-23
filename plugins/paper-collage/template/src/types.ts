export type WrapperMode = 'NONE' | 'AI_WORKSPACE';

export type TransitionType =
  | 'WHIP_PAN_LEFT'
  | 'WHIP_PAN_RIGHT'
  | 'WHIP_PAN_UP'
  | 'WHIP_PAN_DOWN'
  | 'ZOOM_PUSH'
  | 'BOTANICAL_WIPE'
  | 'SMASH_CUT';

export type EntryAnimation =
  | 'SNAP_POP'
  | 'SLIDE_UP'
  | 'SLIDE_LEFT' // เข้าจากขวาไปซ้าย
  | 'SLIDE_RIGHT' // เข้าจากซ้ายไปขวา
  | 'DROP_DOWN'
  | 'STAMP' // ตกลงมาประทับ (ป้ายเลข ป้ายราคา)
  | 'FADE'
  | 'NONE';

/** ชั้นความลึกของ prop: back = หลังคำใหญ่, mid = หน้าคำใหญ่แต่หลังวัตถุหลัก, front = หน้าสุด */
export type PropLayer = 'back' | 'mid' | 'front';

export type FontRole = 'display' | 'serifItalic' | 'ui';

/** กรอบของชิ้น: print = ภาพพิมพ์ขอบขาวแบบโพลารอยด์ ใช้กับภาพถ่ายทั่วไปได้เลยโดยไม่ต้องตัดพื้นหลัง */
export type PieceFrame = 'print';

/** ข้อความที่วางบนชิ้นกระดาษ (ป้ายราคา ป้ายเลข) เป็นตัวหนังสือจริงเสมอ ไม่ฝังในภาพ */
export interface PieceText {
  text: string;
  xPercent: number; // เทียบกับกรอบของชิ้นนั้น
  yPercent: number;
  size: number; // % ของความกว้างชิ้น จึงย่อขยายตามชิ้นเสมอ
  color?: string;
  font?: FontRole;
  weight?: number;
  rotateDeg?: number;
}

export interface PropConfig {
  id: string;
  src: string; // path ภายใน public/ เช่น "assets/lime.webp"
  xPercent: number; // จุดกึ่งกลางของชิ้น เทียบกับจอ
  yPercent: number;
  widthPercent: number;
  rotateDeg?: number;
  floatAmp?: number;
  floatSpeed?: number;
  /** ใช้กับ .png ดิบเท่านั้น (.webp อบขอบกับเงามาแล้ว): true = ขอบกระดาษฉีก, false = เงาอย่างเดียว */
  tornBorder?: boolean;
  frame?: PieceFrame;
  delayFrames?: number;
  layer?: PropLayer; // ค่าเริ่มต้น front
  depth?: number; // ตัวคูณ parallax (ค่าเริ่มต้นตามชั้น)
  entry?: EntryAnimation; // ค่าเริ่มต้น SNAP_POP
  driftX?: number; // ระยะเลื่อนตลอดฉาก (px)
  driftY?: number;
  jitterIntensity?: number;
  flipX?: boolean;
  sound?: boolean; // มีเสียงป๊อปตอนเข้าฉาก (STAMP มีเสียงเสมอ)
  texts?: PieceText[];
}

export interface SfxCue {
  src: string; // เช่น "sfx/paper_pop.wav"
  atFrame: number; // นับจากต้นฉาก
  volume?: number;
}

/** แถบข้อความกระดาษ (เช่น ป้าย "ภาพประกอบ") */
export interface StickerText {
  id: string;
  text: string;
  xPercent: number;
  yPercent: number;
  size: number; // px ในจอ 1080x1920
  tone?: 'cream' | 'vermilion' | 'dark';
  font?: FontRole;
  rotateDeg?: number;
  delayFrames?: number;
}

/** หน้าหนังสือพิมพ์ของฉากมองจากด้านบน ตัวหนังสือทั้งหมดเป็น DOM */
export interface NewspaperConfig {
  sheetSrc: string;
  kicker: string;
  headline: string;
  photoSrc: string;
  photoCaption: string;
  columns: { heading: string; meta: string; body?: string }[]; // ใส่ body เมื่อฉากยาวพอให้อ่านทันเท่านั้น
  xPercent: number;
  yPercent: number;
  widthPercent: number;
  rotateDeg: number;
  delayFrames?: number; // เฟรมที่แผ่นหนังสือพิมพ์เด้งขึ้นมา (ค่าเริ่มต้น 0)
}

export interface SceneConfig {
  id: string;
  /** ความยาวเป็นจังหวะเพลง (1 จังหวะ = 15 เฟรม = 0.625 วินาที) รอยตัดตกตรงจังหวะให้เอง ใส่ beats หรือ durationSec อย่างใดอย่างหนึ่ง */
  beats?: number;
  durationSec?: number;
  isFlashBeat?: boolean; // ฉากสั้นมาก 1 จังหวะ ใช้กระแทกคำเดียว
  isFlatLay?: boolean; // ฉากมองจากด้านบน (หนังสือพิมพ์ / โต๊ะ)
  voiceover: string; // บทพากย์แนะนำ (คลิปยังไม่มีเสียงพากย์จนกว่าจะใส่ AUDIO.voiceSrc)

  // ข้อความ
  heroWord?: string; // คำใหญ่ซ่อนหลัง fgSrc (1–2 คำ)
  heroWordColor?: string; // ถ้าไม่ใส่ ใช้สีที่อ่านออกบนฉากหลังนั้น (ปกติแดง พื้นแดงหรือส้มเป็นขาว พื้นกลางคืนเป็นเหลือง)
  heroWordSize?: number; // px ถ้าไม่ใส่ ระบบขยายให้เต็มความกว้างที่ปลอดภัยเอง
  heroWordDelay?: number; // เฟรมที่เริ่มโผล่ (ติดลบ = เห็นตั้งแต่เฟรมแรก)
  heroWordYPercent?: number; // ระยะจากขอบบน คิดเป็น % ของความกว้างจอ (1% = 10.8px)
  subtitleTop?: string; // ข้อความเล็กบนแถบกระดาษเหนือ heroWord
  subtitleTopSize?: number; // px ถ้าไม่ใส่ ใช้ 66 และย่อให้เองเมื่อข้อความยาว
  subtitleTopGap?: number; // ระยะห่างจากคำใหญ่ (px) ถ้าไม่ใส่ ระบบเว้นให้พอดีกับวรรณยุกต์ซ้อนเอง
  subtitleBottom?: string; // ข้อความรองด้านล่าง (อยู่หน้าสุด)
  subtitleBottomPx?: number; // ระยะจากขอบล่าง
  subtitleBottomSize?: number; // px ถ้าไม่ใส่ ใช้ 78 และย่อให้เองเมื่อข้อความยาว
  subtitleBottomDelay?: number;

  // กล้อง
  camera: {
    scaleFrom: number;
    scaleTo: number;
    panXFrom?: number;
    panXTo?: number;
    panYFrom?: number;
    panYTo?: number;
    rotateFrom?: number;
    rotateTo?: number;
  };

  // เลเยอร์
  bgSrc: string;
  midgroundSrc?: string; // เมฆ / แนวเมือง / ชั้นกลาง
  midgroundDriftX?: number;
  midgroundYPercent?: number; // ระยะจากขอบบน คิดเป็น % ของความกว้างจอ
  midgroundWidthPercent?: number;

  fgSrc?: string; // วัตถุหลัก
  fgScale?: number;
  fgXPercent?: number;
  fgBottomPercent?: number;
  fgRotateDeg?: number; // หมุนรอบขอบล่าง (ส่วน rotateDeg ของ props หมุนรอบกึ่งกลางชิ้น)
  fgEntry?: EntryAnimation;
  fgTornBorder?: boolean;
  fgFrame?: PieceFrame;
  fgJitterIntensity?: number;
  fgDelay?: number;
  fgTexts?: PieceText[];

  props?: PropConfig[];
  stickers?: StickerText[];
  newspaper?: NewspaperConfig;

  // ทรานซิชันขาออก
  transitionOut: TransitionType;
  transitionFrames?: number; // 6–10 เฟรม ค่าเริ่มต้น 7 (SMASH_CUT = 0)
  wipePropSrc?: string; // แถบดอกไม้สำหรับ BOTANICAL_WIPE

  // เสียงเอฟเฟกต์: ปกติสร้างจากเหตุการณ์ในฉากให้เอง (utils/sound.ts) ใส่เพิ่มเองได้ที่นี่
  sfx?: SfxCue[];
}

export interface AudioConfig {
  bedSrc?: string; // เสียงฟิล์มเก่าคลอทั้งคลิป
  bedVolume: number;
  voiceSrc?: string; // ใส่ไฟล์เสียงพากย์แล้วเพลงจะลดเหลือ -18dB ให้เอง
  voiceVolume?: number; // 0–1 ปกติ 1 (npm test บอกค่าที่ใช้ได้ถ้าเสียงแตก)
  musicSrc?: string; // วนซ้ำให้เองเมื่อคลิปยาวกว่าเพลง
  musicVolume: number;
  musicCredit?: string; // ชื่อเพลงและเจ้าของ ใส่เมื่อใช้เพลงอื่นที่ไม่ได้มากับชุดนี้ จะไปอยู่ใน CREDITS.md
  muteOnFlash?: boolean; // เพลงหยุดกึกในฉาก isFlashBeat
}

export interface WrapperConfig {
  mode: WrapperMode;
  backdropSrc: string;
  beforeSketchSrc?: string;
  commentUser: string;
  commentText: string;
  replyText: string;
  promptText: string;
  checklist: string[];
  badgeText?: string;
}

// ---------------------------------------------------------------- ที่มาของภาพ

/** bg = ฉากหลังเต็มจอ, fg = ตัวเอก / ชั้นกลาง, prop = ชิ้นประกอบ, wipe = แถบดอกไม้ปาดฉาก, photo = ภาพในกรอบ */
export type PieceKind = 'bg' | 'fg' | 'prop' | 'wipe' | 'photo';

export interface Piece {
  kind: PieceKind;
  /** บรรยายเฉพาะตัววัตถุเป็นภาษาอังกฤษ ไม่มีตัวหนังสือในภาพ ระบบต่อท้ายด้วย STYLE_TOKENS ให้เอง */
  prompt: string;
  /** ชื่อภาพต้นทางใน src/data/credits.ts ถ้าไม่มี = วาดด้วยโค้ด */
  from?: string[];
  /** ภาพนี้ไม่ใช่ของจริงที่คลิปพูดถึง: เขียนว่าจริง ๆ คือภาพอะไร ฉากที่ใช้ต้องมีป้าย "ภาพประกอบ" (มีการทดสอบตรวจให้) */
  standIn?: string;
  /** แถบพื้นกว้างเต็มจอ (ดิน ผ้าปูโต๊ะ เนินเขา): ส่วนที่ทึบเต็มความกว้างเริ่มและจบตรงไหนของความสูงภาพ (0–1) ใส่แล้วมีการทดสอบกันขอบล่างลอยกลางจอ */
  solid?: [number, number];
  /** ชิ้นกระดาษเปล่า: ที่ว่างสำหรับข้อความ [กลางแนวนอน, กลางแนวตั้ง, กว้าง, สูง] เป็น % ของชิ้น ใส่แล้วมีการทดสอบกันข้อความล้น */
  room?: [number, number, number, number];
  /** ฉากหลัง: สีคำใหญ่ที่อ่านออกบนพื้นนี้ (ไม่ใส่ = แดง) */
  wordColor?: string;
}

/**
 * CC BY = ต้องให้เครดิต, CC0 / PDM = สาธารณสมบัติ, OWN = ภาพของเราเอง,
 * PERMISSION = เจ้าของอนุญาตแล้ว, AI = เจนด้วย AI
 * สัญญาที่มี SA, NC หรือ ND ใช้ในคลิปแบบนี้ไม่ได้ (ห้ามดัดแปลง ห้ามใช้ทำการค้า หรือบังคับให้คลิปใช้สัญญาเดียวกัน)
 */
export type License = `CC BY ${'1.0' | '2.0' | '2.5' | '3.0' | '4.0'}` | 'CC0' | 'PDM' | 'OWN' | 'PERMISSION' | 'AI';

export interface Credit {
  title: string;
  author: string;
  license: License;
  page?: string; // หน้าเว็บของภาพ จำเป็นสำหรับ CC BY, CC0 และ PDM
  website?: string; // เจ้าของภาพขอให้ใส่เว็บไซต์คู่กับชื่อ
}
