import { THEME } from '../config/theme';
import type { AudioConfig, EntryAnimation, Look, SfxCue } from '../types';
import { MARK_DELAY } from './marks';
import { CONTACT, firstSeen } from './motion';
import { transitionFramesOf, type TimedScene, type TimelineItem } from './timeline';
import type { VoiceLine } from './voice';

export const HERO_DELAY = 5;
export const LABEL_DELAY = 13;
export const STICKER_DELAY = 14;

/** The sounds of each look: when something lands or a label comes in, when the big word appears, when something is stamped on, when something hits, and when a line is drawn */
export const SOUNDS: Record<Look, { land: string; word: string; stamp: string; hit: string; pen: string }> = {
  paper: { land: 'paper_pop', word: 'click_tick', stamp: 'thud_soft', hit: 'impact_boom', pen: 'pen_stroke' },
  anime: { land: 'plate_slide', word: 'chime_soft', stamp: 'thud_soft', hit: 'impact_boom', pen: 'pen_stroke' },
};

/**
 * Builds the sound cues from what happens in the scene. Change a piece's delay and its sound moves with it, landing on the frame where the piece reaches the paper.
 * Position and level of the transition sounds follow the spec (whip 3 frames before the start, zoom 5, flowers 2)
 * start = the frame at which the scene begins on the overall timeline
 */
export const withSfx = (scene: TimedScene, start: number, look: Look = 'paper'): TimedScene => {
  const { land, word, stamp, hit, pen } = SOUNDS[look];
  const frames = Math.round(scene.durationSec * THEME.timing.fps);
  const cues: SfxCue[] = [];
  // Several pieces landing together: the same sound on the same frame plays once, at the louder level. Stacked copies would clip
  const add = (name: string, atFrame: number, volume: number) => {
    const src = `sfx/${name}.wav`;
    const same = cues.find((c) => c.src === src && c.atFrame === atFrame);
    if (same) same.volume = Math.max(same.volume ?? 0, volume);
    else cues.push({ src, atFrame, volume });
  };
  const seen = (delay: number) => Math.max(0, scene.isFlashBeat ? delay : firstSeen(delay, start));
  const lands = (delay: number, entry: EntryAnimation = 'STAMP') => seen(delay) + (CONTACT[entry] ?? 0);

  if (scene.fgSrc && scene.fgEntry && scene.fgEntry !== 'NONE') {
    const at = lands(scene.fgDelay ?? 0, scene.fgEntry);
    if (scene.isFlashBeat) add(stamp, at, 0.65);
    add(land, at, scene.isFlashBeat ? 0.3 : 0.5); // in a flash scene the stamp leads
  }
  if (scene.newspaper) add(land, seen(scene.newspaper.delayFrames ?? 0), 0.5);
  const heroAt = scene.heroWordDelay ?? HERO_DELAY;
  if (scene.heroWord && heroAt >= 0) add(word, seen(heroAt), 0.35);
  for (const p of scene.props ?? []) {
    if (p.entry === 'STAMP') add(stamp, lands(p.delayFrames ?? 6), 0.5);
    else if (p.sound) add(land, lands(p.delayFrames ?? 6, p.entry), 0.32);
  }
  // Stickers and the bottom label have a sound, except small stickers such as the "Illustration" label
  for (const s of scene.stickers ?? []) if (s.size >= 40) add(land, lands(s.delayFrames ?? STICKER_DELAY), 0.36);
  if (scene.subtitleBottom) add(land, lands(scene.subtitleBottomDelay ?? LABEL_DELAY), 0.42);
  for (const m of scene.marks ?? []) add(pen, seen(m.delayFrames ?? MARK_DELAY), 0.45);
  if (scene.fx?.impactAt !== undefined) add(hit, scene.fx.impactAt, 0.7);

  const n = transitionFramesOf(scene);
  if (scene.transitionOut.startsWith('WHIP_PAN')) add('whoosh_fast', frames - n - 3, 0.65);
  if (scene.transitionOut === 'ZOOM_PUSH') add('riser_whoosh', frames - n - 5, 0.7);
  if (scene.transitionOut === 'BOTANICAL_WIPE') add('paper_rustle', frames - Math.floor(n / 2) - 2, 0.6);

  return { ...scene, sfx: [...cues, ...(scene.sfx ?? [])].sort((a, b) => a.atFrame - b.atFrame) };
};

const UNDER_VOICE = 0.126; // -18dB, under the voiceover

/** Level of the sound effects: half when there is a voiceover, so speech stays clear and the voice can be loud without clipping */
export const sfxVolumeOf = (cue: SfxCue, audio: AudioConfig, lines: VoiceLine[] = []): number =>
  (cue.volume ?? 0.6) * (audio.voiceSrc || lines.length ? 0.5 : 1);

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));

/** Big sounds the music makes room for, and the frame where each one peaks, counted from the start of its file (tests/sound.test.mjs compares this with the real files) */
export const LOUD_SFX: Record<string, number> = {
  'sfx/whoosh_fast.wav': 6.5,
  'sfx/riser_whoosh.wav': 9,
  'sfx/paper_rustle.wav': 7,
  'sfx/thud_soft.wav': 0,
  'sfx/impact_boom.wav': 0,
};
const DUCK = 0.5; // the music drops to half where a big sound peaks, and is back to full within 8 frames

const [DOWN, UP] = [8, 14]; // frames the music takes to go down before someone speaks, and to come back up
const SHORT_PAUSE = 34; // in a shorter pause between two lines it stays down

/** 1 while someone speaks, 0 when the music can play at its full level, and in between on the way */
const speakingAt = (frame: number, lines: VoiceLine[]): number =>
  Math.max(0, ...lines.map(({ from, to }, i) => {
    const next = lines[i + 1];
    const until = next && next.from - to < SHORT_PAUSE ? next.from : to;
    return clamp01(frame < from ? 1 - (from - frame) / DOWN : 1 - (frame - until) / UP);
  }));

/** Music level at one frame: makes room for big sounds at the cuts, stops dead in a flash scene, stays low under a voiceover, and fades out over the last 10 frames */
export const musicVolumeAt = (frame: number, items: TimelineItem[], audio: AudioConfig, lines: VoiceLine[] = []): number => {
  const last = items[items.length - 1];
  const fadeOut = clamp01((last.from + last.durationInFrames - frame) / 10);
  const flash = items.find(({ scene, from, durationInFrames }) => scene.isFlashBeat && frame >= from && frame < from + durationInFrames);
  if (audio.muteOnFlash && flash) return 0;
  let near = 0;
  for (const { scene, from } of items)
    for (const cue of scene.sfx ?? []) {
      const peak = LOUD_SFX[cue.src];
      if (peak !== undefined) near = Math.max(near, clamp01(1.6 - Math.abs(frame - from - cue.atFrame - peak) / 5));
    }
  const under = Math.min(UNDER_VOICE, audio.musicVolume);
  const level = audio.voiceSrc ? UNDER_VOICE : audio.musicVolume + (under - audio.musicVolume) * speakingAt(frame, lines);
  return level * (1 - (1 - DUCK) * near) * fadeOut;
};
