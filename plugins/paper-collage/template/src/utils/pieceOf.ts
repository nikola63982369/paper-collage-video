import { PIECES } from '../data/pieces';
import type { Piece } from '../types';

/** Finds a piece by its file name ("assets/cup.webp" -> PIECES.cup). undefined for a picture that isn't registered yet */
export const pieceOf = (src: string): Piece | undefined => PIECES[src.replace(/^.*\//, '').replace(/\.\w+$/, '')];
