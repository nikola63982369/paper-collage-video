import { THEME } from '../config/theme';
import VOICE from '../data/voice.json';
import type { SceneConfig } from '../types';
import { transitionFramesOf, wipeOf, type TimelineItem } from './timeline';

/** What npm run voice saves for a scene. Times are in seconds, counted from the start of the file */
export interface Voice {
  file: string;
  seconds: number;
  text: string; // the line that was recorded
  words: { text: string; from: number; to: number }[];
}
export const VOICES: Record<string, Voice> = VOICE;

const LAST_ROOM = 6; // frames of quiet at the end of the clip

/** One line of the voiceover on the timeline of the clip, in frames. room = the frame at which the scene starts to leave, so the voice has to be done by then */
export interface VoiceLine {
  id: string;
  voice: Voice;
  from: number;
  to: number;
  room: number;
}

export const voiceLines = (items: TimelineItem[], voices: Record<string, Voice> = VOICES): VoiceLine[] =>
  items.flatMap(({ scene, from, durationInFrames, prevTransitionFrames }, i) => {
    const voice = voices[scene.id];
    if (!voice) return [];
    // As soon as the new scene is there: just after the middle of a whip pan, almost at once after a plain cut
    const start = from + (scene.voiceDelay ?? Math.ceil(prevTransitionFrames / 2) + 2);
    const n = transitionFramesOf(scene);
    const leaving = i === items.length - 1 ? LAST_ROOM : wipeOf(scene) ? Math.floor(n / 2) : n;
    return [{ id: scene.id, voice, from: start, to: start + Math.ceil(voice.seconds * THEME.timing.fps), room: from + durationInFrames - leaving }];
  });

/** What to do about a line that goes on after its scene starts to leave (null = it fits) */
export const tooLong = ({ to, room }: VoiceLine, scene: SceneConfig): string | null => {
  if (to <= room) return null;
  const { fps, beatFrames } = THEME.timing;
  const longer = scene.beats === undefined
    ? `durationSec: ${Math.ceil(((scene.durationSec ?? 0) + (to - room) / fps) * 10) / 10}`
    : `beats: ${scene.beats + Math.ceil((to - room) / beatFrames)}`;
  return `is ${((to - room) / fps).toFixed(1)} s too long for its scene. Give the scene ${longer}, or say it in fewer words`;
};
