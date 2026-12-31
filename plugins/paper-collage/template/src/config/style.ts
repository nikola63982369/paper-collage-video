import type { Look } from '../types';

const PAPER = {
  bgSuffix:
    'vertical 9:16, clean empty composition, no people, no foreground hero subject, NO text, NO watermark, vintage watercolor gouache and archival travel-poster illustration, soft diffused daylight, subtle textured parchment paper grain, muted cohesive palette',
  fgCutoutSuffix:
    'single isolated subject centered with generous empty margin, flat solid pure white background #FFFFFF, crisp sharp silhouette edges, NO ground shadow, NO text, NO watermark, ultra-realistic editorial photograph with natural texture and color, soft diffused daylight from the upper left',
  propSuffix:
    'single small object, isolated on flat solid pure white background #FFFFFF, crisp sharp silhouette edges, NO shadow, NO text, NO watermark, vintage archival paper-collage cutout, soft diffused daylight from the upper left',
  wipeSuffix:
    'spanning edge to edge with no gaps, flat solid pure white background #FFFFFF, crisp sharp edges, NO shadow, NO text, NO watermark, vintage botanical field-guide illustration',
  photoSuffix: 'fills the whole frame, NO text, NO watermark, NO border, soft even daylight',
  clipSuffix:
    'one subject with nothing behind it (see-through background) and room on every side, crisp sharp silhouette edges, NO ground shadow, NO text, NO watermark, ultra-realistic editorial footage with natural texture and color, soft diffused daylight from the upper left',
};

const ANIME: typeof PAPER = {
  bgSuffix:
    'vertical 9:16, clean empty composition, no people, no foreground hero subject, NO text, NO watermark, hand-painted animation background in soft gouache, one low light source from the right, deep blue-violet shadows, detail and contrast that fade with distance',
  fgCutoutSuffix:
    'single isolated subject centered with generous empty margin, flat solid pure white background #FFFFFF, closed dark violet outlines of even width, flat colors with a single step of shadow on the left side, NO ground shadow, NO text, NO watermark, light from the upper right',
  propSuffix:
    'single small object, isolated on flat solid pure white background #FFFFFF, closed dark violet outlines of even width, flat colors with a single step of shadow on the left side, NO ground shadow, NO text, NO watermark, light from the upper right',
  wipeSuffix:
    'spanning edge to edge with no gaps, flat solid pure white background #FFFFFF, closed dark violet outlines, flat colors with a single step of shadow, NO shadow, NO text, NO watermark',
  photoSuffix: PAPER.photoSuffix,
  clipSuffix:
    'one subject with nothing behind it (see-through background) and room on every side, closed dark violet outlines of even width, flat colors with a single step of shadow on the left side, NO ground shadow, NO text, NO watermark, light from the upper right',
};

/** Added to the end of the prompt for each kind of picture, so generated or newly taken pictures match across the clip (used for assets_manifest.json). clipSuffix is for a cut-out that is a clip, because nothing takes the background out of a clip */
export const STYLE_TOKENS: Record<Look, typeof PAPER> = { paper: PAPER, anime: ANIME };
