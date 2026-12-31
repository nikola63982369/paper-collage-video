import React from 'react';
import { Composition } from 'remotion';
import { ContactSheet, Filmstrip, SHEET_SIZE, STRIP_SIZE } from './ContactSheet';
import { loadFonts } from './config/fonts';
import { THEME } from './config/theme';
import { SCENES } from './data/storyboard';
import { MainVideo } from './MainVideo';
import { computeTimeline } from './utils/timeline';

loadFonts();

const { totalFrames } = computeTimeline(SCENES);
const common = {
  component: MainVideo,
  durationInFrames: totalFrames,
  fps: THEME.timing.fps,
  width: 1080,
  height: 1920,
};

export const RemotionRoot: React.FC = () => (
  <>
    {/* Full screen, for posting to TikTok, Reels or Shorts */}
    <Composition id="PaperCollageVideo" {...common} defaultProps={{ enableSfx: true, wrapperMode: 'NONE' as const }} />
    {/* Inside a BEFORE / AFTER frame that looks like a desk */}
    <Composition
      id="PaperCollageWorkspace"
      {...common}
      defaultProps={{ enableSfx: true, wrapperMode: 'AI_WORKSPACE' as const }}
    />
    {/* The cover and every scene in one picture, for checking by eye: npm run sheet */}
    <Composition id="ContactSheet" component={ContactSheet} durationInFrames={totalFrames} fps={THEME.timing.fps} {...SHEET_SIZE} />
    {/* Six moments of every scene, for checking what comes in when: npm run strip */}
    <Composition id="Filmstrip" component={Filmstrip} durationInFrames={totalFrames} fps={THEME.timing.fps} {...STRIP_SIZE} />
  </>
);
