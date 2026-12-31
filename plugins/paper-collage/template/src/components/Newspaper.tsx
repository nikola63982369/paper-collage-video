import React from 'react';
import { Img } from 'remotion';
import { THEME } from '../config/theme';
import type { FontRole, NewspaperConfig } from '../types';
import { emOf, stacked } from '../utils/heroSize';
import { getEntry, getPaperJitter, resolveSrc, usePaperTime } from '../utils/motion';
import { pieceOf } from '../utils/pieceOf';
import { Shot } from './Picture';

const INK = '#231F1E';

/** Font sizes and line heights (cqw = % of the sheet's width) */
interface Role { size: number; line: number; font: FontRole }
const TYPE = {
  kicker: { size: 3.6, line: 1.5, font: 'ui' },
  headline: { size: 14.6, line: 1.18, font: 'display' },
  caption: { size: 3.2, line: 1.6, font: 'ui' },
  heading: { size: 6, line: 1.36, font: 'display' },
  meta: { size: 3.9, line: 1.45, font: 'ui' },
  body: { size: 3.2, line: 1.45, font: 'ui' },
} satisfies Record<string, Role>;
const type = ({ size, line, font }: Role): React.CSSProperties => ({ ...THEME.fonts[font], fontSize: `${size}cqw`, lineHeight: line });
/** A stacked tone mark is taller than the line. Without extra room it touches the rule under the kicker */
const liftOf = (headline: string): number => (stacked(headline) ? 2.4 : 0);

/** Height left for the picture (cqw) once all the text is in place, estimated from the letter widths. The tests use it for their warning */
export const photoRoomOf = ({ kicker, headline, photoCaption, columns }: Pick<NewspaperConfig, 'kicker' | 'headline' | 'photoCaption' | 'columns'>): number => {
  const tall = (text: string | undefined, { size, line, font }: Role, width: number) =>
    (text ?? '').split('\n').reduce((n, row) => n + (row ? Math.ceil((emOf(row, font) * size) / width) : 0), 0) * size * line;
  const page = 80.8;
  const column = 38.9;
  let used = 5.4 + liftOf(headline) + tall(kicker, TYPE.kicker, page) + tall(headline, TYPE.headline, page) + tall(photoCaption, TYPE.caption, page);
  for (let i = 0; i < columns.length; i += 2)
    used += 1.9 + Math.max(...columns.slice(i, i + 2).map((c) => tall(c.heading, TYPE.heading, column) + tall(c.meta, TYPE.meta, column) + tall(c.body, TYPE.body, column)));
  return 118.4 - used;
};

/** The room between the edge of the sheet and the text, in % of the sheet's height */
const INSET = { top: 6.4, bottom: 4.4 };

/** The first and the last line of the page, and how far down the frame their middle sits (px). ratio = height of the sheet divided by its width. The tests use it to keep both clear of the app's buttons and caption */
export const edgesOf = (
  { kicker, columns, yPercent, widthPercent }: Pick<NewspaperConfig, 'kicker' | 'columns' | 'yPercent' | 'widthPercent'>,
  ratio: number,
): { text: string; y: number }[] => {
  const { heading, meta, body } = columns[columns.length - 1];
  const [last, role] = body ? [body.split('\n').pop()!, TYPE.body] : meta ? [meta, TYPE.meta] : [heading, TYPE.heading];
  const down = (cqw: number) => yPercent * 19.2 + (cqw - 50 * ratio) * widthPercent * 0.108;
  return [
    { text: kicker, y: down(INSET.top * ratio + 0.7 + (TYPE.kicker.size * TYPE.kicker.line) / 2) },
    { text: last, y: down((100 - INSET.bottom) * ratio - 0.9 - (role.size * role.line) / 2) },
  ];
};

/** Photos and backgrounds fill the frame. Cut-outs (a cup, a shop, a boat) are shown whole, so nothing gets cropped off */
export const photoFit = (src: string): 'cover' | 'contain' => (['fg', 'prop', 'wipe'].includes(pieceOf(src)?.kind ?? '') ? 'contain' : 'cover');

/** The newspaper page: the sheet is a picture, while the headline, columns and caption are live text */
export const Newspaper: React.FC<{ config: NewspaperConfig; seed: string }> = ({ config, seed }) => {
  const { fps, pFrame, since } = usePaperTime();
  const e = getEntry('SNAP_POP', since(config.delayFrames ?? 0), fps);
  if (e.opacity <= 0) return null;
  const j = getPaperJitter(pFrame, fps, seed, 0.25, 8);
  const rule = `3px solid ${INK}`;

  return (
    <div
      style={{
        position: 'absolute',
        left: `${config.xPercent}%`,
        top: `${config.yPercent}%`,
        width: `${config.widthPercent}%`,
        containerType: 'inline-size',
        transform: `translate(calc(-50% + ${j.x}px), calc(-50% + ${j.y + e.y}px)) scale(${e.scale}) rotate(${config.rotateDeg + j.rotate}deg)`,
      }}
    >
      <Img src={resolveSrc(config.sheetSrc)} style={{ display: 'block', width: '100%' }} />
      {/* 1cqw = 1% of the sheet's width, so the page scales without changing its proportions. Longer text makes the picture smaller, so the text never runs off the paper */}
      <div
        style={{
          position: 'absolute',
          left: '9.6%',
          right: '9.6%',
          top: `${INSET.top}%`,
          bottom: `${INSET.bottom}%`,
          display: 'flex',
          flexDirection: 'column',
          color: INK,
          ...THEME.fonts.ui,
        }}
      >
        <div
          style={{
            borderTop: rule,
            borderBottom: `2px solid ${INK}`,
            padding: '0.7cqw 0',
            textAlign: 'center',
            ...type(TYPE.kicker),
          }}
        >
          {config.kicker}
        </div>
        <div
          style={{
            ...type(TYPE.headline),
            textAlign: 'center',
            whiteSpace: 'pre-line',
            padding: `${0.6 + liftOf(config.headline)}cqw 0 0.4cqw`,
          }}
        >
          {config.headline}
        </div>
        <div style={{ flex: '1 1 0', minHeight: 0, display: 'flex', flexDirection: 'column', borderTop: rule, paddingTop: '1.2cqw' }}>
          <Shot
            src={config.photoSrc}
            at={since(config.delayFrames ?? 0)}
            style={{ flex: '1 1 0', minHeight: 0, width: '100%', boxSizing: 'border-box', objectFit: photoFit(config.photoSrc), border: `2px solid ${INK}` }}
          />
          <div style={{ ...type(TYPE.caption), textAlign: 'right' }}>{config.photoCaption}</div>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', columnGap: '3cqw', borderTop: rule }}>
          {config.columns.map((c, i) => (
            <div
              key={c.heading}
              style={{
                padding: '1cqw 0 0.9cqw',
                borderTop: i > 1 ? `2px solid ${INK}` : undefined,
                position: 'relative',
              }}
            >
              <div style={type(TYPE.heading)}>{c.heading}</div>
              <div style={{ ...type(TYPE.meta), fontWeight: 700, color: '#8E2A1D' }}>{c.meta}</div>
              {c.body && <div style={{ ...type(TYPE.body), fontWeight: 500, whiteSpace: 'pre-line' }}>{c.body}</div>}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
