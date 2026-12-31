import React from 'react';
import { AbsoluteFill, Img, useCurrentFrame } from 'remotion';
import { LOOKS } from '../config/looks';
import { THEME } from '../config/theme';
import type { FilmConfig } from '../types';
import { paperTick, resolveSrc } from '../utils/motion';

const BAR = 64;

/** A soft, slightly richer copy of the picture lights up what is next to something bright. This is a filter on the picture itself. With backdrop-filter, Chrome mirrors the picture into the lower edge as soon as the video is shown smaller */
const Glow: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <>
    <svg width={0} height={0} style={{ position: 'absolute' }}>
      <filter id="cinema-glow" x="0" y="0" width="100%" height="100%" colorInterpolationFilters="sRGB">
        <feGaussianBlur in="SourceGraphic" stdDeviation="22" />
        <feColorMatrix type="saturate" values="1.25" />
        <feColorMatrix values="1.08 0 0 0 0  0 1.08 0 0 0  0 0 1.08 0 0  0 0 0 1 0" result="soft" />
        <feBlend in="soft" in2="SourceGraphic" mode="lighten" result="lit" />
        <feComposite in="lit" in2="SourceGraphic" operator="arithmetic" k2="0.28" k3="0.72" />
      </filter>
    </svg>
    <AbsoluteFill style={{ filter: 'url(#cinema-glow)' }}>{children}</AbsoluteFill>
  </>
);

/** The glass in front of the lens, for the anime look: bright parts glow, then a little grain and a darker edge */
export const CinemaFinish: React.FC<{ grain: string[]; children: React.ReactNode }> = ({ grain, children }) => {
  const tick = paperTick(useCurrentFrame());
  return (
    <AbsoluteFill style={{ pointerEvents: 'none' }}>
      {/* The render waits for every <Img>, and for no picture that only CSS uses */}
      {grain.map((src) => <Img key={src} src={resolveSrc(src)} style={{ display: 'none' }} />)}
      <Glow>{children}</Glow>
      <AbsoluteFill
        style={{
          backgroundImage: `url(${resolveSrc(grain[tick % grain.length])})`,
          backgroundSize: '540px 540px',
          backgroundPosition: `${(tick * 137) % 540}px ${(tick * 211) % 540}px`,
          mixBlendMode: 'multiply',
          opacity: 0.14,
        }}
      />
      <AbsoluteFill style={{ background: 'radial-gradient(ellipse 84% 74% at 50% 46%, transparent 58%, rgba(10,6,30,0.46) 100%)' }} />
    </AbsoluteFill>
  );
};

/** Cinema bars, a thin line that fills while the clip plays, and your name along the left edge. The clip's settings (FILM in src/data/storyboard.ts) switch each of them on or off */
export const FilmFrame: React.FC<{ film: FilmConfig; totalFrames: number }> = ({ film, totalFrames }) => {
  const frame = useCurrentFrame();
  const { bars = LOOKS[film.look].bars, progress = LOOKS[film.look].progress, mark } = film;
  const bar: React.CSSProperties = { position: 'absolute', left: 0, right: 0, height: BAR, background: '#07060F' };
  const done = Math.min(1, frame / Math.max(1, totalFrames - 1));
  return (
    <AbsoluteFill style={{ pointerEvents: 'none' }}>
      {mark && (
        <div
          style={{
            position: 'absolute',
            left: 8,
            top: 960,
            ...THEME.fonts.ui,
            fontSize: 24,
            lineHeight: 1.4,
            letterSpacing: 1,
            whiteSpace: 'nowrap',
            color: THEME.colors.tornWhite,
            textShadow: '0 1px 4px rgba(20,12,10,0.8)',
            opacity: 0.85,
            transform: 'rotate(-90deg) translateX(-50%)',
            transformOrigin: 'left top',
          }}
        >
          {mark}
        </div>
      )}
      {bars && <div style={{ ...bar, top: 0 }} />}
      {bars && <div style={{ ...bar, bottom: 0 }} />}
      {progress && (
        <div style={{ position: 'absolute', left: 0, bottom: bars ? BAR : 0, width: `${done * 100}%`, height: 6, background: film.look === 'anime' ? '#FFC58C' : THEME.colors.vermilion }} />
      )}
    </AbsoluteFill>
  );
};
