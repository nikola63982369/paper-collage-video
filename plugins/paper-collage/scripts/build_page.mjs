#!/usr/bin/env node
// สร้างหน้าเว็บสำหรับเล่นและดาวน์โหลดคลิป 1–3 แบบ ได้โฟลเดอร์ที่อัปโหลดขึ้นเว็บไหนก็ได้
//   node build_page.mjs คลิป.mp4 --title "ชื่อคลิป"
//   node build_page.mjs a.mp4 b.mp4 --title "ชื่อคลิป" --label "ไม่มีกรอบ" --label "มีกรอบ" --credits CREDITS.md --link https://…
// ตัวเลือก: --out <โฟลเดอร์> (ค่าเริ่มต้น out/page)  --cover <วินาทีของภาพปก> (ค่าเริ่มต้น 1.7)  --note "หมายเหตุใต้คลิป" (ใส่ซ้ำตามลำดับคลิป)
//          --lang en  ข้อความในหน้าเป็นภาษาอังกฤษ
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { measure, playbackProblems } from '../template/scripts/check_video.mjs';
import { ffmpeg } from '../template/scripts/ffmpeg.mjs';

const PAGE = fileURLToPath(new URL('../skills/share/page.html', import.meta.url));
/** คำแปลของทุกข้อความใน page.html (ไทย -> อังกฤษ) */
const ENGLISH = fileURLToPath(new URL('../skills/share/page.en.json', import.meta.url));
/** ข้อความที่ประกอบจากข้อมูลของคลิป */
const WORDS = {
  th: {
    label: (n) => `แบบที่ ${n}`,
    start: (seconds, sound) => `แตะที่คลิปเพื่อเล่น ยาว ${seconds} วินาที${sound ? ' มีเสียง' : ''}`,
    save: (size) => `ดาวน์โหลดวิดีโอ (${size} MB)`,
    about: (title) => `หน้าเล่นคลิป: ${title} กดเล่นได้ทันที และกดดาวน์โหลดไฟล์ MP4 ไปโพสต์ได้ A video player page.`,
    tabs: 'แบบของคลิป', credits: 'เครดิตภาพ', by: 'โดย', credit: (line) => line,
  },
  en: {
    label: (n) => `Version ${n}`,
    start: (seconds, sound) => `Tap the clip to play. ${seconds} seconds${sound ? ', with sound' : ''}`,
    save: (size) => `Download video (${size} MB)`,
    about: (title) => `Video player page: ${title}. Play it here or download the MP4.`,
    tabs: 'Versions of the clip', credits: 'Picture credits', by: 'by',
    // บรรทัดนำใน CREDITS.md เขียนเป็นไทยเสมอ
    credit: (line) => line.replace('ภาพต้นทางจาก', 'Source pictures from').replace('ตัดพื้นหลัง ปรับสี และใส่ขอบกระดาษแล้ว', 'cut out, recoloured and given a paper edge').replaceAll(' และ ', ' and '),
  },
};
const ONE_PRESS = 16 * 1024 * 1024; // ไม่เกินนี้ กดครั้งเดียวได้ไฟล์เลยใน Chrome และ Firefox ใหญ่กว่านี้มีหน้าต่างให้ยืนยันก่อน
const COVER = 1.7; // วินาทีของภาพปก: ฉากแรกที่ข้อความขึ้นครบแล้ว คลิปที่ยาวกว่านั้นฉากอื่นมักเป็นรอยตัด
const STREAM = 4.5; // Mbps เฉลี่ยของไฟล์ที่เล่นในหน้าเว็บ หนักกว่านี้จะสะดุดบนเน็ตมือถือ จึงทำไฟล์เบาไว้เล่นแยก
const USAGE = 'ใช้: node build_page.mjs <คลิป.mp4> [คลิปแบบอื่น.mp4] --title "ชื่อคลิป" [--label ชื่อแบบ] [--note หมายเหตุ] [--credits CREDITS.md] [--link ลิงก์ของหน้านี้] [--cover วินาที] [--lang en] [--out โฟลเดอร์]';

const fail = (message) => {
  console.error(message);
  process.exit(1);
};
const escape = (text) => text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
const inScript = (value) => JSON.stringify(value).replaceAll('<', '\\u003c');

const readArgs = () => {
  const files = [];
  const options = { title: [], label: [], note: [], credits: [], link: [], cover: [], lang: [], out: [] };
  const args = process.argv.slice(2);
  for (let i = 0; i < args.length; i++) {
    if (!args[i].startsWith('--')) files.push(args[i]);
    else if (options[args[i].slice(2)] && i + 1 < args.length) options[args[i].slice(2)].push(args[++i]);
    else fail(USAGE);
  }
  if (files.length < 1 || files.length > 3 || !options.title[0]?.trim() || !WORDS[options.lang[0] ?? 'th']) fail(USAGE);
  for (const f of [...files, ...options.credits]) if (!existsSync(f)) fail(`ไม่พบไฟล์ ${f}`);
  return { files, ...options };
};

const encode = (from, to, ...how) => {
  const done = ffmpeg('ffmpeg', ['-v', 'error', '-y', '-i', path.resolve(from), '-map', '0:v:0', '-map', '0:a:0?', '-c:v', 'libx264', '-pix_fmt', 'yuv420p',
    '-force_key_frames', 'expr:gte(t,n_forced*2)', ...how, '-movflags', '+faststart', to], { encoding: 'utf8' });
  if (done.status !== 0) throw new Error(`แปลงไฟล์ไม่สำเร็จ: ${from}\n${done.stderr}`);
};

/** ไฟล์ดาวน์โหลด: ใช้ไฟล์เดิมถ้าเบาพอ ไม่อย่างนั้นบีบให้พอดีกับการกดครั้งเดียว (คลิปยาวมากคงไฟล์เดิมไว้ ภาพจะได้ไม่แตก) คืน true ถ้าบีบ */
const makePost = (from, to, v) => {
  const asIs = () => { copyFileSync(from, to); return false; };
  if (statSync(from).size <= ONE_PRESS) return asIs();
  console.log(`กำลังบีบ ${path.basename(to)} ให้กดดาวน์โหลดครั้งเดียวได้ไฟล์`);
  for (const room of [0.965, 0.9, 0.82]) {
    const kbps = Math.min(8000, Math.floor((ONE_PRESS * 8 * room) / v.durationSec / 1000) - 192);
    if (kbps < 3000) break;
    encode(from, to, '-b:v', `${kbps}k`, '-maxrate', '8M', '-bufsize', '12M', '-c:a', 'aac', '-b:a', '192k');
    if (statSync(to).size <= ONE_PRESS) return true;
  }
  return asIs();
};

const mb = (file) => Math.max(1, Math.round(statSync(file).size / 1e6));

/** เครดิต "แบบเต็ม" จาก CREDITS.md เป็นรายการลิงก์ */
const creditsHtml = (file, words) => {
  const block = readFileSync(file, 'utf8').match(/### แบบเต็ม[^]*?```text\r?\n([^]*?)```/)?.[1];
  if (!block) return '';
  const rows = [];
  let open = false;
  for (const line of block.split(/\r?\n/)) {
    const item = line.match(/^• (.*) โดย (.*) (https?:\/\/\S+)$/) ?? line.match(/^• "(.*)" by (.*) (https?:\/\/\S+)$/);
    const licence = line.match(/^(CC BY \S+) (https?:\/\/\S+)$/);
    if (item) rows.push(`<li><a href="${escape(item[3])}">${escape(item[1])}</a> ${words.by} ${escape(item[2])}</li>`);
    else if (licence) {
      if (open) rows.push('</ul>');
      rows.push(`<p><a href="${escape(licence[2])}">${escape(licence[1])}</a></p>\n<ul>`);
      open = true;
    } else if (line.trim()) rows.push(`<p>${escape(words.credit(line))}</p>`);
  }
  if (open) rows.push('</ul>');
  return `<details>\n<summary>${words.credits}</summary>\n${rows.join('\n')}\n</details>`;
};

/** ไฟล์ที่สร้างไว้รอบก่อน อ่านจากรายการในหน้านั้นเอง นอกนั้นถือเป็นของผู้ใช้ ห้ามแตะ */
const madeBefore = (site) => {
  try {
    const [, list] = readFileSync(path.join(site, 'index.html'), 'utf8').match(/^ *const films = (\[.*\]);$/m);
    return ['index.html', ...JSON.parse(list).flatMap((c) => [c.play, c.post, c.cover])];
  } catch {
    return []; // ไม่มีหน้าเดิม หรือไม่ใช่หน้าที่คำสั่งนี้สร้าง
  }
};

/** สร้างให้เสร็จในโฟลเดอร์ชั่วคราวก่อน แล้วค่อยย้ายเข้าที่จริง ถ้าพลาดกลางทาง หน้าเดิมยังอยู่ครบ */
const build = () => {
  const args = readArgs();
  const target = path.resolve(args.out[0] ?? path.join('out', 'page'));
  if (existsSync(target) && !statSync(target).isDirectory()) fail(`${target} เป็นไฟล์ ใช้ --out ชี้ไปโฟลเดอร์ใหม่`);
  const before = madeBefore(target);
  const here = existsSync(target) ? readdirSync(target) : [];
  if (here.some((f) => !before.includes(f)) || args.files.some((f) => path.dirname(path.resolve(f)) === target)) fail(`โฟลเดอร์ ${target} มีไฟล์อื่นอยู่ ใช้ --out ชี้ไปโฟลเดอร์ใหม่`);
  mkdirSync(path.dirname(target), { recursive: true });
  const making = mkdtempSync(`${target}-`);
  try {
    const clips = fillSite(making, args);
    mkdirSync(target, { recursive: true });
    for (const f of here) rmSync(path.join(target, f));
    for (const f of readdirSync(making)) renameSync(path.join(making, f), path.join(target, f));
    console.log(`สร้างหน้าเว็บแล้วที่ ${target}`);
    for (const c of clips) if (c.original) console.log(`${c.post} ในหน้านี้บีบเหลือ ${mb(path.join(target, c.post))} MB จากต้นฉบับ ${c.original} MB อยากได้คมที่สุดให้ใช้ไฟล์ต้นฉบับ`);
    for (const c of clips) if (statSync(path.join(target, c.post)).size > ONE_PRESS) console.log(`${c.post} ใหญ่กว่า 16 MB ตอนกดดาวน์โหลดจะมีหน้าต่างให้ยืนยันก่อน`);
    console.log(JSON.stringify(readdirSync(target).map((f) => ({ as: f, path: path.join(target, f) })), null, 2));
  } finally {
    rmSync(making, { recursive: true, force: true });
  }
};

const fillSite = (site, { files, title: [title], label, note, credits: [credits], link: [link = ''], cover: [cover], lang: [lang = 'th'] }) => {
  const words = WORDS[lang];
  const taken = new Set();
  const clips = files.map((file, i) => {
    const id = `clip${i + 1}`;
    const v = measure(file);
    // ชื่อที่คนดาวน์โหลดเห็น: อังกฤษล้วน ใช้ได้ทุกเครื่องและทุกเว็บ
    let base = path.parse(file).name.normalize('NFKD').replace(/[^\w.-]+/g, '-').replace(/^[-.]+|[-.]+$/g, '') || 'video';
    if (taken.has(base) || /^clip\d_play$/.test(base)) base = `${base}-${i + 1}`;
    taken.add(base);
    const post = `${base}.mp4`;
    const squeezed = makePost(file, path.join(site, post), v);

    const ready = measure(path.join(site, post));
    const play = ready.averageMbps <= STREAM && playbackProblems({ ...ready, hasAudio: true }).length === 0 ? post : `${id}_play.mp4`;
    if (play !== post) {
      console.log(`กำลังทำไฟล์เบาไว้เล่นในหน้าเว็บ (${post})`);
      encode(file, path.join(site, play), '-crf', '23', '-maxrate', '4M', '-bufsize', '6M', '-c:a', 'aac', '-b:a', '128k');
    }
    const picture = `${id}_cover.jpg`;
    const at = Math.min(Number(cover ?? COVER) || 0, Math.max(0, v.durationSec - 0.1));
    // JPEG ใช้สูตรสี bt601 เสมอ ส่วนวิดีโอเป็น bt709 ไม่แปลงแล้วสีปกจะเพี้ยนจากคลิป
    const shot = ffmpeg('ffmpeg', ['-v', 'error', '-y', '-ss', String(at), '-i', path.resolve(file), '-frames:v', '1', '-vf', "scale='min(720,iw)':-2:out_color_matrix=bt601:out_range=pc,format=yuvj420p", '-q:v', '3', path.join(site, picture)], { encoding: 'utf8' });
    if (shot.status !== 0) throw new Error(`ทำภาพปกไม่สำเร็จ: ${file}\n${shot.stderr}`);
    return {
      id, play, post, cover: picture,
      original: squeezed ? mb(file) : null,
      label: label[i] ?? words.label(i + 1),
      note: note[i] ?? '',
      start: words.start(Math.round(v.durationSec), v.hasAudio),
      save: words.save(mb(path.join(site, post))),
    };
  });

  const [first] = clips;
  const fill = {
    __TITLE__: escape(title),
    __HEADING__: title.trim().split(/\s+/).map((word) => `<span>${escape(word)}</span>`).join(' '),
    __ABOUT__: escape(words.about(title)),
    __TABS__: clips.length < 2 ? '' : `<div class="tabs" role="group" aria-label="${words.tabs}">\n${clips.map((c, i) => `<button id="${c.id}" type="button" aria-pressed="${i === 0}">${escape(c.label)}</button>`).join('\n')}\n</div>\n`,
    __SAVE__: escape(first.save),
    __LINK__: escape(link),
    __START__: escape(first.start),
    __COVER__: first.cover,
    __PLAY__: first.play,
    __CREDITS__: credits ? creditsHtml(credits, words) : '',
    '/*CLIPS*/[]': inScript(clips.map(({ original, ...shown }) => shown)),
    '/*SIZES*/{}': inScript(Object.fromEntries(readdirSync(site).filter((f) => f.endsWith('.mp4')).map((f) => [f, statSync(path.join(site, f)).size]))),
  };
  // คอมเมนต์มีไว้ให้คนแก้แม่แบบ ไม่ต้องติดไปกับหน้าที่เผยแพร่
  let html = readFileSync(PAGE, 'utf8').replace(/<!--[^]*?-->\r?\n?/g, '').replace(/^\s*\/\/.*\r?\n/gm, '').replace(/ \/\/ .*$/gm, '');
  // แปลก่อนเติมข้อมูล ชื่อคลิปและหมายเหตุของผู้ใช้จึงไม่ถูกแตะ ข้อความยาวแทนก่อน เพราะบางข้อความอยู่ในอีกข้อความ
  if (lang === 'en') for (const [thai, english] of Object.entries(JSON.parse(readFileSync(ENGLISH, 'utf8'))).sort(([a], [b]) => b.length - a.length)) html = html.replaceAll(thai, () => english);
  for (const [slot, value] of Object.entries(fill)) html = html.replaceAll(slot, () => value);
  writeFileSync(path.join(site, 'index.html'), html);
  return clips;
};

try {
  build();
} catch (error) {
  fail(error.message);
}
