// สร้าง storyboard.json, assets_manifest.json และ CREDITS.md จากโค้ดในโฟลเดอร์ src/data
//   node scripts/export_storyboard.mjs           เขียนไฟล์
//   node scripts/export_storyboard.mjs --check   ตรวจว่าไฟล์ตรงกับโค้ดล่าสุด (ไม่เขียนทับ)
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { textsOf } from './facts.mjs';
import { ROOT, isMain, loadTs } from './load_ts.mjs';

/** ลิงก์ของสัญญา (ภาพของเราเอง ภาพที่ขออนุญาตแล้ว และภาพ AI ไม่มีหน้าสัญญา) */
const licenseUrl = (license) =>
  license.startsWith('CC BY ') ? `https://creativecommons.org/licenses/by/${license.slice(6)}/`
  : license === 'CC0' ? 'https://creativecommons.org/publicdomain/zero/1.0/'
  : license === 'PDM' ? 'https://creativecommons.org/publicdomain/mark/1.0/'
  : null;
const LICENSE_NAME = { OWN: 'ภาพของเจ้าของคลิป', PERMISSION: 'ได้รับอนุญาตจากเจ้าของ', AI: 'เจนด้วย AI' };
/** เว็บต้นทางที่ใช้ในข้อความเครดิต */
const siteOf = (page) => {
  const host = new URL(page).hostname.replace(/^www\./, '');
  return { 'flickr.com': 'Flickr', 'commons.wikimedia.org': 'Wikimedia Commons' }[host] ?? host;
};
const TOKEN = { bg: 'bgSuffix', fg: 'fgCutoutSuffix', prop: 'propSuffix', wipe: 'wipeSuffix', photo: 'photoSuffix' };

const stem = (src) => path.basename(src).replace(/\.\w+$/, '');
const round = (n) => Math.round(n * 1000) / 1000;
const json = (value) => `${JSON.stringify(value, null, 2)}\n`;

const cameraOf = (scene) => {
  const { camera: c } = scene;
  const move = c.scaleTo >= c.scaleFrom ? 'PUSH_IN' : 'PULL_OUT';
  return { type: scene.isFlatLay ? `OVERHEAD_${move}` : move, ...c, jitterEnabled: true };
};

const transitionOf = (scene, frames) => {
  const [, axis] = scene.transitionOut.match(/^WHIP_PAN_(\w+)$/) ?? [];
  if (axis) return { type: /LEFT|RIGHT/.test(axis) ? 'WHIP_PAN_H' : 'WHIP_PAN_V', direction: axis, durationFrames: frames };
  if (scene.transitionOut === 'ZOOM_PUSH') return { type: 'ZOOM_PUSH_BLUR', direction: 'IN', durationFrames: frames };
  if (scene.transitionOut === 'BOTANICAL_WIPE') return { type: 'BOTANICAL_WIPE', direction: 'UP', durationFrames: frames };
  return { type: 'SMASH_CUT', direction: null, durationFrames: 0 };
};

const readFacts = () => {
  try {
    return JSON.parse(readFileSync(path.join(ROOT, 'facts.json'), 'utf8')).facts;
  } catch (error) {
    throw new Error(`facts.json เขียนผิดรูปแบบ (มักเป็นลูกน้ำขาดหรือเกิน): ${error.message}`);
  }
};

/** อ่านข้อมูลของโปรเจกต์ (แยกจากส่วนเขียนไฟล์ เพื่อให้ทดสอบกับข้อมูลชุดอื่นได้) */
const loadProject = async () => ({
  ...(await loadTs('src/data/storyboard.ts')),
  PIECES: (await loadTs('src/data/pieces.ts')).PIECES,
  CREDITS: (await loadTs('src/data/credits.ts')).CREDITS,
  FACTS: readFacts(),
});

/** ชื่อภาพทุกชิ้นที่คลิปใช้ รวมดอกไม้ปาดฉากที่ระบบเลือกให้ */
const usedNames = (scenes, wrapper, wipeOf) => {
  const names = new Set(scenes.map(wipeOf).filter(Boolean).map(stem));
  JSON.stringify([scenes, wrapper], (_, v) => (typeof v === 'string' && v.startsWith('assets/') && names.add(stem(v)), v));
  return names;
};

/** ชิ้นในคลังที่ไฟล์ถูกแทนด้วยภาพอื่นแล้ว แต่ pieces.ts ยังไม่บอกที่มา (เครดิตจะเขียนผิดว่าวาดด้วยโค้ด) */
export const replacedPieces = (names, PIECES, DRAWN, { made, assets }) =>
  [...names].filter((name) => {
    const file = path.join(assets, `${name}.webp`);
    return made[name] && JSON.stringify(PIECES[name]) === JSON.stringify(DRAWN[name]) && existsSync(file)
      && createHash('sha256').update(readFileSync(file)).digest('hex').slice(0, 16) !== made[name];
  });

const refuseReplaced = async () => {
  const { SCENES, WRAPPER_CONFIG, PIECES } = await loadProject();
  const { DRAWN } = await loadTs('src/data/drawn.ts');
  const { wipeOf } = await loadTs('src/utils/timeline.ts');
  const made = JSON.parse(readFileSync(path.join(ROOT, 'scripts', 'drawn.json'), 'utf8'));
  const replaced = replacedPieces(usedNames(SCENES, WRAPPER_CONFIG, wipeOf), PIECES, DRAWN, { made, assets: path.join(ROOT, 'public', 'assets') });
  if (replaced.length === 0) return;
  throw new Error([
    `ภาพ ${replaced.join(', ')} ไม่ใช่ภาพในคลังแล้ว ต้องบอกที่มา เพิ่มใน src/data/pieces.ts:`,
    ...replaced.map((name) => `  ${name}: { kind: '${DRAWN[name].kind}', prompt: 'บรรยายภาพเป็นภาษาอังกฤษ', from: ['${name}'] },`),
    'แล้วใส่เจ้าของภาพใน src/data/credits.ts (ถ้าวาดเองด้วยโค้ด ไม่ต้องมี from)',
  ].join('\n'));
};

export const buildFiles = async (project) => {
  const { TITLE, SCENES, WRAPPER_CONFIG, AUDIO, PIECES, CREDITS, FACTS } = project ?? (await loadProject());
  const { STYLE_TOKENS } = await loadTs('src/config/style.ts');
  const { THEME } = await loadTs('src/config/theme.ts');
  const { computeTimeline, transitionFramesOf, wipeOf } = await loadTs('src/utils/timeline.ts');
  const { heroColorOf } = await loadTs('src/utils/heroSize.ts');
  const { items, totalFrames } = computeTimeline(SCENES);
  const { fps, posterizeFps } = THEME.timing;

  const pieceOf = (src) => {
    const piece = PIECES[stem(src)];
    if (!piece) throw new Error(`ไม่มี "${stem(src)}" ใน src/data/pieces.ts เพิ่มชื่อนี้พร้อมคำบรรยายและที่มาก่อน`);
    return piece;
  };
  const shortPrompt = (src) => `${pieceOf(src).prompt}, {{${TOKEN[pieceOf(src).kind]}}}`;

  // ---------------------------------------------------------------- storyboard.json
  const scenes = items.map(({ scene: s, from, durationInFrames }) => ({
    id: s.id,
    startSec: round(from / fps),
    endSec: round((from + durationInFrames) / fps),
    startFrame: from,
    endFrame: from + durationInFrames,
    ...(s.isFlashBeat && { flashBeat: true }),
    ...(s.isFlatLay && { flatLay: true }),
    voiceover: s.voiceover,
    heroWord: s.heroWord ?? s.newspaper?.headline.replace('\n', ' ') ?? null,
    heroWordColor: s.heroWord ? heroColorOf(s) : null,
    heroWordYPercent: s.heroWordYPercent ?? null,
    subtitle: s.subtitleTop ?? null,
    label: s.subtitleBottom ?? null,
    stickers: (s.stickers ?? []).map((t) => t.text),
    camera: cameraOf(s),
    layers: {
      bgPlate: { file: s.bgSrc, prompt: shortPrompt(s.bgSrc) },
      midground: s.midgroundSrc
        ? { file: s.midgroundSrc, driftX: s.midgroundDriftX ?? 0, prompt: shortPrompt(s.midgroundSrc) }
        : null,
      fgSubject: s.fgSrc
        ? {
            file: s.fgSrc,
            entryAnimation: s.fgEntry ?? 'NONE',
            tornPaperBorder: true,
            scale: s.fgScale ?? 1,
            yOffsetPercent: s.fgBottomPercent ?? 0,
            prompt: shortPrompt(s.fgSrc),
          }
        : null,
      ...(s.newspaper && {
        newspaper: {
          sheet: s.newspaper.sheetSrc,
          photo: s.newspaper.photoSrc,
          headline: s.newspaper.headline,
          kicker: s.newspaper.kicker,
          caption: s.newspaper.photoCaption,
          columns: s.newspaper.columns,
        },
      }),
      props: (s.props ?? []).map((p) => ({
        file: p.src,
        xPercent: p.xPercent,
        yPercent: p.yPercent,
        floatAmp: p.floatAmp ?? 0,
        rotateDeg: p.rotateDeg ?? 0,
        ...(p.texts && { text: p.texts.map((t) => t.text.replace('\n', ' ')).join(' ') }),
        prompt: shortPrompt(p.src),
      })),
      ...(wipeOf(s) && { wipe: { file: wipeOf(s), prompt: shortPrompt(wipeOf(s)) } }),
    },
    transitionOut: transitionOf(s, transitionFramesOf(s)),
    sfx: (s.sfx ?? []).map((c) => ({ file: c.src, atSec: round(c.atFrame / fps), volume: c.volume })),
  }));
  const storyboard = {
    project: {
      title: TITLE,
      preset: 'PAPER_COLLAGE',
      wrapperMode: WRAPPER_CONFIG.mode,
      resolution: { width: 1080, height: 1920 },
      fps,
      posterizeFps,
      totalDurationSec: round(totalFrames / fps),
    },
    audio: { bed: AUDIO.bedSrc, bedVolume: AUDIO.bedVolume, music: AUDIO.musicSrc, musicVolume: AUDIO.musicVolume, ...(AUDIO.voiceSrc && { voice: AUDIO.voiceSrc, voiceVolume: AUDIO.voiceVolume ?? 1 }), bpm: (60 * fps) / THEME.timing.beatFrames },
    globalStyleTokens: STYLE_TOKENS,
    scenes,
  };

  // ---------------------------------------------------------------- assets_manifest.json
  const madeFrom = (piece) =>
    (piece.from ?? []).map((k) => {
      const c = CREDITS[k];
      if (!c) throw new Error(`ไม่มีเครดิตของภาพต้นทาง "${k}" ใน src/data/credits.ts`);
      return [`${c.author} (${LICENSE_NAME[c.license] ?? c.license})`, c.page].filter(Boolean).join(' ');
    });
  const asset = (src) => {
    const piece = pieceOf(src);
    const removeBackground = !['bg', 'photo'].includes(piece.kind);
    return {
      file: src,
      saveAs: `raw_fg/${stem(src)}.png`,
      removeBackground,
      prompt: `${piece.prompt}, ${STYLE_TOKENS[TOKEN[piece.kind]]}`,
      currentSource: piece.from ? madeFrom(piece) : 'วาดด้วยโค้ด',
    };
  };
  const unique = (list) => [...new Set(list)];
  const manifest = {
    howTo: [
      'ภาพทุกชิ้นมีไฟล์ใช้งานจริงอยู่แล้ว ใช้ไฟล์นี้เมื่ออยากเจนหรือถ่ายภาพใหม่มาแทน',
      '1) คัดลอก prompt ไปเจนภาพ (ห้ามมีตัวหนังสือในภาพ ตัวหนังสือทั้งหมดวางด้วยโค้ด)',
      '2) บันทึกภาพตามชื่อใน saveAs',
      '3) รัน python scripts/remove_bg.py สคริปต์จะลบพื้นหลัง ใส่ขอบกระดาษฉีก แล้ววางแทนไฟล์เดิมในขนาดเดิมให้',
      'ของจริง (ร้าน สินค้า คน สถานที่) ควรใช้ภาพถ่ายจริง ถ้าใช้ภาพที่เจนหรือภาพอื่นแทน ให้ใส่ standIn ใน pieces.ts และติดป้าย "ภาพประกอบ"',
    ],
    globalStyleTokens: STYLE_TOKENS,
    scenes: SCENES.map((s) => ({
      id: s.id,
      bg_plate: asset(s.bgSrc),
      midground: s.midgroundSrc ? asset(s.midgroundSrc) : null,
      fg_subject: s.fgSrc ? asset(s.fgSrc) : null,
      props: unique([...(s.newspaper ? [s.newspaper.sheetSrc, s.newspaper.photoSrc] : []), ...(s.props ?? []).map((p) => p.src)]).map(asset),
      ...(wipeOf(s) && { wipe: asset(wipeOf(s)) }),
    })),
    wrapper: [WRAPPER_CONFIG.backdropSrc, WRAPPER_CONFIG.beforeSketchSrc].filter(Boolean).map(asset),
  };

  // ---------------------------------------------------------------- CREDITS.md
  const usedFiles = usedNames(SCENES, WRAPPER_CONFIG, wipeOf);
  const usedPieces = Object.entries(PIECES).filter(([name]) => usedFiles.has(name));
  const usedIn = {};
  for (const [name, piece] of usedPieces) for (const k of piece.from ?? []) (usedIn[k] ??= []).push(name);
  const photos = Object.entries(CREDITS).filter(([k]) => usedIn[k]);

  const cell = (text) => text.replaceAll('|', '\\|');
  const link = (text, url) => (url ? `[${text}](${url})` : text);
  const by = (c) => (c.website ? `${c.author} (${c.website})` : c.author);
  const rows = photos.map(([k, c]) =>
    `| ${link(cell(c.title), c.page)} | ${cell(by(c))} | ${link(LICENSE_NAME[c.license] ?? c.license, licenseUrl(c.license))} | ${usedIn[k].join(', ')} |`);
  const attribution = photos.map(([, c]) => c).filter((c) => c.license.startsWith('CC BY'));
  const licences = unique(attribution.map((c) => c.license)).sort();
  // คลิปที่ไม่มีภาษาไทยเลยได้ข้อความเครดิตเป็นอังกฤษ จะได้วางใต้คลิปได้ทันที
  const thai = /[\u0E00-\u0E7F]/.test([TITLE, ...SCENES.flatMap(textsOf)].join(' '));
  const shortTitle = (title) => (title.length > 48 ? `${title.slice(0, 46).trimEnd()}…` : title);
  const and = thai ? ' และ ' : ' and ';
  const sites = unique(attribution.map((c) => siteOf(c.page))).join(and);
  const changed = thai ? '(ตัดพื้นหลัง ปรับสี และใส่ขอบกระดาษแล้ว)' : '(background removed, recoloured, paper edge added)';
  const shortCredit = [
    `${thai ? 'ภาพต้นทางบางส่วนจาก' : 'Some source pictures from'} ${sites} ${changed}`,
    ...licences.map((l) => `${l}: ${unique(attribution.filter((c) => c.license === l).map(by)).join(', ')}`),
    `${thai ? 'สัญญาอนุญาต' : 'Licence:'} ${licences.map(licenseUrl).join(and)}`,
  ].join('\n');
  const fullCredit = [
    `${thai ? 'ภาพต้นทางจาก' : 'Source pictures from'} ${sites} ${changed}`,
    ...licences.flatMap((l) => [
      '',
      `${l} ${licenseUrl(l)}`,
      ...attribution.filter((c) => c.license === l).map((c) => `• ${thai ? `${shortTitle(c.title)} โดย` : `"${shortTitle(c.title)}" by`} ${by(c)} ${c.page}`),
    ]),
  ].join('\n');
  const standIns = unique(usedPieces.map(([, p]) => p.standIn).filter(Boolean));

  const sections = [
    `# เครดิตภาพ ฟอนต์ และเสียง

ไฟล์นี้สร้างอัตโนมัติจาก \`src/data/credits.ts\`, \`src/data/pieces.ts\` และ \`facts.json\` (รัน \`npm run storyboard\`)`,
    attribution.length === 0
      ? `## ข้อความพร้อมวาง

คลิปนี้ไม่มีภาพที่บังคับให้เครดิต โพสต์ได้เลย`
      : `## ข้อความพร้อมวาง

ภาพสัญญา CC BY ใช้เชิงพาณิชย์ได้ แต่ทุกครั้งที่เผยแพร่ต้องบอกชื่อผู้ถ่าย ลิงก์สัญญา ที่มาของภาพ และบอกว่าดัดแปลงแล้ว
ส่วนภาพ CC0 กับ PDM (สาธารณสมบัติ) ไม่บังคับ

### แบบสั้น สำหรับแคปชัน TikTok หรือ Reels

วางแบบเต็มไว้ในหน้าที่คนเปิดดูได้ด้วย เช่น คอมเมนต์ปักหมุด หรือหน้าเว็บที่ลิงก์จากโปรไฟล์ เพราะแบบสั้นไม่มีลิงก์ของแต่ละภาพ

\`\`\`text
${shortCredit}
\`\`\`

### แบบเต็ม สำหรับคำอธิบายคลิป YouTube หรือหน้าเว็บ

\`\`\`text
${fullCredit}
\`\`\``,
    rows.length > 0 && `## ภาพถ่ายและภาพวาดต้นทาง

ทุกภาพถูกดัดแปลง: ตัดพื้นหลัง ปรับสี ใส่ลายฮาล์ฟโทนหรือขอบกระดาษฉีก

| ภาพ | ผู้สร้าง | สัญญาอนุญาต | ใช้ในชิ้น |
|---|---|---|---|
${rows.join('\n')}`,
    standIns.length > 0 && `## ภาพประกอบที่ไม่ใช่ของจริงที่คลิปพูดถึง

${standIns.map((t) => `- ${t}`).join('\n')}

ในคลิปมีป้าย "ภาพประกอบ" กำกับทุกครั้งที่ภาพเหล่านี้ปรากฏ`,
    FACTS.length > 0 && `## ที่มาของข้อมูลในคลิป

${FACTS.map((f) => `- ${f.claim} (${/^https?:/.test(f.source) ? link('ที่มา', f.source) : f.source}, ตรวจ ${f.checked})`).join('\n')}`,
    `## ฟอนต์

- Noto Sans Thai และ Trirong สัญญา SIL Open Font License 1.1 (ตัวสัญญาอยู่ใน \`public/fonts/\`)`,
    `## เสียงและส่วนที่วาดด้วยโค้ด

- เพลง: ${AUDIO.musicSrc ? (AUDIO.musicCredit ?? 'สังเคราะห์ด้วย `scripts/make_sfx.py` ไม่มีเสียงของผู้อื่น') : 'ไม่มี'}
${AUDIO.voiceSrc ? `- เสียงพากย์: ไฟล์ที่ผู้ทำคลิปใส่เอง (\`${AUDIO.voiceSrc}\`)\n` : ''}- เสียงประกอบ: สังเคราะห์ด้วย \`scripts/make_sfx.py\` ไม่มีเสียงของผู้อื่น
- ชิ้นที่วาดด้วยโค้ด: ${usedPieces.filter(([, p]) => !p.from).map(([name]) => name).join(', ')} และเนื้อกระดาษที่ทับทั้งคลิป`,
  ];
  const credits = `${sections.filter(Boolean).join('\n\n')}\n`;
  return { 'storyboard.json': json(storyboard), 'assets_manifest.json': json(manifest), 'CREDITS.md': credits };
};

/** ไฟล์ที่ส่งออกไว้แล้วไม่ตรงกับโค้ด ไม่นับ CRLF ที่ git บน Windows แปลงให้ */
export const staleFiles = (files, root = ROOT) =>
  Object.entries(files).flatMap(([name, content]) => {
    const file = path.join(root, name);
    return existsSync(file) && readFileSync(file, 'utf8').replaceAll('\r\n', '\n') === content ? [] : [name];
  });

if (isMain(import.meta.url)) {
  const check = process.argv.includes('--check');
  try {
    await refuseReplaced();
    const files = await buildFiles();
    const stale = staleFiles(files);
    if (!check) for (const name of stale) writeFileSync(path.join(ROOT, name), files[name]);
    if (check && stale.length) throw new Error(`ไฟล์ไม่ตรงกับโค้ดล่าสุด: ${stale.join(', ')} ให้รัน npm run storyboard`);
    console.log(check ? 'storyboard.json, assets_manifest.json, CREDITS.md ตรงกับโค้ด' : 'เขียน storyboard.json, assets_manifest.json, CREDITS.md แล้ว');
  } catch (error) {
    console.error(error.message);
    if (error instanceof TypeError) console.error('ข้อมูลบางช่องขาดหรือผิดชนิด รัน npm run typecheck จะบอกบรรทัดที่ผิด');
    process.exitCode = 1;
  }
}
