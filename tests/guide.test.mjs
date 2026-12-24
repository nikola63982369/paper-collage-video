// The guides have to match the kit: every piece in the library, the right count, the text positions
// the tests use, and the messages people really see
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { test } from 'node:test';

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

test('every message the storyboard guide explains is one the kit can print', () => {
  const folders = ['tests', 'scripts'].map((folder) => `${PLUGIN}template/${folder}/`);
  const code = folders.flatMap((folder) => readdirSync(new URL(`../${folder}`, import.meta.url)).filter((f) => f.endsWith('.mjs')).map((f) => read(folder + f)))
    .join('\n').replaceAll("\\'", "'");
  const [, table] = read(`${PLUGIN}skills/make/references/storyboard.md`).split('## When a test fails');
  const messages = [...table.matchAll(/^\| (`[^|]+`) \|/gm)].flatMap(([, cell]) => [...cell.matchAll(/`([^`]+)`/g)].map(([, message]) => message));
  assert.ok(messages.length >= 15, `${messages.length} messages`);
  for (const message of messages) for (const part of message.split('…').map((p) => p.trim()).filter((p) => p.length > 3)) assert.ok(code.includes(part), `"${message}": nothing prints "${part}"`);
});
