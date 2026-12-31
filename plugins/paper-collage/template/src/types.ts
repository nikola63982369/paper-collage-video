export type WrapperMode = 'NONE' | 'AI_WORKSPACE';

/**
 * paper = cut-out paper that moves in steps, like stop motion.
 * anime = painted skies behind drawn characters: a smooth camera, one light, haze, glow and cinema bars
 */
export type Look = 'paper' | 'anime';

/** Settings for the whole clip */
export interface FilmConfig {
  look: Look;
  bars?: boolean; // dark cinema bars along the top and the bottom (left out: only in the anime look)
  progress?: boolean; // a thin line that fills while the clip plays (left out: only in the anime look)
  mark?: string; // your name or channel, small, along the left edge
  captions?: boolean; // the words of the voiceover, which fill with color as they are said (left out: on, as soon as there is a voice)
  captionsBottom?: number; // their distance from the bottom of the screen in px (left out: right above the bottom label)
}

export type TransitionType =
  | 'WHIP_PAN_LEFT'
  | 'WHIP_PAN_RIGHT'
  | 'WHIP_PAN_UP'
  | 'WHIP_PAN_DOWN'
  | 'ZOOM_PUSH'
  | 'BOTANICAL_WIPE'
  | 'SMASH_CUT';

export type EntryAnimation =
  | 'SNAP_POP'
  | 'SLIDE_UP'
  | 'SLIDE_LEFT' // comes in from the right, moving left
  | 'SLIDE_RIGHT' // comes in from the left, moving right
  | 'DROP_DOWN'
  | 'STAMP' // drops onto the paper (number badges, price tags)
  | 'FADE'
  | 'NONE';

/** A series of drawings that plays as a small animation. src names the first file, and the others count up: tail_01.webp, tail_02.webp … */
export interface Drawings {
  count: number;
  hold?: number; // frames per drawing (default 2, which animators call "on twos")
  after?: 'loop' | 'stay' | 'gone'; // when the last drawing has been shown: start again (default), stay on it, or disappear
}

/** One point on a piece's own path, counted from the place where the piece rests. What you leave out has its resting value (0, and 1 for scale) */
export interface Move {
  frame: number;
  x?: number; // px
  y?: number;
  rotate?: number; // degrees
  scale?: number;
  ease?: 'in' | 'out' | 'both'; // how it arrives here: in = speeds up, like a fall, out = slows down, both = soft at both ends (left out: the same speed all the way)
}

/** What a character or a plant does on its own */
export interface Life {
  drawings?: Drawings;
  moves?: Move[];
  breath?: number; // how much it grows with every breath, in % of its height (0.6 is a calm animal)
  sway?: number; // degrees, for leaves and lamps in the wind
}

/** Depth of a prop: back = behind the big word, mid = in front of the word but behind the subject, front = in front of everything */
export type PropLayer = 'back' | 'mid' | 'front';

export type FontRole = 'display' | 'serifItalic' | 'ui';

/** Frame around a piece: print = a print with a white border, like a Polaroid. Works on any photo without cutting it out */
export type PieceFrame = 'print';

/** Text on a paper piece (a price, a number). It is always live text, never part of the picture */
export interface PieceText {
  text: string;
  xPercent: number; // relative to the piece itself
  yPercent: number;
  size: number; // % of the piece's width, so it scales with the piece
  color?: string;
  font?: FontRole;
  weight?: number;
  rotateDeg?: number;
}

export interface PropConfig extends Life {
  id: string;
  src: string; // a picture in public/assets/, for example "assets/lime.webp", or a clip from npm run clips
  xPercent: number; // center of the piece, relative to the screen
  yPercent: number;
  widthPercent: number;
  rotateDeg?: number;
  floatAmp?: number;
  floatSpeed?: number;
  /** Only for a raw .png (a .webp already has its edge and shadow baked in): true = torn paper edge, false = shadow only */
  tornBorder?: boolean;
  frame?: PieceFrame;
  delayFrames?: number;
  layer?: PropLayer; // default: front
  depth?: number; // parallax factor (the default depends on the layer)
  entry?: EntryAnimation; // default: SNAP_POP
  driftX?: number; // how far it drifts during the scene (px)
  driftY?: number;
  jitterIntensity?: number;
  flipX?: boolean;
  sound?: boolean; // play a pop when it enters (STAMP always has a sound)
  texts?: PieceText[];
  shadow?: number; // 0–1: a soft shadow on the ground under it
  rim?: boolean; // gets the same edge of light as the subject (fx.rim)
}

export type DriftKind = 'petals' | 'leaves' | 'dust' | 'embers' | 'snow' | 'rain' | 'scraps';

/** Light, air and effects between the layers. All of them are drawn with code, so they need no picture */
export interface SceneEffects {
  light?: string; // color of the one light in the scene, like '#FFD79A'. The haze, the beams, the edge of light, the flare and the glow around the words all use it
  lightFrom?: 'left' | 'right'; // the side it comes from (default right)
  haze?: number; // 0–1: air between the far layers and the near ones, so what is far away looks far away
  hazeColor?: string; // if left out, the color of the light
  beams?: number; // 0–1: parallel shafts of light behind the big word
  rim?: number; // 0–1: a thin edge of light on the subject, and a little light spilling over it (only in the anime look. Paper has its white edge)
  steam?: { xPercent: number; yPercent: number; widthPercent: number; strength?: number; delayFrames?: number }[]; // rises from hot food. x and y are the middle of its lower end. delayFrames = when the dish has landed
  speedLines?: { xPercent: number; yPercent: number; from?: number; to?: number; strength?: number; color?: string }; // point at the place where something hits. from and to are frames
  impactAt?: number; // the frame at which something hits: 3 high-contrast frames, a short shake and a boom. At most one hit a second, for viewers with epilepsy
  flare?: { atFrame: number; xPercent: number; yPercent: number; frames?: number }; // a flat streak of light that swells and is gone
  drift?: { kind: DriftKind; amount?: number; colors?: string[] }; // close to the lens, in front of everything
}

export interface SfxCue {
  src: string; // for example "sfx/paper_pop.wav"
  atFrame: number; // counted from the start of the scene
  volume?: number;
}

/** A paper strip with text (for example an "Illustration" label) */
export interface StickerText {
  id: string;
  text: string;
  xPercent: number;
  yPercent: number;
  size: number; // px on a 1080x1920 screen
  tone?: 'cream' | 'vermilion' | 'dark';
  font?: FontRole;
  rotateDeg?: number;
  delayFrames?: number;
}

/** A line drawn by hand over the picture: to point at something, circle it, underline a word, tick it or cross it out. All places are in % of the screen */
export type Mark = {
  id: string;
  color?: string; // if left out: red on paper, the color of the words in the anime look
  thickness?: number; // px (default 15)
  delayFrames?: number; // when the pen comes down (default 16)
  depth?: number; // parallax factor (default: that of the subject, or of the big word for an underline)
} & (
  | { kind: 'arrow'; from: [number, number]; to: [number, number]; bend?: number } // bend: how round it is, plus or minus for the side (default 0.22, 0 = straight)
  | { kind: 'underline'; from: [number, number]; to: [number, number] }
  | { kind: 'circle' | 'tick' | 'cross'; xPercent: number; yPercent: number; widthPercent: number; heightPercent?: number } // the middle and the size. A circle without a height is round
);

/** The newspaper page of a scene seen from above. All of its text is live text */
export interface NewspaperConfig {
  sheetSrc: string;
  kicker: string;
  headline: string;
  photoSrc: string;
  photoCaption: string;
  columns: { heading: string; meta: string; body?: string }[]; // add body only when the scene is long enough to read it
  xPercent: number;
  yPercent: number;
  widthPercent: number;
  rotateDeg: number;
  delayFrames?: number; // frame at which the page bounces up (default 0)
}

export interface SceneConfig {
  id: string;
  /** Length in beats of the music (1 beat = 15 frames = 0.625 seconds). Cuts then land on the beat. Set either beats or durationSec */
  beats?: number;
  durationSec?: number;
  isFlashBeat?: boolean; // a very short scene, 1 beat, that hits with a single word
  isFlatLay?: boolean; // a scene seen from above (newspaper, desk)
  voiceover: string; // the narration. Record it and run npm run voice, and the scene speaks it, with captions
  voiceDelay?: number; // frame at which the voice starts (if left out, right after the cut)
  captions?: boolean; // the words of the voice in this scene (left out: on, but not over a newspaper page, and not when the big word says the same)

  // Text
  heroWord?: string; // big word that hides behind fgSrc (1–2 words)
  heroWordColor?: string; // if left out: a color that can be read on that background (normally red, white on red or orange, yellow on a night sky)
  heroWordSize?: number; // px. If left out, the word grows to fill the safe width
  heroWordDelay?: number; // frame at which it starts to appear (negative = before the scene starts. With -14 the whole word is there from the first frame)
  heroWordYPercent?: number; // distance from the top, in % of the screen's width (1% = 10.8px)
  subtitleTop?: string; // small text on a paper strip above heroWord
  subtitleTopSize?: number; // px. If left out: 66, shrinking by itself when the text is long
  subtitleTopGap?: number; // gap to the big word (px). If left out, stacked tone marks get the room they need
  subtitleBottom?: string; // secondary text at the bottom (in front of everything)
  subtitleBottomPx?: number; // distance from the bottom edge
  subtitleBottomSize?: number; // px. If left out: 78, shrinking by itself when the text is long
  subtitleBottomDelay?: number;

  // Camera
  camera: {
    scaleFrom: number;
    scaleTo: number;
    panXFrom?: number;
    panXTo?: number;
    panYFrom?: number;
    panYTo?: number;
    rotateFrom?: number;
    rotateTo?: number;
  };

  // Layers
  bgSrc: string;
  midgroundSrc?: string; // the middle layer: clouds, a city
  midgroundDriftX?: number;
  midgroundYPercent?: number; // distance from the top, in % of the screen's width
  midgroundWidthPercent?: number;

  fgSrc?: string; // the subject
  fgScale?: number;
  fgXPercent?: number;
  fgBottomPercent?: number;
  fgRotateDeg?: number; // turns around its bottom edge (rotateDeg in props turns around the center of the piece)
  fgEntry?: EntryAnimation;
  fgTornBorder?: boolean;
  fgFrame?: PieceFrame;
  fgJitterIntensity?: number;
  fgDelay?: number;
  fgTexts?: PieceText[];
  fgShadow?: number; // 0–1: a soft shadow on the ground under it
  fgLife?: Life; // a series of drawings, a path of its own, breath

  props?: PropConfig[];
  stickers?: StickerText[];
  marks?: Mark[]; // arrows, circles and underlines, drawn by hand
  newspaper?: NewspaperConfig;

  // Light, air and effects
  fx?: SceneEffects;

  // Transition out of the scene
  transitionOut: TransitionType;
  transitionFrames?: number; // 6–10 frames, default 7 (SMASH_CUT = 0)
  wipePropSrc?: string; // the strip of flowers for BOTANICAL_WIPE

  // Sound effects are normally made from what happens in the scene (utils/sound.ts). Add more of your own here
  sfx?: SfxCue[];
}

export interface AudioConfig {
  bedSrc?: string; // the crackle of old film, under the whole clip
  bedVolume: number;
  voiceSrc?: string; // with a voice file set, the music drops to -18dB by itself
  voiceVolume?: number; // 0–1, normally 1 (npm test gives a value that works if the mix is too loud)
  musicSrc?: string; // loops by itself when the clip is longer than the music
  musicVolume: number;
  musicCredit?: string; // title, owner, license and link of music that didn't come with this kit. It goes into CREDITS.md and the texts to paste under the clip
  soundCredit?: string; // the same for a bedSrc or sfx that didn't come with this kit
  muteOnFlash?: boolean; // the music stops dead in an isFlashBeat scene
}

export interface WrapperConfig {
  mode: WrapperMode;
  backdropSrc: string;
  beforeSketchSrc?: string;
  commentUser: string;
  commentText: string;
  replyText: string;
  promptText: string;
  checklist: string[];
  badgeText?: string;
  /** Small labels inside the frame. The camera label is followed by the frame rate */
  labels: { sketch: string; camera: string; layers: string; text: string; pictures: string; sound: string };
}

// ---------------------------------------------------------------- Where pictures come from

/** bg = full-screen background, fg = subject or middle layer, prop = prop, wipe = strip of flowers, photo = picture in a frame */
export type PieceKind = 'bg' | 'fg' | 'prop' | 'wipe' | 'photo';

export interface Piece {
  kind: PieceKind;
  /** Describes only the object, in English, with no lettering in the picture. STYLE_TOKENS are added to the end */
  prompt: string;
  /** Names of the source pictures in src/data/credits.ts. Left out = drawn with code */
  from?: string[];
  /** This picture isn't the real thing the clip talks about: say what it really shows. Its scene needs an "Illustration" label (a test checks this) */
  standIn?: string;
  /** A strip of ground as wide as the screen (earth, tablecloth, hills): where the part that is solid across the full width starts and ends, as a share of the picture's height (0–1). With this set, a test makes sure its bottom edge never floats partway down the screen */
  solid?: [number, number];
  /** Blank paper: the free area for text [center x, center y, width, height], in % of the piece. With this set, a test catches text that doesn't fit */
  room?: [number, number, number, number];
  /** Background: a color for the big word that can be read on it (left out = red) */
  wordColor?: string;
  /** A clip that is shorter than its time on screen: true = it starts again, false = its last picture stands still */
  loop?: boolean;
}

/**
 * CC BY = needs a credit, CC0 / PDM = public domain, OWN = your own picture,
 * PERMISSION = used with the owner's permission, AI = made with AI.
 * Licenses with SA, NC or ND can't be used in a clip like this (they demand the same license, forbid commercial use, or forbid changes)
 */
export type License = `CC BY ${'1.0' | '2.0' | '2.5' | '3.0' | '4.0'}` | 'CC0' | 'PDM' | 'OWN' | 'PERMISSION' | 'AI';

export interface Credit {
  title: string;
  author: string;
  license: License;
  page?: string; // web page of the picture. Required for CC BY, CC0 and PDM
  website?: string; // the owner asks for their website next to their name
}
