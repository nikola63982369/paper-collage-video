// Finds pictures that may be changed and used commercially (CC BY, CC0, public domain) on Openverse and Wikimedia Commons
//   npm run photos "hot air balloon"          searches and puts previews in out/photos/. Look at them before you choose
//   npm run photos background "night sky"     finds only pictures large enough to fill the tall screen
//   npm run photos get 3 balloon_photo        downloads picture 3 at full size to raw_fg/balloon_photo.jpg, with its credit
// A picture with a recognizable face, a logo or someone else's artwork may need further permission, even when its license is free
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { ROOT, isMain, keyOf } from './root.mjs';

const FOUND = path.join(ROOT, 'out', 'photos');
/** Wikimedia lets people who give a contact search more often (200 instead of 10 times a minute). Set your own in PHOTOS_CONTACT. It goes to Wikimedia only, and the search works without one too */
const headers = (site) => ({ 'User-Agent': `paper-collage-kit/1.0${process.env.PHOTOS_CONTACT && /(^|\.)wikimedia\.org$/.test(site) ? ` (${process.env.PHOTOS_CONTACT})` : ''}` });
/** Wikidata ids of the licenses CC0 and CC BY 4.0, 3.0 and 2.0, so Commons filters while it searches (most pictures there are SA, which can't be used) */
const COMMONS_LICENSES = ['Q6938433', 'Q20007257', 'Q14947546', 'Q19125117'].map((id) => `P275=${id}`).join('|');
const SMALLEST = 700; // if the long side is smaller than this, the picture looks blocky as a large piece
const SCREEN = { width: 1080, height: 1920 }; // a background is cropped to this shape, so it needs at least this much on both sides
const clean = (text) => String(text ?? '').replace(/[\u0000-\u001f\u007f-\u009f]/g, ' ').replace(/<[^>]*>/g, ' ').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#0?39;/g, "'").replace(/\s+/g, ' ').trim();

/** Links to real web pages only (control characters hidden in a link are turned into %xx) */
const webLink = (url) => (URL.canParse(url ?? '') && /^https?:$/.test(new URL(url).protocol) ? new URL(url).href : null);

/** Links that this program fetches by itself: over https, and only from a site on the internet, so no search result can send a request to a device on your own network */
const fetchable = (url) => {
  const link = webLink(url)?.replace(/^http:/, 'https:');
  const site = link && new URL(link).hostname.replace(/\.$/, '');
  return site && /\.[a-z][a-z0-9-]*$/.test(site) && !/\.(local|localhost|internal|intranet|lan|home|arpa)$/.test(site) ? link : null;
};

/** Pictures that can really be used: the license and the source are known, and so is the photographer if the license requires a credit */
const usable = (background) => (p) =>
  p.license && p.page && p.file && (p.author || !p.license.startsWith('CC BY')) &&
  (background ? p.width >= SCREEN.width && p.height >= SCREEN.height : Math.max(p.width, p.height) >= SMALLEST);
const finish = (p) => ({ ...p, title: p.title || 'Untitled', author: p.author || 'Unknown author' });

export const fromOpenverse = ({ results = [] }, { background = false } = {}) =>
  results.map((r) => ({
    title: clean(r.title),
    author: clean(r.creator),
    license: r.license === 'cc0' ? 'CC0' : r.license === 'pdm' ? 'PDM' : r.license === 'by' && /^(1\.0|2\.0|2\.5|3\.0|4\.0)$/.test(r.license_version) ? `CC BY ${r.license_version}` : null,
    page: webLink(r.foreign_landing_url),
    file: fetchable(r.url),
    thumb: fetchable(r.thumbnail),
    width: r.width ?? 0,
    height: r.height ?? 0,
  })).filter(usable(background)).map(finish);

/** Large pictures use a size that Commons keeps ready (its widths are 1920 and 3840 px), because full-size files are limited much more strictly. 1920 px wide is enough for a piece. A wide background loses its sides, so it takes the size that is still high enough */
const fileOf = ({ width, height, url, thumburl = '' }, background) => {
  const size = [1920, 3840].find((w) => w < width && (!background || (height * w) / width >= SCREEN.height));
  const big = thumburl.replace(/\d+px-(?=[^/]*$)/, `${size}px-`);
  return size && big !== thumburl ? big : url;
};

export const fromCommons = ({ query }, { background = false } = {}) =>
  Object.values(query?.pages ?? {}).filter((p) => p.imageinfo?.[0]).sort((a, b) => (a.index ?? 0) - (b.index ?? 0)).map((p) => {
    const [i] = p.imageinfo;
    const name = i.extmetadata?.LicenseShortName?.value ?? '';
    return {
      title: clean(p.title.replace(/^File:/, '').replace(/\.\w+$/, '')),
      author: clean(i.extmetadata?.Artist?.value),
      license: name === 'CC0' ? 'CC0' : /^CC BY (1\.0|2\.0|2\.5|3\.0|4\.0)$/.test(name) ? name : null,
      page: webLink(i.descriptionurl),
      file: fetchable(fileOf(i, background)),
      thumb: fetchable(i.thumburl),
      width: i.width,
      height: i.height,
    };
  }).filter(usable(background)).map(finish);

/** A line ready to paste into src/data/credits.ts */
export const creditLine = (name, { title, author, license, page }) => {
  const quote = (text) => `'${clean(text).replaceAll('\\', '\\\\').replaceAll("'", "\\'")}'`;
  return `${keyOf(name)}: { title: ${quote(title)}, author: ${quote(author)}, license: '${license}', page: ${quote(page)} },`;
};

export const safeName = (name) => /^[A-Za-z]\w*$/.test(name ?? '');

/** Longer than any name. Some photographers write a whole paragraph where the site asks for their name */
const LONG = 60;
const short = (text) => (text.length > LONG ? `${[...text].slice(0, LONG).join('')}…` : text);

/** Downloads from a picture site. If the site asks for a wait of up to a minute, it waits and tries again, three times at most */
export const get = async (url) => {
  let link = url;
  for (let turn = 1, moves = 0; ;) {
    const safe = fetchable(link);
    if (!safe) throw new Error(`${clean(link)} isn't a web address that this program downloads from`);
    const site = new URL(safe).hostname;
    const answer = await fetch(safe, { headers: headers(site), redirect: 'manual', signal: AbortSignal.timeout(30000) });
    if (answer.ok) return answer;
    // A picture that has moved: the new address has to pass the same check
    // Header text arrives as single bytes. Read them as UTF-8, because some sites write the letters of other languages into the address as they are
    const next = answer.status > 300 && answer.status < 400 && Buffer.from(answer.headers.get('location') ?? '', 'latin1').toString();
    if (next && ++moves <= 5) {
      link = URL.canParse(next, safe) ? new URL(next, safe).href : next;
      continue;
    }
    if (answer.status !== 429) throw new Error(`${site} answered ${answer.status}`);
    const wait = Number(answer.headers.get('retry-after')) || 0;
    if (turn++ === 3 || wait > 60) {
      const when = wait > 5400 ? `${Math.ceil(wait / 3600)} hours` : wait > 60 ? `${Math.ceil(wait / 60)} minutes` : '1 minute';
      throw new Error(`${site} limits how often you can ask. Try again in about ${when}. Until then, you can search and download on its website${/wikimedia/.test(site) && !process.env.PHOTOS_CONTACT ? ' (set the environment variable PHOTOS_CONTACT to your email address or your own link, and this site lets you search more often)' : ''}`);
    }
    if (wait > 3) console.error(`${site} asks us to wait ${wait} seconds`);
    await new Promise((next) => setTimeout(next, (wait + 0.5) * 1000));
  }
};

/** Commons answers 200 even when its search is too busy, and puts the reason in error. Tries three times */
export const getJson = async (url, pause = 6000) => {
  for (let turn = 1; ; turn++) {
    const { error, ...data } = await (await get(url)).json();
    if (!error) return data;
    if (turn === 3) throw new Error(`${new URL(url).hostname} answered: ${clean(error.info ?? error.code)}`);
    await new Promise((next) => setTimeout(next, pause));
  }
};

const search = async (words, background = false) => {
  // Many pictures are too small for a background, so that search asks for more of them
  const openverse = `https://api.openverse.org/v1/images/?${new URLSearchParams({ q: words, license: 'by,cc0,pdm', ...(background ? { size: 'large', page_size: '20' } : { page_size: '12' }) })}`;
  const commons = `https://commons.wikimedia.org/w/api.php?${new URLSearchParams({
    action: 'query', format: 'json', generator: 'search', gsrsearch: `${words} filetype:bitmap ${background ? `filew:>${SCREEN.width - 1} fileh:>${SCREEN.height - 1} ` : ''}haswbstatement:${COMMONS_LICENSES}`, gsrnamespace: '6', gsrlimit: '20',
    prop: 'imageinfo', iiprop: 'url|size|extmetadata', iiurlwidth: '480',
  })}`;
  const [a, b] = await Promise.allSettled([getJson(openverse).then((data) => fromOpenverse(data, { background })), getJson(commons).then((data) => fromCommons(data, { background }))]);
  for (const [site, r] of [['Openverse', a], ['Wikimedia Commons', b]]) if (r.status === 'rejected') console.error(`Couldn't search ${site}: ${r.reason.message}`);
  if (a.status === 'rejected' && b.status === 'rejected') throw new Error('Neither site can be searched right now');
  const found = [...(a.value ?? []), ...(b.value ?? []).slice(0, 8)];
  if (!found.length) return console.log(`No picture you can use${background ? ` as a background (at least ${SCREEN.width}×${SCREEN.height})` : ''} was found for "${words}"${a.status === b.status ? '' : ' on the site that could be searched'}. Try a broader word in English`);

  mkdirSync(FOUND, { recursive: true });
  // Deletes only the results of the previous search. People may have put their own files in this folder
  for (const name of readdirSync(FOUND)) if (/^(\d+\.jpg|results\.json)$/.test(name)) rmSync(path.join(FOUND, name));
  // The source sites ask for no more than three downloads at the same time
  const queue = found.entries();
  const missing = new Set();
  await Promise.all([1, 2, 3].map(async () => {
    for (const [i, p] of queue) {
      try {
        writeFileSync(path.join(FOUND, `${i + 1}.jpg`), Buffer.from(await (await get(p.thumb ?? p.file)).arrayBuffer()));
      } catch {
        missing.add(i);
      }
    }
  }));
  writeFileSync(path.join(FOUND, 'results.json'), JSON.stringify(found.map((p) => ({ ...p, ...(background && { background }) })), null, 2));
  found.forEach((p, i) => console.log(`${String(i + 1).padStart(2)}  ${p.license.padEnd(9)}  ${p.width}×${p.height}  ${short(p.title)}  by ${short(p.author)}\n    ${p.page}${missing.has(i) ? '  (the preview failed to download, so open the link)' : ''}`));
  console.log(`\nLook at the previews in ${path.relative(process.cwd(), FOUND)}/ before you choose${background ? '. The middle of a wide one is what fills the screen' : ''}, then run: npm run photos get <number> <piece_name>`);
};

const take = async (number, wanted) => {
  const listing = path.join(FOUND, 'results.json');
  const p = existsSync(listing) ? JSON.parse(readFileSync(listing, 'utf8'))[Number(number) - 1] : null;
  if (!p) throw new Error('There is no picture with that number. Search first: npm run photos "search words in English"');
  // remove_bg.py crops pictures with such a name to the screen, and leaves their background in
  const name = p.background && !/^bg_/.test(wanted) ? `bg_${wanted}` : wanted;
  if (!safeName(wanted)) throw new Error('A piece name can only have English letters, digits and _, for example balloon_photo');
  const raw = path.join(ROOT, 'raw_fg');
  mkdirSync(raw, { recursive: true });
  const taken = readdirSync(raw).find((f) => path.parse(f).name.toLowerCase() === name.toLowerCase());
  if (taken) throw new Error(`raw_fg/${taken} already exists. Use another name, so your picture isn't overwritten`);
  const answer = await get(p.file);
  const kind = /png/.test(answer.headers.get('content-type') ?? '') ? 'png' : /webp/.test(answer.headers.get('content-type') ?? '') ? 'webp' : 'jpg';
  const target = path.join(raw, `${name}.${kind}`);
  writeFileSync(target, Buffer.from(await answer.arrayBuffer()));
  console.log(`Downloaded: ${path.relative(process.cwd(), target)} (${p.license})
Open ${p.page} and check the license again. Read what the photographer wrote as well (some ask to be contacted before their picture goes on social media. If so, choose another one)
If you can use it, paste this line into src/data/credits.ts

  ${creditLine(name, p)}
${p.author.length > LONG ? "\nThe author is a longer text here. Leave only the photographer's name in it, or the whole text ends up in your captions\n" : ''}
Next: python scripts/remove_bg.py, then add the piece to src/data/pieces.ts as the script tells you`);
};

if (isMain(import.meta.url)) {
  const args = process.argv.slice(2);
  try {
    const choosing = args[0] === '--get' || (args[0] === 'get' && /^\d+$/.test(args[1]));
    if (choosing && args.length === 3) await take(args[1], args[2]);
    else if (!choosing && args.length && !args.some((a) => a.startsWith('--')) && String(args) !== 'background') await (args[0] === 'background' ? search(args.slice(1).join(' '), true) : search(args.join(' ')));
    else throw new Error('Usage: npm run photos "search words in English"  or  npm run photos background "search words in English"  or  npm run photos get <number> <piece_name>');
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
