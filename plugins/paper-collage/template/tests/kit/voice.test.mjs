// Turning recordings into a voiceover with captions: finds the speech, gives every word its time, and evens out the level (npm run voice)
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { ROOT } from '../../scripts/load_ts.mjs';
import { ffmpeg } from '../../scripts/ffmpeg.mjs';
import { RATE, decode, loudnessOf, wavOf } from '../../scripts/loudness.mjs';
import { alike, audibleParts, evenOut, heardWords, matchHeard, splitWords, timeWords } from '../../scripts/speech.mjs';

/** Pretend speech: parts = [seconds, level]. A buzz whose level goes up and down like syllables, on top of a soft hiss */
const speech = (parts, hiss = 0.001) => {
  const out = new Float32Array(Math.round(parts.reduce((n, [s]) => n + s, 0) * RATE));
  let [at, seed] = [0, 1];
  for (const [seconds, level] of parts)
    for (const end = Math.min(out.length, at + Math.round(seconds * RATE)); at < end; at++) {
      seed = (seed * 48271) % 2147483647;
      const t = at / RATE;
      out[at] = level * (0.7 + 0.3 * Math.sin(t * 28)) * (Math.sin(t * 900) + 0.5 * Math.sin(t * 2700) + 0.3 * Math.sin(t * 7100)) + hiss * (seed / 1073741823 - 1);
    }
  return out;
};
const texts = (line) => splitWords(line).map((w) => w.text);
const starts = (line) => splitWords(line).map((w) => w.start);

test('a line is cut into words that give the same line again, in Thai and in English', () => {
  assert.deepEqual(texts('กาแฟแก้วนี้ ชงเองได้'), ['กาแฟ', 'แก้ว', 'นี้', ' ชง', 'เอง', 'ได้']);
  assert.deepEqual(starts('กาแฟแก้วนี้ ชงเองได้'), [2, 0, 0, 1, 0, 0]);
  assert.deepEqual(texts('He said "wow, it\'s 45 baht!" and left.'), ['He', ' said', ' "wow,', ' it\'s', ' 45', ' baht!"', ' and', ' left.']);
  // ๆ says the word before it once more, so it stays with it
  assert.deepEqual(texts('สั้น ๆ ง่าย ๆ'), ['สั้น ๆ', ' ง่าย ๆ']);
  assert.ok(splitWords('สั้น ๆ')[0].weight === 2 * splitWords('สั้น')[0].weight);
  for (const line of ['สรุปสั้น ๆ คิดเรื่อง เลือกภาพ แล้วกดเรนเดอร์', 'ชามละ 45–60 บาท (ไม่รวมน้ำ)', '“Two” steps … then done', 'ฉับ!'])
    assert.equal(texts(line).join(''), line);
  assert.deepEqual(texts('กดเรนเดอร์').at(-1), 'เรนเดอร์', 'silent letters at the end of a borrowed word don\'t become a word of their own');
  assert.deepEqual(splitWords('  '), []);
});

test('speech is told apart from pauses, whatever the level of the recording, and also with the hiss of a phone\'s microphone', () => {
  const said = [[0.5, 0], [1, 0.3], [0.4, 0], [0.8, 0.2], [0.05, 0], [0.5, 0.3], [0.7, 0]];
  const want = [[0.5, 1.5], [1.9, 3.25]]; // a gap of 0.05 s is a closed mouth, not a pause
  for (const [gain, hiss] of [[1, 0.0005], [0.05, 0.0004], [1, 0.02]]) {
    const parts = audibleParts(speech(said.map(([s, v]) => [s, v * gain]), hiss));
    assert.equal(parts.length, 2, JSON.stringify(parts));
    parts.flat().forEach((t, i) => assert.ok(Math.abs(t - want.flat()[i]) <= 0.03, `${JSON.stringify(parts)} at a level of ${gain}`));
  }
  assert.deepEqual(audibleParts(new Float32Array(RATE)), []);
  // The click of the record button, long before the first word
  const click = audibleParts(speech([[0.1, 0], [0.04, 0.5], [0.8, 0], [1, 0.3], [0.3, 0]]));
  assert.equal(click.length, 1, JSON.stringify(click));
});

test('every word gets a time by its length, and a pause in the recording goes where the line has a space', () => {
  const words = splitWords('หนึ่ง คิดเรื่อง เปิดให้สะดุด');
  const times = timeWords(words, [[0.2, 0.7], [1.0, 1.9], [2.3, 3.5]]);
  assert.equal(times.length, words.length);
  const at = (text) => times[words.findIndex((w) => w.text.trim() === text)][0];
  assert.deepEqual([at('หนึ่ง'), at('คิด'), at('เปิด')], [0.2, 1.0, 2.3]);
  assert.ok(Math.abs(times.at(-1)[1] - 3.5) < 1e-6);
  times.forEach(([from, to], i) => assert.ok(to > from && (!i || from >= times[i - 1][0])));
  // Without any pause the longer word gets more time
  const [[a, b], [c, d]] = timeWords(splitWords('no elephants'), [[0, 1.1]]);
  assert.ok(d - c > 3 * (b - a));
});

test('one recording of all the lines is cut at the pauses between them, also when a line has a pause of its own', () => {
  const words = ['คลิปกระดาษแบบนี้ ทำเองได้', 'หนึ่ง คิดเรื่อง', 'ฉับ!'].flatMap(splitWords);
  const parts = [[0, 1.6], [1.85, 2.7], [3.3, 3.7], [3.9, 4.6], [5.3, 5.6]];
  const times = timeWords(words, parts);
  const begins = words.flatMap((w, i) => (w.start === 2 ? [times[i][0]] : []));
  assert.deepEqual(begins, [0, 3.3, 5.3]);
  assert.equal(timeWords(words, [[0, 3], [4, 5]]), null, 'fewer stretches than lines');
});

test('two transcripts that only differ in their spelling are told apart from two that have different words', () => {
  for (const [a, b] of [['3.กด render ได้ไปวิดีโอพร้อมโพส', 'สามกดร็นเดอร์ได้ไปวิดีโอพร้อมโพสต์'], ['Good coffee, always!', 'good coffee always'], ['1.คิดเรื่องเปิดให้สะดุตเล่าทีละข้อ', '1. คลิปเรื่องเปิดให้สะดุดเล่าทีละข้อ'], ['', ' … ']]) {
    assert.ok(alike(a, b) && alike(b, a), `${a} | ${b}`);
  }
  // What the list says, and what was said: a sentence that was broken off, and one of which the first words went to the part before it
  for (const [a, b] of [['2.เลือกภาพใช้รูป', 'สองเลือกภาพใช้รูปที่ถ่ายเองหรือ'], ['ที่ถ่ายเองหรือชิ้นกระดาษในครั้ง', 'สองเลือกภาพใช้รูปที่ถ่ายเองหรือชิ้นกระดาษในครั้ง'], ['is how it works.', 'This is how it works.'], ['3.กด', 'แบบนี้'], ['', 'ครับ'], ['coffee', '']]) {
    assert.ok(!alike(a, b) && !alike(b, a), `${a} | ${b}`);
  }
});

test('the words of a long recording get their times within a few seconds, and none of them drifts away', () => {
  // Five minutes in phrases of about two seconds. Every phrase is said a little faster or slower than the one before
  let at = 0;
  const [parts, truth, phrases] = [[], [], []];
  for (let i = 0; at < 300; i++) {
    const text = ['this is how we make it', 'and then', 'the water goes in slowly', 'you can smell it already', 'so wait', 'a minute or two is enough for most people'][(i * 5) % 6];
    const long = [...text.replaceAll(' ', '')].length * (0.075 + 0.02 * Math.sin(i * 1.7));
    phrases.push(text);
    truth.push(at);
    parts.push([at, at + long]);
    at += long + 0.25 + 0.15 * Math.sin(i * 2.3);
  }
  const words = splitWords(phrases.join(' '));
  const before = Date.now();
  const times = timeWords(words, parts);
  const took = (Date.now() - before) / 1000;
  assert.ok(took < 5, `it took ${took.toFixed(1)} s`);
  let word = 0;
  phrases.forEach((text, i) => {
    assert.ok(Math.abs(times[word][0] - truth[i]) < 3, `phrase ${i + 1} begins at ${times[word][0].toFixed(2)} and should at ${truth[i].toFixed(2)}`);
    word += text.split(' ').length;
  });
});

test('times from a speech recognizer or a voice service are used for the words of the script, even when it heard some of them differently', () => {
  const words = splitWords('ชามละ 3 บาท อร่อยมาก');
  const heard = [{ word: 'ชาม', from: 0.1, to: 0.4 }, { word: 'ละ', from: 0.4, to: 0.6 }, { word: 'สาม', from: 0.7, to: 1 }, { word: 'บาด', from: 1, to: 1.3 }, { word: 'อร่อย', from: 1.5, to: 2 }, { word: 'มาก', from: 2, to: 2.4 }];
  const times = matchHeard(words, heard);
  assert.deepEqual(words.map((w) => w.text.trim()), ['ชาม', 'ละ', '3', 'บาท', 'อร่อย', 'มาก']);
  times.forEach(([from], i) => assert.ok(Math.abs(from - heard[i].from) < 0.02, `${words[i].text} ${from}`));
  assert.equal(matchHeard(words, [{ word: 'something', from: 0, to: 1 }, { word: 'else', from: 1, to: 2 }]), null, 'a recording of something else');

  // The three kinds of files people have: from Remotion's Whisper, from Whisper itself, and from a voice service that times every letter
  const want = [{ word: 'ไข่', from: 0.5, to: 1 }];
  assert.deepEqual(heardWords([{ text: 'ไข่', startMs: 500, endMs: 1000, timestampMs: null, confidence: 1 }]), want);
  assert.deepEqual(heardWords({ segments: [{ words: [{ word: 'ไข่', start: 0.5, end: 1 }] }] }), want);
  assert.deepEqual(heardWords({ words: [{ word: 'ไข่', start: 0.5, end: 1 }] }), want);
  assert.deepEqual([heardWords({ segments: [{ text: 'ไข่', start: 0.5, end: 1 }] }, true), heardWords({ segments: [{ text: 'ไข่', start: 0.5, end: 1 }] })], [want, []], 'a line without the times of its words');
  assert.deepEqual(heardWords({ alignment: { characters: ['ไ', 'ข'], character_start_times_seconds: [0.5, 0.7], character_end_times_seconds: [0.7, 1] } }).map((w) => w.word), ['ไ', 'ข']);
});

test('a quiet voice and a loud one come out at the same level, and no peak goes over the ceiling', () => {
  for (const gain of [0.02, 0.9]) {
    const sound = speech([[1.5, 0.3 * gain], [0.3, 0], [1.5, 0.3 * gain]], 0);
    for (let i = 20000; i < 20040; i++) sound[i] = 0.9 * gain * Math.sign(Math.sin(i)); // a loud p into the microphone
    const { lufs, peakDb } = loudnessOf([evenOut(sound)]);
    assert.ok(Math.abs(lufs + 16) < 0.6, `${lufs} LUFS`);
    assert.ok(peakDb <= -1.5 + 0.05, `peak ${peakDb} dB`);
  }
});

const LINES = [['s1', 'กาแฟแก้วนี้ ชงเองได้', 5], ['s2', 'ฉับ!', 1], ['s3', 'หนึ่ง ชั่งกาแฟ สอง ต้มน้ำ', 3]];
/** All three lines in one recording. They are heard from 0.3 to 2.4, from 3.1 to 3.5 and from 4.2 to 6.55 seconds */
const ALL = [[0.3, 0], [1.1, 0.3], [0.2, 0], [0.8, 0.3], [0.7, 0], [0.4, 0.3], [0.7, 0], [1, 0.3], [0.25, 0], [1.1, 0.3], [0.4, 0]];
/** A file with word times, the way Whisper writes it. list = [word, start, end] */
const whisper = (list) => JSON.stringify({ language: 'th', segments: [{ start: 0, end: 7, text: '', words: list.map(([word, start, end]) => ({ word, start, end, probability: 0.9 })) }] });

/** A project with three scenes, in a folder of its own */
const project = (t) => {
  const dir = mkdtempSync(path.join(tmpdir(), 'voice-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  for (const f of ['scripts', 'src', 'package.json', 'tsconfig.json']) cpSync(path.join(ROOT, f), path.join(dir, f), { recursive: true });
  symlinkSync(path.join(ROOT, 'node_modules'), path.join(dir, 'node_modules'), 'junction');
  /** Writes the storyboard. lines = [id, voiceover, beats] */
  const write = (lines) => writeFileSync(path.join(dir, 'src', 'data', 'storyboard.ts'), `import { computeTimeline } from '../utils/timeline';
    const scene = (id: string, voiceover: string, beats: number) => ({ id, voiceover, beats, camera: { scaleFrom: 1, scaleTo: 1 }, bgSrc: '', transitionOut: 'SMASH_CUT' as const });
    export const SCENES = computeTimeline([${lines.map((l) => `scene(${l.map((v) => JSON.stringify(v)).join(', ')})`).join(', ')}]).items.map((i) => i.scene);`);
  write(LINES);
  mkdirSync(path.join(dir, 'raw_voice'));
  const run = () => spawnSync(process.execPath, [path.join(dir, 'scripts', 'voice.mjs')], { encoding: 'utf8', cwd: dir });
  const record = (name, parts, level = 1) => writeFileSync(path.join(dir, 'raw_voice', name), wavOf([speech(parts.map(([s, v]) => [s, v * level]))]));
  const saved = () => JSON.parse(readFileSync(path.join(dir, 'src', 'data', 'voice.json'), 'utf8'));
  const raw = (name) => path.join(dir, 'raw_voice', name);
  const made = (id) => path.join(dir, 'public', 'voice', `${id}.wav`);
  return { dir, run, record, saved, write, raw, made };
};
/** Every scene has a voice of about this many seconds, and its words are said while it lasts */
const lasts = (voice, want) => {
  assert.deepEqual(Object.keys(voice), Object.keys(want));
  for (const [id, seconds] of Object.entries(want)) {
    assert.ok(Math.abs(voice[id].seconds - seconds) < 0.12, `${id} has ${voice[id].seconds} s of voice and should have about ${seconds}`);
    for (const w of voice[id].words) assert.ok(w.from >= 0 && w.to >= w.from && w.to <= voice[id].seconds + 0.001, `${id}: ${JSON.stringify(w)} in ${voice[id].seconds} s`);
  }
};

test('npm run voice: one recording per scene is trimmed, evened out and timed, and a line that is too long for its scene is pointed out', (t) => {
  const { dir, run, record, saved, raw, made: file } = project(t);
  const empty = run();
  assert.equal(empty.status, 1);
  assert.match(empty.stderr, /raw_voice[^]*s1\.m4a[^]*all\.m4a/, 'without recordings it says where to put them and how to name them');

  record('s1.wav', [[0.8, 0], [1.2, 0.3], [0.3, 0], [0.9, 0.3], [1, 0]], 0.1);
  record('s3.wav', [[0.2, 0], [2.6, 0.3], [0.5, 0]]);
  const out = run();
  assert.equal(out.status, 0, out.stderr);
  const voice = saved();
  assert.deepEqual(Object.keys(voice), ['s1', 's3']);
  assert.equal(voice.s1.file, 'voice/s1.wav');
  assert.equal(voice.s1.text, 'กาแฟแก้วนี้ ชงเองได้');
  assert.equal(voice.s1.words.map((w) => w.text).join(''), voice.s1.text);
  assert.ok(voice.s1.words[0].from >= 0 && voice.s1.words[0].from < 0.1, 'the silence in front of it is gone');
  assert.ok(Math.abs(voice.s1.seconds - 2.55) < 0.12, `${voice.s1.seconds} s`);
  const made = decode(path.join(dir, 'public', 'voice', 's1.wav'));
  assert.equal(made.length, 2, 'stereo, like every sound of the kit');
  assert.ok(Math.abs(made[0].length / RATE - voice.s1.seconds) < 0.01);
  assert.ok(Math.abs(loudnessOf(made).lufs + 16) < 0.7);
  assert.match(out.stdout, /s1 .*fits/);
  assert.match(out.stdout, /s2 .*no recording/);
  assert.match(out.stdout, /s3 .*too long[^]*beats: [56]/);

  // A recording that isn't there anymore: the voice made from it may be the only copy, so it stays until someone deletes it
  rmSync(raw('s3.wav'));
  const later = run();
  assert.equal(later.status, 0, later.stderr);
  assert.deepEqual(saved(), voice);
  assert.match(later.stdout, /s3 .*made earlier.*delete public\/voice\/s3\.wav/);
  rmSync(file('s3'));
  assert.equal(run().status, 0);
  assert.deepEqual(Object.keys(saved()), ['s1']);
});

test('npm run voice: one recording of all the lines is cut into scenes, and mistakes are explained', (t) => {
  const { dir, run, record, saved } = project(t);
  record('all.wav', ALL);
  const out = run();
  assert.equal(out.status, 0, out.stderr);
  lasts(saved(), { s1: 2.27, s2: 0.57, s3: 2.52 });

  rmSync(path.join(dir, 'raw_voice', 'all.wav'));
  record('scene one.wav', [[1, 0.3]]);
  assert.match(run().stderr, /scene one\.wav[^]*s1, s2, s3/, 'a name that no scene has');
  rmSync(path.join(dir, 'raw_voice', 'scene one.wav'));
  record('s1.wav', [[1, 0]]);
  assert.match(run().stderr, /s1\.wav[^]*(silent|nothing to hear)/i);
  record('s1.wav', [[1, 0.3]]);
  writeFileSync(path.join(dir, 'raw_voice', 's1.json'), JSON.stringify([{ text: 'กาแฟแก้วนี้', startMs: 100, endMs: 500 }, { text: 'ชงเองได้', startMs: 700, endMs: 950 }]));
  assert.equal(run().status, 0);
  const shong = saved().s1.words.find((w) => w.text === ' ชง');
  assert.ok(Math.abs(shong.from - 0.7) < 0.05, `the times in s1.json are used: ${shong.from}`);
  rmSync(path.join(dir, 'raw_voice', 's1.json'));
  rmSync(path.join(dir, 'raw_voice', 's1.wav'));
  record('all.wav', [[1, 0.3], [0.6, 0], [1, 0.3]]);
  assert.match(run().stderr, /3 lines[^]*pause/);
});

test('npm run voice: with word times next to one recording of all the lines, every scene gets its own line and nothing of its neighbors', (t) => {
  const { run, record, saved, raw } = project(t);
  record('all.wav', ALL);
  // Whisper lets a word begin where the one before ended, and often ends it a moment too early
  writeFileSync(raw('all.json'), whisper([['กาแฟแก้วนี้', 0.3, 1.4], ['ชงเองได้', 1.4, 2.32], ['ฉับ', 2.32, 3.42], ['หนึ่งชั่งกาแฟ', 3.42, 5.12], ['สองต้มน้ำ', 5.12, 6.47]]));
  const out = run();
  assert.equal(out.status, 0, out.stderr);
  lasts(saved(), { s1: 2.27, s2: 0.57, s3: 2.52 });

  // A recognizer often doesn't hear a line of one short word, and gives its time to the words around it
  writeFileSync(raw('all.json'), whisper([['กาแฟแก้วนี้', 0.3, 1.4], ['ชงเองได้', 1.4, 2.9], ['หนึ่งชั่งกาแฟ', 2.9, 5.12], ['สองต้มน้ำ', 5.12, 6.47]]));
  const missed = run();
  assert.equal(missed.status, 0, missed.stderr);
  lasts(saved(), { s1: 2.27, s2: 0.57, s3: 2.52 });
  const [flash] = saved().s2.words;
  assert.ok(flash.from < 0.1 && flash.to > 0.4, `the word still has the time in which it's said: ${JSON.stringify(flash)}`);

  // Word times of an earlier recording, in which everything was said at other moments
  writeFileSync(raw('all.json'), whisper([['กาแฟแก้วนี้', 0.1, 0.6], ['ชงเองได้', 0.6, 1], ['ฉับ', 1.1, 1.3], ['หนึ่งชั่งกาแฟ', 1.4, 1.9], ['สองต้มน้ำ', 1.9, 2.3]]));
  const stale = run();
  assert.equal(stale.status, 0, stale.stderr);
  lasts(saved(), { s1: 2.27, s2: 0.57, s3: 2.52 });
  assert.match(stale.stdout, /all\.json .*another recording/);

  // A room so noisy, or a reader so fast, that no pause can be heard between the lines. Then only the word times tell them apart
  record('all.wav', [[0.3, 0], [2.1, 0.3], [0.08, 0], [0.4, 0.3], [0.08, 0], [2.35, 0.3], [0.4, 0]]);
  writeFileSync(raw('all.json'), whisper([['กาแฟแก้วนี้', 0.3, 1.5], ['ชงเองได้', 1.5, 2.4], ['ฉับ', 2.48, 2.88], ['หนึ่งชั่งกาแฟ', 2.96, 4.1], ['สองต้มน้ำ', 4.1, 5.31]]));
  const fast = run();
  assert.equal(fast.status, 0, fast.stderr);
  lasts(saved(), { s1: 2.19, s2: 0.48, s3: 2.51 });

  // One short word between a short pause and a long one, with and without its times
  record('all.wav', [[0.3, 0], [1.5, 0.3], [0.5, 0], [0.25, 0.3], [1.2, 0], [2, 0.3], [0.4, 0]]);
  for (const list of [[['กาแฟแก้วนี้', 0.3, 1.1], ['ชงเองได้', 1.1, 1.8], ['ฉับ', 2.3, 2.55], ['หนึ่งชั่งกาแฟ', 3.75, 4.8], ['สองต้มน้ำ', 4.8, 5.75]], null]) {
    if (list) writeFileSync(raw('all.json'), whisper(list));
    else rmSync(raw('all.json'));
    const short = run();
    assert.equal(short.status, 0, short.stderr);
    lasts(saved(), { s1: 1.67, s2: 0.42, s3: 2.17 });
  }

  // Pauses inside the lines, but none between the first two: the word times still show where the second one begins
  record('all.wav', [[0.3, 0], [0.9, 0.3], [0.4, 0], [1.3, 0.3], [0.7, 0], [1, 0.3], [0.4, 0], [1.1, 0.3], [0.4, 0]]);
  writeFileSync(raw('all.json'), whisper([['กาแฟแก้วนี้', 0.3, 1.2], ['ชงเองได้', 1.6, 2.5], ['ฉับ', 2.5, 2.9], ['หนึ่งชั่งกาแฟ', 3.6, 4.6], ['สองต้มน้ำ', 5, 6.1]]));
  const joined = run();
  assert.equal(joined.status, 0, joined.stderr);
  lasts(saved(), { s1: 2.25, s2: 0.52, s3: 2.67 });

  // Word times that stop before the recording does: what comes after them is said too
  rmSync(raw('all.wav'));
  record('s1.wav', [[0.2, 0], [1.1, 0.3], [0.4, 0], [0.9, 0.3], [0.3, 0]]);
  writeFileSync(raw('s1.json'), whisper([['กาแฟแก้วนี้', 0.2, 1.3]]));
  assert.equal(run().status, 0);
  const { s1 } = saved();
  assert.ok(Math.abs(s1.seconds - 2.57) < 0.12, `${s1.seconds} s`);
  const { from } = s1.words.find((w) => w.text === ' ชง');
  assert.ok(from > 1 && from < 1.7, `the words after them share the rest of the time, so this one can't be said at ${from} s`);
});

test('npm run voice: word times that were left over from the recording before are noticed, because they would cut the new one in the wrong places', (t) => {
  const { run, record, saved, raw } = project(t);
  record('all.wav', ALL);
  writeFileSync(raw('all.json'), whisper([['กาแฟแก้วนี้', 0.3, 1.4], ['ชงเองได้', 1.4, 2.32], ['ฉับ', 2.32, 3.42], ['หนึ่งชั่งกาแฟ', 3.42, 5.12], ['สองต้มน้ำ', 5.12, 6.47]]));
  assert.equal(run().status, 0);
  lasts(saved(), { s1: 2.27, s2: 0.57, s3: 2.52 });

  // Read once more, a little slower, so that a pause inside the first line is now where the times have the second line begin
  record('all.wav', [[0.5, 0], [1.6, 0.3], [0.5, 0], [0.7, 0.3], [0.6, 0], [0.4, 0.3], [0.6, 0], [1.4, 0.3], [0.3, 0], [1.5, 0.3], [0.4, 0]]);
  for (const time of ['first', 'second']) {
    const out = run();
    assert.equal(out.status, 0, out.stderr);
    lasts(saved(), { s1: 2.97, s2: 0.57, s3: 3.37 });
    assert.match(out.stdout, /all\.json .*recording you had before/, `the ${time} time`);
  }
  // The times of the new one are used
  writeFileSync(raw('all.json'), whisper([['กาแฟแก้วนี้', 0.5, 2.2], ['ชงเองได้', 2.2, 3.3], ['ฉับ', 3.4, 4.3], ['หนึ่งชั่งกาแฟ', 4.8, 6.4], ['สองต้มน้ำ', 6.6, 8]]));
  const out = run();
  assert.doesNotMatch(out.stdout, /all\.json/);
  lasts(saved(), { s1: 2.97, s2: 0.57, s3: 3.37 });
  assert.ok(Math.abs(saved().s3.words.find((w) => w.text === ' สอง').from - 1.75) < 0.03);
});

test('npm run voice: a line recorded again by itself takes the place of its part of all.*, and the storyboard can change after the recording', (t) => {
  const { run, record, saved, write, raw } = project(t);
  record('all.wav', ALL);
  assert.equal(run().status, 0);
  const before = saved();

  // The second line got other words, and a recording of its own
  const longer = ['s2', 'ฉับ! แล้วรอให้น้ำหยดจนหมด อย่ารีบเทนะ เดี๋ยวกาแฟจะขม', 5];
  write([LINES[0], longer, LINES[2]]);
  record('s2.wav', [[0.2, 0], [1.9, 0.3], [0.3, 0]]);
  const again = run();
  assert.equal(again.status, 0, again.stderr);
  assert.deepEqual([saved().s1, saved().s3], [before.s1, before.s3], 'the other lines stay exactly as they were');
  lasts(saved(), { s1: 2.27, s2: 2.07, s3: 2.52 });
  assert.match(again.stdout, /s2 .*s2\.wav/, 'it says which one it took');

  // Scenes that move or go don't mix up the lines, and a new scene without a recording has no voice yet
  rmSync(raw('s2.wav'));
  write([LINES[2], ['new', 'ฉากนี้ยังไม่ได้อัดเสียง', 4], LINES[0]]);
  const moved = run();
  assert.equal(moved.status, 0, moved.stderr);
  assert.deepEqual(saved(), { s3: before.s3, s1: before.s1 });
  assert.match(moved.stdout, /new .*no recording/);
  assert.match(moved.stdout, /all_lines\.json/, 'it says how to start over, in case the recording has other lines than it thinks');

  // A word corrected in the storyboard, because the recording says it that way
  write([LINES[2], ['s1', 'กาแฟแก้วนี้ ชงเองได้เลย', 5]]);
  assert.equal(run().status, 0);
  assert.deepEqual([saved().s1.text, saved().s1.seconds, saved().s1.words.map((w) => w.text).join('')], ['กาแฟแก้วนี้ ชงเองได้เลย', before.s1.seconds, 'กาแฟแก้วนี้ ชงเองได้เลย']);

  // Another recording has the lines that the storyboard has now
  record('all.wav', [[0.2, 0], [1.8, 0.3], [0.7, 0], [1.2, 0.3], [0.3, 0]]);
  assert.equal(run().status, 0);
  lasts(saved(), { s3: 1.97, s1: 1.37 });
});

test('npm run voice: a recording that can\'t be read is told apart from one without sound', (t) => {
  const { run, raw } = project(t);
  writeFileSync(raw('s1.wma'), 'a kind of file that ffmpeg doesn\'t know');
  const unknown = run();
  assert.equal(unknown.status, 1);
  assert.match(unknown.stderr, /s1\.wma[^]*Save it as M4A/);
  assert.doesNotMatch(unknown.stderr, /no sound|silent/);
  rmSync(raw('s1.wma'));

  // Voice Memos on an iPhone can save in Apple Lossless
  cpSync(path.join(ROOT, 'tests', 'kit', 'lossless.m4a'), raw('s1.m4a'));
  assert.match(run().stderr, /s1\.m4a[^]*Save it as M4A/);
  rmSync(raw('s1.m4a'));

  const clip = ffmpeg('ffmpeg', ['-v', 'error', '-y', '-f', 'image2pipe', '-frame_size', '768', '-c:v', 'rawvideo', '-pix_fmt', 'rgb24', '-video_size', '16x16', '-framerate', '24', '-i', 'pipe:0', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', raw('s1.mp4')], { input: Buffer.alloc(768 * 5) });
  assert.equal(clip.status, 0, String(clip.stderr));
  assert.match(run().stderr, /no sound in[^]*s1\.mp4/);
});

test('npm run voice: a file with word times may lack some of them, and what is wrong with it is said', (t) => {
  const { run, record, saved, raw } = project(t);
  record('s1.wav', [[0.2, 0], [1.1, 0.3], [0.4, 0], [0.9, 0.3], [0.3, 0]]);
  const times = (text) => writeFileSync(raw('s1.json'), text);
  const go = () => {
    const out = run();
    assert.equal(out.status, 0, out.stderr);
    lasts(saved(), { s1: 2.57 });
    return out.stdout;
  };
  // What Whisper writes unless it's asked for the words
  times(JSON.stringify({ language: 'th', segments: [{ start: 0.2, end: 2.6, text: LINES[0][1] }] }));
  assert.match(go(), /s1\.json has no word times.*--word_timestamps True/);
  // WhisperX leaves out the times of a word that it isn't sure of
  times(JSON.stringify({ segments: [{ words: [{ word: 'กาแฟแก้วนี้', start: 0.2, end: 1.3 }, { word: 'ชงเอง', start: null, end: null }, { word: 'ได้' }] }] }));
  assert.doesNotMatch(go(), /s1\.json/);
  // Some editors on Windows put an invisible mark in front of the text
  times(`\uFEFF${whisper([['กาแฟแก้วนี้', 0.2, 1.3], ['ชงเองได้', 1.9, 2.6]])}`);
  go();
  const { from } = saved().s1.words.find((w) => w.text === ' ชง');
  assert.ok(Math.abs(from - 1.75) < 0.05, `the times in the file are used: ${from}`);
  // Milliseconds where seconds should be
  times(whisper([['กาแฟแก้วนี้', 200, 1300], ['ชงเองได้', 1900, 2600]]));
  assert.match(go(), /s1\.json.*after the recording ends/);
  times('{"segments": [');
  const broken = run();
  assert.equal(broken.status, 1);
  assert.match(broken.stderr, /s1\.json can't be read/);
});

test('npm run voice: a scene whose line has no words in it needs no recording', (t) => {
  const { run, record, saved, write } = project(t);
  write([LINES[0], ['s2', '...', 1], LINES[2]]);
  record('all.wav', [...ALL.slice(0, 4), [0.7, 0], ...ALL.slice(7)]);
  const out = run();
  assert.equal(out.status, 0, out.stderr);
  lasts(saved(), { s1: 2.27, s3: 2.52 });
  write([['s1', '…', 5]]);
  assert.match(run().stderr, /No scene has a voiceover/);
});
