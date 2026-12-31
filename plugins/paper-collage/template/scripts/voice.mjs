// Makes the voiceover from your recordings, with captions that follow the voice: npm run voice
// Put the recordings in raw_voice/. M4A, MP3, WAV and most other kinds of files work
//   one for each scene, named after it:          s01_hook.m4a, s02_story.m4a …
//   or one with all the lines, read in order with a short pause after each: all.m4a
// To record a single line again, put it next to all.m4a under the name of its scene
// The words come from voiceover in src/data/storyboard.ts. If you have their times from a speech recognizer or a voice service, put them next to the recording (s01_hook.json) and they are used
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { ROOT, isMain, loadTs } from './load_ts.mjs';
import { RATE, decode, wavOf } from './loudness.mjs';
import { fingerprint } from './root.mjs';
import { audibleParts, evenOut, matchHeard, placeHeard, readHeard, splitWords, timeWords } from './speech.mjs';

const RAW = path.join(ROOT, 'raw_voice');
const SAVED = path.join(ROOT, 'src', 'data', 'voice.json');
/** The lines that are read in all.*, in the order of the recording. The storyboard may change later: scenes move or go, and a line gets a recording of its own. Also says which recording the word times in all.json belong to */
const SPOKEN = path.join(RAW, 'all_lines.json');
const SOUND = /\.(wav|mp3|m4a|aac|ogg|oga|opus|flac|webm|mp4|mov|caf|aiff?|amr|3gp|wma)$/i;
const round = (t) => Math.round(t * 1000) / 1000;
const nameOf = (file) => path.parse(file).name;

const readJson = (file, read = (text) => JSON.parse(text.replace(/^\uFEFF/, ''))) => { // some editors on Windows put an invisible mark in front
  try {
    return read(readFileSync(file, 'utf8'));
  } catch {
    throw new Error(`${path.relative(ROOT, file)} can't be read, so it's either damaged or not finished. Save it again, or take it out of the folder`);
  }
};

/** The recording in one channel */
const listen = (file) => {
  const [left, right = left] = decode(file);
  return left.map((v, i) => (v + right[i]) / 2);
};

/** When every word is said. lines = the same, but sure to begin and end with their lines. Uses the word times that someone put next to the recording (s01_hook.json), if there are any. old = they belong to an earlier recording */
const findTimes = (name, words, parts, seconds, old) => {
  const file = path.join(RAW, `${nameOf(name)}.json`);
  if (old) console.log(`raw_voice/${path.basename(file)} was made from the recording you had before, so it isn't used. Make it again from the new one, or delete it. If only the sound was cleaned up and every word is where it was, delete raw_voice/${path.basename(SPOKEN)} and run this again`);
  else if (existsSync(file)) {
    const all = readJson(file, readHeard);
    const late = all.length && all[all.length - 1].to > seconds + 1;
    const heard = all.length && !late ? matchHeard(words, all) : null;
    const lines = heard && timeWords(words, parts, heard);
    const times = lines && placeHeard(words, lines, heard);
    if (times || (heard && !lines)) return { lines, times };
    const why = !all.length ? 'has no word times in it (Whisper writes them with --word_timestamps True)'
      : late ? 'has times after the recording ends, so it belongs to another recording, or counts in milliseconds'
      : !heard ? 'has other words than the storyboard'
      : 'has times that don\'t fit the pauses, so it belongs to another recording';
    console.log(`raw_voice/${path.basename(file)} ${why}. The kit works out the times itself`);
  }
  const lines = timeWords(words, parts);
  return { lines, times: lines };
};

/** Cuts the lines out of one recording. lines = [{ id, text }] */
const cut = (name, lines, old = false) => {
  const sound = listen(path.join(RAW, name));
  const seconds = sound.length / RATE;
  const parts = audibleParts(sound);
  if (!parts.length) throw new Error(`raw_voice/${name} is silent, or there is nothing to hear in it but noise`);
  const words = lines.flatMap(({ id, text }) => splitWords(text).map((w) => ({ ...w, id })));
  const { lines: said, times } = findTimes(name, words, parts, seconds, old);
  if (!said) throw new Error(`raw_voice/${name} should have ${lines.length} lines, but it only has ${parts.length - 1} ${parts.length === 2 ? 'pause' : 'pauses'}. Read the lines of all the scenes in order, and leave a pause of about half a second after each. Or record every scene by itself: ${lines[0].id}.m4a …`);

  /** Where the line that starts with word i begins and the one before it ends: in the middle of the pause between them */
  const edge = (i) => (i === 0 ? 0 : i === words.length ? seconds : (said[i - 1][1] + said[i][0]) / 2);
  return lines.map(({ id, text }) => {
    const first = words.findIndex((w) => w.id === id);
    const mine = words.filter((w) => w.id === id);
    const [floor, roof] = [edge(first), edge(first + mine.length)];
    const own = parts.filter(([a, b]) => b > floor && a < roof);
    // From just before the first sound of the line to just after its last one
    const from = Math.max(floor, own[0][0] - 0.05);
    const to = Math.min(roof, own[own.length - 1][1] + 0.12);
    const piece = evenOut(sound.slice(Math.round(from * RATE), Math.round(to * RATE)));
    // Soft ends, so nothing clicks where it was cut
    for (let i = 0; i < Math.min(480, piece.length); i++) for (const at of [i, piece.length - 1 - i]) piece[at] *= i / 480;
    const inside = (t) => round(Math.max(0, Math.min(t, to) - from));
    return { id, text, piece, words: mine.map((w, i) => ({ text: w.text, from: inside(times[first + i][0]), to: inside(times[first + i][1]) })) };
  });
};

/** Cuts up the recording of all the lines. single = the scenes that have a recording of their own */
const cutAll = (all, lines, single) => {
  const recording = fingerprint(path.join(RAW, all));
  const known = existsSync(SPOKEN) ? readJson(SPOKEN) : null;
  const again = known?.recording === recording;
  // A line that was corrected in the storyboard is read the way it's written there now, unless it was recorded again
  const spoken = (again ? known.lines : lines).map(({ id, text }) => ({ id, text: (!single.includes(id) && lines.find((l) => l.id === id)?.text) || text }));
  const json = path.join(RAW, 'all.json');
  const file = existsSync(json) ? fingerprint(json) : null;
  const times = known?.times?.file === file ? known.times : { file, recording };
  const pieces = cut(all, spoken, Boolean(file) && times.recording !== recording);
  writeFileSync(SPOKEN, `${JSON.stringify({ recording, lines: spoken, times }, null, 1)}\n`);
  const order = (list) => list.map((l) => l.id).join(', ');
  if (again && order(spoken) !== order(lines)) console.log(`The storyboard has changed since raw_voice/${all} was cut the first time. It's still cut into the lines it had then: ${order(spoken)}. If it was read in another order, delete raw_voice/all_lines.json and run this again\n`);
  return pieces;
};

const make = async () => {
  const { SCENES } = await loadTs('src/data/storyboard.ts');
  const lines = SCENES.map((s) => ({ id: s.id, text: s.voiceover.trim().replace(/\s+/g, ' ') })).filter((l) => splitWords(l.text).length);
  if (!lines.length) throw new Error('No scene has a voiceover yet. Write what the voice says into voiceover in src/data/storyboard.ts');
  const files = (existsSync(RAW) ? readdirSync(RAW) : []).filter((f) => SOUND.test(f)).sort();
  const names = files.map(nameOf);
  if (!files.length) throw new Error(`There is no recording in raw_voice/ yet. Record the voiceover line of every scene and name the file after the scene (${lines[0].id}.m4a), or read all the lines into one recording with a short pause after each (all.m4a)`);
  const twice = names.find((n, i) => names.indexOf(n) !== i);
  if (twice) throw new Error(`raw_voice/ has two recordings named ${twice}. Keep the one you want to use`);
  const stray = files.find((_, i) => names[i] !== 'all' && !lines.some((l) => l.id === names[i]));
  if (stray) throw new Error(`raw_voice/${stray} belongs to no scene with a voiceover line. Name it after one of these, or take it out of the folder: ${lines.map((l) => l.id).join(', ')}`);

  const all = files.find((f) => nameOf(f) === 'all');
  const single = files.filter((f) => f !== all);
  const made = [...(all ? cutAll(all, lines, single.map(nameOf)) : []), ...single.flatMap((f) => cut(f, lines.filter((l) => l.id === nameOf(f))))];
  const old = existsSync(SAVED) ? readJson(SAVED) : {};
  const voices = {};
  const from = {}; // what to say about where a voice comes from
  mkdirSync(path.join(ROOT, 'public', 'voice'), { recursive: true });
  for (const { id } of lines) {
    const mine = made.findLast((m) => m.id === id); // its own recording comes after its part of all.*
    if (mine) {
      writeFileSync(path.join(ROOT, 'public', 'voice', `${id}.wav`), wavOf([mine.piece, mine.piece]));
      voices[id] = { file: `voice/${id}.wav`, seconds: round(mine.piece.length / RATE), text: mine.text, words: mine.words };
      if (all && names.includes(id)) from[id] = `  (from raw_voice/${single.find((f) => nameOf(f) === id)})`;
    } else if (old[id] && existsSync(path.join(ROOT, 'public', old[id].file))) {
      // The voice may be all that's left of a recording, so it's never thrown away
      voices[id] = old[id];
      from[id] = `  (made earlier, and its recording isn't in raw_voice/ anymore. To leave it out, delete public/${old[id].file} and run this again)`;
    }
  }
  writeFileSync(SAVED, `${JSON.stringify(voices, null, 1)}\n`);

  const { computeTimeline } = await loadTs('src/utils/timeline.ts');
  const { voiceLines, tooLong } = await loadTs('src/utils/voice.ts');
  const { items } = computeTimeline(SCENES);
  const said = voiceLines(items, voices);
  for (const { scene } of items) {
    const line = said.find((l) => l.id === scene.id);
    console.log(`${scene.id.padEnd(16)}${line ? `${line.voice.seconds.toFixed(1)} s  ${tooLong(line, scene) ?? 'fits'}${from[scene.id] ?? ''}` : 'no recording'}`);
  }
  console.log(`\nSaved in public/voice/ and src/data/voice.json. The captions follow the voice by themselves. Listen to it with npm run dev, above all to how every scene begins and ends, then run npm test`);
};

if (isMain(import.meta.url)) {
  try {
    await make();
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
