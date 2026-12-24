import type { Piece } from '../types';
import { DRAWN } from './drawn';

/**
 * Where every picture in the clip comes from. assets_manifest.json and CREDITS.md are made from this.
 * Library pieces (DRAWN) are ready to use. Add your own pictures below, like the example. If a name is also in the library, yours replaces it.
 *
 *   my_dish: { kind: 'fg', prompt: 'Bowl of boat noodles, high three-quarter view', from: ['my_photo'] },
 *
 * from = names of the source pictures in credits.ts. Without it, the piece counts as drawn with code
 */
export const PIECES: Record<string, Piece> = {
  ...DRAWN,
};
