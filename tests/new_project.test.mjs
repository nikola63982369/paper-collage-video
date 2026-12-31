// The command that makes a project: the project is complete, no existing work is overwritten, and the example has the same shape as the template
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const SCRIPT = fileURLToPath(new URL('../plugins/paper-collage/scripts/new_project.mjs', import.meta.url));
const temp = (t) => {
  const dir = mkdtempSync(path.join(tmpdir(), 'paper collage '));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
};
const run = (cwd, ...args) => spawnSync(process.execPath, [SCRIPT, ...args], { cwd, encoding: 'utf8' });

test('a new project has all its files, is named after its folder, and says which commands come next', (t) => {
  const dir = temp(t);
  const out = run(dir, 'my-clip');
  assert.equal(out.status, 0, out.stderr);
  for (const f of ['package.json', 'package-lock.json', '.gitignore', 'facts.json', 'src/data/storyboard.ts', 'public/assets/balloon.webp', 'scripts/check_video.mjs', 'raw_fg/.gitkeep', 'LICENSE'])
    assert.ok(existsSync(path.join(dir, 'my-clip', f)), `${f} is missing`);
  assert.equal(JSON.parse(readFileSync(path.join(dir, 'my-clip', 'package.json'), 'utf8')).name, 'my-clip');
  assert.equal(JSON.parse(readFileSync(path.join(dir, 'my-clip', 'package-lock.json'), 'utf8')).packages[''].name, 'my-clip');
  assert.match(out.stdout, /npm install/);
  assert.match(out.stdout, /my-clip/);
});

test('a folder name in Thai or with spaces still gives a package name that npm accepts', (t) => {
  const dir = temp(t);
  const out = run(dir, 'คลิป ร้านกาแฟ');
  assert.equal(out.status, 0, out.stderr);
  assert.match(JSON.parse(readFileSync(path.join(dir, 'คลิป ร้านกาแฟ', 'package.json'), 'utf8')).name, /^[a-z0-9][a-z0-9._-]*$/);
  assert.match(out.stdout, /cd "/, 'a name with a space needs quotes');
});

test('a folder with work in it isn\'t touched', (t) => {
  const dir = temp(t);
  mkdirSync(path.join(dir, 'used'));
  writeFileSync(path.join(dir, 'used', 'work.txt'), 'earlier work');
  const out = run(dir, 'used');
  assert.equal(out.status, 1);
  assert.match(out.stderr, /isn't empty/);
  assert.deepEqual(readdirSync(path.join(dir, 'used')), ['work.txt']);
  assert.doesNotMatch(out.stderr, /\n\s+at /);
  // The name belongs to a file, not to a folder
  writeFileSync(path.join(dir, 'clip.mp4'), 'earlier work');
  const file = run(dir, 'clip.mp4');
  assert.equal(file.status, 1);
  assert.match(file.stderr, /clip\.mp4.*Use another name/);
  assert.doesNotMatch(file.stderr, /\n\s+at /);
  assert.equal(readFileSync(path.join(dir, 'clip.mp4'), 'utf8'), 'earlier work');
});

test('a folder that holds nothing but files the computer put there by itself counts as empty', (t) => {
  const dir = temp(t);
  mkdirSync(path.join(dir, 'my-clip'));
  // macOS and Windows leave these behind in any folder that someone has looked into
  for (const name of ['.DS_Store', 'Thumbs.db', 'desktop.ini']) writeFileSync(path.join(dir, 'my-clip', name), 'x');
  const out = run(dir, 'my-clip');
  assert.equal(out.status, 0, out.stderr);
  assert.ok(existsSync(path.join(dir, 'my-clip', 'package.json')));
});

test('the restaurant example puts its content over the template, and brings its credits and the sources of its facts', (t) => {
  const dir = temp(t);
  const out = run(dir, 'food', '--example', 'bangkok-thai-food');
  assert.equal(out.status, 0, out.stderr);
  const root = path.join(dir, 'food');
  assert.match(readFileSync(path.join(root, 'src/data/storyboard.ts'), 'utf8'), /ทิพย์สมัย/);
  for (const f of ['public/assets/padthai.webp', 'public/sfx/music_food.wav', 'public/sfx/whoosh_fast.wav', 'CREDITS.md', 'facts.json', 'src/MainVideo.tsx'])
    assert.ok(existsSync(path.join(root, f)), `${f} is missing`);
});

test('the anime example brings its look, its drawings and the program that draws them', (t) => {
  const dir = temp(t);
  const out = run(dir, 'noodles', '--example', 'evening-noodles');
  assert.equal(out.status, 0, out.stderr);
  const root = path.join(dir, 'noodles');
  assert.match(readFileSync(path.join(root, 'src/data/storyboard.ts'), 'utf8'), /look: 'anime'/);
  for (const f of ['public/assets/cat_back.webp', 'public/assets/tail_16.webp', 'public/sfx/night_air.wav', 'public/sfx/whoosh_fast.wav', 'art/pieces.mjs', 'scripts/draw.mjs', 'scripts/voice.mjs', 'raw_voice/.gitkeep', 'AGENTS.md'])
    assert.ok(existsSync(path.join(root, f)), `${f} is missing`);
});

test('the lists of the kit\'s own sounds match the files, in the template and in the examples', () => {
  const plugin = new URL('../plugins/paper-collage/', import.meta.url);
  const listIn = (project) => JSON.parse(readFileSync(new URL(`${project}/scripts/sounds.json`, plugin), 'utf8'));
  const soundsIn = (project) => {
    const folder = fileURLToPath(new URL(`${project}/public/sfx/`, plugin));
    return Object.fromEntries(readdirSync(folder).filter((name) => name.endsWith('.wav'))
      .map((name) => [path.parse(name).name, createHash('sha256').update(readFileSync(path.join(folder, name))).digest('hex').slice(0, 16)]));
  };
  assert.deepEqual(listIn('template'), soundsIn('template'));
  // The list of an example takes the place of the template's, so it has to name the template's sounds too
  for (const example of ['bangkok-thai-food', 'evening-noodles'])
    assert.deepEqual(listIn(`examples/${example}`), { ...soundsIn('template'), ...soundsIn(`examples/${example}`) }, example);
});

test('without a name, or with an example that doesn\'t exist, it shows how to use it and creates nothing', (t) => {
  const dir = temp(t);
  for (const args of [[], ['x', '--example', 'nope'], ['x', '--exmaple']]) {
    const out = run(dir, ...args);
    assert.equal(out.status, 1, args.join(' '));
    assert.match(out.stderr, /Usage:|bangkok-thai-food/);
  }
  assert.deepEqual(readdirSync(dir), []);
});
