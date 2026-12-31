// Handing a clip over to a video editing program (npm run handoff): the separate tracks have to sound like the clip, and all the parts have to line up
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { ffmpeg } from '../../scripts/ffmpeg.mjs';
import { handoff, renderPicture } from '../../scripts/handoff.mjs';
import { ROOT, loadTs } from '../../scripts/load_ts.mjs';
import { RATE, decode, wavOf } from '../../scripts/loudness.mjs';
import { probe } from '../../scripts/timeline_file.mjs';
import { captions, near, read } from './timeline_reader.mjs';

const { SCENES, AUDIO } = await loadTs('src/data/storyboard.ts');
const { computeTimeline } = await loadTs('src/utils/timeline.ts');
const { items, totalFrames } = computeTimeline(SCENES);

const folder = (t) => {
  const dir = mkdtempSync(path.join(tmpdir(), 'handoff-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
};
/** Stands in for the picture, which takes a minute to render */
const picture = (frames) => (file) => {
  const done = ffmpeg('ffmpeg', ['-v', 'error', '-y', '-f', 'image2pipe', '-frame_size', '768', '-c:v', 'rawvideo', '-pix_fmt', 'yuv420p', '-video_size', '32x16', '-framerate', '24', '-i', 'pipe:0', '-c:v', 'prores_ks', file], { input: Buffer.alloc(frames * 768, 128) });
  assert.equal(done.status, 0, String(done.stderr));
};
const level = (x) => 10 * Math.log10(x.reduce((sum, v) => sum + v * v, 0) / x.length + 1e-20);

test('the tracks together are the sound of the clip', async (t) => {
  const dir = folder(t);
  await handoff({ folder: dir, render: picture(totalFrames) });
  const names = readdirSync(dir).filter((n) => n.endsWith('.wav')).sort();
  assert.deepEqual(names, AUDIO.musicSrc ? ['effects.wav', 'music.wav'] : ['effects.wav'], 'the starter has no voice');
  const tracks = names.map((n) => decode(path.join(dir, n)));
  for (const track of tracks) assert.deepEqual([track.length, track[0].length], [2, (totalFrames * RATE) / 24]);
  // What Remotion makes of the same clip
  const clip = path.join(dir, 'clip.wav');
  const done = spawnSync(process.execPath, [path.join(ROOT, 'node_modules', '@remotion', 'cli', 'remotion-cli.js'), 'render', 'PaperCollageVideo', clip, '--codec=wav', '--log=error'], { cwd: ROOT, encoding: 'utf8' });
  assert.equal(done.status, 0, done.stderr);
  const [left] = decode(clip);
  const mix = tracks[0][0].map((_, i) => tracks.reduce((sum, track) => sum + track[0][i], 0));
  // What's left over comes from the music getting louder and quieter: Remotion does that up to 0.02 s late. Everywhere else, the two are the same
  const rest = mix.map((v, i) => v - (left[i] ?? 0));
  assert.ok(level(rest) < level(left) - 25, `they differ by ${(level(rest) - level(left)).toFixed(1)} dB`);
});

test('the timeline puts the picture and the tracks on top of each other, with a marker for every scene', async (t) => {
  const dir = folder(t);
  await handoff({ folder: dir, render: picture(totalFrames) });
  const line = read(readFileSync(path.join(dir, 'timeline.fcpxml'), 'utf8'));
  assert.deepEqual([line.fps, line.seconds], [24, totalFrames / 24]);
  assert.deepEqual(line.clips.map((c) => [path.basename(fileURLToPath(c.source.file)), c.lane, c.at, c.from, c.seconds]), [
    ['picture.mov', 0, 0, 0, totalFrames / 24], ['music.wav', -1, 0, 0, totalFrames / 24], ['effects.wav', -2, 0, 0, totalFrames / 24],
  ]);
  assert.deepEqual(line.clips.slice(1).map((c) => [c.audioRole, c.source.hasVideo, c.source.hasAudio]), [['music', undefined, '1'], ['effects', undefined, '1']]);
  assert.equal(line.markers.length, SCENES.length);
  line.markers.forEach((m, i) => {
    near(m.at, items[i].from / 24, 1e-6, `marker ${i + 1}`);
    assert.match(m.name, new RegExp(SCENES[i].id));
  });
});

test('a clip with a voiceover gets a track for the voice, and captions that follow it', async (t) => {
  const dir = folder(t);
  const [first, second] = [items[0].scene.id, items[1].scene.id];
  const words = (list) => list.map(([text, from, to]) => ({ text, from, to }));
  const file = path.join(dir, 'line.wav');
  writeFileSync(file, wavOf([Float32Array.from({ length: 1.5 * RATE }, (_, i) => Math.sin(i / 20) / 4)]));
  const src = path.relative(path.join(ROOT, 'public'), file);
  const voices = {
    [first]: { file: src, seconds: 1.5, text: 'สวัสดี วันนี้', words: words([['สวัสดี', 0.1, 0.7], [' วันนี้', 0.8, 1.4]]) },
    [second]: { file: src, seconds: 1.5, text: 'ร้านแรก', words: words([['ร้าน', 0.1, 0.8], ['แรก', 0.8, 1.4]]) },
  };
  const out = path.join(dir, 'out');
  await handoff({ folder: out, render: picture(totalFrames), voices });
  const line = read(readFileSync(path.join(out, 'timeline.fcpxml'), 'utf8'));
  assert.deepEqual(line.clips.map((c) => [c.name, c.lane, c.audioRole]), [['picture', 0, undefined], ['voice', -1, 'dialogue'], ['music', -2, 'music'], ['effects', -3, 'effects']]);
  const [voice] = decode(path.join(out, 'voice.wav'));
  const said = captions(readFileSync(path.join(out, 'captions.srt'), 'utf8'));
  assert.deepEqual(said.map((c) => c[2]), ['สวัสดี วันนี้', 'ร้านแรก']);
  const loud = (from, to) => level(voice.subarray(Math.round(from * RATE), Math.round(to * RATE)));
  assert.ok(loud(said[1][0] + 0.2, said[1][0] + 1.2) > -20 && loud(said[1][0] - 0.4, said[1][0] - 0.1) < -80, 'the second line is heard when its caption shows');
  assert.equal(said[0][0], 0, 'dragged to the start of a timeline, the captions fit as well');
  // The music goes down under the voice, the way it does in the clip
  const music = (from) => { const [m] = decode(path.join(out, 'music.wav')); return level(m.subarray(from * RATE, (from + 0.8) * RATE)); };
  assert.ok(music(0.5) < music((totalFrames / 24) - 3) - 6);
});

test('a picture that ended too early is noticed, and nothing is left over from the time before', async (t) => {
  const dir = folder(t);
  writeFileSync(path.join(dir, 'voice.wav'), 'an old voiceover');
  await assert.rejects(handoff({ folder: dir, render: picture(totalFrames - 5) }), new RegExp(`${totalFrames - 5}.*${totalFrames}`));
  assert.ok(!readdirSync(dir).some((n) => ['voice.wav', 'timeline.fcpxml'].includes(n)));
});

test('the picture is rendered in high quality, and without sound', async (t) => {
  const file = path.join(folder(t), 'picture.mov');
  renderPicture(file, ['--frames=0-1', '--log=error']);
  const { size, rate, pictures, sound } = probe(file);
  assert.deepEqual({ size, rate, pictures, sound }, { size: [1080, 1920], rate: [24, 1], pictures: 2, sound: null });
  const kind = ffmpeg('ffprobe', ['-v', 'error', '-show_entries', 'stream=codec_name,pix_fmt,color_space', '-of', 'csv=p=0', file], { encoding: 'utf8' }).stdout.trim();
  assert.equal(kind, 'prores,yuv422p10le,bt709');
});
