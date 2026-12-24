// npm test has to pass for every good clip, and not only for the one that comes with the kit
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { cpSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { ffmpeg } from '../../scripts/ffmpeg.mjs';
import { ROOT } from '../../scripts/root.mjs';

const node = (dir, ...args) => new Promise((done) => {
  // With NODE_TEST_CONTEXT, node --test would see that a test has started it, and run nothing
  const run = spawn(process.execPath, args, { cwd: dir, env: { ...process.env, NODE_TEST_CONTEXT: undefined } });
  let said = '';
  for (const out of [run.stdout, run.stderr]) out.setEncoding('utf8').on('data', (text) => { said += text; });
  run.on('close', (status) => done({ status, said }));
});

/** A copy of this project. testsWith changes its storyboard and runs its tests */
const copyOf = (t) => {
  const dir = mkdtempSync(path.join(tmpdir(), 'clip-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  cpSync(ROOT, dir, { recursive: true, filter: (from) => from === ROOT || !['node_modules', 'out', '.git', 'kit'].includes(path.basename(from)) });
  symlinkSync(path.join(ROOT, 'node_modules'), path.join(dir, 'node_modules'), 'junction');
  const board = path.join(dir, 'src', 'data', 'storyboard.ts');
  const good = readFileSync(board, 'utf8');
  const testsWith = async (from, to) => {
    assert.ok(good.includes(from), from);
    writeFileSync(board, good.replace(from, to));
    const written = await node(dir, 'scripts/export_storyboard.mjs');
    assert.equal(written.status, 0, written.said);
    return node(dir, '--test', '--test-reporter=spec', 'tests/*.test.mjs');
  };
  return { dir, testsWith };
};

test('npm test passes for a clip of one scene, and for a clip of two', async (t) => {
  await Promise.all([1, 2].map(async (scenes) => {
    const { status, said } = await copyOf(t).testsWith('computeTimeline(BOARD)', `computeTimeline(BOARD.slice(0, ${scenes}))`);
    assert.match(said, /ℹ pass [1-9]/);
    assert.equal(status, 0, said.slice(said.indexOf('failing tests')));
  }));
});

test('npm test names a picture of your own that the clip doesn\'t use, and leaves alone what the computer puts between the pictures', async (t) => {
  const { dir } = copyOf(t);
  const add = (...names) => names.forEach((name) => writeFileSync(path.join(dir, 'public', 'assets', name), ''));
  const unused = () => node(dir, '--test', '--test-reporter=spec', '--test-name-pattern=no unused pictures', 'tests/export.test.mjs');
  add('.DS_Store', 'Thumbs.db', 'desktop.ini', 'cup.webp.part'); // the last one is from a remove_bg.py that was stopped halfway
  const good = await unused();
  assert.match(good.said, /ℹ pass 1/);
  assert.equal(good.status, 0, good.said.slice(good.said.indexOf('failing tests')));
  add('my_dish.webp', 'my_shop.JPG');
  const { status, said } = await unused();
  assert.equal(status, 1);
  for (const name of ['my_dish.webp', 'my_shop.JPG']) assert.match(said, new RegExp(`delete this file, or use it in the storyboard[^]*'${name}'`));
});

test('npm test says how loud a voiceover can be, and passes with that volume', async (t) => {
  const { dir, testsWith } = copyOf(t);
  const voice = Buffer.from(Int16Array.from({ length: 48000 * 2 * 5 }, (_, i) => 30000 * Math.sin((i >> 1) / 25)).buffer);
  const made = ffmpeg('ffmpeg', ['-v', 'error', '-f', 's16le', '-ar', '48000', '-ac', '2', '-i', 'pipe:0', path.join(dir, 'public', 'sfx', 'voice.wav')], { input: voice });
  assert.equal(made.status, 0, String(made.stderr));
  const testsAt = (volume) => testsWith('AudioConfig = {', `AudioConfig = {\n  voiceSrc: 'sfx/voice.wav',\n  voiceVolume: ${volume},`);
  const loud = await testsAt(1);
  assert.equal(loud.status, 1, 'a voice at full level is too loud together with the music');
  const { status, said } = await testsAt(loud.said.match(/Set AUDIO\.voiceVolume to ([\d.]+)/)[1]);
  assert.equal(status, 0, said.slice(said.indexOf('failing tests')));
});
