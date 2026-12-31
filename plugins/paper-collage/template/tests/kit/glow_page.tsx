import React from 'react';
import { AbsoluteFill, Composition, registerRoot } from 'remotion';
import { CinemaFinish } from '../../src/components/FilmFrame';

/** The test picture of glow.test.mjs: a white band across a black screen, behind the glass of the anime look */
const Band: React.FC = () => (
  <AbsoluteFill style={{ background: '#000' }}>
    <CinemaFinish grain={['assets/grain_0.png']}>
      <div style={{ position: 'absolute', top: 900, width: '100%', height: 400, background: '#fff' }} />
    </CinemaFinish>
  </AbsoluteFill>
);

registerRoot(() => <Composition id="Band" component={Band} durationInFrames={1} fps={24} width={1080} height={1920} />);
