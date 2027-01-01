import React from 'react';
import { AbsoluteFill, Composition, registerRoot } from 'remotion';
import { HeroWord } from '../../src/components/PaperText';

/** The test picture of heading.test.mjs: a big word on black, with or without a label above it. With a delay of 4 the word shows one picture before the label does */
const Heading: React.FC<{ label?: string }> = ({ label }) => (
  <AbsoluteFill style={{ background: '#000' }}>
    <HeroWord
      scene={{ id: 'heading', durationSec: 3, bgSrc: 'assets/bg_day.webp', camera: { scaleFrom: 1, scaleTo: 1 }, transitionOut: 'SMASH_CUT', heroWord: 'Paper', heroWordSize: 240, heroWordDelay: 4, subtitleTop: label }}
    />
  </AbsoluteFill>
);

registerRoot(() => <Composition id="Heading" component={Heading} durationInFrames={72} fps={24} width={1080} height={1920} />);
