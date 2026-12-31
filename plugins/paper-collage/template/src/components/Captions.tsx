import React, { useMemo } from 'react';
import { useCurrentFrame, useVideoConfig } from 'remotion';
import { THEME } from '../config/theme';
import { CAPTION, captionBottom, filledAt, hasCaptions, pageAt, pagesOf, widthOf } from '../utils/captions';
import { useLook } from '../utils/look';
import { usePaperTime } from '../utils/motion';
import type { TimelineItem } from '../utils/timeline';
import type { VoiceLine } from '../utils/voice';
import { PaperStrip } from './PaperText';

const INK = {
  paper: { rest: THEME.colors.charcoal, said: THEME.colors.vermilion },
  anime: { rest: '#FFF6E6', said: '#FFC861' },
};

/** The words next to each other. Each one is drawn in two halves that meet where the voice is */
const Words: React.FC<{ words: { text: string; filled: number }[]; rest: string; said: string }> = ({ words, rest, said }) => (
  <>
    {words.map(({ text, filled }, i) => (
      <span key={i} style={{ position: 'relative', display: 'inline-block', whiteSpace: 'pre' }}>
        <span style={{ color: rest, clipPath: filled > 0 ? `inset(-40% -20% -40% ${filled * 100}%)` : undefined, opacity: filled < 1 ? 1 : 0 }}>{text}</span>
        {filled > 0 && (
          <span style={{ position: 'absolute', left: 0, top: 0, color: said, clipPath: filled < 1 ? `inset(-40% ${(1 - filled) * 100}% -40% -20%)` : undefined }}>{text}</span>
        )}
      </span>
    ))}
  </>
);

/** What the voice says, one line at a time. The words fill with color as they are said */
export const Captions: React.FC<{ items: TimelineItem[]; lines: VoiceLine[]; bottom?: number }> = ({ items, lines, bottom }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const { look } = useLook();
  const { pFrame } = usePaperTime();
  const above = useMemo(() => bottom ?? captionBottom(items.map((i) => i.scene)), [items, bottom]);
  const line = lines.find(({ from, room }) => frame >= from && frame < room);
  const pages = useMemo(() => {
    const scene = items.find((i) => i.scene.id === line?.id)?.scene;
    return line && scene && hasCaptions(scene, line.voice) ? pagesOf(line.voice) : [];
  }, [items, line]);
  const page = line && pageAt(pages, (frame - line.from) / fps);
  if (!line || !page) return null;

  const now = ((look === 'paper' ? Math.max(pFrame, line.from) : frame) - line.from) / fps;
  const words = page.words.map((w, i) => ({ text: i ? w.text : w.text.trimStart(), filled: filledAt(w, now) }));
  const size = Math.floor(CAPTION.size * Math.min(1, CAPTION.widest / widthOf(page.words)));
  const place: React.CSSProperties = { position: 'absolute', left: 0, right: 0, bottom: above, display: 'flex', justifyContent: 'center' };
  const number = pages.indexOf(page);

  if (look === 'paper')
    return (
      <div style={place}>
        {/* Every line is a new strip of paper, laid down a little differently */}
        <PaperStrip seed={`${line.id}-caption${number}`} size={size} tone="cream" rotateDeg={number % 2 ? 0.7 : -0.6} delayFrames={-60}>
          <Words words={words} {...INK.paper} />
        </PaperStrip>
      </div>
    );
  const text: React.CSSProperties = { ...THEME.fonts.display, fontSize: size, lineHeight: 1.66, whiteSpace: 'nowrap' };
  return (
    <div style={place}>
      <div style={{ position: 'relative' }}>
        {/* The dark outline is one layer below all the words. With an outline of its own, each word would cover the end of the one before */}
        <div style={{ ...text, position: 'absolute', inset: 0, WebkitTextStroke: `${size * 0.17}px #160C38`, strokeLinejoin: 'round', textShadow: '0 3px 14px rgba(12,6,36,0.55)' }}>
          <Words words={words.map((w) => ({ ...w, filled: 0 }))} rest="#160C38" said="#160C38" />
        </div>
        <div style={{ ...text, position: 'relative' }}>
          <Words words={words} {...INK.anime} />
        </div>
      </div>
    </div>
  );
};
