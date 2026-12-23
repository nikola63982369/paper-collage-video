import type { Credit } from '../types';

/**
 * ภาพต้นทางที่ไม่ได้วาดเอง ใส่ทุกใบก่อนเผยแพร่ CREDITS.md และข้อความเครดิตพร้อมวางสร้างจากไฟล์นี้
 * หาภาพที่ใช้ได้พร้อมรายการสำเร็จรูป: npm run photos -- "คำค้นภาษาอังกฤษ"
 *
 *   my_photo: { title: 'ก๋วยเตี๋ยวเรือ', author: 'ชื่อของคุณ', license: 'OWN' },
 *   temple: { title: 'Wat Arun', author: 'Bernard Spragg. NZ', license: 'CC0', page: 'https://www.flickr.com/photos/…' },
 */
export const CREDITS: Record<string, Credit> = {};
