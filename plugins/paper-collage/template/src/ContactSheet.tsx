import React from 'react';
import { AbsoluteFill, Freeze } from 'remotion';
import { THEME } from './config/theme';
import { SCENES } from './data/storyboard';
import { Film } from './MainVideo';
import { GlobalPaperSvgDefs } from './utils/motion';
import { computeTimeline, transitionFramesOf, type TimelineItem } from './utils/timeline';

const COLUMNS = 3;
const CELL = { width: 480, picture: 853, label: 47, gap: 16 } as const;

/** The cover, then every scene at the moment when all its pieces have landed and the transition out hasn't started */
export const tilesOf = (items: TimelineItem[]): { name: string; frame: number }[] => [
  { name: 'cover', frame: 0 },
  ...items.map(({ from, durationInFrames, scene }) => ({ name: scene.id, frame: from + durationInFrames - transitionFramesOf(scene) - 3 })),
];

export const placeOf = (i: number) => ({
  left: CELL.gap + (i % COLUMNS) * (CELL.width + CELL.gap),
  top: CELL.gap + Math.floor(i / COLUMNS) * (CELL.label + CELL.picture + CELL.gap),
  width: CELL.width,
  height: CELL.label + CELL.picture,
});

export const sheetSizeOf = (tiles: number) => ({
  width: COLUMNS * (CELL.width + CELL.gap) + CELL.gap,
  height: Math.ceil(tiles / COLUMNS) * (CELL.label + CELL.picture + CELL.gap) + CELL.gap,
});
export const SHEET_SIZE = sheetSizeOf(tilesOf(computeTimeline(SCENES).items).length);

/** The cover and every scene in one picture, for checking by eye before the real render: npm run sheet, then open out/sheet.jpg */
export const ContactSheet: React.FC = () => {
  const { items } = computeTimeline(SCENES);
  return (
    <AbsoluteFill style={{ backgroundColor: '#2B2B2F', ...THEME.fonts.ui, color: '#FFFFFF' }}>
      <GlobalPaperSvgDefs />
      {tilesOf(items).map(({ name, frame }, i) => (
        <div key={frame} style={{ position: 'absolute', ...placeOf(i) }}>
          <div style={{ height: CELL.label, fontSize: 25, lineHeight: `${CELL.label}px`, whiteSpace: 'nowrap', overflow: 'hidden' }}>
            {name} · frame {frame}
          </div>
          <div style={{ position: 'relative', width: CELL.width, height: CELL.picture, overflow: 'hidden' }}>
            <div style={{ position: 'absolute', width: 1080, height: 1920, transform: `scale(${CELL.width / 1080})`, transformOrigin: 'top left' }}>
              <Freeze frame={frame}>
                <Film items={items} />
              </Freeze>
            </div>
          </div>
        </div>
      ))}
    </AbsoluteFill>
  );
};
