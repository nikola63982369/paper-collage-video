// Anton / Instrument Serif ที่คลิปแนวนี้นิยมใช้ไม่มีตัวอักษรไทย จึงใช้ฟอนต์ไทยที่ให้น้ำหนักแบบเดียวกัน:
// Noto Sans Thai แบบบีบแคบ (62.5%) หนา 900 กับ Trirong ตัวเอียง ทั้งสองแบบมีตัวอังกฤษและตัวเลขครบ
// ไฟล์ฟอนต์อยู่ใน public/fonts เรนเดอร์ได้โดยไม่ต้องต่ออินเทอร์เน็ต
export const THEME = {
  colors: {
    vermilion: '#D93829',
    parchment: '#F2E8D5',
    parchmentDark: '#D9C7A7',
    slateBlue: '#5C7A99',
    pineGreen: '#1F3B2C',
    charcoal: '#1A1A1D', // พื้นหลังสุดของคลิป (scripts/check_video.mjs ใช้หาเฟรมที่วาดไม่เสร็จ)
    desk: '#0E1116', // พื้นหลังสุดของแบบมีกรอบ BEFORE / AFTER (ใช้หาเฟรมที่วาดไม่เสร็จเช่นกัน)
    tornWhite: '#FAF6EE',
    goldBadge: '#F4C430',
    checkGreen: '#22C55E',
    cursorBlue: '#3B82F6',
    cursorOrange: '#F97316',
  },
  fonts: {
    display: { fontFamily: '"Collage Sans"', fontStretch: '62.5%', fontWeight: 900 },
    serifItalic: { fontFamily: '"Collage Serif"', fontStyle: 'italic', fontWeight: 600 },
    ui: { fontFamily: '"Collage Sans"', fontStretch: '100%', fontWeight: 600 },
  },
  timing: {
    fps: 24,
    posterizeFps: 12,
    defaultTransitionFrames: 7,
    beatFrames: 15, // เพลง 96 BPM ที่ 24fps ถ้าเปลี่ยนเพลง: 24 × 60 ÷ BPM
  },
  springs: {
    SNAP_POP: { damping: 12, stiffness: 220, mass: 0.7 },
    TEXT_RISE: { damping: 16, stiffness: 170, mass: 0.9 },
    UI_SLIDE: { damping: 20, stiffness: 145, mass: 0.8 },
  },
  /** พื้นที่ที่ปุ่มและแคปชันของ TikTok / Reels / Shorts ทับ ข้อความสำคัญต้องอยู่ในกรอบนี้ */
  safe: { top: 240, bottom: 420, right: 118, left: 50 },
} as const;
