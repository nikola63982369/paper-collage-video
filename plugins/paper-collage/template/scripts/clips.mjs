// Gets clips ready to be a layer: npm run clips
// Put them in raw_fg/ next to your pictures: .mp4 .mov .m4v .webm .mkv .avi or a .gif that moves, from a phone, a camera, an AI video tool or a 3D program
//   starts with bg_              full-screen background, cropped to the shape of the screen
//   has see-through parts        they stay see-through (.webm, .gif, ProRes 4444)
// Every clip comes out upright, silent and at 24 frames a second in public/assets/. HDR from a phone gets ordinary colors, because the finished video has those
//   npm run clips street 12.5    starts street at 12.5 seconds, because at most 12 seconds of a clip are kept
import { existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { ffmpeg } from './ffmpeg.mjs';
import { ROOT, isMain, loadTs } from './load_ts.mjs';
import { keyOf } from './root.mjs';

const RAW = path.join(ROOT, 'raw_fg');
const ASSETS = path.join(ROOT, 'public', 'assets');
const SAVED = path.join(ROOT, 'src', 'data', 'clips.json');
const CLIP = /\.(mp4|mov|m4v|webm|mkv|avi|gif)$/i;
const FPS = 24;
const LONGEST = 12; // seconds. No scene is on screen for longer
const FRAME = [1188, 2112]; // 10% larger than the screen, like the backgrounds made by remove_bg.py

const even = (n) => Math.max(2, Math.round(n / 2) * 2);
const nameOf = (file) => path.parse(file).name;

const lastLine = (done) => String(done.stderr).trim().split('\n').at(-1).replace(/^.*?raw_fg[\\/]/, '');

/** What a file holds: its size the way it's shown, its length, and how its colors are written */
const probe = (file) => {
  const done = ffmpeg('ffprobe', ['-v', 'error', '-show_streams', '-show_format', '-count_packets', '-of', 'json', file]);
  if (done.status !== 0) throw new Error(`can't be opened, so it's either damaged or not a clip (${lastLine(done)})`);
  const { streams, format } = JSON.parse(done.stdout);
  const v = streams.find((s) => s.codec_type === 'video' && !s.disposition?.attached_pic);
  if (!v) throw new Error('has sound but no picture. A recording of your voice goes into raw_voice/');
  const [across, down] = (v.sample_aspect_ratio ?? '1:1').split(':').map(Number);
  const size = [across && down ? (v.width * across) / down : v.width, v.height];
  const turn = v.side_data_list?.find((d) => d.rotation !== undefined)?.rotation ?? 0;
  const frames = Number(v.nb_read_packets);
  if (frames < 2) throw new Error('has only one picture. Save it as PNG and use scripts/remove_bg.py');
  return {
    size: Math.abs(turn % 180) === 90 ? size.reverse() : size,
    rate: v.avg_frame_rate.split('/').reduce((a, b) => a / b),
    begins: Math.max(0, Number(v.start_time ?? 0) - Number(format.start_time ?? 0)), // on a phone the sound can start before the picture
    seconds: Number(v.duration ?? format.duration),
    // The frames of a .webm don't say that they are see-through, only its header does. A GIF can always have see-through parts
    alpha: v.tags?.ALPHA_MODE === '1' || v.tags?.alpha_mode === '1' || /^(yuva|rgba|bgra|argb|abgr|gbrap|ya)/.test(v.pix_fmt),
    codec: v.codec_name,
    hdr: ['arib-std-b67', 'smpte2084'].includes(v.color_transfer) ? v.color_transfer : null,
    matrix: v.color_space,
    rgb: /^(rgb|bgr|gbr|argb|abgr|pal8)/.test(v.pix_fmt),
  };
};

/** The filters that crop, shrink and recolor a clip. It never gets larger than it was */
const picture = ({ size: [w, h], codec, hdr, matrix, rgb, alpha }, background) => {
  const steps = [];
  let [W, H] = [w, h];
  if (background) {
    [W, H] = w / h > FRAME[0] / FRAME[1] ? [(h * FRAME[0]) / FRAME[1], h] : [w, (w * FRAME[1]) / FRAME[0]];
    steps.push(`crop=iw*${W / w}:ih*${H / h}`);
  }
  const k = Math.min(1, FRAME[0] / W, FRAME[1] / H);
  const to = `${even(W * k)}:${even(H * k)}`;
  if (hdr) {
    // White paper is 203 nits in HDR and plain white here. What is brighter than that gets squeezed into the last few steps below white, so clouds and lamps keep their shape
    steps.push(`scale=${to}:flags=lanczos`, `zscale=tin=${hdr}:pin=bt2020:min=bt2020nc:rin=tv:t=linear:p=bt709:m=gbr:npl=203`, 'format=gbrpf32le', 'tonemap=tonemap=mobius:param=0.6:peak=5:desat=0',
      'zscale=tin=linear:pin=bt709:min=gbr:t=bt709:m=bt709:p=bt709:r=tv', 'format=yuv420p');
  } else {
    // A clip that doesn't say how its colors are written: HD ones are bt709, whatever ffmpeg thinks. Only VP8 is always bt601
    const from = !rgb && codec !== 'vp8' && (!matrix || matrix === 'unknown') && Math.min(w, h) >= 700 ? ':in_color_matrix=bt709' : '';
    // A browser reads the colors of see-through clips (VP8) as bt601
    steps.push(`scale=${to}:flags=lanczos${from}:out_color_matrix=${alpha ? 'bt601' : 'bt709'}:out_range=tv`, `format=${alpha ? 'yuva420p' : 'yuv420p'}`);
  }
  return steps.join(',');
};

const convert = (file, from) => {
  const about = probe(path.join(RAW, file));
  const startOver = `To start at its beginning: npm run clips ${nameOf(file)} 0`;
  if (from >= about.seconds) throw new Error(`is only ${about.seconds.toFixed(1)} s long, so it can't start at ${from} s. ${startOver}`);
  const alpha = about.alpha && !about.hdr;
  const target = `${nameOf(file)}.${alpha ? 'webm' : 'mp4'}`;
  const draft = path.join(ASSETS, `.${target}`); // so a clip that fails halfway leaves the one from before alone
  const done = ffmpeg('ffmpeg', ['-v', 'error', '-y',
    // Leaves out a picture as soon as it's more than half a frame late. ffmpeg would wait until the clip is 2 frames behind
    ...(about.rate > FPS ? ['-frame_drop_threshold', (FPS / about.rate - 0.5).toFixed(3)] : []),
    // ffmpeg's own decoders leave out the see-through part of a .webm
    ...(alpha && about.codec === 'vp8' ? ['-c:v', 'libvpx'] : alpha && about.codec === 'vp9' ? ['-c:v', 'libvpx-vp9'] : []),
    '-ss', String(about.begins + from), '-t', String(LONGEST), '-i', path.join(RAW, file),
    '-map', '0:v:0', '-an', '-sn', '-dn', '-map_metadata', '-1', '-vf', picture({ ...about, alpha }, /^bg_/.test(file)), '-r', String(FPS), '-g', '12',
    ...(alpha
      ? ['-c:v', 'libvpx', '-auto-alt-ref', '0', '-crf', '8', '-b:v', '8M', '-deadline', 'good', '-cpu-used', '3', '-threads', '4', '-f', 'webm']
      : ['-c:v', 'libx264', '-preset', 'medium', '-crf', '17', '-x264-params', 'colorprim=bt709:transfer=bt709:colormatrix=bt709', '-movflags', '+faststart', '-f', 'mp4']),
    draft]);
  try {
    if (done.status !== 0) throw new Error(`can't be converted (${lastLine(done)})`);
    const [made] = JSON.parse(ffmpeg('ffprobe', ['-v', 'error', '-count_packets', '-show_entries', 'stream=width,height,nb_read_packets', '-of', 'json', draft]).stdout || '{}').streams ?? [];
    if (!(Number(made?.nb_read_packets) > 0)) throw new Error(`has no more picture at ${from} s, only sound, so it can't start there. ${startOver}`);
    renameSync(draft, path.join(ASSETS, target));
    return { target, whole: about.seconds, clip: { frames: Number(made.nb_read_packets), width: made.width, height: made.height, ...(from && { from }) } };
  } finally {
    rmSync(draft, { force: true });
  }
};

const make = async ([wanted, second, ...more]) => {
  if (more.length || (second !== undefined && !(Number(second) >= 0))) throw new Error('Usage: npm run clips  or, to start a clip somewhere else: npm run clips street 12.5');
  let files = (existsSync(RAW) ? readdirSync(RAW) : []).filter((f) => CLIP.test(f)).sort();
  if (!files.length) throw new Error('There is no clip in raw_fg/ yet. Put a .mp4, .mov, .webm or .gif there and run this again');
  if (wanted !== undefined) {
    const names = files.map(nameOf);
    files = files.filter((f) => nameOf(f) === nameOf(wanted) || f === wanted);
    if (!files.length) throw new Error(`There is no clip named ${wanted} in raw_fg/. It has ${names.join(', ')}`);
  }
  mkdirSync(ASSETS, { recursive: true });
  const { PIECES } = await loadTs('src/data/pieces.ts');
  const clips = existsSync(SAVED) ? JSON.parse(readFileSync(SAVED, 'utf8')) : {};
  const before = (name) => [`assets/${name}.mp4`, `assets/${name}.webm`].filter((src) => clips[src]);
  const pictures = readdirSync(ASSETS).filter((f) => /\.(webp|png|jpe?g)$/i.test(f));
  const lines = [];
  let failed = false;

  for (const [i, file] of files.entries()) {
    const name = nameOf(file);
    try {
      const twins = files.filter((f) => nameOf(f).toLowerCase() === name.toLowerCase());
      if (twins.length > 1) {
        if (files.indexOf(twins[0]) === i) throw new Error(`skipped, because they would become the same clip. Keep one of them in raw_fg/, or give each a name of its own`, { cause: twins.join(' and ') });
        continue;
      }
      if (!/^\w+$/.test(name)) throw new Error('has a name that can\'t be used. It can only have English letters, digits and _, for example street.mov');
      const taken = pictures.find((f) => nameOf(f).toLowerCase() === name.toLowerCase());
      if (taken) throw new Error(`skipped, because public/assets/ already has a picture with that name, ${taken}. Give the clip another one`);
      const from = second === undefined ? clips[before(name)[0]]?.from ?? 0 : Number(second);
      const { target, whole, clip } = convert(file, from);
      for (const src of before(name)) {
        if (src !== `assets/${target}`) rmSync(path.join(ROOT, 'public', src), { force: true });
        delete clips[src];
      }
      clips[`assets/${target}`] = clip;
      console.log(`${file} -> ${path.join('public', 'assets', target)}  ${(clip.frames / FPS).toFixed(1)} s`);
      if (whole - from > LONGEST + 0.05) console.log(`  Only the first ${LONGEST} s were kept${from ? ` from ${from} s on` : ''}, of ${whole.toFixed(1)} s. To start somewhere else: npm run clips ${name} 5`);
      if (!PIECES[name]) lines.push(`  ${keyOf(name)}: { kind: '${/^bg_/.test(name) ? 'bg' : target.endsWith('.webm') ? 'fg' : 'photo'}', prompt: 'describe the clip in English', from: ['${name}'] },`);
    } catch (error) {
      failed = true;
      console.error(`${error.cause ?? file}: ${error.message}`);
    }
  }
  // Clips that aren't there anymore
  for (const src of Object.keys(clips)) if (!existsSync(path.join(ROOT, 'public', src))) delete clips[src];
  writeFileSync(SAVED, `${JSON.stringify(Object.fromEntries(Object.entries(clips).sort()), null, 1)}\n`);
  if (lines.length) console.log(`\nAdd these lines to src/data/pieces.ts, then add the owner of each clip to src/data/credits.ts\n${lines.join('\n')}`);
  if (failed) process.exitCode = 1;
};

if (isMain(import.meta.url)) {
  try {
    await make(process.argv.slice(2));
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
