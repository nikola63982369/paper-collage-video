// Sound: the loudest point has to fall in the middle of the transition, nothing may clip, and background sound has to loop without a seam
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { ROOT, loadTs } from '../scripts/load_ts.mjs';

const { FILM, SCENES, AUDIO } = await loadTs('src/data/storyboard.ts');
const { computeTimeline } = await loadTs('src/utils/timeline.ts');
const { LOUD_SFX, SOUNDS, musicVolumeAt, sfxVolumeOf, withSfx } = await loadTs('src/utils/sound.ts');
const { SoundTrack } = await loadTs('src/components/SoundTrack.tsx');
const { voiceLines } = await loadTs('src/utils/voice.ts');
const timeline = computeTimeline(SCENES);
const { items, totalFrames } = timeline;
const lines = voiceLines(items);
const line = { ...timeline, lines };

const wav = (src) => {
  const b = readFileSync(path.join(ROOT, 'public', src));
  const convert = `${src} must be a 48 kHz WAV, 16-bit stereo. Convert it with: npx remotion ffmpeg -i public/${src} -ar 48000 -ac 2 -c:a pcm_s16le public/${src.replace(/\.\w+$/, '')}_48k.wav , then change the file name in AUDIO`;
  assert.equal(b.toString('latin1', 0, 4), 'RIFF', convert);
  const [rate, channels] = [48000, 2];
  let at = 12;
  for (;;) {
    const id = b.toString('ascii', at, at + 4);
    const size = b.readUInt32LE(at + 4);
    if (id === 'fmt ') assert.deepEqual([b.readUInt16LE(at + 8), b.readUInt16LE(at + 10), b.readUInt32LE(at + 12), b.readUInt16LE(at + 22)], [1, channels, rate, 16], convert);
    if (id === 'data') {
      const raw = new Int16Array(b.buffer.slice(b.byteOffset + at + 8, b.byteOffset + at + 8 + size));
      const mono = Float32Array.from({ length: raw.length / channels }, (_, i) => {
        let s = 0;
        for (let c = 0; c < channels; c++) s += raw[i * channels + c];
        return s / channels / 32768;
      });
      return { raw, mono, rate, seconds: mono.length / rate };
    }
    at += 8 + size + (size % 2);
  }
};

/** The moment with the highest average energy over 40ms */
const loudestAt = ({ mono, rate }) => {
  const w = Math.round(rate * 0.04);
  let best = 0;
  let where = 0;
  for (let i = 0; i + w < mono.length; i += w / 4) {
    let e = 0;
    for (let k = Math.round(i); k < i + w; k++) e += mono[k] ** 2;
    if (e > best) [best, where] = [e, (i + w / 2) / rate];
  }
  return where;
};

const used = [...new Set([AUDIO.bedSrc, AUDIO.musicSrc, AUDIO.voiceSrc, ...lines.map((l) => l.voice.file), ...SCENES.flatMap((s) => (s.sfx ?? []).map((c) => c.src))])].filter(Boolean);

test('every sound file is 48kHz, isn\'t silent and doesn\'t clip', () => {
  for (const src of used) {
    const a = wav(src);
    const peak = a.raw.reduce((m, v) => Math.max(m, Math.abs(v)), 0) / 32768;
    // Music and voice files that people bring are often at full level already. Whether they clip is checked in the mix
    const most = [AUDIO.musicSrc, AUDIO.voiceSrc].includes(src) ? 1 : 0.96;
    assert.ok(peak > 0.05 && peak <= most, `${src} peak ${peak.toFixed(3)}`);
  }
});

test('the kit has every sound that a look plays by itself, and each of them starts at once', () => {
  for (const src of new Set(Object.values(SOUNDS).flatMap(Object.values).map((name) => `sfx/${name}.wav`))) {
    const a = wav(src);
    const first = a.mono.findIndex((v) => Math.abs(v) > 0.05) / a.rate;
    assert.ok(first >= 0 && first < 1 / 24, `${src} starts after ${first.toFixed(3)} s, so it would be late`);
    assert.ok(a.seconds <= 2, `${src} is ${a.seconds} s long`);
  }
});

test('transition sounds are loudest in the middle of the cut (within 2 frames)', () => {
  // From the start of the sound to the middle of the transition: whip 3 + 3.5, zoom 5 + 4, flowers 2 + 5 (the cut is where the flowers cover the screen)
  assert.deepEqual(LOUD_SFX, {
    'sfx/whoosh_fast.wav': 6.5,
    'sfx/riser_whoosh.wav': 9,
    'sfx/paper_rustle.wav': 7,
    'sfx/thud_soft.wav': 0,
    'sfx/impact_boom.wav': 0,
  });
  for (const [src, frames] of Object.entries(LOUD_SFX)) {
    const got = loudestAt(wav(src)) * 24;
    assert.ok(Math.abs(got - frames) <= 2, `${src} is loudest at frame ${got.toFixed(1)} and should be at ${frames}`);
  }
});

test('pop, stamp and click sounds hit as soon as the piece lands (within a frame and a half)', () => {
  for (const src of ['sfx/paper_pop.wav', 'sfx/thud_soft.wav', 'sfx/click_tick.wav']) {
    const at = loudestAt(wav(src));
    assert.ok(at <= 1.5 / 24, `${src} is loudest at ${at.toFixed(3)}s`);
  }
});

test('the stamp sound can still be heard on a phone speaker, which has almost nothing below 400Hz', () => {
  const { mono, rate } = wav('sfx/thud_soft.wav');
  // Filter out the low end twice, then measure the average energy of the first 100ms
  let y = mono;
  const k = 1 / (1 + (2 * Math.PI * 400) / rate);
  for (let pass = 0; pass < 2; pass++) {
    const out = new Float32Array(y.length);
    for (let i = 1; i < y.length; i++) out[i] = k * (out[i - 1] + y[i] - y[i - 1]);
    y = out;
  }
  const n = Math.round(rate * 0.1);
  const rms = Math.sqrt(y.slice(0, n).reduce((s, v) => s + v * v, 0) / n);
  const dB = 20 * Math.log10(rms);
  assert.ok(dB >= -21, `only ${dB.toFixed(1)} dBFS is left on a phone speaker`);
});

test('background sound and music that loop have no jump where they join', () => {
  const loops = [AUDIO.bedSrc, AUDIO.musicSrc].filter(Boolean).filter((src) => wav(src).seconds < totalFrames / 24);
  for (const src of new Set([...loops, AUDIO.bedSrc].filter(Boolean))) {
    const { mono, rate } = wav(src);
    // Compares the step at the seam with the steps in the 0.1 seconds around it. If the sound carries on, it is no bigger than the ones nearby
    const n = Math.round(rate * 0.1);
    const around = [...mono.slice(-n), ...mono.slice(0, n)];
    let step = 0;
    for (let i = 1; i < around.length; i++) if (i !== n) step = Math.max(step, Math.abs(around[i] - around[i - 1]));
    assert.ok(Math.abs(around[n] - around[n - 1]) <= step * 1.01, `${src} jumps where the loop joins`);
  }
});

const LIMIT = 10 ** (-1.2 / 20);
/** Mixes the sound of the whole clip the way the render does. Returns the peak, and the level of the music or voice at which nothing clips */
const mixDown = (audio, read = wav, { items, totalFrames, lines = [] } = line) => {
  const perFrame = 48000 / 24;
  const empty = () => [0, 1].map(() => new Float32Array(totalFrames * perFrame));
  const layers = { music: empty(), voice: empty(), rest: empty() };
  const lay = (to, src, atFrame, volume, loop = false) => {
    const { raw } = read(src);
    const samples = raw.length / 2;
    const start = Math.round(atFrame * perFrame);
    for (let i = start; i < totalFrames * perFrame && (loop || i - start < samples); i++) {
      const v = volume((i / perFrame) | 0) / 32768;
      for (const c of [0, 1]) to[c][i] += raw[((i - start) % samples) * 2 + c] * v;
    }
  };
  if (audio.bedSrc) lay(layers.rest, audio.bedSrc, 0, () => audio.bedVolume, true);
  if (audio.musicSrc) lay(layers.music, audio.musicSrc, 0, (f) => musicVolumeAt(f, items, audio, lines), true);
  if (audio.voiceSrc) lay(layers.voice, audio.voiceSrc, 0, () => audio.voiceVolume ?? 1);
  for (const l of lines) lay(layers.voice, l.voice.file, l.from, () => audio.voiceVolume ?? 1);
  for (const { scene, from } of items) for (const c of scene.sfx ?? []) lay(layers.rest, c.src, Math.max(0, from + c.atFrame), () => sfxVolumeOf(c, audio, lines));

  const main = audio.voiceSrc || lines.length ? 'voice' : 'music';
  let [peak, where, keep] = [0, 0, 1];
  for (const c of [0, 1])
    for (let i = 0; i < totalFrames * perFrame; i++) {
      const own = layers[main][c][i];
      const other = layers.rest[c][i] + layers[main === 'voice' ? 'music' : 'voice'][c][i];
      const sum = Math.abs(own + other);
      if (sum > peak) [peak, where] = [sum, i / perFrame];
      if (sum > LIMIT) keep = Math.min(keep, own * (own + other) > 0 ? (LIMIT - Math.sign(own) * other) / Math.abs(own) : 0);
    }
  const now = main === 'voice' ? (audio.voiceVolume ?? 1) : audio.musicVolume;
  return { dB: 20 * Math.log10(peak), where, name: main === 'voice' ? 'voiceVolume' : 'musicVolume', value: Math.floor(now * keep * 100) / 100 };
};
const howToFix = ({ dB, where, name, value }) =>
  `peaks at ${dB.toFixed(2)} dBFS at frame ${where.toFixed(0)}. ${value > 0 ? `Set AUDIO.${name} to ${value}` : 'Move a delay so the loud sounds don\'t land together'}`;

test('with music and voice mixed in, the clip never peaks above -1.2 dBFS (room for compression), so nothing clips', () => {
  const mix = mixDown(AUDIO);
  assert.ok(mix.dB <= -1.2, howToFix(mix));
});

test('music or a voice at full level is caught, and at the suggested level nothing clips', () => {
  const full = { raw: Int16Array.from({ length: 48000 * 2 * 20 }, (_, i) => 32767 * Math.sin((i >> 1) / 20)) };
  const oneLine = { raw: full.raw.subarray(0, 48000 * 2) };
  const read = (src) => (src === 'test/line.wav' ? oneLine : src.startsWith('test/') ? full : wav(src));
  // The test has its own timeline, so the result doesn't depend on the storyboard of a clip
  const camera = { scaleFrom: 1, scaleTo: 1.05 };
  const board = ['WHIP_PAN_LEFT', 'ZOOM_PUSH', 'SMASH_CUT'].map((transitionOut, i) => ({ id: `t${i}`, voiceover: '', camera, bgSrc: '', beats: 4, subtitleBottom: 'label', transitionOut }));
  const own = computeTimeline(board);
  const fixed = { ...own, items: own.items.map((it) => ({ ...it, scene: withSfx(it.scene, it.from) })) };
  for (const clip of [
    [{ ...AUDIO, voiceSrc: undefined, musicSrc: 'test/song.wav', musicVolume: 0.95 }, 'musicVolume'],
    [{ ...AUDIO, voiceSrc: 'test/voice.wav', voiceVolume: undefined }, 'voiceVolume'],
    [{ ...AUDIO, voiceSrc: undefined, voiceVolume: undefined }, 'voiceVolume', own.items.map((i) => ({ id: i.scene.id, voice: { file: 'test/line.wav' }, from: i.from + 5, to: i.from + 40, room: 0 }))],
  ]) {
    const [audio, name, lines] = clip;
    const mix = mixDown(audio, read, { ...fixed, lines });
    assert.ok(mix.dB > -1.2 && mix.name === name && mix.value >= 0.4, howToFix(mix));
    assert.ok(mixDown({ ...audio, [name]: mix.value }, read, { ...fixed, lines }).dB <= -1.2, name);
  }
});

test('the voiceover plays at voiceVolume (left out = full level)', () => {
  const volumeOf = (more) => {
    const { children } = SoundTrack({ items: [], lines: [], audio: { ...AUDIO, voiceVolume: undefined, voiceSrc: 'https://example.com/voice.wav', ...more } }).props;
    return children.flat().find((c) => c?.props?.src?.endsWith('voice.wav')).props.volume;
  };
  assert.equal(volumeOf({ voiceVolume: 0.6 }), 0.6);
  assert.equal(volumeOf({}) ?? 1, 1);
});

/** A voiceover that is still talking when the clip ends (null = it fits). Silence at the end of the recording doesn't count, even with the soft hiss of a phone's microphone (3% of the loudest moment) */
const cutOff = ({ raw }, clipSec) => {
  const quiet = 0.03 * raw.reduce((m, v) => Math.max(m, Math.abs(v)), 0);
  let last = raw.length - 1;
  while (last >= 0 && Math.abs(raw[last]) <= quiet) last--;
  const spokenSec = (last + 1) / 2 / 48000;
  return spokenSec <= clipSec ? null : `The voiceover talks for ${spokenSec.toFixed(1)} s and the clip lasts ${clipSec.toFixed(1)} s, so its end is cut off. Give scenes more beats, or shorten the recording`;
};

test('the voiceover has finished before the clip ends', () => {
  if (AUDIO.voiceSrc) assert.equal(cutOff(wav(AUDIO.voiceSrc), totalFrames / 24), null);
});

test('the check for a voiceover that is cut off compares the speech, and not the silence after it, with the length of the clip', () => {
  const recording = { raw: Int16Array.from({ length: 48000 * 2 * 5 }, (_, i) => (i < 48000 * 2 * 3 ? 9000 : 200) * Math.sin((i >> 1) / 20)) };
  assert.equal(cutOff(recording, 3), null);
  assert.match(cutOff(recording, 2.5), /talks for 3\.0 s and the clip lasts 2\.5 s/);
});

test('with a voiceover, sound effects drop to half and don\'t drown the speech', () => {
  const cue = { src: 'https://example.com/pop.wav', atFrame: 0, volume: 0.6 };
  const line = [{ scene: { id: 'a', sfx: [cue] }, from: 0, durationInFrames: 24 }];
  const levelOf = (voiceSrc) => {
    const { children } = SoundTrack({ items: line, lines: [], audio: { ...AUDIO, musicSrc: undefined, voiceSrc } }).props;
    return children.flat().find((c) => c?.props?.name === cue.src).props.children.props.volume;
  };
  assert.equal(levelOf(undefined), 0.6);
  assert.equal(levelOf('https://example.com/voice.wav'), 0.3);
});

test('with a voiceover, the music drops to -18dB, and it is silent when the clip ends', () => {
  const alone = { ...AUDIO, voiceSrc: undefined };
  const levels = Array.from({ length: totalFrames }, (_, f) => musicVolumeAt(f, items, alone));
  const calm = levels.indexOf(Math.max(...levels)); // a frame with no big sound nearby
  assert.equal(levels[calm], AUDIO.musicVolume);
  const spoken = 20 * Math.log10(musicVolumeAt(calm, items, { ...AUDIO, voiceSrc: 'sfx/voice.wav' }));
  assert.ok(Math.abs(spoken + 18) < 0.05, `${spoken} dB`);
  assert.equal(musicVolumeAt(totalFrames, items, alone), 0);
});

test('muteOnFlash: the music stops in a flash scene and comes back in the next one', () => {
  const camera = { scaleFrom: 1, scaleTo: 1 };
  const scene = (id, more) => ({ id, voiceover: '', camera, bgSrc: '', beats: 4, transitionOut: 'SMASH_CUT', ...more });
  const { items: line } = computeTimeline([scene('a'), scene('b', { isFlashBeat: true, beats: 1 }), scene('c')]);
  const audio = { ...AUDIO, musicVolume: 0.5 };
  const middle = Math.floor(line[1].from + line[1].durationInFrames / 2);
  assert.equal(musicVolumeAt(middle, line, { ...audio, muteOnFlash: true }), 0);
  assert.ok(musicVolumeAt(middle, line, { ...audio, muteOnFlash: false }) > 0);
  assert.ok(musicVolumeAt(line[2].from + 20, line, { ...audio, muteOnFlash: true }) > 0);
});

test('several pieces landing together make one sound, so copies don\'t stack up and clip', () => {
  const pop = (id, entry, more) => ({ id, src: `assets/${id}.webp`, xPercent: 50, yPercent: 50, widthPercent: 20, rotateDeg: 0, delayFrames: 8, entry, ...more });
  const scene = { id: 'x', voiceover: '', camera: { scaleFrom: 1, scaleTo: 1.05 }, bgSrc: 'assets/bg_day.webp', durationSec: 2.5, transitionOut: 'SMASH_CUT', sfx: [],
    props: [pop('a', 'STAMP'), pop('b', 'STAMP'), pop('c', 'SNAP_POP', { sound: true }), pop('d', 'SNAP_POP', { sound: true })], subtitleBottom: 'label', subtitleBottomDelay: 8 };
  const cues = withSfx(scene, 0).sfx.map((c) => `${c.src}@${c.atFrame}`);
  assert.deepEqual(cues, [...new Set(cues)]);
  assert.equal(cues.filter((c) => c.startsWith('sfx/thud_soft')).length, 1);
  // The same sound on the same frame: the louder level is kept
  const [thud] = withSfx({ ...scene, isFlashBeat: true, fgSrc: 'assets/cup.webp', fgEntry: 'STAMP', fgDelay: 8 }, 0).sfx.filter((c) => c.src === 'sfx/thud_soft.wav');
  assert.equal(thud.volume, 0.65);
});
