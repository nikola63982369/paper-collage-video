import WIDTHS from '../config/display_widths.json';
import { LOOKS } from '../config/looks';
import { THEME } from '../config/theme';
import type { FontRole, Look, SceneConfig } from '../types';
import { pieceOf } from './pieceOf';

/** The big word's layer follows 85% of the camera move, in both looks */
export const WORD_DEPTH = LOOKS.paper.depth.word;
const TALLEST = 440; // keeps short words from taking the picture's space
const EDGE = 24; // smallest distance from the left edge of the screen

const widthOf = (line: string): number =>
  [...line].reduce((sum, letter) => sum + ((WIDTHS as Record<string, number>)[letter] ?? 0.7), 0);

/** How much wider the other fonts are than the big word's font (measured on Thai and English text, then rounded up) */
const WIDER: Record<FontRole, number> = { display: 1, serifItalic: 1.2, ui: 1.22 };
/** Width of the longest line, as a multiple of the font size */
export const emOf = (text: string, font: FontRole = 'display'): number =>
  Math.max(...text.split('\n').map(widthOf)) * WIDER[font];

/** Color of the big word: the one you set, or one that can be read on that background (normally red, and the color of light in the anime look) */
export const heroColorOf = (scene: SceneConfig, look: Look = 'paper'): string =>
  scene.heroWordColor ?? pieceOf(scene.bgSrc)?.wordColor ?? LOOKS[look].word ?? THEME.colors.vermilion;

/** Left and right edge of something centered on the big word's layer at one moment of the camera move (px on a 1080 screen) */
const edgesOf = ({ camera }: SceneConfig, width: number, at: 'from' | 'to'): [number, number] => {
  const zoom = 1 + ((at === 'to' ? camera.scaleTo : camera.scaleFrom) - 1) * WORD_DEPTH;
  const pan = ((at === 'to' ? camera.panXTo : camera.panXFrom) ?? 0) * WORD_DEPTH;
  const middle = 540 + (THEME.safe.left - THEME.safe.right) / 2 * zoom + pan;
  return [middle - (width * zoom) / 2, middle + (width * zoom) / 2];
};

export const heroEdges = (scene: SceneConfig, size: number, at: 'from' | 'to'): [number, number] =>
  edgesOf(scene, emOf(scene.heroWord ?? '') * size, at);

/** The whole word has to be readable, and clear of the app's buttons, during the entire camera move */
export const heroFits = (scene: SceneConfig, size: number): boolean =>
  (['from', 'to'] as const).every((at) => {
    if (scene.isFlashBeat && at === 'from') return true; // a flash scene starts close and pulls back, so only the resting position counts
    const [left, right] = heroEdges(scene, size, at);
    return left >= EDGE && right <= 1080 - THEME.safe.right + 6;
  });

/** Size of the big word: the one you set, or the largest that stays clear of the edges (two lines are smaller, to leave room for the picture) */
export const heroSizeOf = (scene: SceneConfig): number => {
  if (scene.heroWordSize) return scene.heroWordSize;
  const lines = (scene.heroWord ?? '').split('\n').length;
  let size: number = lines > 1 ? 300 : TALLEST;
  while (size > 60 && !heroFits(scene, size)) size -= 2;
  return size;
};

/** Left and right padding of the paper strip together, as a multiple of the font size (PaperText.tsx draws with it) */
export const STRIP_PAD = 0.84;
export const stripWidth = (text: string, size: number, font: FontRole = 'display'): number =>
  (emOf(text, font) + STRIP_PAD) * size;

/** The bottom label is 78, and shrinks when its end would run under the app's buttons (56 at the smallest) */
export const labelSizeOf = (scene: SceneConfig): number => {
  if (scene.subtitleBottomSize) return scene.subtitleBottomSize;
  let size = 78;
  while (size > 56 && 540 + stripWidth(scene.subtitleBottom ?? '', size) / 2 > 1080 - THEME.safe.right) size -= 1;
  return size;
};

/** The top label works the same way, but moves with the camera along with the big word (normally 66, 46 at the smallest) */
export const topSizeOf = (scene: SceneConfig): number => {
  if (scene.subtitleTopSize) return scene.subtitleTopSize;
  const fits = (size: number) =>
    (['from', 'to'] as const).every((at) => {
      const [left, right] = edgesOf(scene, stripWidth(scene.subtitleTop ?? '', size, 'serifItalic'), at);
      return left >= EDGE && right <= 1080 - THEME.safe.right + 6;
    });
  let size = 66;
  while (size > 46 && !fits(size)) size -= 1;
  return size;
};

/** Height of the top label (px): its lines, and the padding that the strip in PaperText.tsx has */
export const topHeightOf = (scene: SceneConfig): number =>
  topSizeOf(scene) * (1.42 * (scene.subtitleTop ?? '').split('\n').length + 0.24 + 0.14);

/** An upper vowel with a tone mark stacked on it (รื่ ปั้ กี่), or a tone mark above sara am (น้ำ), is taller than the line */
const STACKED = /[\u0E31\u0E34-\u0E37\u0E47\u0E4D][\u0E48-\u0E4C]|[\u0E48-\u0E4B]\u0E33/;
/** The first line has a stacked tone mark and needs extra room above it */
export const stacked = (text = ''): boolean => STACKED.test(text.split('\n')[0]);

/** Gap from the top label to the big word (px), larger when the first line has a stacked tone mark */
export const topGapOf = (scene: SceneConfig): number => {
  if (scene.subtitleTopGap !== undefined) return scene.subtitleTopGap;
  return 8 + (stacked(scene.heroWord) ? Math.ceil(heroSizeOf(scene) * 0.185) : 0);
};
