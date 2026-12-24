import { THEME } from '../config/theme';
import type { SceneConfig, TransitionType } from '../types';

/** A scene whose length has been worked out */
export type TimedScene = SceneConfig & { durationSec: number };

export interface TimelineItem {
  scene: TimedScene;
  from: number;
  durationInFrames: number;
  prevTransition: TransitionType | null;
  prevTransitionFrames: number;
}

export const transitionFramesOf = (scene: SceneConfig): number =>
  scene.transitionOut === 'SMASH_CUT' ? 0 : scene.transitionFrames ?? THEME.timing.defaultTransitionFrames;

/** The flower picture that closes this scene (null = the scene doesn't end with flowers) */
export const wipeOf = (scene: SceneConfig): string | null =>
  scene.transitionOut === 'BOTANICAL_WIPE' ? (scene.wipePropSrc ?? 'assets/wipe.webp') : null;

/**
 * Puts the scenes in a row. Whip pans and zooms overlap by the length of the transition. Flowers hide the cut, so those scenes don't overlap.
 * In scenes that use beats, the middle of the transition always lands on the beat, so you can change the kind of transition without working out the times again.
 * The last scene has nothing after it, so it fills the screen until the end. If it flew out, the clip would end on an empty background
 */
export const computeTimeline = (board: SceneConfig[], beatFrames: number = THEME.timing.beatFrames) => {
  const { fps } = THEME.timing;
  const scenes = board.map((scene, index): SceneConfig =>
    index < board.length - 1 ? scene : { ...scene, transitionOut: 'SMASH_CUT' });
  let cursor = 0; // last frame of the previous scene
  let cut = 0; // the previous cut (middle of its transition). Kept with decimals, so beats that aren't whole frames don't drift
  const items = scenes.map((scene, index): TimelineItem => {
    const prev = index > 0 ? scenes[index - 1] : null;
    const prevTransitionFrames = prev ? transitionFramesOf(prev) : 0;
    const overlap = prev?.transitionOut === 'BOTANICAL_WIPE' ? 0 : prevTransitionFrames;
    const from = Math.max(0, cursor - overlap);
    const own = scene.transitionOut === 'BOTANICAL_WIPE' ? 0 : transitionFramesOf(scene);
    if (scene.beats === undefined && scene.durationSec === undefined) throw new Error(`${scene.id}: set beats or durationSec`);
    if (scene.beats === undefined) {
      cursor = from + Math.round(scene.durationSec! * fps);
      cut = cursor - own / 2;
    } else {
      cut += scene.beats * beatFrames;
      cursor = Math.round(cut + own / 2);
    }
    const durationInFrames = cursor - from;
    return {
      scene: { ...scene, durationSec: durationInFrames / fps },
      from,
      durationInFrames,
      prevTransition: prev?.transitionOut ?? null,
      prevTransitionFrames,
    };
  });
  return { items, totalFrames: cursor };
};
