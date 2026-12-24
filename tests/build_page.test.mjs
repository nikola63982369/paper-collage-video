// The builder of the player page: every file is there, small enough to download with one press, the text is right, and no earlier work gets overwritten
// Needs ffmpeg on the computer
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { randomFillSync } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { measure, playbackProblems } from '../plugins/paper-collage/template/scripts/check_video.mjs';
import { ffmpeg } from '../plugins/paper-collage/template/scripts/ffmpeg.mjs';

const SCRIPT = fileURLToPath(new URL('../plugins/paper-collage/scripts/build_page.mjs', import.meta.url));
const temp = (t) => {
  const dir = mkdtempSync(path.join(tmpdir(), 'page test '));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
};
/** A 24fps test clip made from raw pixels. Works with the computer's own ffmpeg and with the one that comes with Remotion, which has fewer filters */
const clip = (dir, name, { seconds = 3, size = '270:480', sound = true, noise = false, paint, extra = [] } = {}) => {
  const file = path.join(dir, name);
  const [w, h, frames] = [noise ? 180 : 36, noise ? 320 : 64, seconds * 24];
  const pixels = Buffer.alloc(w * h * 3 * frames);
  if (noise) randomFillSync(pixels); // noise hardly compresses, so the file gets as heavy as asked
  else if (paint) for (let i = 0; i < pixels.length; i += 3) pixels.set(paint(Math.floor(i / (w * h * 3)) / 24), i);
  else for (let i = 0; i < pixels.length; i += 3) {
    const f = Math.floor(i / (w * h * 3));
    pixels.set([(i / 3 + f * 5) % 256, (f * 9) % 256, (i / 90) % 256], i);
  }
  const tone = path.join(dir, `${name}.wav`);
  const head = Buffer.alloc(44);
  const bytes = seconds * 48000 * 2;
  head.write('RIFF'); head.writeUInt32LE(36 + bytes, 4); head.write('WAVEfmt ', 8); head.writeUInt32LE(16, 16); head.writeUInt16LE(1, 20); head.writeUInt16LE(1, 22);
  head.writeUInt32LE(48000, 24); head.writeUInt32LE(96000, 28); head.writeUInt16LE(2, 32); head.writeUInt16LE(16, 34); head.write('data', 36); head.writeUInt32LE(bytes, 40);
  writeFileSync(tone, Buffer.concat([head, Buffer.from(Int16Array.from({ length: bytes / 2 }, (_, i) => 6000 * Math.sin(i / 17)).buffer)]));
  const made = ffmpeg('ffmpeg', ['-v', 'error', '-y', '-f', 'image2pipe', '-frame_size', String(w * h * 3), '-c:v', 'rawvideo', '-pix_fmt', 'rgb24', '-video_size', `${w}x${h}`, '-framerate', '24', '-i', 'pipe:0',
    ...(sound ? ['-i', tone, '-c:a', 'aac'] : []), '-vf', `scale=${size}:out_color_matrix=bt709:out_range=tv`, '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-g', '48', '-movflags', '+faststart', ...extra, file], { input: pixels });
  rmSync(tone);
  assert.equal(made.status, 0, String(made.stderr));
  return file;
};
const run = (cwd, ...args) => spawnSync(process.execPath, [SCRIPT, ...args], { cwd, encoding: 'utf8' });
/** CREDITS.md the way the template writes it (npm run storyboard) */
const credits = (dir, ...pictures) => writeFileSync(path.join(dir, 'CREDITS.md'), `# Credits for pictures, fonts and sound\n\n### Full version, for a YouTube description or a web page\n\n\`\`\`text\nSource pictures from Flickr and Openverse (background removed, recolored, paper edge added)\n\nCC BY 2.0 https://creativecommons.org/licenses/by/2.0/\n${pictures.join('\n')}\n\`\`\`\n`);
const page = (dir) => readFileSync(path.join(dir, 'index.html'), 'utf8');
const clipsIn = (html) => JSON.parse(html.match(/const films = (\[.*\]);/)[1]);

test('one clip: no tabs, the text gives its real length, and the files are ready to upload', (t) => {
  const dir = temp(t);
  clip(dir, 'คลิป ร้านกาแฟ.mp4');
  const out = run(dir, 'คลิป ร้านกาแฟ.mp4', '--title', 'กาแฟ <เช้า> & "บ่าย"', '--out', 'หน้าเว็บ');
  assert.equal(out.status, 0, out.stderr);
  const site = path.join(dir, 'หน้าเว็บ');
  const html = page(site);
  assert.doesNotMatch(html, /__[A-Z]+__|\/\*(CLIPS|SIZES)\*\//, 'a slot was left unfilled');
  assert.match(html, /<title>กาแฟ &lt;เช้า&gt; &amp; &quot;บ่าย&quot;<\/title>/);
  assert.match(html, /Tap the clip to play\. 3 seconds, with sound</);
  assert.match(html, /Download video \(\d+ MB\)/);
  assert.doesNotMatch(html, /class="tabs"|<details>/);
  const [c, ...more] = clipsIn(html);
  assert.equal(more.length, 0);
  assert.match(c.post, /^[\w.-]+\.mp4$/, 'file names on the page have to be plain English letters');
  for (const f of [c.play, c.post, c.cover]) assert.ok(existsSync(path.join(site, f)), f);
  assert.ok(statSync(path.join(site, c.cover)).size > 1000);
  // The list of files can go straight to a publishing tool
  const list = JSON.parse(out.stdout.slice(out.stdout.indexOf('[')));
  assert.deepEqual(list.map((f) => f.as).sort(), readdirSync(site).sort());
  for (const f of list) assert.ok(path.isAbsolute(f.path) && existsSync(f.path));
});

test('two versions: tabs, names, notes, credits and the link, all as ordered', (t) => {
  const dir = temp(t);
  clip(dir, 'a.mp4');
  clip(dir, 'b.mp4', { seconds: 4, sound: false });
  credits(dir, '• "Cat <b>" by Ann https://www.flickr.com/photos/a/1/', '• "Down by the sea" by Bob https://www.flickr.com/photos/b/2/');
  const out = run(dir, 'a.mp4', 'b.mp4', '--title', 'Cats', '--label', 'Without frame', '--label', 'With frame', '--note', '', '--note', 'The comment in the frame is made up', '--credits', 'CREDITS.md', '--link', 'https://claude.ai/artifact/abc', '--out', 'site');
  assert.equal(out.status, 0, out.stderr);
  const html = page(path.join(dir, 'site'));
  const [a, b] = clipsIn(html);
  assert.match(html, new RegExp(`<button id="${a.id}"[^>]*aria-pressed="true">Without frame</button>`));
  assert.match(html, new RegExp(`<button id="${b.id}"[^>]*aria-pressed="false">With frame</button>`));
  assert.equal(b.note, 'The comment in the frame is made up');
  assert.match(b.start, /4 seconds$/, 'a clip without sound must not claim to have it');
  assert.match(html, /<p id="link">https:\/\/claude\.ai\/artifact\/abc<\/p>/);
  assert.match(html, /<summary>Credits<\/summary>\n<p>Source pictures from Flickr and Openverse \(background removed, recolored, paper edge added\)<\/p>/);
  assert.match(html, /<li><a href="https:\/\/www\.flickr\.com\/photos\/a\/1\/">Cat &lt;b&gt;<\/a> by Ann<\/li>/);
  assert.match(html, /<li><a href="https:\/\/www\.flickr\.com\/photos\/b\/2\/">Down by the sea<\/a> by Bob<\/li>/);
  assert.equal(html.match(/<li>/g).length, 2);
});

test('a heavy clip: the download stays within 16 MiB, the file that plays is lighter, and phones can play both', (t) => {
  const dir = temp(t);
  const heavy = clip(dir, 'heavy.mp4', { size: '720:1280:flags=neighbor', noise: true, extra: ['-b:v', '60M', '-maxrate', '60M', '-bufsize', '30M', '-preset', 'ultrafast'] });
  assert.ok(statSync(heavy).size > 17e6, String(statSync(heavy).size));
  const out = run(dir, 'heavy.mp4', '--title', 'Heavy', '--out', 'site');
  assert.equal(out.status, 0, out.stderr);
  const [c] = clipsIn(page(path.join(dir, 'site')));
  const at = (f) => path.join(dir, 'site', f);
  assert.ok(statSync(at(c.post)).size <= 16_777_216, String(statSync(at(c.post)).size));
  assert.ok(statSync(at(c.play)).size < statSync(at(c.post)).size);
  for (const f of [c.play, c.post]) assert.deepEqual(playbackProblems(measure(at(f))), [], f);
  assert.match(c.save, new RegExp(`\\(${Math.round(statSync(at(c.post)).size / 1e6)} MB\\)`));
  // Whoever runs this has to learn that the file on the page is compressed and isn't the original, and what the program is busy with
  assert.match(out.stdout, new RegExp(`heavy\\.mp4 .*${Math.round(statSync(at(c.post)).size / 1e6)} MB, and the original is ${Math.round(statSync(heavy).size / 1e6)} MB`));
  assert.match(out.stdout, /Compressing[^]*Making a lighter file/);
});

test('a clip in a format that some phones can\'t open is converted, and that goes for the download too', (t) => {
  const dir = temp(t);
  clip(dir, 'sound.mp4', { extra: ['-c:a', 'libmp3lame'] });
  clip(dir, 'picture.mp4', { extra: ['-c:v', 'libx265', '-x265-params', 'log-level=error', '-preset', 'ultrafast'] });
  // A recording from a browser or OBS: ordinary picture and sound in another type of file, which doesn't say how long it is
  const recording = ffmpeg('ffmpeg', ['-v', 'error', '-i', clip(dir, 'whole.mp4'), '-c', 'copy', '-f', 'matroska', 'pipe:1']);
  writeFileSync(path.join(dir, 'recording.mp4'), recording.stdout);
  for (const [name, codec] of [['sound', 'mp3'], ['picture', 'hevc'], ['recording', 'matroska']]) {
    const out = run(dir, `${name}.mp4`, '--title', 'x', '--out', name);
    assert.equal(out.status, 0, out.stderr);
    const [c] = clipsIn(page(path.join(dir, name)));
    for (const f of [c.play, c.post]) assert.deepEqual(playbackProblems(measure(path.join(dir, name, f))), [], f);
    assert.match(out.stdout, new RegExp(`\\n${name}\\.mp4 .*converted.*original:\\n .*${codec}`), 'whoever runs this has to learn that the download isn\'t the original');
    assert.doesNotMatch(out.stdout, /Use --/, 'the file is converted already, and this command has no such option');
  }
});

test('a clip larger than 1080p is made smaller wherever the page makes a new file of it', (t) => {
  const dir = temp(t);
  clip(dir, 'large.mp4', { size: '1440:2560:flags=neighbor', noise: true, extra: ['-b:v', '60M', '-maxrate', '60M', '-bufsize', '30M', '-preset', 'ultrafast'] });
  const out = run(dir, 'large.mp4', '--title', 'x', '--out', 'site');
  assert.equal(out.status, 0, out.stderr);
  const [c] = clipsIn(page(path.join(dir, 'site')));
  for (const f of [c.play, c.post]) {
    const v = measure(path.join(dir, 'site', f));
    assert.deepEqual([v.width, v.height], [1080, 1920], f);
    assert.deepEqual(playbackProblems(v), [], f);
  }
});

test('clips with the same name each keep their own file, also on computers where Clip and clip are one name', (t) => {
  const dir = temp(t);
  for (const folder of ['x', 'y']) mkdirSync(path.join(dir, folder));
  const files = [clip(dir, 'a.mp4'), clip(dir, 'a-3.mp4', { seconds: 4 }), clip(path.join(dir, 'x'), 'A.mp4', { seconds: 5 })];
  const out = run(dir, ...files, '--title', 'x', '--out', 'site');
  assert.equal(out.status, 0, out.stderr);
  const clips = clipsIn(page(path.join(dir, 'site')));
  assert.equal(new Set(clips.map((c) => c.post.toLowerCase())).size, 3, clips.map((c) => c.post).join(' '));
  assert.deepEqual(clips.map((c) => Math.round(measure(path.join(dir, 'site', c.post)).durationSec)), [3, 4, 5]);
});

test('files that the computer puts in a folder by itself don\'t stop the page from being built again, and don\'t go online with it', (t) => {
  const dir = temp(t);
  clip(dir, 'a.mp4');
  mkdirSync(path.join(dir, 'site'));
  for (const title of ['x', 'y']) {
    writeFileSync(path.join(dir, 'site', '.DS_Store'), title);
    const out = run(dir, 'a.mp4', '--title', title, '--out', 'site');
    assert.equal(out.status, 0, out.stderr);
    assert.doesNotMatch(out.stdout, /DS_Store/);
    assert.equal(readFileSync(path.join(dir, 'site', '.DS_Store'), 'utf8'), title, 'it belongs to the computer, so it stays');
  }
});

test('a cover without a given time shows the first scene with all its text, in the colors of the clip', (t) => {
  const dir = temp(t);
  const [red, blue] = [[217, 56, 41], [20, 60, 200]];
  clip(dir, 'a.mp4', { seconds: 20, paint: (second) => (second >= 1.2 && second < 2.2 ? red : blue) });
  const out = run(dir, 'a.mp4', '--title', 'x', '--out', 'site');
  assert.equal(out.status, 0, out.stderr);
  const cover = ffmpeg('ffmpeg', ['-v', 'error', '-i', path.join(dir, 'site', 'clip1_cover.jpg'), '-vf', 'scale=1:1:flags=area', '-pix_fmt', 'rgb24', '-c:v', 'rawvideo', '-f', 'image2pipe', 'pipe:1']);
  red.forEach((want, i) => assert.ok(Math.abs(cover.stdout[i] - want) <= 8, `cover ${[...cover.stdout]}, clip ${red}`));
});

test('a wrong command explains the usage, and a folder with other work in it is left alone', (t) => {
  const dir = temp(t);
  clip(dir, 'a.mp4');
  for (const args of [[], ['a.mp4'], ['missing.mp4', '--title', 'x'], ['a.mp4', '--title']]) {
    const out = run(dir, ...args);
    assert.equal(out.status, 1, args.join(' '));
    assert.match(out.stderr, /Usage:|Can't find/);
    assert.doesNotMatch(out.stderr, /\n\s+at /);
  }
  writeFileSync(path.join(dir, 'notes.txt'), 'x');
  const out = run(dir, 'a.mp4', '--title', 'x', '--out', '.');
  assert.equal(out.status, 1);
  assert.match(out.stderr, /has other files/);
  // Building again in the same place works (to add the link after publishing, for example)
  assert.equal(run(dir, 'a.mp4', '--title', 'x', '--out', 'site').status, 0);
  assert.equal(run(dir, 'a.mp4', '--title', 'y', '--out', 'site', '--link', 'https://example.com').status, 0);
  assert.match(page(path.join(dir, 'site')), /<title>y<\/title>/);
});

test('videos of your own in the target folder survive, and so does the old page when the new one fails', (t) => {
  const dir = temp(t);
  clip(dir, 'a.mp4');
  mkdirSync(path.join(dir, 'clips'));
  writeFileSync(path.join(dir, 'clips', 'wedding.mp4'), 'our wedding');
  const mixed = run(dir, 'a.mp4', '--title', 'x', '--out', 'clips');
  assert.equal(mixed.status, 1);
  assert.match(mixed.stderr, /has other files.*--out/);
  assert.deepEqual(readdirSync(path.join(dir, 'clips')), ['wedding.mp4']);
  assert.equal(readFileSync(path.join(dir, 'clips', 'wedding.mp4'), 'utf8'), 'our wedding');

  // Your own web page, or one edited until its list can't be read, must not be replaced either
  for (const [i, own] of ['<h1>My site</h1>', 'const films = [broken];'].entries()) {
    const site = path.join(dir, `own${i}`);
    mkdirSync(site);
    writeFileSync(path.join(site, 'index.html'), own);
    const out = run(dir, 'a.mp4', '--title', 'x', '--out', site);
    assert.equal(out.status, 1);
    assert.match(out.stderr, /has other files.*--out/);
    assert.equal(page(site), own);
  }

  // A video of your own that you added to a page built earlier must not disappear
  assert.equal(run(dir, 'a.mp4', '--title', 'x', '--out', 'site').status, 0);
  writeFileSync(path.join(dir, 'site', 'wedding.mp4'), 'our wedding');
  assert.equal(run(dir, 'a.mp4', '--title', 'y', '--out', 'site').status, 1);
  assert.ok(existsSync(path.join(dir, 'site', 'wedding.mp4')));
  rmSync(path.join(dir, 'site', 'wedding.mp4'));

  const before = readdirSync(path.join(dir, 'site')).map((f) => [f, readFileSync(path.join(dir, 'site', f)).length]);
  writeFileSync(path.join(dir, 'broken.mp4'), 'not a video');
  const broken = run(dir, 'broken.mp4', '--title', 'z', '--out', 'site');
  assert.equal(broken.status, 1);
  assert.doesNotMatch(broken.stderr, /\n\s+at /);
  assert.deepEqual(readdirSync(path.join(dir, 'site')).map((f) => [f, readFileSync(path.join(dir, 'site', f)).length]), before);
  assert.deepEqual(readdirSync(dir).sort(), ['a.mp4', 'broken.mp4', 'clips', 'own0', 'own1', 'site'], 'leaves no temporary folder behind');
});

test('the page itself is in English, status messages and failed downloads included', (t) => {
  const dir = temp(t);
  clip(dir, 'a.mp4');
  assert.equal(run(dir, 'a.mp4', '--title', 'Morning coffee', '--out', 'site').status, 0);
  const html = page(path.join(dir, 'site'));
  assert.match(html, /<html lang="en">/);
  assert.deepEqual(html.match(/[^\n]*[\u0E00-\u0E7F][^\n]*/g) ?? [], []);
  assert.equal(run(dir, 'a.mp4', '--title', 'x', '--lang', 'fr', '--out', 'other').status, 1);
});

test('--lang th: every text of the page is in Thai, and the credits read like Thai too', (t) => {
  const dir = temp(t);
  clip(dir, 'a.mp4');
  clip(dir, 'b.mp4', { sound: false });
  credits(dir, '• "Down by the sea" by Ann https://www.flickr.com/photos/a/1/');
  const out = run(dir, 'a.mp4', 'b.mp4', '--title', 'กาแฟเช้า', '--lang', 'th', '--credits', 'CREDITS.md', '--out', 'site');
  assert.equal(out.status, 0, out.stderr);
  const html = page(path.join(dir, 'site'));
  assert.match(html, /<html lang="th">/);
  assert.match(html, /แตะที่คลิปเพื่อเล่น ยาว 3 วินาที มีเสียง</);
  assert.match(clipsIn(html)[1].start, /ยาว 3 วินาที$/);
  assert.match(html, /ดาวน์โหลดวิดีโอ \(\d+ MB\)/);
  assert.match(html, /aria-label="แบบของคลิป"[^]*>แบบที่ 1<[^]*>แบบที่ 2</);
  assert.match(html, /<summary>เครดิต<\/summary>\n<p>ภาพต้นทางจาก Flickr และ Openverse \(ตัดพื้นหลัง ปรับสี และใส่ขอบกระดาษแล้ว\)<\/p>/);
  assert.match(html, />Down by the sea<\/a> โดย Ann<\/li>/);
  assert.match(html, /aria-label="คลิป กาแฟเช้า"/);
  // Each English text of the page has one of these little words and its code has none, so a match is a text nobody translated
  const texts = html.replace(/<style>[^]*<\/style>|<details>[^]*<\/details>/g, '');
  assert.deepEqual(texts.match(/^.*\b(the|you|your|it|or|no|again|this|press)\b.*$/gim) ?? [], []);
});

test('the Thai texts belong to texts that are on the page', () => {
  const share = new URL('../plugins/paper-collage/skills/share/', import.meta.url);
  const english = readFileSync(new URL('page.html', share), 'utf8');
  const missing = Object.keys(JSON.parse(readFileSync(new URL('page.th.json', share), 'utf8')).page).filter((text) => !english.includes(text));
  assert.deepEqual(missing, []);
});

test('credits that can\'t be read stop the page instead of leaving the photographers out', (t) => {
  const dir = temp(t);
  clip(dir, 'a.mp4');
  writeFileSync(path.join(dir, 'CREDITS.md'), '### แบบเต็ม\n\n```text\nCC BY 2.0 https://creativecommons.org/licenses/by/2.0/\n• Cat โดย Ann https://www.flickr.com/photos/a/1/\n```\n');
  const out = run(dir, 'a.mp4', '--title', 'x', '--credits', 'CREDITS.md', '--out', 'site');
  assert.equal(out.status, 1);
  assert.match(out.stderr, /CREDITS\.md .*npm run storyboard/);
  // A clip that owes nobody a credit has no list, and that is fine
  writeFileSync(path.join(dir, 'CREDITS.md'), '# Credits for pictures, fonts and sound\n\nNo picture in this clip requires a credit.\n');
  assert.equal(run(dir, 'a.mp4', '--title', 'x', '--credits', 'CREDITS.md', '--out', 'site').status, 0);
  assert.doesNotMatch(page(path.join(dir, 'site')), /<details>/);
});

test('the owners of the music and the sounds are named on the page too, with or without pictures that need a credit', (t) => {
  const dir = temp(t);
  clip(dir, 'a.mp4');
  const song = '"Night & day" by Cleo (https://cleo.example/a?b=1&c=2), CC BY 4.0 https://creativecommons.org/licenses/by/4.0/';
  const shown = '&quot;Night &amp; day&quot; by Cleo (<a href="https://cleo.example/a?b=1&amp;c=2">https://cleo.example/a?b=1&amp;c=2</a>), CC BY 4.0 <a href="https://creativecommons.org/licenses/by/4.0/">https://creativecommons.org/licenses/by/4.0/</a>';
  const build = (...more) => {
    const out = run(dir, 'a.mp4', '--title', 'x', '--credits', 'CREDITS.md', '--out', 'site', ...more);
    assert.equal(out.status, 0, out.stderr);
    return page(path.join(dir, 'site')).match(/<details>[^]*<\/details>/)?.[0];
  };
  credits(dir, '• "Cat" by Ann https://www.flickr.com/photos/a/1/', '', `Music: ${song}`);
  assert.ok(build().endsWith(`Cat</a> by Ann</li>\n</ul>\n<p>Music: ${shown}</p>\n</details>`), 'the list of pictures ends before the music');
  // The text ends at the line with three backticks, and not at backticks in the title of a picture
  credits(dir, '• "My ```code``` cup" by Bob https://www.flickr.com/photos/b/2/', '• "Cat" by Ann https://www.flickr.com/photos/a/1/');
  assert.match(build(), /My ```code``` cup<\/a> by Bob<\/li>\n<li>.*Cat<\/a> by Ann<\/li>/);
  // Music is all that needs a credit. The file then has one text to paste, the way the template writes it
  const onlySound = (...lines) => writeFileSync(path.join(dir, 'CREDITS.md'), `# Credits for pictures, fonts and sound\n\n## Text to paste\n\nThe music didn\'t come with this kit.\n\n\`\`\`text\n${lines.join('\n')}\n\`\`\`\n\nIn Thai:\n\n\`\`\`text\nเพลง: ${song}\n\`\`\`\n`);
  onlySound(`Music: ${song}`);
  assert.equal(build(), `<details>\n<summary>Credits</summary>\n<p>Music: ${shown}</p>\n</details>`);
  assert.equal(build('--lang', 'th'), `<details>\n<summary>เครดิต</summary>\n<p>เพลง: ${shown}</p>\n</details>`);
  // A credit of several lines, with an "and" that is part of a name, and an address that ends in a bracket
  onlySound('Music: "Tamacun"', 'by Rodrigo and Gabriela (https://songs.example/Tamacun_(live))', 'Sounds: "Rain" by Dee, https://rain.example/a_(b)_c.');
  const link = (url) => `<a href="${url}">${url}</a>`;
  assert.equal(build('--lang', 'th'), `<details>\n<summary>เครดิต</summary>\n<p>เพลง: &quot;Tamacun&quot;</p>\n<p>by Rodrigo and Gabriela (${link('https://songs.example/Tamacun_(live)')})</p>\n<p>เสียงประกอบ: &quot;Rain&quot; by Dee, ${link('https://rain.example/a_(b)_c')}.</p>\n</details>`);
});
