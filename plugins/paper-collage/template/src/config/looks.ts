import type { Look, PropLayer } from '../types';

export interface LookSettings {
  /** How much of the camera move each layer follows. The farther away, the less it moves */
  depth: { background: number; midground: number; word: number; subject: number; label: number };
  propDepth: Record<PropLayer, number>;
  /** true = the camera moves on every frame. false = everything moves in steps, 12 times a second */
  smoothCamera: boolean;
  /** Pieces tremble a little, as if placed by hand */
  trembles: boolean;
  /** Color of the big word when neither the scene nor its background names one (null = red) */
  word: string | null;
  /** Color of the light when a scene doesn't name one */
  light: string;
  bars: boolean;
  progress: boolean;
}

/** The camera moves the big word with this depth in both looks, because its size is worked out with it (utils/heroSize.ts) */
const WORD = 0.85;

export const LOOKS: Record<Look, LookSettings> = {
  paper: {
    depth: { background: 0.35, midground: 0.65, word: WORD, subject: 1, label: 1.05 },
    propDepth: { back: 0.75, mid: 0.94, front: 1.25 },
    smoothCamera: false,
    trembles: true,
    word: null,
    light: '#FFF4D6',
    bars: false,
    progress: false,
  },
  anime: {
    depth: { background: 0.08, midground: 0.15, word: WORD, subject: 1, label: 1.05 },
    propDepth: { back: 0.45, mid: 0.96, front: 1.25 },
    smoothCamera: true,
    trembles: false,
    word: '#FFF3DE',
    light: '#FFD79A',
    bars: true,
    progress: true,
  },
};

/** Depth of the effects between the layers (src/components/Effects.tsx) */
export const FX_DEPTH = { haze: 0.3, beams: 0.6, speedLines: 0.7, steam: 1.02, drift: 1.65 } as const;
