import React from 'react';
import { AbsoluteFill, Freeze } from 'remotion';
import { THEME } from './config/theme';
import { SCENES } from './data/storyboard';
import { Film } from './MainVideo';
import { GlobalPaperSvgDefs } from './utils/motion';
import { computeTimeline, transitionFramesOf, type TimelineItem } from './utils/timeline';

const COLUMNS = 3;
const CELL = { width: 480, picture: 853, label: 47, gap: 16 } as const;

export const SHEET_SIZE = {
  width: COLUMNS * (CELL.width + CELL.gap) + CELL.gap,
  height: Math.ceil(SCENES.length / COLUMNS) * (CELL.picture + CELL.label + CELL.gap) + CELL.gap,
};

/** The moment when every piece of the scene has landed and the transition out hasn't started */
const calmFrame = ({ from, durationInFrames, scene }: TimelineItem): number =>
  from + durationInFrames - transitionFramesOf(scene) - 3;

/** Every scene in one picture, for checking by eye before the real render: npm run sheet, then open out/sheet.jpg */
export const ContactSheet: React.FC = () => {
  const { items } = computeTimeline(SCENES);
  return (
    <AbsoluteFill style={{ backgroundColor: '#2B2B2F', ...THEME.fonts.ui, color: '#FFFFFF' }}>
      <GlobalPaperSvgDefs />
      {items.map((item, i) => {
        const at = calmFrame(item);
        return (
          <div
            key={item.scene.id}
            style={{
              position: 'absolute',
              left: CELL.gap + (i % COLUMNS) * (CELL.width + CELL.gap),
              top: CELL.gap + Math.floor(i / COLUMNS) * (CELL.picture + CELL.label + CELL.gap),
              width: CELL.width,
            }}
          >
            <div style={{ height: CELL.label, fontSize: 25, lineHeight: `${CELL.label}px`, whiteSpace: 'nowrap', overflow: 'hidden' }}>
              {item.scene.id} · frame {at}
            </div>
            <div style={{ position: 'relative', width: CELL.width, height: CELL.picture, overflow: 'hidden' }}>
              <div
                style={{ position: 'absolute', width: 1080, height: 1920, transform: `scale(${CELL.width / 1080})`, transformOrigin: 'top left' }}
              >
                <Freeze frame={at}>
                  <Film items={items} />
                </Freeze>
              </div>
            </div>
          </div>
        );
      })}
    </AbsoluteFill>
  );
};
