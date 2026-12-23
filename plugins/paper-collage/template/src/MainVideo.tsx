import React, { useMemo } from 'react';
import { AbsoluteFill, Sequence, useCurrentFrame } from 'remotion';
import { DepthScene } from './components/DepthScene';
import { OuterWrapper } from './components/OuterWrapper';
import { SoundTrack } from './components/SoundTrack';
import { BotanicalWipe } from './components/TransitionWrapper';
import { THEME } from './config/theme';
import { AUDIO, SCENES, WRAPPER_CONFIG } from './data/storyboard';
import type { WrapperMode } from './types';
import { GlobalPaperSvgDefs, paperTick, resolveSrc } from './utils/motion';
import { computeTimeline, transitionFramesOf, wipeOf, type TimelineItem } from './utils/timeline';

export type MainVideoProps = {
  enableSfx: boolean;
  wrapperMode: WrapperMode;
};

const GRAIN = ['assets/grain_0.png', 'assets/grain_1.png', 'assets/grain_2.png'];

/** เนื้อกระดาษกับขอบมืดบาง ๆ ทับทุกฉาก เปลี่ยนลายทีละ 2 เฟรมให้เหมือนถ่ายกระดาษทีละภาพ */
const PaperFinish: React.FC = () => {
  const frame = useCurrentFrame();
  const tick = paperTick(frame);
  return (
    <AbsoluteFill style={{ pointerEvents: 'none' }}>
      <AbsoluteFill
        style={{
          backgroundImage: `url(${resolveSrc(GRAIN[tick % GRAIN.length])})`,
          backgroundSize: '540px 540px',
          backgroundPosition: `${(tick * 137) % 540}px ${(tick * 211) % 540}px`,
          mixBlendMode: 'multiply',
          opacity: 0.32,
        }}
      />
      <AbsoluteFill
        style={{ background: 'radial-gradient(ellipse 78% 70% at 50% 47%, rgba(30,20,14,0) 62%, rgba(30,20,14,0.30) 100%)' }}
      />
    </AbsoluteFill>
  );
};

/** ตัวหนังทั้งเรื่อง ไม่มีเสียงและไม่มีกรอบ (ContactSheet ใช้ซ้ำเพื่อดูทุกฉากในภาพเดียว) */
export const Film: React.FC<{ items: TimelineItem[] }> = ({ items }) => (
  <AbsoluteFill style={{ backgroundColor: THEME.colors.charcoal, overflow: 'hidden' }}>
    {items.map((item) => (
      <Sequence key={item.scene.id} from={item.from} durationInFrames={item.durationInFrames} name={item.scene.id}>
        <DepthScene
          scene={item.scene}
          from={item.from}
          prevTransition={item.prevTransition}
          prevTransitionFrames={item.prevTransitionFrames}
        />
      </Sequence>
    ))}
    {items.map((item) => {
      const { scene } = item;
      const wipe = wipeOf(scene);
      if (!wipe) return null;
      const n = transitionFramesOf(scene);
      const cut = item.from + item.durationInFrames;
      return (
        <Sequence key={`wipe-${scene.id}`} from={cut - Math.floor(n / 2)} durationInFrames={n + 1} name="BOTANICAL_WIPE">
          <BotanicalWipe src={wipe} frames={n} />
        </Sequence>
      );
    })}
    <PaperFinish />
  </AbsoluteFill>
);

export const MainVideo: React.FC<MainVideoProps> = ({ enableSfx, wrapperMode }) => {
  const { items } = useMemo(() => computeTimeline(SCENES), []);
  return (
    <AbsoluteFill style={{ backgroundColor: THEME.colors.charcoal }}>
      <GlobalPaperSvgDefs />
      <OuterWrapper config={{ ...WRAPPER_CONFIG, mode: wrapperMode }} items={items}>
        <Film items={items} />
      </OuterWrapper>
      {enableSfx && <SoundTrack items={items} audio={AUDIO} />}
    </AbsoluteFill>
  );
};
