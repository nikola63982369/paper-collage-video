// storyboard.json, assets_manifest.json and CREDITS.md: complete, and always in step with the code
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { buildFiles, replacedPieces, staleFiles } from '../scripts/export_storyboard.mjs';
import { ROOT, loadTs } from '../scripts/load_ts.mjs';

const { TITLE, SCENES, WRAPPER_CONFIG } = await loadTs('src/data/storyboard.ts');
const { PIECES } = await loadTs('src/data/pieces.ts');
const { DRAWN } = await loadTs('src/data/drawn.ts');
const { CREDITS } = await loadTs('src/data/credits.ts');
const { wipeOf } = await loadTs('src/utils/timeline.ts');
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
  assert.equal(p.preset, 'PAPER_COLLAGE');
  assert.deepEqual(p.resolution, { width: 1080, height: 1920 });
  assert.equal(storyboard.scenes.length, SCENES.length);
  assert.equal(storyboard.scenes[0].startSec, 0);
  assert.equal(storyboard.scenes.at(-1).endSec, p.totalDurationSec);
  for (const [i, s] of storyboard.scenes.entries()) {
    for (const key of ['id', 'startSec', 'endSec', 'startFrame', 'endFrame', 'voiceover', 'heroWord', 'subtitle', 'camera', 'layers', 'transitionOut', 'sfx']) {
      assert.ok(key in s, `${s.id} has no ${key}`);
    }
    assert.ok(s.camera.type && s.camera.jitterEnabled === true, s.id);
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

/** The ready-to-paste credits have to meet the CC BY terms and fit where they get pasted */
const checkPaste = (md, credits, thaiClip) => {
  const cc = Object.values(credits).filter((c) => c.license.startsWith('CC BY'));
  const short = block(md, 'Short version');
  const full = block(md, 'Full version');
  const caption = thaiCaption(md);
  if (cc.length === 0) return assert.equal(short ?? full ?? caption, undefined, 'no picture needs a credit, so there is nothing to paste');
  assert.equal(Boolean(caption), thaiClip, 'only a clip with Thai text gets a Thai caption');
  const captions = [short, caption].filter(Boolean);
  for (const c of cc) {
    for (const text of captions) {
      const [, group] = text.match(new RegExp(`${c.license.replace(/[ .]/g, '\\$&')}[^:]*: ([^]*?)(?=\\nCC BY|$)`)) ?? [];
      assert.ok(group?.includes(c.author), `short version: ${c.author} belongs in the group ${c.license}`);
    }
    if (c.website) for (const text of [...captions, full]) assert.ok(text.includes(c.website), c.website);
    const line = full.split('\n').find((l) => l.includes(c.page));
    assert.ok(line?.includes(c.author) && line.includes(c.title.slice(0, 40)), `full version: ${c.page}`);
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
    TITLE: 'ทดสอบ', AUDIO: { bedSrc: 'sfx/a.wav', bedVolume: 1, musicSrc: 'sfx/b.wav', musicVolume: 1 }, WRAPPER_CONFIG: { mode: 'NONE' }, SCENES: scenes, CREDITS: credits, FACTS: facts,
    PIECES: { ...DRAWN, ...Object.fromEntries(Object.keys(credits).map((k) => [`p_${k}`, { kind: 'fg', prompt: 'a thing', from: [k] }])) },
  });
  const credits = {
    a: { title: 'Cat', author: 'Ann', license: 'CC BY 2.0', page: 'https://www.flickr.com/photos/a/1' },
    b: { title: 'Dog | big', author: 'Bob', license: 'CC BY 3.0', page: 'https://commons.wikimedia.org/wiki/File:Dog.jpg', website: 'bob.example' },
    c: { title: 'Sea', author: 'Museum', license: 'CC0', page: 'https://museum.example/sea' },
    d: { title: 'Our shop', author: 'Shop owner', license: 'OWN' },
    e: { title: 'Promo picture', author: 'Brand', license: 'PERMISSION' },
    f: { title: 'Egg in a nest', author: 'Our own tool', license: 'AI' },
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

  // A clip made only of library pieces has nothing to paste, and the flower wipe that was chosen for it has to be counted
  const plain = await buildFiles(project({}, [scene('s1', { transitionOut: 'BOTANICAL_WIPE' }), scene('s2', {})]));
  checkPaste(plain['CREDITS.md'], {});
  assert.doesNotMatch(plain['CREDITS.md'], /Flickr|undefined|\| Picture \|/);
  assert.match(plain['CREDITS.md'], /Pieces drawn with code: .*wipe/);
  assert.equal(JSON.parse(plain['assets_manifest.json']).scenes[0].wipe.file, 'assets/wipe.webp');
  assert.equal(JSON.parse(plain['storyboard.json']).scenes[0].layers.wipe.file, 'assets/wipe.webp');
  await assert.rejects(buildFiles(project({}, [scene('s1', { fgSrc: 'assets/nope.webp' })])), /nope.*pieces\.ts/);
});

test('CREDITS.md is in English, and a clip with Thai text also gets a Thai caption', async () => {
  const project = (heroWord) => ({
    TITLE: 'Pour-over coffee', AUDIO: { bedVolume: 1, musicVolume: 1 }, WRAPPER_CONFIG: { mode: 'NONE' }, FACTS: [{ claim: '7 cups', source: 'https://example.com/1', checked: '2026-12-23' }],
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

test('a photo that replaced a library piece without saying where it comes from is caught before the credits call it drawn with code', (t) => {
  const dir = mkdtempSync(path.join(tmpdir(), 'pieces-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const print = (text) => createHash('sha256').update(text).digest('hex').slice(0, 16);
  for (const [name, text] of [['cup', 'photo'], ['star', 'drawn'], ['moon', 'drawn again'], ['sun', 'photo']]) writeFileSync(path.join(dir, `${name}.webp`), text);
  const made = { cup: print('drawn'), star: print('drawn'), moon: print('drawn'), sun: print('drawn') };
  const mine = { ...DRAWN, sun: { kind: 'prop', prompt: 'Real sun', from: ['sun'] }, moon: { kind: 'prop', prompt: 'My own drawing' } };
  const names = ['cup', 'star', 'moon', 'sun', 'not_in_library'];
  assert.deepEqual(replacedPieces(names, mine, DRAWN, { made, assets: dir }), ['cup'], 'star is still the original, and moon and sun say where they come from');
});

test('no unused pictures of our own are left in the project (library pieces may stay)', () => {
  const used = new Set(allPictures.map(stem));
  const extra = readdirSync(path.join(ROOT, 'public', 'assets')).map(stem).filter((n) => !used.has(n) && !(n in DRAWN) && !/^grain_\d$/.test(n));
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
