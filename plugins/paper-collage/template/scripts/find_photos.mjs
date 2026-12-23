// หาภาพที่ใช้เชิงพาณิชย์และดัดแปลงได้ (CC BY, CC0, สาธารณสมบัติ) จาก Openverse และ Wikimedia Commons
//   npm run photos -- "hot air balloon"          ค้นหา ภาพตัวอย่างอยู่ใน out/photos/ ให้เปิดดูก่อนเลือก
//   npm run photos -- --get 3 balloon_photo      โหลดภาพที่ 3 เต็มขนาดลง raw_fg/balloon_photo.jpg พร้อมรายการเครดิต
// ภาพที่เห็นหน้าคนชัด โลโก้ หรืองานศิลปะของคนอื่น อาจต้องขออนุญาตเพิ่มแม้สัญญาภาพจะฟรี
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { ROOT, isMain } from './root.mjs';

const FOUND = path.join(ROOT, 'out', 'photos');
/** Wikimedia ให้คนที่บอกช่องทางติดต่อค้นได้ถี่กว่า (200 แทน 10 ครั้งต่อนาที) ตั้งเองได้ใน PHOTOS_CONTACT ไม่ตั้งก็ใช้ได้ */
const headers = () => ({ 'User-Agent': `paper-collage-kit/1.0${process.env.PHOTOS_CONTACT ? ` (${process.env.PHOTOS_CONTACT})` : ''}` });
/** รหัสสัญญา CC0, CC BY 4.0, 3.0 และ 2.0 ใน Wikidata ให้ Commons คัดมาให้ตั้งแต่ตอนค้น (ภาพส่วนใหญ่ที่นั่นเป็น SA ซึ่งใช้ไม่ได้) */
const COMMONS_LICENSES = ['Q6938433', 'Q20007257', 'Q14947546', 'Q19125117'].map((id) => `P275=${id}`).join('|');
const SMALLEST = 700; // ด้านยาวเล็กกว่านี้ เอาไปทำชิ้นใหญ่แล้วภาพแตก
const clean = (text) => String(text ?? '').replace(/[\u0000-\u001f\u007f-\u009f]/g, ' ').replace(/<[^>]*>/g, ' ').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#0?39;/g, "'").replace(/\s+/g, ' ').trim();

/** ลิงก์หน้าเว็บจริงเท่านั้น (รหัสควบคุมที่แทรกมาในลิงก์ถูกแปลงเป็น %xx) */
const webLink = (url) => (URL.canParse(url ?? '') && /^https?:$/.test(new URL(url).protocol) ? new URL(url).href : null);

/** ภาพที่ใช้ได้จริง: รู้สัญญา รู้ที่มา และถ้าสัญญาบังคับให้เครดิตต้องรู้ชื่อผู้ถ่าย */
const usable = (p) => p.license && p.page && p.file && Math.max(p.width, p.height) >= SMALLEST && (p.author || !p.license.startsWith('CC BY'));
const finish = (p) => ({ ...p, title: p.title || 'ไม่มีชื่อภาพ', author: p.author || 'ไม่ระบุชื่อ' });

export const fromOpenverse = ({ results = [] }) =>
  results.map((r) => ({
    title: clean(r.title),
    author: clean(r.creator),
    license: r.license === 'cc0' ? 'CC0' : r.license === 'pdm' ? 'PDM' : r.license === 'by' && /^(1\.0|2\.0|2\.5|3\.0|4\.0)$/.test(r.license_version) ? `CC BY ${r.license_version}` : null,
    page: webLink(r.foreign_landing_url),
    file: webLink(r.url),
    thumb: r.thumbnail,
    width: r.width ?? 0,
    height: r.height ?? 0,
  })).filter(usable).map(finish);

/** ภาพใหญ่ใช้ขนาด 1920 px ที่ Commons เตรียมไว้ พอสำหรับจอ 1080 และไฟล์เต็มถูกจำกัดจำนวนครั้งเข้มกว่ามาก */
const fileOf = ({ width, url, thumburl = '' }) => {
  const big = thumburl.replace(/\d+px-(?=[^/]*$)/, '1920px-');
  return width > 1920 && big !== thumburl ? big : url;
};

export const fromCommons = ({ query }) =>
  Object.values(query?.pages ?? {}).filter((p) => p.imageinfo?.[0]).sort((a, b) => (a.index ?? 0) - (b.index ?? 0)).map((p) => {
    const [i] = p.imageinfo;
    const name = i.extmetadata?.LicenseShortName?.value ?? '';
    return {
      title: clean(p.title.replace(/^File:/, '').replace(/\.\w+$/, '')),
      author: clean(i.extmetadata?.Artist?.value),
      license: name === 'CC0' ? 'CC0' : /^CC BY (1\.0|2\.0|2\.5|3\.0|4\.0)$/.test(name) ? name : null,
      page: webLink(i.descriptionurl),
      file: webLink(fileOf(i)),
      thumb: i.thumburl,
      width: i.width,
      height: i.height,
    };
  }).filter(usable).map(finish);

/** บรรทัดพร้อมวางใน src/data/credits.ts */
export const creditLine = (name, { title, author, license, page }) => {
  const quote = (text) => `'${clean(text).replaceAll('\\', '\\\\').replaceAll("'", "\\'")}'`;
  return `${name}: { title: ${quote(title)}, author: ${quote(author)}, license: '${license}', page: ${quote(page)} },`;
};

export const safeName = (name) => /^[A-Za-z]\w*$/.test(name ?? '');

/** โหลดจากเว็บภาพ ถ้าเว็บขอให้รอไม่เกินหนึ่งนาทีก็รอแล้วลองใหม่ให้ ไม่เกินสามครั้ง */
export const get = async (url) => {
  const site = new URL(url).hostname;
  for (let turn = 1; ; turn++) {
    const answer = await fetch(url, { headers: headers(), signal: AbortSignal.timeout(30000) });
    if (answer.ok) return answer;
    if (answer.status !== 429) throw new Error(`${site} ตอบ ${answer.status}`);
    const wait = Number(answer.headers.get('retry-after')) || 0;
    if (turn === 3 || wait > 60) {
      const when = wait > 5400 ? `${Math.ceil(wait / 3600)} ชั่วโมง` : wait > 60 ? `${Math.ceil(wait / 60)} นาที` : '1 นาที';
      throw new Error(`${site} จำกัดจำนวนครั้ง ลองใหม่ได้ในอีกประมาณ ${when} ระหว่างนี้ค้นและโหลดจากหน้าเว็บของเขาเองได้${/wikimedia/.test(site) && !process.env.PHOTOS_CONTACT ? ' (ตั้งตัวแปร PHOTOS_CONTACT เป็นอีเมลหรือลิงก์ของคุณ เว็บนี้จะให้ค้นได้ถี่ขึ้น)' : ''}`);
    }
    if (wait > 3) console.error(`${site} ขอให้รอ ${wait} วินาที`);
    await new Promise((next) => setTimeout(next, (wait + 0.5) * 1000));
  }
};

/** Commons ตอบ 200 แม้ระบบค้นหาไม่ว่าง โดยใส่เหตุผลไว้ใน error ลองให้สามครั้ง */
export const getJson = async (url, pause = 6000) => {
  for (let turn = 1; ; turn++) {
    const { error, ...data } = await (await get(url)).json();
    if (!error) return data;
    if (turn === 3) throw new Error(`${new URL(url).hostname} ตอบว่า ${clean(error.info ?? error.code)}`);
    await new Promise((next) => setTimeout(next, pause));
  }
};

const search = async (words) => {
  const openverse = `https://api.openverse.org/v1/images/?${new URLSearchParams({ q: words, license: 'by,cc0,pdm', page_size: '12' })}`;
  const commons = `https://commons.wikimedia.org/w/api.php?${new URLSearchParams({
    action: 'query', format: 'json', generator: 'search', gsrsearch: `${words} filetype:bitmap haswbstatement:${COMMONS_LICENSES}`, gsrnamespace: '6', gsrlimit: '20',
    prop: 'imageinfo', iiprop: 'url|size|extmetadata', iiurlwidth: '480',
  })}`;
  const [a, b] = await Promise.allSettled([getJson(openverse).then(fromOpenverse), getJson(commons).then(fromCommons)]);
  for (const [site, r] of [['Openverse', a], ['Wikimedia Commons', b]]) if (r.status === 'rejected') console.error(`ค้นที่ ${site} ไม่ได้: ${r.reason.message}`);
  if (a.status === 'rejected' && b.status === 'rejected') throw new Error('ตอนนี้ค้นภาพไม่ได้ทั้งสองเว็บ');
  const found = [...(a.value ?? []), ...(b.value ?? []).slice(0, 8)];
  if (!found.length) return console.log(`ไม่พบภาพที่ใช้ได้สำหรับ "${words}"${a.status === b.status ? '' : ' ในเว็บที่ค้นได้'} ลองคำที่กว้างขึ้นเป็นภาษาอังกฤษ`);

  mkdirSync(FOUND, { recursive: true });
  // ลบเฉพาะผลของการค้นครั้งก่อน คนอาจวางไฟล์ของตัวเองไว้ในโฟลเดอร์นี้
  for (const name of readdirSync(FOUND)) if (/^(\d+\.jpg|results\.json)$/.test(name)) rmSync(path.join(FOUND, name));
  // เว็บต้นทางขอไม่ให้โหลดพร้อมกันเกินสาม
  const queue = found.entries();
  const missing = new Set();
  await Promise.all([1, 2, 3].map(async () => {
    for (const [i, p] of queue) {
      try {
        writeFileSync(path.join(FOUND, `${i + 1}.jpg`), Buffer.from(await (await get(p.thumb ?? p.file)).arrayBuffer()));
      } catch {
        missing.add(i);
      }
    }
  }));
  writeFileSync(path.join(FOUND, 'results.json'), JSON.stringify(found, null, 2));
  found.forEach((p, i) => console.log(`${String(i + 1).padStart(2)}  ${p.license.padEnd(9)}  ${p.width}×${p.height}  ${p.title.slice(0, 60)}  โดย ${p.author}\n    ${p.page}${missing.has(i) ? '  (โหลดภาพตัวอย่างไม่ได้ เปิดลิงก์ดูแทน)' : ''}`));
  console.log(`\nเปิดดูภาพตัวอย่างใน ${path.relative(process.cwd(), FOUND)}/ ก่อนเลือก แล้วรัน: npm run photos -- --get <หมายเลข> <ชื่อชิ้น>`);
};

const take = async (number, name) => {
  const listing = path.join(FOUND, 'results.json');
  const p = existsSync(listing) ? JSON.parse(readFileSync(listing, 'utf8'))[Number(number) - 1] : null;
  if (!p) throw new Error('ไม่มีภาพหมายเลขนี้ ค้นหาก่อนด้วย npm run photos -- "คำค้นภาษาอังกฤษ"');
  if (!safeName(name)) throw new Error('ชื่อชิ้นใช้ตัวอักษรอังกฤษ ตัวเลข และ _ เท่านั้น เช่น balloon_photo');
  const raw = path.join(ROOT, 'raw_fg');
  mkdirSync(raw, { recursive: true });
  const taken = readdirSync(raw).find((f) => path.parse(f).name.toLowerCase() === name.toLowerCase());
  if (taken) throw new Error(`มีไฟล์ raw_fg/${taken} อยู่แล้ว ใช้ชื่ออื่น จะได้ไม่ทับรูปเดิม`);
  const answer = await get(p.file);
  const kind = /png/.test(answer.headers.get('content-type') ?? '') ? 'png' : /webp/.test(answer.headers.get('content-type') ?? '') ? 'webp' : 'jpg';
  const target = path.join(raw, `${name}.${kind}`);
  writeFileSync(target, Buffer.from(await answer.arrayBuffer()));
  console.log(`โหลดแล้ว: ${path.relative(process.cwd(), target)} (${p.license})
เปิด ${p.page} ดูสัญญาอีกครั้ง และอ่านเงื่อนไขที่ผู้ถ่ายเขียนเอง (บางคนขอให้ติดต่อก่อนลงโซเชียล ถ้าเจอให้เลือกภาพอื่น)
ใช้ได้แล้ววางบรรทัดนี้ใน src/data/credits.ts

  ${creditLine(name, p)}

ขั้นต่อไป: python scripts/remove_bg.py แล้วเพิ่มชิ้นใน src/data/pieces.ts ตามที่สคริปต์บอก`);
};

if (isMain(import.meta.url)) {
  const args = process.argv.slice(2);
  try {
    if (args[0] === '--get' && args.length === 3) await take(args[1], args[2]);
    else if (args.length && !args.some((a) => a.startsWith('--'))) await search(args.join(' '));
    else throw new Error('ใช้: npm run photos -- "คำค้นภาษาอังกฤษ"  หรือ  npm run photos -- --get <หมายเลข> <ชื่อชิ้น>');
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
