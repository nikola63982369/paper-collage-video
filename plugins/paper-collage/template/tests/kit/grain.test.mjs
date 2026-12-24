// The render has to wait for the paper grain. On a slow computer it used to go missing from the first frames, so the screen flashed
import assert from 'node:assert/strict';
import { mkdtempSync, readFile, rmSync } from 'node:fs';
import { createServer } from 'node:http';
import { availableParallelism, tmpdir } from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { bundle } from '@remotion/bundler';
import { renderFrames, selectComposition } from '@remotion/renderer';
import { ffmpeg } from '../../scripts/ffmpeg.mjs';
import { ROOT } from '../../scripts/root.mjs';

test('every frame has its paper grain, even if the files of the grain load slowly', async (t) => {
  const site = mkdtempSync(path.join(tmpdir(), 'grain-'));
  let delay = 0;
  const server = createServer((ask, answer) => {
    const file = path.join(site, decodeURIComponent(new URL(ask.url, 'http://x').pathname));
    const types = { '.html': 'text/html', '.js': 'text/javascript', '.png': 'image/png', '.webp': 'image/webp' };
    setTimeout(() => readFile(file, (problem, data) => {
      answer.writeHead(problem ? 404 : 200, { 'content-type': types[path.extname(file)] ?? 'application/octet-stream' });
      answer.end(data);
    }), /grain_\d/.test(file) ? delay : 0);
  });
  t.after(() => { server.closeAllConnections(); server.close(); rmSync(site, { recursive: true, force: true }); });
  await bundle({ entryPoint: path.join(ROOT, 'src', 'index.ts'), rootDir: ROOT, publicDir: path.join(ROOT, 'public'), outDir: site, enableCaching: false });
  await new Promise((ready) => server.listen(0, '127.0.0.1', ready));
  const serveUrl = `http://127.0.0.1:${server.address().port}/index.html`;
  const composition = await selectComposition({ serveUrl, id: 'PaperCollageVideo', logLevel: 'error' });

  /** Average brightness of the first 8 frames. The grain makes a frame about 8 steps darker */
  const brightness = async () => {
    const frames = [];
    await renderFrames({ serveUrl, composition, inputProps: composition.defaultProps, outputDir: null, imageFormat: 'jpeg', scale: 0.25, concurrency: Math.min(2, availableParallelism()), frameRange: [0, 7], muted: true, logLevel: 'error',
      onStart: () => {}, onFrameUpdate: () => {}, onFrameBuffer: (picture, frame) => { frames[frame] = picture; } });
    return frames.map((picture) => ffmpeg('ffmpeg', ['-v', 'error', '-f', 'image2pipe', '-c:v', 'mjpeg', '-i', 'pipe:0', '-vf', 'scale=1:1:flags=area', '-pix_fmt', 'gray', '-c:v', 'rawvideo', '-f', 'image2pipe', 'pipe:1'], { input: picture }).stdout[0]);
  };
  const normal = await brightness();
  delay = 400;
  const slow = await brightness();
  assert.equal(slow.length, 8);
  slow.forEach((value, frame) => assert.ok(Math.abs(value - normal[frame]) <= 2, `frame ${frame} has a brightness of ${value} instead of ${normal[frame]}`));
});
