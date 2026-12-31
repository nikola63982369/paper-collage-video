import React from 'react';
import { AbsoluteFill } from 'remotion';
import { THEME } from '../config/theme';
import type { Mark } from '../types';
import { useLook } from '../utils/look';
import { MARK_DELAY, drawnOf, strokesOf } from '../utils/marks';
import { usePaperTime } from '../utils/motion';

/** A line drawn with a felt pen on top of the picture. It is drawn stroke by stroke, and keeps trembling a little as if redrawn by hand */
export const MarkerLine: React.FC<{ mark: Mark; seed: string }> = ({ mark, seed }) => {
  const { look, word } = useLook();
  const { pFrame, since } = usePaperTime();
  const at = since(mark.delayFrames ?? MARK_DELAY);
  if (at < 0) return null;
  const { thickness = 15, color = word ?? THEME.colors.vermilion } = mark;
  const strokes = strokesOf(mark, `${seed}-${Math.floor(Math.max(0, pFrame) / 4) % 3}`);
  const line = (stroke: string, width: number) =>
    strokes.map((d, i) => {
      const drawn = drawnOf(mark.kind, i, at);
      return drawn > 0 && <path key={i} d={d} pathLength={1} strokeDasharray={1} strokeDashoffset={1 - drawn} fill="none" stroke={stroke} strokeWidth={width} strokeLinecap="round" strokeLinejoin="round" />;
    });
  // A pale edge on paper, and a dark one at night, so the line can be read on any picture
  const [edge, shade] = look === 'anime' ? ['#22143F', 0] : [THEME.colors.tornWhite, 0.26];
  return (
    <AbsoluteFill>
      <svg viewBox="0 0 1080 1920" width="1080" height="1920" style={{ position: 'absolute', overflow: 'visible' }}>
        {shade > 0 && <g transform="translate(5 9)" opacity={shade}>{line('#1E140E', thickness + 15)}</g>}
        {line(edge, thickness + 14)}
        {line(color, thickness)}
      </svg>
    </AbsoluteFill>
  );
};
