import React from 'react';
import { Composition } from 'remotion';
import { ContactSheet, SHEET_SIZE } from './ContactSheet';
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
    {/* เต็มจอ เหมาะกับโพสต์ลง TikTok / Reels / Shorts */}
    <Composition id="PaperCollageVideo" {...common} defaultProps={{ enableSfx: true, wrapperMode: 'NONE' as const }} />
    {/* อยู่ในกรอบ BEFORE / AFTER แบบโต๊ะทำงาน */}
    <Composition
      id="PaperCollageWorkspace"
      {...common}
      defaultProps={{ enableSfx: true, wrapperMode: 'AI_WORKSPACE' as const }}
    />
    {/* ทุกฉากในภาพเดียว ไว้ตรวจด้วยตา: npm run sheet */}
    <Composition id="ContactSheet" component={ContactSheet} durationInFrames={totalFrames} fps={THEME.timing.fps} {...SHEET_SIZE} />
  </>
);
