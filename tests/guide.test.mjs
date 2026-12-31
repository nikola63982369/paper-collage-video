// The guides have to match the kit: every piece in the library, the right count, the text positions
// the tests use, the messages people really see, the links between the guides, and the cut list they show
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const PLUGIN = 'plugins/paper-collage/';
const read = (file) => readFileSync(new URL(`../${file}`, import.meta.url), 'utf8');
const drawn = read(`${PLUGIN}template/src/data/drawn.ts`);
const pictures = read(`${PLUGIN}skills/make/references/pictures.md`);
const library = [...drawn.matchAll(/^  (\w+): \{ kind: /gm)].map(([, name]) => name).filter((name) => !['wrapper_backdrop', 'before_sketch'].includes(name));

test('the picture guide lists every piece in the library, and the count is right everywhere', () => {
  const list = pictures.slice(pictures.indexOf('- **Backgrounds**'), pictures.indexOf('These pieces have room for text'));
  assert.deepEqual([...list.matchAll(/`(\w+)`/g)].map(([, name]) => name).sort(), [...library].sort());
  for (const file of ['README.md', `${PLUGIN}README.md`]) assert.match(read(file), new RegExp(`\\b${library.length} paper pieces`), file);
  assert.match(read(`${PLUGIN}skills/make/SKILL.md`), new RegExp(`\\b${library.length} pieces`));
});

test('the text positions in the picture guide are the free areas the tests check', () => {
  const rooms = Object.fromEntries([...drawn.matchAll(/^  (\w+): \{ kind: '\w+', room: \[(\d+), (\d+),/gm)].map(([, name, x, y]) => [name, `${x}, ${y}`]));
  const table = Object.fromEntries([...pictures.matchAll(/^\| `(\w+)`[^|]*\| (\d+, \d+) \|/gm)].map(([, name, at]) => [name, at]));
  assert.ok(Object.keys(rooms).length >= 9);
  assert.deepEqual(table, rooms);
});

test('every message the guides explain is one the kit can print', () => {
  const folders = ['tests', 'scripts', 'src/utils'].map((folder) => `${PLUGIN}template/${folder}/`);
  const code = folders.flatMap((folder) => readdirSync(new URL(`../${folder}`, import.meta.url)).filter((f) => /\.(mjs|ts)$/.test(f)).map((f) => read(folder + f)))
    .join('\n').replaceAll("\\'", "'");
  const [, tests] = read(`${PLUGIN}skills/make/references/storyboard.md`).split('## When a test fails');
  const [, recordings] = read(`${PLUGIN}skills/make/references/troubleshooting.md`).split(/^## (?=Clips and recordings)/m);
  const messagesIn = (table) => [...table.matchAll(/^\| (`[^|]+`) \|/gm)].flatMap(([, cell]) => [...cell.matchAll(/`([^`]+)`/g)].map(([, message]) => message));
  const [, cutting] = read(`${PLUGIN}skills/cut/references/editors.md`).split('## When something goes wrong\n');
  const messages = [...messagesIn(tests), ...messagesIn(recordings.split(/^## /m)[0]), ...messagesIn(cutting).filter((m) => !m.includes('auto-editor'))];
  assert.ok(messagesIn(tests).length >= 15 && messages.length >= 20, `${messages.length} messages`);
  for (const message of messages) for (const part of message.split('…').map((p) => p.trim()).filter((p) => p.length > 3)) assert.ok(code.includes(part), `"${message}": nothing prints "${part}"`);
});

test('every link between the guides leads to a file, and to a heading that is there', () => {
  const root = fileURLToPath(new URL('../', import.meta.url));
  const guides = readdirSync(path.join(root, PLUGIN), { recursive: true }).map((f) => `${PLUGIN}${f.replaceAll('\\', '/')}`).filter((f) => f.endsWith('.md') && !/\/(node_modules|\.venv)\//.test(f));
  assert.ok(guides.length >= 12, guides.join(' '));
  // The id GitHub gives a heading
  const idsIn = (text) => new Set([...text.replace(/^```[^]*?^```/gm, '').matchAll(/^#{1,4} (.+)$/gm)].map(([, h]) => h.replace(/[*`]/g, '').trim().toLowerCase().replace(/[^\p{L}\p{M}\p{N}\s_-]/gu, '').replace(/\s/g, '-')));
  const wrong = guides.flatMap((guide) => [...read(guide).matchAll(/\]\(([^)\s]+)\)/g)].map(([, target]) => target).filter((target) => !/^https?:/.test(target)).filter((target) => {
    const [file, id] = target.split('#');
    const at = path.posix.join(path.posix.dirname(guide), decodeURIComponent(file));
    const to = file ? at : guide;
    return !existsSync(path.join(root, to)) || (id && !idsIn(read(to)).has(decodeURIComponent(id)));
  }).map((target) => `${guide}: ${target}`));
  assert.deepEqual(wrong, []);
});

test('the cut list in the guide works as it is written there, and the kit knows every setting it explains', (t) => {
  const guide = read(`${PLUGIN}skills/cut/SKILL.md`);
  const script = fileURLToPath(new URL(`../${PLUGIN}template/scripts/cut.mjs`, import.meta.url));
  const [first, more] = [...guide.matchAll(/^```json\n([^]*?)^```/gm)].map(([, json]) => json);
  const list = JSON.parse(first);
  const added = JSON.parse(`{${more.replace('…, ', '')}}`);
  list.assets.push(...added.assets);
  list.b_roll = added.b_roll;
  const dir = mkdtempSync(path.join(tmpdir(), 'guide-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  for (const [file, ...sound] of [['01_RAW/talk.mov', '-f', 'lavfi', '-i', 'sine=d=10'], ['02_BROLL/chart.mp4']]) {
    mkdirSync(path.join(dir, path.dirname(file)));
    const made = spawnSync('ffmpeg', ['-v', 'error', '-f', 'lavfi', '-i', 'testsrc2=s=192x108:r=30000/1001:d=10', ...sound, path.join(dir, file)], { encoding: 'utf8' });
    assert.equal(made.status, 0, made.stderr ?? made.error?.message);
  }
  writeFileSync(path.join(dir, 'cut_list.json'), JSON.stringify(list));
  const done = spawnSync(process.execPath, [script, 'cut_list.json'], { cwd: dir, encoding: 'utf8' });
  assert.equal(done.status, 0, done.stderr);
  assert.match(readFileSync(path.join(dir, 'rough_cut.fcpxml'), 'utf8'), /chart\.mp4/);
  assert.match(readFileSync(path.join(dir, 'captions.srt'), 'utf8'), /Good coffee/);

  const code = readFileSync(script, 'utf8');
  const [, table] = guide.match(/\| Setting of a part \|[^\n]*\n\|---\|---\|\n((?:\|.*\n)+)/);
  const settings = [...table.matchAll(/^\| ([^|]+) \|/gm)].flatMap(([, cell]) => [...cell.matchAll(/`(\w+)`/g)].map(([, name]) => name));
  assert.deepEqual(settings, ['start', 'end', 'text', 'zoom', 'fit']);
  const [, clips] = guide.match(/\| Setting of a clip \|[^\n]*\n\|---\|---\|\n((?:\|.*\n)+)/);
  const more_settings = [...clips.matchAll(/^\| ([^|]+) \|/gm)].flatMap(([, cell]) => [...cell.matchAll(/`(\w+)`/g)].map(([, name]) => name));
  assert.deepEqual(more_settings, ['over', 'timeline_start', 'start', 'duration', 'mute', 'lane', 'zoom', 'fit']);
  for (const name of [...settings, ...more_settings, 'over_id', 'vertical_4k_hack']) assert.match(code, new RegExp(`[.{,] ?${name}\\b`), name);
});
