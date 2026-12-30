// Messages after a mistake in the project's files: they have to say which file to fix
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { ROOT } from '../../scripts/root.mjs';

/** A copy of the project's code that a test may break, and npm run storyboard in that copy */
const copyOf = (t) => {
  const dir = mkdtempSync(path.join(tmpdir(), 'export-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  for (const f of ['src', 'scripts', 'facts.json', 'package.json']) cpSync(path.join(ROOT, f), path.join(dir, f), { recursive: true });
  symlinkSync(path.join(ROOT, 'node_modules'), path.join(dir, 'node_modules'), 'junction');
  return { dir, run: () => spawnSync(process.execPath, [path.join(dir, 'scripts', 'export_storyboard.mjs')], { encoding: 'utf8' }) };
};

test('npm run storyboard after a mistake names the file and the problem, without a dump of internal code', (t) => {
  const { dir, run } = copyOf(t);
  const breaks = (file, from, to, want) => {
    const good = readFileSync(path.join(dir, file), 'utf8');
    assert.ok(good.includes(from), `${file}: ${from}`);
    writeFileSync(path.join(dir, file), good.replace(from, to));
    const out = run();
    writeFileSync(path.join(dir, file), good);
    assert.equal(out.status, 1, out.stdout);
    assert.match(out.stderr, want);
    assert.doesNotMatch(out.stderr, /\n\s+at /);
  };
  assert.equal(run().status, 0);
  breaks('facts.json', '{', '{,', /facts\.json/);
  breaks('src/data/storyboard.ts', 'assets/bg_', 'assets/nope_', /"nope_\w+" isn't registered yet\..*library.*spelling.*src\/data\/drawn\.ts.*drew it.*other picture.*src\/data\/pieces\.ts.*source/);
  breaks('src/data/storyboard.ts', 'export const', 'export const const', /storyboard\.ts/);
});

test('npm run storyboard stops when a photo has taken the place of a library picture, and says what to add', (t) => {
  const { dir, run } = copyOf(t);
  const pictures = path.join(dir, 'public', 'assets');
  mkdirSync(pictures, { recursive: true });
  const stopsAt = (name, kind) => {
    const out = run();
    assert.equal(out.status, 1, out.stdout);
    assert.match(out.stderr, new RegExp(`No longer the library's own pictures: ${name}\\.[^]*  ${name}: \\{ kind: '${kind}'[^]*credits\\.ts`));
    assert.equal(existsSync(path.join(dir, 'CREDITS.md')), false);
  };
  // assets_manifest.json suggests new pictures for the BEFORE / AFTER frame too
  for (const [name, kind] of [['cup', 'prop'], ['wrapper_backdrop', 'bg'], ['before_sketch', 'photo']]) {
    writeFileSync(path.join(pictures, `${name}.webp`), 'a photo by someone else');
    stopsAt(name, kind);
    rmSync(path.join(pictures, `${name}.webp`));
  }
  // The same name with another file ending is not the library's picture either
  const board = path.join(dir, 'src', 'data', 'storyboard.ts');
  writeFileSync(board, readFileSync(board, 'utf8').replace(/fgSrc: 'assets\/\w+\.webp'/, "fgSrc: 'assets/balloon.jpg'"));
  stopsAt('balloon', 'fg');
});

test('a picture with the name of a library picture that is also in the clip has to be renamed first, or the library picture would get its credit', (t) => {
  const { dir, run } = copyOf(t);
  const board = path.join(dir, 'src', 'data', 'storyboard.ts');
  const [, first, other] = readFileSync(board, 'utf8').match(/src: '(assets\/\w+)\.webp'[^]*?src: '(assets\/\w+)\.webp'/);
  assert.notEqual(first, other);
  writeFileSync(board, readFileSync(board, 'utf8').replace(`src: '${other}.webp'`, `src: '${first}.jpg'`));
  const out = run();
  assert.equal(out.status, 1, out.stdout);
  assert.match(out.stderr, new RegExp(`same name.*Give ${first}\\.jpg a new name`));
  assert.doesNotMatch(out.stderr, /Add to src\/data\/pieces\.ts/);
});
