// Messages after a mistake in the project's files: they have to say which file to fix
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { cpSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { ROOT } from '../../scripts/root.mjs';

test('npm run storyboard after a mistake names the file and the problem, without a dump of internal code', (t) => {
  const dir = mkdtempSync(path.join(tmpdir(), 'export-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  for (const f of ['src', 'scripts', 'facts.json', 'package.json']) cpSync(path.join(ROOT, f), path.join(dir, f), { recursive: true });
  symlinkSync(path.join(ROOT, 'node_modules'), path.join(dir, 'node_modules'), 'junction');
  const run = () => spawnSync(process.execPath, [path.join(dir, 'scripts', 'export_storyboard.mjs')], { encoding: 'utf8' });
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
  breaks('src/data/storyboard.ts', 'assets/bg_', 'assets/nope_', /nope_.*pieces\.ts/);
  breaks('src/data/storyboard.ts', 'export const', 'export const const', /storyboard\.ts/);
});
