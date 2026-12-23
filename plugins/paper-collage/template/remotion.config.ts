import { Config } from '@remotion/cli/config';

Config.setEntryPoint('./src/index.ts');
Config.setVideoImageFormat('jpeg');
Config.setJpegQuality(95);
Config.setOverwriteOutput(true);
Config.setColorSpace('bt709'); // สีมาตรฐานวิดีโอ เปิดบนมือถือและแอปโซเชียลแล้วไม่เพี้ยน

// คุมความหนักของไฟล์ให้มือถือและเน็ตทั่วไปเล่นได้: ลายกระดาษขยับทุกเฟรม ใช้ --crf=18 อย่างเดียวไฟล์พุ่งถึง 34 Mbps
// ใส่เฉพาะตัวเข้ารหัส H.264 เพราะ Config.setEncodingMaxRate() ทำให้เรนเดอร์ VP8, VP9 และ AV1 ไม่ได้
const CAP = ['-maxrate', '8M', '-bufsize', '12M']; // YouTube แนะนำ 8 Mbps สำหรับ 1080p ที่ 24–30 fps
Config.overrideFfmpegCommand(({ args }) =>
  args.includes('libx264') && !args.includes('-maxrate') ? [...args.slice(0, -1), ...CAP, ...args.slice(-1)] : args);
Config.setGopSize(48); // คีย์เฟรมทุก 2 วินาที เลื่อนหาตำแหน่งได้ทันที
