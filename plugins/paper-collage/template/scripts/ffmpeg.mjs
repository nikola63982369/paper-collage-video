// เรียก ffmpeg / ffprobe: ใช้ตัวที่มากับ Remotion ในโปรเจกต์ก่อน ถ้าไม่มีจึงใช้ตัวที่ติดตั้งในเครื่อง
// ไม่มีทั้งคู่ จึงใช้ Remotion ของโฟลเดอร์ที่เปิดอยู่ และบอกให้รู้ เพราะเท่ากับรันโปรแกรมจากโฟลเดอร์นั้น
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { ROOT } from './root.mjs';

const remotionIn = (dir) => [path.join(dir, 'node_modules', '@remotion', 'cli', 'remotion-cli.js')].find((file) => existsSync(file));
const own = remotionIn(ROOT);
let told = false;

/** tool = 'ffmpeg' หรือ 'ffprobe' คืนผลแบบ spawnSync */
export const ffmpeg = (tool, args, options = {}) => {
  const settings = { maxBuffer: 1 << 28, ...options };
  const through = (remotion) => spawnSync(process.execPath, [remotion, tool, ...args], settings);
  let done = own ? through(own) : spawnSync(tool, args, settings);
  if (done.error?.code === 'ENOENT') {
    const nearby = remotionIn(process.cwd());
    if (!nearby) throw new Error(`ไม่พบ ${tool} ให้รันคำสั่งนี้ในโฟลเดอร์โปรเจกต์ที่ npm install แล้ว หรือติดตั้ง ffmpeg จาก https://ffmpeg.org/download.html`);
    if (!told) console.error(`ไม่มี ffmpeg ในเครื่อง ใช้ตัวที่มากับ Remotion ใน ${process.cwd()}`);
    told = true;
    done = through(nearby);
  }
  if (done.error) throw done.error;
  return done;
};
