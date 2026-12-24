// Loads the project's .ts / .tsx files into Node (shared by the tests and the script that exports the storyboard)
import { build } from 'esbuild';
import { mkdir, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { ROOT } from './root.mjs';

export { ROOT, isMain } from './root.mjs';

export const loadTs = async (entry) => {
  const result = await build({
    entryPoints: [path.resolve(ROOT, entry)],
    bundle: true,
    write: false,
    format: 'esm',
    platform: 'node',
    packages: 'external',
    jsx: 'automatic',
    logLevel: 'silent', // errors with file name and line are already in error.message
  });
  const dir = path.join(ROOT, 'node_modules', '.cache', 'paper-collage');
  await mkdir(dir, { recursive: true });
  const file = path.join(dir, `${entry.replace(/[^a-z0-9]+/gi, '_')}_${process.pid}.mjs`);
  await writeFile(file, result.outputFiles[0].text);
  try {
    return await import(pathToFileURL(file).href);
  } finally {
    await rm(file, { force: true }); // it's in memory now, so files don't pile up with every test run
  }
};
