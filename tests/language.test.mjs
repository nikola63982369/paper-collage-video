// The repository is in English. Thai stays only where Thai itself is the subject, and every such file is listed here with the reason
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const PLUGIN = 'plugins/paper-collage/';
const TEMPLATE = `${PLUGIN}template/`;
const FOOD = `${PLUGIN}examples/bangkok-thai-food/`;
const NOODLES = `${PLUGIN}examples/evening-noodles/`;
const THAI = /[\u0E00-\u0E7F]/;
const WHY = {
  // Text that people see in a Thai clip or on the Thai page
  [`${TEMPLATE}src/data/storyboard.ts`]: 'text on screen in the starter clip',
  [`${TEMPLATE}storyboard.json`]: 'text on screen in the starter clip',
  [`${FOOD}src/data/storyboard.ts`]: 'text on screen in the restaurant clip',
  [`${FOOD}storyboard.json`]: 'text on screen in the restaurant clip',
  [`${FOOD}scripts/make_music.py`]: 'names a scene of the restaurant clip',
  [`${FOOD}CREDITS.md`]: 'the caption for a Thai clip',
  [`${TEMPLATE}scripts/export_storyboard.mjs`]: 'writes the caption for a Thai clip',
  [`${TEMPLATE}assets_manifest.json`]: 'names the Thai label for a stand-in picture',
  [`${FOOD}assets_manifest.json`]: 'names the Thai label for a stand-in picture',
  [`${NOODLES}assets_manifest.json`]: 'names the Thai label for a stand-in picture',
  [`${PLUGIN}skills/share/page.th.json`]: 'the Thai version of the share page',
  // Thai letters that the code measures, counts or keeps together
  [`${TEMPLATE}scripts/facts.mjs`]: 'Thai units, digits and vowels',
  [`${TEMPLATE}scripts/speech.mjs`]: 'Thai digits, and how Thai words are split and timed',
  [`${TEMPLATE}scripts/measure_font.py`]: 'counts the Thai letters in a font',
  [`${TEMPLATE}src/config/display_widths.json`]: 'the width of every letter in the font',
  [`${TEMPLATE}src/components/PaperText.tsx`]: 'a word that shows why Thai needs more room',
  [`${TEMPLATE}src/utils/heroSize.ts`]: 'words that show why Thai needs more room',
  [`${PLUGIN}skills/make/references/thai-text.md`]: 'letters and words the advice is about',
  // Tests that have to work with Thai text and Thai file names
  [`${TEMPLATE}tests/text.test.mjs`]: 'Thai words to measure and split',
  [`${TEMPLATE}tests/timeline.test.mjs`]: 'Thai words to place on the screen',
  [`${TEMPLATE}tests/facts.test.mjs`]: 'Thai sentences with numbers',
  [`${TEMPLATE}tests/export.test.mjs`]: 'the caption for a Thai clip',
  [`${TEMPLATE}tests/voice.test.mjs`]: 'a line said in Thai',
  [`${TEMPLATE}tests/kit/voice.test.mjs`]: 'lines said in Thai',
  [`${TEMPLATE}tests/kit/captions.test.mjs`]: 'Thai captions to split into lines',
  [`${TEMPLATE}tests/kit/cut.test.mjs`]: 'Thai file names, and lines said in Thai',
  [`${TEMPLATE}tests/kit/handoff.test.mjs`]: 'lines said in Thai',
  [`${TEMPLATE}tests/test_remove_bg.py`]: 'Thai file names',
  [`${TEMPLATE}tests/kit/photos.test.mjs`]: 'a Thai file name',
  [`${TEMPLATE}tests/kit/playback.test.mjs`]: 'Thai file names',
  'tests/new_project.test.mjs': 'Thai folder names',
  'tests/build_page.test.mjs': 'a Thai title, Thai file names and the Thai page',
  [`${PLUGIN}skills/make/evals/evals.json`]: 'one request typed in Thai, and Thai words to put on screen',
  [`${PLUGIN}skills/cut/evals/evals.json`]: 'one request typed in Thai',
};
const files = readdirSync(root, { recursive: true, withFileTypes: true })
  .filter((d) => d.isFile()).map((d) => `${d.parentPath}/${d.name}`.replaceAll('\\', '/').slice(root.length))
  .filter((f) => !/(^|\/)(node_modules|\.git|out|\.venv|__pycache__)\//.test(f) && /(\.(md|mjs|ts|tsx|js|json|py|txt|html|svg|ya?ml|css)|\/gitignore|\.gitattributes|LICENSE)$/.test(f));
const read = (file) => readFileSync(root + file, 'utf8');

test('nothing is in Thai except the files that need it', () => {
  assert.ok(files.length > 80, `${files.length} files`);
  const thai = files.filter((f) => THAI.test(read(f)));
  assert.deepEqual(thai.filter((f) => !WHY[f]), []);
  assert.deepEqual(Object.keys(WHY).filter((f) => !thai.includes(f)), [], 'no longer needs to be on the list');
});

test('comments are in English in every file, and quote a Thai word at most', () => {
  const comments = files.filter((f) => /\.(mjs|tsx?|py)$/.test(f)).flatMap((f) => read(f).split('\n').flatMap((line, i) => {
    const [, comment] = line.match(/^\s*(?:\/\/|\/\*\*?|\*|#)(.*)$/) ?? [];
    return comment && (comment.match(/[\u0E00-\u0E7F]/g) ?? []).length > 30 ? [`${f}:${i + 1}`] : [];
  }));
  assert.deepEqual(comments, []);
});
