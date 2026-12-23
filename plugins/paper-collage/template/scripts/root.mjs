// ตำแหน่งของโปรเจกต์ และการดูว่าสคริปต์ถูกสั่งรันตรง ๆ หรือถูก import
import { realpathSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

/** ไฟล์นี้ถูกสั่งรันตรง ๆ หรือไม่ (เทียบตำแหน่งจริงของไฟล์ เปิดโปรเจกต์ผ่าน symlink หรือ junction ก็ยังถูก) */
export const isMain = (url) => {
  try {
    return realpathSync(process.argv[1]) === realpathSync(fileURLToPath(url));
  } catch {
    return false; // ไม่ได้รันจากไฟล์ เช่น node -e
  }
};
