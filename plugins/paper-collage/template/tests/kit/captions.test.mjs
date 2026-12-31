// How the voiceover plays: the captions follow it, the music makes room for it, and it's never cut off by a cut
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { loadTs } from '../../scripts/load_ts.mjs';
import { splitWords } from '../../scripts/speech.mjs';

const { AUDIO } = await loadTs('src/data/storyboard.ts');
const { computeTimeline } = await loadTs('src/utils/timeline.ts');
const { tooLong, voiceLines } = await loadTs('src/utils/voice.ts');
const { CAPTION, captionBottom, filledAt, hasCaptions, pageAt, pagesOf } = await loadTs('src/utils/captions.ts');
const { musicVolumeAt, sfxVolumeOf } = await loadTs('src/utils/sound.ts');
const { SoundTrack } = await loadTs('src/components/SoundTrack.tsx');
const { emOf } = await loadTs('src/utils/heroSize.ts');

/** A voice that says a line at an even speed. pauses = seconds of quiet before a word, by its number */
const voice = (text, perLetter = 0.08, pauses = {}) => {
  let at = 0.05;
  const words = splitWords(text).map((w, i) => {
    at += pauses[i] ?? 0;
    return { text: w.text, from: at, to: (at += w.weight * perLetter) };
  });
  return { file: 'voice/x.wav', seconds: at + 0.12, text, words };
};
const scene = (id, beats, more) => ({ id, voiceover: '', beats, camera: { scaleFrom: 1, scaleTo: 1 }, bgSrc: '', transitionOut: 'WHIP_PAN_LEFT', ...more });
const pageTexts = (v) => pagesOf(v).map((p) => p.words.map((w) => w.text).join('').trim());

test('the captions show one line at a time: they break where the line has a space, and every page fits next to the app\'s buttons', () => {
  assert.deepEqual(pageTexts(voice('คลิปกระดาษแบบนี้')), ['คลิปกระดาษแบบนี้']);
  const long = voice('หนึ่ง คิดเรื่อง เปิดให้สะดุด เล่าทีละข้อ แล้วชวนคุยกันต่อในคอมเมนต์');
  const pages = pageTexts(long);
  assert.ok(pages.length >= 2, pages.join(' | '));
  assert.equal(pages.join(' '), long.text, 'no word is lost, and no page begins in the middle of a phrase');
  for (const text of [long.text, 'กาแฟดริปแก้วแรกของวันที่ใครก็ชงเองได้ง่ายมากที่บ้านไม่ต้องง้อเครื่องแพง', 'What nobody tells you about pouring water over fifteen grams of coffee'])
    for (const page of pageTexts(voice(text))) assert.ok(emOf(page) * CAPTION.size <= CAPTION.widest, page);
  // A number stays with what it counts
  for (const page of pageTexts(voice('คลิปกระดาษแบบนี้ใครก็ทำเองได้ใน 3 ขั้น'))) assert.doesNotMatch(page, /(^| )3$|^ขั้น/, page);
});

test('a page is there while its words are said, and leaves when the voice pauses for long', () => {
  const line = 'หนึ่ง คิดเรื่องที่อยากเล่าให้เพื่อนฟัง เปิดให้สะดุดตั้งแต่วินาทีแรก';
  const v = voice(line, 0.08, { [splitWords(line).findIndex((w) => w.text === ' เปิด')]: 1.5 });
  const pages = pagesOf(v);
  for (const w of v.words) {
    const page = pageAt(pages, (w.from + w.to) / 2);
    assert.ok(page?.words.includes(w), w.text);
  }
  const [a, b] = pages;
  assert.equal(pageAt(pages, a.words.at(-1).to + 1), null, 'nothing is shown in the long pause');
  assert.ok(pageAt(pages, a.words.at(-1).to + 0.2) === a && pageAt(pages, b.from) === b);
});

test('a word fills with color from its first moment to its last', () => {
  const word = { text: 'กาแฟ', from: 1, to: 1.5 };
  assert.deepEqual([0.5, 1, 1.25, 1.5, 3].map((t) => filledAt(word, t)), [0, 0, 0.5, 1, 1]);
});

test('the captions stay above the bottom label, and in one place for the whole clip', () => {
  const without = captionBottom([scene('a', 4), scene('b', 4)]);
  const withLabel = captionBottom([scene('a', 4), scene('b', 4, { subtitleBottom: 'label' })]);
  assert.ok(without >= 420 && withLabel >= without + 130, `${without} ${withLabel}`);
});

test('no captions where they would say what is already there to read: the same big word, or a newspaper page they would cover', () => {
  const v = voice('ฉับ!');
  assert.equal(hasCaptions(scene('a', 4, { heroWord: 'ฉับ!' }), v), false);
  assert.equal(hasCaptions(scene('a', 4, { heroWord: 'BIG\nNEWS' }), voice('Big news.')), false);
  assert.equal(hasCaptions(scene('a', 4, { heroWord: 'ฉับ!' }), voice('ฉับ! ขาดเลย')), true);
  assert.equal(hasCaptions(scene('a', 4, { newspaper: { headline: 'A', columns: [] } }), v), false);
  assert.equal(hasCaptions(scene('a', 4, { newspaper: { headline: 'A', columns: [] }, captions: true }), v), true);
  assert.equal(hasCaptions(scene('a', 4, { captions: false }), v), false);
});

test('the voice starts after the cut and has to be done before the scene leaves', () => {
  const { items } = computeTimeline([scene('a', 5), scene('b', 4), scene('c', 4, { transitionOut: 'BOTANICAL_WIPE' }), scene('d', 4)]);
  const say = (seconds) => ({ ...voice('กาแฟ'), seconds });
  const lines = voiceLines(items, { a: say(2), b: say(2), d: say(1) });
  assert.deepEqual(lines.map((l) => l.id), ['a', 'b', 'd']);
  assert.ok(lines[0].from <= 3, 'the first line begins almost at once');
  // After a plain cut there is nothing to wait for, so even a scene of one beat has room for a word
  const flash = computeTimeline([scene('a', 4, { transitionOut: 'SMASH_CUT' }), scene('b', 1, { transitionOut: 'SMASH_CUT', isFlashBeat: true }), scene('c', 4)]);
  assert.equal(tooLong(voiceLines(flash.items, { b: say(0.5) })[0], flash.items[1].scene), null);
  for (const l of lines.slice(1)) {
    const item = items.find((i) => i.scene.id === l.id);
    assert.ok(l.from >= item.from + item.prevTransitionFrames / 2 && l.from <= item.from + 10, l.id);
  }
  assert.equal(voiceLines(computeTimeline([scene('a', 5, { voiceDelay: 20 })]).items, { a: say(1) })[0].from, 20);
  for (const l of lines) assert.equal(tooLong(l, items.find((i) => i.scene.id === l.id).scene), null);
  // Too long, and right with the number of beats from the message
  for (const [id, seconds] of [['a', 4], ['b', 3.1], ['c', 2.6], ['d', 9]]) {
    const at = 'abcd'.indexOf(id);
    const [line] = voiceLines(items, { [id]: say(seconds) });
    const said = tooLong(line, items[at].scene);
    assert.match(said, /too long for its scene.*beats: \d+/);
    const beats = Number(said.match(/beats: (\d+)/)[1]);
    const fixed = computeTimeline(['a', 'b', 'c', 'd'].map((x) => ({ ...items.find((i) => i.scene.id === x).scene, durationSec: undefined, ...(x === id && { beats }) }))).items;
    assert.equal(tooLong(voiceLines(fixed, { [id]: say(seconds) })[0], fixed[at].scene), null, `${id} with ${beats} beats`);
  }
});

test('the music goes down while someone talks, comes back up in a long pause, and does both gently', () => {
  const { items } = computeTimeline([scene('a', 4), scene('b', 4), scene('c', 8), scene('d', 4)]);
  const say = (seconds) => ({ ...voice('กาแฟ'), seconds });
  const lines = voiceLines(items, { a: say(1.9), b: say(1.8), d: say(1.5) });
  const audio = { ...AUDIO, musicVolume: 0.6, voiceSrc: undefined };
  const level = (f) => musicVolumeAt(f, items, audio, lines);
  const at = (l) => Math.round((l.from + l.to) / 2);
  for (const l of lines) assert.ok(Math.abs(20 * Math.log10(level(at(l))) + 18) < 0.1, `${l.id}: ${level(at(l))}`);
  assert.ok(level(Math.round((lines[0].to + lines[1].from) / 2)) < 0.13, 'it doesn\'t jump up and down between two lines that follow each other');
  assert.ok(level(items[2].from + 40) > 0.55, 'a scene without a line');
  for (let f = 1; f < items[3].from + items[3].durationInFrames - 10; f++) assert.ok(Math.abs(level(f) - level(f - 1)) < 0.1, `jumps at frame ${f}`);
  assert.equal(musicVolumeAt(items[2].from + 40, items, audio, []), musicVolumeAt(items[2].from + 40, items, audio), 'without a voice nothing changes');
});

test('every line is played at its place, and sound effects drop to half in a clip with a voice', () => {
  const { items } = computeTimeline([scene('a', 4, { sfx: [{ src: 'sfx/paper_pop.wav', atFrame: 3, volume: 0.6 }] }), scene('b', 4)]);
  const lines = voiceLines(items, { b: { ...voice('กาแฟ'), file: 'https://example.com/b.wav' } });
  const played = (l) => SoundTrack({ items, audio: { ...AUDIO, bedSrc: undefined, musicSrc: undefined, voiceSrc: undefined, voiceVolume: 0.9 }, lines: l }).props.children.flat().filter(Boolean);
  const [line] = played(lines).filter((c) => c.props.children?.props.src?.endsWith('b.wav'));
  assert.equal(line.props.from, lines[0].from);
  assert.equal(line.props.children.props.volume, 0.9);
  const cue = items[0].scene.sfx[0];
  assert.equal(sfxVolumeOf(cue, AUDIO, lines), 0.3);
  assert.equal(sfxVolumeOf(cue, { ...AUDIO, voiceSrc: undefined }, []), 0.6);
});
