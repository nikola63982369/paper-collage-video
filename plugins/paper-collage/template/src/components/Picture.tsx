import React, { useContext } from 'react';
import { Freeze, Img, OffthreadVideo, useCurrentFrame } from 'remotion';
import type { Drawings } from '../types';
import { CLIPS, clipFrame, isClip } from '../utils/clip';
import { drawingAt, drawingsOf } from '../utils/effects';
import { useEffectTime } from '../utils/look';
import { SceneStart, firstSeen, resolveSrc } from '../utils/motion';
import { pieceOf } from '../utils/pieceOf';

/** The file that shows right now: the picture itself, or the drawing of a series whose turn it is (null = the series is over) */
export const useDrawing = (src: string, drawings: Drawings | undefined, delayFrames = 0): string | null => {
  const frame = useCurrentFrame();
  const start = useContext(SceneStart);
  if (!drawings) return src;
  const now = drawingAt(frame - firstSeen(delayFrames, start), drawings);
  return now === null ? null : drawingsOf(src, drawings)[now - 1];
};

/** A picture, or a clip without its sound. at = how many frames the clip has been playing */
export const Shot: React.FC<{ src: string; at: number; style?: React.CSSProperties }> = ({ src, at, style }) =>
  isClip(src) ? (
    <Freeze frame={clipFrame(at, CLIPS[src]?.frames ?? Infinity, pieceOf(src)?.loop)}>
      <OffthreadVideo src={resolveSrc(src)} muted transparent={/\.webm$/i.test(src)} style={style} />
    </Freeze>
  ) : <Img src={resolveSrc(src)} style={style} />;

/** A piece: one picture, a clip that starts when the piece appears, or a series of drawings. All drawings are on the page and only one of them is visible, so none of them arrives too late */
export const Picture: React.FC<{ src: string; now: string; drawings?: Drawings; delayFrames?: number; style?: React.CSSProperties }> = ({ src, now, drawings, delayFrames = 0, style }) => {
  const { drawn } = useEffectTime();
  const start = useContext(SceneStart);
  if (!drawings) return <Shot src={src} at={drawn - firstSeen(delayFrames, start)} style={style} />;
  return (
    <>
      {drawingsOf(src, drawings).map((file) => (
        <Img key={file} src={resolveSrc(file)} style={file === now ? style : { display: 'none' }} />
      ))}
    </>
  );
};
