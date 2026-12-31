// The glow of the anime look has to be the same at every size: in the video, in the small pictures of the contact sheet and inside the frame around the video
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { bundle } from '@remotion/bundler';
import { renderStill, selectComposition } from '@remotion/renderer';
import { ffmpeg } from '../../scripts/ffmpeg.mjs';
import { ROOT } from '../../scripts/root.mjs';

test('light glows around what is bright, and nowhere else, at any size', async (t) => {
  const site = mkdtempSync(path.join(tmpdir(), 'glow-'));
  t.after(() => rmSync(site, { recursive: true, force: true }));
  const serveUrl = await bundle({ entryPoint: path.join(ROOT, 'tests', 'kit', 'glow_page.tsx'), rootDir: ROOT, publicDir: path.join(ROOT, 'public'), outDir: site, enableCaching: false });
  const composition = await selectComposition({ serveUrl, id: 'Band', logLevel: 'error' });
  for (const scale of [1, 0.4]) {
    const { buffer } = await renderStill({ serveUrl, composition, scale, output: null, imageFormat: 'png', logLevel: 'error' });
    // The column of pixels in the middle of the screen, from top to bottom
    const column = ffmpeg('ffmpeg', ['-v', 'error', '-f', 'image2pipe', '-c:v', 'png', '-i', 'pipe:0', '-vf', 'format=gray,crop=1:ih:iw/2:0', '-c:v', 'rawvideo', '-f', 'image2pipe', 'pipe:1'], { input: buffer }).stdout;
    assert.equal(column.length, 1920 * scale);
    const at = (y) => column[Math.floor(y * scale)];
    assert.ok(at(1100) > 200, `the band itself is bright (${at(1100)}) at scale ${scale}`);
    assert.ok(at(1315) > 12 && at(1315) < 24, `a little light spills over its edge (${at(1315)}) at scale ${scale}`);
    for (let y = 1400; y < 1910; y += 10) assert.ok(at(y) < 6, `${y} pixels from the top the screen should be black, but it has a brightness of ${at(y)} at scale ${scale}`);
  }
});
