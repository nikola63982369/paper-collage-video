import { createContext, useContext } from 'react';
import { useCurrentFrame } from 'remotion';
import { LOOKS } from '../config/looks';
import type { Look } from '../types';
import { usePaperTime } from './motion';

/** The look of the clip (set by Film in MainVideo.tsx) */
export const LookContext = createContext<Look>('paper');

export const useLook = () => {
  const look = useContext(LookContext);
  return { look, ...LOOKS[look] };
};

/** Time for the effects. air = beams, petals and other things that glide: every frame in the anime look. drawn = things drawn by hand, such as steam: every second frame in both looks */
export const useEffectTime = () => {
  const frame = useCurrentFrame();
  const { smoothCamera } = useLook();
  const { pFrame } = usePaperTime();
  return { air: smoothCamera ? frame : pFrame, drawn: pFrame };
};
