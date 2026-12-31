// storyboard.json, assets_manifest.json and CREDITS.md: complete, and always in step with the code
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { buildFiles, kitSounds, replacedPieces, staleFiles } from '../scripts/export_storyboard.mjs';
import { ROOT, loadTs } from '../scripts/load_ts.mjs';

const { TITLE, FILM, SCENES, WRAPPER_CONFIG } = await loadTs('src/data/storyboard.ts');
const { PIECES } = await loadTs('src/data/pieces.ts');
const { DRAWN } = await loadTs('src/data/drawn.ts');
const { CREDITS } = await loadTs('src/data/credits.ts');
const { wipeOf } = await loadTs('src/utils/timeline.ts');
const { LOOKS } = await loadTs('src/config/looks.ts');
const { drawingsOf, layersOf } = await loadTs('src/utils/effects.ts');
const PRESET = { paper: 'PAPER_COLLAGE', anime: 'ANIME_2_5D' };
const files = await buildFiles();
const storyboard = JSON.parse(files['storyboard.json']);
const manifest = JSON.parse(files['assets_manifest.json']);
const stem = (src) => path.basename(src).replace(/\.\w+$/, '');

const imagesOf = (value) => {
  const found = new Set();
  JSON.stringify(value, (k, v) => {
    if (typeof v === 'string' && v.startsWith('assets/')) found.add(v);
    return v;
  });
  return found;
};
/** Every picture a scene uses, including the flower wipe that is chosen for it */
const picturesOf = (scene) => new Set([...imagesOf(scene), wipeOf(scene)].filter(Boolean));
const allPictures = [...SCENES.flatMap((s) => [...picturesOf(s)]), ...imagesOf(WRAPPER_CONFIG)];
const THAI = /[\u0E00-\u0E7F]/;
/** The ready-to-paste text under a heading */
const block = (md, name) => md.match(new RegExp(`### ${name}[^\\n]*\\n[^]*?\`\`\`text\\n([^]*?)\\n\`\`\``))?.[1];
/** The Thai caption that a clip with Thai text gets after the short version */
const thaiCaption = (md) => md.match(/\nIn Thai:\n\n```text\n([^]*?)\n```/)?.[1];

test('storyboard.json has the shape of the template, and the scenes follow each other to the end of the clip', () => {
  const p = storyboard.project;
  assert.deepEqual(Object.keys(p), ['title', 'preset', 'wrapperMode', 'resolution', 'fps', 'posterizeFps', 'totalDurationSec']);
  assert.equal(p.preset, PRESET[FILM.look]);
  assert.deepEqual(p.resolution, { width: 1080, height: 1920 });
  assert.equal(storyboard.scenes.length, SCENES.length);
  assert.equal(storyboard.scenes[0].startSec, 0);
  assert.equal(storyboard.scenes.at(-1).endSec, p.totalDurationSec);
  for (const [i, s] of storyboard.scenes.entries()) {
    for (const key of ['id', 'startSec', 'endSec', 'startFrame', 'endFrame', 'voiceover', 'heroWord', 'subtitle', 'camera', 'layers', 'transitionOut', 'sfx']) {
      assert.ok(key in s, `${s.id} has no ${key}`);
    }
    assert.ok(s.camera.type && s.camera.jitterEnabled === LOOKS[FILM.look].trembles, s.id);
    assert.ok(s.layers.bgPlate.file && s.layers.bgPlate.prompt.includes('{{bgSuffix}}'), s.id);
    if (SCENES[i].fgSrc) assert.match(s.layers.fgSubject.prompt, /\{\{\w+Suffix\}\}$/, s.id); // a subject can also be a small piece or a whole photo
    for (const cue of s.sfx) assert.ok(cue.atSec >= 0 && cue.atSec <= s.endSec - s.startSec, `${s.id} ${cue.file}`);
    if (i > 0) assert.ok(s.startFrame <= storyboard.scenes[i - 1].endFrame, `${s.id} starts after a gap`);
  }
});

test('every picture in the storyboard has a prompt in assets_manifest.json, and no prompt asks for lettering', () => {
  for (const [i, scene] of manifest.scenes.entries()) {
    const listed = [scene.bg_plate, scene.midground, scene.fg_subject, scene.wipe, ...scene.props].filter(Boolean);
    assert.deepEqual(new Set(listed.map((a) => a.file)), picturesOf(SCENES[i]), scene.id);
    for (const a of listed) {
      assert.match(a.prompt, /\bNO text\b/i, a.file);
      assert.doesNotMatch(a.prompt, /[\u0E00-\u0E7F]|\{\{/, a.file);
      if (a.removeBackground) assert.match(a.prompt, /#FFFFFF.*NO (ground )?shadow/i, a.file);
      else assert.doesNotMatch(a.prompt, /#FFFFFF/, a.file);
    }
    assert.match(scene.bg_plate.prompt, /vertical 9:16/);
  }
});

test('every picture says where it comes from, and every photo has a credit, a license and a link in CREDITS.md', () => {
  const md = files['CREDITS.md'];
  for (const src of allPictures) {
    const piece = PIECES[stem(src)];
    assert.ok(piece, `${src} isn't in pieces.ts`);
    for (const key of piece.from ?? []) {
      const c = CREDITS[key];
      assert.ok(c, `${src}: no credit ${key}`);
      for (const field of ['title', 'author', 'license']) assert.ok(c[field], `${key} has no ${field}`);
      assert.ok(c.page || ['OWN', 'PERMISSION', 'AI'].includes(c.license), `${key}: a picture under ${c.license} needs a link to its page (page)`);
      assert.ok(md.includes(c.page ?? c.title), `CREDITS.md doesn't mention ${key}`);
    }
  }
});

/** Pasted under a post, "@name" tags whoever has that name on the app */
const untagged = (text) => text.replace(/(^|[\s(])@(?=\S)/g, '$1');

/** The ready-to-paste credits have to meet the CC BY terms and fit where they get pasted */
const checkPaste = (md, credits, thaiClip) => {
  const cc = Object.values(credits).filter((c) => c.license.startsWith('CC BY'));
  const short = block(md, 'Short version');
  const full = block(md, 'Full version');
  const caption = thaiCaption(md);
  // The music may still need one, and then there is one text to paste, or two for a Thai clip
  if (cc.length === 0) return assert.equal(short ?? full, undefined, 'no picture needs a credit, so there is no text about pictures');
  assert.equal(Boolean(caption), thaiClip, 'only a clip with Thai text gets a Thai caption');
  const captions = [short, caption].filter(Boolean);
  for (const c of cc) {
    const [name, title] = [c.author, c.title].map(untagged);
    if (name !== c.author) for (const text of [...captions, full]) assert.ok(!text.includes(c.author), `${c.author} would tag a stranger`);
    for (const text of captions) {
      const [, group] = text.match(new RegExp(`${c.license.replace(/[ .]/g, '\\$&')}[^:]*: ([^]*?)(?=\\nCC BY|$)`)) ?? [];
      assert.ok(group?.includes(name), `short version: ${name} belongs in the group ${c.license}`);
    }
    if (c.website) for (const text of [...captions, full]) assert.ok(text.includes(c.website), c.website);
    const line = full.split('\n').find((l) => l.includes(c.page));
    assert.ok(line?.includes(name) && line.includes(title.slice(0, 40)), `full version: ${c.page}`);
  }
  for (const text of [...captions, full]) {
    for (const c of cc) assert.ok(text.includes(`creativecommons.org/licenses/by/${c.license.slice(6)}`), `no link to the license ${c.license}`);
    assert.match(text, text === caption ? /ตัดพื้นหลัง/ : /background removed/, 'has to say that the pictures were changed');
  }
  for (const text of captions) assert.ok(text.length <= 1500, `the short version has ${text.length} characters (an Instagram caption takes 2,200)`);
  assert.ok(full.length <= 4900, `the full version has ${full.length} characters (a YouTube description takes 5,000)`);
};

test('ready-to-paste credits: they meet the CC BY terms and fit where they get pasted', () =>
  checkPaste(files['CREDITS.md'], CREDITS, THAI.test(JSON.stringify([TITLE, SCENES]))));

test('credits are right for every kind of license, and name no site that was not used', async () => {
  const camera = { scaleFrom: 1, scaleTo: 1.05 };
  const scene = (id, more) => ({ id, voiceover: '', camera, bgSrc: 'assets/bg_day.webp', beats: 4, transitionOut: 'SMASH_CUT', sfx: [], ...more });
  const project = (credits, scenes, facts = []) => ({
    TITLE: 'ทดสอบ', AUDIO: { bedSrc: 'sfx/a.wav', bedVolume: 1, musicSrc: 'sfx/b.wav', musicVolume: 1 }, WRAPPER_CONFIG: { mode: 'NONE' }, SCENES: scenes, CREDITS: credits, FACTS: facts, KIT_SOUNDS: new Set(['sfx/a.wav', 'sfx/b.wav']),
    PIECES: { ...DRAWN, ...Object.fromEntries(Object.keys(credits).map((k) => [`p_${k}`, { kind: 'fg', prompt: 'a thing', from: [k] }])) },
  });
  const credits = {
    a: { title: 'Cat', author: 'Ann', license: 'CC BY 2.0', page: 'https://www.flickr.com/photos/a/1' },
    b: { title: 'Dog | big', author: 'Bob', license: 'CC BY 3.0', page: 'https://commons.wikimedia.org/wiki/File:Dog.jpg', website: 'bob.example' },
    c: { title: 'Sea', author: 'Museum', license: 'CC0', page: 'https://museum.example/sea' },
    d: { title: 'Our shop', author: 'Shop owner', license: 'OWN' },
    e: { title: 'Promo picture', author: 'Brand', license: 'PERMISSION' },
    f: { title: 'Egg in a nest', author: 'Our own tool', license: 'AI' },
    h: { title: 'Omelet @home', author: '@cook', license: 'CC BY 2.0', page: 'https://www.flickr.com/photos/cook/8' },
    i: { title: 'Toast', author: 'Ann Lee (@annlee)', license: 'CC BY 3.0', page: 'https://www.flickr.com/photos/annlee/9' },
    g: { title: 'Left out', author: 'Nobody', license: 'CC BY 4.0', page: 'https://www.flickr.com/photos/g/7' },
  };
  const used = Object.keys(credits).filter((k) => k !== 'g');
  const facts = [{ claim: 'Open since 1957', source: 'https://example.com/1', checked: '2026-12-23' }, { claim: '10% off', source: 'provided by the user', checked: '2026-12-23' }];
  const md = (await buildFiles(project(credits, used.map((k) => scene(`s_${k}`, { fgSrc: `assets/p_${k}.webp` })), facts)))['CREDITS.md'];
  const { g, ...rest } = credits;
  checkPaste(md, rest, true);
  assert.match(block(md, 'Short version'), /Flickr and Wikimedia Commons/);
  assert.match(thaiCaption(md), /Flickr และ Wikimedia Commons/);
  for (const k of used) assert.ok(md.includes(credits[k].title.replace('|', '\\|')), k);
  assert.doesNotMatch(md, /Nobody|Left out/, 'a picture that is not used has no place in the credits');
  assert.doesNotMatch(md, /undefined|null|\]\(\)/);
  assert.match(md, /Open since 1957 \(\[source\]\(https:\/\/example\.com\/1\), checked 2026-12-23\)/);
  assert.match(md, /10% off \(provided by the user/);
  assert.match(md, /\n\nOnly you know the terms for "Promo picture" by Brand\. If the owner, or the service that made it, asks for a credit, add that to your post\.\n/);

  // A clip made only of library pieces has nothing to paste, and the flower wipe that was chosen for it has to be counted
  const plain = await buildFiles(project({}, [scene('s1', { transitionOut: 'BOTANICAL_WIPE' }), scene('s2', {})]));
  checkPaste(plain['CREDITS.md'], {});
  assert.doesNotMatch(plain['CREDITS.md'], /Flickr|undefined|\| Picture \|/);
  assert.match(plain['CREDITS.md'], /Pieces drawn with code: .*wipe/);
  assert.equal(JSON.parse(plain['assets_manifest.json']).scenes[0].wipe.file, 'assets/wipe.webp');
  assert.equal(JSON.parse(plain['storyboard.json']).scenes[0].layers.wipe.file, 'assets/wipe.webp');
  await assert.rejects(buildFiles(project({}, [scene('s1', { fgSrc: 'assets/nope.webp' })])), /nope.*pieces\.ts/);
  // With an empty list, a photo would go out without its owner's name, and no test would notice
  const unnamed = project({}, [scene('s1', { fgSrc: 'assets/latte.webp' })]);
  unnamed.PIECES.latte = { kind: 'fg', prompt: 'a latte', from: [] };
  await assert.rejects(buildFiles(unnamed), /"latte".*empty "from".*src\/data\/credits\.ts.*drew/);
});

test('pieces that only the BEFORE / AFTER version shows are not listed as if they were in the clip', async () => {
  const project = ({ frame = {}, credits = {}, pieces = {} }) => buildFiles({
    TITLE: 'Boats', AUDIO: { bedVolume: 1, musicVolume: 1 }, KIT_SOUNDS: new Set(), FACTS: [], WRAPPER_CONFIG: { mode: 'NONE', backdropSrc: 'assets/wrapper_backdrop.webp', beforeSketchSrc: 'assets/before_sketch.webp', ...frame },
    SCENES: [{ id: 's1', voiceover: '', camera: { scaleFrom: 1, scaleTo: 1.05 }, bgSrc: 'assets/bg_day.webp', fgSrc: 'assets/star.webp', beats: 4, transitionOut: 'SMASH_CUT' }],
    CREDITS: credits, PIECES: { ...DRAWN, ...pieces },
  }).then((made) => made['CREDITS.md']);
  const md = await project({});
  assert.match(md, /\n- Pieces drawn with code: bg_day, star, and the paper texture over the whole clip\n- Also drawn with code, but only in the version with the BEFORE \/ AFTER frame: wrapper_backdrop, before_sketch\n$/);
  assert.doesNotMatch(await project({ frame: { backdropSrc: undefined, beforeSketchSrc: undefined } }), /AFTER/);
  // A piece that both use is in the clip
  assert.match(await project({ frame: { backdropSrc: 'assets/bg_day.webp' } }), /code: bg_day, star, and [^\n]*\n- [^\n]*frame: before_sketch\n$/);
  // A photo in the frame still names its owner, because npm run render:workspace uses the same credits
  const photo = await project({ credits: { night: { title: 'Night', author: 'Ann', license: 'CC BY 2.0', page: 'https://www.flickr.com/photos/a/1' } }, pieces: { wrapper_backdrop: { kind: 'bg', prompt: 'a night', from: ['night'] } } });
  assert.match(photo, /\| \[Night\][^\n]*\| wrapper_backdrop \|/);
  assert.match(photo, /frame: before_sketch\n$/);
  // A clip made only of photos has nothing in the list but the paper texture
  const none = await project({ frame: { backdropSrc: undefined, beforeSketchSrc: undefined }, credits: { own: { title: 'Mine', author: 'Me', license: 'OWN' } }, pieces: Object.fromEntries(['bg_day', 'star'].map((name) => [name, { kind: 'fg', prompt: 'mine', from: ['own'] }])) });
  assert.match(none, /\n- Pieces drawn with code: the paper texture over the whole clip\n$/);
});

test('in the anime look, the lists talk about painted backgrounds and drawn characters, and nothing in them is made of paper', async () => {
  const board = {
    id: 's1', voiceover: '', heroWord: 'หิวไหม', camera: { scaleFrom: 1, scaleTo: 1.05 }, bgSrc: 'assets/bg_day.webp', fgSrc: 'assets/cat.webp', beats: 4, transitionOut: 'SMASH_CUT',
    props: [{ id: 'tail', src: 'assets/tail_01.webp', xPercent: 50, yPercent: 50, widthPercent: 10, layer: 'mid', drawings: { count: 3 } }],
  };
  const film = (FILM, scene = board) => buildFiles({
    TITLE: 'Cat', FILM, AUDIO: { bedVolume: 1, musicVolume: 1 }, KIT_SOUNDS: new Set(), WRAPPER_CONFIG: { mode: 'NONE' }, FACTS: [], SCENES: [scene],
    CREDITS: { cat: { title: 'Cat', author: 'Ann', license: 'CC BY 2.0', page: 'https://www.flickr.com/photos/a/1' } },
    PIECES: { bg_day: DRAWN.bg_day, cat: { kind: 'fg', prompt: 'a cat', from: ['cat'] }, tail_01: { kind: 'prop', prompt: 'its tail' } },
  });
  const lit = { ...board, fx: { rim: 0.5, haze: 0.4, impactAt: 12 } };
  const made = await film({ look: 'anime' }, lit);
  assert.doesNotMatch(Object.values(made).join('').replace('"tornPaperBorder": false', ''), /paper|halftone|collage|กระดาษ/i);
  const { project, scenes: [scene] } = JSON.parse(made['storyboard.json']);
  assert.equal(project.preset, 'ANIME_2_5D');
  assert.equal(scene.heroWordColor, LOOKS.anime.word);
  assert.equal(scene.camera.jitterEnabled, false);
  assert.equal(scene.layers.props[0].drawings, 3);
  assert.deepEqual(scene.effects, lit.fx);
  assert.deepEqual(scene.layerStack.map((l) => [l.z, l.name]), layersOf(lit, 'anime').map((l, z) => [z, l.name]), 'every layer, from the far end to the front');
  const list = JSON.parse(made['assets_manifest.json']);
  assert.equal(list.look, 'anime', 'remove_bg.py reads this, and leaves out the edge');
  assert.match(list.scenes[0].fg_subject.prompt, /^a cat, .*#FFFFFF.*outlines.*NO ground shadow/);
  assert.match(block(made['CREDITS.md'], 'Short version'), /^Some source pictures from Flickr \(background removed, recolored\)$/m);
  assert.match(thaiCaption(made['CREDITS.md']), /^ภาพต้นทางบางส่วนจาก Flickr \(ตัดพื้นหลังและปรับสีแล้ว\)$/m);
  assert.match(made['CREDITS.md'], /Every picture was changed: background removed and recolored\.\n/);

  // The paper look stays as it was, also for a storyboard from before there were looks. It lists the effects of a scene only when there are some, and its layers always
  const paper = await film({ look: 'paper' });
  assert.deepEqual(await film(undefined), paper);
  assert.equal(JSON.parse(paper['storyboard.json']).project.preset, 'PAPER_COLLAGE');
  assert.equal(JSON.parse(paper['assets_manifest.json']).look, undefined);
  assert.doesNotMatch(paper['storyboard.json'], /effects/);
  assert.deepEqual(JSON.parse(paper['storyboard.json']).scenes[0].layerStack.map((l) => l.name), layersOf(board, 'paper').map((l) => l.name));
  const air = JSON.parse((await film({ look: 'paper' }, { ...board, fx: { beams: 0.5 } }))['storyboard.json']).scenes[0];
  assert.deepEqual([air.effects, air.layerStack.some((l) => l.name === 'beams')], [{ beams: 0.5 }, true]);
});

test('a layer that is a clip has its own way into the project in the list of pictures', async () => {
  const list = async (src, kind) => {
    const files = await buildFiles({
      TITLE: 'Street', AUDIO: { bedVolume: 1, musicVolume: 1 }, KIT_SOUNDS: new Set(), WRAPPER_CONFIG: { mode: 'NONE' }, FACTS: [],
      SCENES: [{ id: 's1', voiceover: '', camera: { scaleFrom: 1, scaleTo: 1 }, bgSrc: 'assets/bg_day.webp', fgSrc: src, beats: 4, transitionOut: 'SMASH_CUT' }],
      CREDITS: { mine: { title: 'Street', author: 'Ann', license: 'OWN' } }, PIECES: { ...DRAWN, street: { kind, prompt: 'a street', from: ['mine'] } },
    });
    const { howTo, scenes: [scene] } = JSON.parse(files['assets_manifest.json']);
    return { howTo: howTo.join('\n'), subject: scene.fg_subject };
  };
  // An .mp4 can't be see-through, so a cut-out clip has to be saved as something else
  for (const [src, kind] of [['assets/street.mp4', 'photo'], ['assets/street.webm', 'fg'], ['assets/street.webm', 'prop']]) {
    const { howTo, subject } = await list(src, kind);
    assert.deepEqual([subject.file, subject.saveAs, subject.removeBackground], [src, src.replace('assets/', 'raw_fg/'), false]);
    assert.match(howTo, /npm run clips/);
    assert.doesNotMatch(subject.prompt, /#FFFFFF|white background/, 'nothing takes the background out of a clip');
    assert.equal(/see-through/.test(subject.prompt), kind !== 'photo', subject.prompt);
    assert.match(subject.prompt, /\bNO text\b/);
  }
  const { howTo, subject } = await list('assets/street.webp', 'fg');
  assert.deepEqual([subject.saveAs, subject.removeBackground], ['raw_fg/street.png', true]);
  assert.doesNotMatch(howTo, /npm run clips/, 'without a clip there is nothing to say about clips');
});

test('CREDITS.md is in English, and a clip with Thai text also gets a Thai caption', async () => {
  const project = (heroWord) => ({
    TITLE: 'Pour-over coffee', AUDIO: { bedVolume: 1, musicVolume: 1 }, KIT_SOUNDS: new Set(), WRAPPER_CONFIG: { mode: 'NONE' }, FACTS: [{ claim: '7 cups', source: 'https://example.com/1', checked: '2026-12-23' }],
    SCENES: [{ id: 's1', voiceover: 'Boil the water', heroWord, camera: { scaleFrom: 1, scaleTo: 1.05 }, bgSrc: 'assets/bg_day.webp', fgSrc: 'assets/my_cup.webp', beats: 4, transitionOut: 'SMASH_CUT' }],
    CREDITS: { cup: { title: 'Cup', author: 'Ann', license: 'CC BY 2.0', page: 'https://www.flickr.com/photos/a/1' } },
    PIECES: { ...DRAWN, my_cup: { kind: 'fg', prompt: 'a cup', from: ['cup'], standIn: 'a cup from another shop' } },
  });
  const english = (await buildFiles(project('Brew')))['CREDITS.md'];
  const thai = (await buildFiles(project('ชงกาแฟ')))['CREDITS.md'];
  assert.doesNotMatch(english, THAI);
  assert.deepEqual(thai.match(/^#+ .*$/gm), english.match(/^#+ .*$/gm), 'the headings are the same');
  assert.equal(block(english, 'Short version'), [
    'Some source pictures from Flickr (background removed, recolored, paper edge added)',
    'CC BY 2.0: Ann',
    'License: https://creativecommons.org/licenses/by/2.0/',
  ].join('\n'));
  assert.equal(block(english, 'Full version'), [
    'Source pictures from Flickr (background removed, recolored, paper edge added)',
    '',
    'CC BY 2.0 https://creativecommons.org/licenses/by/2.0/',
    '• "Cup" by Ann https://www.flickr.com/photos/a/1',
  ].join('\n'));
  for (const name of ['Short version', 'Full version']) assert.equal(block(thai, name), block(english, name));
  assert.equal(thaiCaption(english), undefined);
  assert.equal(thaiCaption(thai), [
    'ภาพต้นทางบางส่วนจาก Flickr (ตัดพื้นหลัง ปรับสี และใส่ขอบกระดาษแล้ว)',
    'CC BY 2.0: Ann',
    'สัญญาอนุญาต https://creativecommons.org/licenses/by/2.0/',
  ].join('\n'));
  assert.match(english, /shows the label "Illustration"/);
  assert.match(thai, /shows the label "ภาพประกอบ" \(Thai for "illustration"\)/);
});

test('music from somewhere else: its credit is in every text to paste, and a clip that has none yet is stopped', async () => {
  const song = '"Morning" by Cleo (https://cleo.example), CC BY 4.0 https://creativecommons.org/licenses/by/4.0/';
  const creditsOf = async ({ audio, sfx = [], heroWord = 'Brew', photo = false }) => (await buildFiles({
    TITLE: 'Coffee', AUDIO: { bedVolume: 1, musicVolume: 1, ...audio }, KIT_SOUNDS: new Set(['sfx/music_bed.wav', 'sfx/paper_pop.wav']), WRAPPER_CONFIG: { mode: 'NONE' }, FACTS: [],
    SCENES: [{ id: 's1', voiceover: '', heroWord, camera: { scaleFrom: 1, scaleTo: 1.05 }, bgSrc: 'assets/bg_day.webp', ...(photo && { fgSrc: 'assets/my_cup.webp' }), beats: 4, transitionOut: 'SMASH_CUT', sfx: sfx.map((src) => ({ src, atFrame: 1, volume: 0.5 })) }],
    CREDITS: { cup: { title: 'Cup', author: 'Ann', license: 'CC BY 2.0', page: 'https://www.flickr.com/photos/a/1' } },
    PIECES: { ...DRAWN, my_cup: { kind: 'fg', prompt: 'a cup', from: ['cup'] } },
  }))['CREDITS.md'];
  const toPaste = (md) => [...md.matchAll(/```text\n([^]*?)\n```/g)].map(([, text]) => text);

  // Nobody said whose music it is. The credits must not claim that it belongs to no one
  await assert.rejects(creditsOf({ audio: { musicSrc: 'sfx/my_song.wav' } }), /sfx\/my_song\.wav didn't come with this kit[^]*src\/data\/storyboard\.ts[^]*musicCredit: /);
  await assert.rejects(creditsOf({ audio: { musicSrc: 'sfx/my_song.wav', musicCredit: ' ' } }), /musicCredit: /);

  const alone = await creditsOf({ audio: { musicSrc: 'sfx/my_song.wav', musicCredit: song } });
  assert.deepEqual(toPaste(alone), [`Music: ${song}`]);
  assert.doesNotMatch(alone, /You can post it as it is|synthesized/);
  assert.ok(alone.includes(`\n- Music: ${song}\n`));
  // The message about a missing credit says to write it here when the music is your own, so what the file says has to be true for that too
  assert.match(await creditsOf({ audio: { musicSrc: 'sfx/my_song.wav', musicCredit: 'Rain by @singer' } }), /```text\nMusic: Rain by @singer\n```/, 'a credit that you write yourself stays as you wrote it');
  assert.match(await creditsOf({ audio: { musicSrc: 'sfx/my_song.wav', musicCredit: 'I made it myself' } }), /\nThe music didn't come with this kit\. Paste this [^\n]*unless it's your own work/);
  const inThai = await creditsOf({ audio: { musicSrc: 'sfx/my_song.wav', musicCredit: song }, heroWord: 'ชงกาแฟ' });
  assert.deepEqual(toPaste(inThai), [`Music: ${song}`, `เพลง: ${song}`]);
  checkPaste(inThai, {}, true); // npm test runs this check on every clip

  const withPhoto = await creditsOf({ audio: { musicSrc: 'sfx/my_song.wav', musicCredit: song }, heroWord: 'ชงกาแฟ', photo: true });
  assert.ok(block(withPhoto, 'Short version').includes(`\nMusic: ${song}`));
  assert.ok(thaiCaption(withPhoto).includes(`\nเพลง: ${song}`));
  assert.ok(block(withPhoto, 'Full version').endsWith(`\n\nMusic: ${song}`));

  // The kit's own music asks for nothing, even when the credit of an earlier song is still there
  for (const musicCredit of [undefined, song]) {
    const md = await creditsOf({ audio: { musicSrc: 'sfx/music_bed.wav', musicCredit, soundCredit: musicCredit }, sfx: ['sfx/paper_pop.wav'] });
    assert.deepEqual(toPaste(md), []);
    assert.match(md, /You can post it as it is/);
    assert.match(md, /\n- Music: synthesized with code, so nothing in it belongs to anyone else\n- Sound effects: synthesized/);
    assert.doesNotMatch(md, /Cleo/);
  }
  // The background sound and the effects follow the same rule
  const rain = '"Rain" by Dee, CC BY 4.0 https://rain.example';
  const sfx = ['sfx/paper_pop.wav', 'sfx/door.wav', 'sfx/door.wav'];
  await assert.rejects(creditsOf({ audio: { bedSrc: 'sfx/rain.wav' }, sfx }), /sfx\/rain\.wav, sfx\/door\.wav didn't come with this kit[^]*soundCredit: /);
  const mixed = await creditsOf({ audio: { bedSrc: 'sfx/rain.wav', soundCredit: rain }, sfx, heroWord: 'ชงกาแฟ' });
  assert.deepEqual(toPaste(mixed), [`Sounds: ${rain}`, `เสียงประกอบ: ${rain}`]);
  assert.match(mixed, /\n- Sound effects: synthesized[^\n]*\n- Other sounds \(`sfx\/rain\.wav`, `sfx\/door\.wav`\): "Rain" by Dee/);
  assert.doesNotMatch(await creditsOf({ audio: { soundCredit: rain }, sfx: ['sfx/door.wav'] }), /synthesized/);
  const all = await creditsOf({ audio: { bedSrc: 'sfx/rain.wav', soundCredit: rain, musicSrc: 'sfx/my_song.wav', musicCredit: song }, heroWord: 'ชงกาแฟ', photo: true });
  assert.ok(block(all, 'Short version').endsWith(`\nMusic: ${song}\nSounds: ${rain}`));
  assert.ok(block(all, 'Full version').endsWith(`\n\nMusic: ${song}\nSounds: ${rain}`));
  assert.ok(thaiCaption(all).endsWith(`\nเพลง: ${song}\nเสียงประกอบ: ${rain}`));
  // Nobody but the user knows the terms for a voiceover: some text-to-speech services ask for a credit
  const voice = await creditsOf({ audio: { voiceSrc: 'sfx/voice.wav' } });
  assert.match(voice, /\n\nOnly you know the terms for the voiceover \(`sfx\/voice\.wav`\)\. If the owner, or the service that made it, asks for a credit, add that to your post\.\n/);
  assert.doesNotMatch(voice, /You can post it as it is/);
});

test('a voiceover from npm run voice is in storyboard.json with its place on the timeline, and the credits ask for its terms', async () => {
  const camera = { scaleFrom: 1, scaleTo: 1.05 };
  const project = { TITLE: 'A test', SCENES: ['a', 'b'].map((id) => ({ id, voiceover: 'ชงกาแฟ', camera, bgSrc: 'assets/bg_day.webp', beats: 4, transitionOut: 'SMASH_CUT' })), WRAPPER_CONFIG: { mode: 'NONE' },
    AUDIO: { bedVolume: 0.1, musicVolume: 0.5 }, PIECES: DRAWN, CREDITS: {}, FACTS: [], KIT_SOUNDS: new Set() };
  const files = await buildFiles({ ...project, VOICES: { b: { file: 'voice/b.wav', seconds: 1.5, text: 'ชงกาแฟ', words: [] } } });
  const { audio, scenes } = JSON.parse(files['storyboard.json']);
  assert.deepEqual([audio.voice, audio.voiceVolume], ['voice/', 1]);
  assert.equal(scenes[0].voice, undefined);
  assert.deepEqual(scenes[1].voice, { file: 'voice/b.wav', startFrame: scenes[1].startFrame + 2, endFrame: scenes[1].startFrame + 2 + 36 });
  assert.match(files['CREDITS.md'], /Only you know the terms for the voiceover \(`voice\/`\)/);
  assert.equal(JSON.parse((await buildFiles(project))['storyboard.json']).audio.voice, undefined);
});

test('a picture that the credits would miss stops the export', async () => {
  const project = (...pictures) => buildFiles({
    TITLE: 'Boats', AUDIO: { bedVolume: 1, musicVolume: 1 }, KIT_SOUNDS: new Set(), WRAPPER_CONFIG: { mode: 'NONE' }, FACTS: [],
    SCENES: pictures.map((fgSrc, i) => ({ id: `s${i}`, voiceover: '', camera: { scaleFrom: 1, scaleTo: 1.05 }, bgSrc: 'assets/bg_day.webp', fgSrc, beats: 4, transitionOut: 'SMASH_CUT' })),
    CREDITS: { boat: { title: 'Boat', author: 'Ann', license: 'CC BY 2.0', page: 'https://www.flickr.com/photos/a/1' } },
    PIECES: { ...DRAWN, boat: { kind: 'fg', prompt: 'a boat', from: ['boat'] } },
  });
  // Only pictures in public/assets/ are looked up, also when the name is that of a library piece
  for (const src of ['photos/boat.webp', 'boat.webp', './assets/star.webp', '/assets/star.webp', 'https://pictures.example/star.webp'])
    await assert.rejects(project(src), (error) => error.message.includes(`"${src}" isn't in public/assets/`) && /assets\/(boat|star)\.webp$/.test(error.message), src);
  // pieces.ts has room for one source per name, so one of the two owners would be left out
  await assert.rejects(project('assets/boat.jpg', 'assets/boat.webp'), /assets\/boat\.jpg and assets\/boat\.webp[^]*one[^]*name/);
  assert.match((await project('assets/boat.webp', 'assets/boat.webp'))['CREDITS.md'], /"Boat" by Ann/);
});

test('a sound counts as the kit\'s own only while its file is the one the kit made', (t) => {
  const dir = mkdtempSync(path.join(tmpdir(), 'sounds-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const print = (text) => createHash('sha256').update(text).digest('hex').slice(0, 16);
  for (const f of ['scripts', 'public/sfx']) mkdirSync(path.join(dir, f), { recursive: true });
  writeFileSync(path.join(dir, 'scripts', 'sounds.json'), JSON.stringify({ paper_pop: print('ours'), music_bed: print('ours'), thud_soft: print('ours') }));
  for (const [name, text] of [['paper_pop', 'ours'], ['music_bed', 'a hit song under the old name'], ['my_song', 'ours']]) writeFileSync(path.join(dir, 'public', 'sfx', `${name}.wav`), text);
  assert.deepEqual([...kitSounds(dir)], ['sfx/paper_pop.wav', 'sfx/thud_soft.wav'], 'music_bed was replaced, thud_soft is missing but nobody else took its name, and my_song is not on the list');
});

test('a photo that goes by the name of a library piece without saying where it comes from is caught before the credits call it drawn with code', (t) => {
  const dir = mkdtempSync(path.join(tmpdir(), 'pieces-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const print = (text) => createHash('sha256').update(text).digest('hex').slice(0, 16);
  for (const [name, text] of [['cup', 'photo'], ['star', 'drawn'], ['moon', 'drawn again'], ['sun', 'photo']]) writeFileSync(path.join(dir, `${name}.webp`), text);
  const made = { cup: print('drawn'), star: print('drawn'), moon: print('drawn'), sun: print('drawn') };
  const mine = { ...DRAWN, sun: { kind: 'prop', prompt: 'Real sun', from: ['sun'] }, moon: { kind: 'prop', prompt: 'My own drawing' } };
  const check = (...pictures) => replacedPieces(pictures, mine, DRAWN, { made, assets: dir });
  assert.deepEqual(check(...['cup', 'star', 'moon', 'sun', 'not_in_library'].map((name) => `assets/${name}.webp`)), ['cup'], 'star is still the original, and moon and sun say where they come from');
  // The library's file is still there, but the scene shows another one with the same name
  for (const src of ['assets/star.jpg', 'assets/photos/star.webp', 'assets/before_sketch.png']) assert.deepEqual(check(src), [stem(src)], src);
  assert.deepEqual(check('assets/star.webp', 'assets/star.jpg', 'assets/star.png', 'assets/sun.jpg'), ['star'], 'named once, and sun has its source');
});

test('no unused pictures of our own are left in the project (library pieces may stay)', () => {
  const used = new Set(allPictures.map(stem));
  const series = SCENES.flatMap((s) => [{ src: s.fgSrc, ...s.fgLife }, ...(s.props ?? [])]).flatMap((p) => (p.drawings ? drawingsOf(p.src, p.drawings) : [])).map(stem);
  const needed = (n) => used.has(n) || series.includes(n) || n in DRAWN || /^grain_\d$/.test(n);
  // Only pictures count, because computers put files of their own there too (.DS_Store, Thumbs.db)
  const extra = readdirSync(path.join(ROOT, 'public', 'assets')).filter((file) => /\.(webp|png|jpe?g|avif|gif|svg)$/i.test(file) && !needed(stem(file)));
  assert.deepEqual(extra, [], 'delete this file, or use it in the storyboard');
  const credited = new Set([...used].flatMap((n) => PIECES[n]?.from ?? []));
  assert.deepEqual(Object.keys(CREDITS).filter((k) => !credited.has(k)), [], 'delete the credits of pictures that are not used');
});

test('the exported files match the storyboard (if they don\'t, run npm run storyboard)', () => {
  assert.deepEqual(staleFiles(files), []);
});

test('git on Windows turns line endings into CRLF: that is not out of date, but a changed or missing file is', (t) => {
  const dir = mkdtempSync(path.join(tmpdir(), 'export-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  for (const [name, content] of Object.entries(files)) writeFileSync(path.join(dir, name), content.replaceAll('\n', '\r\n'));
  assert.deepEqual(staleFiles(files, dir), []);
  writeFileSync(path.join(dir, 'storyboard.json'), files['storyboard.json'].replace('1080', '1081'));
  rmSync(path.join(dir, 'CREDITS.md'));
  assert.deepEqual(staleFiles(files, dir), ['storyboard.json', 'CREDITS.md']);
});
