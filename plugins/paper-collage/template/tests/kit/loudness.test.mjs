// How loud a sound is, measured the way the standard describes it. The levels come from the test signals of EBU Tech 3341, which every loudness meter has to get right
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { ffmpeg } from '../../scripts/ffmpeg.mjs';
import { RATE, decode, loudnessOf, wavOf } from '../../scripts/loudness.mjs';

const near = (got, want, most, what) => assert.ok(Math.abs(got - want) <= most, `${what}: ${got.toFixed(2)}, should be ${want}`);
/** A 1 kHz tone. parts = [level in dBFS, seconds] */
const tone = (...parts) => {
  const out = new Float32Array(parts.reduce((n, [, s]) => n + s * RATE, 0));
  let at = 0;
  for (const [dB, seconds] of parts) for (const end = at + seconds * RATE; at < end; at++) out[at] = 10 ** (dB / 20) * Math.sin((2 * Math.PI * 1000 * at) / RATE);
  return out;
};
const both = (x) => [x, x];

test('a steady tone on both sides has the level that the standard gives for it', () => {
  near(loudnessOf(both(tone([-23, 5]))).lufs, -23, 0.1, 'at -23 dBFS');
  near(loudnessOf(both(tone([-33, 5]))).lufs, -33, 0.1, 'at -33 dBFS');
});

test('quiet parts and silence don\'t pull the level down, so a voice with pauses is as loud as the same voice without them', () => {
  near(loudnessOf(both(tone([-36, 10], [-23, 60], [-36, 10]))).lufs, -23, 0.1, 'quiet parts at both ends');
  near(loudnessOf(both(tone([-72, 10], [-23, 20], [-200, 10]))).lufs, -23, 0.2, 'silence at both ends');
});

test('one channel counts as playing on both sides, because that is what a phone does with it', () => {
  near(loudnessOf([tone([-23, 5])]).lufs, -23, 0.1, 'mono');
});

test('the true peak finds a wave whose top lies between two samples', () => {
  // A quarter of the sample rate, shifted by 45 degrees: no sample is higher than 0.35, but the wave reaches 0.5
  const wave = Float32Array.from({ length: RATE }, (_, i) => 0.5 * Math.sin((Math.PI / 2) * i + Math.PI / 4) * Math.min(1, i / 4800, (RATE - i) / 4800));
  near(loudnessOf(both(wave)).peakDb, -6.02, 0.2, 'true peak');
});

test('silence and very short sounds have no level, and nothing breaks', () => {
  for (const x of [new Float32Array(RATE), tone([-20, 0.1]), new Float32Array(0)]) assert.equal(loudnessOf(both(x)).lufs, -Infinity);
  assert.equal(loudnessOf(both(new Float32Array(RATE))).peakDb, -Infinity);
});

test('it agrees with the loudness meter in ffmpeg on a sound with music in it, and a file is read back exactly as it was written', (t) => {
  const dir = mkdtempSync(path.join(tmpdir(), 'loudness-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const chord = [0, 1].map((side) => Float32Array.from({ length: RATE * 8 }, (_, i) => {
    const s = i / RATE;
    const swell = 0.15 + 0.85 * Math.abs(Math.sin(s * (0.9 + side * 0.2)));
    return swell * [110, 277, 554, 1660, 4400].reduce((sum, hz, k) => sum + Math.sin(2 * Math.PI * hz * s + k + side) * [0.3, 0.2, 0.15, 0.1, 0.06][k], 0) * 0.8;
  }));
  const file = path.join(dir, 'chord.wav');
  writeFileSync(file, wavOf(chord));
  const back = decode(file);
  assert.equal(back.length, 2);
  assert.equal(back[0].length, RATE * 8);
  for (const i of [0, 12345, 200000]) assert.ok(Math.abs(back[1][i] - chord[1][i]) < 1 / 32000, `sample ${i}`);
  const { stderr } = ffmpeg('ffmpeg', ['-hide_banner', '-i', file, '-af', 'loudnorm=print_format=json', '-f', 'null', '-'], { encoding: 'utf8' });
  const { input_i: lufs, input_tp: peak } = JSON.parse(stderr.slice(stderr.lastIndexOf('{'), stderr.lastIndexOf('}') + 1));
  const got = loudnessOf(back);
  near(got.lufs, Number(lufs), 0.3, 'loudness');
  near(got.peakDb, Number(peak), 0.2, 'true peak');
});

test('a WAV file that needs no conversion sounds the same as when ffmpeg reads it', (t) => {
  const dir = mkdtempSync(path.join(tmpdir(), 'wav-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const at = (name) => path.join(dir, name);
  const write = (from, to, ...options) => { const done = ffmpeg('ffmpeg', ['-v', 'error', '-y', '-i', at(from), ...options, at(to)]); assert.equal(done.status, 0, String(done.stderr)); };
  writeFileSync(at('plain.wav'), wavOf([tone([-12, 1]), tone([-20, 1])]));
  write('plain.wav', 'title.wav', '-metadata', 'title=odd', '-c:a', 'pcm_s16le'); // the title comes before the sound
  write('plain.wav', 'other.wav', '-ar', '44100', '-c:a', 'pcm_s24le');
  for (const [name, most] of [['plain.wav', 0], ['title.wav', 0], ['other.wav', 0.01]]) {
    const [read, byFfmpeg] = [decode(at(name)), decode(at(name), { from: 0, seconds: 1 })];
    assert.equal(read.length, 2);
    for (const c of [0, 1]) {
      near(read[c].length, RATE, 2, `${name}, samples`);
      near(Math.max(...read[c].map((v, i) => Math.abs(v - (byFfmpeg[c][i] ?? v)))), 0, most, `${name}, side ${c}`);
    }
  }
  // Some programs write the file while they record, and never fill in how long it is
  const open = wavOf([tone([-12, 1])]);
  open.writeUInt32LE(0xffffffff, 40);
  writeFileSync(at('open.wav'), open);
  assert.equal(decode(at('open.wav'))[0].length, RATE);
});

test('a recording in mono stays in mono when it is read, so it doesn\'t get quieter', (t) => {
  const dir = mkdtempSync(path.join(tmpdir(), 'loudness-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const file = path.join(dir, 'phone.wav');
  writeFileSync(file, wavOf([tone([-20, 2])]));
  const [only, ...rest] = decode(file);
  assert.equal(rest.length, 0);
  near(20 * Math.log10(only.reduce((m, v) => Math.max(m, Math.abs(v)), 0)), -20, 0.05, 'peak');
});
