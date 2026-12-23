// ค่าตั้งเรนเดอร์: ไฟล์ที่ได้ต้องเล่นบนมือถือได้ และทุกการเรนเดอร์ต้องตรวจไฟล์ต่อ (ตัวตรวจไฟล์เองทดสอบใน tests/kit/)
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { test } from 'node:test';
import { LIMITS } from '../scripts/check_video.mjs';
import { ROOT, loadTs } from '../scripts/load_ts.mjs';

// ใช้ require ให้ได้ชุดค่าตั้งเดียวกับที่ remotion.config.ts เขียนลงไป (ตัว import เป็นคนละชุด)
const require = createRequire(import.meta.url);
const { BrowserSafeApis } = require('@remotion/renderer/client');
const { ConfigInternals } = require('@remotion/cli/config');
const { THEME } = await loadTs('src/config/theme.ts');
const { fps } = THEME.timing;

test('ค่าตั้งเรนเดอร์จำกัดบิตเรตและระยะคีย์เฟรมไว้ในเกณฑ์ที่มือถือเล่นได้', async () => {
  await loadTs('remotion.config.ts');
  const setting = (option) => BrowserSafeApis.options[option].getValue({ commandLine: {} }).value;
  const command = (...args) => ConfigInternals.getFfmpegOverrideFunction()({ type: 'pre-stitcher', args });
  const h264 = command('-c:v', 'libx264', '-crf', '18', 'out.mp4');
  const mbps = (flag) => (h264.includes(flag) ? parseFloat(h264[h264.indexOf(flag) + 1]) : Infinity);
  assert.equal(h264.at(-1), 'out.mp4', 'ชื่อไฟล์ต้องอยู่ท้ายคำสั่ง');
  assert.ok(mbps('-maxrate') <= LIMITS.steadyMbps, `เพดานบิตเรต ${mbps('-maxrate')}`);
  assert.ok(mbps('-bufsize') <= LIMITS.burstMbit, `บัฟเฟอร์ ${mbps('-bufsize')}`);
  // ใน 1 วินาทีใดๆ ไฟล์หนักได้มากสุดเท่ากับเพดานรวมกับบัฟเฟอร์
  assert.ok(mbps('-maxrate') + mbps('-bufsize') <= LIMITS.peakMbps);
  assert.ok((setting('gopSizeOption') ?? Infinity) / fps <= LIMITS.keyframeGapSec, `คีย์เฟรมทุก ${setting('gopSizeOption')} เฟรม`);

  // VP8, VP9 และ AV1 ไม่รับเพดานแบบนี้ ถ้าตั้งไว้รวม ๆ จะเรนเดอร์ไม่ได้เลย
  assert.equal(setting('encodingMaxRateOption'), null);
  assert.equal(setting('encodingBufferSizeOption'), null);
  const vp9 = ['-c:v', 'libvpx-vp9', '-crf', '28', 'out.webm'];
  assert.deepEqual(command(...vp9), vp9);
  const chosen = ['-c:v', 'libx264', '-maxrate', '12M', '-bufsize', '18M', 'out.mp4'];
  assert.deepEqual(command(...chosen), chosen, 'เพดานที่ผู้ใช้สั่งเองต้องไม่ถูกทับ');
});

test('เรนเดอร์ทุกแบบตรวจไฟล์ต่อให้เอง และส่งตัวเลือกเพิ่มไปถึง Remotion ได้', () => {
  const { scripts } = JSON.parse(readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
  const renders = Object.keys(scripts).filter((name) => scripts[name].startsWith('remotion render'));
  assert.deepEqual(renders, ['render', 'render:workspace']);
  for (const name of renders) {
    // npm ต่อตัวเลือกเพิ่ม (npm run render -- --frames=0-47) ไว้ท้ายคำสั่ง คำสั่งจึงต้องจบที่ Remotion
    assert.doesNotMatch(scripts[name], /&|;|\|/, name);
    assert.equal(scripts[`post${name}`], `node scripts/check_video.mjs ${scripts[name].match(/out\/\S+\.mp4/)[0]}`);
  }
});
