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

/** Stands in for the internet during one test (the test runner's own mock can't replace fetch in the first versions of Node 22) */
const web = (t, answer) => {
  const real = globalThis.fetch;
  t.after(() => { globalThis.fetch = real; });
  globalThis.fetch = answer;
};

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

test('a background has to fill the tall screen after cropping: at least 1080 wide and 1920 high', () => {
  const photo = (width, height) => ({ title: `${width}x${height}`, creator: 'Ann', license: 'cc0', license_version: '1.0', foreign_landing_url: 'https://photos.example/1', url: 'https://photos.example/1.jpg', width, height });
  const results = [photo(1080, 1920), photo(2560, 1440), photo(3000, 2000), photo(1000, 3000), photo(1920, 1080), photo(4000, 1919)];
  assert.deepEqual(fromOpenverse({ results }, { background: true }).map((p) => p.title), ['1080x1920', '3000x2000']);
  assert.equal(fromOpenverse({ results }).length, 6, 'an ordinary search takes them all');
});

test('Wikimedia Commons: a background is downloaded at the smallest size kept ready that is still high enough, because a wide picture loses its sides', () => {
  const at = 'https://upload.wikimedia.org/wikipedia/commons';
  const file = (width, height) => fromCommons({ query: { pages: { 1: { title: 'File:Sky.jpg', imageinfo: [{ width, height, url: `${at}/a/ab/Sky.jpg`, thumburl: `${at}/thumb/a/ab/Sky.jpg/500px-Sky.jpg`, descriptionurl: 'https://commons.wikimedia.org/wiki/File:Sky.jpg',
    extmetadata: { LicenseShortName: { value: 'CC0' } } }] } } } }, { background: true })[0]?.file.replace(at, '');
  assert.equal(file(6000, 4000), '/thumb/a/ab/Sky.jpg/3840px-Sky.jpg', '1920 px wide would only be 1280 high');
  assert.equal(file(4000, 6000), '/thumb/a/ab/Sky.jpg/1920px-Sky.jpg');
  assert.equal(file(3000, 2200), '/a/ab/Sky.jpg', 'no smaller size is high enough');
  assert.equal(file(12000, 4000), '/a/ab/Sky.jpg', 'a panorama has only its full size');
  assert.equal(file(3000, 1900), undefined);
});

test('npm run photos background: asks both sites for large pictures only, and the one you choose is saved under a name that keeps its background', (t) => {
  const dir = mkdtempSync(path.join(tmpdir(), 'photos-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  cpSync(path.join(ROOT, 'scripts'), path.join(dir, 'scripts'), { recursive: true });
  writeFileSync(path.join(dir, 'web.mjs'), `import { appendFileSync } from 'node:fs';
    globalThis.fetch = async (url) => {
      appendFileSync(${JSON.stringify(path.join(dir, 'asked.txt'))}, decodeURIComponent(String(url)).replaceAll('+', ' ') + '\\n');
      return String(url).startsWith('https://api.openverse.org')
        ? new Response(JSON.stringify({ results: [[1600, 1200], [3000, 4000]].map(([width, height], i) => ({ title: 'Temple ' + i, creator: 'Ann', license: 'cc0', license_version: '1.0', foreign_landing_url: 'https://photos.example/' + i, url: 'https://photos.example/' + i + '.jpg', width, height })) }))
        : String(url).includes('commons.wikimedia.org') ? new Response('{}') : new Response('picture');
    };`);
  const run = (...args) => spawnSync(process.execPath, ['--import', pathToFileURL(path.join(dir, 'web.mjs')).href, path.join(dir, 'scripts', 'find_photos.mjs'), ...args], { encoding: 'utf8' });
  const list = run('background', 'temple at night');
  assert.equal(list.status, 0, list.stderr);
  assert.match(list.stdout, /^ 1  CC0        3000×4000  Temple 1 /);
  assert.doesNotMatch(list.stdout, /Temple 0/);
  const asked = readFileSync(path.join(dir, 'asked.txt'), 'utf8');
  assert.match(asked, /openverse[^\n]*q=temple at night&[^\n]*size=large/);
  assert.match(asked, /commons[^\n]*temple at night filetype:bitmap filew:>1079 fileh:>1919 /);
  const got = run('get', '1', 'temple');
  assert.deepEqual(readdirSync(path.join(dir, 'raw_fg')), ['bg_temple.jpg'], 'remove_bg.py crops names that start with bg_ and leaves their background in');
  assert.match(got.stdout, /bg_temple: \{ title: 'Temple 1'/);
  assert.equal(run('get', '1', 'bg_other').status, 0);
  assert.deepEqual(readdirSync(path.join(dir, 'raw_fg')), ['bg_other.jpg', 'bg_temple.jpg'], 'the start of the name isn\'t added twice');
  // An ordinary search after that goes back to ordinary names
  run('temple');
  run('get', '1', 'cup');
  assert.ok(readdirSync(path.join(dir, 'raw_fg')).includes('cup.jpg'));
  assert.match(run('background').stderr, /Usage: [^\n]*npm run photos background "search words in English"/);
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

test('some photographers fill the field for their name with a whole paragraph: the list stays short, and a download says what belongs in the credit', (t) => {
  const dir = mkdtempSync(path.join(tmpdir(), 'photos-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  cpSync(path.join(ROOT, 'scripts'), path.join(dir, 'scripts'), { recursive: true });
  const long = 'This image was produced by me, Ann Example (user:ann). I release my pictures to the public domain, and would still like to be named as the photographer.';
  writeFileSync(path.join(dir, 'web.mjs'), `globalThis.fetch = async (url) => String(url).startsWith('https://api.openverse.org')
    ? new Response(JSON.stringify({ results: [${JSON.stringify(long)}, 'Bob'].map((creator, i) => ({ title: 'Cup', creator, license: 'cc0', license_version: '1.0', foreign_landing_url: 'https://photos.example/' + i, url: 'https://photos.example/' + i + '.jpg', width: 1600, height: 1200 })) }))
    : new Response('{}');`);
  const run = (...args) => spawnSync(process.execPath, ['--import', pathToFileURL(path.join(dir, 'web.mjs')).href, path.join(dir, 'scripts', 'find_photos.mjs'), ...args], { encoding: 'utf8' });

  const list = run('cup');
  assert.equal(list.status, 0, list.stderr);
  assert.match(list.stdout, /  Cup  by This image was produced by me, Ann Example [^\n]{0,20}…\n/);
  assert.match(list.stdout, /  Cup  by Bob\n/);
  // The credit line keeps the whole text, because only a person can tell which part of it is the name
  const get = run('get', '1', 'cup');
  assert.match(get.stdout, /author: 'This image was produced by me, [^\n]*as the photographer\.'/);
  assert.match(get.stdout, /author is a longer text here[^\n]*only the photographer's name/);
  assert.doesNotMatch(run('get', '2', 'cup2').stdout, /longer text/);
});

test('a picture can be chosen without typing dashes, which older versions of npm lose on Windows', (t) => {
  const dir = mkdtempSync(path.join(tmpdir(), 'photos-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  cpSync(path.join(ROOT, 'scripts'), path.join(dir, 'scripts'), { recursive: true });
  mkdirSync(path.join(dir, 'out', 'photos'), { recursive: true });
  writeFileSync(path.join(dir, 'out', 'photos', 'results.json'), JSON.stringify([{ title: 'Cup', author: 'Ann', license: 'CC0', page: 'https://photos.example/1', file: 'https://photos.example/1.jpg' }]));
  writeFileSync(path.join(dir, 'web.mjs'), "globalThis.fetch = async (url) => /openverse|wikimedia/.test(url) ? new Response('{}') : new Response('picture');");
  const run = (...args) => spawnSync(process.execPath, ['--import', pathToFileURL(path.join(dir, 'web.mjs')).href, path.join(dir, 'scripts', 'find_photos.mjs'), ...args], { encoding: 'utf8' });
  const out = run('get', '1', 'cup');
  assert.equal(out.status, 0, out.stderr);
  assert.match(out.stdout, /cup: \{ title: 'Cup'/);
  assert.deepEqual(readdirSync(path.join(dir, 'raw_fg')), ['cup.jpg']);
  // Without a name for the piece it explains the command, and doesn't search for "get 1"
  for (const args of [['get', '1'], ['--get', '1'], []]) assert.match(run(...args).stderr, /Usage: npm run photos "search words in English" .*npm run photos get <number> <piece_name>/, args.join(' '));
  assert.match(run('get', 'well', 'card').stdout, /No picture you can use was found for "get well card"/);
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
  assert.deepEqual(Object.keys(new Function(`return { ${creditLine('20260415_1', { title: 'Boat', author: 'Ann', license: 'CC0', page: 'https://example.com/1' })} }`)()), ['20260415_1'], 'a phone names photos after the date');
  assert.deepEqual(new Function(`return { ${line} }`)(), { boat: { title: 'Ann\'s "boat"', author: "O'Hara", license: 'CC BY 2.0', page: 'https://example.com/1' } });
});

test('a piece name has to be English that works as a file name and a variable name', () => {
  assert.equal(safeName('coffee_cup2'), true);
  for (const bad of ['กาแฟ', '../x', '2cups', 'a-b', '', 'a b']) assert.equal(safeName(bad), false, bad);
});

test('when a site limits requests, a short wait is followed by another try, and a long one is reported with its time and doesn\'t hang', async (t) => {
  const answers = [];
  const asked = [];
  web(t, async (url, how) => { asked.push(how.headers['User-Agent']); return answers.shift(); });
  const busy = (seconds) => new Response('busy', { status: 429, headers: { 'retry-after': String(seconds) } });

  answers.push(busy(0), new Response('ok'));
  assert.equal(await (await get('https://photos.example/a')).text(), 'ok');
  assert.equal(asked.length, 2);
  assert.match(asked[0], /^[\w-]+\/[\d.]+$/, 'no name, email address or link goes out with a request unless the user set one');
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

test('the contact in PHOTOS_CONTACT goes to Wikimedia, which asks for one, and to no other site', async (t) => {
  t.after(() => delete process.env.PHOTOS_CONTACT);
  process.env.PHOTOS_CONTACT = 'https://me.example';
  const asked = [];
  web(t, async (url, how) => { asked.push(how.headers['User-Agent']); return new Response('ok'); });
  for (const site of ['commons.wikimedia.org', 'upload.wikimedia.org', 'api.openverse.org', 'live.staticflickr.com', 'wikimedia.org.example', 'notwikimedia.org']) await get(`https://${site}/a`);
  assert.deepEqual(asked.map((agent) => agent.includes('me.example')), [true, true, false, false, false, false]);
});

test('previews and pictures are only fetched from sites on the internet, over https, and never from a device on the user\'s own network', async (t) => {
  const own = ['http://192.168.1.1/reboot', 'https://127.0.0.1/x', 'https://2130706433/x', 'https://[::1]/x', 'https://localhost/x', 'https://router/x', 'https://nas.local/x', 'https://printer.lan./x', 'file:///etc/passwd'];
  const photo = (more) => ({ title: 'Boat', creator: 'Ann', license: 'by', license_version: '2.0', foreign_landing_url: 'https://www.flickr.com/photos/a/1', url: 'https://live.example/1.jpg', width: 1600, height: 1200, ...more });
  assert.deepEqual(fromOpenverse({ results: own.map((url) => photo({ url })) }), []);
  assert.deepEqual(fromOpenverse({ results: own.map((thumbnail) => photo({ thumbnail })) }).map((p) => p.thumb), own.map(() => null), 'the picture itself can still be used');
  assert.equal(fromOpenverse({ results: [photo({ url: 'http://museum.example/1.jpg' })] })[0].file, 'https://museum.example/1.jpg');

  const asked = [];
  const moved = {
    'https://photos.example/moved': '/new.jpg',
    'https://photos.example/round': 'https://photos.example/round',
    'https://photos.example/trap': 'http://192.168.1.1/reboot',
    'https://photos.example/thai': Buffer.from('/รูป.jpg').toString('latin1'), // some sites write Thai letters as they are, and fetch hands over their bytes one by one
  };
  const pictures = { 'https://photos.example/new.jpg': 'picture', 'https://photos.example/%E0%B8%A3%E0%B8%B9%E0%B8%9B.jpg': 'Thai picture' };
  web(t, async (url, how) => {
    asked.push(String(url));
    if (!moved[url]) return new Response(pictures[url] ?? 'the page of a router');
    // Like the real fetch, which goes to the new address by itself, whatever it is, unless it's told not to
    return how.redirect === 'manual' ? new Response(null, { status: 302, headers: { location: moved[url] } }) : globalThis.fetch(new URL(moved[url], url).href, how);
  });
  for (const url of own) await assert.rejects(get(url), /isn't a web address that this program downloads from/, url);
  assert.deepEqual(asked, []);
  await assert.rejects(get('https://photos.example/trap'), /192\.168\.1\.1/);
  assert.deepEqual(asked.splice(0), ['https://photos.example/trap']);
  assert.equal(await (await get('https://photos.example/moved')).text(), 'picture', 'a picture that has moved is still found');
  assert.equal(await (await get('https://photos.example/thai')).text(), 'Thai picture');
  await assert.rejects(get('https://photos.example/round'), /photos\.example/);
  assert.ok(asked.length < 12, 'a link that leads to itself doesn\'t go on forever');
});

test('Commons answers 200 but says its search is busy: tries again, and doesn\'t claim that there are no pictures', async (t) => {
  const answers = [];
  web(t, async () => new Response(JSON.stringify(answers.shift())));
  const busy = { error: { code: 'cirrussearch-too-busy-error', info: 'Search is currently too busy. Please try again later.' } };
  answers.push(busy, { query: { pages: {} } });
  assert.deepEqual(await getJson('https://photos.example/a', 0), { query: { pages: {} } });
  answers.push(busy, busy, busy);
  await assert.rejects(getJson('https://photos.example/a', 0), /photos\.example.*too busy/);
  assert.equal(answers.length, 0);
});
