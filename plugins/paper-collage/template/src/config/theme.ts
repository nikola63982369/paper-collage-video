// Anton and Instrument Serif, the usual choice for clips like this, have no Thai letters. These Thai fonts carry the same weight:
// Noto Sans Thai, condensed (62.5%) at weight 900, and Trirong italic. Both have the full English alphabet and digits
// The font files are in public/fonts, so rendering needs no internet connection
export const THEME = {
  colors: {
    vermilion: '#D93829',
    parchment: '#F2E8D5',
    parchmentDark: '#D9C7A7',
    slateBlue: '#5C7A99',
    pineGreen: '#1F3B2C',
    charcoal: '#1A1A1D', // the bottommost background of the clip (scripts/check_video.mjs uses it to find frames that weren't fully painted)
    desk: '#0E1116', // the same for the version with the BEFORE / AFTER frame
    tornWhite: '#FAF6EE',
    goldBadge: '#F4C430',
    checkGreen: '#22C55E',
    cursorBlue: '#3B82F6',
    cursorOrange: '#F97316',
  },
  fonts: {
    display: { fontFamily: '"Collage Sans"', fontStretch: '62.5%', fontWeight: 900 },
    serifItalic: { fontFamily: '"Collage Serif"', fontStyle: 'italic', fontWeight: 600 },
    ui: { fontFamily: '"Collage Sans"', fontStretch: '100%', fontWeight: 600 },
  },
  timing: {
    fps: 24,
    posterizeFps: 12,
    defaultTransitionFrames: 7,
    beatFrames: 15, // music at 96 BPM, 24fps. For other music: 24 × 60 ÷ BPM
  },
  springs: {
    SNAP_POP: { damping: 12, stiffness: 220, mass: 0.7 },
    TEXT_RISE: { damping: 16, stiffness: 170, mass: 0.9 },
    UI_SLIDE: { damping: 20, stiffness: 145, mass: 0.8 },
  },
  /** The areas that TikTok, Reels and Shorts cover with buttons and the caption. Text that matters has to stay out of them */
  safe: { top: 240, bottom: 420, right: 118, left: 50 },
} as const;
