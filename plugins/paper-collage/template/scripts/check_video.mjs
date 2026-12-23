// ตรวจไฟล์วิดีโอว่าเปิดดูบนมือถือได้จริง และคลิปของโปรเจกต์ไม่มีเฟรมที่วาดไม่เสร็จ (npm run render เรียกให้เองทุกครั้ง)
//   node scripts/check_video.mjs                         ตรวจทุกไฟล์ใน out/
//   node scripts/check_video.mjs คลิป.mp4                 ตรวจไฟล์ไหนก็ได้ ไม่ต้องเป็นไฟล์ของโปรเจกต์
//   node scripts/check_video.mjs --fix คลิป.mp4           ถ้าไม่ผ่าน ทำไฟล์ใหม่ชื่อ คลิป_phone.mp4 (ไม่แตะไฟล์เดิม)
import { closeSync, existsSync, openSync, readFileSync, readSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';
import { ffmpeg } from './ffmpeg.mjs';
import { ROOT, isMain } from './root.mjs';

export const LIMITS = {
  steadyMbps: 8.4, // YouTube แนะนำภาพ 8 Mbps สำหรับ 1080p ที่ 24–30 fps บวกเสียงอีกเล็กน้อย
  burstMbit: 12, // บัฟเฟอร์ใน remotion.config.ts ตัวเข้ารหัสใช้เกินเพดานได้เท่านี้รวมทั้งคลิป
  peakMbps: 20, // มาตรฐาน Android บังคับให้มือถือถอดรหัส 1080p ได้ถึง 20 Mbps
  keyframeGapSec: 2, // Apple แนะนำคีย์เฟรมทุก 2 วินาที
};

/** น้ำหนักเฉลี่ยสูงสุดของคลิปยาวเท่านี้ คลิปสั้นเฉลี่ยสูงกว่าได้ เพราะบัฟเฟอร์ก้อนเดียวกันเฉลี่ยลงบนเวลาน้อยกว่า */
export const averageLimit = (durationSec) => LIMITS.steadyMbps + LIMITS.burstMbit / durationSec;

// ข้อมูลเปิดไฟล์ (moov) ต้องมาก่อนตัวภาพ (mdat) ไม่อย่างนั้นต้องโหลดครบทั้งไฟล์ก่อนจึงเริ่มเล่น
const moovComesFirst = (file) => {
  const size = statSync(file).size;
  const fd = openSync(file, 'r');
  try {
    const head = Buffer.alloc(16);
    for (let at = 0; at + 8 <= size;) {
      readSync(fd, head, 0, 16, at);
      const type = head.toString('latin1', 4, 8);
      if (type === 'moov') return true;
      if (type === 'mdat') return false;
      const length = head.readUInt32BE(0) === 1 ? Number(head.readBigUInt64BE(8)) : head.readUInt32BE(0);
      if (length < 8) return false;
      at += length;
    }
    return false;
  } finally {
    closeSync(fd);
  }
};

const CELLS = 18 * 32; // ย่อภาพเหลือ 18×32 ช่อง ช่องละ 60×60 พิกเซลของภาพ 1080×1920

// เบราว์เซอร์อาจถูกจับภาพก่อนวาดเสร็จ (เจอตอนใช้ Chrome ตัวเต็มเรนเดอร์หลายแท็บ) เฟรมนั้นจะเห็นพื้นเปล่าหลังทุกชั้น
// นับเป็นเฟรมเสียเมื่อพื้นเปล่าโผล่เกิน 5% ของจอ และหายไปภายใน 4 เฟรม ฉากมืดที่ตั้งใจจะอยู่นานกว่านั้น
const halfPaintedFrames = (file, grounds) => {
  const read = ffmpeg('ffmpeg', ['-v', 'error', '-i', path.resolve(file),
    '-vf', 'scale=18:32:flags=area', '-pix_fmt', 'rgb24', '-c:v', 'rawvideo', '-f', 'image2pipe', 'pipe:1']);
  if (read.status !== 0) throw new Error(`อ่านภาพไม่ได้: ${file}\n${read.stderr}`);
  const count = read.stdout.length / (CELLS * 3);
  const showsThrough = (frame, ground) => {
    const distance = (at, cell) => Math.max(...ground.map((c, k) => Math.abs(read.stdout[(at * CELLS + cell) * 3 + k] - c)));
    const paintedSoon = (cell, step) => [1, 2, 3, 4].some((k) => {
      const near = frame + k * step;
      return near < 0 || near >= count || distance(near, cell) > 24;
    });
    let bare = 0;
    for (let cell = 0; cell < CELLS; cell++) {
      if (distance(frame, cell) <= 6 && paintedSoon(cell, -1) && paintedSoon(cell, 1)) bare++;
    }
    return bare > CELLS * 0.05;
  };
  return Array.from({ length: count }, (_, frame) => frame).filter((frame) => grounds.some((ground) => showsThrough(frame, ground)));
};

/** grounds = สีพื้นหลังสุดที่คลิปของโปรเจกต์ใช้ สีละ [แดง, เขียว, น้ำเงิน] ใช้หาเฟรมที่วาดไม่เสร็จ (คลิปจากที่อื่นไม่ต้องใส่) */
export const measure = (file, grounds = []) => {
  if (!existsSync(file)) throw new Error(`ไม่พบไฟล์ ${file}`);
  const probe = ffmpeg('ffprobe', ['-v', 'error',
    '-show_entries', 'stream=codec_type,codec_name,width,height,pix_fmt,nb_frames,color_transfer:format=duration:packet=codec_type,pts_time,size,flags',
    '-of', 'json', path.resolve(file)], { encoding: 'utf8' });
  if (/moov atom not found|Invalid data found/.test(probe.stderr) && probe.status !== 0) throw new Error(`ไฟล์ไม่ครบ หรือไม่ใช่ไฟล์วิดีโอ: ${file} ให้โหลดหรือส่งออกใหม่`);
  if (probe.status !== 0) throw new Error(`อ่านไฟล์ไม่ได้: ${file}\n${probe.stderr}`);
  const { streams, format, packets } = JSON.parse(probe.stdout);
  const video = streams.find((s) => s.codec_type === 'video');
  if (!video) throw new Error(`ไม่มีภาพในไฟล์ ${file}`);
  const duration = Number(format.duration);
  const timed = packets.map((p) => ({ at: Number(p.pts_time), bits: Number(p.size) * 8, key: p.codec_type === 'video' && p.flags.includes('K') }))
    .sort((a, b) => a.at - b.at);

  let peak = 0;
  let inWindow = 0;
  for (let first = 0, last = 0; last < timed.length; last++) {
    inWindow += timed[last].bits;
    while (timed[last].at - timed[first].at >= 1) inWindow -= timed[first++].bits;
    peak = Math.max(peak, inWindow);
  }
  const keys = [...timed.filter((p) => p.key).map((p) => p.at), duration];
  return {
    codec: video.codec_name,
    pixFmt: video.pix_fmt,
    width: video.width,
    height: video.height,
    hasAudio: streams.some((s) => s.codec_type === 'audio'),
    moovFirst: moovComesFirst(file),
    sizeMB: statSync(file).size / 1e6,
    durationSec: duration,
    averageMbps: (statSync(file).size * 8) / duration / 1e6,
    peakMbps: peak / 1e6,
    keyframeGapSec: Math.max(...keys.slice(1).map((at, i) => at - keys[i])),
    halfPainted: grounds.length ? halfPaintedFrames(file, grounds) : [],
    // หัวไฟล์บอกจำนวนเฟรมไว้ แต่เนื้อไฟล์มีไม่ถึง: โหลดหรือส่งออกไม่จบ
    incomplete: packets.filter((p) => p.codec_type === 'video').length < 0.98 * (Number(video.nb_frames) || 0),
    hdr: ['arib-std-b67', 'smpte2084'].includes(video.color_transfer),
  };
};

const show = (n) => String(Math.round(n * 10) / 10);

export const playbackProblems = (v) => {
  if (v.incomplete) return ['ไฟล์ไม่ครบ ภาพมีไม่ถึงความยาวที่บอกไว้ มักเกิดจากโหลดหรือส่งออกไม่จบ ให้โหลดหรือส่งออกใหม่'];
  const found = [];
  if (v.codec !== 'h264') found.push(`ภาพเข้ารหัสแบบ ${v.codec} ซึ่งมือถือบางเครื่องเปิดไม่ได้ ให้ใช้ --codec=h264`);
  if (v.pixFmt !== 'yuv420p') found.push(`รูปแบบสี ${v.pixFmt} ซึ่งมือถือบางเครื่องเปิดไม่ได้ ให้ใช้ --pixel-format=yuv420p`);
  if (Math.min(v.width, v.height) > 1080 || Math.max(v.width, v.height) > 1920) found.push(`ภาพ ${v.width}×${v.height} ใหญ่กว่า 1080×1920`);
  if (!v.hasAudio) found.push('ไม่มีแทร็กเสียง');
  if (!v.moovFirst) found.push('ข้อมูลเปิดไฟล์อยู่ท้ายไฟล์ ต้องโหลดครบก่อนจึงเริ่มเล่น');
  const average = averageLimit(v.durationSec);
  if (v.averageMbps > average) found.push(`หนักเฉลี่ย ${show(v.averageMbps)} Mbps เกิน ${show(average)} Mbps จะค้างบนเน็ตมือถือ`);
  if (v.peakMbps > LIMITS.peakMbps) found.push(`วินาทีที่หนักสุด ${show(v.peakMbps)} Mbps เกิน ${LIMITS.peakMbps} Mbps ที่มือถือรับได้แน่นอน`);
  if (v.keyframeGapSec > LIMITS.keyframeGapSec + 0.05) found.push(`คีย์เฟรมห่างกัน ${show(v.keyframeGapSec)} วินาที เกิน ${LIMITS.keyframeGapSec} วินาที เลื่อนหาตำแหน่งจะหน่วง`);
  if (v.halfPainted.length) found.push(`เฟรม ${v.halfPainted.join(', ')} วาดไม่เสร็จ เห็นพื้นเปล่าแวบหนึ่ง ให้เรนเดอร์ใหม่ (ถ้าใช้ --browser-executable ให้เอาออก)`);
  return found;
};

/** วิดีโอทุกไฟล์ในโฟลเดอร์ (ก่อนเรนเดอร์ครั้งแรกยังไม่มีโฟลเดอร์ out/) */
export const videosIn = (folder) =>
  existsSync(folder) ? readdirSync(folder).filter((name) => name.endsWith('.mp4')).map((name) => path.join(folder, name)) : [];

/** ทำไฟล์ใหม่ที่มือถือเล่นได้แน่นอน วางไว้ข้างไฟล์เดิม */
const repair = (file) => {
  const { dir, name } = path.parse(path.resolve(file));
  const target = path.join(dir, `${name}_phone.mp4`);
  if (existsSync(target)) throw new Error(`มีไฟล์ ${target} อยู่แล้ว ย้ายหรือลบก่อนแล้วรันใหม่`);
  const done = ffmpeg('ffmpeg', ['-v', 'error', '-i', path.resolve(file), '-map', '0:v:0', '-map', '0:a:0?',
    // ย่อให้ไม่เกิน 1080p ทั้งแนวตั้งและแนวนอน ด้านต้องเป็นเลขคู่
    '-vf', "scale='trunc(iw*min(1,min(1080/min(iw,ih),1920/max(iw,ih)))/2)*2':'trunc(ih*min(1,min(1080/min(iw,ih),1920/max(iw,ih)))/2)*2',format=yuv420p",
    '-c:v', 'libx264', '-crf', '20', '-maxrate', '8M', '-bufsize', '12M', '-force_key_frames', 'expr:gte(t,n_forced*2)',
    '-c:a', 'aac', '-b:a', '160k', '-movflags', '+faststart', target], { encoding: 'utf8' });
  if (done.status !== 0) throw new Error(`แปลงไฟล์ไม่สำเร็จ: ${file}\n${done.stderr}`);
  return target;
};

/** โปรเจกต์ที่เรนเดอร์คลิปนี้ (คลิปอยู่ใน out/ ของโปรเจกต์) คลิปจากที่อื่นคืน null */
const projectOf = (file) => {
  for (let dir = path.dirname(path.resolve(file)); dir !== path.dirname(dir); dir = path.dirname(dir)) {
    const root = path.dirname(dir);
    if (path.basename(dir) === 'out' && existsSync(path.join(root, 'src', 'config', 'theme.ts'))) return root;
  }
  return null;
};

/** สีพื้นหลังสุดของโปรเจกต์ อ่านเป็นข้อความ ไม่รันโค้ดในโฟลเดอร์นั้น */
const projectGrounds = (root) =>
  [...readFileSync(path.join(root, 'src', 'config', 'theme.ts'), 'utf8').matchAll(/^\s*(?:charcoal|desk): ['"]#([0-9a-f]{6})['"]/gim)]
    .map(([, hex]) => [0, 2, 4].map((at) => parseInt(hex.slice(at, at + 2), 16)));

if (isMain(import.meta.url)) {
  try {
    const args = process.argv.slice(2);
    const fix = args.includes('--fix');
    const named = args.filter((a) => a !== '--fix');
    const out = path.join(ROOT, 'out');
    const files = named.length ? named : videosIn(out);
    if (!files.length) throw new Error('ยังไม่มีไฟล์ .mp4 ใน out/ ให้รัน npm run render ก่อน หรือใส่ชื่อไฟล์ที่ต้องการตรวจ');
    const inspect = async (file) => {
      // คลิปที่เรนเดอร์จากโปรเจกต์ของชุดนี้: ต้องมีเสียง และตรวจเฟรมที่วาดไม่เสร็จด้วย
      const ours = projectOf(file);
      const grounds = ours ? projectGrounds(ours) : [];
      const v = measure(file, grounds);
      const problems = playbackProblems(ours ? v : { ...v, hasAudio: true });
      console.log(`${problems.length ? 'ไม่ผ่าน' : 'ผ่าน'}  ${path.relative(process.cwd(), file)}  ${show(v.sizeMB)} MB  เฉลี่ย ${show(v.averageMbps)} Mbps  หนักสุด ${show(v.peakMbps)} Mbps${ours || v.hasAudio ? '' : '  (คลิปนี้ไม่มีเสียง)'}`);
      for (const problem of problems) console.log(`        - ${problem}`);
      if (ours && grounds.length < 2) console.log('        หมายเหตุ: ไม่พบสี charcoal กับ desk ใน src/config/theme.ts จึงไม่ได้ตรวจเฟรมที่วาดไม่เสร็จครบ');
      if (v.hdr) console.log('        หมายเหตุ: คลิปนี้เป็น HDR สีอาจเพี้ยนบนบางเครื่อง ถ้าอยากให้สีตรงทุกเครื่อง ให้ส่งออกจากต้นทางแบบ SDR');
      return { good: problems.length === 0, fixable: !v.incomplete };
    };
    for (const file of files) {
      const { good, fixable } = await inspect(file);
      if (fix && good) console.log('        ไฟล์นี้ดีอยู่แล้ว ไม่ต้องแก้');
      if (fix && !good && fixable) {
        const fixed = repair(file);
        console.log(`ทำไฟล์ใหม่แล้ว: ${fixed}`);
        if (!(await inspect(fixed)).good) process.exitCode = 1;
      } else if (!good) process.exitCode = 1;
    }
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
