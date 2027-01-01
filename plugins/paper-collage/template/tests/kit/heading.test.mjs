// The big word and the label above it: the label arrives a moment later, and the word must not notice
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { bundle } from '@remotion/bundler';
import { renderStill, selectComposition } from '@remotion/renderer';
import { ffmpeg } from '../../scripts/ffmpeg.mjs';
import { ROOT } from '../../scripts/root.mjs';

test('the big word comes up in the same way with a label above it as without one', async (t) => {
  const site = mkdtempSync(path.join(tmpdir(), 'heading-'));
  t.after(() => rmSync(site, { recursive: true, force: true }));
  const serveUrl = await bundle({ entryPoint: path.join(ROOT, 'tests', 'kit', 'heading_page.tsx'), rootDir: ROOT, publicDir: path.join(ROOT, 'public'), outDir: site, enableCaching: false });
  const scale = 0.5;
  /** The highest row of the picture (in full size) with some of the red word in it. The label is cream, so it doesn't count */
  const topOf = async (frame, inputProps) => {
    const composition = await selectComposition({ serveUrl, id: 'Heading', inputProps, logLevel: 'error' });
    const { buffer } = await renderStill({ serveUrl, composition, inputProps, frame, scale, output: null, imageFormat: 'png', logLevel: 'error' });
    const pixels = ffmpeg('ffmpeg', ['-v', 'error', '-f', 'image2pipe', '-c:v', 'png', '-i', 'pipe:0', '-vf', 'format=rgb24', '-c:v', 'rawvideo', '-f', 'image2pipe', 'pipe:1'], { input: buffer }).stdout;
    assert.equal(pixels.length, 1080 * 1920 * 3 * scale ** 2);
    for (let i = 0; i < pixels.length; i += 3) if (pixels[i] > 40 && pixels[i] > 2.5 * pixels[i + 1]) return Math.floor(i / 3 / (1080 * scale)) / scale;
    return assert.fail(`no word in frame ${frame}`);
  };
  const lower = async (frame) => {
    const [above, alone] = await Promise.all([topOf(frame, { label: 'Step 1' }), topOf(frame, {})]);
    return above - alone;
  };
  const settled = await lower(48);
  assert.ok(settled > 60, `the label takes its room above the word (${settled} px)`);
  for (const frame of [6, 8, 12]) { // the word shows from frame 6 on, and the label from frame 8
    const now = await lower(frame);
    assert.ok(Math.abs(now - settled) <= 4, `in frame ${frame} the word is ${now} px lower than without a label, and in the end ${settled} px`);
  }
});
