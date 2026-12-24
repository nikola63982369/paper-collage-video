import { loadFont } from '@remotion/fonts';
import { staticFile } from 'remotion';

const THAI = 'U+02D7,U+0303,U+0331,U+0E01-0E5B,U+200C-200D,U+25CC';
const LATIN = 'U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+2000-200B,U+200E-206F,U+20AC,U+2122,U+2212';

/** Loads the fonts from public/fonts. Remotion waits for them before it captures the first frame */
export const loadFonts = (): void => {
  const variable = { family: 'Collage Sans', weight: '100 900', stretch: '62.5% 100%', style: 'normal' };
  const italic = { family: 'Collage Serif', weight: '600', style: 'italic' };
  void loadFont({ ...variable, url: staticFile('fonts/noto-sans-thai-thai.woff2'), unicodeRange: THAI });
  void loadFont({ ...variable, url: staticFile('fonts/noto-sans-thai-latin.woff2'), unicodeRange: LATIN });
  void loadFont({ ...italic, url: staticFile('fonts/trirong-thai-600-italic.woff2'), unicodeRange: THAI });
  void loadFont({ ...italic, url: staticFile('fonts/trirong-latin-600-italic.woff2'), unicodeRange: LATIN });
};
