import { THEME } from '../config/theme';
import type { SceneConfig } from '../types';
import { STRIP_PAD, emOf, labelSizeOf } from './heroSize';
import type { Voice } from './voice';

type Word = Voice['words'][number];
/** One line of captions. from and to = when it is on the screen, in seconds from the start of the voice */
export interface CaptionPage {
  words: Word[];
  from: number;
  to: number;
}

const SIZE = 64;
/** Size of the captions, and the widest line (px on a 1080 screen) that stays clear of the app's buttons */
export const CAPTION = { size: SIZE, widest: 2 * (540 - THEME.safe.right) - SIZE * STRIP_PAD };

const EARLY = 0.1; // seconds a line comes in before its first word, when there is a pause to do it in
const HOLD = 0.45; // seconds a line stays after its last word
const LONG_PAUSE = 0.8; // no line goes on over a pause this long

export const textOf = (words: Word[]): string => words.map((w) => w.text).join('').trim();
export const widthOf = (words: Word[]): number => emOf(textOf(words)) * CAPTION.size;

/** How bad it would be to start a new line before this word. A space is a good place, the middle of a phrase isn't, and a number stays with what it counts */
const breakCost = (before: Word, word: Word): number => {
  const pause = word.from - before.to;
  return (/^\s/.test(word.text) ? 0 : 2) + (/\d\W*$/.test(before.text) ? 3 : 0) + (/^\W*\d/.test(word.text) ? 0.7 : 0)
    - (/[.!?…]["”’)]*$/.test(before.text) ? 0.6 : 0) - Math.min(0.6, Math.max(0, pause) * 1.5);
};

/** Cuts a voice into lines that fit, as even as possible */
export const pagesOf = ({ words }: Voice): CaptionPage[] => {
  const n = words.length;
  const best = [0, ...new Array<number>(n).fill(Infinity)];
  const back = new Array<number>(n + 1).fill(0);
  for (let end = 1; end <= n; end++)
    for (let start = end - 1; start >= 0; start--) {
      const width = widthOf(words.slice(start, end));
      if (width > CAPTION.widest && start < end - 1) break;
      const seconds = words[end - 1].to - words[start].from;
      const cost = best[start] + 0.5 + 1.2 * Math.max(0, 1 - width / CAPTION.widest) ** 2 + (seconds < 0.7 ? 0.8 : 0)
        + (end < n ? breakCost(words[end - 1], words[end]) : 0);
      if (cost < best[end]) [best[end], back[end]] = [cost, start];
      if (start > 0 && words[start].from - words[start - 1].to > LONG_PAUSE) break;
    }
  const cuts: number[] = [];
  for (let end = n; end > 0; end = back[end]) cuts.unshift(end);
  const lines = cuts.map((end, i) => words.slice(cuts[i - 1] ?? 0, end));
  const from = lines.map((line, i) => Math.max(i ? lines[i - 1][lines[i - 1].length - 1].to : 0, line[0].from - EARLY));
  return lines.map((line, i) => ({ words: line, from: from[i], to: Math.min(line[line.length - 1].to + HOLD, from[i + 1] ?? Infinity) }));
};

export const pageAt = (pages: CaptionPage[], seconds: number): CaptionPage | null =>
  pages.find(({ from, to }) => seconds >= from && seconds < to) ?? null;

/** How much of a word has been said, from 0 to 1 */
export const filledAt = ({ from, to }: Word, seconds: number): number =>
  Math.min(1, Math.max(0, (seconds - from) / Math.max(0.001, to - from)));

const lettersOf = (text: string): string => text.toLowerCase().replace(/[^\p{L}\p{M}\p{N}]/gu, '');
/** A scene needs no captions when the big word says the same, and a newspaper page is there to be read, so nothing should cover it */
export const hasCaptions = (scene: SceneConfig, voice: Voice): boolean =>
  scene.captions ?? (!scene.newspaper && lettersOf(voice.text) !== lettersOf(scene.heroWord ?? ''));

const LOWEST = THEME.safe.bottom + 14;
/** Distance of the captions from the bottom of the screen (px): one place for the whole clip, above the label that scenes have there */
export const captionBottom = (scenes: SceneConfig[]): number => {
  const tops = scenes.flatMap((s) => {
    const at = s.subtitleBottomPx ?? LOWEST;
    if (!s.subtitleBottom || at > LOWEST + CAPTION.size * 1.9) return []; // a label higher up leaves room for the captions below it
    return [at + labelSizeOf(s) * (1.42 * s.subtitleBottom.split('\n').length + 0.28) + 18];
  });
  return Math.round(Math.max(LOWEST, ...tops));
};
