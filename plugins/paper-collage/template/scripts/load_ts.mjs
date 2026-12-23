// โหลดไฟล์ .ts/.tsx ของโปรเจกต์เข้ามาใช้ใน Node (ใช้ร่วมกันระหว่างชุดทดสอบกับสคริปต์ส่งออก storyboard)
import { build } from 'esbuild';
import { mkdir, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { ROOT } from './root.mjs';

export { ROOT, isMain } from './root.mjs';

export const loadTs = async (entry) => {
  const result = await build({
    entryPoints: [path.resolve(ROOT, entry)],
    bundle: true,
    write: false,
    format: 'esm',
    platform: 'node',
    packages: 'external',
    jsx: 'automatic',
    logLevel: 'silent', // ข้อผิดพลาดพร้อมชื่อไฟล์และบรรทัดอยู่ใน error.message แล้ว
  });
  const dir = path.join(ROOT, 'node_modules', '.cache', 'paper-collage');
  await mkdir(dir, { recursive: true });
  const file = path.join(dir, `${entry.replace(/[^a-z0-9]+/gi, '_')}_${process.pid}.mjs`);
  await writeFile(file, result.outputFiles[0].text);
  try {
    return await import(pathToFileURL(file).href);
  } finally {
    await rm(file, { force: true }); // โหลดเข้าหน่วยความจำแล้ว ไม่ปล่อยให้สะสมทุกครั้งที่ทดสอบ
  }
};
