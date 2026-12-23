// เสียง: จุดที่ดังที่สุดต้องตรงกับกลางทรานซิชัน ไม่แตก และเสียงคลอวนซ้ำได้ไม่มีรอยต่อ
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { ROOT, loadTs } from '../scripts/load_ts.mjs';

const { SCENES, AUDIO } = await loadTs('src/data/storyboard.ts');
const { computeTimeline } = await loadTs('src/utils/timeline.ts');
const { LOUD_SFX, musicVolumeAt, sfxVolumeOf, withSfx } = await loadTs('src/utils/sound.ts');
const { SoundTrack } = await loadTs('src/components/SoundTrack.tsx');
const line = computeTimeline(SCENES);
const { items, totalFrames } = line;

const wav = (src) => {
  const b = readFileSync(path.join(ROOT, 'public', src));
  const convert = `${src} ต้องเป็น WAV 48 kHz 16 บิต สเตอริโอ แปลงด้วย: npx remotion ffmpeg -i public/${src} -ar 48000 -ac 2 -c:a pcm_s16le public/${src.replace(/\.\w+$/, '')}_48k.wav แล้วแก้ชื่อไฟล์ใน AUDIO`;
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

/** เวลาที่พลังงานเฉลี่ย 40ms สูงสุด */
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

const used = [...new Set([AUDIO.bedSrc, AUDIO.musicSrc, AUDIO.voiceSrc, ...SCENES.flatMap((s) => (s.sfx ?? []).map((c) => c.src))])].filter(Boolean);

test('ไฟล์เสียงทุกไฟล์เป็น 48kHz ไม่เงียบ และไม่แตก', () => {
  for (const src of used) {
    const a = wav(src);
    const peak = a.raw.reduce((m, v) => Math.max(m, Math.abs(v)), 0) / 32768;
    // เพลงกับเสียงพากย์ของผู้ใช้มักดังเต็มระดับมาแล้ว ดูว่าแตกไหมตอนผสมรวม
    const most = [AUDIO.musicSrc, AUDIO.voiceSrc].includes(src) ? 1 : 0.96;
    assert.ok(peak > 0.05 && peak <= most, `${src} peak ${peak.toFixed(3)}`);
  }
});

test('เสียงทรานซิชันดังสุดตรงกลางรอยตัด (คลาดได้ไม่เกิน 2 เฟรม)', () => {
  // จุดเริ่มเสียง -> กลางทรานซิชัน: whip 3 + 3.5, zoom 5 + 4, ดอกไม้ 2 + 5 (จุดตัดอยู่ตรงที่ดอกไม้บังเต็มจอ)
  assert.deepEqual(LOUD_SFX, {
    'sfx/whoosh_fast.wav': 6.5,
    'sfx/riser_whoosh.wav': 9,
    'sfx/paper_rustle.wav': 7,
    'sfx/thud_soft.wav': 0,
  });
  for (const [src, frames] of Object.entries(LOUD_SFX)) {
    const got = loudestAt(wav(src)) * 24;
    assert.ok(Math.abs(got - frames) <= 2, `${src} ดังสุดที่เฟรม ${got.toFixed(1)} ควรเป็น ${frames}`);
  }
});

test('เสียงป๊อป ประทับ และคลิกดังทันทีที่ชิ้นลง (ภายใน 1 เฟรมครึ่ง)', () => {
  for (const src of ['sfx/paper_pop.wav', 'sfx/thud_soft.wav', 'sfx/click_tick.wav']) {
    const at = loudestAt(wav(src));
    assert.ok(at <= 1.5 / 24, `${src} ดังสุดที่ ${at.toFixed(3)}s`);
  }
});

test('เสียงประทับยังได้ยินจากลำโพงมือถือ ซึ่งแทบไม่มีเสียงต่ำกว่า 400Hz', () => {
  const { mono, rate } = wav('sfx/thud_soft.wav');
  // ตัดเสียงต่ำ 2 ชั้น แล้ววัดพลังงานเฉลี่ย 100ms แรก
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
  assert.ok(dB >= -21, `เหลือ ${dB.toFixed(1)} dBFS เมื่อฟังจากลำโพงมือถือ`);
});

test('เสียงคลอและเพลงที่ต้องวนซ้ำ ต่อกันแล้วไม่มีรอยกระโดด', () => {
  const loops = [AUDIO.bedSrc, AUDIO.musicSrc].filter(Boolean).filter((src) => wav(src).seconds < totalFrames / 24);
  for (const src of new Set([...loops, AUDIO.bedSrc])) {
    const { mono, rate } = wav(src);
    // เทียบก้าวตรงรอยต่อกับก้าวใน 0.1 วินาทีรอบ ๆ ถ้าต่อเนื่องกันจะไม่โดดกว่าเนื้อเสียงแถวนั้น
    const n = Math.round(rate * 0.1);
    const around = [...mono.slice(-n), ...mono.slice(0, n)];
    let step = 0;
    for (let i = 1; i < around.length; i++) if (i !== n) step = Math.max(step, Math.abs(around[i] - around[i - 1]));
    assert.ok(Math.abs(around[n] - around[n - 1]) <= step * 1.01, `${src} รอยต่อของลูปกระโดด`);
  }
});

const LIMIT = 10 ** (-1.2 / 20);
/** ผสมเสียงทั้งคลิปแบบเดียวกับตอนเรนเดอร์ คืนยอดคลื่น และระดับของเพลงหรือเสียงพากย์ที่จะทำให้ไม่แตก */
const mixDown = (audio, read = wav, { items, totalFrames } = line) => {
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
  if (audio.musicSrc) lay(layers.music, audio.musicSrc, 0, (f) => musicVolumeAt(f, items, audio), true);
  if (audio.voiceSrc) lay(layers.voice, audio.voiceSrc, 0, () => audio.voiceVolume ?? 1);
  for (const { scene, from } of items) for (const c of scene.sfx ?? []) lay(layers.rest, c.src, Math.max(0, from + c.atFrame), () => sfxVolumeOf(c, audio));

  const main = audio.voiceSrc ? 'voice' : 'music';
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
  `ยอด ${dB.toFixed(2)} dBFS ที่เฟรม ${where.toFixed(0)} ${value > 0 ? `ตั้ง AUDIO.${name} เป็น ${value}` : 'เลื่อน delay ไม่ให้เสียงใหญ่ลงพร้อมกัน'}`;

test('ผสมเสียงทั้งคลิป รวมเพลงและเสียงพากย์ แล้วยอดคลื่นไม่เกิน -1.2 dBFS (เผื่อการบีบอัด) เสียงจึงไม่แตก', () => {
  const mix = mixDown(AUDIO);
  assert.ok(mix.dB <= -1.2, howToFix(mix));
});

test('เพลงหรือเสียงพากย์ที่ดังเต็มระดับ: จับได้ และระดับที่แนะนำใช้แล้วไม่แตก', () => {
  const full = { raw: Int16Array.from({ length: 48000 * 2 * 20 }, (_, i) => 32767 * Math.sin((i >> 1) / 20)) };
  const read = (src) => (src.startsWith('test/') ? full : wav(src));
  // เส้นเวลาของการทดสอบเอง ผลจึงไม่เปลี่ยนตามสตอรีบอร์ดของแต่ละคลิป
  const camera = { scaleFrom: 1, scaleTo: 1.05 };
  const board = ['WHIP_PAN_LEFT', 'ZOOM_PUSH', 'SMASH_CUT'].map((transitionOut, i) => ({ id: `t${i}`, voiceover: '', camera, bgSrc: '', beats: 4, subtitleBottom: 'ป้าย', transitionOut }));
  const own = computeTimeline(board);
  const fixed = { ...own, items: own.items.map((it) => ({ ...it, scene: withSfx(it.scene, it.from) })) };
  for (const [audio, name] of [
    [{ ...AUDIO, voiceSrc: undefined, musicSrc: 'test/song.wav', musicVolume: 0.95 }, 'musicVolume'],
    [{ ...AUDIO, voiceSrc: 'test/voice.wav', voiceVolume: undefined }, 'voiceVolume'],
  ]) {
    const mix = mixDown(audio, read, fixed);
    assert.ok(mix.dB > -1.2 && mix.name === name && mix.value >= 0.4, howToFix(mix));
    assert.ok(mixDown({ ...audio, [name]: mix.value }, read, fixed).dB <= -1.2, name);
  }
});

test('เสียงพากย์เล่นที่ระดับ voiceVolume (ไม่ใส่ = เต็ม)', () => {
  const volumeOf = (more) => {
    const { children } = SoundTrack({ items: [], audio: { ...AUDIO, voiceSrc: 'https://example.com/voice.wav', ...more } }).props;
    return children.flat().find((c) => c?.props?.src?.endsWith('voice.wav')).props.volume;
  };
  assert.equal(volumeOf({ voiceVolume: 0.6 }), 0.6);
  assert.equal(volumeOf({}) ?? 1, 1);
});

test('ใส่เสียงพากย์แล้วเสียงเอฟเฟกต์เบาลงครึ่งหนึ่ง ไม่กลบคำพูด', () => {
  const cue = { src: 'https://example.com/pop.wav', atFrame: 0, volume: 0.6 };
  const line = [{ scene: { id: 'a', sfx: [cue] }, from: 0, durationInFrames: 24 }];
  const levelOf = (voiceSrc) => {
    const { children } = SoundTrack({ items: line, audio: { ...AUDIO, musicSrc: undefined, voiceSrc } }).props;
    return children.flat().find((c) => c?.props?.name === cue.src).props.children.props.volume;
  };
  assert.equal(levelOf(undefined), 0.6);
  assert.equal(levelOf('https://example.com/voice.wav'), 0.3);
});

test('ใส่เสียงพากย์แล้วเพลงลดเหลือ -18dB และจบคลิปแล้วเพลงเงียบ', () => {
  const alone = { ...AUDIO, voiceSrc: undefined };
  const levels = Array.from({ length: totalFrames }, (_, f) => musicVolumeAt(f, items, alone));
  const calm = levels.indexOf(Math.max(...levels)); // เฟรมที่ไม่มีเสียงใหญ่อยู่ใกล้
  assert.equal(levels[calm], AUDIO.musicVolume);
  const spoken = 20 * Math.log10(musicVolumeAt(calm, items, { ...AUDIO, voiceSrc: 'sfx/voice.wav' }));
  assert.ok(Math.abs(spoken + 18) < 0.05, `${spoken} dB`);
  assert.equal(musicVolumeAt(totalFrames, items, alone), 0);
});

test('muteOnFlash: เพลงหยุดในฉากแฟลช แล้วกลับมาในฉากถัดไป', () => {
  const camera = { scaleFrom: 1, scaleTo: 1 };
  const scene = (id, more) => ({ id, voiceover: '', camera, bgSrc: '', beats: 4, transitionOut: 'SMASH_CUT', ...more });
  const { items: line } = computeTimeline([scene('a'), scene('b', { isFlashBeat: true, beats: 1 }), scene('c')]);
  const audio = { ...AUDIO, musicVolume: 0.5 };
  const middle = Math.floor(line[1].from + line[1].durationInFrames / 2);
  assert.equal(musicVolumeAt(middle, line, { ...audio, muteOnFlash: true }), 0);
  assert.ok(musicVolumeAt(middle, line, { ...audio, muteOnFlash: false }) > 0);
  assert.ok(musicVolumeAt(line[2].from + 20, line, { ...audio, muteOnFlash: true }) > 0);
});

test('หลายชิ้นลงพร้อมกันได้เสียงเดียว ไม่ซ้อนจนเสียงแตก', () => {
  const pop = (id, entry, more) => ({ id, src: `assets/${id}.webp`, xPercent: 50, yPercent: 50, widthPercent: 20, rotateDeg: 0, delayFrames: 8, entry, ...more });
  const scene = { id: 'x', voiceover: '', camera: { scaleFrom: 1, scaleTo: 1.05 }, bgSrc: 'assets/bg_day.webp', durationSec: 2.5, transitionOut: 'SMASH_CUT', sfx: [],
    props: [pop('a', 'STAMP'), pop('b', 'STAMP'), pop('c', 'SNAP_POP', { sound: true }), pop('d', 'SNAP_POP', { sound: true })], subtitleBottom: 'ป้าย', subtitleBottomDelay: 8 };
  const cues = withSfx(scene, 0).sfx.map((c) => `${c.src}@${c.atFrame}`);
  assert.deepEqual(cues, [...new Set(cues)]);
  assert.equal(cues.filter((c) => c.startsWith('sfx/thud_soft')).length, 1);
  // เสียงเดียวกันในเฟรมเดียวกัน เก็บระดับที่ดังกว่า
  const [thud] = withSfx({ ...scene, isFlashBeat: true, fgSrc: 'assets/cup.webp', fgEntry: 'STAMP', fgDelay: 8 }, 0).sfx.filter((c) => c.src === 'sfx/thud_soft.wav');
  assert.equal(thud.volume, 0.65);
});
