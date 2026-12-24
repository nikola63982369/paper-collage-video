import React from 'react';
import { Img, interpolate, useVideoConfig } from 'remotion';
import { THEME } from '../config/theme';
import type { EntryAnimation, PieceFrame, PieceText } from '../types';
import { edgeFilter, getEntry, getPaperJitter, resolveSrc, usePaperTime } from '../utils/motion';

interface PaperPieceProps {
  seed: string;
  src: string;
  xPercent: number;
  yPercent?: number; // vertical center
  bottomPercent?: number; // or measured from the bottom edge (the subject)
  widthPercent: number;
  rotateDeg?: number;
  flipX?: boolean;
  entry: EntryAnimation;
  delayFrames?: number;
  jitterIntensity?: number;
  floatAmp?: number;
  floatSpeed?: number;
  driftX?: number;
  driftY?: number;
  tornBorder?: boolean;
  frame?: PieceFrame;
  texts?: PieceText[];
  smooth?: boolean; // flash beat: every frame, no holding
}

/** Print with a white border. The bottom border is a little wider, like a print from a photo shop */
const PRINT: React.CSSProperties = {
  boxSizing: 'border-box',
  padding: '3.4cqw 3.4cqw 5cqw',
  backgroundColor: THEME.colors.tornWhite,
  boxShadow: '3px 5px 6px rgba(30,20,14,0.30), 9px 17px 26px rgba(30,20,14,0.30)',
};

/** One cut-out paper piece: it enters, trembles as if placed by hand, floats slightly, and can carry live text with it */
export const PaperPiece: React.FC<PaperPieceProps> = ({
  seed,
  src,
  xPercent,
  yPercent,
  bottomPercent,
  widthPercent,
  rotateDeg = 0,
  flipX = false,
  entry,
  delayFrames = 0,
  jitterIntensity = 0.7,
  floatAmp = 0,
  floatSpeed = 3.2,
  driftX = 0,
  driftY = 0,
  tornBorder,
  frame,
  texts,
  smooth = false,
}) => {
  const { durationInFrames } = useVideoConfig();
  const { fps, pFrame, since } = usePaperTime(smooth);
  const e = getEntry(entry, since(delayFrames), fps);
  if (e.opacity <= 0) return null;

  const progress = interpolate(pFrame, [0, durationInFrames], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });
  const jitter = getPaperJitter(pFrame, fps, seed, jitterIntensity, 8);
  const float = floatAmp === 0 ? 0 : Math.sin((pFrame / fps) * floatSpeed + xPercent) * floatAmp;
  const x = e.x + driftX * progress + jitter.x;
  const y = e.y + driftY * progress + float + jitter.y;
  const anchored = bottomPercent !== undefined;

  return (
    <div
      style={{
        position: 'absolute',
        left: `${xPercent}%`,
        ...(anchored ? { bottom: `${bottomPercent}%` } : { top: `${yPercent ?? 50}%` }),
        width: `${widthPercent}%`,
        containerType: 'inline-size',
        opacity: e.opacity,
        filter: frame ? undefined : edgeFilter(src, tornBorder),
        transformOrigin: anchored ? 'center bottom' : 'center center',
        transform: `translate3d(calc(-50% + ${x}px), calc(${anchored ? '0%' : '-50%'} + ${y}px), 0) scale(${e.scale}) rotate(${rotateDeg + e.rotate + jitter.rotate}deg)`,
      }}
    >
      <Img
        src={resolveSrc(src)}
        style={{
          display: 'block',
          width: '100%',
          height: 'auto',
          transform: flipX ? 'scaleX(-1)' : undefined,
          ...(frame === 'print' ? PRINT : {}),
        }}
      />
      {texts?.map((t) => (
        <div
          key={`${t.text}-${t.xPercent}-${t.yPercent}`}
          style={{
            position: 'absolute',
            left: `${t.xPercent}%`,
            top: `${t.yPercent}%`,
            transform: `translate(-50%, -50%) rotate(${t.rotateDeg ?? 0}deg)`,
            ...THEME.fonts[t.font ?? 'display'],
            ...(t.weight ? { fontWeight: t.weight } : {}),
            fontSize: `${t.size}cqw`,
            lineHeight: 1.25,
            textAlign: 'center',
            whiteSpace: 'pre',
            color: t.color ?? THEME.colors.charcoal,
          }}
        >
          {t.text}
        </div>
      ))}
    </div>
  );
};
