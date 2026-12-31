// Turns the drawings in art/pieces.mjs into picture files. Everything in this clip is drawn with code, so nothing in it belongs to anyone else
//   node scripts/draw.mjs                  all of them, about a minute
//   node scripts/draw.mjs cart cat_back    only these
import { writeFileSync } from 'node:fs';
import path from 'node:path';
import { bundle } from '@remotion/bundler';
import { renderStill, selectComposition } from '@remotion/renderer';
import { pieces } from '../art/pieces.mjs';
import { ROOT } from './root.mjs';

const asked = process.argv.slice(2);
const unknown = asked.filter((name) => !pieces[name]);
if (unknown.length) {
  console.error(`No drawing is called ${unknown.join(', ')}. The names are: ${Object.keys(pieces).join(', ')}`);
  process.exit(1);
}
const serveUrl = await bundle({ entryPoint: path.join(ROOT, 'art', 'Drawing.tsx'), rootDir: ROOT, publicDir: null });
for (const name of asked.length ? asked : Object.keys(pieces)) {
  const inputProps = { name };
  const composition = await selectComposition({ serveUrl, id: 'Drawing', inputProps, logLevel: 'error' });
  const save = ({ filename, content }) => {
    writeFileSync(path.join(ROOT, 'public', 'assets', filename), content);
    console.log(`public/assets/${filename}  ${composition.width} × ${composition.height}  ${Math.round(content.length / 1024)} KB`);
  };
  await renderStill({ serveUrl, composition, inputProps, onArtifact: save, logLevel: 'error' });
}
