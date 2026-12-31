import React from 'react';
import { interpolate, useCurrentFrame, useVideoConfig } from 'remotion';
import { THEME } from '../config/theme';
import type { EntryAnimation, Life, PieceFrame, PieceText } from '../types';
import { isClip } from '../utils/clip';
import { drawingsOf, moveAt } from '../utils/effects';
import { useLook } from '../utils/look';
import { edgeFilter, getEntry, getPaperJitter, usePaperTime } from '../utils/motion';
import { GroundShadow, Rim } from './Effects';
import { Picture, Shot, useDrawing } from './Picture';

interface PaperPieceProps extends Life {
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
  shadow?: number; // 0–1: on the ground under it
  rim?: Omit<React.ComponentProps<typeof Rim>, 'src' | 'flipX'>; // edge of light
}

/** Print with a white border. The bottom border is a little wider, like a print from a photo shop */
const PRINT: React.CSSProperties = {
  boxSizing: 'border-box',
  padding: '3.4cqw 3.4cqw 5cqw',
  backgroundColor: THEME.colors.tornWhite,
  boxShadow: '3px 5px 6px rgba(30,20,14,0.30), 9px 17px 26px rgba(30,20,14,0.30)',
};

/** One cut-out piece: it enters, trembles as if placed by hand, floats slightly, and can carry live text with it. It can also be a series of drawings, follow a path of its own, breathe or sway */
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
  jitterIntensity,
  floatAmp = 0,
  floatSpeed = 3.2,
  driftX = 0,
  driftY = 0,
  tornBorder,
  frame,
  texts,
  smooth = false,
  drawings,
  moves,
  breath = 0,
  sway = 0,
  shadow,
  rim,
}) => {
  const { durationInFrames } = useVideoConfig();
  const frameNow = useCurrentFrame();
  const { look, smoothCamera, trembles } = useLook();
  const { fps, pFrame, since } = usePaperTime(smooth);
  const now = useDrawing(src, drawings, delayFrames);
  const e = getEntry(entry, since(delayFrames), fps);
  if (e.opacity <= 0 || !now) return null;

  // What glides past the camera glides as smoothly as the camera does. What a piece does by itself moves in steps of 2 frames
  const gliding = smoothCamera ? frameNow : pFrame;
  const progress = interpolate(gliding, [0, durationInFrames], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });
  const move = moveAt(gliding, moves);
  const jitter = getPaperJitter(pFrame, fps, seed, jitterIntensity ?? (trembles ? 0.7 : 0), 8);
  const float = floatAmp === 0 ? 0 : Math.sin((pFrame / fps) * floatSpeed + xPercent) * floatAmp;
  const x = e.x + driftX * progress + jitter.x + move.x;
  const y = e.y + driftY * progress + float + jitter.y + move.y;
  const anchored = bottomPercent !== undefined;
  const box: React.CSSProperties = {
    position: 'absolute',
    left: `${xPercent}%`,
    ...(anchored ? { bottom: `${bottomPercent}%` } : { top: `${yPercent ?? 50}%` }),
    width: `${widthPercent}%`,
    containerType: 'inline-size',
  };
  const picture = (
    <>
      <Picture
        src={src}
        now={now}
        drawings={drawings}
        delayFrames={delayFrames}
        style={{
          display: 'block',
          width: '100%',
          height: 'auto',
          transform: flipX ? 'scaleX(-1)' : undefined,
          ...(frame === 'print' ? PRINT : {}),
        }}
      />
      {rim && frame !== 'print' && !isClip(now) && <Rim {...rim} src={now} flipX={flipX} />} {/* the edge is cut out of a picture, and a clip can't be a mask */}
    </>
  );
  // One breath takes about 3 seconds. A leaf or a lamp in the upper half hangs, so it sways from its top. Everything else stands, and moves from its foot
  const own = Math.sin((pFrame / fps) * 2.1 + xPercent);
  const hangs = !anchored && (yPercent ?? 50) < 50;

  const piece = (
    <div
      style={{
        ...box,
        opacity: e.opacity,
        filter: frame ? undefined : edgeFilter(src, tornBorder, look),
        transformOrigin: anchored ? 'center bottom' : 'center center',
        transform: `translate3d(calc(-50% + ${x}px), calc(${anchored ? '0%' : '-50%'} + ${y}px), 0) scale(${e.scale * move.scale}) rotate(${rotateDeg + e.rotate + jitter.rotate + move.rotate}deg)`,
      }}
    >
      {breath || sway ? (
        <div
          style={{
            position: 'relative',
            transformOrigin: hangs ? 'center top' : 'center bottom',
            transform: `rotate(${own * sway}deg) scale(${1 - (own * breath) / 250}, ${1 + (own * breath) / 100})`,
          }}
        >
          {picture}
        </div>
      ) : picture}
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
  if (!shadow) return piece;
  return (
    <>
      {/* A copy that can't be seen gives this box the height of the picture, so the shadow stays on the ground while the piece moves */}
      <div style={{ ...box, opacity: e.opacity, transform: `translate3d(calc(-50% + ${x}px), ${anchored ? '0%' : '-50%'}, 0)` }}>
        <Shot src={drawingsOf(src, drawings)[0]} at={0} style={{ display: 'block', width: '100%', height: 'auto', visibility: 'hidden' }} />
        <GroundShadow strength={shadow} height={-y} />
      </div>
      {piece}
    </>
  );
};
