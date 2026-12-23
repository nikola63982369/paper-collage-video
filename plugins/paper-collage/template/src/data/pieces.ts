import type { Piece } from '../types';
import { DRAWN } from './drawn';

/**
 * ที่มาของภาพทุกชิ้นในคลิป ใช้สร้าง assets_manifest.json กับ CREDITS.md
 * ชิ้นในคลัง (DRAWN) ใช้ได้เลย เพิ่มภาพของคุณเองต่อท้ายได้ตามตัวอย่างนี้ ชื่อซ้ำกับในคลังได้ ของคุณจะแทนที่ของเดิม
 *
 *   my_dish: { kind: 'fg', prompt: 'Bowl of boat noodles, high three-quarter view', from: ['my_photo'] },
 *
 * from คือชื่อภาพต้นทางใน credits.ts ถ้าไม่ใส่จะถือว่าวาดด้วยโค้ด
 */
export const PIECES: Record<string, Piece> = {
  ...DRAWN,
};
