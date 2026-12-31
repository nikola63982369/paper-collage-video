import { random } from 'remotion';
import type { LookSettings } from '../config/looks';
import type { Mark } from '../types';

export const MARK_DELAY = 16;

type Point = [number, number];
const POINTS = 40;

/** Slow waves, so the line looks drawn by a hand and not by a ruler */
const waves = (seed: string, u: number) =>
  [1, 2, 3].reduce((sum, k) => sum + Math.sin(u * Math.PI * 1.8 * k + random(`${seed}-${k}`) * Math.PI * 2) / k, 0) / 1.6;
const byHand = (line: Point[], px: number, seed: string): Point[] =>
  line.map(([x, y], i) => [x + waves(`${seed}x`, i / line.length) * px, y + waves(`${seed}y`, i / line.length) * px]);
const pathOf = (line: Point[]) => `M${line.map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join('L')}`;
const onScreen = ([x, y]: Point): Point => [x * 10.8, y * 19.2];
const steps = (n: number, at: (u: number) => Point): Point[] => Array.from({ length: n + 1 }, (_, i) => at(i / n));

/** The strokes of a mark in the order a hand draws them, as SVG paths on a 1080x1920 screen. Another seed gives the same mark with a slightly different line */
export const strokesOf = (mark: Mark, seed: string): string[] => {
  if (mark.kind === 'arrow') {
    const [a, b] = [onScreen(mark.from), onScreen(mark.to)];
    const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
    const bend = mark.bend ?? 0.22;
    const c: Point = [(a[0] + b[0]) / 2 - dy * bend, (a[1] + b[1]) / 2 + dx * bend];
    const along = (k: 0 | 1) => (t: number) => (1 - t) ** 2 * a[k] + 2 * t * (1 - t) * c[k] + t * t * b[k];
    const shaft = byHand(steps(POINTS, (t) => [along(0)(t), along(1)(t)]), 3.5, `${seed}s`);
    shaft[POINTS] = b; // the tip stays where it points
    const angle = Math.atan2(b[1] - c[1], b[0] - c[0]);
    const size = Math.min(74, Math.hypot(dx, dy) * 0.34);
    const barb = (turn: number, k: number): Point => [b[0] - Math.cos(angle + turn) * size * k, b[1] - Math.sin(angle + turn) * size * k];
    return [pathOf(shaft), pathOf([barb(0.62, 1), b, barb(-0.56, 0.94)])];
  }
  if (mark.kind === 'underline') {
    const [a, b] = [onScreen(mark.from), onScreen(mark.to)];
    return [pathOf(byHand(steps(POINTS, (t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - Math.sin(t * Math.PI) * 7]), 4, `${seed}u`))];
  }
  const [x, y] = onScreen([mark.xPercent, mark.yPercent]);
  const w = mark.widthPercent * 5.4; // half of it, in px
  const h = mark.heightPercent === undefined ? w : mark.heightPercent * 9.6;
  if (mark.kind === 'circle')
    // It starts at the upper left, and its end passes the start a little farther out, as when you circle something on paper
    return [pathOf(byHand(steps(64, (u) => {
      const [angle, out] = [-2.2 + u * (Math.PI * 2 + 0.42), 1 + (u - 0.5) * 0.085];
      return [x + Math.cos(angle) * w * out, y + Math.sin(angle) * h * out];
    }), 5, `${seed}c`))];
  if (mark.kind === 'tick') return [pathOf(byHand([[x - w, y + h * 0.05], [x - w * 0.3, y + h * 0.8], [x + w, y - h * 0.9]], 3, `${seed}t`))];
  return [pathOf(byHand([[x - w, y - h], [x + w, y + h]], 4, `${seed}1`)), pathOf(byHand([[x + w, y - h], [x - w, y + h]], 4, `${seed}2`))];
};

/** How many frames the first stroke takes, and the second one if there is one */
const PACE: Record<Mark['kind'], [number, number]> = { arrow: [8, 5], underline: [7, 0], circle: [12, 0], tick: [6, 0], cross: [5, 5] };
/** How much of a stroke is on the paper, 0–1. since = frames since the pen came down */
export const drawnOf = (kind: Mark['kind'], stroke: number, since: number): number => {
  const [first, second] = PACE[kind];
  const [start, length] = stroke === 0 ? [0, first] : [first, second];
  return Math.min(1, Math.max(0, (since + 2 - start) / length));
};
/** The frame at which the whole mark is there */
export const drawnBy = ({ kind, delayFrames = MARK_DELAY }: Pick<Mark, 'kind' | 'delayFrames'>): number => delayFrames + PACE[kind][0] + PACE[kind][1];

/** A mark moves with the thing it points at */
export const markDepth = ({ kind, depth }: Pick<Mark, 'kind' | 'depth'>, look: Pick<LookSettings, 'depth'>): number =>
  depth ?? (kind === 'underline' ? look.depth.word : look.depth.subject);
