import { PIECES } from '../data/pieces';
import type { Piece } from '../types';

/** ข้อมูลของชิ้นจากชื่อไฟล์ ("assets/cup.webp" -> PIECES.cup) ภาพที่ยังไม่ลงทะเบียนได้ undefined */
export const pieceOf = (src: string): Piece | undefined => PIECES[src.replace(/^.*\//, '').replace(/\.\w+$/, '')];
