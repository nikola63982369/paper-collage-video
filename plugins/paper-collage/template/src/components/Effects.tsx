import React from 'react';
import { AbsoluteFill, Img, interpolate, random } from 'remotion';
import type { DriftKind, SceneEffects } from '../types';
import { steamAt } from '../utils/effects';
import { useEffectTime, useLook } from '../utils/look';
import { resolveSrc } from '../utils/motion';

const CLAMP = { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' } as const;
const SCREEN = { width: 1080, height: 1920 } as const;

/** Air between the far layers and the near ones */
export const Haze: React.FC<{ color: string; strength: number }> = ({ color, strength }) => (
  <AbsoluteFill style={{ inset: '-6%', width: 'auto', height: 'auto', background: `linear-gradient(to bottom, transparent 32%, ${color} 64%, ${color})`, opacity: strength }} />
);

/** Parallel shafts of light that breathe slowly. Real sunbeams are parallel. Rays that spread from a point look like clip art */
export const Beams: React.FC<{ color: string; strength: number; from: 'left' | 'right' }> = ({ color, strength, from }) => {
  const { air } = useEffectTime();
  return (
    <AbsoluteFill style={{ mixBlendMode: 'screen', opacity: strength * (0.86 + 0.14 * Math.sin(air / 17)) }}>
      <div
        style={{
          position: 'absolute',
          left: '-60%',
          top: '-30%',
          width: '220%',
          height: '160%',
          transform: `rotate(${from === 'right' ? 28 : -28}deg)`,
          background: [
            `linear-gradient(90deg, transparent 37%, ${color} 40%, ${color} 44%, transparent 47.5%)`,
            `linear-gradient(90deg, transparent 48.5%, ${color}99 50%, ${color}99 51.6%, transparent 53.4%)`,
            `linear-gradient(90deg, transparent 55%, ${color} 57.5%, ${color}CC 62%, transparent 65.5%)`,
            `linear-gradient(90deg, transparent 67%, ${color}77 68.4%, transparent 70.6%)`,
          ].join(','),
          backgroundPosition: `${Math.sin(air / 40) * 12}px 0`,
          maskImage: 'linear-gradient(to bottom, #000 18%, transparent 76%)',
        }}
      />
    </AbsoluteFill>
  );
};

/** Lines that rush toward one point, drawn again every second frame */
export const SpeedLines: React.FC<NonNullable<SceneEffects['speedLines']> & { light: string; seed: string }> = ({ xPercent, yPercent, from = 0, to = Infinity, strength = 0.8, color, light, seed }) => {
  const { drawn } = useEffectTime();
  if (drawn < from || drawn > to) return null;
  const [cx, cy] = [(xPercent / 100) * SCREEN.width, (yPercent / 100) * SCREEN.height];
  let d = '';
  for (let i = 0; i < 110; i++) {
    const r = (tag: string) => random(`${seed}${drawn}${tag}${i}`);
    const angle = (i / 110) * Math.PI * 2 + (r('a') - 0.5) * 0.05;
    const [inner, half] = [390 * (1 + r('r') * 0.75), 0.003 + r('w') ** 2 * 0.017];
    const at = (a: number, far: number) => `${(cx + Math.cos(a) * far).toFixed(1)} ${(cy + Math.sin(a) * far).toFixed(1)}`;
    d += `M${at(angle, inner)}L${at(angle - half, 2300)}L${at(angle + half, 2300)}Z`;
  }
  return (
    <AbsoluteFill style={{ opacity: strength }}>
      <svg width={SCREEN.width} height={SCREEN.height}>
        <path d={d} fill={color ?? light} />
      </svg>
    </AbsoluteFill>
  );
};

/** A thin edge of light, and the light behind the subject spilling a little over it. Both are cut out of the shape of the picture itself */
export const Rim: React.FC<{ src: string; color: string; wrap: string; from: 'left' | 'right'; strength: number; flipX?: boolean }> = ({ src, color, wrap, from, strength, flipX = false }) => {
  const side = (from === 'right') === !flipX ? 1 : -1;
  const shape = `url(${resolveSrc(src)})`;
  const inside: React.CSSProperties = { position: 'absolute', inset: 0, maskImage: shape, maskSize: '100% 100%', maskRepeat: 'no-repeat', mixBlendMode: 'screen' };
  const edge: React.CSSProperties = {
    position: 'absolute',
    inset: 0,
    maskImage: `${shape}, ${shape}`,
    maskSize: '100% 100%',
    maskRepeat: 'no-repeat',
    maskPosition: `0 0, ${-9 * side}px 7px`,
    maskComposite: 'exclude',
    WebkitMaskComposite: 'xor',
  };
  return (
    <div style={{ position: 'absolute', inset: 0, transform: flipX ? 'scaleX(-1)' : undefined }}>
      <Img src={resolveSrc(src)} style={{ display: 'none' }} /> {/* the render waits for this one, and not for a mask */}
      <div style={inside}>
        <div style={{ ...edge, background: `linear-gradient(${side > 0 ? 250 : 110}deg, ${color}, ${color} 30%, transparent 78%)`, opacity: strength }} />
      </div>
      <div style={{ ...inside, opacity: 0.5 * strength, background: `linear-gradient(${side > 0 ? 262 : 98}deg, ${wrap}, transparent 36%), linear-gradient(to bottom, ${wrap}88, transparent 26%)` }} />
    </div>
  );
};

/** Soft ribbons of steam, a new drawing every second frame */
export const Steam: React.FC<NonNullable<SceneEffects['steam']>[number] & { id: string }> = ({ xPercent, yPercent, widthPercent, strength = 0.62, delayFrames, id }) => {
  const { drawn } = useEffectTime();
  const there = steamAt(drawn, delayFrames);
  const width = (widthPercent / 100) * SCREEN.width;
  const height = width * 1.25;
  const color = '#FFF4E4';
  const ribbons = [0, 1, 2].map((k) => {
    const [middle, steps] = [width * (0.24 + k * 0.26), 14];
    const [left, right]: [string[], string[]] = [[], []];
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const y = height * (1 - t);
      const x = middle + Math.sin(t * 5.2 - drawn / 9 + k * 2.1) * width * 0.1 * (0.25 + t);
      const half = width * (0.035 + 0.075 * Math.sin(Math.min(1, t * 1.25) * Math.PI) * (0.75 + 0.25 * Math.sin(t * 9 - drawn / 7 + k)));
      left.push(`${(x - half).toFixed(1)} ${y.toFixed(1)}`);
      right.unshift(`${(x + half).toFixed(1)} ${y.toFixed(1)}`);
    }
    return `M${left.join('L')}L${right.join('L')}Z`;
  });
  return (
    <svg
      width={width}
      height={height}
      style={{ position: 'absolute', overflow: 'visible', left: (xPercent / 100) * SCREEN.width - width / 2, top: (yPercent / 100) * SCREEN.height - height }}
    >
      <defs>
        <linearGradient id={id} x1="0" y1="1" x2="0" y2="0">
          <stop offset="0" stopColor={color} stopOpacity="0" />
          <stop offset="0.22" stopColor={color} />
          <stop offset="0.6" stopColor={color} stopOpacity="0.6" />
          <stop offset="1" stopColor={color} stopOpacity="0" />
        </linearGradient>
      </defs>
      {ribbons.map((d, k) => <path key={k} d={d} fill={`url(#${id})`} opacity={strength * there * [0.9, 1, 0.7][k]} />)}
    </svg>
  );
};

/** A flat streak of light, as from a cinema lens. It swells and is gone */
export const Flare: React.FC<NonNullable<SceneEffects['flare']> & { color: string }> = ({ atFrame, xPercent, yPercent, frames = 22, color }) => {
  const { air } = useEffectTime();
  const p = interpolate(air, [atFrame, atFrame + frames * 0.35, atFrame + frames], [0, 1, 0], CLAMP);
  if (p <= 0) return null;
  const [x, y] = [(xPercent / 100) * SCREEN.width, (yPercent / 100) * SCREEN.height];
  const light = (left: number, top: number, w: number, h: number, background: string, strength: number): React.CSSProperties => ({
    position: 'absolute', left: left - w / 2, top: top - h / 2, width: w, height: h, background, opacity: p * strength, mixBlendMode: 'screen',
  });
  return (
    <AbsoluteFill style={{ transform: `translateX(${interpolate(air, [atFrame, atFrame + frames], [-60, 60], CLAMP)}px)` }}>
      <div style={light(x, y, 1900, 26, `radial-gradient(closest-side, #fff, ${color} 26%, transparent)`, 1)} />
      <div style={light(x, y, 2300, 150, `radial-gradient(closest-side, ${color}88, transparent)`, 0.55)} />
      <div style={light(x, y, 430, 430, `radial-gradient(closest-side, #fff, ${color}99 18%, transparent)`, 0.8)} />
      {/* Ghosts of the light on the other side of the lens */}
      {[[-0.55, 90], [-1.05, 46], [0.7, 130]].map(([k, size]) => (
        <div key={k} style={light(540 - (540 - x) * k, y - k * 210, size, size, `radial-gradient(closest-side, transparent 55%, ${color}66 80%, transparent)`, 0.7)} />
      ))}
    </AbsoluteFill>
  );
};

/** What each kind looks like: how many, their size, how fast they fall and blow sideways (px per frame), and their colors */
const DRIFT: Record<DriftKind, { amount: number; size: [number, number]; fall: [number, number]; blow: [number, number]; colors: string[] }> = {
  petals: { amount: 16, size: [16, 62], fall: [2.6, 6], blow: [1.4, 3.4], colors: ['#FFC2CF', '#FF9DB6', '#FFE3E4'] },
  leaves: { amount: 12, size: [22, 74], fall: [2.4, 5], blow: [1.6, 3.6], colors: ['#E8893B', '#C9552C', '#E3B23C', '#7C8F3A'] },
  dust: { amount: 26, size: [4, 16], fall: [-0.9, 0.5], blow: [-0.4, 0.5], colors: ['#FFF1CC', '#FFE3A6'] },
  embers: { amount: 24, size: [4, 14], fall: [-5.2, -2.2], blow: [-0.6, 0.6], colors: ['#FFC766', '#FF9F5B', '#FFE7A8'] },
  snow: { amount: 56, size: [5, 26], fall: [2.4, 6.4], blow: [0.4, 2], colors: ['#FFFFFF', '#EAF2FF'] },
  rain: { amount: 70, size: [2, 5], fall: [52, 78], blow: [7, 9], colors: ['#CFE2FF', '#FFFFFF'] },
  scraps: { amount: 14, size: [26, 60], fall: [5, 10.5], blow: [-0.4, 0.4], colors: ['#D93829', '#FAF6EE', '#F4C430', '#5C7A99', '#D9C7A7'] },
};
const GLOWS = new Set<DriftKind>(['dust', 'embers']);

const DriftShape: React.FC<{ kind: DriftKind; size: number; color: string; turn: number }> = ({ kind, size, color, turn }) => {
  if (kind === 'rain') return <div style={{ width: size, height: size * 26, background: `linear-gradient(to bottom, transparent, ${color})`, transform: 'rotate(6.5deg)', opacity: 0.5 }} />;
  if (kind === 'scraps')
    return <div style={{ width: size, height: size * 0.8, background: color, clipPath: 'polygon(6% 12%, 58% 0, 100% 22%, 92% 88%, 40% 100%, 0 78%)', transform: `rotate(${turn * 57}deg) scaleY(${0.4 + 0.6 * Math.abs(Math.cos(turn))})` }} />;
  if (kind === 'petals' || kind === 'leaves')
    return (
      <svg width={size} height={size} viewBox="-50 -50 100 100" style={{ display: 'block', overflow: 'visible', transform: `rotate(${turn * 57}deg) scaleY(${0.35 + 0.65 * Math.abs(Math.cos(turn * 0.9))})` }}>
        <path d={kind === 'petals' ? 'M0 44C-40 22 -40 -22 -12 -44L0 -30L12 -44C40 -22 40 22 0 44Z' : 'M0 48C-34 26 -30 -20 0 -48C30 -20 34 26 0 48Z'} fill={color} />
        {kind === 'leaves' && <path d="M0 46V-34" stroke="#00000033" strokeWidth="4" />}
      </svg>
    );
  return <div style={{ width: size, height: size, borderRadius: '50%', background: color, boxShadow: GLOWS.has(kind) ? `0 0 ${size * 1.6}px ${color}` : undefined }} />;
};

/** Petals, snow, dust and other things close to the lens. The largest ones stay near the edges, clear of the words and the subject */
export const Drift: React.FC<NonNullable<SceneEffects['drift']> & { seed: string }> = ({ kind, amount, colors, seed }) => {
  const { air, drawn } = useEffectTime();
  const { size: sizes, fall, blow, ...normal } = DRIFT[kind];
  const palette = colors ?? normal.colors;
  const wrap = (v: number, span: number) => ((v % span) + span) % span;
  return (
    <AbsoluteFill>
      {Array.from({ length: amount ?? normal.amount }, (_, i) => {
        const r = (tag: string) => random(`${seed}-${tag}-${i}`);
        const between = ([a, b]: [number, number], t: number) => a + (b - a) * t;
        const near = r('s') ** 2; // most are small and far
        const speed = 0.7 + near * 0.6;
        const gust = kind === 'rain' ? 0 : Math.sin(air / (16 + r('p') * 14) + r('q') * 7) * 30;
        const home = near > 0.45 ? (r('x') < 0.5 ? r('x') * 0.36 : 1 - (1 - r('x')) * 0.36) : r('x');
        const x = wrap(home * 1320 - air * between(blow, r('d')) * speed, 1320) - 120 + gust;
        const y = wrap(r('y') * 2240 + air * between(fall, r('v')) * speed, 2240) - 160;
        const twinkle = GLOWS.has(kind) ? 0.35 + 0.5 * Math.abs(Math.sin(air / 13 + r('o') * 6)) : near > 0.45 ? 0.72 : 0.92;
        return (
          <div key={i} style={{ position: 'absolute', left: x, top: y, opacity: twinkle }}>
            <DriftShape kind={kind} size={between(sizes, near)} color={palette[Math.floor(r('c') * palette.length)]} turn={drawn / (9 + r('t') * 9) + r('u') * 7} />
          </div>
        );
      })}
    </AbsoluteFill>
  );
};

/** A soft shadow on the ground, under a piece. It fades while the piece is up in the air */
export const GroundShadow: React.FC<{ strength: number; height: number }> = ({ strength, height }) => {
  const { look } = useLook();
  const near = Math.max(0, 1 - Math.max(0, height) / 420);
  return (
    <div
      style={{
        position: 'absolute',
        left: `${6 + (1 - near) * 20}%`,
        right: `${6 + (1 - near) * 20}%`,
        bottom: '-3cqw',
        height: '8.5cqw',
        background: `radial-gradient(closest-side, ${look === 'anime' ? 'rgba(30,12,60,0.95)' : 'rgba(30,20,14,0.9)'}, transparent)`,
        opacity: strength * near,
      }}
    />
  );
};
