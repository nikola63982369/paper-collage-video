// The search for free pictures: takes only licenses that allow changes and commercial use, and writes correct credits (never goes online during the tests)
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { pathToFileURL } from 'node:url';
import { creditLine, fromCommons, fromOpenverse, get, getJson, safeName } from '../../scripts/find_photos.mjs';
import { ROOT } from '../../scripts/root.mjs';

test('Openverse: keeps only CC BY, CC0 and public domain pictures that name the photographer and the source page', () => {
  const photo = (more) => ({ title: 'Boat', creator: 'Ann', license: 'by', license_version: '2.0', foreign_landing_url: 'https://www.flickr.com/photos/a/1', url: 'https://live.example/1.jpg', thumbnail: 'https://api.example/1/thumb', width: 1600, height: 1200, ...more });
  const got = fromOpenverse({ results: [
    photo(),
    photo({ license: 'cc0', license_version: '1.0', title: null }),
    photo({ license: 'pdm', license_version: '1.0', creator: null }),
    photo({ license: 'by-nc' }), photo({ license: 'by-nd' }), photo({ license: 'by-sa' }),
    photo({ creator: null }), photo({ license_version: '2.1' }), photo({ width: 300, height: 200 }),
  ] });
  assert.deepEqual(got.map((p) => p.license), ['CC BY 2.0', 'CC0', 'PDM']);
  assert.equal(got[0].page, 'https://www.flickr.com/photos/a/1');
  assert.equal(got[1].title, 'Untitled');
  assert.equal(got[2].author, 'Unknown author', 'public domain pictures don\'t require a credit');
});

test('Wikimedia Commons: reads the license and the photographer from the picture\'s data, and turns down SA licenses and national versions', () => {
  const file = (n, licence, artist = '<a href="//commons.wikimedia.org/wiki/User:Bob">Bob &amp; Co</a>') => ({
    title: `File:Temple ${n}.jpg`, index: n,
    imageinfo: [{ width: 2000, height: 1500, url: `https://upload.example/${n}.jpg`, thumburl: `https://upload.example/t${n}.jpg`, descriptionurl: `https://commons.wikimedia.org/wiki/File:Temple_${n}.jpg`,
      extmetadata: { LicenseShortName: { value: licence }, Artist: { value: artist } } }],
  });
  const got = fromCommons({ query: { pages: { 9: file(3, 'CC0'), 4: file(1, 'CC BY 4.0'), 5: file(2, 'CC BY-SA 4.0'), 6: file(4, 'CC BY 3.0 de'), 7: file(5, 'Public domain'), 8: { title: 'File:x.jpg' } } } });
  assert.deepEqual(got.map((p) => [p.title, p.author, p.license]), [['Temple 1', 'Bob & Co', 'CC BY 4.0'], ['Temple 3', 'Bob & Co', 'CC0']]);
  assert.deepEqual(fromCommons({}), []);
});

test('Wikimedia Commons: large pictures are downloaded at the 1920 px size the site keeps ready, because full-size files are limited', () => {
  const at = 'https://upload.wikimedia.org/wikipedia/commons';
  const page = (width, name, thumb) => ({ query: { pages: { 1: { title: `File:${name}`, imageinfo: [{ width, height: 1000, url: `${at}/a/ab/${name}`, thumburl: thumb, descriptionurl: 'https://commons.wikimedia.org/wiki/File:x',
    extmetadata: { LicenseShortName: { value: 'CC0' } } }] } } } });
  const file = (...args) => fromCommons(page(...args))[0].file;
  assert.equal(file(5000, '9px-Cup.jpg', `${at}/thumb/a/ab/9px-Cup.jpg/500px-9px-Cup.jpg`), `${at}/thumb/a/ab/9px-Cup.jpg/1920px-9px-Cup.jpg`);
  assert.equal(file(5000, 'Cup.tif', `${at}/thumb/a/ab/Cup.tif/lossy-page1-500px-Cup.tif.jpg`), `${at}/thumb/a/ab/Cup.tif/lossy-page1-1920px-Cup.tif.jpg`);
  assert.equal(file(1600, 'Cup.jpg', `${at}/thumb/a/ab/Cup.jpg/500px-Cup.jpg`), `${at}/a/ab/Cup.jpg`, 'smaller than 1920 uses the full file');
  assert.equal(file(5000, 'Cup.jpg', undefined), `${at}/a/ab/Cup.jpg`);
});

test('a download never overwrites a picture the user put in raw_fg/, even with another file extension', (t) => {
  const dir = mkdtempSync(path.join(tmpdir(), 'photos-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  cpSync(path.join(ROOT, 'scripts'), path.join(dir, 'scripts'), { recursive: true });
  for (const f of ['raw_fg', 'out/photos']) mkdirSync(path.join(dir, f), { recursive: true });
  writeFileSync(path.join(dir, 'raw_fg', 'cup.JPEG'), 'photo of the shop');
  writeFileSync(path.join(dir, 'out', 'photos', 'results.json'), JSON.stringify([{ title: 'Cup', author: 'Ann', license: 'CC0', page: 'https://photos.invalid/1', file: 'https://photos.invalid/1.jpg' }]));
  const out = spawnSync(process.execPath, [path.join(dir, 'scripts', 'find_photos.mjs'), '--get', '1', 'cup'], { encoding: 'utf8' });
  assert.equal(out.status, 1);
  assert.match(out.stderr, /cup\.JPEG.*Use another name/);
  assert.deepEqual(readdirSync(path.join(dir, 'raw_fg')), ['cup.JPEG']);
  assert.equal(readFileSync(path.join(dir, 'raw_fg', 'cup.JPEG'), 'utf8'), 'photo of the shop');
});

test('after a download it reminds people to read what the photographer wrote, because the name of the license isn\'t enough', (t) => {
  const dir = mkdtempSync(path.join(tmpdir(), 'photos-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  cpSync(path.join(ROOT, 'scripts'), path.join(dir, 'scripts'), { recursive: true });
  mkdirSync(path.join(dir, 'out', 'photos'), { recursive: true });
  writeFileSync(path.join(dir, 'out', 'photos', 'results.json'), JSON.stringify([{ title: 'Cup', author: 'Ann', license: 'CC BY 2.0', page: 'https://photos.example/1', file: 'https://photos.example/1.jpg' }]));
  writeFileSync(path.join(dir, 'web.mjs'), "globalThis.fetch = async () => new Response('picture');");
  const out = spawnSync(process.execPath, ['--import', pathToFileURL(path.join(dir, 'web.mjs')).href, path.join(dir, 'scripts', 'find_photos.mjs'), '--get', '1', 'cup'], { encoding: 'utf8' });
  assert.equal(out.status, 0, out.stderr);
  assert.match(out.stdout, /https:\/\/photos\.example\/1 .*what the photographer wrote/);
  assert.match(out.stdout, /cup: \{ title: 'Cup', author: 'Ann'/);
});

test('a new search deletes only the results of the last one, and leaves the user\'s own files in that folder alone', (t) => {
  const dir = mkdtempSync(path.join(tmpdir(), 'photos-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  cpSync(path.join(ROOT, 'scripts'), path.join(dir, 'scripts'), { recursive: true });
  const found = path.join(dir, 'out', 'photos');
  mkdirSync(found, { recursive: true });
  for (const name of ['1.jpg', '12.jpg', 'results.json', 'my_notes.txt', 'shop.png', '3 (1).jpg']) writeFileSync(path.join(found, name), 'old');
  // Pretend picture sites: Openverse finds one picture and Commons finds none
  writeFileSync(path.join(dir, 'web.mjs'), `globalThis.fetch = async (url) => String(url).startsWith('https://api.openverse.org')
    ? new Response(JSON.stringify({ results: [{ title: 'Cup', creator: 'Ann', license: 'cc0', license_version: '1.0', foreign_landing_url: 'https://photos.example/1', url: 'https://photos.example/1.jpg', width: 1600, height: 1200 }] }))
    : String(url).includes('commons.wikimedia.org') ? new Response('{}') : new Response('new picture');`);
  const out = spawnSync(process.execPath, ['--import', pathToFileURL(path.join(dir, 'web.mjs')).href, path.join(dir, 'scripts', 'find_photos.mjs'), 'cup'], { encoding: 'utf8' });
  assert.equal(out.status, 0, out.stderr);
  assert.deepEqual(readdirSync(found).sort(), ['1.jpg', '3 (1).jpg', 'my_notes.txt', 'results.json', 'shop.png']);
  assert.equal(readFileSync(path.join(found, '1.jpg'), 'utf8'), 'new picture');
});

test('control codes hidden in a picture\'s title can\'t disturb the terminal, and links have to be real web pages', () => {
  const photo = (more) => ({ title: 'Boat', creator: 'Ann', license: 'by', license_version: '2.0', foreign_landing_url: 'https://www.flickr.com/photos/a/1', url: 'https://live.example/1.jpg', width: 1600, height: 1200, ...more });
  const [got, ...rest] = fromOpenverse({ results: [
    photo({ title: '\u001b[2J\u001b[1;31mFAKE\u001b[0m \u009d0;owned\u0007', creator: 'A\u0000nn\u007f', foreign_landing_url: 'https://www.flickr.com/photos/a/1\u001b[2J' }),
    photo({ foreign_landing_url: 'javascript:alert(1)' }), photo({ url: 'file:///etc/passwd' }),
  ] });
  assert.doesNotMatch(JSON.stringify(Object.values(got)) + Object.values(got).join(''), /[\u0000-\u001f\u007f-\u009f]/);
  assert.match(got.title, /FAKE/);
  assert.deepEqual(rest, []);
});

test('the credit entry can be pasted into credits.ts as it is, even when a title has quotes or line breaks', () => {
  const line = creditLine('boat', { title: "Ann's \n\"boat\"", author: 'O\'Hara', license: 'CC BY 2.0', page: 'https://example.com/1' });
  assert.deepEqual(new Function(`return { ${line} }`)(), { boat: { title: 'Ann\'s "boat"', author: "O'Hara", license: 'CC BY 2.0', page: 'https://example.com/1' } });
});

test('a piece name has to be English that works as a file name and a variable name', () => {
  assert.equal(safeName('coffee_cup2'), true);
  for (const bad of ['กาแฟ', '../x', '2cups', 'a-b', '', 'a b']) assert.equal(safeName(bad), false, bad);
});

test('when a site limits requests, a short wait is followed by another try, and a long one is reported with its time and doesn\'t hang', async (t) => {
  const answers = [];
  const asked = [];
  t.mock.method(globalThis, 'fetch', async (url, how) => { asked.push(how.headers['User-Agent']); return answers.shift(); });
  const busy = (seconds) => new Response('busy', { status: 429, headers: { 'retry-after': String(seconds) } });

  answers.push(busy(0), new Response('ok'));
  assert.equal(await (await get('https://photos.example/a')).text(), 'ok');
  assert.equal(asked.length, 2);
  assert.match(asked[0], /^[\w-]+\/[\d.]+$/, 'no name, email address or link goes out with a request unless the user set one');
  t.after(() => delete process.env.PHOTOS_CONTACT);
  process.env.PHOTOS_CONTACT = 'https://me.example';
  answers.push(new Response('ok'));
  await get('https://photos.example/a');
  assert.match(asked[2], /\(https:\/\/me\.example\)$/);

  answers.push(busy(30598));
  await assert.rejects(get('https://photos.example/a'), /photos\.example.*limits how often.*9 hours/);
  answers.push(busy(0), busy(1500));
  await assert.rejects(get('https://photos.example/a'), /25 minutes/);
  answers.push(busy(0), busy(0), busy(0));
  await assert.rejects(get('https://photos.example/a'), /1 minute\b/);
  answers.push(new Response('no', { status: 404 }));
  await assert.rejects(get('https://photos.example/a'), /photos\.example answered 404/);
  assert.equal(answers.length, 0);
});

test('Commons answers 200 but says its search is busy: tries again, and doesn\'t claim that there are no pictures', async (t) => {
  const answers = [];
  t.mock.method(globalThis, 'fetch', async () => new Response(JSON.stringify(answers.shift())));
  const busy = { error: { code: 'cirrussearch-too-busy-error', info: 'Search is currently too busy. Please try again later.' } };
  answers.push(busy, { query: { pages: {} } });
  assert.deepEqual(await getJson('https://photos.example/a', 0), { query: { pages: {} } });
  answers.push(busy, busy, busy);
  await assert.rejects(getJson('https://photos.example/a', 0), /photos\.example.*too busy/);
  assert.equal(answers.length, 0);
});
