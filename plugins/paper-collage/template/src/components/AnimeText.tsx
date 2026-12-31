import React from 'react';
import { Easing, interpolate, spring, useCurrentFrame, useVideoConfig } from 'remotion';
import { THEME } from '../config/theme';
import type { FontRole, SceneConfig, StickerText } from '../types';
import { lightOf } from '../utils/effects';
import { STRIP_PAD, heroColorOf, heroSizeOf, topGapOf, topSizeOf } from '../utils/heroSize';
import { usePaperTime } from '../utils/motion';
import { HERO_DELAY } from '../utils/sound';
import { splitClusters } from './PaperText';

const CLAMP = { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' } as const;
const NIGHT = '#140F33';
const CREAM = '#FFF6E6';

/** Frames since something with a delay appeared, counted on every frame, so words glide in the anime look */
const useSince = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const { pFrame, since } = usePaperTime();
  return { fps, since: (delay: number) => since(delay) + (frame - pFrame) };
};

/** The big word in the anime look: it rises letter by letter and glows in the color of the light */
export const GlowWord: React.FC<{ scene: SceneConfig }> = ({ scene }) => {
  const { fps, since } = useSince();
  const size = heroSizeOf(scene);
  const light = lightOf(scene, 'anime');
  const sinceWord = since(scene.heroWordDelay ?? HERO_DELAY);
  let index = 0;
  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        paddingTop: `${scene.heroWordYPercent ?? 26}%`,
        paddingLeft: THEME.safe.left,
        paddingRight: THEME.safe.right,
      }}
    >
      {scene.subtitleTop && (
        <div
          style={{
            ...THEME.fonts.serifItalic,
            marginBottom: topGapOf(scene),
            padding: `${topSizeOf(scene) * 0.24}px ${(topSizeOf(scene) * STRIP_PAD) / 2}px ${topSizeOf(scene) * 0.14}px`,
            fontSize: topSizeOf(scene),
            lineHeight: 1.42,
            textAlign: 'center',
            whiteSpace: 'pre-line',
            color: CREAM,
            textShadow: '0 2px 5px rgba(20,8,50,0.6), 0 0 22px rgba(20,8,50,0.55)',
            opacity: interpolate(since((scene.heroWordDelay ?? HERO_DELAY) + 3), [0, 8], [0, 1], CLAMP),
          }}
        >
          {scene.subtitleTop}
        </div>
      )}
      {scene.heroWord?.split('\n').map((line) => (
        <div key={line} style={{ display: 'flex', justifyContent: 'center', height: size * 1.12 }}>
          {splitClusters(line).map((cluster) => {
            const i = index++;
            const p = spring({ frame: Math.max(0, sinceWord - i * 1.2), fps, config: { damping: 18, stiffness: 150, mass: 0.8 } });
            return (
              <span
                key={`${cluster}-${i}`}
                style={{
                  ...THEME.fonts.display,
                  display: 'inline-block',
                  whiteSpace: 'pre',
                  fontSize: size,
                  lineHeight: 1.12,
                  color: heroColorOf(scene, 'anime'),
                  opacity: Math.min(1, p * 1.6),
                  transform: `translateY(${(1 - p) * size * 0.5}px)`,
                  textShadow: `0 0 ${size * 0.13}px ${light}CC, 0 ${size * 0.016}px 0 rgba(30,10,60,0.38)`,
                }}
              >
                {cluster}
              </span>
            );
          })}
        </div>
      ))}
    </div>
  );
};

/** A plate with two cut corners. It opens from the left, then the words slide in */
export const Plate: React.FC<{ seed?: string; text: string; size: number; light: string; tone?: StickerText['tone']; font?: FontRole; rotateDeg?: number; delayFrames?: number }> = ({ text, size, light, tone = 'dark', font = 'display', rotateDeg = 0, delayFrames = 0 }) => {
  const { since } = useSince();
  const at = since(delayFrames);
  if (at < 0) return null;
  const open = interpolate(at + 1, [0, 9], [0, 1], { ...CLAMP, easing: Easing.out(Easing.cubic) });
  const words = interpolate(at, [3, 10], [0, 1], { ...CLAMP, easing: Easing.out(Easing.cubic) });
  const { paper, ink } = { dark: { paper: `${NIGHT}DB`, ink: CREAM }, cream: { paper: '#FFF6E6F0', ink: NIGHT }, vermilion: { paper: light, ink: NIGHT } }[tone];
  const cut = size * 0.4;
  const corners = (c: number) => `polygon(${c}px 0, 100% 0, 100% calc(100% - ${c}px), calc(100% - ${c}px) 100%, 0 100%, 0 ${c}px)`;
  const line = Math.max(3, size * 0.055);
  return (
    <div
      style={{
        position: 'relative',
        width: 'max-content',
        maxWidth: 940,
        transform: rotateDeg ? `rotate(${rotateDeg}deg)` : undefined,
        maskImage: open < 1 ? `linear-gradient(90deg, #000 ${open * 100}%, transparent ${open * 100 + 4}%)` : undefined,
      }}
    >
      <div style={{ position: 'absolute', inset: 0, clipPath: corners(cut), background: light }} />
      <div style={{ position: 'absolute', inset: line, clipPath: corners(cut - line * 0.42), background: tone === 'dark' ? NIGHT : paper }} />
      <div
        style={{
          position: 'relative',
          ...THEME.fonts[font],
          fontSize: size,
          lineHeight: 1.42,
          textAlign: 'center',
          whiteSpace: 'pre-line',
          color: ink,
          padding: `${size * (font === 'serifItalic' ? 0.24 : 0.12)}px ${(size * STRIP_PAD) / 2}px ${size * 0.16}px`,
          opacity: words,
          transform: `translateX(${(1 - words) * size * 0.5}px)`,
        }}
      >
        {text}
      </div>
    </div>
  );
};
