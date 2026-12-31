import type { AudioConfig, FilmConfig, SceneConfig, WrapperConfig } from '../types';
import { withSfx } from '../utils/sound';
import { computeTimeline } from '../utils/timeline';

/**
 * The storyboard of the clip. Text, pictures, positions and timing are all edited here, in this one file
 *
 * Timing    beats: 4 = 4 beats of the music (2.5 seconds). A normal scene uses 4, or 5–6 when there's more to read, a flash scene 1
 * Position  xPercent / yPercent is the center of the piece on the screen (0,0 = top left)
 * Layer     back = behind the big word, mid = between the word and the subject, front = in front of everything (default)
 * Pictures  the names you can use are in src/data/drawn.ts. Add your own pictures in src/data/pieces.ts
 */
export const TITLE = 'ทำคลิปกระดาษเองได้ใน 3 ขั้น';

/** Settings for the whole clip. look: 'paper' or 'anime' (references/layers.md in the guide shows both) */
export const FILM: FilmConfig = { look: 'paper' };

const BOARD: SceneConfig[] = [
  // ------------------------------------------------------------------ 1. Opening: the topic is on screen from the first frame
  {
    id: 's01_hook',
    voiceover: 'คลิปกระดาษแบบนี้ ทำเองได้ใน 3 ขั้น',
    beats: 4,
    subtitleTop: 'ใคร ๆ ก็ทำได้',
    heroWord: 'คลิปกระดาษ',
    heroWordYPercent: 26,
    heroWordDelay: -14, // starts 14 frames early, so the whole word is there from the first frame, which is also the cover
    subtitleBottom: 'ทำเองใน 3 ขั้น',
    subtitleBottomDelay: 14,
    camera: { scaleFrom: 1.0, scaleTo: 1.07, panXFrom: 14, panXTo: -14, panYFrom: 6, panYTo: -10 },
    bgSrc: 'assets/bg_morning.webp',
    midgroundSrc: 'assets/hills_blue.webp',
    midgroundYPercent: 98,
    midgroundWidthPercent: 150,
    midgroundDriftX: -14,
    fgSrc: 'assets/balloon.webp',
    fgScale: 0.54,
    fgXPercent: 47,
    fgBottomPercent: 25.6,
    fgEntry: 'SLIDE_UP',
    fgDelay: -6,
    props: [
      { id: 'cloud1', src: 'assets/cloud_a.webp', xPercent: 8, yPercent: 24, widthPercent: 62, layer: 'back', depth: 0.45, entry: 'NONE', driftX: 26, jitterIntensity: 0.3 },
      { id: 'cloud2', src: 'assets/cloud_b.webp', xPercent: 90, yPercent: 38, widthPercent: 66, layer: 'back', depth: 0.5, entry: 'NONE', driftX: -30, jitterIntensity: 0.3 },
      { id: 'birds', src: 'assets/birds.webp', xPercent: 80, yPercent: 46, widthPercent: 24, layer: 'mid', depth: 0.7, entry: 'NONE', driftX: 60, driftY: -26 },
      { id: 'hills', src: 'assets/hills_green.webp', xPercent: 50, yPercent: 86.6, widthPercent: 150, layer: 'mid', depth: 0.92, entry: 'NONE', jitterIntensity: 0.2 },
      { id: 'plane', src: 'assets/paper_plane.webp', xPercent: 17, yPercent: 57, widthPercent: 30, entry: 'SLIDE_RIGHT', delayFrames: 2, driftX: 60, driftY: -30, rotateDeg: 6 },
      { id: 'flower_l', src: 'assets/flower_red.webp', xPercent: 5, yPercent: 87, widthPercent: 46, rotateDeg: 14, delayFrames: 8 },
      { id: 'flower_r', src: 'assets/flower_blue.webp', xPercent: 97, yPercent: 89, widthPercent: 44, rotateDeg: -12, delayFrames: 10 },
    ],
    transitionOut: 'WHIP_PAN_LEFT',
  },

  // ------------------------------------------------------------------ 2. Step 1
  {
    id: 's02_story',
    voiceover: 'หนึ่ง คิดเรื่อง เปิดให้สะดุด เล่าทีละข้อ แล้วชวนคุย',
    beats: 4,
    subtitleTop: 'ขั้นที่ 1',
    heroWord: 'คิดเรื่อง',
    heroWordYPercent: 24,
    subtitleBottom: 'หนึ่งฉาก หนึ่งประเด็น',
    camera: { scaleFrom: 1.0, scaleTo: 1.06, panXFrom: 16, panXTo: -10 },
    bgSrc: 'assets/bg_rays.webp',
    fgSrc: 'assets/notebook.webp',
    fgScale: 0.88,
    fgXPercent: 48,
    fgBottomPercent: 28.5,
    fgRotateDeg: -3,
    fgEntry: 'SNAP_POP',
    fgDelay: 5,
    fgTexts: [
      { text: 'เปิดให้สะดุด', xPercent: 28, yPercent: 24, size: 5, font: 'serifItalic' },
      { text: 'เล่าทีละข้อ', xPercent: 28, yPercent: 41, size: 5, font: 'serifItalic' },
      { text: 'ชวนคุยต่อ', xPercent: 28, yPercent: 58, size: 5, font: 'serifItalic', color: '#A92318' },
    ],
    props: [
      { id: 'cloth', src: 'assets/cloth_blue.webp', xPercent: 50, yPercent: 84, widthPercent: 148, layer: 'mid', entry: 'NONE', jitterIntensity: 0.2 },
      { id: 'fern', src: 'assets/fern.webp', xPercent: 88, yPercent: 52, widthPercent: 40, layer: 'back', rotateDeg: 28, entry: 'SLIDE_LEFT', delayFrames: 0 },
      { id: 'badge', src: 'assets/badge.webp', xPercent: 14, yPercent: 16, widthPercent: 21, entry: 'STAMP', delayFrames: 9, rotateDeg: -8, texts: [{ text: '1', xPercent: 48, yPercent: 48, size: 46 }] },
      { id: 'pencil', src: 'assets/pencil.webp', xPercent: 70, yPercent: 63.5, widthPercent: 64, entry: 'SLIDE_LEFT', delayFrames: 9, rotateDeg: 32, sound: true },
      { id: 'cup', src: 'assets/cup.webp', xPercent: 17, yPercent: 74, widthPercent: 46, delayFrames: 11 },
      { id: 'near', src: 'assets/flower_red.webp', xPercent: 97, yPercent: 90, widthPercent: 44, rotateDeg: -18, delayFrames: 6 },
    ],
    transitionOut: 'BOTANICAL_WIPE',
    transitionFrames: 10,
  },

  // ------------------------------------------------------------------ 3. Step 2
  {
    id: 's03_pictures',
    voiceover: 'สอง เลือกภาพ ใช้รูปที่ถ่ายเอง หรือชิ้นกระดาษในคลัง',
    beats: 4,
    subtitleTop: 'ขั้นที่ 2',
    heroWord: 'เลือกภาพ',
    heroWordYPercent: 24,
    subtitleBottom: 'รูปที่ถ่ายเองก็ใช้ได้',
    camera: { scaleFrom: 1.06, scaleTo: 1.0, panXFrom: -12, panXTo: 12 },
    bgSrc: 'assets/bg_day.webp',
    midgroundSrc: 'assets/city_day.webp',
    midgroundYPercent: 80,
    midgroundWidthPercent: 140,
    midgroundDriftX: 16,
    fgSrc: 'assets/camera.webp',
    fgScale: 0.78,
    fgXPercent: 46,
    fgBottomPercent: 31,
    fgRotateDeg: 3,
    fgEntry: 'SNAP_POP',
    fgDelay: 5,
    props: [
      { id: 'cloud', src: 'assets/cloud_c.webp', xPercent: 88, yPercent: 14, widthPercent: 40, layer: 'back', depth: 0.5, entry: 'NONE', driftX: -30, jitterIntensity: 0.3 },
      { id: 'ground', src: 'assets/ground.webp', xPercent: 50, yPercent: 89, widthPercent: 176, layer: 'mid', entry: 'NONE', jitterIntensity: 0.2 },
      { id: 'badge', src: 'assets/badge.webp', xPercent: 14, yPercent: 16, widthPercent: 21, entry: 'STAMP', delayFrames: 7, rotateDeg: 7, texts: [{ text: '2', xPercent: 48, yPercent: 48, size: 46 }] },
      { id: 'print1', src: 'assets/newsphoto.webp', frame: 'print', xPercent: 17, yPercent: 46, widthPercent: 40, rotateDeg: -11, entry: 'SLIDE_RIGHT', delayFrames: 9, sound: true },
      { id: 'print2', src: 'assets/newsphoto.webp', frame: 'print', xPercent: 80, yPercent: 63, widthPercent: 38, rotateDeg: 9, entry: 'SLIDE_LEFT', delayFrames: 12, flipX: true, sound: true },
      { id: 'near_l', src: 'assets/leaf_big.webp', xPercent: 4, yPercent: 86, widthPercent: 42, rotateDeg: 24, delayFrames: 4 },
      { id: 'near_r', src: 'assets/flower_blue.webp', xPercent: 97, yPercent: 91, widthPercent: 42, rotateDeg: 10, delayFrames: 6 },
    ],
    transitionOut: 'SMASH_CUT',
  },

  // ------------------------------------------------------------------ 4. One-beat flash: the music stops dead
  {
    id: 's04_flash',
    voiceover: 'ฉับ!',
    beats: 1,
    isFlashBeat: true,
    heroWord: 'ฉับ!',
    heroWordYPercent: 25,
    heroWordDelay: 0,
    camera: { scaleFrom: 1.16, scaleTo: 1.0 },
    bgSrc: 'assets/bg_red.webp',
    fgSrc: 'assets/scissors.webp',
    fgScale: 0.6,
    fgXPercent: 45,
    fgBottomPercent: 6,
    fgRotateDeg: 10,
    fgEntry: 'SLIDE_UP',
    fgDelay: 0,
    transitionOut: 'SMASH_CUT',
  },

  // ------------------------------------------------------------------ 5. Step 3
  {
    id: 's05_render',
    voiceover: 'สาม กดเรนเดอร์ ได้ไฟล์วิดีโอพร้อมโพสต์',
    beats: 4,
    subtitleTop: 'ขั้นที่ 3',
    heroWord: 'เรนเดอร์',
    heroWordYPercent: 24,
    heroWordDelay: -2, // comes in on a hard cut, so nothing hides the wait: the word and the subject start at once
    subtitleBottom: 'ได้ไฟล์ MP4 พร้อมโพสต์',
    subtitleBottomSize: 70,
    camera: { scaleFrom: 1.0, scaleTo: 1.06, panYFrom: 10, panYTo: -8 },
    bgSrc: 'assets/bg_night.webp',
    midgroundSrc: 'assets/city_night.webp',
    midgroundYPercent: 100,
    midgroundWidthPercent: 190,
    midgroundDriftX: -18,
    fgSrc: 'assets/clapper.webp',
    fgScale: 0.76,
    fgXPercent: 47,
    fgBottomPercent: 28.5,
    fgRotateDeg: -2,
    fgEntry: 'SNAP_POP',
    fgDelay: -2,
    fgTexts: [{ text: 'ฉากแรกของคุณ', xPercent: 50, yPercent: 65, size: 8.6, color: '#FAF6EE' }],
    props: [
      { id: 'moon', src: 'assets/moon.webp', xPercent: 86, yPercent: 14, widthPercent: 30, layer: 'back', depth: 0.4, entry: 'NONE', jitterIntensity: 0.3 },
      { id: 'cloud', src: 'assets/cloud_night.webp', xPercent: 14, yPercent: 27, widthPercent: 56, layer: 'back', depth: 0.5, entry: 'NONE', driftX: 34, jitterIntensity: 0.3 },
      { id: 'lights', src: 'assets/lights.webp', xPercent: 50, yPercent: 4.6, widthPercent: 118, layer: 'mid', depth: 1.05, entry: 'DROP_DOWN', delayFrames: 0 },
      { id: 'badge', src: 'assets/badge.webp', xPercent: 14, yPercent: 16, widthPercent: 21, entry: 'STAMP', delayFrames: 9, rotateDeg: -6, texts: [{ text: '3', xPercent: 48, yPercent: 48, size: 46 }] },
      { id: 'star', src: 'assets/star.webp', xPercent: 90, yPercent: 47, widthPercent: 22, delayFrames: 13, rotateDeg: 12, sound: true },
      { id: 'near_l', src: 'assets/fern.webp', xPercent: 4, yPercent: 86, widthPercent: 40, rotateDeg: 22, delayFrames: 4 },
      { id: 'near_r', src: 'assets/flower_red.webp', xPercent: 97, yPercent: 89, widthPercent: 46, rotateDeg: -10, delayFrames: 6 },
    ],
    transitionOut: 'ZOOM_PUSH',
    transitionFrames: 8,
  },

  // ------------------------------------------------------------------ 6. Summary on a newspaper page, seen from above
  {
    id: 's06_news',
    voiceover: 'สรุปสั้น ๆ คิดเรื่อง เลือกภาพ แล้วกดเรนเดอร์',
    beats: 4,
    isFlatLay: true,
    camera: { scaleFrom: 1.0, scaleTo: 1.05, rotateFrom: -0.8, rotateTo: 0.8 },
    bgSrc: 'assets/bg_kraft.webp',
    newspaper: {
      sheetSrc: 'assets/newsprint.webp',
      kicker: 'ฉบับทำเอง · อ่านจบทำได้เลย',
      headline: 'สามขั้น\nได้คลิป',
      photoSrc: 'assets/newsphoto.webp',
      photoCaption: 'ภาพประกอบ: วาดด้วยโค้ดทั้งภาพ',
      columns: [
        { heading: '1 คิดเรื่อง', meta: 'ฉากละหนึ่งประเด็น' },
        { heading: '2 เลือกภาพ', meta: 'รูปเราหรือชิ้นในคลัง' },
        { heading: '3 เรนเดอร์', meta: 'ได้ไฟล์ MP4' },
        { heading: 'แล้วโพสต์', meta: 'อย่าลืมใส่เครดิตภาพ' },
      ],
      xPercent: 48,
      yPercent: 46,
      widthPercent: 90,
      rotateDeg: 1,
      delayFrames: 5,
    },
    props: [
      { id: 'note', src: 'assets/note.webp', xPercent: 90, yPercent: 8, widthPercent: 44, rotateDeg: 10, layer: 'back', depth: 1, delayFrames: 0 },
      { id: 'stamp', src: 'assets/stamp.webp', xPercent: 84, yPercent: 88, widthPercent: 34, rotateDeg: 9, entry: 'STAMP', delayFrames: 15 },
      { id: 'scissors', src: 'assets/scissors.webp', xPercent: 16, yPercent: 91, widthPercent: 34, rotateDeg: 74, delayFrames: 9 },
      { id: 'pencil', src: 'assets/pencil.webp', xPercent: 58, yPercent: 95, widthPercent: 50, rotateDeg: -8, delayFrames: 11 },
      { id: 'flower', src: 'assets/flower_red.webp', xPercent: 4, yPercent: 9, widthPercent: 36, rotateDeg: 10, delayFrames: 9 },
    ],
    transitionOut: 'WHIP_PAN_RIGHT',
  },

  // ------------------------------------------------------------------ 7. Call to action
  {
    id: 's07_cta',
    voiceover: 'อยากเล่าเรื่องอะไร คอมเมนต์บอกกันได้เลย',
    beats: 4,
    subtitleTop: 'อยากเล่าเรื่องอะไร?',
    heroWord: 'คอมเมนต์',
    heroWordYPercent: 25,
    subtitleBottom: 'บอกกันได้เลย',
    subtitleBottomSize: 88,
    subtitleBottomDelay: 16,
    camera: { scaleFrom: 1.0, scaleTo: 1.05, panYFrom: 8, panYTo: -8 },
    bgSrc: 'assets/bg_sunset.webp',
    fgSrc: 'assets/megaphone.webp',
    fgScale: 0.74,
    fgXPercent: 46,
    fgBottomPercent: 31,
    fgRotateDeg: -8,
    fgEntry: 'SNAP_POP',
    fgDelay: 7,
    props: [
      { id: 'cloud1', src: 'assets/cloud_a.webp', xPercent: 12, yPercent: 11, widthPercent: 54, layer: 'back', depth: 0.5, entry: 'NONE', driftX: 26, jitterIntensity: 0.3 },
      { id: 'cloud2', src: 'assets/cloud_b.webp', xPercent: 92, yPercent: 38, widthPercent: 60, layer: 'back', depth: 0.5, entry: 'NONE', driftX: -30, jitterIntensity: 0.3 },
      { id: 'sun', src: 'assets/sun.webp', xPercent: 48, yPercent: 60, widthPercent: 90, layer: 'mid', entry: 'NONE', jitterIntensity: 0.3 },
      { id: 'hills', src: 'assets/hills_green.webp', xPercent: 50, yPercent: 88, widthPercent: 146, layer: 'mid', depth: 0.96, entry: 'NONE', jitterIntensity: 0.2 },
      { id: 'heart1', src: 'assets/heart.webp', xPercent: 82, yPercent: 43, widthPercent: 20, delayFrames: 13, rotateDeg: 12, floatAmp: 8, sound: true },
      { id: 'heart2', src: 'assets/heart.webp', xPercent: 14, yPercent: 60, widthPercent: 15, delayFrames: 17, rotateDeg: -14, floatAmp: 8, sound: true },
      { id: 'flower_l', src: 'assets/flower_blue.webp', xPercent: 4, yPercent: 88, widthPercent: 44, rotateDeg: 14, delayFrames: 8 },
      { id: 'flower_r', src: 'assets/flower_red.webp', xPercent: 97, yPercent: 89, widthPercent: 46, rotateDeg: -12, delayFrames: 10 },
    ],
    transitionOut: 'SMASH_CUT',
  },
];

export const AUDIO: AudioConfig = {
  bedSrc: 'sfx/vintage_film_loop.wav',
  bedVolume: 0.12,
  musicSrc: 'sfx/music_bed.wav',
  musicVolume: 0.55,
  muteOnFlash: true,
};

/** Text in the BEFORE / AFTER frame (npm run render:workspace). The comment is made up. Before you use a real one, ask the person who wrote it */
export const WRAPPER_CONFIG: WrapperConfig = {
  mode: 'NONE',
  backdropSrc: 'assets/wrapper_backdrop.webp',
  beforeSketchSrc: 'assets/before_sketch.webp',
  commentUser: 'คนดูขี้สงสัย',
  commentText: 'คลิปกระดาษแบบนี้ ทำเองได้จริงเหรอ?',
  replyText: 'ตอบกลับ: ดูนี่สิ',
  promptText: 'ทำคลิปสอน 3 ขั้น\nทำคลิปกระดาษเอง\nสไตล์ตัดแปะ',
  checklist: [`ตัดต่อ ${BOARD.length} ฉาก`, 'ภาพซ้อน 5 ชั้น', 'เสียงประกอบ'],
  badgeText: 'คำสั่งงาน',
  labels: { sketch: 'ภาพร่าง', camera: 'กล้อง', layers: 'ตัดภาพ · ซ้อนชั้น', text: 'ตัวหนังสือ', pictures: 'ภาพตัดแปะ', sound: 'เสียง' },
};

/** The storyboard with its sound cues, worked out from what happens in each scene */
export const SCENES = computeTimeline(BOARD).items.map(({ scene, from }) => withSfx(scene, from, FILM.look));
