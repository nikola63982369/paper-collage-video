// Reads and writes sound, and measures how loud it is to people (LUFS) and how high it really peaks, by the standard ITU-R BS.1770
import { closeSync, existsSync, openSync, readFileSync, readSync } from 'node:fs';
import path from 'node:path';
import { ffmpeg } from './ffmpeg.mjs';

export const RATE = 48000;

/** A WAV file, 48 kHz and 16-bit. channels = one Float32Array for each side */
export const wavOf = (channels) => {
  const [n, length] = [channels.length, channels[0].length];
  const file = Buffer.alloc(44 + length * n * 2);
  file.write('RIFF', 0, 'latin1');
  file.writeUInt32LE(36 + length * n * 2, 4);
  file.write('WAVEfmt ', 8, 'latin1');
  file.writeUInt32LE(16, 16);
  file.writeUInt16LE(1, 20);
  file.writeUInt16LE(n, 22);
  file.writeUInt32LE(RATE, 24);
  file.writeUInt32LE(RATE * n * 2, 28);
  file.writeUInt16LE(n * 2, 32);
  file.writeUInt16LE(16, 34);
  file.write('data', 36, 'latin1');
  file.writeUInt32LE(length * n * 2, 40);
  for (let i = 0; i < length; i++) for (let c = 0; c < n; c++) file.writeInt16LE(Math.max(-32768, Math.min(32767, Math.round(channels[c][i] * 32768))), 44 + (i * n + c) * 2);
  return file;
};

const channelsOf = (raw, at, sides, length) =>
  Array.from({ length: sides }, (_, c) => Float32Array.from({ length }, (_, i) => raw.readInt16LE(at + (i * sides + c) * 2) / 32768));

/** The sound of a WAV file that is 48 kHz and 16-bit already, as all the sounds of the kit are. null = any other file. Starting ffmpeg takes half a second, so this saves time when there are many */
const plainWav = (file) => {
  const start = Buffer.alloc(12);
  const fd = openSync(file, 'r');
  try {
    readSync(fd, start, 0, 12, 0);
  } finally {
    closeSync(fd);
  }
  if (start.toString('latin1', 0, 4) !== 'RIFF' || start.toString('latin1', 8) !== 'WAVE') return null;
  const raw = readFileSync(file);
  let sides = 0;
  for (let at = 12; at + 8 <= raw.length;) {
    const [name, size] = [raw.toString('latin1', at, at + 4), raw.readUInt32LE(at + 4)];
    if (name === 'fmt ') {
      sides = raw.readUInt16LE(at + 10);
      if (raw.readUInt16LE(at + 8) !== 1 || sides > 2 || raw.readUInt32LE(at + 12) !== RATE || raw.readUInt16LE(at + 22) !== 16) return null;
    }
    if (name === 'data') return sides ? channelsOf(raw, at + 8, sides, Math.floor(Math.min(size, raw.length - at - 8) / 2 / sides)) : null;
    at += 8 + size + (size % 2);
  }
  return null;
};

/** The sound of an audio or video file at 48 kHz, one Float32Array for each side. A recording in mono stays in mono, because ffmpeg makes it quieter when it turns it into stereo. from and seconds = only a part of it, counted from the first picture of a video */
export const decode = (file, { from, seconds } = {}) => {
  // The ffmpeg that comes with Remotion doesn't know Apple Lossless, AIFF, WMA and AMR
  const cant = () => new Error(`The sound of ${file} can't be read. It's either damaged or a kind that this kit doesn't know, such as Apple Lossless, AIFF, WMA or AMR. Save it as M4A (AAC), MP3 or WAV`);
  const part = seconds !== undefined;
  const ready = !part && existsSync(file) && plainWav(file);
  if (ready) return ready;
  const probe = ffmpeg('ffprobe', ['-v', 'error', '-select_streams', 'a:0', '-show_entries', 'stream=channels', '-of', 'csv=p=0', path.resolve(file)], { encoding: 'utf8' });
  if (probe.status !== 0) throw cant();
  const sides = Math.min(2, parseInt(probe.stdout, 10));
  if (!sides) throw new Error(`There is no sound in ${file}`);
  const read = ffmpeg('ffmpeg', ['-v', 'error', ...(part ? ['-ss', String(from), '-t', String(seconds)] : []), '-i', path.resolve(file), '-map', '0:a:0',
    ...(part ? ['-af', 'aresample=async=1:first_pts=0'] : []), // in some videos the sound starts a moment later than the picture
    '-ar', String(RATE), '-ac', String(sides), '-c:a', 'pcm_s16le', '-f', 'wav', 'pipe:1']);
  if (read.status !== 0) throw cant();
  const raw = read.stdout;
  const data = raw.indexOf('data', 12, 'latin1') + 8; // written to a pipe, the header doesn't know the length, so everything after it counts
  return channelsOf(raw, data, sides, Math.floor((raw.length - data) / 2 / sides));
};

/** One filter step of the standard, for 48 kHz */
const filter = (x, [b0, b1, b2, a1, a2]) => {
  const out = new Float64Array(x.length);
  let [x1, x2, y1, y2] = [0, 0, 0, 0];
  for (let i = 0; i < x.length; i++) {
    const y = b0 * x[i] + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2;
    [x2, x1, y2, y1] = [x1, x[i], y1, y];
    out[i] = y;
  }
  return out;
};
const HEAD = [1.53512485958697, -2.69169618940638, 1.19839281085285, -1.69065929318241, 0.73248077421585];
const LOW_CUT = [1, -2, 1, -1.99004745483398, 0.99007225036621];

/** Weights for the three points between two samples (24 samples around them, windowed sinc) */
const BETWEEN = [0.25, 0.5, 0.75].map((at) => Array.from({ length: 24 }, (_, k) => {
  const x = k - 11 - at;
  return (Math.sin(Math.PI * x) / (Math.PI * x)) * Math.cos((Math.PI * x) / 24) ** 2;
}));

const truePeak = (x) => {
  let top = 0;
  for (const v of x) top = Math.max(top, Math.abs(v));
  let peak = top;
  for (let i = 11; i + 12 < x.length; i++) {
    if (Math.abs(x[i]) < top * 0.5 && Math.abs(x[i + 1]) < top * 0.5) continue; // nothing here can go over the top
    for (const weights of BETWEEN) {
      let v = 0;
      for (let k = 0; k < 24; k++) v += x[i - 11 + k] * weights[k];
      peak = Math.max(peak, Math.abs(v));
    }
  }
  return peak;
};

/** lufs = how loud it is as a whole (pauses don't count), peakDb = the highest point of the wave, also between two samples. -Infinity = nothing to hear */
export const loudnessOf = (channels) => {
  const sides = channels.length === 1 ? [channels[0], channels[0]] : channels; // one channel plays on both sides
  const [block, step] = [0.4 * RATE, 0.1 * RATE];
  const steps = Math.floor(sides[0].length / step);
  const energy = new Float64Array(steps); // the average power of every tenth of a second, both sides together
  for (const x of new Set(sides)) {
    const y = filter(filter(x, HEAD), LOW_CUT);
    const count = sides.filter((s) => s === x).length;
    for (let s = 0; s < steps; s++) for (let i = s * step; i < (s + 1) * step; i++) energy[s] += (count * y[i] ** 2) / step;
  }
  const blocks = Array.from({ length: Math.max(0, steps - block / step + 1) }, (_, s) => (energy[s] + energy[s + 1] + energy[s + 2] + energy[s + 3]) / 4);
  const level = (power) => -0.691 + 10 * Math.log10(power);
  const mean = (list) => list.reduce((a, b) => a + b, 0) / list.length;
  const heard = blocks.filter((p) => level(p) > -70);
  const loud = heard.filter((p) => level(p) > level(mean(heard)) - 10);
  return { lufs: loud.length ? level(mean(loud)) : -Infinity, peakDb: 20 * Math.log10(Math.max(...sides.map(truePeak))) };
};
