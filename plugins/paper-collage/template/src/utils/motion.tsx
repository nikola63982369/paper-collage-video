import React, { createContext, useContext } from 'react';
import { Easing, interpolate, random, spring, staticFile, useCurrentFrame, useVideoConfig } from 'remotion';
import { THEME } from '../config/theme';
import type { EntryAnimation, TransitionType } from '../types';

const CLAMP = { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' } as const;

export const resolveSrc = (src: string): string =>
  /^(https?:|data:)/.test(src) ? src : staticFile(src);

/** แปลงเฟรมเรตให้กระตุกแบบ Stop-Motion 12fps */
export const posterizeFrame = (
  frame: number,
  fps: number = THEME.timing.fps,
  targetFps: number = THEME.timing.posterizeFps,
): number => {
  if (targetFps >= fps) return frame;
  const step = fps / targetFps;
  return Math.floor(frame / step) * step;
};

/** เฟรมในฉากที่ภาพขยับจริง: นับ 12fps บนเส้นเวลารวม ทุกฉากกับเกรนกระดาษจึงขยับพร้อมกัน ไม่ว่าฉากจะเริ่มเฟรมคู่หรือคี่ */
export const paperFrame = (frame: number, sceneStart: number): number => posterizeFrame(frame + sceneStart) - sceneStart;

/** เฟรมในฉากที่ชิ้นซึ่งตั้ง delay ไว้โผล่จริง (ปัดขึ้นให้ตรงจังหวะที่ภาพขยับ) */
export const firstSeen = (delay: number, sceneStart: number): number => {
  const step = Math.max(1, THEME.timing.fps / THEME.timing.posterizeFps);
  return Math.ceil(Math.ceil((delay + sceneStart) / step) * step) - sceneStart;
};

/** ลำดับภาพกระดาษ (0, 1, 2, …) เป็นจำนวนเต็มเสมอไม่ว่าจะตั้ง posterizeFps เท่าไร */
export const paperTick = (
  frame: number,
  fps: number = THEME.timing.fps,
  targetFps: number = THEME.timing.posterizeFps,
): number => Math.floor((frame * Math.min(targetFps, fps)) / fps);

/** เฟรมที่ฉากเริ่มบนเส้นเวลารวม (DepthScene เป็นคนใส่ค่า) */
export const SceneStart = createContext(0);

/** เวลาของกระดาษในฉาก: since(delay) = ผ่านมากี่เฟรมหลังชิ้นนั้นโผล่ (ติดลบ = ยังไม่ถึงเวลา) */
export const usePaperTime = (smooth = false) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const start = useContext(SceneStart);
  const pFrame = smooth ? frame : paperFrame(frame, start);
  return { fps, pFrame, since: (delay: number) => pFrame - (smooth ? delay : firstSeen(delay, start)) };
};

/** สั่นแบบกระดาษวางมือ ±2.5px / ±1.2 องศา (Deterministic: เรนเดอร์กี่รอบก็ตรงกัน) */
export const getPaperJitter = (
  frame: number,
  fps: number,
  seed: string,
  intensity: number = 1,
  jitterFps: number = 8,
) => {
  if (intensity <= 0) return { x: 0, y: 0, rotate: 0 };
  const tick = Math.floor((frame / fps) * jitterFps);
  return {
    x: (random(`${seed}-x-${tick}`) - 0.5) * 5 * intensity,
    y: (random(`${seed}-y-${tick}`) - 0.5) * 5 * intensity,
    rotate: (random(`${seed}-r-${tick}`) - 0.5) * 2.4 * intensity,
  };
};

// ---------------------------------------------------------------- ทรานซิชัน

/** เส้นโค้งเดียวใช้ทั้งขาออกและขาเข้า สองฉากจึงเลื่อนเป็นแถบเดียวกันเหมือนกล้องแพนจริง */
const whipEase = Easing.bezier(0.76, 0, 0.24, 1);
const WHIP_BLUR = 36;
const ZOOM_BLUR = 16;

export interface TransitionTransform {
  xPercent: number;
  yPercent: number;
  scale: number;
  blurX: number;
  blurY: number;
  visible: boolean;
  /** ตัดส่วนที่ล้นขอบฉาก: ใช้กับฉากที่กำลังแพนเข้ามา ไม่ให้ของในฉากใหม่โผล่ทับฉากเก่าก่อนเวลา */
  clip: boolean;
}

const STILL: TransitionTransform = {
  xPercent: 0,
  yPercent: 0,
  scale: 1,
  blurX: 0,
  blurY: 0,
  visible: true,
  clip: false,
};

const DIRECTION: Partial<Record<TransitionType, { x: number; y: number }>> = {
  WHIP_PAN_LEFT: { x: -1, y: 0 },
  WHIP_PAN_RIGHT: { x: 1, y: 0 },
  WHIP_PAN_UP: { x: 0, y: -1 },
  WHIP_PAN_DOWN: { x: 0, y: 1 },
};

const whip = (p: number, dir: { x: number; y: number }, incoming: boolean): TransitionTransform => {
  const travel = (whipEase(p) - (incoming ? 1 : 0)) * 100;
  const blur = Math.sin(p * Math.PI) * WHIP_BLUR;
  return {
    xPercent: dir.x === 0 ? 0 : travel * dir.x,
    yPercent: dir.y === 0 ? 0 : travel * dir.y,
    scale: 1,
    blurX: dir.x === 0 ? 0 : blur,
    blurY: dir.y === 0 ? 0 : blur,
    visible: true,
    clip: incoming,
  };
};

/** ขาออกของฉาก (frame นับจากต้นฉาก) */
export const getTransitionOut = (
  frame: number,
  durationInFrames: number,
  type: TransitionType,
  transFrames: number,
): TransitionTransform => {
  if (type === 'SMASH_CUT' || type === 'BOTANICAL_WIPE' || transFrames <= 0) return STILL;
  const p = interpolate(frame, [durationInFrames - transFrames, durationInFrames], [0, 1], CLAMP);
  if (p <= 0) return STILL;
  const dir = DIRECTION[type];
  if (dir) return whip(p, dir, false);
  // ZOOM_PUSH: พุ่งเข้าหาฉากเดิมจนสุด แล้วสลับฉากตรงกลางทาง
  const half = Math.min(1, p / 0.5);
  const blur = half * ZOOM_BLUR;
  return { ...STILL, scale: 1 + Math.pow(half, 2.2) * 1.8, blurX: blur, blurY: blur, visible: p < 0.5 };
};

/** ขาเข้าของฉากถัดไป (สัมพันธ์กับ transitionOut ของฉากก่อน) */
export const getTransitionIn = (
  frame: number,
  prevType: TransitionType | null,
  transFrames: number,
): TransitionTransform => {
  if (!prevType || prevType === 'SMASH_CUT' || prevType === 'BOTANICAL_WIPE' || transFrames <= 0) return STILL;
  const p = interpolate(frame, [0, transFrames], [0, 1], CLAMP);
  if (p >= 1) return STILL;
  const dir = DIRECTION[prevType];
  if (dir) return whip(p, dir, true);
  const half = interpolate(p, [0.5, 1], [0, 1], CLAMP);
  const blur = (1 - half) * ZOOM_BLUR;
  return { ...STILL, scale: 0.72 + Easing.out(Easing.cubic)(half) * 0.28, blurX: blur, blurY: blur, visible: p >= 0.5 };
};

/** ฉากหลังต้องขยายชดเชยเท่าไร เพื่อไม่ให้เห็นขอบตอนฉากเข้ามาเล็กกว่าจอ */
export const backdropBleed = (sceneScale: number): number => (sceneScale >= 1 ? 1 : 1.03 / sceneScale);

/** แถบดอกไม้: สูง 2900px ทึบเต็มความกว้างจอตั้งแต่แถว 240 ถึง 2650 */
export const WIPE_BAND = { heightPx: 2900, opaqueFrom: 240, opaqueTo: 2650 } as const;

/** ตำแหน่งแถบดอกไม้ที่กวาดจากล่างขึ้นบน: พุ่งเข้า ชะลอตอนบังเต็มจอ แล้วพุ่งออก */
export const getWipeBand = (frame: number, transFrames: number) => {
  const p = interpolate(frame, [0, transFrames], [0, 1], CLAMP);
  const coverFrom = -WIPE_BAND.opaqueFrom - 10;
  const coverTo = 1920 - WIPE_BAND.opaqueTo + 10;
  const topPx = interpolate(p, [0, 0.35, 0.65, 1], [1940, coverFrom, coverTo, -WIPE_BAND.heightPx - 20], CLAMP);
  const blurY = p > 0.02 && p < 0.35 ? 14 : p > 0.65 && p < 0.98 ? 14 : 0;
  return { topPx, blurY };
};

// ---------------------------------------------------------------- การเข้าฉากของแต่ละชิ้น

export interface EntryTransform {
  x: number;
  y: number;
  scale: number;
  rotate: number;
  opacity: number;
}

/** เฟรมที่ชิ้น "ลงถึงกระดาษ" นับจากเฟรมที่โผล่ ใช้วางเสียงให้ตรงกับภาพ (SNAP_POP เด้งออกมาพร้อมเสียงทันที) */
export const CONTACT: Partial<Record<EntryAnimation, number>> = { STAMP: 2, SLIDE_UP: 4, SLIDE_LEFT: 4, SLIDE_RIGHT: 4, DROP_DOWN: 2 };

/** ท่าเข้าฉากของชิ้นหนึ่ง since = จำนวนเฟรมหลังโผล่ (จาก usePaperTime จึงเดิน 12fps เหมือนส่วนอื่นของฉาก) */
export const getEntry = (kind: EntryAnimation, since: number, fps: number): EntryTransform => {
  const rest: EntryTransform = { x: 0, y: 0, scale: 1, rotate: 0, opacity: 1 };
  if (kind === 'NONE') return rest;
  if (since < 0) return { ...rest, opacity: 0 };
  const pop = spring({ frame: since + 1, fps, config: THEME.springs.SNAP_POP });
  const slide = spring({ frame: since + 1, fps, config: THEME.springs.UI_SLIDE });
  switch (kind) {
    case 'SNAP_POP':
      return { ...rest, scale: interpolate(pop, [0, 1], [0.55, 1]), y: interpolate(pop, [0, 1], [130, 0]) };
    case 'SLIDE_UP':
      return { ...rest, y: interpolate(slide, [0, 1], [620, 0]) };
    case 'DROP_DOWN':
      return { ...rest, y: interpolate(pop, [0, 1], [-520, 0]) };
    case 'SLIDE_LEFT':
      return { ...rest, x: interpolate(slide, [0, 1], [900, 0]) };
    case 'SLIDE_RIGHT':
      return { ...rest, x: interpolate(slide, [0, 1], [-900, 0]) };
    case 'STAMP':
      return { ...rest, scale: interpolate(pop, [0, 1], [2.1, 1]), rotate: interpolate(pop, [0, 1], [-14, 0]) };
    case 'FADE':
      return { ...rest, opacity: interpolate(slide, [0, 1], [0, 1], CLAMP) };
  }
};

/** .webp ที่อบขอบกับเงามาแล้วไม่ต้องใส่ฟิลเตอร์ซ้ำ ส่วน .png ดิบของผู้ใช้ใส่ขอบกระดาษฉีกให้สด ๆ */
export const edgeFilter = (src: string, tornBorder: boolean | undefined): string | undefined => {
  if (src.endsWith('.webp')) return undefined;
  return tornBorder === false ? 'url(#paper-shadow-only)' : 'url(#torn-paper-sticker)';
};

/** Global SVG Filters (วางครั้งเดียวใน MainVideo.tsx) */
export const GlobalPaperSvgDefs: React.FC = () => (
  <svg width="0" height="0" style={{ position: 'absolute', pointerEvents: 'none' }}>
    <defs>
      {/* ขอบกระดาษฉีกสีขาว + เงาตกกระทบ สำหรับ PNG Cutout ที่ยังไม่ได้อบขอบ */}
      <filter id="torn-paper-sticker" x="-18%" y="-18%" width="136%" height="136%">
        <feMorphology in="SourceAlpha" result="DILATED" operator="dilate" radius="8" />
        <feTurbulence type="fractalNoise" baseFrequency="0.055" numOctaves="3" seed="7" result="NOISE" />
        <feDisplacementMap in="DILATED" in2="NOISE" scale="6" result="ROUGH_EDGE" />
        <feFlood floodColor={THEME.colors.tornWhite} result="PAPER_COLOR" />
        <feComposite in="PAPER_COLOR" in2="ROUGH_EDGE" operator="in" result="WHITE_BORDER" />
        <feGaussianBlur in="ROUGH_EDGE" stdDeviation="10" result="SOFT" />
        <feOffset in="SOFT" dx="6" dy="14" result="MOVED" />
        <feFlood floodColor="#1E140E" floodOpacity="0.34" result="SHADE" />
        <feComposite in="SHADE" in2="MOVED" operator="in" result="SHADOW" />
        <feMerge>
          <feMergeNode in="SHADOW" />
          <feMergeNode in="WHITE_BORDER" />
          <feMergeNode in="SourceGraphic" />
        </feMerge>
      </filter>
      {/* เงาตกกระทบแบบไม่มีขอบขาว */}
      <filter id="paper-shadow-only" x="-15%" y="-15%" width="130%" height="130%">
        <feDropShadow dx="8" dy="16" stdDeviation="12" floodColor="#1E140E" floodOpacity="0.32" />
      </filter>
    </defs>
  </svg>
);

/** Directional Blur แยก ID ของแต่ละฉาก (กัน ID ชนกันตอนทรานซิชันซ้อนกัน) */
export const DirectionalBlurDef: React.FC<{ id: string; blurX: number; blurY: number }> = ({ id, blurX, blurY }) => (
  <svg width="0" height="0" style={{ position: 'absolute', pointerEvents: 'none' }}>
    <defs>
      <filter id={id} x="-15%" y="-15%" width="130%" height="130%" colorInterpolationFilters="sRGB">
        <feGaussianBlur in="SourceGraphic" stdDeviation={`${blurX.toFixed(1)},${blurY.toFixed(1)}`} />
      </filter>
    </defs>
  </svg>
);
