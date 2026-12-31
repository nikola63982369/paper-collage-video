// Small things that several scripts need: where the project is, whether a script was run directly or imported, and what tells two files apart
import { createHash } from 'node:crypto';
import { readFileSync, realpathSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

/** The same for two files only if they have the same contents */
export const fingerprint = (file) => createHash('sha256').update(readFileSync(file)).digest('hex').slice(0, 16);

/** The name of a piece as it has to be written in pieces.ts and credits.ts. A phone names its files after the date, and JavaScript takes 20260415_183022 for a number */
export const keyOf = (name) => (/^[A-Za-z_]\w*$/.test(name) ? name : `'${name}'`);

/** Was this file run directly? (Compares real paths, so it also works through a symlink or junction) */
export const isMain = (url) => {
  try {
    return realpathSync(process.argv[1]) === realpathSync(fileURLToPath(url));
  } catch {
    return false; // not run from a file, for example node -e
  }
};
