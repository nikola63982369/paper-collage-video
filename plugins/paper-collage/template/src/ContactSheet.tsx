import React from 'react';
import { AbsoluteFill, Freeze } from 'remotion';
import { THEME } from './config/theme';
import { SCENES } from './data/storyboard';
import { Film } from './MainVideo';
import { GlobalPaperSvgDefs } from './utils/motion';
import { computeTimeline, transitionFramesOf, type TimelineItem } from './utils/timeline';

const COLUMNS = 3;
const CELL = { width: 480, picture: 853, label: 47, gap: 16 } as const;

interface Place {
  left: number;
  top: number;
  width: number;
  height: number;
}

/** The cover, then every scene at the moment when all its pieces have landed and the transition out hasn't started */
export const tilesOf = (items: TimelineItem[]): { name: string; frame: number }[] => [
  { name: 'cover', frame: 0 },
  ...items.map(({ from, durationInFrames, scene }) => ({ name: scene.id, frame: from + durationInFrames - transitionFramesOf(scene) - 3 })),
];

export const placeOf = (i: number): Place => ({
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

/** Six moments of a scene: just after it arrives, three on the way, when everything is in place, and the last one before it's gone (or halfway through its transition) */
export const momentsOf = ({ from, durationInFrames, prevTransitionFrames, scene }: TimelineItem): number[] => {
  const n = transitionFramesOf(scene);
  const end = from + durationInFrames;
  const first = from + prevTransitionFrames;
  const settled = Math.max(first, end - n - 3);
  const last = scene.transitionOut === 'BOTANICAL_WIPE' ? end - 1 : end - Math.max(1, Math.ceil(n / 2));
  return [...new Set([...[0, 0.12, 0.3, 0.6, 1].map((p) => Math.round(first + (settled - first) * p)), last])];
};

const STRIP = { scenesPerRow: 2, moments: 6, width: 190, picture: 338, label: 28, gap: 8, between: 24 } as const;
const BLOCK = { width: STRIP.moments * (STRIP.width + STRIP.gap) + STRIP.between, height: STRIP.label + STRIP.picture + STRIP.between };

export const stripPlaceOf = (scene: number, moment: number): Place => ({
  left: STRIP.between + (scene % STRIP.scenesPerRow) * BLOCK.width + moment * (STRIP.width + STRIP.gap),
  top: STRIP.between + Math.floor(scene / STRIP.scenesPerRow) * BLOCK.height,
  width: STRIP.width,
  height: STRIP.label + STRIP.picture,
});

export const stripSizeOf = (scenes: number) => ({
  width: STRIP.between + Math.min(scenes, STRIP.scenesPerRow) * BLOCK.width,
  height: STRIP.between + Math.ceil(scenes / STRIP.scenesPerRow) * BLOCK.height,
});
export const STRIP_SIZE = stripSizeOf(SCENES.length);

/** One frame of the clip, shrunk */
const Tile: React.FC<{ name: string; frame: number; place: Place; picture: number; fontSize: number; items: TimelineItem[] }> = ({ name, frame, place, picture, fontSize, items }) => (
  <div style={{ position: 'absolute', ...place }}>
    <div style={{ height: place.height - picture, fontSize, lineHeight: `${place.height - picture}px`, whiteSpace: 'nowrap', overflow: 'hidden' }}>{name}</div>
    <div style={{ position: 'relative', width: place.width, height: picture, overflow: 'hidden' }}>
      <div style={{ position: 'absolute', width: 1080, height: 1920, transform: `scale(${place.width / 1080})`, transformOrigin: 'top left' }}>
        <Freeze frame={frame}>
          <Film items={items} />
        </Freeze>
      </div>
    </div>
  </div>
);

const Sheet: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <AbsoluteFill style={{ backgroundColor: '#2B2B2F', ...THEME.fonts.ui, color: '#FFFFFF' }}>
    <GlobalPaperSvgDefs />
    {children}
  </AbsoluteFill>
);

/** The cover and every scene in one picture, for checking by eye before the real render: npm run sheet, then open out/sheet.jpg */
export const ContactSheet: React.FC = () => {
  const { items } = computeTimeline(SCENES);
  return (
    <Sheet>
      {tilesOf(items).map(({ name, frame }, i) => (
        <Tile key={frame} name={`${name} · frame ${frame}`} frame={frame} place={placeOf(i)} picture={CELL.picture} fontSize={25} items={items} />
      ))}
    </Sheet>
  );
};

/** Six moments of every scene, for checking what comes in when: npm run strip, then open out/strip.jpg */
export const Filmstrip: React.FC = () => {
  const { items } = computeTimeline(SCENES);
  return (
    <Sheet>
      {items.flatMap((item, scene) =>
        momentsOf(item).map((frame, i) => (
          <Tile key={frame} name={i ? String(frame) : `${frame} · ${item.scene.id}`} frame={frame} place={stripPlaceOf(scene, i)} picture={STRIP.picture} fontSize={17} items={items} />
        )))}
    </Sheet>
  );
};
