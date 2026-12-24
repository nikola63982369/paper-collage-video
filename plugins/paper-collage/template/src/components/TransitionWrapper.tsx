import React from 'react';
import { AbsoluteFill, Img, useCurrentFrame, useVideoConfig } from 'remotion';
import type { TransitionType } from '../types';
import {
  DirectionalBlurDef,
  WIPE_BAND,
  getTransitionIn,
  getTransitionOut,
  getWipeBand,
  resolveSrc,
} from '../utils/motion';

interface TransitionWrapperProps {
  id: string;
  transitionOut: TransitionType;
  outFrames: number;
  prevTransition: TransitionType | null;
  prevTransitionFrames: number;
  children: (sceneScale: number) => React.ReactNode;
}

/** Slides, zooms and blurs the whole scene on its way in and out, at the full 24fps so it looks smooth. Inside a scene everything runs at 12fps */
export const TransitionWrapper: React.FC<TransitionWrapperProps> = ({
  id,
  transitionOut,
  outFrames,
  prevTransition,
  prevTransitionFrames,
  children,
}) => {
  const frame = useCurrentFrame();
  const { durationInFrames } = useVideoConfig();
  const tIn = getTransitionIn(frame, prevTransition, prevTransitionFrames);
  const tOut = getTransitionOut(frame, durationInFrames, transitionOut, outFrames);
  if (!tIn.visible || !tOut.visible) return null;

  const scale = tIn.scale * tOut.scale;
  const blurX = Math.max(tIn.blurX, tOut.blurX);
  const blurY = Math.max(tIn.blurY, tOut.blurY);
  const hasBlur = blurX > 0.5 || blurY > 0.5;
  const blurId = `dir-blur-${id}`;

  return (
    <>
      {hasBlur && <DirectionalBlurDef id={blurId} blurX={blurX} blurY={blurY} />}
      <AbsoluteFill
        style={{
          transform: `translate3d(${tIn.xPercent + tOut.xPercent}%, ${tIn.yPercent + tOut.yPercent}%, 0) scale(${scale})`,
          filter: hasBlur ? `url(#${blurId})` : undefined,
        }}
      >
        {tIn.clip ? <AbsoluteFill style={{ overflow: 'hidden' }}>{children(tIn.scale)}</AbsoluteFill> : children(tIn.scale)}
      </AbsoluteFill>
    </>
  );
};

/** The strip of flowers, drawn over the old and the new scene, so the cut is always hidden */
export const BotanicalWipe: React.FC<{ src: string; frames: number }> = ({ src, frames }) => {
  const frame = useCurrentFrame();
  const { topPx, blurY } = getWipeBand(frame, frames);
  return (
    <AbsoluteFill style={{ pointerEvents: 'none' }}>
      {blurY > 0 && <DirectionalBlurDef id="dir-blur-wipe" blurX={0} blurY={blurY} />}
      <Img
        src={resolveSrc(src)}
        style={{
          position: 'absolute',
          left: -80,
          top: 0,
          width: 1240,
          height: WIPE_BAND.heightPx,
          maxWidth: 'none',
          transform: `translateY(${topPx}px)`,
          filter: blurY > 0 ? 'url(#dir-blur-wipe)' : undefined,
        }}
      />
    </AbsoluteFill>
  );
};
