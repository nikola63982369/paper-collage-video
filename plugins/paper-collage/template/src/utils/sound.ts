import { THEME } from '../config/theme';
import type { AudioConfig, EntryAnimation, SfxCue } from '../types';
import { CONTACT, firstSeen } from './motion';
import { transitionFramesOf, type TimedScene, type TimelineItem } from './timeline';

export const HERO_DELAY = 5;
export const LABEL_DELAY = 13;
export const STICKER_DELAY = 14;

/**
 * สร้างคิวเสียงจากเหตุการณ์ในฉาก: เปลี่ยน delay ของชิ้นไหน เสียงของชิ้นนั้นเลื่อนตามเอง และดังตรงเฟรมที่ชิ้นลงถึงกระดาษ
 * ตำแหน่งและระดับเสียงของทรานซิชันเป็นไปตามสเปก (whip -3 เฟรม, zoom -5, ดอกไม้ -2 จากจุดเริ่ม)
 * start = เฟรมที่ฉากเริ่มบนเส้นเวลารวม
 */
export const withSfx = (scene: TimedScene, start: number): TimedScene => {
  const frames = Math.round(scene.durationSec * THEME.timing.fps);
  const cues: SfxCue[] = [];
  // หลายชิ้นลงพร้อมกัน: เสียงเดียวกันในเฟรมเดียวกันเล่นครั้งเดียว ที่ระดับที่ดังกว่า ถ้าเล่นซ้อนเสียงจะแตก
  const add = (name: string, atFrame: number, volume: number) => {
    const src = `sfx/${name}.wav`;
    const same = cues.find((c) => c.src === src && c.atFrame === atFrame);
    if (same) same.volume = Math.max(same.volume ?? 0, volume);
    else cues.push({ src, atFrame, volume });
  };
  const seen = (delay: number) => Math.max(0, scene.isFlashBeat ? delay : firstSeen(delay, start));
  const lands = (delay: number, entry: EntryAnimation = 'STAMP') => seen(delay) + (CONTACT[entry] ?? 0);

  if (scene.fgSrc && scene.fgEntry && scene.fgEntry !== 'NONE') {
    const at = lands(scene.fgDelay ?? 0, scene.fgEntry);
    if (scene.isFlashBeat) add('thud_soft', at, 0.65);
    add('paper_pop', at, scene.isFlashBeat ? 0.3 : 0.5); // จังหวะแฟลชให้เสียงประทับนำ
  }
  if (scene.newspaper) add('paper_pop', seen(scene.newspaper.delayFrames ?? 0), 0.5);
  const heroAt = scene.heroWordDelay ?? HERO_DELAY;
  if (scene.heroWord && heroAt >= 0) add('click_tick', seen(heroAt), 0.35);
  for (const p of scene.props ?? []) {
    if (p.entry === 'STAMP') add('thud_soft', lands(p.delayFrames ?? 6), 0.5);
    else if (p.sound) add('paper_pop', lands(p.delayFrames ?? 6, p.entry), 0.32);
  }
  // แถบข้อความมีเสียงทุกแผ่น ยกเว้นป้ายกำกับเล็ก ๆ อย่าง "ภาพประกอบ"
  for (const s of scene.stickers ?? []) if (s.size >= 40) add('paper_pop', lands(s.delayFrames ?? STICKER_DELAY), 0.36);
  if (scene.subtitleBottom) add('paper_pop', lands(scene.subtitleBottomDelay ?? LABEL_DELAY), 0.42);

  const n = transitionFramesOf(scene);
  if (scene.transitionOut.startsWith('WHIP_PAN')) add('whoosh_fast', frames - n - 3, 0.65);
  if (scene.transitionOut === 'ZOOM_PUSH') add('riser_whoosh', frames - n - 5, 0.7);
  if (scene.transitionOut === 'BOTANICAL_WIPE') add('paper_rustle', frames - Math.floor(n / 2) - 2, 0.6);

  return { ...scene, sfx: [...cues, ...(scene.sfx ?? [])].sort((a, b) => a.atFrame - b.atFrame) };
};

const UNDER_VOICE = 0.126; // -18dB ใต้เสียงพากย์

/** ระดับเสียงเอฟเฟกต์: เหลือครึ่งหนึ่งเมื่อมีเสียงพากย์ คำพูดจึงไม่ถูกกลบ และเหลือที่ให้เสียงพากย์ดังได้โดยไม่แตก */
export const sfxVolumeOf = (cue: SfxCue, audio: AudioConfig): number => (cue.volume ?? 0.6) * (audio.voiceSrc ? 0.5 : 1);

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));

/** เสียงใหญ่ที่เพลงต้องหลบ และเฟรมที่มันดังสุดนับจากต้นไฟล์ (tests/sound.test.mjs เทียบกับไฟล์จริง) */
export const LOUD_SFX: Record<string, number> = {
  'sfx/whoosh_fast.wav': 6.5,
  'sfx/riser_whoosh.wav': 9,
  'sfx/paper_rustle.wav': 7,
  'sfx/thud_soft.wav': 0,
};
const DUCK = 0.5; // เพลงเหลือครึ่งหนึ่งตรงจุดที่เสียงใหญ่ดังสุด แล้วกลับมาเต็มใน 8 เฟรม

/** ระดับเพลงที่เฟรมหนึ่ง: หลบเสียงใหญ่ตรงรอยตัด หยุดกึกในฉากแฟลช เบาลงใต้เสียงพากย์ และเฟดหาย 10 เฟรมสุดท้าย */
export const musicVolumeAt = (frame: number, items: TimelineItem[], audio: AudioConfig): number => {
  const last = items[items.length - 1];
  const fadeOut = clamp01((last.from + last.durationInFrames - frame) / 10);
  const flash = items.find(({ scene, from, durationInFrames }) => scene.isFlashBeat && frame >= from && frame < from + durationInFrames);
  if (audio.muteOnFlash && flash) return 0;
  let near = 0;
  for (const { scene, from } of items)
    for (const cue of scene.sfx ?? []) {
      const peak = LOUD_SFX[cue.src];
      if (peak !== undefined) near = Math.max(near, clamp01(1.6 - Math.abs(frame - from - cue.atFrame - peak) / 5));
    }
  return (audio.voiceSrc ? UNDER_VOICE : audio.musicVolume) * (1 - (1 - DUCK) * near) * fadeOut;
};
