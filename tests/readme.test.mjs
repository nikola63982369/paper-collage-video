// The front page on GitHub: plain English, commands that exist, links and pictures that resolve, and no unused pictures in docs.
import assert from 'node:assert/strict';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { test } from 'node:test';
import { filesIn } from '../plugins/paper-collage/scripts/folder.mjs';

const root = new URL('../', import.meta.url);
const read = (file) => readFileSync(new URL(file, root), 'utf8');
const page = read('README.md');
const PLUGIN = 'plugins/paper-collage/';

/** The id GitHub gives a heading */
const slug = (heading) => heading.replace(/<[^>]*>|[*`]/g, '').trim().toLowerCase().replace(/[^\p{L}\p{M}\p{N}\s_-]/gu, '').replace(/\s/g, '-');

test('the pages people read first are in English, with one spelling throughout', () => {
  for (const file of ['README.md', 'AGENTS.md', 'THIRD_PARTY_NOTICES.md', `${PLUGIN}README.md`, `${PLUGIN}THIRD_PARTY_NOTICES.md`, `${PLUGIN}template/AGENTS.md`, `${PLUGIN}.claude-plugin/plugin.json`, '.claude-plugin/marketplace.json']) {
    const text = read(file);
    assert.deepEqual(text.split('\n').filter((line) => /\p{Script=Thai}/u.test(line)), [], file);
    assert.deepEqual(text.match(/\b(?:licences?|organisations?|colou?red|colour\w*|recoloured|favourite|catalogue)\b/gi)?.filter((word) => !/^colored$/i.test(word)) ?? [], [], file);
    assert.doesNotMatch(text, /[—–]/, file);
  }
});

test('every command on the page exists', () => {
  const { scripts } = JSON.parse(read(`${PLUGIN}template/package.json`));
  const npm = [...page.matchAll(/npm (?:run ([\w:]+)|(test))/g)].map(([, run, plain]) => run ?? plain);
  assert.ok(npm.length >= 8, npm.join(' '));
  for (const name of npm) assert.ok(scripts[name], `npm run ${name}`);
  const skills = [...page.matchAll(/\/paper-collage:(\w+)/g)].map(([, name]) => name);
  assert.deepEqual([...new Set(skills)].sort(), filesIn(new URL(`${PLUGIN}skills/`, root)).sort());
  for (const [, file] of page.matchAll(/node (?:paper-collage-video\/)?(plugins\/[\w/.-]+\.mjs)/g)) assert.ok(existsSync(new URL(file, root)), file);
});

test('every link and picture on the page resolves', () => {
  const targets = [...page.matchAll(/\]\(([^)\s]+)\)|(?:href|src|srcset)="([^"]+)"/g)].map(([, a, b]) => a ?? b);
  const anchors = new Set([...page.matchAll(/^#{2,4} (.+)$/gm)].map(([, heading]) => slug(heading)));
  assert.ok(targets.length > 15);
  for (const target of targets) {
    if (/^https:/.test(target)) continue;
    if (target.startsWith('#')) assert.ok(anchors.has(decodeURIComponent(target.slice(1))), target);
    else assert.ok(existsSync(new URL(target.split('#')[0], root)), target);
  }
});

// GitHub's phone apps are reported not to resolve short addresses inside <picture>, and once a source
// has matched, the browser does not fall back to the <img>. So both pictures carry the full address.
test('the banner and its still for people who turn motion off have full addresses and exist', () => {
  const { repository } = JSON.parse(read(`${PLUGIN}.claude-plugin/plugin.json`));
  const raw = `${repository}/raw/main/`;
  const [block] = page.match(/<picture>[^]*?<\/picture>/) ?? [];
  assert.match(block, /<source media="\(prefers-reduced-motion: reduce\)" srcset="/);
  const addresses = [...block.matchAll(/ (?:src|srcset)="([^"]+)"/g)].map(([, address]) => address);
  assert.equal(addresses.length, 2);
  for (const address of addresses) {
    assert.ok(address.startsWith(raw), address);
    assert.ok(existsSync(new URL(address.slice(raw.length), root)), address);
  }
});

test('every picture has a description, and every picture in docs is used and light enough', () => {
  for (const [tag] of page.matchAll(/<img [^>]*>/g)) assert.match(tag, / alt="[^"]{4,}"/, tag);
  for (const file of filesIn(new URL('docs/', root))) {
    assert.ok(file === 'social-preview.jpg' || page.includes(`docs/${file}`), `nothing uses docs/${file}`);
    assert.ok(statSync(new URL(`docs/${file}`, root)).size < 4e6, `docs/${file}`);
  }
  assert.ok(statSync(new URL('docs/social-preview.jpg', root)).size < 1e6);
});
