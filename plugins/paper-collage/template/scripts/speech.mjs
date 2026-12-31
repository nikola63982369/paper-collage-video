// Finds out when each word of a script is said in a recording. No speech model and no internet needed:
// the sound shows where someone talks and where they pause, and the script gives the words. Works in every language
import { RATE, loudnessOf } from './loudness.mjs';

const segmenter = new Intl.Segmenter('th', { granularity: 'word' }); // finds the words of Thai, which is written without spaces, and of other languages too

/** About how long a word takes to say: its letters, without the ones that are silent. A digit is said as a whole word, and ๆ says the word again */
const weightOf = (word) => {
  const letters = word.replace(/.\u0e4c/g, '').replace(/\d/g, '000').replace(/[\u0e46-\u0e4e]|[^\p{L}\p{M}\p{N}]/gu, '');
  return Math.max(1, letters.length) * (word.includes('ๆ') ? 2 : 1);
};

/** The words of one line, each with the space in front of it, so that put together they are the line again. start = how likely a pause is before the word: 2 = the line begins here, 1 = after a space or a comma, 0 = in the middle of a phrase */
export const splitWords = (line) => {
  const words = [];
  let before = ''; // a space or an opening quote that belongs to the next word
  for (const { segment, isWordLike } of segmenter.segment(line.trim().replace(/\s+/g, ' '))) {
    const last = words[words.length - 1];
    if (segment === ' ') before += ' ';
    // ๆ, and pieces of a Thai word that can't stand alone
    else if (last && /^(?:[\u0e30-\u0e3a\u0e45-\u0e4e]|..?\u0e4c$)/.test(segment)) [last.text, before] = [last.text + before + segment, ''];
    else if (isWordLike) {
      words.push({ text: before + segment, start: !last ? 2 : before || /[^\p{L}\p{M}\p{N}]$/u.test(last.text) ? 1 : 0 });
      before = '';
    } else if (last && !before) last.text += segment;
    else before += segment;
  }
  if (words.length) words[words.length - 1].text += before.trimEnd();
  return words.map((w) => ({ ...w, weight: weightOf(w.text) }));
};

/** How loud every hundredth of a second is, in dB */
export const levelsOf = (sound) => {
  const step = RATE / 100;
  return Float64Array.from({ length: Math.floor(sound.length / step) }, (_, s) => {
    let sum = 0;
    for (let i = s * step; i < (s + 1) * step; i++) sum += sound[i] ** 2;
    return 10 * Math.log10(sum / step + 1e-12);
  });
};

/** The stretches in which someone talks, as [from, to] in seconds. How quiet a pause has to be depends on the recording, so the soft hiss of a phone's microphone doesn't count as speech */
export const audibleParts = (sound) => loudParts(levelsOf(sound));
/** The same from the levels, for a recording that is too long to be held as a whole */
export const loudParts = (level) => {
  const sorted = Float64Array.from(level).sort();
  const at = (share) => sorted[Math.floor(share * (sorted.length - 1))];
  const [hiss, voice] = [at(0.1), at(0.95)];
  if (!(voice > -70) || voice - hiss < 5) return []; // silence, or an even noise. Speech goes up and down
  const quiet = Math.max(voice - 32, Math.min(hiss + 8, voice - 12));
  const parts = [];
  for (let s = 0; s < level.length; s++) {
    if (level[s] <= quiet) continue;
    const last = parts[parts.length - 1];
    if (last && s - last[1] < 12) last[1] = s + 1; // shorter than 0.12 s: a closed mouth inside a word, not a pause
    else parts.push([s, s + 1]);
  }
  // Clicks: too short for a word, and far from any
  const far = (a, b) => !a || !b || b[0] - a[1] > 25;
  return parts.filter((p, i) => p[1] - p[0] >= 12 || !(far(parts[i - 1], p) && far(p, parts[i + 1]))).map(([a, b]) => [a / 100, b / 100]);
};

const VARIES = 0.05; // seconds: how unevenly people talk (from 0.02 to 0.15 it made no difference to two Thai voices)
/**
 * Gives every word its time: [from, to] in seconds. Finds the words that the pauses of the recording fall between, by looking for the most even way of talking.
 * Between two pauses, each word gets time by its number of letters. heard = the times that a speech recognizer has for some of the words. They help to find the right pauses.
 * null = there are fewer pauses than lines
 */
export const timeWords = (words, audible, heard = []) => {
  // Someone who talks fast leaves no pause between two lines. Then the line can begin where the recognizer says it does
  const parts = words.reduce((list, { start }, b) => {
    const [before, after] = [heard[b - 1]?.[1], heard[b]?.[0]];
    const at = before === undefined || after === undefined ? before ?? after : (before + after) / 2;
    return start === 2 && b ? list.flatMap(([from, to]) => (at > from + 0.1 && at < to - 0.1 ? [[from, at], [at, to]] : [[from, to]])) : list;
  }, audible);
  const [n, k] = [words.length, parts.length];
  if (words.filter((w) => w.start === 2).length > k) return null;
  const said = [0]; // how long someone has talked before each part
  for (const [from, to] of parts) said.push(said[said.length - 1] + to - from);
  const weight = [0];
  for (const w of words) weight.push(weight[weight.length - 1] + w.weight);
  const perLetter = said[k] / weight[n];
  const pause = (j) => parts[j][0] - parts[j - 1][1];
  /** How badly the pause before part j fits the moment at which the recognizer hears word b begin. That's often a few tenths of a second off and sometimes seconds, so it can't outweigh everything else (with 2 as the most, made-up recordings were cut right more often than with 1.5, 3, 4 or 6, or without a recognizer) */
  const around = Array.from({ length: n + 1 }, (_, b) => [heard.slice(0, b).findLast(Boolean)?.[1] ?? -Infinity, heard.slice(b).find(Boolean)?.[0] ?? Infinity].sort((x, y) => x - y));
  const misfit = (j, b) => Math.min(2, (Math.max(0, parts[j - 1][1] - around[b][1], around[b][0] - parts[j][0]) / 0.2) ** 2 / 2);
  /** Looks no further than this many seconds from where a word should be if everyone always talked at the same speed, and at no more than this many pauses that no word starts after */
  const search = (far, most) => {
    // best[j][b] = the cheapest way of having the pause before part j fall before word b
    const best = Array.from({ length: k + 1 }, () => new Float64Array(n + 1).fill(Infinity));
    const back = Array.from({ length: k + 1 }, () => new Array(n + 1).fill(null));
    best[0][0] = 0;
    for (let j = 1; j <= k; j++)
      for (let b = 1; b <= n; b++) {
        if ((j === k) !== (b === n) || (j < k && Math.abs(weight[b] * perLetter - said[j]) > far)) continue;
        // A pause in the middle of a phrase is unlikely, and the pause between two lines is long
        const here = b === n ? 0 : misfit(j, b) + (words[b].start === 2 ? -1.5 * Math.log(Math.max(0.05, pause(j)) / 0.3) : words[b].start === 1 ? 0 : 2.5);
        let passed = 0;
        for (let i = j - 1; i >= 0 && j - i <= most; i--) {
          if (i < j - 1 && pause(i + 1)) passed += 2 + 8 * pause(i + 1); // a pause that no word starts after
          for (let a = b - 1; a >= 0; a--) {
            const expected = (weight[b] - weight[a]) * perLetter;
            if (expected > said[j] - said[i] + far) break;
            const cost = best[i][a] + here + passed + (said[j] - said[i] - expected) ** 2 / (2 * VARIES * expected);
            if (cost < best[j][b]) [best[j][b], back[j][b]] = [cost, [i, a]];
            if (words[a].start === 2) break; // every line begins after a pause
          }
        }
      }
    return Number.isFinite(best[k][n]) ? back : null;
  };
  // Trying every word for every pause takes hours for a talk of ten minutes, so in a long recording only the ones nearby are tried first
  const near = 15 + said[k] / 20;
  const back = (said[k] > 60 && (search(near, 30) ?? search(4 * near, 120))) || search(Infinity, Infinity);
  if (!back) return null;
  /** The moment in the recording at which someone has talked for this long */
  const momentOf = (time, first, last) => {
    let j = first;
    while (j < last && time > said[j + 1] + 1e-9) j++;
    return parts[j][0] + time - said[j];
  };
  const times = new Array(n);
  for (let [j, b] = [k, n]; j > 0;) {
    const [i, a] = back[j][b];
    const speed = (said[j] - said[i]) / (weight[b] - weight[a]);
    const until = (w) => momentOf(said[i] + (weight[w] - weight[a]) * speed, i, j - 1);
    for (let w = a; w < b; w++) times[w] = [w === a ? parts[i][0] : times[w - 1][1], until(w + 1)];
    [j, b] = [i, a];
  }
  return times;
};

/** The words that someone else has timed already, as [{ word, from, to }]: Remotion's captions, the JSON of Whisper, or a voice service that times every letter. Words without a time are left out, because some recognizers skip the ones they aren't sure of. whole = all of the text is needed: then a line whose words have no times counts as one long word, and a single word without a time comes right after the one before it and takes no time */
export const heardWords = (json, whole = false) => {
  const letters = json?.alignment;
  const ofLine = ({ words = [], text, start, end }) => (!whole ? words : words.length ? words.map((w, i) => (i || w.start !== undefined ? w : { ...w, start, end: start })) : [{ word: text, start, end }]);
  const list = Array.isArray(json) ? json : json?.words?.length ? json.words : (json?.segments ?? []).flatMap(ofLine);
  const all = letters
    ? letters.characters.map((word, i) => ({ word, from: letters.character_start_times_seconds[i], to: letters.character_end_times_seconds[i] }))
    : list.map((w) => ('startMs' in w ? { word: w.text, from: w.startMs / 1000, to: w.endMs / 1000 } : { word: w.word ?? w.text, from: w.start, to: w.end }));
  const timed = ({ from, to }) => Number.isFinite(from) && Number.isFinite(to);
  if (whole) all.forEach((w, i) => { if (!timed(w)) w.from = w.to = all[i - 1]?.to ?? all.find(timed)?.from; });
  return all.filter((w) => w.word && timed(w));
};

/** The same from the text of such a file. auto-editor writes one word a line and counts in thousandths of a second, and in Thai it writes one phrase a line */
export const readHeard = (text, whole = false) => {
  const lines = text.replace(/^\uFEFF/, '').trim().split(/\r?\n/);
  if (!/^\{\s*"start":\s*\d+,\s*"end":\s*\d+,\s*"text":/.test(lines[0])) return heardWords(JSON.parse(lines.join('\n')), whole);
  return heardWords(lines.map((line) => JSON.parse(line)).map((cue) => ({ text: ` ${cue.text}`, startMs: cue.start, endMs: cue.end })));
};

const NOISE = /\([^()]{0,60}\)|\[[^[\]]{0,60}\]|(?<!\S)\*\p{L}[^*]{0,60}\*(?!\S)|[♪♫]/gu;
/** Leaves out what a recognizer writes about noises, such as [music], (laughs) or ♪, because nobody says that */
export const withoutNoises = (heard) => {
  const said = heard.map(({ word }) => word).join('').replace(NOISE, (noise) => '\0'.repeat(noise.length));
  let at = 0;
  return heard.map((cue) => ({ ...cue, word: said.slice(at, (at += cue.word.length)).replaceAll('\0', '') })).filter(({ word }, i) => word.trim() || !heard[i].word.trim());
};

/** Is this a whole phrase, and not a word? Then its time doesn't say when each of its words comes */
export const isPhrase = ({ word, from, to }) => to - from > 1 && splitWords(word).length > 1;

const DIGITS = ['ศูนย์', 'หนึ่ง', 'สอง', 'สาม', 'สี่', 'ห้า', 'หก', 'เจ็ด', 'แปด', 'เก้า']; // a Thai recognizer writes the word or the digit
const lettersOf = (text) => [...text.toLowerCase().normalize('NFC').replace(/\d/g, (d) => DIGITS[d]).replace(/[^\p{L}\p{M}\p{N}]/gu, '')];

/** Are two transcripts the same, letter by letter? */
export const same = (a, b) => lettersOf(a).join('') === lettersOf(b).join('');

/** How many seconds longer someone talks in each part than its words need, at the speed at which this person talks in all of them. When a sentence is begun twice, a recognizer often writes it once, and then this is about as long as the first try took. parts = [{ file, text, talks: for how many seconds someone talks }] */
export const surplus = (parts) => {
  const letters = parts.map(({ text }) => splitWords(text ?? '').reduce((sum, w) => sum + w.weight, 0));
  return parts.map(({ file, talks }, i) => {
    if (!letters[i]) return 0;
    const [time, all] = parts.reduce(([a, b], p, k) => (p.file === file && letters[k] ? [a + p.talks, b + letters[k]] : [a, b]), [0, 0]);
    // Nobody needs more than a tenth of a second for each letter all the time. Nobody talks quite evenly either, so a tenth more is fine
    return talks - 1.1 * Math.min(0.1, time / all) * letters[i];
  });
};

/** Do two transcripts say the same, apart from the spelling? A third of the letters may differ, but if one of them is longer, it has words that the other one doesn't have */
export const alike = (a, b) => {
  const [x, y] = [a, b].map((text) => lettersOf(text).filter((letter) => !/\p{M}/u.test(letter)));
  // How many letters have to be changed, added or taken out to get from one to the other
  let last = Array.from({ length: y.length + 1 }, (_, j) => j);
  for (const letter of x) {
    const row = [last[0] + 1];
    y.forEach((other, j) => row.push(Math.min(last[j] + (letter === other ? 0 : 1), last[j + 1] + 1, row[j] + 1)));
    last = row;
  }
  return Math.abs(x.length - y.length) < 3 && last[y.length] <= Math.max(x.length, y.length) / 3;
};

/** Finds the words of the script among the words that were heard, by comparing them letter by letter. Gives [from, to] for each of them, or null for a word that wasn't heard, or only as a part of a phrase. null for all of them = the recording says something else */
export const matchHeard = (words, heard) => {
  const script = words.flatMap((w, k) => lettersOf(w.text).map((letter) => ({ letter, k })));
  const sound = heard.flatMap(({ word, from, to }) => {
    const letters = lettersOf(word);
    if (isPhrase({ word, from, to })) return letters.map((letter) => ({ letter }));
    return letters.map((letter, i) => ({ letter, from: from + ((to - from) * i) / letters.length, to: from + ((to - from) * (i + 1)) / letters.length }));
  });
  const cost = Array.from({ length: script.length + 1 }, (_, i) => new Float64Array(sound.length + 1).fill(i));
  for (let j = 0; j <= sound.length; j++) cost[0][j] = j;
  const step = (i, j) => cost[i - 1][j - 1] + (script[i - 1].letter === sound[j - 1].letter ? 0 : 1.5);
  for (let i = 1; i <= script.length; i++) for (let j = 1; j <= sound.length; j++) cost[i][j] = Math.min(step(i, j), cost[i - 1][j] + 1, cost[i][j - 1] + 1);
  const times = words.map(() => null);
  const found = words.map(() => 0); // how many letters of each word were heard
  for (let [i, j] = [script.length, sound.length]; i && j;) {
    if (cost[i][j] === step(i, j)) {
      const { k } = script[i - 1];
      if (script[i - 1].letter === sound[j - 1].letter) {
        found[k]++;
        if ('from' in sound[j - 1]) times[k] = [sound[j - 1].from, times[k]?.[1] ?? sound[j - 1].to];
      }
      [i, j] = [i - 1, j - 1];
    } else if (cost[i][j] === cost[i][j - 1] + 1) j--;
    else i--;
  }
  if (found.reduce((sum, letters) => sum + letters, 0) < script.length / 2) return null;
  return times.map((time, k) => (found[k] * 2 >= lettersOf(words[k].text).length ? time : null));
};

/** Puts the times of the words that were heard into their lines. said = what timeWords found out about the same words. null = most of them are heard outside their lines, so the times belong to another recording */
export const placeHeard = (words, said, heard) => {
  const times = [...said];
  let inside = 0;
  for (let first = 0, next; first < words.length; first = next) {
    next = first + 1;
    while (next < words.length && words[next].start !== 2) next++;
    const [from, to] = [said[first][0], said[next - 1][1]];
    const known = heard.slice(first, next).map((time) => {
      const middle = time && (time[0] + time[1]) / 2;
      return time && middle > from - 0.3 && middle < to + 0.3 ? time.map((t) => Math.max(from, Math.min(t, to))) : null;
    });
    inside += known.filter(Boolean).length;
    if (!known.some(Boolean)) continue;
    for (let a = first; a < next; a++) {
      if (known[a - first]) times[a] = known[a - first];
      else {
        // Words that weren't heard stay where they are, or share the room between their neighbors if they are heard somewhere else
        let b = a + 1;
        while (b < next && !known[b - first]) b++;
        const room = [a > first ? times[a - 1][1] : from, b < next ? known[b - first][0] : to];
        const [start, end] = [said[a][0], said[b - 1][1]];
        let [low, high] = [Math.max(start, room[0]), Math.min(end, room[1])];
        if (high - low < (end - start) / 2) [low, high] = [room[0], Math.max(...room)];
        for (; a < b; a++) times[a] = said[a].map((t) => low + ((t - start) * (high - low)) / (end - start));
        a--;
      }
    }
  }
  return inside < 0.6 * heard.filter(Boolean).length ? null : times;
};

/** Turns the level down for the moments that would go over the ceiling. It starts up to 4 ms ahead of them, so nothing crackles, and is back up after about 80 ms */
const holdDown = (sound, ceiling) => {
  const gain = new Float32Array(sound.length);
  let now = 1;
  for (let i = 0; i < sound.length; i++) gain[i] = now = Math.min(now + (1 - now) * 0.0008, ceiling / Math.max(ceiling, Math.abs(sound[i])));
  for (let i = sound.length - 2; i >= 0; i--) gain[i] = Math.min(gain[i], gain[i + 1] + 1 / 192);
  return sound.map((v, i) => v * gain[i]);
};

/** Brings a voice to -16 LUFS, the usual level for clips on phones, and keeps its peaks at -1.5 dB or lower */
export const evenOut = (sound, { lufs = -16, peakDb = -1.5 } = {}) => {
  // A single short word is too short to be measured, so it is measured with some silence after it
  const measure = (x) => loudnessOf([x.length < RATE / 2 ? Float32Array.from({ length: RATE / 2 }, (_, i) => x[i] ?? 0) : x]);
  let [out, gain, ceiling] = [sound, 1, 10 ** (peakDb / 20)];
  // Holding down the peaks makes it a little quieter, and a peak can lie between two samples, so it takes a few rounds
  for (let round = 0; round < 6; round++) {
    const now = measure(out);
    const [off, over] = [lufs - now.lufs, now.peakDb - peakDb];
    if (!Number.isFinite(off) || (Math.abs(off) < 0.1 && over <= 0)) break;
    gain *= 10 ** (off / 20);
    if (over > 0 && round) ceiling *= 10 ** (-(over + 0.1) / 20);
    out = holdDown(sound.map((v) => v * gain), ceiling);
  }
  const over = measure(out).peakDb - peakDb;
  return over > 0 ? out.map((v) => v * 10 ** (-over / 20)) : out;
};
