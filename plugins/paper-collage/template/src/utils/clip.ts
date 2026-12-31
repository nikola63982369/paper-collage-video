import CLIP_FILES from '../data/clips.json';

/** What npm run clips saves for a clip: how long it is, at 24 frames a second, its size, and the second of the original it starts at */
export interface Clip {
  frames: number;
  width: number;
  height: number;
  from?: number;
}
export const CLIPS: Record<string, Clip> = CLIP_FILES;

/** A layer can be a clip instead of a picture. A .webm can have see-through parts */
export const isClip = (src: string): boolean => /\.(mp4|webm)$/i.test(src);

/** Which of its frames a clip shows after it has been playing for this long. After its end it stands still on the last one, or starts again with loop */
export const clipFrame = (at: number, frames: number, loop = false): number => (loop ? Math.max(0, at) % frames : Math.min(Math.max(0, at), frames - 1));
