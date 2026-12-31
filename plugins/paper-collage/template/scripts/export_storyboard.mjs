// Makes storyboard.json, assets_manifest.json and CREDITS.md from the code in src/data
//   node scripts/export_storyboard.mjs           writes the files
//   node scripts/export_storyboard.mjs --check   checks that the files match the code, and writes nothing
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { textsOf } from './facts.mjs';
import { ROOT, isMain, loadTs } from './load_ts.mjs';
import { fingerprint } from './root.mjs';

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
const isClip = (src) => /\.(mp4|webm)$/i.test(src ?? '');
const round = (n) => Math.round(n * 1000) / 1000;
const json = (value) => `${JSON.stringify(value, null, 2)}\n`;

/** What each look calls itself, and what happened to the pictures in it */
const LOOK_WORDS = {
  paper: {
    preset: 'PAPER_COLLAGE',
    replace: 'It removes the background, adds a torn paper edge and replaces the old file at the same size',
    changed: '(background removed, recolored, paper edge added)',
    changedThai: '(ตัดพื้นหลัง ปรับสี และใส่ขอบกระดาษแล้ว)',
    everyPicture: 'background removed, recolored, and a halftone pattern or a torn paper edge added',
    overall: 'the paper texture',
  },
  anime: {
    preset: 'ANIME_2_5D',
    replace: 'It removes the background and replaces the old file at the same size',
    changed: '(background removed, recolored)',
    changedThai: '(ตัดพื้นหลังและปรับสีแล้ว)',
    everyPicture: 'background removed and recolored',
    overall: 'the film grain',
  },
};

const cameraOf = (scene, trembles) => {
  const { camera: c } = scene;
  const move = c.scaleTo >= c.scaleFrom ? 'PUSH_IN' : 'PULL_OUT';
  return { type: scene.isFlatLay ? `OVERHEAD_${move}` : move, ...c, jitterEnabled: trembles };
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

/** The kit's own sounds. scripts/make_sfx.py writes down the fingerprint of every file it makes, so a song saved under one of those names isn't taken for ours. A missing file is nobody else's either, and npm test says that it's missing */
export const kitSounds = (root = ROOT) => {
  const made = JSON.parse(readFileSync(path.join(root, 'scripts', 'sounds.json'), 'utf8'));
  const fileOf = (name) => path.join(root, 'public', 'sfx', `${name}.wav`);
  return new Set(Object.keys(made).filter((name) => !existsSync(fileOf(name)) || fingerprint(fileOf(name)) === made[name]).map((name) => `sfx/${name}.wav`));
};

/** Reads the project's data (kept apart from the part that writes files, so the tests can use other data) */
const loadProject = async () => ({
  ...(await loadTs('src/data/storyboard.ts')),
  PIECES: (await loadTs('src/data/pieces.ts')).PIECES,
  CREDITS: (await loadTs('src/data/credits.ts')).CREDITS,
  VOICES: (await loadTs('src/utils/voice.ts')).VOICES,
  FACTS: readFacts(),
  KIT_SOUNDS: kitSounds(),
});

/** Every picture the clip uses, including the flower wipe that is chosen for it */
const usedPictures = (scenes, wrapper, wipeOf) => {
  const found = new Set(scenes.map(wipeOf).filter(Boolean));
  JSON.stringify([scenes, wrapper], (_, v) => (typeof v === 'string' && v.startsWith('assets/') && found.add(v), v));
  const pictures = [...found];
  // This comes before any question about sources, or the answer for cup.jpg would also go to the library's cup.webp
  for (const src of pictures) {
    const twin = pictures.find((other) => other !== src && stem(other) === stem(src));
    if (twin) throw new Error(`${src} and ${twin} have the same name, so src/data/pieces.ts has room for the source of only one. Give ${src === `assets/${stem(src)}.webp` ? twin : src} a new name`);
  }
  return pictures;
};

/** Names of library pieces that now stand for another picture, while pieces.ts doesn't say where it comes from (the credits would wrongly call it drawn with code) */
export const replacedPieces = (pictures, PIECES, DRAWN, { made, assets }) =>
  [...new Set(pictures.filter((src) => {
    const name = stem(src);
    if (!DRAWN[name] || JSON.stringify(PIECES[name]) !== JSON.stringify(DRAWN[name])) return false;
    if (src !== `assets/${name}.webp`) return true; // star.jpg isn't the library's star.webp
    const file = path.join(assets, `${name}.webp`);
    return Boolean(made[name]) && existsSync(file) && fingerprint(file) !== made[name];
  }).map(stem))];

const refuseReplaced = async () => {
  const { SCENES, WRAPPER_CONFIG, PIECES } = await loadProject();
  const { DRAWN } = await loadTs('src/data/drawn.ts');
  const { wipeOf } = await loadTs('src/utils/timeline.ts');
  const made = JSON.parse(readFileSync(path.join(ROOT, 'scripts', 'drawn.json'), 'utf8'));
  const replaced = replacedPieces(usedPictures(SCENES, WRAPPER_CONFIG, wipeOf), PIECES, DRAWN, { made, assets: path.join(ROOT, 'public', 'assets') });
  if (replaced.length === 0) return;
  throw new Error([
    `No longer the library's own pictures: ${replaced.join(', ')}. Say where they come from. Add to src/data/pieces.ts:`,
    ...replaced.map((name) => `  ${name}: { kind: '${DRAWN[name].kind}', prompt: 'describe the picture in English', from: ['${name}'] },`),
    'then add the owner to src/data/credits.ts (leave out "from" if you drew the picture with code)',
  ].join('\n'));
};

export const buildFiles = async (project) => {
  const { TITLE, FILM, SCENES, WRAPPER_CONFIG, AUDIO, PIECES, CREDITS, FACTS, KIT_SOUNDS, VOICES = {} } = project ?? (await loadProject());
  const look = FILM?.look ?? 'paper'; // a storyboard from before there were looks has no FILM
  const words = LOOK_WORDS[look];
  const STYLE_TOKENS = (await loadTs('src/config/style.ts')).STYLE_TOKENS[look];
  const { LOOKS } = await loadTs('src/config/looks.ts');
  const { layersOf } = await loadTs('src/utils/effects.ts');
  const { THEME } = await loadTs('src/config/theme.ts');
  const { computeTimeline, transitionFramesOf, wipeOf } = await loadTs('src/utils/timeline.ts');
  const { heroColorOf } = await loadTs('src/utils/heroSize.ts');
  const { voiceLines } = await loadTs('src/utils/voice.ts');
  const { items, totalFrames } = computeTimeline(SCENES);
  const lines = voiceLines(items, VOICES);
  const voiceSrc = AUDIO.voiceSrc ?? (lines.length ? 'voice/' : undefined);
  const { fps, posterizeFps } = THEME.timing;

  const pieceOf = (src) => {
    // The credits look up only pictures in this folder, so a photo anywhere else would go out without its owner's name
    if (!src.startsWith('assets/')) throw new Error(`"${src}" isn't in public/assets/. Put the picture there and write its path as assets/${path.basename(src)}`);
    const piece = PIECES[stem(src)];
    if (!piece) throw new Error(`"${stem(src)}" isn't registered yet. For a piece from the library, check the spelling in src/data/drawn.ts. If you drew it with scripts/draw_pieces.py, add it to that file with a description. Add any other picture to src/data/pieces.ts with a description and its source`);
    if (piece.from?.length === 0) throw new Error(`The picture "${stem(src)}" has an empty "from" in its entry, so nobody gets credit for it. Write the name of its source there, as listed in src/data/credits.ts, or leave out "from" if you drew the picture with code`);
    return piece;
  };
  const tokenOf = (src) => (isClip(src) && !['bg', 'photo'].includes(pieceOf(src).kind) ? 'clipSuffix' : TOKEN[pieceOf(src).kind]);
  const shortPrompt = (src) => `${pieceOf(src).prompt}, {{${tokenOf(src)}}}`;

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
    ...lines.filter((l) => l.id === s.id).map((l) => ({ voice: { file: l.voice.file, startFrame: l.from, endFrame: l.to } }))[0],
    heroWord: s.heroWord ?? s.newspaper?.headline.replace('\n', ' ') ?? null,
    heroWordColor: s.heroWord ? heroColorOf(s, look) : null,
    heroWordYPercent: s.heroWordYPercent ?? null,
    subtitle: s.subtitleTop ?? null,
    label: s.subtitleBottom ?? null,
    stickers: (s.stickers ?? []).map((t) => t.text),
    ...(s.marks && { marks: s.marks.map(({ id, kind }) => ({ id, kind })) }),
    camera: cameraOf(s, LOOKS[look].trembles),
    layers: {
      bgPlate: { file: s.bgSrc, prompt: shortPrompt(s.bgSrc) },
      midground: s.midgroundSrc
        ? { file: s.midgroundSrc, driftX: s.midgroundDriftX ?? 0, prompt: shortPrompt(s.midgroundSrc) }
        : null,
      fgSubject: s.fgSrc
        ? {
            file: s.fgSrc,
            entryAnimation: s.fgEntry ?? 'NONE',
            tornPaperBorder: look === 'paper',
            scale: s.fgScale ?? 1,
            yOffsetPercent: s.fgBottomPercent ?? 0,
            ...(s.fgLife?.drawings && { drawings: s.fgLife.drawings.count }),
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
        ...(p.drawings && { drawings: p.drawings.count }),
        ...(p.texts && { text: p.texts.map((t) => t.text.replace('\n', ' ')).join(' ') }),
        prompt: shortPrompt(p.src),
      })),
      ...(wipeOf(s) && { wipe: { file: wipeOf(s), prompt: shortPrompt(wipeOf(s)) } }),
    },
    ...((look !== 'paper' || s.fx) && { effects: s.fx ?? {} }),
    layerStack: layersOf(s, look).map((layer, z) => ({ z, ...layer })),
    transitionOut: transitionOf(s, transitionFramesOf(s)),
    sfx: (s.sfx ?? []).map((c) => ({ file: c.src, atSec: round(c.atFrame / fps), volume: c.volume })),
  }));
  const storyboard = {
    project: {
      title: TITLE,
      preset: words.preset,
      wrapperMode: WRAPPER_CONFIG.mode,
      resolution: { width: 1080, height: 1920 },
      fps,
      posterizeFps,
      totalDurationSec: round(totalFrames / fps),
    },
    audio: { bed: AUDIO.bedSrc, bedVolume: AUDIO.bedVolume, music: AUDIO.musicSrc, musicVolume: AUDIO.musicVolume, ...(voiceSrc && { voice: voiceSrc, voiceVolume: AUDIO.voiceVolume ?? 1 }), bpm: (60 * fps) / THEME.timing.beatFrames },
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
    const removeBackground = !isClip(src) && !['bg', 'photo'].includes(piece.kind);
    return {
      file: src,
      saveAs: `raw_fg/${isClip(src) ? path.basename(src) : `${stem(src)}.png`}`,
      removeBackground,
      prompt: `${piece.prompt}, ${STYLE_TOKENS[tokenOf(src)]}`,
      currentSource: piece.from ? madeFrom(piece) : 'drawn with code',
    };
  };
  const unique = (list) => [...new Set(list)];
  const manifest = {
    ...(look !== 'paper' && { look }), // tells remove_bg.py to leave out the paper edge
    howTo: [
      'Every picture already has a file that works. Use this list when you want to generate or take a new one in its place',
      '1) Copy the prompt and generate the picture (no lettering in it, because all text is added with code)',
      '2) Save the picture under the name in saveAs',
      `3) Run python scripts/remove_bg.py. ${words.replace}`,
      ...(usedPictures(SCENES, {}, wipeOf).some(isClip) ? ['For a clip (saveAs ends in .mp4 or .webm), step 3 is npm run clips. Any kind of clip will do, also a .mov from a phone. One that has to be see-through (.webm) can also be a ProRes 4444 .mov or a .gif, but not an .mp4'] : []),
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
  const pictures = usedPictures(SCENES, WRAPPER_CONFIG, wipeOf);
  const usedFiles = new Set(pictures.map(stem));
  const usedPieces = Object.entries(PIECES).filter(([name]) => usedFiles.has(name));
  // The pictures of the BEFORE / AFTER frame are always listed, because npm run render:workspace works with the same credits
  const inScenes = new Set(usedPictures(SCENES, {}, wipeOf).map(stem));
  const drawn = usedPieces.filter(([, p]) => !p.from).map(([name]) => name);
  const drawnInClip = drawn.filter((name) => inScenes.has(name));
  const drawnForFrame = drawn.filter((name) => !inScenes.has(name));
  const usedIn = {};
  for (const [name, piece] of usedPieces) for (const k of piece.from ?? []) (usedIn[k] ??= []).push(name);
  const photos = Object.entries(CREDITS).filter(([k]) => usedIn[k]);

  // Music and sounds that didn't come with the kit nearly always need a credit, so nobody may forget to say whose they are
  const fromElsewhere = (list) => unique(list.filter((src) => src && !KIT_SOUNDS.has(src)));
  const creditOf = (files, field) => {
    if (files.length === 0) return null;
    if (AUDIO[field]?.trim()) return AUDIO[field].trim();
    const [it, its] = files.length > 1 ? ['them', 'their'] : ['it', 'its'];
    throw new Error(`${files.join(', ')} didn't come with this kit, so the credits have to say who made ${it}. Add to AUDIO in src/data/storyboard.ts:
  ${field}: '"Title" by its owner, license, link',
If you made ${it} yourself, or ${its} owner asks for no credit, write that there instead`);
  };
  const effects = [AUDIO.bedSrc, ...SCENES.flatMap((s) => (s.sfx ?? []).map((c) => c.src))].filter(Boolean);
  const otherEffects = fromElsewhere(effects);
  const song = creditOf(fromElsewhere([AUDIO.musicSrc]), 'musicCredit');
  const sounds = creditOf(otherEffects, 'soundCredit');
  const soundLines = (music, other) => [song && `${music}: ${song}`, sounds && `${other}: ${sounds}`].filter(Boolean);

  const cell = (text) => text.replaceAll('|', '\\|');
  const link = (text, url) => (url ? `[${text}](${url})` : text);
  const by = (c) => (c.website ? `${c.author} (${c.website})` : c.author);
  /** For the texts to paste. There, "@name" would tag whoever has that name on the app, so the @ goes */
  const untagged = (text) => text.replace(/(^|[\s(])@(?=\S)/g, '$1');
  const rows = photos.map(([k, c]) =>
    `| ${link(cell(c.title), c.page)} | ${cell(by(c))} | ${link(LICENSE_NAME[c.license] ?? c.license, licenseUrl(c.license))} | ${usedIn[k].join(', ')} |`);
  const attribution = photos.map(([, c]) => c).filter((c) => c.license.startsWith('CC BY'));
  const licences = unique(attribution.map((c) => c.license)).sort();
  // A clip with Thai text also gets its short version in Thai, ready to paste under the clip
  const thai = /[\u0E00-\u0E7F]/.test([TITLE, ...SCENES.flatMap(textsOf)].join(' '));
  const shortTitle = (title) => (title.length > 48 ? `${title.slice(0, 46).trimEnd()}…` : title);
  const sites = unique(attribution.map((c) => siteOf(c.page)));
  const byLicense = licences.map((l) => `${l}: ${unique(attribution.filter((c) => c.license === l).map((c) => untagged(by(c)))).join(', ')}`);
  const shortCredit = [
    `Some source pictures from ${sites.join(' and ')} ${words.changed}`,
    ...byLicense,
    `License: ${licences.map(licenseUrl).join(' and ')}`,
    ...soundLines('Music', 'Sounds'),
  ].join('\n');
  const thaiCredit = [
    `ภาพต้นทางบางส่วนจาก ${sites.join(' และ ')} ${words.changedThai}`,
    ...byLicense,
    `สัญญาอนุญาต ${licences.map(licenseUrl).join(' และ ')}`,
    ...soundLines('เพลง', 'เสียงประกอบ'),
  ].join('\n');
  const fullCredit = [
    `Source pictures from ${sites.join(' and ')} ${words.changed}`,
    ...licences.flatMap((l) => [
      '',
      `${l} ${licenseUrl(l)}`,
      ...attribution.filter((c) => c.license === l).map((c) => `• "${untagged(shortTitle(c.title))}" by ${untagged(by(c))} ${c.page}`),
    ]),
    ...(song || sounds ? ['', ...soundLines('Music', 'Sounds')] : []),
  ].join('\n');
  const standIns = unique(usedPieces.map(([, p]) => p.standIn).filter(Boolean));
  // No license says whether these need a credit
  const askFirst = [
    voiceSrc && `the voiceover (\`${voiceSrc}\`)`,
    ...photos.filter(([, c]) => c.license === 'PERMISSION').map(([, c]) => `"${c.title}" by ${by(c)}`),
  ].filter(Boolean);

  const sections = [
    `# Credits for pictures, fonts and sound

This file is made from \`src/data/credits.ts\`, \`src/data/pieces.ts\` and \`facts.json\`. Run \`npm run storyboard\` to update it.`,
    attribution.length === 0 && !song && !sounds ? `## Text to paste

${askFirst.length ? 'No license in this clip requires a credit.' : 'No picture in this clip requires a credit. You can post it as it is.'}`
      : attribution.length === 0 ? `## Text to paste

${song && sounds ? 'The music and some of the sounds' : song ? 'The music' : 'Some of the sounds'} didn't come with this kit. Paste this wherever you publish the clip, unless it's your own work or the owner asks for no credit:

\`\`\`text
${soundLines('Music', 'Sounds').join('\n')}
\`\`\`${thai ? `

In Thai:

\`\`\`text
${soundLines('เพลง', 'เสียงประกอบ').join('\n')}
\`\`\`` : ''}`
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
    askFirst.length > 0 && `Only you know the terms for ${askFirst.join(' and ')}. If the owner, or the service that made it, asks for a credit, add that to your post.`,
    rows.length > 0 && `## Source photos and drawings

Every picture was changed: ${words.everyPicture}.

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

${[
  `- Music: ${song ?? (AUDIO.musicSrc ? 'synthesized with code, so nothing in it belongs to anyone else' : 'none')}`,
  voiceSrc && `- Voiceover: added by the maker of the clip (\`${voiceSrc}\`)`,
  effects.some((src) => KIT_SOUNDS.has(src)) && '- Sound effects: synthesized with `scripts/make_sfx.py`, so nothing in them belongs to anyone else',
  sounds && `- Other sounds (${otherEffects.map((src) => `\`${src}\``).join(', ')}): ${sounds}`,
  `- Pieces drawn with code: ${drawnInClip.length ? `${drawnInClip.join(', ')}, and ` : ''}${words.overall} over the whole clip`,
  drawnForFrame.length > 0 && `- Also drawn with code, but only in the version with the BEFORE / AFTER frame: ${drawnForFrame.join(', ')}`,
].filter(Boolean).join('\n')}`,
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
