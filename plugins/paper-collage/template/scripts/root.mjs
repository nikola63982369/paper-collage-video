// Where the project is, and whether a script was run directly or imported
import { realpathSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

/** Was this file run directly? (Compares real paths, so it also works through a symlink or junction) */
export const isMain = (url) => {
  try {
    return realpathSync(process.argv[1]) === realpathSync(fileURLToPath(url));
  } catch {
    return false; // not run from a file, for example node -e
  }
};
