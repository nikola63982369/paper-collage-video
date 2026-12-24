// Render settings: the file has to play on phones, and every render has to check its file afterward (the file check itself is tested in tests/kit/)
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { test } from 'node:test';
import { LIMITS } from '../scripts/check_video.mjs';
import { ROOT, loadTs } from '../scripts/load_ts.mjs';

// require gives the same settings object that remotion.config.ts writes to (import gives another one)
const require = createRequire(import.meta.url);
const { BrowserSafeApis } = require('@remotion/renderer/client');
const { ConfigInternals } = require('@remotion/cli/config');
const { THEME } = await loadTs('src/config/theme.ts');
const { fps } = THEME.timing;

test('the render settings keep bitrate and keyframe distance within what phones can play', async () => {
  await loadTs('remotion.config.ts');
  const setting = (option) => BrowserSafeApis.options[option].getValue({ commandLine: {} }).value;
  const command = (...args) => ConfigInternals.getFfmpegOverrideFunction()({ type: 'pre-stitcher', args });
  const h264 = command('-c:v', 'libx264', '-crf', '18', 'out.mp4');
  const mbps = (flag) => (h264.includes(flag) ? parseFloat(h264[h264.indexOf(flag) + 1]) : Infinity);
  assert.equal(h264.at(-1), 'out.mp4', 'the file name has to stay at the end of the command');
  assert.ok(mbps('-maxrate') <= LIMITS.steadyMbps, `bitrate cap ${mbps('-maxrate')}`);
  assert.ok(mbps('-bufsize') <= LIMITS.burstMbit, `buffer ${mbps('-bufsize')}`);
  // In any 1 second the file can hold at most the cap plus the buffer
  assert.ok(mbps('-maxrate') + mbps('-bufsize') <= LIMITS.peakMbps);
  assert.ok((setting('gopSizeOption') ?? Infinity) / fps <= LIMITS.keyframeGapSec, `a keyframe every ${setting('gopSizeOption')} frames`);

  // VP8, VP9 and AV1 don't accept a cap like this. Set for all codecs, it would stop them from rendering at all
  assert.equal(setting('encodingMaxRateOption'), null);
  assert.equal(setting('encodingBufferSizeOption'), null);
  const vp9 = ['-c:v', 'libvpx-vp9', '-crf', '28', 'out.webm'];
  assert.deepEqual(command(...vp9), vp9);
  const chosen = ['-c:v', 'libx264', '-maxrate', '12M', '-bufsize', '18M', 'out.mp4'];
  assert.deepEqual(command(...chosen), chosen, 'a cap that the user asked for is not overwritten');
});

test('a picture drawn with CSS is also loaded with <Img>, because the render waits for no other kind', () => {
  // The paper grain once went missing from the first frames on a slow computer, and the screen flashed (tests/kit/grain.test.mjs renders it for real)
  for (const file of readdirSync(path.join(ROOT, 'src'), { recursive: true }).filter((name) => name.endsWith('.tsx'))) {
    const code = readFileSync(path.join(ROOT, 'src', file), 'utf8');
    const waited = [...code.matchAll(/^.*<Img\b[^]*?\/>/gm)].join('\n');
    for (const [, name] of code.matchAll(/url\(\$\{\w+\(['"]?([\w./-]+)/g))
      assert.ok(waited.includes(name), `${file} draws ${name} with url(). Add an <Img> of the same file with style={{ display: 'none' }}, or the render won't wait for it`);
  }
});

test('every kind of render checks its file afterward, and passes extra options on to Remotion', () => {
  const { scripts } = JSON.parse(readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
  const renders = Object.keys(scripts).filter((name) => scripts[name].startsWith('remotion render'));
  assert.deepEqual(renders, ['render', 'render:workspace']);
  for (const name of renders) {
    // npm puts extra options (npm run render -- --frames=0-47) at the end of the command, so the command has to end with Remotion
    assert.doesNotMatch(scripts[name], /&|;|\|/, name);
    assert.equal(scripts[`post${name}`], `node scripts/check_video.mjs ${scripts[name].match(/out\/\S+\.mp4/)[0]}`);
  }
});
