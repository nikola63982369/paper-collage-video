#!/usr/bin/env node
// Builds a web page that plays 1–3 versions of a clip and lets people download them. You get a folder that can be uploaded to any website
//   node build_page.mjs clip.mp4 --title "Title of the clip"
//   node build_page.mjs a.mp4 b.mp4 --title "Title of the clip" --label "Without frame" --label "With frame" --credits CREDITS.md --link https://…
// Options: --out <folder> (default out/page)  --cover <second the cover is taken from> (default 1.7)  --note "a note under the clip" (once for each clip, in order)
//          --lang th  puts the page's own text in Thai
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { FIT, formatProblems, measure, playbackProblems } from '../template/scripts/check_video.mjs';
import { ffmpeg } from '../template/scripts/ffmpeg.mjs';
import { filesIn } from './folder.mjs';

const PAGE = fileURLToPath(new URL('../skills/share/page.html', import.meta.url));
/** The same page in Thai: "page" holds the texts of page.html, "words" those below, "credits" the opening line of the credits */
const THAI = fileURLToPath(new URL('../skills/share/page.th.json', import.meta.url));
/** Texts put together from the clip's own data */
const WORDS = {
  label: 'Version {n}',
  start: 'Tap the clip to play. {seconds} seconds',
  sound: ', with sound',
  save: 'Download video ({size} MB)',
  about: 'Video player page: {title}. Play it here or download the MP4.',
  tabs: 'Versions of the clip',
  credits: 'Credits',
  by: 'by',
  music: 'Music',
  sounds: 'Sounds',
};
const ONE_PRESS = 16 * 1024 * 1024; // up to this size, one press gets the file in Chrome and Firefox. Anything larger opens a window that asks first
const COVER = 1.7; // the second the cover is taken from: the first scene with all its text up. Later on, it could easily land on a cut
const STREAM = 4.5; // average Mbps of the file that plays on the page. Anything heavier stutters on mobile data, so a lighter file is made for playing
const USAGE = 'Usage: node build_page.mjs <clip.mp4> [another version.mp4] --title "Title of the clip" [--label name of the version] [--note note] [--credits CREDITS.md] [--link address of this page] [--cover seconds] [--lang th] [--out folder]';

const fail = (message) => {
  console.error(message);
  process.exit(1);
};
const escape = (text) => text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
const inScript = (value) => JSON.stringify(value).replaceAll('<', '\\u003c');
/** The same as escape, with web addresses that can be pressed. A bracket belongs to the address when both halves of the pair are in it, as in Moon_(song) */
const linked = (text) => text.split(/(https?:\/\/(?:\([^\s"'<>()]*\)|[^\s"'<>()])*(?:\([^\s"'<>()]*\)|[^\s"'<>.,;:!?()[\]]))/).map((part, i) => (i % 2 ? `<a href="${escape(part)}">${escape(part)}</a>` : escape(part))).join('');
const say = (text, values) => text.replace(/\{(\w+)\}/g, (_, name) => values[name]);
/** Longer texts go first, because some texts are part of others */
const translate = (text, pairs) => Object.entries(pairs).sort(([a], [b]) => b.length - a.length).reduce((done, [english, thai]) => done.replaceAll(english, () => thai), text);

const readArgs = () => {
  const files = [];
  const options = { title: [], label: [], note: [], credits: [], link: [], cover: [], lang: [], out: [] };
  const args = process.argv.slice(2);
  for (let i = 0; i < args.length; i++) {
    if (!args[i].startsWith('--')) files.push(args[i]);
    else if (options[args[i].slice(2)] && i + 1 < args.length) options[args[i].slice(2)].push(args[++i]);
    else fail(USAGE);
  }
  if (files.length < 1 || files.length > 3 || !options.title[0]?.trim() || !['en', 'th'].includes(options.lang[0] ?? 'en')) fail(USAGE);
  for (const f of [...files, ...options.credits]) if (!existsSync(f)) fail(`Can't find ${f}`);
  return { files, ...options };
};

const encode = (from, to, ...how) => {
  // V = a real video, and not a cover picture
  const done = ffmpeg('ffmpeg', ['-v', 'error', '-y', '-i', path.resolve(from), '-map', '0:V:0', '-map', '0:a:0?', '-vf', FIT, '-c:v', 'libx264',
    '-force_key_frames', 'expr:gte(t,n_forced*2)', ...how, '-movflags', '+faststart', to], { encoding: 'utf8' });
  if (done.status !== 0) throw new Error(`Couldn't convert ${from}\n${done.stderr}`);
};

/**
 * The file for downloading: the original if phones can open it and it's light enough, otherwise a new one compressed to fit one press
 * (a very long clip would look blocky, so it stays at its size). Returns true if it was compressed
 */
const makePost = (from, to, v) => {
  const foreign = formatProblems(v).length > 0;
  if (foreign) {
    console.log(`Converting ${path.basename(to)} so that every phone can open it`);
    encode(from, to, '-crf', '20', '-maxrate', '8M', '-bufsize', '12M', '-c:a', 'aac', '-b:a', '160k');
  } else copyFileSync(from, to);
  if (statSync(to).size <= ONE_PRESS) return false;
  const rates = [0.965, 0.9, 0.82].map((room) => Math.min(8000, Math.floor((ONE_PRESS * 8 * room) / v.durationSec / 1000) - 192)).filter((kbps) => kbps >= 3000);
  if (rates.length) console.log(`Compressing ${path.basename(to)} so that one press downloads it`);
  for (const kbps of rates) {
    encode(from, to, '-b:v', `${kbps}k`, '-maxrate', '8M', '-bufsize', '12M', '-c:a', 'aac', '-b:a', '192k');
    if (statSync(to).size <= ONE_PRESS) return true;
  }
  if (rates.length && !foreign) copyFileSync(from, to);
  return false;
};

const mb = (file) => Math.max(1, Math.round(statSync(file).size / 1e6));

/** The full version in CREDITS.md as a list of links */
const creditsHtml = (file, words, thai) => {
  const text = readFileSync(file, 'utf8');
  // When only the music needs a credit, there is one text to paste, with no heading of its own. A line of three backticks ends the text
  const block = (text.match(/### Full version[^]*?```text\r?\n([^]*?)\r?\n```\r?$/m) ?? text.match(/## Text to paste[^]*?```text\r?\n([^]*?)\r?\n```\r?$/m))?.[1];
  // A clip that owes nobody a credit has no list. Any other clip must not go out without the names
  if (!block && /creativecommons\.org\/licenses\/by\//.test(text)) throw new Error(`${file} names work under CC BY but has no text to put on the page. Run npm run storyboard in the clip's project to write the file again`);
  if (!block) return '';
  const rows = [];
  let open = false;
  const close = () => { if (open) rows.push('</ul>'); open = false; };
  for (const line of block.split(/\r?\n/).filter((l) => l.trim())) {
    const item = line.match(/^• "(.*)" by (.*) (https?:\/\/\S+)$/);
    const licence = line.match(/^(CC BY \S+) (https?:\/\/\S+)$/);
    const sound = line.match(/^(Music|Sounds): (.*)$/);
    if (!item) close();
    if (item) rows.push(`<li><a href="${escape(item[3])}">${escape(item[1])}</a> ${words.by} ${escape(item[2])}</li>`);
    else if (licence) {
      rows.push(`<p><a href="${escape(licence[2])}">${escape(licence[1])}</a></p>\n<ul>`);
      open = true;
    } else if (sound) rows.push(`<p>${words[sound[1].toLowerCase()]}: ${linked(sound[2])}</p>`);
    else rows.push(`<p>${linked(rows.length ? line : translate(line, thai))}</p>`); // only the first line is the kit's own. The rest can hold names
  }
  close();
  return `<details>\n<summary>${words.credits}</summary>\n${rows.join('\n')}\n</details>`;
};

/** Files made by an earlier run, read from the list on that page itself. Everything else belongs to the user and must not be touched */
const madeBefore = (site) => {
  try {
    const [, list] = readFileSync(path.join(site, 'index.html'), 'utf8').match(/^ *const films = (\[.*\]);$/m);
    return ['index.html', ...JSON.parse(list).flatMap((c) => [c.play, c.post, c.cover])];
  } catch {
    return []; // no earlier page, or one that this command didn't make
  }
};

/** Builds everything in a temporary folder, then moves it into place. If something fails on the way, the earlier page is still complete */
const build = () => {
  const args = readArgs();
  const target = path.resolve(args.out[0] ?? path.join('out', 'page'));
  if (existsSync(target) && !statSync(target).isDirectory()) fail(`${target} is a file. Point --out to a new folder`);
  const before = madeBefore(target);
  const here = existsSync(target) ? filesIn(target) : [];
  if (here.some((f) => !before.includes(f)) || args.files.some((f) => path.dirname(path.resolve(f)) === target)) fail(`The folder ${target} has other files in it. Point --out to a new folder`);
  mkdirSync(path.dirname(target), { recursive: true });
  const making = mkdtempSync(`${target}-`);
  try {
    const clips = fillSite(making, args);
    mkdirSync(target, { recursive: true });
    for (const f of here) rmSync(path.join(target, f));
    for (const f of filesIn(making)) renameSync(path.join(making, f), path.join(target, f));
    console.log(`Built the page in ${target}`);
    for (const c of clips) if (c.foreign.length) console.log(`${c.post} on this page is converted, because some phones can't open the original:\n${c.foreign.map((why) => `  - ${why.replace(/ Use --.*$/, '')}`).join('\n')}`);
    for (const c of clips) if (c.original) console.log(`${c.post} on this page is compressed to ${mb(path.join(target, c.post))} MB, and the original is ${c.original} MB. For the sharpest picture, use the original file`);
    for (const c of clips) if (statSync(path.join(target, c.post)).size > ONE_PRESS) console.log(`${c.post} is larger than 16 MB, so a window asks for confirmation before it downloads`);
    console.log(JSON.stringify(filesIn(target).map((f) => ({ as: f, path: path.join(target, f) })), null, 2));
  } finally {
    rmSync(making, { recursive: true, force: true });
  }
};

const fillSite = (site, { files, title: [title], label, note, credits: [credits], link: [link = ''], cover: [cover], lang: [lang = 'en'] }) => {
  const thai = lang === 'th' ? JSON.parse(readFileSync(THAI, 'utf8')) : { page: {}, words: {}, credits: {} };
  const words = { ...WORDS, ...thai.words };
  const taken = new Set();
  const clips = files.map((file, i) => {
    const id = `clip${i + 1}`;
    const v = measure(file);
    // The name people see when they download: plain English letters, which work on every device and website
    const name = path.parse(file).name.normalize('NFKD').replace(/[^\w.-]+/g, '-').replace(/^[-.]+|[-.]+$/g, '') || 'video';
    let base = name;
    // Windows and macOS don't tell Clip from clip, so names count as the same even if only their capitals differ
    for (let n = i + 1; taken.has(base.toLowerCase()) || /^clip\d_play$/i.test(base); n++) base = `${name}-${n}`;
    taken.add(base.toLowerCase());
    const post = `${base}.mp4`;
    const squeezed = makePost(file, path.join(site, post), v);

    const ready = measure(path.join(site, post));
    const play = ready.averageMbps <= STREAM && playbackProblems({ ...ready, hasAudio: true }).length === 0 ? post : `${id}_play.mp4`;
    if (play !== post) {
      console.log(`Making a lighter file to play on the page (${post})`);
      encode(file, path.join(site, play), '-crf', '23', '-maxrate', '4M', '-bufsize', '6M', '-c:a', 'aac', '-b:a', '128k');
    }
    const picture = `${id}_cover.jpg`;
    const at = Math.min(Number(cover ?? COVER) || 0, Math.max(0, v.durationSec - 0.1));
    // JPEG always uses the color formula bt601, and the video uses bt709. Without converting, the cover's colors don't match the clip's
    const shot = ffmpeg('ffmpeg', ['-v', 'error', '-y', '-ss', String(at), '-i', path.resolve(file), '-frames:v', '1', '-vf', "scale='min(720,iw)':-2:out_color_matrix=bt601:out_range=pc,format=yuvj420p", '-q:v', '3', path.join(site, picture)], { encoding: 'utf8' });
    if (shot.status !== 0) throw new Error(`Couldn't make the cover picture of ${file}\n${shot.stderr}`);
    return {
      id, play, post, cover: picture,
      original: squeezed ? mb(file) : null,
      foreign: formatProblems(v),
      label: label[i] ?? say(words.label, { n: i + 1 }),
      note: note[i] ?? '',
      start: say(words.start, { seconds: Math.round(v.durationSec) }) + (v.hasAudio ? words.sound : ''),
      save: say(words.save, { size: mb(path.join(site, post)) }),
    };
  });

  const [first] = clips;
  const fill = {
    __TITLE__: escape(title),
    __HEADING__: title.trim().split(/\s+/).map((word) => `<span>${escape(word)}</span>`).join(' '),
    __ABOUT__: escape(say(words.about, { title })),
    __TABS__: clips.length < 2 ? '' : `<div class="tabs" role="group" aria-label="${words.tabs}">\n${clips.map((c, i) => `<button id="${c.id}" type="button" aria-pressed="${i === 0}">${escape(c.label)}</button>`).join('\n')}\n</div>\n`,
    __SAVE__: escape(first.save),
    __LINK__: escape(link),
    __START__: escape(first.start),
    __COVER__: first.cover,
    __PLAY__: first.play,
    __CREDITS__: credits ? creditsHtml(credits, words, thai.credits) : '',
    '/*CLIPS*/[]': inScript(clips.map(({ original, foreign, ...shown }) => shown)),
    '/*SIZES*/{}': inScript(Object.fromEntries(readdirSync(site).filter((f) => f.endsWith('.mp4')).map((f) => [f, statSync(path.join(site, f)).size]))),
  };
  // Comments are for people who edit the template. The published page doesn't need them
  let html = readFileSync(PAGE, 'utf8').replace(/<!--[^]*?-->\r?\n?/g, '').replace(/^\s*\/\/.*\r?\n/gm, '').replace(/ \/\/ .*$/gm, '');
  // Translated before the clip's data goes in, so the user's own title and notes stay as they are
  html = translate(html, thai.page);
  for (const [slot, value] of Object.entries(fill)) html = html.replaceAll(slot, () => value);
  writeFileSync(path.join(site, 'index.html'), html);
  return clips;
};

try {
  build();
} catch (error) {
  fail(error.message);
}
