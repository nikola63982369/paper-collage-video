/** Added to the end of the prompt for each kind of picture, so generated or newly taken pictures match across the clip (used for assets_manifest.json) */
export const STYLE_TOKENS = {
  bgSuffix:
    'vertical 9:16, clean empty composition, no people, no foreground hero subject, NO text, NO watermark, vintage watercolor gouache and archival travel-poster illustration, soft diffused daylight, subtle textured parchment paper grain, muted cohesive palette',
  fgCutoutSuffix:
    'single isolated subject centered with generous empty margin, flat solid pure white background #FFFFFF, crisp sharp silhouette edges, NO ground shadow, NO text, NO watermark, ultra-realistic editorial photograph with natural texture and color, soft diffused daylight from the upper left',
  propSuffix:
    'single small object, isolated on flat solid pure white background #FFFFFF, crisp sharp silhouette edges, NO shadow, NO text, NO watermark, vintage archival paper-collage cutout, soft diffused daylight from the upper left',
  wipeSuffix:
    'spanning edge to edge with no gaps, flat solid pure white background #FFFFFF, crisp sharp edges, NO shadow, NO text, NO watermark, vintage botanical field-guide illustration',
  photoSuffix: 'fills the whole frame, NO text, NO watermark, NO border, soft even daylight',
} as const;
