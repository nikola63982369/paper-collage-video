// The voiceover from npm run voice: every line belongs to a scene, says what the storyboard says, and is over before its scene leaves
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { ROOT, loadTs } from '../scripts/load_ts.mjs';

const { SCENES, AUDIO } = await loadTs('src/data/storyboard.ts');
const { computeTimeline } = await loadTs('src/utils/timeline.ts');
const { VOICES, tooLong, voiceLines } = await loadTs('src/utils/voice.ts');
const { items } = computeTimeline(SCENES);

/** Recordings that no longer belong to what the storyboard says */
const outdated = (voices, scenes) => Object.entries(voices).flatMap(([id, voice]) => {
  const scene = scenes.find((s) => s.id === id);
  if (!scene) return [`There is a recording for ${id}, but no such scene. Run npm run voice again`];
  const text = scene.voiceover.trim().replace(/\s+/g, ' ');
  return text === voice.text ? [] : [`${id} says "${voice.text}" in the recording and "${text}" in the storyboard. Record it again and run npm run voice, or change the line back`];
});

test('the recordings say what the storyboard says', () => {
  assert.deepEqual(outdated(VOICES, SCENES), []);
});

test('every line of the voiceover is over before its scene leaves', () => {
  const late = voiceLines(items).flatMap((line) => {
    const what = tooLong(line, SCENES.find((s) => s.id === line.id));
    return what ? [`${line.id} ${what}`] : [];
  });
  assert.deepEqual(late, []);
});

test('the clip has one kind of voiceover, and every file of it is there', () => {
  assert.ok(!AUDIO.voiceSrc || !Object.keys(VOICES).length, 'The clip would talk twice at once: remove voiceSrc from AUDIO, or empty src/data/voice.json (write {} in it)');
  assert.deepEqual(Object.values(VOICES).filter((v) => !existsSync(path.join(ROOT, 'public', v.file))).map((v) => v.file), [], 'Run npm run voice again');
});

test('a line that changed after it was recorded is caught', () => {
  const scenes = [{ id: 'a', voiceover: 'ชงกาแฟ  เองได้ ' }, { id: 'b', voiceover: 'New line' }];
  const say = (text) => ({ file: 'voice/x.wav', seconds: 1, text, words: [] });
  assert.deepEqual(outdated({ a: say('ชงกาแฟ เองได้') }, scenes), []);
  assert.match(outdated({ b: say('Old line') }, scenes)[0], /b says "Old line" in the recording and "New line" in the storyboard/);
  assert.match(outdated({ c: say('Old line') }, scenes)[0], /no such scene/);
});
