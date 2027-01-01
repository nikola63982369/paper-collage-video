import React from 'react';
import { interpolate, spring } from 'remotion';
import { THEME } from '../config/theme';
import type { FontRole, SceneConfig } from '../types';
import { heroColorOf, STRIP_PAD, heroSizeOf, topGapOf, topHeightOf, topSizeOf } from '../utils/heroSize';
import { getEntry, getPaperJitter, usePaperTime } from '../utils/motion';
import { HERO_DELAY } from '../utils/sound';

const segmenter = new Intl.Segmenter('th', { granularity: 'grapheme' });

/** Splits a word into the letters that are "pasted on" one by one. Vowels above and below the line and tone marks always stay with their consonant */
export const splitClusters = (text: string): string[] => Array.from(segmenter.segment(text), (s) => s.segment);

/** An edge cut by hand, not as straight as a box */
const HAND_CUT = 'polygon(0.5% 5%, 28% 0%, 66% 4%, 99.4% 0.5%, 100% 93%, 71% 100%, 32% 95.5%, 0% 99.5%)';

const TONES = {
  dark: { paper: THEME.colors.charcoal, ink: THEME.colors.tornWhite, shade: THEME.colors.vermilion },
  vermilion: { paper: THEME.colors.vermilion, ink: THEME.colors.tornWhite, shade: 'rgba(30,20,14,0.42)' },
  cream: { paper: THEME.colors.tornWhite, ink: THEME.colors.charcoal, shade: 'rgba(30,20,14,0.36)' },
} as const;

/** A paper strip with text and a hard shadow, like a poster */
export const PaperStrip: React.FC<{
  seed: string;
  text?: string;
  children?: React.ReactNode; // in place of the text: words that change while they are shown (the captions)
  size: number;
  tone?: keyof typeof TONES;
  font?: FontRole;
  rotateDeg?: number;
  delayFrames?: number;
  light?: string; // only the plates of the anime look use it
}> = ({ seed, text, children, size, tone = 'dark', font = 'display', rotateDeg = 0, delayFrames = 0 }) => {
  const { fps, pFrame, since } = usePaperTime();
  const e = getEntry('STAMP', since(delayFrames), fps);
  if (e.opacity <= 0) return null;
  const j = getPaperJitter(pFrame, fps, seed, 0.35, 6);
  const t = TONES[tone];
  const cut: React.CSSProperties = { position: 'absolute', inset: 0, clipPath: HAND_CUT };
  return (
    <div
      style={{
        position: 'relative',
        width: 'max-content',
        maxWidth: 940,
        transform: `translate(${j.x}px, ${j.y}px) scale(${interpolate(e.scale, [1, 2.1], [1, 1.35])}) rotate(${rotateDeg + j.rotate * 0.4}deg)`,
      }}
    >
      <div style={{ ...cut, backgroundColor: t.shade, transform: `translate(${size * 0.1}px, ${size * 0.13}px)` }} />
      <div style={{ ...cut, backgroundColor: t.paper }} />
      <div
        style={{
          position: 'relative',
          ...THEME.fonts[font],
          fontSize: size,
          lineHeight: 1.42,
          textAlign: 'center',
          whiteSpace: 'pre-line',
          color: t.ink,
          // Trirong places tone marks higher than other fonts do (ขั้นที่). Without enough room they touch the edge of the paper
          padding: `${size * (font === 'serifItalic' ? 0.24 : 0.1)}px ${(size * STRIP_PAD) / 2}px ${size * 0.14}px`,
        }}
      >
        {children ?? text}
      </div>
    </div>
  );
};

/** LAYER 2: the big word, rising from behind the subject one letter at a time */
export const HeroWord: React.FC<{ scene: SceneConfig }> = ({ scene }) => {
  const { fps, pFrame, since } = usePaperTime(scene.isFlashBeat);
  const size = heroSizeOf(scene);
  const color = heroColorOf(scene);
  const sinceWord = since(scene.heroWordDelay ?? HERO_DELAY);
  const rise = (letter: number) =>
    spring({ frame: Math.max(0, sinceWord - Math.floor(letter * 0.8)), fps, config: THEME.springs.TEXT_RISE });
  let index = 0;

  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        paddingTop: `${scene.heroWordYPercent ?? 26}%`,
        // Centered in the area the app's buttons leave free, so the word can be as large as possible without running under them
        paddingLeft: THEME.safe.left,
        paddingRight: THEME.safe.right,
      }}
    >
      {scene.subtitleTop && (
        // Its place is kept free until it comes. Otherwise the word starts too high, and drops when the label arrives
        <div style={{ minHeight: topHeightOf(scene), marginBottom: topGapOf(scene) }}>
          <PaperStrip
            seed={`${scene.id}-top`}
            text={scene.subtitleTop}
            size={topSizeOf(scene)}
            tone="cream"
            font="serifItalic"
            rotateDeg={1.4}
            delayFrames={(scene.heroWordDelay ?? HERO_DELAY) + 3}
          />
        </div>
      )}
      {scene.heroWord?.split('\n').map((line) => (
        <div key={line} style={{ display: 'flex', justifyContent: 'center', height: size * 1.12 }}>
          {splitClusters(line).map((cluster) => {
            const i = index++;
            const s = rise(i);
            const j = getPaperJitter(pFrame, fps, `${scene.id}-w${i}`, 0.45, 6);
            const tilt = getPaperJitter(0, fps, `${scene.id}-tilt${i}`, 1.1).rotate;
            return (
              <span
                key={`${cluster}-${i}`}
                style={{
                  ...THEME.fonts.display,
                  display: 'inline-block',
                  whiteSpace: 'pre',
                  fontSize: size,
                  lineHeight: 1.12,
                  color,
                  opacity: interpolate(s, [0, 0.25], [0, 1], { extrapolateRight: 'clamp' }),
                  transform: `translate(${j.x}px, ${interpolate(s, [0, 1], [size * 0.85, 0]) + j.y}px) rotate(${tilt + j.rotate * 0.4}deg)`,
                  textShadow:
                    '0 2px 0 rgba(30,20,14,0.30), 5px 8px 0 rgba(30,20,14,0.16), 0 16px 26px rgba(30,20,14,0.24)',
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
