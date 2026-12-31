import { Easing, interpolate } from 'remotion';
import { FX_DEPTH, LOOKS } from '../config/looks';
import type { Drawings, Look, Move, SceneConfig } from '../types';
import { markDepth } from './marks';

/** Which drawing of a series shows now (1 = the first). null = the series is over and the piece is gone. since = frames since the piece appeared */
export const drawingAt = (since: number, { count, hold = 2, after = 'loop' }: Drawings): number | null => {
  if (since < 0 && after === 'gone') return null;
  const step = Math.floor(Math.max(0, since) / hold);
  if (step < count || after === 'loop') return (step % count) + 1;
  return after === 'stay' ? count : null;
};

/** Every file of a series, in order (just the one picture when it isn't a series) */
export const drawingsOf = (src: string, drawings: Drawings | undefined): string[] => {
  if (!drawings) return [src];
  const digits = src.match(/(\d+)\.\w+$/)?.[1];
  if (!digits) throw new Error(`The name of ${src} has to end in a number, because it is the first of ${drawings.count} drawings. Call the files ${src.replace(/(\.\w+)$/, '_01$1')}, ${src.replace(/(\.\w+)$/, '_02$1')} and so on`);
  return Array.from({ length: drawings.count }, (_, i) =>
    src.replace(/\d+(?=\.\w+$)/, String(Number(digits) + i).padStart(digits.length, '0')));
};

const EASE = { in: Easing.in(Easing.quad), out: Easing.out(Easing.cubic), both: Easing.inOut(Easing.cubic) };
const REST = { x: 0, y: 0, rotate: 0, scale: 1 };

/** Where a piece is on its own path, counted from the place where it rests. It waits at the first point and stays at the last one */
export const moveAt = (frame: number, moves: Move[] | undefined): typeof REST => {
  if (!moves?.length) return REST;
  const point = ({ x = 0, y = 0, rotate = 0, scale = 1 }: Move) => ({ x, y, rotate, scale });
  const next = moves.findIndex((m) => m.frame >= frame);
  if (next < 0) return point(moves[moves.length - 1]);
  if (next === 0) return point(moves[0]);
  const [a, b] = [point(moves[next - 1]), point(moves[next])];
  const p = interpolate(frame, [moves[next - 1].frame, moves[next].frame], [0, 1], { easing: moves[next].ease && EASE[moves[next].ease!] });
  const between = (from: number, to: number) => from + (to - from) * p;
  return { x: between(a.x, b.x), y: between(a.y, b.y), rotate: between(a.rotate, b.rotate), scale: between(a.scale, b.scale) };
};

export const IMPACT = { frames: 3, shake: 12, px: 24 } as const;
const IMPACT_FILTERS = [
  'grayscale(1) contrast(9) brightness(1.5)',
  'grayscale(1) contrast(9) brightness(1.5) invert(1)',
  'grayscale(1) contrast(4)',
];

/** What a hit does to the picture: 3 high-contrast frames (light, dark, then on the way back) and a shake that dies down. The picture grows a little while it shakes, so its edges never show. since = frames since the hit, null = nothing */
export const impactOf = (since: number): { filter?: string; x: number; y: number; scale: number } | null => {
  if (since < 0 || since >= IMPACT.shake) return null;
  const size = IMPACT.px * (1 - since / IMPACT.shake) ** 1.5;
  return { filter: IMPACT_FILTERS[since], x: Math.sin(since * 2.7 + 1) * size, y: Math.cos(since * 3.9) * size, scale: 1 + size / 540 };
};

/** How much of the steam is there (0–1). With a delay it waits for its dish and then takes 14 frames to rise */
export const steamAt = (frame: number, delay?: number): number => (delay === undefined ? 1 : Math.min(1, Math.max(0, (frame - delay) / 14)));

export const lightOf = (scene: Pick<SceneConfig, 'fx'>, look: Look): string => scene.fx?.light ?? LOOKS[look].light;

/** Every layer a viewer sees in this scene, from the far end to the front. depth null = it lies over the picture and doesn't move with the camera */
export const layersOf = (scene: SceneConfig, look: Look = 'paper'): { name: string; depth: number | null }[] => {
  const { depth, propDepth } = LOOKS[look];
  const { fx = {} } = scene;
  const lit = look === 'anime' && Boolean(fx.rim);
  const list: { name: string; depth: number | null }[] = [];
  const add = (shown: unknown, name: string, at: number | null) => shown && list.push({ name, depth: at });
  const light = (at: number) => {
    add(lit, 'edge of light', at);
    add(lit, 'light spilling over the edge', at);
  };
  const props = (layer: 'back' | 'mid' | 'front', only: (d: number) => boolean = () => true) => {
    for (const p of scene.props ?? []) {
      const at = p.depth ?? propDepth[layer];
      if ((p.layer ?? 'front') !== layer || !only(at)) continue;
      add(p.shadow, `shadow of ${p.id}`, at);
      add(true, p.id, at);
      if (p.rim) light(at);
    }
  };
  add(scene.bgSrc, 'background', depth.background);
  add(scene.midgroundSrc, 'midground', depth.midground);
  if (fx.haze) {
    props('back', (d) => d <= FX_DEPTH.haze);
    add(true, 'haze', FX_DEPTH.haze);
    props('back', (d) => d > FX_DEPTH.haze);
  } else props('back');
  add(fx.beams, 'beams', FX_DEPTH.beams);
  add(fx.speedLines, 'speed lines', FX_DEPTH.speedLines);
  add(scene.heroWord, 'big word', depth.word);
  add(scene.subtitleTop, 'top label', depth.word);
  props('mid');
  add(scene.fgSrc && scene.fgShadow, 'shadow', depth.subject);
  add(scene.fgSrc, 'subject', depth.subject);
  if (scene.fgSrc) light(depth.subject);
  add(scene.newspaper, 'newspaper page', depth.subject);
  for (const _ of fx.steam ?? []) add(true, 'steam', FX_DEPTH.steam);
  props('front');
  for (const s of scene.stickers ?? []) add(true, s.id, depth.label);
  for (const m of scene.marks ?? []) add(true, m.id, markDepth(m, LOOKS[look]));
  add(fx.flare, 'flare', null);
  add(fx.drift, fx.drift?.kind ?? '', FX_DEPTH.drift);
  add(scene.subtitleBottom, 'bottom label', null);
  add(look === 'anime', 'glow', null);
  add(true, 'grain', null);
  add(true, 'dark edge', null);
  return list;
};
