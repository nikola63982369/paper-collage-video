#!/usr/bin/env node
// Makes a new paper-collage project from the template. Works on Windows, macOS and Linux
//   node new_project.mjs <new-folder>
//   node new_project.mjs <new-folder> --example bangkok-thai-food
import { copyFileSync, cpSync, existsSync, mkdirSync, readFileSync, readdirSync, renameSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { filesIn } from './folder.mjs';

const PLUGIN = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const EXAMPLES = path.join(PLUGIN, 'examples');

const fail = (message) => {
  console.error(message);
  process.exit(1);
};
const examples = readdirSync(EXAMPLES, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name);
const usage = `Usage: node new_project.mjs <new-folder> [--example ${examples.join(' | ')}]`;

const args = process.argv.slice(2);
const at = args.indexOf('--example');
const example = at < 0 ? null : args[at + 1];
const rest = args.filter((_, i) => at < 0 || (i !== at && i !== at + 1));
if (rest.length !== 1 || rest[0].startsWith('-')) fail(usage);
if (at >= 0 && !examples.includes(example)) fail(`There is no example named "${example ?? ''}"\n${usage}`);

const target = path.resolve(rest[0]);
if (existsSync(target)) {
  if (!statSync(target).isDirectory()) fail(`${target} is an existing file. Use another name`);
  if (filesIn(target).length > 0) fail(`The folder ${target} isn't empty. Use another name, so nothing in it gets overwritten`);
}

const skip = /[\\/](node_modules|out|\.venv|__pycache__)([\\/]|$)/;
const copy = (from) => cpSync(from, target, { recursive: true, filter: (src) => !skip.test(src.slice(from.length)) });
mkdirSync(target, { recursive: true });
copy(path.join(PLUGIN, 'template'));
if (example) copy(path.join(EXAMPLES, example));
copyFileSync(path.join(PLUGIN, 'LICENSE'), path.join(target, 'LICENSE'));
// .gitignore is stored as gitignore in the plugin, because some tools drop files that start with a dot when they pack it
if (existsSync(path.join(target, 'gitignore'))) renameSync(path.join(target, 'gitignore'), path.join(target, '.gitignore'));

// npm only takes names in lowercase English letters
const name = path.basename(target).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'paper-collage-clip';
for (const file of ['package.json', 'package-lock.json']) {
  const where = path.join(target, file);
  if (!existsSync(where)) continue;
  const data = JSON.parse(readFileSync(where, 'utf8'));
  data.name = name;
  if (data.packages?.['']) data.packages[''].name = name;
  writeFileSync(where, `${JSON.stringify(data, null, 2)}\n`);
}

const shown = path.relative(process.cwd(), target) || '.';
console.log(`Created the project in ${target}

Next steps
  cd ${/[^\w./\\-]/.test(shown) ? `"${shown}"` : shown}
  npm install          takes about 1 minute the first time (needs Node.js 22 or newer)
  npm run dev          opens a preview in the browser
  npm run qa           checks the clip and shows every scene in out/sheet.jpg and out/strip.jpg
  npm run render       makes the clip, out/paper_collage.mp4

Edit the content in src/data/storyboard.ts`);
