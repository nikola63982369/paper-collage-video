// Makes storyboard.json, assets_manifest.json and CREDITS.md from the code in src/data
//   node scripts/export_storyboard.mjs           writes the files
//   node scripts/export_storyboard.mjs --check   checks that the files match the code, and writes nothing
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { textsOf } from './facts.mjs';
import { ROOT, isMain, loadTs } from './load_ts.mjs';

/** Link to the license (your own pictures, pictures used with permission and AI pictures have no license page) */
const licenseUrl = (license) =>
  license.startsWith('CC BY ') ? `https://creativecommons.org/licenses/by/${license.slice(6)}/`
  : license === 'CC0' ? 'https://creativecommons.org/publicdomain/zero/1.0/'
  : license === 'PDM' ? 'https://creativecommons.org/publicdomain/mark/1.0/'
  : null;
const LICENSE_NAME = { OWN: 'own picture', PERMISSION: 'used with permission', AI: 'made with AI' };
/** Name of the source site, as written in the credits */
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
    throw new Error(`facts.json can't be read (usually a missing or extra comma): ${error.message}`);
  }
};

/** Reads the project's data (kept apart from the part that writes files, so the tests can use other data) */
const loadProject = async () => ({
  ...(await loadTs('src/data/storyboard.ts')),
  PIECES: (await loadTs('src/data/pieces.ts')).PIECES,
  CREDITS: (await loadTs('src/data/credits.ts')).CREDITS,
  FACTS: readFacts(),
});

/** Names of all the pictures the clip uses, including the flower wipe that is chosen for it */
const usedNames = (scenes, wrapper, wipeOf) => {
  const names = new Set(scenes.map(wipeOf).filter(Boolean).map(stem));
  JSON.stringify([scenes, wrapper], (_, v) => (typeof v === 'string' && v.startsWith('assets/') && names.add(stem(v)), v));
  return names;
};

/** Library pieces whose file is now another picture, while pieces.ts doesn't say where it comes from (the credits would wrongly call it drawn with code) */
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
    `No longer the library's own pictures: ${replaced.join(', ')}. Say where they come from. Add to src/data/pieces.ts:`,
    ...replaced.map((name) => `  ${name}: { kind: '${DRAWN[name].kind}', prompt: 'describe the picture in English', from: ['${name}'] },`),
    'then add the owner to src/data/credits.ts (leave out "from" if you drew the picture with code)',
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
    if (!piece) throw new Error(`"${stem(src)}" isn't in src/data/pieces.ts. Add it there with a description and its source first`);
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
      if (!c) throw new Error(`No credit for the source picture "${k}" in src/data/credits.ts`);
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
      currentSource: piece.from ? madeFrom(piece) : 'drawn with code',
    };
  };
  const unique = (list) => [...new Set(list)];
  const manifest = {
    howTo: [
      'Every picture already has a file that works. Use this list when you want to generate or take a new one in its place',
      '1) Copy the prompt and generate the picture (no lettering in it, because all text is added with code)',
      '2) Save the picture under the name in saveAs',
      '3) Run python scripts/remove_bg.py. It removes the background, adds a torn paper edge and replaces the old file at the same size',
      'Show real things (a shop, a product, a person, a place) with real photos. If you use a generated picture or some other picture instead, set standIn in pieces.ts and add an "Illustration" sticker ("ภาพประกอบ" in a Thai clip)',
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
  // A clip with Thai text also gets its short version in Thai, ready to paste under the clip
  const thai = /[\u0E00-\u0E7F]/.test([TITLE, ...SCENES.flatMap(textsOf)].join(' '));
  const shortTitle = (title) => (title.length > 48 ? `${title.slice(0, 46).trimEnd()}…` : title);
  const sites = unique(attribution.map((c) => siteOf(c.page)));
  const byLicense = licences.map((l) => `${l}: ${unique(attribution.filter((c) => c.license === l).map(by)).join(', ')}`);
  const changed = '(background removed, recolored, paper edge added)';
  const shortCredit = [
    `Some source pictures from ${sites.join(' and ')} ${changed}`,
    ...byLicense,
    `License: ${licences.map(licenseUrl).join(' and ')}`,
  ].join('\n');
  const thaiCredit = [
    `ภาพต้นทางบางส่วนจาก ${sites.join(' และ ')} (ตัดพื้นหลัง ปรับสี และใส่ขอบกระดาษแล้ว)`,
    ...byLicense,
    `สัญญาอนุญาต ${licences.map(licenseUrl).join(' และ ')}`,
  ].join('\n');
  const fullCredit = [
    `Source pictures from ${sites.join(' and ')} ${changed}`,
    ...licences.flatMap((l) => [
      '',
      `${l} ${licenseUrl(l)}`,
      ...attribution.filter((c) => c.license === l).map((c) => `• "${shortTitle(c.title)}" by ${by(c)} ${c.page}`),
    ]),
  ].join('\n');
  const standIns = unique(usedPieces.map(([, p]) => p.standIn).filter(Boolean));

  const sections = [
    `# Credits for pictures, fonts and sound

This file is made from \`src/data/credits.ts\`, \`src/data/pieces.ts\` and \`facts.json\`. Run \`npm run storyboard\` to update it.`,
    attribution.length === 0
      ? `## Text to paste

No picture in this clip requires a credit. You can post it as it is.`
      : `## Text to paste

Pictures under CC BY may be used commercially. Every time you publish the clip, you have to name the photographer, link to the license and the picture, and say that you changed it.
CC0 and PDM pictures (public domain) don't require a credit.

### Short version, for a TikTok or Reels caption

The short version has no links to the pictures, so also put the full version somewhere people can open it, such as a pinned comment or a web page linked from your profile.

\`\`\`text
${shortCredit}
\`\`\`${thai ? `

In Thai:

\`\`\`text
${thaiCredit}
\`\`\`` : ''}

### Full version, for a YouTube description or a web page

\`\`\`text
${fullCredit}
\`\`\``,
    rows.length > 0 && `## Source photos and drawings

Every picture was changed: background removed, recolored, and a halftone pattern or a torn paper edge added.

| Picture | Made by | License | Used in |
|---|---|---|---|
${rows.join('\n')}`,
    standIns.length > 0 && `## Stand-in pictures

These pictures don't show the real thing the clip talks about:

${standIns.map((t) => `- ${t}`).join('\n')}

The clip shows the label ${thai ? '"ภาพประกอบ" (Thai for "illustration")' : '"Illustration"'} whenever one of them appears.`,
    FACTS.length > 0 && `## Sources for the facts in the clip

${FACTS.map((f) => `- ${f.claim} (${/^https?:/.test(f.source) ? link('source', f.source) : f.source}, checked ${f.checked})`).join('\n')}`,
    `## Fonts

- Noto Sans Thai and Trirong, SIL Open Font License 1.1 (the license text is in \`public/fonts/\`)`,
    `## Sound and drawn pieces

- Music: ${AUDIO.musicSrc ? (AUDIO.musicCredit ?? 'synthesized with `scripts/make_sfx.py`, so nothing in it belongs to anyone else') : 'none'}
${AUDIO.voiceSrc ? `- Voiceover: a file added by the maker of the clip (\`${AUDIO.voiceSrc}\`)\n` : ''}- Sound effects: synthesized with \`scripts/make_sfx.py\`, so nothing in them belongs to anyone else
- Pieces drawn with code: ${usedPieces.filter(([, p]) => !p.from).map(([name]) => name).join(', ')}, and the paper texture over the whole clip`,
  ];
  const credits = `${sections.filter(Boolean).join('\n\n')}\n`;
  return { 'storyboard.json': json(storyboard), 'assets_manifest.json': json(manifest), 'CREDITS.md': credits };
};

/** Exported files that no longer match the code. CRLF line endings that git makes on Windows don't count */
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
    if (check && stale.length) throw new Error(`Out of date: ${stale.join(', ')}. Run npm run storyboard`);
    console.log(check ? 'storyboard.json, assets_manifest.json and CREDITS.md match the code' : 'Wrote storyboard.json, assets_manifest.json and CREDITS.md');
  } catch (error) {
    console.error(error.message);
    if (error instanceof TypeError) console.error('A field is missing or has the wrong type. npm run typecheck shows the line');
    process.exitCode = 1;
  }
}
