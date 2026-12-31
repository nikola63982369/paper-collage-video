// Cuts recorded footage for a video editing program such as DaVinci Resolve. The guide is skills/cut/SKILL.md
//   npm run cut 01_RAW              first makes a list of the parts to keep from the recordings in a folder: everything that's said, without the pauses. It's saved as cut_list.json in the folder you're in
//   npm run cut talk.mov 0.3        the same for one recording. Pauses longer than 0.3 seconds go (0.4 if you don't say anything)
//   npm run cut hear MODEL th       finds out what is really said in each part, because a sentence that was said twice is often written down only once
//   npm run cut cut_list.json       turns the list into a timeline (rough_cut.fcpxml) and captions (captions.srt)
//   npm run cut upright export.mp4  turns vertical 4K upright again (vertical_4k_hack in the guide)
// The recordings themselves are never changed or copied. It works without a project too, if ffmpeg is installed: node path/to/cut.mjs 01_RAW
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { ffmpeg, installed } from './ffmpeg.mjs';
import { RATE, decode, wavOf } from './loudness.mjs';
import { isMain } from './root.mjs';
import { alike, isPhrase, levelsOf, loudParts, matchHeard, placeHeard, readHeard, same, splitWords, surplus, timeWords, withoutNoises } from './speech.mjs';
import { captionsOf, readSrt, writeSrt } from './srt.mjs';
import { fcpxml, isKnown, nearestRate, perSecond, probe } from './timeline_file.mjs';

const LIST = 'cut_list.json';
const RUN = process.env.npm_lifecycle_event === 'cut' ? 'npm run cut' : `node "${fileURLToPath(import.meta.url)}"`; // for the messages, so the command can be copied from them
const PAUSE = 0.4; // seconds. Longer pauses are cut out of the first list
const TWICE = 0.4; // seconds. If talking goes on for this much longer than the words need, something may have been said twice
const ROOM = [0.08, 0.15]; // seconds that stay before and after what is said, so no word sounds chopped off
const FREE = { width: 3840, height: 2160, fps: 60 }; // the largest export of the free edition of DaVinci Resolve

const round = (t) => Math.round(t * 100) / 100;
const nameOf = (file) => path.parse(file.replace(/^.*[\\/]/, '')).name;
const shown = (file) => path.relative(process.cwd(), file) || '.';
const fpsOf = (rate) => +perSecond(rate).toFixed(3);
const mono = ([left, right = left]) => left.map((v, i) => (v + right[i]) / 2);

/** The times of the words, from a file next to the recording: talk.json. [] = there is none */
const heardIn = (file) => {
  const json = path.join(path.dirname(file), `${nameOf(file)}.json`);
  const text = existsSync(json) ? readFileSync(json, 'utf8') : '';
  try {
    return text.trim() ? readHeard(text, true) : [];
  } catch {
    throw new Error(`${shown(json)} can't be read, so it's either damaged or not finished. Save it again, or take it out of the folder`);
  }
};

const UNSPACED = /[\p{sc=Thai}\p{sc=Lao}\p{sc=Khmer}\p{sc=Myanmar}\p{sc=Han}\p{sc=Hiragana}\p{sc=Katakana}]/u;
/** Whisper writes the space before a word, and other programs leave it out. Then it's put back, but not in languages that don't have one between words */
const spaced = (heard) => (heard.some(({ word }) => /^\s|\s$/.test(word)) ? heard : heard.map((cue, i) => {
  const before = heard[i - 1]?.word.at(-1);
  const together = !before || /^[.,!?;:%)\]…'’”\u0e46]/.test(cue.word) || (UNSPACED.test(before) && UNSPACED.test(cue.word[0]));
  return together ? cue : { ...cue, word: ` ${cue.word}` };
}));

/** What is said in a recording and about when, from talk.json or talk.srt next to it, as lines or single words: [{ from, to, words }]. [] = there is neither */
const transcriptOf = (file) => {
  const lineOf = ({ from, to, text }) => ({ from, to, words: splitWords(text).map((w, i) => ({ ...w, text: i ? w.text : ` ${w.text}` })), line: true });
  const heard = spaced(withoutNoises(heardIn(file)));
  if (heard.length) return heard.map((cue) => (isPhrase(cue) ? lineOf({ ...cue, text: cue.word }) : { from: cue.from, to: cue.to, words: [{ text: cue.word, weight: 1 }] }));
  const srt = path.join(path.dirname(file), `${nameOf(file)}.srt`);
  return existsSync(srt) ? readSrt(readFileSync(srt, 'utf8')).map(lineOf).filter((l) => l.words.length) : [];
};

/** Puts the words where they are said. parts = [[from, to]]. The times of whole lines are often half a second off, so a line that begins or ends close to a pause is taken to begin or end there */
const textsOf = (parts, transcript) => {
  const texts = parts.map(() => '');
  const near = (t, edges) => {
    const best = edges.reduce((a, b) => (Math.abs(b - t) < Math.abs(a - t) ? b : a));
    return Math.abs(best - t) < 0.7 ? best : t;
  };
  const closest = (t) => parts.reduce((best, [from, to], i) => (Math.max(from - t, t - to, 0) < Math.max(parts[best][0] - t, t - parts[best][1], 0) ? i : best), 0);
  for (const { from, to, words, line } of transcript) {
    const [start, end] = line ? [near(from, parts.map((p) => p[0])), near(to, parts.map((p) => p[1]))] : [from, to];
    // The words of a line share the time in which someone talks
    const spoken = line ? parts.map(([a, b], i) => ({ i, seconds: Math.min(b, end) - Math.max(a, start) })).filter((p) => p.seconds > 0) : [];
    const all = spoken.reduce((total, p) => total + p.seconds, 0) / words.reduce((total, w) => total + w.weight, 0);
    let before = 0;
    for (const w of words) {
      let middle = (before + w.weight / 2) * all;
      const part = spoken.find((p) => middle < p.seconds || (middle -= p.seconds) < 0);
      texts[part?.i ?? closest((start + end) / 2)] += w.text;
      before += w.weight;
    }
  }
  return texts.map((text) => text.replace(/\s+/g, ' ').trim());
};

const CHUNK = 300; // seconds
/** How loud a recording is in every hundredth of a second between two moments. Reads five minutes at a time, because an hour of sound would fill the memory */
const listen = (file, from, to) => {
  const levels = [];
  for (let at = from; at < to; at += CHUNK) {
    const seconds = Math.min(CHUNK, to - at);
    const part = levelsOf(mono(decode(file, { from: at, seconds })));
    for (let i = 0; i < Math.round(seconds * 100); i++) levels.push(part[i] ?? -120);
  }
  return Float64Array.from(levels);
};

/** The sound of a recording around the parts that are kept, or null if there is none */
const soundOf = (file, parts) => {
  if (!file.here || !file.sound) return null;
  const first = Math.max(0, Math.floor((Math.min(...parts.map((p) => p.start)) - 0.2) * 100));
  return { first, levels: listen(file.here, first / 100, Math.min(file.pictures / perSecond(file.rate), Math.max(...parts.map((p) => p.end)) + 0.2)) };
};

const NEAR = 12; // hundredths of a second
/** The quietest moment close to a cut, so that it doesn't go through a word. A cut in a pause stays where it is */
const quietNear = (t, { first, levels }) => {
  const at = Math.round(t * 100) - first;
  /** How loud the 0.06 seconds around a moment are */
  const around = (i) => [-3, -2, -1, 0, 1, 2].reduce((sum, k) => sum + levels[Math.max(0, Math.min(levels.length - 1, i + k))], 0) / 6;
  let best = at;
  for (let i = Math.max(0, at - NEAR); i <= Math.min(levels.length, at + NEAR); i++) if (around(i) < around(best)) best = i;
  return around(best) < around(at) - 6 ? (first + best) / 100 : t;
};

// ---------------------------------------------------------------- the first list

const spokenParts = (file, seconds, pause) => {
  const parts = loudParts(listen(file, 0, seconds)).reduce((list, [from, to]) => {
    const last = list[list.length - 1];
    if (last && from - last.to <= pause) [last.to, last.talks] = [to, last.talks + to - from];
    else list.push({ from, to, talks: to - from });
    return list;
  }, []);
  return parts.map(({ from, to, talks }, i) => ({
    start: round(Math.max(0, i ? (parts[i - 1].to + from) / 2 : 0, from - ROOM[0])),
    end: round(Math.min(seconds, i < parts.length - 1 ? (to + parts[i + 1].from) / 2 : seconds, to + ROOM[1])),
    talks,
  }));
};

/** The size of the timeline: the size of the footage, or half of it, if the free edition of DaVinci Resolve can't export that much */
const sizeFor = ([width, height]) => (width > FREE.width || height > FREE.height ? sizeFor([width / 2, height / 2]) : [width, height].map((n) => Math.round(n / 2) * 2));
/** The speed of the timeline: the speed of the footage, if editing programs know it and the free edition can export it. A webcam with 15 pictures a second gets 30, so each one is shown twice, and a screen recording with 90 gets 30 as well, so every third one is shown */
const speedFor = (rate) => {
  const own = perSecond(rate);
  const fits = (fps) => fps <= FREE.fps && isKnown(fps);
  if (fits(own)) return rate;
  return nearestRate([2, 3, 4, 5].map((n) => (own > FREE.fps ? own / n : own * n)).find(fits) ?? Math.min(own, FREE.fps));
};
/** Does every picture stay on for the same time when footage runs on a timeline with another speed? */
const isEven = (a, b) => {
  const times = Math.max(a / b, b / a);
  return Math.abs(times - Math.round(times)) < 0.0005;
};

const RECORDING = /\.(mov|mp4|m4v|mkv|webm|avi|mts|m2ts|mxf|3gp)$/i;
/** The recordings in a folder, in the order of their names. A file stands for itself */
const recordingsIn = (name) => {
  if (!existsSync(name) || !statSync(name).isDirectory()) return [name];
  const found = readdirSync(name).filter((file) => RECORDING.test(file) && !file.startsWith('.')).sort((a, b) => a.localeCompare(b, 'en', { numeric: true }));
  if (!found.length) throw new Error(`There is no recording in ${shown(name)} yet`);
  return found.map((file) => path.join(name, file));
};

/** Writes the list with every part in a line of its own */
const save = (file, list) => {
  const rows = (value) => (Array.isArray(value) && value.length ? `[\n${value.map((row) => `  ${JSON.stringify(row)}`).join(',\n')}\n ]` : JSON.stringify(value));
  writeFileSync(file, `{\n${Object.entries(list).map(([key, value]) => ` ${JSON.stringify(key)}: ${rows(value)}`).join(',\n')}\n}\n`);
};

/** The numbers of the parts in which a slip can hide. Someone who starts a sentence again says it twice, but a recognizer that hears both in one go writes it once, and both parts look fine. A part with whole sentences can only hide that if it takes longer to say. longer = by how many seconds */
const doubtful = (parts, longer) => {
  const whole = (row) => /[.?!…。？！][^\p{L}\p{M}\p{N}]*$/u.test(row.text ?? '');
  return parts.flatMap((row, i) => (longer[i] < TWICE && whole(row) && (!i || parts[i - 1].asset_id !== row.asset_id || whole(parts[i - 1])) ? [] : [i + 1]));
};

const firstList = (files, pause) => {
  if (existsSync(LIST)) throw new Error(`${LIST} is there already, and it may have been worked on, so it isn't replaced. To start over, delete it. To make the timeline from it: ${RUN} ${LIST}`);
  /** Footage outside this folder gets its full path, so the folder can be moved */
  const listed = (file) => {
    const from = path.relative(process.cwd(), path.resolve(file));
    return (from.startsWith('..') || path.isAbsolute(from) ? path.resolve(file) : from).replaceAll('\\', '/');
  };
  const [assets, parts, longer] = [[], [], []];
  let [main, read] = [null, false];
  for (const file of files) {
    const about = look(file);
    const seconds = about.pictures / perSecond(about.rate);
    const id = assets.some((a) => a.id === nameOf(file)) ? `${nameOf(file)}_${assets.length + 1}` : nameOf(file);
    assets.push({ id, file: listed(file) });
    const spoken = about.sound ? spokenParts(file, seconds, pause) : [];
    if (!spoken.length) {
      console.log(`${shown(file)}: ${seconds.toFixed(1)} s. It has ${about.sound ? 'nothing but silence or noise in it' : 'no sound'}, so it isn't in a_roll. It can go on top of the others, in b_roll`);
      continue;
    }
    main ??= about;
    const transcript = transcriptOf(file);
    read ||= transcript.length > 0;
    const texts = textsOf(spoken.map((p) => [p.start, p.end]), transcript);
    spoken.forEach(({ start, end }, i) => parts.push({ asset_id: id, start, end, ...(texts[i] && { text: texts[i] }) }));
    longer.push(...surplus(spoken.map(({ talks }, i) => ({ talks, text: texts[i] }))));
    const kept = spoken.reduce((total, { start, end }) => total + end - start, 0);
    console.log(`${shown(file)}: ${seconds.toFixed(1)} s, and ${kept.toFixed(1)} s without the pauses, in ${spoken.length} ${spoken.length === 1 ? 'part' : 'parts'}`);
    if (!transcript.length) {
      const json = path.join(path.dirname(file), `${nameOf(file)}.json`);
      const why = !existsSync(json) ? `There is no transcript next to it (${nameOf(file)}.json or ${nameOf(file)}.srt)` : readFileSync(json, 'utf8').trim() ? `There are no words with times in ${nameOf(file)}.json` : `${nameOf(file)}.json is empty`;
      console.log(`  ${why}, so the parts have no text yet, and without text there are no captions${why.endsWith('empty') ? '. If the recording is quiet, have it transcribed again with -t 0.005' : ''}`);
    }
  }
  if (!parts.length) throw new Error(`There is nothing to hear in ${files.length === 1 ? shown(files[0]) : 'these recordings'}, so there is nothing to tell the parts by. Write the parts to keep into ${LIST} yourself`);
  const [width, height] = sizeFor(main.size);
  save(LIST, { project_name: nameOf(files[0]), fps: fpsOf(speedFor(main.rate)), width, height, assets, a_roll: parts, b_roll: [] });
  console.log(`\nSaved ${LIST}`);
  const some = doubtful(parts, longer).length;
  const language = parts.some(({ text }) => /\p{sc=Thai}/u.test(text ?? '')) ? 'th' : 'en';
  if (read && some) console.log(`In ${some} of the ${parts.length} parts, a sentence may be said twice and written only once. This finds out, in 5 to 30 seconds for each (${language} is the language): ${RUN} hear ggml-large-v3-turbo-q5_0.bin ${language}`);
  console.log(`Take out what you don't want to keep, then make the timeline: ${RUN} ${LIST}`);
};

// ---------------------------------------------------------------- what is really said

/** auto-editor, the program that transcribes. If it isn't installed, the one in this folder, which is where the guide puts it on Windows and Linux */
const transcriber = () => {
  const own = installed('auto-editor');
  if (own) return own;
  const here = ['auto-editor.exe', 'auto-editor'].map((f) => path.resolve(f)).find((f) => existsSync(f));
  if (!here) throw new Error('This needs auto-editor, which transcribes on your own computer. How to install it: https://auto-editor.com/installing');
  console.log(`Using the program ${shown(here)} in this folder`);
  return here;
};

/** What there is to hear in every part of the list: { file, text, talks: for how many seconds someone talks, pauses: the moments between }, or { why } if it can't be heard */
const listenTo = (rows, assets) => {
  const recording = (id) => {
    const asset = assets.find((a) => a.id === id);
    if (!asset) return { why: unlisted(id, assets) };
    const { file } = asset;
    if (!existsSync(file)) return { why: `there is no ${file}` };
    try {
      const { sound, pictures, rate } = look(file);
      const seconds = pictures / perSecond(rate);
      return sound ? { file, seconds, levels: listen(file, 0, seconds) } : { why: `${file} has no sound` };
    } catch (error) {
      return { why: error.message };
    }
  };
  const known = new Map();
  return rows.map(({ asset_id, start, end, text }) => {
    const id = asset_id ?? (assets.length === 1 ? assets[0].id : undefined);
    if (!known.has(id)) known.set(id, recording(id));
    const { why, file, seconds, levels } = known.get(id);
    const wrong = why ?? misplaced(start, end, seconds, file);
    if (wrong) return { why: wrong };
    const spoken = loudParts(levels.subarray(Math.round(start * 100), Math.round(end * 100)));
    return { file, text, talks: spoken.reduce((total, [from, to]) => total + to - from, 0), pauses: spoken.slice(1).map(([from], i) => start + (spoken[i][1] + from) / 2) };
  });
};

/** Transcribes parts of the list by themselves, and corrects their text. numbers = only these parts */
const hear = (model, language, numbers) => {
  const usage = `Usage: ${RUN} hear ggml-large-v3-turbo-q5_0.bin th. That's the speech model and the language. Numbers after that mean only these parts`;
  if (!model || !language || /^\d/.test(language) || !numbers.every((n) => /^\d+$/.test(n))) throw new Error(usage);
  if (/\.bin$/i.test(model) && !existsSync(model)) throw new Error(`There is no ${model}. ${usage}`);
  if (!existsSync(LIST)) throw new Error(`There is no ${LIST} yet. Make it first: ${RUN} 01_RAW`);
  const { assets, a_roll, rowName } = readList(LIST);
  if (!a_roll.length) throw correction(LIST, [nothingIn(rowName)]);
  const list = JSON.parse(readFileSync(LIST, 'utf8').replace(/^\uFEFF/, '')); // the way it's written, because it's saved again
  const rows = list[rowName] ?? list.a_roll;
  const beyond = numbers.map(Number).find((n) => n < 1 || n > rows.length);
  if (beyond !== undefined) throw new Error(`There is no part ${beyond}. ${LIST} has ${rows.length}`);
  const program = transcriber();
  const parts = listenTo(a_roll, assets);
  const which = numbers.length ? numbers.map(Number) : doubtful(a_roll, surplus(parts));
  const dir = mkdtempSync(path.join(tmpdir(), 'hear-'));
  let [heard, corrected] = [0, 0];
  try {
    for (const n of which) {
      const [row, part, { start, end }] = [rows[n - 1], parts[n - 1], a_roll[n - 1]];
      if (part.why) {
        console.log(`${n}: can't be heard: ${part.why}`);
        continue;
      }
      const sound = mono(decode(part.file, { from: start, seconds: end - start }));
      const loudest = sound.reduce((most, v) => Math.max(most, Math.abs(v)), 1e-4);
      // Whisper passes over anything shorter than a second, and auto-editor over quiet recordings
      const alone = new Float32Array(Math.max(2 * RATE, sound.length + RATE));
      sound.forEach((v, i) => { alone[RATE / 2 + i] = (v * 0.7) / loudest; });
      const [wav, txt] = ['part.wav', 'part.txt'].map((f) => path.join(dir, f));
      writeFileSync(wav, wavOf([alone]));
      rmSync(txt, { force: true });
      const done = spawnSync(program, ['whisper', wav, model, '-l', language, '-o', txt], { encoding: 'utf8' });
      if (done.error || done.status !== 0) throw new Error(`auto-editor stopped at part ${n}: ${done.error?.message ?? String(done.stderr || done.stdout).trim().split('\n').at(-1)}`);
      heard++;
      const now = withoutNoises([{ word: existsSync(txt) ? readFileSync(txt, 'utf8') : '' }]).map(({ word }) => word).join('').replace(/\s+/g, ' ').trim();
      const before = row.text ?? '';
      const say = [];
      if (!alike(before, now)) {
        say.push(`${JSON.stringify(before)} is really ${JSON.stringify(now)}`);
        if (now) row.text = now;
        else delete row.text;
        part.text = now;
        corrected++;
        save(LIST, list);
      } else if (!now) say.push('has no words in it');
      // The text from the whole recording is usually spelled better, so it stays if both say the same. But a single letter can make "can't" out of "can"
      else if (!same(before, now)) say.push(`stays as it is. By itself it sounds like ${JSON.stringify(now)}`);
      const longer = surplus(parts)[n - 1];
      if (longer >= TWICE) say.push(`It takes ${longer.toFixed(1)} s longer to say than its words need, so something in it may be said twice. To find out, cut it in two ${part.pauses.length ? `at a pause (${part.pauses.map((t) => t.toFixed(2)).join(' or ')} s)` : 'where it begins again'} and hear both parts`);
      console.log(`${n}: ${say.join('. ') || 'is right'}`);
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
  console.log(`\nTranscribed ${heard} of ${rows.length} parts by themselves and corrected ${corrected} in ${LIST}${heard ? '. Now look for sentences that come twice' : ''}`);
};

// ---------------------------------------------------------------- from the list to the timeline

const look = (file) => {
  if (!existsSync(file)) throw new Error(`There is no ${file}`);
  try {
    return probe(file);
  } catch (error) {
    throw new Error(`${shown(file)} ${error.message}`);
  }
};

/** Both ways of writing a list: one recording with segments, or assets with a_roll and b_roll */
const readList = (file) => {
  let list;
  try {
    list = JSON.parse(readFileSync(file, 'utf8').replace(/^\uFEFF/, ''));
  } catch (error) {
    throw new Error(`${shown(file)} isn't complete JSON (${error.message})`);
  }
  if (!list.source_video) return { rowName: 'a_roll', ...list, assets: list.assets ?? [], a_roll: list.a_roll ?? [], b_roll: list.b_roll ?? [] };
  return { rowName: 'segments', ...list, assets: [{ id: 'source', file: list.source_video, duration_sec: list.total_source_duration_sec }, ...(list.assets ?? [])], a_roll: (list.segments ?? list.a_roll ?? []).map((s) => ({ asset_id: 'source', ...s })), b_roll: list.b_roll ?? [] };
};

const anywhere = (file) => path.isAbsolute(file) || path.win32.isAbsolute(file);
const urlOf = (file, folder) => {
  // A list for a Windows computer can be made on another one
  if (path.sep === '/' && /^[A-Za-z]:[\\/]/.test(file)) return `file:///${file.replaceAll('\\', '/').split('/').map((part, i) => (i ? encodeURIComponent(part) : part)).join('/')}`;
  return pathToFileURL(path.resolve(folder, file)).href;
};

const number = (value) => typeof value === 'number' && Number.isFinite(value);
// What can be wrong with a list. Both hear and the timeline say it in the same words
const correction = (file, wrong) => new Error(`${shown(file)} needs a correction, so nothing was written:\n${wrong.map((w) => `  ${w}`).join('\n')}`);
const nothingIn = (rowName) => `${rowName}: is empty or missing. It needs the parts to keep, in order, each with "start" and "end" in seconds`;
const unlisted = (id, assets) => `there is no recording with the id ${JSON.stringify(id ?? '')} in assets. It has ${assets.map((a) => a.id).join(', ') || 'none'}`;
const misplaced = (start, end, seconds, file) => {
  if (!number(start) || !number(end) || start < 0) return '"start" and "end" have to be seconds, such as 12.5';
  if (end <= start) return `"end" (${end}) has to come after "start" (${start})`;
  return end > seconds + 0.1 ? `goes on until ${round(end)} s, but ${file} is only ${seconds.toFixed(1)} s long` : undefined;
};
const between = (a, b) => a.from < b.from + b.length && b.from < a.from + a.length;

const build = (listFile) => {
  const folder = path.dirname(path.resolve(listFile));
  const list = readList(listFile);
  const [wrong, notes] = [[], []];
  const rate = list.fps === undefined ? null : number(list.fps) && Math.abs(perSecond(nearestRate(list.fps)) - list.fps) < 0.05 ? nearestRate(list.fps) : wrong.push(`fps: ${JSON.stringify(list.fps)} isn't a frame rate that editing programs know. Use 24, 25, 29.97, 30, 50, 59.94 or 60`) && null;
  const size = list.width === undefined && list.height === undefined ? null : [list.width, list.height];
  if (size && !size.every((n) => Number.isInteger(n) && n > 0)) wrong.push('width and height: both have to be whole numbers, such as 1080 and 1920');
  if (list.vertical_4k_hack && !(size?.[0] < size?.[1])) wrong.push('vertical_4k_hack: is only for vertical videos, so width has to be 2160 and height 3840');

  const files = new Map();
  const away = [];
  for (const [i, asset] of list.assets.entries()) {
    if (!asset.id || !asset.file) {
      wrong.push(`assets ${i + 1}: needs an "id" and a "file"`);
      continue;
    }
    if (list.assets.findIndex((a) => a.id === asset.id) < i) {
      wrong.push(`assets ${i + 1}: the id ${JSON.stringify(asset.id)} is used twice. Give every recording its own`);
      continue;
    }
    const known = { name: nameOf(asset.file), full: asset.file, url: urlOf(asset.file, folder) };
    const where = path.resolve(folder, asset.file);
    try {
      if (existsSync(where) && (path.sep === '\\' || !path.win32.isAbsolute(asset.file) || path.isAbsolute(asset.file))) files.set(asset.id, { ...known, ...look(where), here: where });
      else if (number(asset.duration_sec)) {
        const own = number(asset.fps) ? nearestRate(asset.fps) : rate ?? [30, 1];
        files.set(asset.id, { ...known, rate: own, pictures: Math.floor(asset.duration_sec * perSecond(own) + 0.01), size: number(asset.width) && number(asset.height) ? [asset.width, asset.height] : size ?? [1080, 1920], sound: asset.has_audio === false ? null : { sides: 2, rate: 48000 }, timecode: asset.timecode });
        away.push(asset.file);
      } else wrong.push(`${asset.id}: there is no ${asset.file}${anywhere(asset.file) ? '' : ` in ${shown(folder) === '.' ? 'this folder' : shown(folder)}`}. If it's on another computer, add its length in seconds as "duration_sec"`);
    } catch (error) {
      wrong.push(`${asset.id}: ${error.message}`);
    }
  }

  /** Whether there is a recording with this name, and otherwise a line that says so */
  const isListed = (id, who) => list.assets.some((a) => a.id === id) || (wrong.push(`${who}: ${unlisted(id, list.assets)}`) && false);
  /** Checks one line of the list. Gives the recording and the part of it, in seconds, or null */
  const part = (row, who, start, end) => {
    const id = row.asset_id ?? (list.assets.length === 1 ? list.assets[0].id : undefined);
    const file = files.get(id);
    if (!isListed(id, who) || !file) return null;
    const seconds = file.pictures / perSecond(file.rate);
    const why = misplaced(start, end, seconds, file.full);
    if (why) wrong.push(`${who}: ${why}`);
    else if (row.zoom !== undefined && !(number(row.zoom) && row.zoom >= 1 && row.zoom <= 10)) wrong.push(`${who}: "zoom" has to be 1 or larger, such as 1.12`);
    else return { file, start, end: Math.min(end, seconds), zoom: row.zoom ?? 1, fit: row.fit === true };
    return null;
  };
  const main = list.a_roll.map((row, i) => ({ ...part(row, `${list.rowName} ${i + 1}`, row.start, row.end), text: row.text }));
  if (!list.a_roll.length) wrong.push(nothingIn(list.rowName));
  const long = list.a_roll.reduce((total, { start, end }) => total + (number(start) && number(end) ? Math.max(0, end - start) : 0), 0);
  const top = list.b_roll.map((row, i) => {
    const no = (why) => wrong.push(`b_roll ${i + 1}: ${why}`) && null;
    const { timeline_start: at, over, over_id, start: from = 0, lane = 1 } = row;
    if ((at === undefined) === (over === undefined)) return no('needs either "over" (the moment in the recording at which it comes in) or "timeline_start" (the moment on the finished timeline), in seconds');
    if (over !== undefined && !number(over)) return no('"over" has to be a moment in the recording, in seconds, such as 12.5');
    if (over !== undefined && over_id === undefined && new Set(main.map((m) => m.file).filter(Boolean)).size > 1) return no('needs "over_id" as well, the id of the recording that "over" counts in, because a_roll has more than one');
    if (over_id !== undefined && !isListed(over_id, `b_roll ${i + 1}`)) return null;
    /** The part of a_roll it goes with */
    const under = over !== undefined && main.find((m) => m.file && (over_id === undefined || m.file === files.get(over_id)) && over >= m.start && over < m.end);
    if (over !== undefined && !under && main.some((m) => !m.file)) return null; // it may go with the part that has a mistake
    if (over !== undefined && !under) return no(`goes over ${over} s of ${over_id ?? 'the recording'}, but that isn't in ${list.rowName}, so it was cut out. Give it another moment, or take it out`);
    if (!under && (!number(at) || at < 0)) return no('"timeline_start" has to be seconds on the finished timeline, such as 4.5');
    if (!under && at >= long) return no(`starts at ${at} s, but the timeline is only ${long.toFixed(1)} s long`);
    if (!Number.isInteger(lane) || lane < 1) return no('"lane" has to be 1 (track V2), 2 (track V3) or higher');
    if (row.duration === undefined ? !number(row.end) : !number(row.duration)) return no('"duration" has to be seconds, such as 3');
    const found = part(row, `b_roll ${i + 1}`, from, row.duration === undefined ? row.end : from + row.duration);
    return found && { ...found, at, under, over, lane, mute: row.mute ?? true };
  });

  if (wrong.length) throw correction(listFile, wrong);

  const sounds = new Map([...new Set(main.map((m) => m.file))].map((file) => [file, soundOf(file, main.filter((m) => m.file === file))]));
  for (const m of main) if (sounds.get(m.file)) [m.start, m.end] = [m.start, m.end].map((t) => quietNear(t, sounds.get(m.file)));

  // The timeline runs as fast as the footage. "fps": 30 usually means the 29.97 of a camera
  const own = main[0].file.rate;
  let speed = rate ?? speedFor(own);
  if (rate && perSecond(own) !== perSecond(rate)) {
    if (Math.round(perSecond(own)) === Math.round(perSecond(rate)) && main.every((m) => perSecond(m.file.rate) === perSecond(own))) {
      speed = own;
      notes.push(`The list says ${fpsOf(rate)} frames a second and the footage has ${fpsOf(own)}, so the timeline has ${fpsOf(own)} as well`);
    } else {
      const better = speedFor(own);
      if (!isEven(perSecond(own), perSecond(rate))) notes.push(`${main[0].file.name} has ${fpsOf(own)} frames a second and the timeline ${fpsOf(rate)}, so movement may stutter${isEven(perSecond(own), perSecond(better)) ? `. With "fps": ${fpsOf(better)} it won't` : ''}`);
    }
  }
  const fps = perSecond(speed);
  const upright = size ?? sizeFor(main[0].file.size);
  const lying = Boolean(list.vertical_4k_hack);
  const frame = lying ? [upright[1], upright[0]] : upright;
  /** A recording of another shape fills the screen, so some of it is cut off, unless the list says "fit". The program has made every clip fit the screen before that, so the size starts from there */
  const placed = ({ file: { size: [w, h] }, zoom, fit }) => {
    const wanted = (fit ? Math.min : Math.max)(upright[0] / w, upright[1] / h) * zoom;
    const scale = wanted / Math.min(frame[0] / w, frame[1] / h);
    return { ...(Math.abs(scale - 1) > 0.005 && { scale }), ...(lying && { turn: -90 }) };
  };
  for (const { full, size: [w, h] } of new Set([...main, ...top].filter((m) => !m.fit).map((m) => m.file))) {
    const wider = w / h / (upright[0] / upright[1]);
    if (Math.max(wider, 1 / wider) > 1.03) notes.push(`${full} is ${w} x ${h}, so ${wider > 1 ? 'its sides are' : 'its top and bottom are'} cut off to fill the screen. To see all of it, with bars, add "fit": true to its parts`);
  }

  // Every cut is rounded from the start of the timeline, so the roundings don't add up over many parts
  let [seconds, frames] = [0, 0];
  const clips = [];
  const clipOf = (m, at, length) => {
    const need = Math.ceil((length / fps) * perSecond(m.file.rate) - 0.01);
    return { file: m.file, at, length, from: Math.max(0, Math.min(Math.round(m.start * perSecond(m.file.rate)), m.file.pictures - need)), ...placed(m) };
  };
  for (const m of main) {
    m.at = seconds;
    seconds += m.end - m.start;
    const length = Math.max(1, Math.round(seconds * fps) - frames);
    clips.push({ ...clipOf(m, frames, length), text: m.text, start: m.start, end: m.end });
    frames += length;
  }
  for (const [i, b] of top.entries()) {
    // Its end is rounded on its own, so that a clip which begins right there follows without a gap
    const pictures = (t) => Math.round(+(t * fps).toFixed(6));
    const when = b.under ? b.under.at + Math.max(0, b.over - b.under.start) : b.at;
    const at = Math.min(pictures(when), frames - 1);
    const length = Math.max(1, pictures(when + b.end - b.start) - at);
    if (at + length > frames + 1) notes.push(`b_roll ${i + 1} goes on after the end of the timeline, so it ends there`);
    const clip = { ...clipOf(b, at, Math.min(length, frames - at)), lane: b.lane, mute: b.mute };
    const other = clips.findIndex((c) => c.lane === clip.lane && between({ from: c.at, length: c.length }, { from: clip.at, length: clip.length }));
    if (other >= 0) wrong.push(`b_roll ${i + 1}: is on the same track as b_roll ${other - main.length + 1} at the same time. Give one of them "lane": ${clip.lane + 1}`);
    clips.push(clip);
  }
  if (wrong.length) throw correction(listFile, wrong);

  const spoken = clips.map((c) => ({ ...c, words: c.lane ? [] : splitWords(String(c.text ?? '')) })).filter((c) => c.words.length);
  const timesIn = new Map([...sounds].map(([file, sound]) => [file, timesOf(file, sound ?? undefined)]));
  const captions = spoken.flatMap((c) => captionsOf(timesIn.get(c.file)(c), upright[0] < upright[1] ? 28 : 42)
    .map(({ from, to, text }) => ({ from: c.at / fps + from, to: Math.min((c.at + c.length) / fps, c.at / fps + to), text })));

  const name = String(list.project_name ?? nameOf(main[0].file.full));
  const [timeline, srt] = ['rough_cut.fcpxml', 'captions.srt'].map((f) => path.join(folder, f));
  writeFileSync(timeline, fcpxml({ name, rate: speed, size: frame, clips }));
  if (captions.length) writeFileSync(srt, writeSrt(captions));
  else if (existsSync(srt)) notes.push(`${shown(srt)} is from an earlier cut and doesn't fit this timeline, because the list has no text now. Don't import it`);

  const hdr = [...new Set([...main, ...top].map((m) => m.file))].filter((f) => f.hdr).map((f) => f.full);
  if (hdr.length) notes.push(`${hdr.join(', ')}: filmed in HDR, as many phones do. In a normal project the colors look wrong, so open Project Settings > Color Management in DaVinci Resolve and set the color science to DaVinci YRGB Color Managed`);
  if (away.length) notes.push(`Not on this computer, so nobody has checked their length: ${away.join(', ')}. The timeline looks for them exactly there, and otherwise the program asks for the folder`);
  if (frame[0] > FREE.width || frame[1] > FREE.height) notes.push(`The free edition of DaVinci Resolve exports up to ${FREE.width} x ${FREE.height}, so it can't export ${frame.join(' x ')}. ${upright[0] < upright[1] ? 'Use 1080 x 1920, or add "vertical_4k_hack": true to the list for vertical 4K' : `Use ${FREE.width} x ${FREE.height}`}`);
  if (fps > FREE.fps) notes.push(`The free edition of DaVinci Resolve exports up to ${FREE.fps} frames a second. Set "fps" to ${fpsOf(speedFor(speed))}`);
  if (lying) notes.push(`The picture lies on its side in the program. Export it like that, then turn it: ${RUN} upright export.mp4. Leave ${path.basename(srt)} for after that, because captions would stand across the picture`);
  const before = [...new Set(main.map((m) => m.file))].reduce((total, f) => total + f.pictures / perSecond(f.rate), 0);
  console.log(`${name}: ${main.length} ${main.length === 1 ? 'part' : 'parts'}${top.length ? ` and ${top.length} on top` : ''}, ${before.toFixed(1)} s of footage became ${(frames / fps).toFixed(1)} s
${shown(timeline)}  the timeline, ${frame.join(' x ')} at ${fpsOf(speed)} frames a second${captions.length ? `\n${shown(srt)}  ${captions.length} captions` : ''}`);
  for (const note of notes) console.log(`  ${note}`);
  console.log(`\nIn DaVinci Resolve, make a new project and choose File > Import Timeline before you add anything else. Pick ${path.basename(timeline)}`);
};

/** Finds out when every word of a part of a recording is said, counted from the start of the part. The sound itself shows where someone talks, and the times of a speech recognizer help */
const timesOf = (file, { first, levels } = { first: 0, levels: new Float64Array(0) }) => {
  const all = file.here ? heardIn(file.here) : [];
  return ({ start, end, words }) => {
    const sound = loudParts(levels.subarray(Math.round(start * 100) - first, Math.round(end * 100) - first));
    const heard = all.filter((w) => w.to > start && w.from < end).map(({ word, from, to }) => ({ word, from: from - start, to: to - start }));
    const known = heard.length ? matchHeard(words, heard) : null;
    const said = timeWords(words, sound.length ? sound : [[0, end - start]], known ?? []);
    const times = (known && placeHeard(words, said, known)) ?? said;
    return words.map((w, i) => ({ ...w, from: times[i][0], to: times[i][1] }));
  };
};

// ---------------------------------------------------------------- vertical 4K

const standUp = (file, flip) => {
  look(file);
  const target = path.join(path.dirname(file), `${nameOf(file)}_upright.mp4`);
  const done = ffmpeg('ffmpeg', ['-v', 'error', '-y', '-i', file, '-map', '0:v:0', '-map', '0:a:0?', '-vf', `transpose=${flip ? 1 : 2}`, '-c:v', 'libx264', '-preset', 'medium', '-crf', '16', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '320k', '-movflags', '+faststart', target]);
  if (done.status !== 0) throw new Error(`${shown(file)} can't be turned (${String(done.stderr).trim().split('\n').at(-1)})`);
  console.log(`Saved ${shown(target)}. If it's upside down: ${RUN} upright "${shown(file)}" flip`);
};

const go = ([first, second, ...more]) => {
  if (first === 'upright') {
    if (!second || more.length > 1 || (more[0] && more[0] !== 'flip')) throw new Error(`Usage: ${RUN} upright export.mp4`);
    return standUp(second, more[0] === 'flip');
  }
  if (first === 'hear') return hear(second, more[0], more.slice(1));
  if (first && !/\.json$/i.test(first)) {
    const names = [first, second, ...more].filter(Boolean);
    const pause = names.length > 1 && Number(names.at(-1)) >= 0 ? Number(names.pop()) : PAUSE;
    return firstList(names.flatMap(recordingsIn), pause);
  }
  const list = first ?? LIST;
  if (!existsSync(list)) throw new Error(`There is no ${list} yet. Put your recordings into a folder named 01_RAW, and this makes a first one: ${RUN} 01_RAW`);
  return build(list);
};

if (isMain(import.meta.url)) {
  try {
    go(process.argv.slice(2));
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
