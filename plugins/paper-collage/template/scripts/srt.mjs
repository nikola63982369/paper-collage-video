// Captions as an .srt file, which video editing programs, YouTube and Facebook read
const clock = (seconds) => {
  const ms = Math.round(seconds * 1000);
  const two = (n) => String(Math.floor(n)).padStart(2, '0');
  return `${two(ms / 3600000)}:${two((ms / 60000) % 60)}:${two((ms / 1000) % 60)},${String(ms % 1000).padStart(3, '0')}`;
};

/** captions = [{ from, to, text }] in seconds, one after another. A first caption within half a second comes at once, so the captions also fit if the file is dragged to the start of a timeline */
export const writeSrt = (captions) => captions.map(({ from, to, text }, i) =>
  `${i + 1}\n${clock(!i && from < 0.5 ? 0 : from)} --> ${clock(Math.min(to, captions[i + 1]?.from ?? to))}\n${text}\n`).join('\n');

const LINE = /((?:\d+:)?\d+:\d+[,.]\d+)\s*-->\s*((?:\d+:)?\d+:\d+[,.]\d+)/;
export const readSrt = (file) => {
  const secondsOf = (time) => time.replace(',', '.').split(':').reduce((sum, part) => sum * 60 + Number(part), 0);
  return file.replace(/^\uFEFF/, '').replace(/\r/g, '').split(/\n[ \t]*\n/).flatMap((block) => {
    const lines = block.trim().split('\n');
    const at = lines.findIndex((l) => LINE.test(l));
    if (at < 0) return [];
    const [, from, to] = lines[at].match(LINE);
    const text = lines.slice(at + 1).join(' ').replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim();
    return text ? [{ from: secondsOf(from), to: secondsOf(to), text }] : [];
  });
};

/** How many letters wide a text is. Thai vowels and tone marks above or below a letter take no room */
const widthOf = (text) => text.replace(/\p{M}/gu, '').length;

/**
 * Turns the words of a line into captions that can be read at a glance. words = [{ text, start, from, to }] from splitWords, with times
 * They change where someone pauses or after a phrase, and a word is never cut in two, not even in Thai, which has no spaces between words
 */
export const captionsOf = (words, most) => {
  const n = words.length;
  const best = [0]; // best[b] = the cheapest way of putting the first b words into captions
  const back = [0];
  for (let b = 1; b <= n; b++) {
    best[b] = Infinity;
    for (let a = b - 1; a >= 0; a--) {
      const width = widthOf(words.slice(a, b).map((w) => w.text).join('').trim());
      if (width > most && a < b - 1) break;
      if (a < b - 1 && words[a + 1].from - words[a].to > 0.7) break; // a long pause
      const [from, to] = [words[a].from, words[b]?.from ?? words[b - 1].to];
      const cost = best[a] + 0.3 + (1 - Math.min(1, width / most)) ** 2 + (b < n && !words[b].start ? 1 : 0) + (to - from < 0.8 ? 2 : 0);
      if (cost < best[b]) [best[b], back[b]] = [cost, a];
    }
  }
  const captions = [];
  for (let b = n; b > 0; b = back[b]) {
    const next = captions[0]?.from ?? Infinity;
    const [from, said] = [words[back[b]].from, words[b - 1].to];
    // Stays a moment longer than the voice, so the last word can be read
    captions.unshift({ from, to: Math.min(next, Math.max(said + 0.4, from + 0.8)), text: words.slice(back[b], b).map((w) => w.text).join('').trim() });
  }
  return captions;
};
