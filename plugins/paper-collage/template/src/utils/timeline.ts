import { THEME } from '../config/theme';
import type { SceneConfig, TransitionType } from '../types';

/** ฉากที่คำนวณความยาวแล้ว */
export type TimedScene = SceneConfig & { durationSec: number };

export interface TimelineItem {
  scene: TimedScene;
  from: number;
  durationInFrames: number;
  prevTransition: TransitionType | null;
  prevTransitionFrames: number;
}

export const transitionFramesOf = (scene: SceneConfig): number =>
  scene.transitionOut === 'SMASH_CUT' ? 0 : scene.transitionFrames ?? THEME.timing.defaultTransitionFrames;

/** ภาพดอกไม้ที่ใช้ปาดปิดฉากนี้ (null = ฉากนี้ไม่ได้จบด้วยดอกไม้) */
export const wipeOf = (scene: SceneConfig): string | null =>
  scene.transitionOut === 'BOTANICAL_WIPE' ? (scene.wipePropSrc ?? 'assets/wipe.webp') : null;

/**
 * วางฉากต่อกัน: whip-pan / zoom ซ้อนกันเท่าความยาวทรานซิชัน ส่วนดอกไม้ปาดบังรอยตัดจึงไม่ต้องซ้อน
 * ฉากที่ใช้ beats: กลางทรานซิชันตกตรงจังหวะเพลงเสมอ เปลี่ยนชนิดทรานซิชันแล้วไม่ต้องคำนวณเวลาใหม่
 * ฉากสุดท้ายไม่มีฉากต่อ จึงอยู่เต็มจอจนจบเสมอ ถ้าปล่อยให้วิ่งออกคลิปจะจบบนพื้นเปล่า
 */
export const computeTimeline = (board: SceneConfig[], beatFrames: number = THEME.timing.beatFrames) => {
  const { fps } = THEME.timing;
  const scenes = board.map((scene, index): SceneConfig =>
    index < board.length - 1 ? scene : { ...scene, transitionOut: 'SMASH_CUT' });
  let cursor = 0; // เฟรมสุดท้ายของฉากก่อนหน้า
  let cut = 0; // จุดตัด (กลางทรานซิชัน) ของฉากก่อนหน้า เก็บทศนิยมไว้ จังหวะที่ไม่ลงตัวจะได้ไม่เลื่อนสะสม
  const items = scenes.map((scene, index): TimelineItem => {
    const prev = index > 0 ? scenes[index - 1] : null;
    const prevTransitionFrames = prev ? transitionFramesOf(prev) : 0;
    const overlap = prev?.transitionOut === 'BOTANICAL_WIPE' ? 0 : prevTransitionFrames;
    const from = Math.max(0, cursor - overlap);
    const own = scene.transitionOut === 'BOTANICAL_WIPE' ? 0 : transitionFramesOf(scene);
    if (scene.beats === undefined && scene.durationSec === undefined) throw new Error(`${scene.id}: ใส่ beats หรือ durationSec`);
    if (scene.beats === undefined) {
      cursor = from + Math.round(scene.durationSec! * fps);
      cut = cursor - own / 2;
    } else {
      cut += scene.beats * beatFrames;
      cursor = Math.round(cut + own / 2);
    }
    const durationInFrames = cursor - from;
    return {
      scene: { ...scene, durationSec: durationInFrames / fps },
      from,
      durationInFrames,
      prevTransition: prev?.transitionOut ?? null,
      prevTransitionFrames,
    };
  });
  return { items, totalFrames: cursor };
};
