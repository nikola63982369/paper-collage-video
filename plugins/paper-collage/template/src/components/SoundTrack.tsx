import React from 'react';
import { Html5Audio, Sequence } from 'remotion';
import type { AudioConfig } from '../types';
import { resolveSrc } from '../utils/motion';
import { musicVolumeAt, sfxVolumeOf } from '../utils/sound';
import type { TimelineItem } from '../utils/timeline';
import type { VoiceLine } from '../utils/voice';

/** All sounds sit on the overall timeline, so the tail of a whoosh isn't cut off when its scene ends */
export const SoundTrack: React.FC<{ items: TimelineItem[]; audio: AudioConfig; lines: VoiceLine[] }> = ({ items, audio, lines }) => {
  return (
    <>
      {audio.bedSrc && <Html5Audio src={resolveSrc(audio.bedSrc)} volume={audio.bedVolume} loop />}
      {audio.voiceSrc && <Html5Audio src={resolveSrc(audio.voiceSrc)} volume={audio.voiceVolume ?? 1} />}
      {audio.musicSrc && (
        <Html5Audio
          src={resolveSrc(audio.musicSrc)}
          loop
          loopVolumeCurveBehavior="extend"
          volume={(f) => musicVolumeAt(f, items, audio, lines)}
        />
      )}
      {lines.map(({ id, voice, from }) => (
        <Sequence key={`voice-${id}`} from={from} name={voice.file}>
          <Html5Audio src={resolveSrc(voice.file)} volume={audio.voiceVolume ?? 1} />
        </Sequence>
      ))}
      {items.flatMap((item) =>
        (item.scene.sfx ?? []).map((cue, i) => (
          <Sequence key={`${item.scene.id}-${i}`} from={Math.max(0, item.from + cue.atFrame)} name={cue.src}>
            <Html5Audio src={resolveSrc(cue.src)} volume={sfxVolumeOf(cue, audio, lines)} />
          </Sequence>
        )),
      )}
    </>
  );
};
