import type { AudioConfig, FilmConfig, Move, SceneConfig, WrapperConfig } from '../types';
import { withSfx } from '../utils/sound';
import { computeTimeline } from '../utils/timeline';

/**
 * The storyboard of the video. Text, pictures, positions and timing are all edited here, in this one file
 * This clip shows the anime look: a hungry cat, a noodle cart and an egg. Every picture is drawn with code (art/pieces.mjs)
 *
 * Timing: 24fps, music at 96 BPM => 1 beat = 15 frames. Every cut lands on a beat
 */
export const TITLE = 'A hungry cat and a noodle cart';

export const WRAPPER_CONFIG: WrapperConfig = {
  mode: 'NONE',
  backdropSrc: 'assets/sky_night.webp',
  commentUser: 'curious viewer',
  commentText: 'You drew all of this with code?',
  replyText: 'Reply: watch this',
  promptText: 'Make a short clip\nabout a hungry cat\nin the anime look',
  checklist: ['4 scenes', 'Layers of depth', 'Sound effects'],
  badgeText: 'Prompt',
  labels: { sketch: 'sketch', camera: 'camera', layers: 'layers', text: 'words', pictures: 'pictures', sound: 'sound' },
};

export const AUDIO: AudioConfig = {
  bedSrc: 'sfx/night_air.wav', // crickets, made with code like the music (scripts/make_sounds.py)
  bedVolume: 0.3,
  musicSrc: 'sfx/music_noodles.wav', // follows the story: slow, lively, almost nothing while the egg falls, calm again
  musicVolume: 0.55,
};

/** Settings for the whole clip. look: 'paper' or 'anime' (references/layers.md in the guide shows both) */
export const FILM: FilmConfig = { look: 'anime' };

/** The frame at which the egg hits the soup, right on a beat. The word, the splash, the wobble of the bowl and the boom all start from it */
const HIT = 33;
const wobble = [{ frame: HIT, y: 0 }, { frame: HIT + 2, y: 46 }, { frame: HIT + 6, y: -14, ease: 'both' }, { frame: HIT + 10, y: 6, ease: 'both' }, { frame: HIT + 14, y: 0, ease: 'both' }] satisfies Move[];

const BOARD: SceneConfig[] = [
  // ------------------------------------------------------------------ 1. The wall, at dusk
  {
    id: 's01_wall',
    voiceover: 'It has been a long day. Hungry?',
    beats: 7,
    subtitleTop: 'It has been a long day',
    heroWord: 'HUNGRY?',
    heroWordDelay: -14, // readable from the first frame, so it also works as a cover
    camera: { scaleFrom: 1.02, scaleTo: 1.1, panXFrom: 26, panXTo: -26, panYFrom: 30, panYTo: -10 },
    bgSrc: 'assets/sky_dusk.webp',
    midgroundSrc: 'assets/clouds_dusk.webp',
    midgroundYPercent: 13.9,
    midgroundWidthPercent: 133,
    midgroundDriftX: -24,
    fgSrc: 'assets/cat_back.webp',
    fgScale: 0.685,
    fgXPercent: 48,
    fgBottomPercent: 29.4,
    fgShadow: 0.5,
    fgLife: { breath: 0.5 },
    props: [
      { id: 'skyline', src: 'assets/skyline_dusk.webp', xPercent: 50.9, yPercent: 63.5, widthPercent: 126, layer: 'back', depth: 0.22, entry: 'NONE' },
      { id: 'birds', src: 'assets/birds_1.webp', xPercent: 13, yPercent: 49, widthPercent: 27, layer: 'back', depth: 0.2, entry: 'NONE', driftX: 70, driftY: -26, drawings: { count: 4, hold: 3 } },
      { id: 'poles', src: 'assets/poles.webp', xPercent: 48, yPercent: 42, widthPercent: 131.5, layer: 'back', entry: 'NONE' },
      { id: 'wall', src: 'assets/wall.webp', xPercent: 50, yPercent: 91.2, widthPercent: 130, layer: 'mid', entry: 'NONE' },
      { id: 'tail', src: 'assets/tail_01.webp', xPercent: 76, yPercent: 75, widthPercent: 38.1, layer: 'mid', depth: 1, entry: 'NONE', drawings: { count: 16 } },
      { id: 'leaves', src: 'assets/leaves.webp', xPercent: 85, yPercent: 7, widthPercent: 62, entry: 'NONE', sway: 1.4 },
    ],
    fx: {
      light: '#FFD79A',
      haze: 0.5,
      hazeColor: '#FF9E8C',
      beams: 0.4,
      rim: 1,
      drift: { kind: 'petals' },
      flare: { atFrame: 70, xPercent: 80, yPercent: 34, frames: 26 },
    },
    transitionOut: 'WHIP_PAN_LEFT',
  },

  // ------------------------------------------------------------------ 2. The cart, at night
  {
    id: 's02_cart',
    voiceover: 'Luckily, the noodle cart is here.',
    beats: 6,
    subtitleTop: 'Luckily, the cart is here',
    heroWord: 'NOODLES',
    camera: { scaleFrom: 1, scaleTo: 1.08, panXFrom: 60, panXTo: -26 },
    bgSrc: 'assets/sky_night.webp',
    midgroundSrc: 'assets/clouds_night.webp',
    midgroundYPercent: 19.4,
    midgroundWidthPercent: 139,
    midgroundDriftX: 20,
    fgSrc: 'assets/cart.webp',
    fgScale: 0.86,
    fgXPercent: 51,
    fgBottomPercent: 20,
    fgShadow: 0.7,
    fgTexts: [{ text: 'OPEN LATE', xPercent: 50, yPercent: 74, size: 6.6, color: '#C92F48' }],
    props: [
      { id: 'skyline', src: 'assets/skyline_night.webp', xPercent: 50.9, yPercent: 65, widthPercent: 126, layer: 'back', depth: 0.22, entry: 'NONE' },
      { id: 'soi', src: 'assets/soi.webp', xPercent: 50, yPercent: 57.4, widthPercent: 124, layer: 'back', depth: 0.3, entry: 'NONE' },
      { id: 'street', src: 'assets/street.webp', xPercent: 50, yPercent: 93.5, widthPercent: 148, layer: 'mid', depth: 0.92, entry: 'NONE' },
      { id: 'cat', src: 'assets/cat_sit.webp', xPercent: 17, yPercent: 77, widthPercent: 28, depth: 1.08, entry: 'NONE', shadow: 0.6, breath: 0.5, rim: true },
    ],
    fx: {
      light: '#FFD79A',
      haze: 0.42,
      hazeColor: '#F2A08C',
      rim: 0.6,
      steam: [{ xPercent: 72, yPercent: 51, widthPercent: 26 }],
      drift: { kind: 'embers' },
    },
    transitionOut: 'ZOOM_PUSH',
  },

  // ------------------------------------------------------------------ 3. The egg
  {
    id: 's03_egg',
    voiceover: 'Plop!',
    beats: 6,
    heroWord: 'PLOP!',
    heroWordDelay: HIT,
    camera: { scaleFrom: 1, scaleTo: 1.1 },
    bgSrc: 'assets/burst.webp',
    fgSrc: 'assets/soup_bowl.webp',
    fgScale: 0.86,
    fgXPercent: 50,
    fgBottomPercent: 19,
    fgShadow: 0.7,
    fgLife: { moves: wobble },
    props: [
      { id: 'table', src: 'assets/table.webp', xPercent: 50, yPercent: 88, widthPercent: 148, layer: 'mid', depth: 0.9, entry: 'NONE' },
      { id: 'jars', src: 'assets/jars.webp', xPercent: 12, yPercent: 62, widthPercent: 36, layer: 'mid', depth: 0.93, entry: 'NONE' },
      { id: 'mat', src: 'assets/mat.webp', xPercent: 50, yPercent: 81, widthPercent: 100, layer: 'mid', depth: 0.98, entry: 'NONE' },
      { id: 'egg', src: 'assets/egg.webp', xPercent: 51.4, yPercent: 57.4, widthPercent: 20, depth: 1, entry: 'NONE', rotateDeg: -8, moves: [{ frame: 6, y: -1400, rotate: -190, scale: 1.15 }, { frame: HIT, y: 0, ease: 'in' }, ...wobble.slice(1)] },
      { id: 'splash', src: 'assets/splash_1.webp', xPercent: 51, yPercent: 47.6, widthPercent: 80, depth: 1, entry: 'NONE', delayFrames: HIT, drawings: { count: 6, after: 'gone' } },
      { id: 'lime', src: 'assets/lime.webp', xPercent: 90, yPercent: 80, widthPercent: 20, rotateDeg: 12, entry: 'NONE' },
      { id: 'spoon', src: 'assets/spoon.webp', xPercent: 14, yPercent: 86, widthPercent: 50, rotateDeg: -14, entry: 'NONE' },
      { id: 'chopsticks', src: 'assets/chopsticks.webp', xPercent: 76, yPercent: 91, widthPercent: 74, rotateDeg: -9, entry: 'NONE' },
    ],
    fx: {
      light: '#FFE0A0',
      rim: 0.8,
      speedLines: { xPercent: 50, yPercent: 55, from: 6 },
      impactAt: HIT,
      steam: [{ xPercent: 50, yPercent: 57, widthPercent: 52, strength: 0.4 }],
      flare: { atFrame: HIT + 2, xPercent: 50, yPercent: 56, frames: 18 },
      drift: { kind: 'embers', amount: 14 },
    },
    sfx: [{ src: 'sfx/splash_soup.wav', atFrame: HIT, volume: 0.45 }],
    transitionOut: 'SMASH_CUT',
  },

  // ------------------------------------------------------------------ 4. The same wall, later that night
  {
    id: 's04_full',
    voiceover: 'Full. Same wall, tomorrow night?',
    beats: 7,
    heroWord: 'FULL.',
    subtitleBottom: 'Same wall, tomorrow night?',
    subtitleBottomSize: 62,
    subtitleBottomDelay: 30,
    camera: { scaleFrom: 1.1, scaleTo: 1.02, panXFrom: -16, panXTo: 16, panYFrom: -10, panYTo: 18 },
    bgSrc: 'assets/sky_night.webp',
    midgroundSrc: 'assets/clouds_night.webp',
    midgroundYPercent: 15.7,
    midgroundWidthPercent: 135,
    midgroundDriftX: -22,
    fgSrc: 'assets/cat_full.webp',
    fgScale: 0.685,
    fgXPercent: 39.8,
    fgBottomPercent: 29.8,
    fgShadow: 0.5,
    fgLife: { breath: 0.7 },
    props: [
      { id: 'skyline', src: 'assets/skyline_night.webp', xPercent: 50.9, yPercent: 63.5, widthPercent: 126, layer: 'back', depth: 0.22, entry: 'NONE' },
      { id: 'poles', src: 'assets/poles_night.webp', xPercent: 48, yPercent: 42, widthPercent: 131.5, layer: 'back', entry: 'NONE' },
      { id: 'wall', src: 'assets/wall_night.webp', xPercent: 50, yPercent: 89.6, widthPercent: 130, layer: 'mid', entry: 'NONE' },
      { id: 'empty', src: 'assets/soup_bowl_empty.webp', xPercent: 78.5, yPercent: 63.9, widthPercent: 28, layer: 'mid', depth: 1, entry: 'NONE', shadow: 0.5, rim: true },
      { id: 'leaves', src: 'assets/leaves.webp', xPercent: 85, yPercent: 7, widthPercent: 62, entry: 'NONE', sway: 1.4 },
    ],
    fx: {
      light: '#BFD0FF',
      haze: 0.5,
      hazeColor: '#5566C4',
      beams: 0.3,
      rim: 0.9,
      drift: { kind: 'dust' },
    },
    sfx: [{ src: 'sfx/purr.wav', atFrame: 10, volume: 0.5 }],
    transitionOut: 'SMASH_CUT',
  },
];

/** The storyboard with its sound cues, worked out from what happens in each scene */
export const SCENES = computeTimeline(BOARD).items.map(({ scene, from }) => withSfx(scene, from, FILM.look));
