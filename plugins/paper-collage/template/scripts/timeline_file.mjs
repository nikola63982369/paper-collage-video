// Timelines for video editing programs. Finds out what a recording is like, and writes FCPXML, which DaVinci Resolve (17.4 and newer) and Final Cut Pro open
// Such a file holds no picture and no sound. It says which part of which file plays when, so the footage keeps its full quality
import { ffmpeg } from './ffmpeg.mjs';

/** The frame rates that editing programs know, as fractions. 29.97 is really 30000/1001, and with a rounded number the sound drifts away from the picture */
const RATES = [[24000, 1001], [24, 1], [25, 1], [30000, 1001], [30, 1], [48, 1], [50, 1], [60000, 1001], [60, 1], [100, 1], [120000, 1001], [120, 1]];
export const perSecond = ([n, d]) => n / d;
export const nearestRate = (fps) => RATES.reduce((a, b) => (Math.abs(perSecond(b) - fps) < Math.abs(perSecond(a) - fps) ? b : a));
/** Is it one of them? 29.97 is, although it's really 29.97003 */
export const isKnown = (fps) => Math.abs(perSecond(nearestRate(fps)) - fps) < 0.005;

/** How many pictures come before a timecode. With ; in front of the last number, a few numbers were left out on the way: 2 every minute at 29.97, but none every tenth minute */
const picturesAt = (timecode, rate) => {
  const [h, m, s, picture] = timecode.split(/[:;.]/).map(Number);
  const whole = Math.round(perSecond(rate));
  const minutes = h * 60 + m;
  const leftOut = timecode.includes(';') ? Math.round(whole / 15) * (minutes - Math.floor(minutes / 10)) : 0;
  return (minutes * 60 + s) * whole + picture - leftOut;
};
/** The moment a timecode stands for, in seconds. It counts pictures, so at 23.976 a second 01:00:00:00 comes 3.6 seconds after the hour */
export const secondsAt = (timecode, rate) => picturesAt(timecode, rate) / perSecond(rate);

const fraction = (text) => (text ?? '0/0').split('/').map(Number);

/** What a recording is like: rate (a fraction), pictures (how many), size (the way it's seen, so a phone held upright gives [1080, 1920]), hdr (true or false), sound ({ sides, rate } or null) and timecode (of its first picture, if it has one) */
export const probe = (file) => {
  const done = ffmpeg('ffprobe', ['-v', 'error', '-show_streams', '-show_format', '-of', 'json', file], { encoding: 'utf8' });
  if (done.status !== 0) throw new Error('can\'t be opened, so it\'s either damaged or not a recording');
  const { streams = [], format = {} } = JSON.parse(done.stdout);
  const v = streams.find((s) => s.codec_type === 'video' && !s.disposition?.attached_pic);
  if (!v) throw new Error('has no picture. Add music and other sound in the editing program');
  const seconds = Number(v.duration ?? format.duration);
  // A phone doesn't film evenly, so its average is something like 29.93. The rate it aims for is the other number, which can be nonsense in some files
  const [aim, average] = [fraction(v.r_frame_rate), fraction(v.avg_frame_rate)];
  const even = Math.abs(perSecond(aim) / perSecond(average) - 1) < 0.03;
  const rate = even && !isKnown(perSecond(aim)) ? aim : nearestRate(even ? perSecond(aim) : perSecond(average) || perSecond(aim));
  if (!Number.isFinite(seconds) && !/_pipe$/.test(format.format_name)) { // a picture doesn't say it either
    throw new Error(`doesn't say how long it is, which is common for recordings made in a browser. Turn it into a file that every editing program opens, and move the old one out of the folder: ffmpeg -i "${file}" -r 30 -c:v libx264 -crf 16 -pix_fmt yuv420p -c:a aac "${file.replace(/\.\w+$/, '')}.mp4"`);
  }
  if (!(seconds * perSecond(rate) > 1.5)) throw new Error('is a still picture. Add it in the editing program');
  const [across, down] = (v.sample_aspect_ratio ?? '1:1').split(':').map(Number);
  const size = [across && down ? Math.round((v.width * across) / down) : v.width, v.height];
  const turn = v.side_data_list?.find((d) => d.rotation !== undefined)?.rotation ?? 0;
  const a = streams.find((s) => s.codec_type === 'audio');
  return {
    rate,
    pictures: Math.max(1, Math.floor(seconds * perSecond(rate) + 0.01)),
    size: Math.abs(turn % 180) === 90 ? size.reverse() : size,
    hdr: ['arib-std-b67', 'smpte2084'].includes(v.color_transfer),
    sound: a ? { sides: a.channels, rate: Number(a.sample_rate) } : null,
    timecode: [v, ...streams, format].map((s) => s.tags?.timecode).find(Boolean),
  };
};

const plain = (text) => text.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const common = (a, b) => (b ? common(b, a % b) : a);
/** Times are fractions of a second, because the length of a picture (1/30 or 1001/30000) can't be written as a decimal */
const time = (pictures, [n, d]) => [pictures * d, n];
const sum = ([a, b], [c, d]) => [a * (d / common(b, d)) + c * (b / common(b, d)), b * (d / common(b, d))];
const say = ([a, b]) => (a % b ? `${a}/${b}s` : `${a / b}s`);
const tag = (name, about, inside = []) => {
  const start = `<${name}${Object.entries(about).filter(([, value]) => value !== undefined).map(([key, value]) => ` ${key}="${plain(String(value))}"`).join('')}`;
  return inside.length ? [`${start}>`, ...inside.map((line) => `  ${line}`), `</${name}>`] : [`${start}/>`];
};

/**
 * Writes the timeline. clips = [{ file, from, at, length, lane, mute, turn, scale }]
 *   file    { name, url, rate, pictures, size, sound, timecode }. size = null for a file that is only sound
 *   from    the picture of the file it begins with, counted in the file's own rate
 *   at      when it starts, and length, how long it is, both in pictures of the timeline
 *   lane    0 = one after another, without gaps. 1 and up = on top of those, -1 and down = sound below them
 */
export const fcpxml = ({ name, rate, size, clips, markers = [] }) => {
  const kinds = []; // every combination of size and frame rate once
  const formatOf = (r, [width, height]) => {
    const key = [...r, width, height].join();
    if (!kinds.includes(key)) kinds.push(key);
    return `f${kinds.indexOf(key) + 1}`;
  };
  const main = formatOf(rate, size);
  const files = [...new Set(clips.map((c) => c.file))];
  // An editing program finds a part of a file by its timecode, so it has to count from the same moment as the camera did
  const start = (file) => (file.timecode ? picturesAt(file.timecode, file.rate) : 0);
  const assets = files.flatMap((file, i) => tag('asset', {
    id: `a${i + 1}`, name: file.name, start: say(time(start(file), file.rate)), duration: say(time(file.pictures, file.rate)),
    ...(file.size && { hasVideo: 1, format: formatOf(file.rate, file.size) }),
    ...(file.sound && { hasAudio: 1, audioSources: 1, audioChannels: file.sound.sides, audioRate: file.sound.rate }),
  }, tag('media-rep', { kind: 'original-media', src: file.url })));
  const formats = kinds.flatMap((key, i) => {
    const [n, d, width, height] = key.split(',').map(Number);
    return tag('format', { id: `f${i + 1}`, frameDuration: `${d}/${n}s`, width, height, ...(i === 0 && { colorSpace: '1-1-1 (Rec. 709)' }) });
  });

  const below = clips.filter((c) => !c.lane).sort((a, b) => a.at - b.at);
  const clipTag = (clip, under) => {
    const { file, from, at, length, lane, mute, turn, scale } = clip;
    const first = time(start(file) + from, file.rate);
    /** The time of something on top, counted the way the clip under it counts */
    const inside = (moment) => say(sum(first, time(moment - at, rate)));
    const last = below[below.length - 1];
    const mine = (moment) => !lane && moment >= at && (moment < at + length || clip === last);
    return tag('asset-clip', {
      ref: `a${files.indexOf(file) + 1}`, name: file.name, lane: lane || undefined, offset: under ? under(at) : say(time(at, rate)), start: say(first), duration: say(time(length, rate)),
      tcFormat: file.timecode?.includes(';') ? 'DF' : 'NDF', audioRole: file.role,
    }, [
      ...(turn || scale ? tag('adjust-transform', { scale: scale && `${+scale.toFixed(5)} ${+scale.toFixed(5)}`, rotation: turn }) : []),
      ...(mute && file.sound ? tag('adjust-volume', { amount: '-96dB' }) : []),
      ...clips.filter((c) => c.lane && mine(c.at)).sort((a, b) => a.at - b.at).flatMap((c) => clipTag(c, inside)),
      ...markers.filter((m) => mine(m.at)).flatMap((m) => tag('marker', { start: inside(m.at), duration: say(time(1, rate)), value: m.name })),
    ]);
  };
  const whole = Math.max(...below.map((c) => c.at + c.length));
  const lines = tag('fcpxml', { version: '1.9' }, [
    ...tag('resources', {}, [...formats, ...assets]),
    // The timeline starts at 0 and not at an hour, and at 29.97 and 59.94 its timecode leaves out numbers to keep up with the clock. So the times in a caption file are the times of the timeline
    ...tag('library', {}, tag('event', { name }, tag('project', { name }, tag('sequence', { format: main, duration: say(time(whole, rate)), tcStart: '0s', tcFormat: [30, 60].some((n) => rate[0] === n * 1000) ? 'DF' : 'NDF', audioLayout: 'stereo', audioRate: '48k' },
      tag('spine', {}, below.flatMap((c) => clipTag(c))))))),
  ]);
  return ['<?xml version="1.0" encoding="UTF-8"?>', '<!DOCTYPE fcpxml>', ...lines, ''].join('\n');
};
