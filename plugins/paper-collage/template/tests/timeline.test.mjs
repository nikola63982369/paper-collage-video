// Storyboard: timing, length, files, sound, and text that viewers have time to read. Works for a clip about anything
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { ROOT, loadTs } from '../scripts/load_ts.mjs';

const { SCENES, WRAPPER_CONFIG, AUDIO } = await loadTs('src/data/storyboard.ts');
const { PIECES } = await loadTs('src/data/pieces.ts');
const { DRAWN } = await loadTs('src/data/drawn.ts');
const { computeTimeline, transitionFramesOf, wipeOf } = await loadTs('src/utils/timeline.ts');
const { emOf, heroSizeOf, labelSizeOf, stacked, topSizeOf, stripWidth } = await loadTs('src/utils/heroSize.ts');
const { photoRoomOf } = await loadTs('src/components/Newspaper.tsx');
const { DEPTH, PROP_DEPTH } = await loadTs('src/components/DepthScene.tsx');
const { default: WIDTHS } = await loadTs('src/config/display_widths.json');
const { THEME } = await loadTs('src/config/theme.ts');
const { HERO_DELAY, LABEL_DELAY, STICKER_DELAY } = await loadTs('src/utils/sound.ts');
const { CONTACT, WIPE_BAND, firstSeen, getTransitionIn, getWipeBand } = await loadTs('src/utils/motion.tsx');
const { items, totalFrames } = computeTimeline(SCENES);
const FPS = 24;

/** The frame in the scene by which the transition in is over. Until then nobody can see what lands where */
const arrives = ({ prevTransition: type, prevTransitionFrames: n }) => {
  for (let k = 0; ; k++) {
    if (type === 'BOTANICAL_WIPE') {
      if (getWipeBand(k + Math.floor(n / 2), n).topPx + WIPE_BAND.opaqueTo < 960) return k;
    } else {
      const t = getTransitionIn(k, type, n);
      if (t.visible && Math.abs(t.xPercent) < 10 && Math.abs(t.yPercent) < 10) return k;
    }
  }
};
/** The frame in the scene at which the transition out starts to blur or cover it */
const leaves = ({ scene, durationInFrames }) => {
  const n = transitionFramesOf(scene);
  return durationInFrames - (scene.transitionOut === 'BOTANICAL_WIPE' ? Math.floor(n / 2) : n);
};
const seen = (it, delay) => Math.max(0, it.scene.isFlashBeat ? delay : firstSeen(delay, it.from));
const lands = (it, delay, entry = 'STAMP') => seen(it, delay) + (CONTACT[entry] ?? 0);
/** Number of letters the eye sees (vowels above and below the line and tone marks count together with their consonant) */
const letters = (text) => [...new Intl.Segmenter('th', { granularity: 'grapheme' }).segment(text.replace(/\s/g, ''))].length;
const LETTERS_PER_SEC = 14;
const stem = (src) => path.basename(src).replace(/\.\w+$/, '');

test('scenes overlap by exactly the length of the previous scene\'s transition', () => {
  for (let i = 1; i < items.length; i++) {
    const prev = items[i - 1];
    const overlap = prev.from + prev.durationInFrames - items[i].from;
    assert.equal(overlap, prev.scene.transitionOut === 'BOTANICAL_WIPE' ? 0 : transitionFramesOf(prev.scene), `${prev.scene.id} -> ${items[i].scene.id}`);
  }
  assert.equal(totalFrames, items.at(-1).from + items.at(-1).durationInFrames);
});

test('in scenes counted in beats, the middle of every kind of transition lands on the beat', () => {
  const camera = { scaleFrom: 1, scaleTo: 1.05 };
  const kinds = ['WHIP_PAN_LEFT', 'BOTANICAL_WIPE', 'SMASH_CUT', 'ZOOM_PUSH', 'WHIP_PAN_UP', 'SMASH_CUT'];
  const board = kinds.map((transitionOut, i) => ({ id: `t${i}`, voiceover: '', camera, bgSrc: '', beats: i === 2 ? 1 : 4, transitionOut, transitionFrames: 6 + (i % 4) }));
  // When a beat isn't a whole number of frames (100 BPM = 14.4), the error must not add up until the end of the clip is off the beat
  for (const beat of [THEME.timing.beatFrames, ...[64, 88, 100, 128, 174].map((bpm) => (24 * 60) / bpm)]) {
    let at = 0;
    computeTimeline(board, beat).items.forEach((it, i) => {
      at += board[i].beats * beat;
      const n = transitionFramesOf(it.scene);
      const end = it.from + it.durationInFrames;
      const middle = it.scene.transitionOut === 'BOTANICAL_WIPE' ? end : end - n / 2;
      assert.ok(Math.abs(middle - at) <= 0.5, `${it.scene.id} cuts at ${middle} and should cut at ${at} (${beat} frames per beat)`);
      assert.equal(it.scene.durationSec, it.durationInFrames / FPS);
    });
  }
  assert.throws(() => computeTimeline([{ ...board[0], beats: undefined }]), /t0.*beats/);
});

test('the last scene fills the screen until the end, even if the scene that is now last was set to fly out', () => {
  // There is no next scene to show. If it flew out, the clip would end on an empty background
  for (const transitionOut of ['WHIP_PAN_RIGHT', 'ZOOM_PUSH', 'BOTANICAL_WIPE']) {
    const cut = computeTimeline(SCENES.slice(0, 3).map((scene) => ({ ...scene, transitionOut }))).items;
    assert.deepEqual(cut.map((it) => it.scene.transitionOut), [...cut.slice(1).map(() => transitionOut), 'SMASH_CUT']);
  }
});

test('scene lengths are right: 1.2–5 seconds normally, 0.35–0.75 seconds for a flash scene', () => {
  for (const s of SCENES) {
    if (s.isFlashBeat) assert.ok(s.durationSec >= 0.35 && s.durationSec <= 0.75, `${s.id} is ${s.durationSec.toFixed(2)} s long. A flash scene uses beats: 1 (with music slower than 80 BPM, beats: 0.5)`);
    else assert.ok(s.durationSec >= 1.2 && s.durationSec <= 5, `${s.id} is ${s.durationSec} s long. If it's too long, split it into two scenes`);
  }
});

/** The camera zooms, pans or turns */
const moves = (camera) => ['scale', 'panX', 'panY', 'rotate'].some((k) => (camera[`${k}From`] ?? 0) !== (camera[`${k}To`] ?? 0));

test('the big word is 1–2 words, and the camera moves in every scene', () => {
  for (const s of SCENES) {
    if (s.heroWord) assert.ok(s.heroWord.trim().split(/\s+/).length <= 2, s.heroWord);
    assert.ok(moves(s.camera), `${s.id} the camera doesn't move`);
  }
});

test('transitions take 6–10 frames, each with its sound where the spec puts it', () => {
  const rule = { WHIP: ['whoosh_fast', 3], ZOOM: ['riser_whoosh', 5], BOTA: ['paper_rustle', 2] };
  for (const it of items) {
    const s = it.scene;
    const r = rule[s.transitionOut.slice(0, 4)];
    if (!r) continue;
    const n = s.transitionFrames ?? 7;
    assert.ok(n >= 6 && n <= 10, `${s.id} ${n}`);
    const start = s.transitionOut === 'BOTANICAL_WIPE' ? it.durationInFrames - Math.floor(n / 2) : it.durationInFrames - n;
    const cue = s.sfx?.find((c) => c.src.includes(r[0]));
    assert.ok(cue, `${s.id} has no sound ${r[0]}`);
    assert.equal(cue.atFrame, start - r[1], `${s.id} ${r[0]}`);
  }
});

test('every picture and sound file named in the storyboard exists', () => {
  const files = new Set([WRAPPER_CONFIG.backdropSrc, WRAPPER_CONFIG.beforeSketchSrc, AUDIO.bedSrc, AUDIO.musicSrc, AUDIO.voiceSrc]);
  JSON.stringify(SCENES, (k, v) => {
    if (typeof v === 'string' && /^(assets|sfx)\//.test(v)) files.add(v);
    return v;
  });
  const missing = [...files].filter((f) => f && !existsSync(path.join(ROOT, 'public', f)));
  assert.deepEqual(missing, []);
});

/** A scene that shows a stand-in picture and doesn't tell the viewer (null = nothing wrong) */
const unlabelled = (s, pieces = PIECES) => {
  const standIns = [s.bgSrc, s.midgroundSrc, s.fgSrc, s.newspaper?.photoSrc, ...(s.props ?? []).map((p) => p.src)].filter((src) => src && pieces[stem(src)]?.standIn);
  if (standIns.length && s.isFlashBeat) return `${s.id}: a flash scene is too short for anyone to read an "Illustration" label. Replace ${standIns} with a picture of the real thing or a drawn piece`;
  const labels = [...(s.stickers ?? []).map((x) => x.text), s.newspaper?.photoCaption ?? ''].filter((text) => /ภาพประกอบ|illustration/i.test(text));
  return labels.length >= standIns.length ? null : `${s.id}: ${standIns} needs an "Illustration" sticker ("ภาพประกอบ" in a Thai clip), one for each picture. For a picture on the newspaper page, photoCaption can say it instead`;
};

test('a picture that isn\'t the real thing carries an "Illustration" label every time it appears', () => {
  assert.deepEqual(SCENES.map((s) => unlabelled(s)).filter(Boolean), []);
});

test('the check for "Illustration" labels takes Thai and English ones, and says what to do in a flash scene', () => {
  const pieces = { latte: { standIn: 'a latte from another café' } };
  const s = { id: 'x', fgSrc: 'assets/latte.webp' };
  assert.match(unlabelled(s, pieces), /Illustration.*ภาพประกอบ/);
  assert.match(unlabelled({ ...s, stickers: [{ text: 'Stock photo' }] }, pieces), /Illustration/);
  for (const text of ['ภาพประกอบ', 'Illustration']) assert.equal(unlabelled({ ...s, stickers: [{ text }] }, pieces), null);
  // A full-screen picture at the back and a picture on the newspaper page need one too
  assert.match(unlabelled({ id: 'x', bgSrc: 'assets/latte.webp' }, pieces), /latte/);
  const news = (photoCaption) => unlabelled({ id: 'x', bgSrc: 'assets/bg_desk.webp', newspaper: { photoSrc: 'assets/latte.webp', photoCaption } }, pieces);
  assert.match(news('The front of our shop'), /latte.*photoCaption/);
  assert.equal(news('ภาพประกอบ: latte'), null);
  assert.match(unlabelled({ ...s, isFlashBeat: true, stickers: [{ text: 'ภาพประกอบ' }] }, pieces), /flash scene.*Replace assets\/latte/);
});

test('every piece of text stays long enough to be read (14 letters per second, and at least 1.3 seconds)', () => {
  for (const it of items) {
    const { scene: s } = it;
    const check = (text, from, least = 1.3) => {
      const sec = (leaves(it) - from) / FPS;
      const need = Math.max(least, letters(text) / LETTERS_PER_SEC);
      assert.ok(sec >= need, `${s.id} "${text}" is on screen for ${sec.toFixed(2)} s and needs at least ${need.toFixed(2)} s`);
    };
    if (s.heroWord && !s.isFlashBeat) check(s.heroWord, seen(it, s.heroWordDelay ?? HERO_DELAY) + 8, 1.6);
    if (s.subtitleBottom) check(s.subtitleBottom, lands(it, s.subtitleBottomDelay ?? LABEL_DELAY), 1.6);
    const written = [...(s.props ?? []).map((p) => [p.texts, p.delayFrames ?? 6, p.entry ?? 'SNAP_POP']), [s.fgTexts, s.fgDelay ?? 0, s.fgEntry]];
    // Text on paper pieces. Number badges and very short words are decoration and don't count
    for (const [texts, delay, entry] of written) for (const t of texts ?? []) if (letters(t.text) >= 5) check(t.text, lands(it, delay, entry));
    for (const x of s.stickers ?? []) check(x.text, lands(it, x.delayFrames ?? STICKER_DELAY));
    // Newspaper page: while the page is still and sharp, there has to be time to read the headline, or everything about one of the shops
    if (s.newspaper) {
      const still = seen(it, s.newspaper.delayFrames ?? 0) + 4;
      check(s.newspaper.headline, still);
      for (const c of s.newspaper.columns) check([c.heading, c.meta, c.body ?? ''].join(' '), still);
    }
  }
});

test('the big word stays whole on the screen and clear of the app\'s buttons during the entire camera move', () => {
  const { left, right } = THEME.safe;
  const middle = (1080 + left - right) / 2;
  const DEPTH = 0.85; // the same as WORD_DEPTH in utils/heroSize.ts
  for (const s of SCENES.filter((x) => x.heroWord)) {
    const { scaleFrom, scaleTo, panXFrom = 0, panXTo = 0 } = s.camera;
    const moments = [[scaleTo, panXTo]];
    if (!s.isFlashBeat) moments.push([scaleFrom, panXFrom]);
    for (const line of s.heroWord.split('\n')) {
      for (const c of line) assert.ok(c in WIDTHS, `${s.id} the font of the big word has no letter "${c}"`);
      const half = ([...line].reduce((sum, c) => sum + WIDTHS[c], 0) * heroSizeOf(s)) / 2;
      for (const [scale, pan] of moments) {
        const zoom = 1 + (scale - 1) * DEPTH;
        const at = 540 + (middle - 540) * zoom + pan * DEPTH;
        assert.ok(at - half * zoom >= 23, `${s.id} "${line}" starts at x=${(at - half * zoom).toFixed(0)}, too close to the left edge. Remove heroWordSize and let the layout work it out`);
        assert.ok(at + half * zoom <= 1080 - right + 7, `${s.id} "${line}" reaches x=${(at + half * zoom).toFixed(0)}, under the app's buttons. Remove heroWordSize and let the layout work it out`);
      }
    }
  }
});

/** Text that the app's buttons or caption would cover, or that runs off the screen, measured when the camera is zoomed in the most (the map of the screen is in references/storyboard.md) */
const covered = (s, ratio = ratioOf) => {
  const { top, bottom, left, right } = THEME.safe;
  const zoom = Math.max(s.camera.scaleFrom, s.camera.scaleTo) - 1;
  const found = [];
  /** width = width of the strip (for text on a paper piece only the center counts) */
  const check = (text, x, y, depth, width) => {
    const on = (v, middle) => Math.round(middle + (v - middle) * (1 + zoom * depth));
    const [from, to, at] = [on(x - (width ?? 0) / 2, 540), on(x + (width ?? 0) / 2, 540), on(y, 960)];
    const say = (what) => found.push(`${s.id} "${text.replaceAll('\n', ' ')}" ${what}`);
    if (width && to > 1080 - right + 6) say(`reaches x=${to}, past ${1080 - right + 6}. Shorten the text or make it smaller`);
    if (!width && to > 1080 - right) say(`is under the app's buttons on the right (x=${to}, past ${1080 - right}). Move the piece to the left`);
    if (from < 0) say(`runs off the left edge of the screen (x=${from}). Increase xPercent`);
    if (at > 1920 - bottom) say(`is under the app's caption (y=${at}, past ${1920 - bottom}). Move it up`);
    if (at < top - 10) say(`is under the app's buttons at the top (y=${at}, above ${top}). Move it down`);
  };
  /** Text on a paper piece: the piece is width wide, with its center at x, y */
  const onPiece = (texts, src, x, y, width, turn, depth) => {
    const [cos, sin] = [Math.cos((turn * Math.PI) / 180), Math.sin((turn * Math.PI) / 180)];
    for (const t of texts ?? []) {
      const [dx, dy] = [((t.xPercent - 50) / 100) * width, ((t.yPercent - 50) / 100) * width * ratio(src)];
      check(t.text, x + dx * cos - dy * sin, y + dx * sin + dy * cos, depth);
    }
  };
  for (const x of s.stickers ?? []) check(x.text, x.xPercent * 10.8, x.yPercent * 19.2, 1.05, stripWidth(x.text, x.size, x.font));
  if (s.subtitleBottom) check(s.subtitleBottom, 540, 1920 - (s.subtitleBottomPx ?? bottom + 14) - labelSizeOf(s) * 0.83, 0, stripWidth(s.subtitleBottom, labelSizeOf(s)));
  if (s.subtitleTop) check(s.subtitleTop, (1080 + left - right) / 2, (s.heroWordYPercent ?? 26) * 10.8 + topSizeOf(s) * 0.9, DEPTH.word, stripWidth(s.subtitleTop, topSizeOf(s), 'serifItalic'));
  for (const p of s.props ?? []) if (p.texts) onPiece(p.texts, p.src, p.xPercent * 10.8, p.yPercent * 19.2, p.widthPercent * 10.8, p.rotateDeg ?? 0, p.depth ?? PROP_DEPTH[p.layer ?? 'front']);
  if (s.fgTexts) {
    const width = (s.fgScale ?? 0.92) * 1080;
    onPiece(s.fgTexts, s.fgSrc, (s.fgXPercent ?? 50) * 10.8, 1920 * (1 - (s.fgBottomPercent ?? -2) / 100) - (width * ratio(s.fgSrc)) / 2, width, 0, DEPTH.subject);
  }
  return found;
};

test('all text stays clear of the app\'s buttons and caption, even when the camera is zoomed in the most', () => {
  assert.deepEqual(SCENES.flatMap((s) => covered(s)), []);
});

test('the check for text under the app\'s buttons works on every side, for labels and for a price on a tag', () => {
  const s = { id: 'x', camera: { scaleFrom: 1, scaleTo: 1 } };
  const sticker = (xPercent, yPercent) => covered({ ...s, stickers: [{ id: 'a', text: 'สั่งเลยตอนนี้', xPercent, yPercent, size: 40 }] }).join();
  assert.equal(sticker(50, 60), '');
  assert.match(sticker(90, 60), /past 968/);
  assert.match(sticker(50, 95), /caption/);
  assert.match(sticker(50, 3), /at the top/);
  assert.match(sticker(0, 60), /left edge/);
  const price = (xPercent, yPercent) => covered({ ...s, props: [{ id: 'p', src: 'assets/tag.webp', widthPercent: 40, xPercent, yPercent, texts: [{ text: '45 บาท', xPercent: 58, yPercent: 50 }] }] }, () => 0.5).join();
  assert.equal(price(50, 60), '');
  assert.match(price(95, 60), /buttons on the right/);
  assert.match(price(50, 92), /caption/);
  assert.match(covered({ ...s, subtitleBottom: 'ราคาเดียว', subtitleBottomPx: 40 }).join(), /caption/);
  assert.match(covered({ ...s, subtitleTop: 'ขั้นที่ 1', heroWordYPercent: 6 }).join(), /at the top/);
  assert.match(covered({ ...s, fgSrc: 'assets/scale.webp', fgScale: 0.8, fgBottomPercent: 0, fgTexts: [{ text: '15 g', xPercent: 50, yPercent: 80 }] }, () => 0.5).join(), /caption/);
});

test('all the text of the newspaper page fits on the paper and leaves room for the picture', () => {
  for (const s of SCENES.filter((x) => x.newspaper)) {
    const room = photoRoomOf(s.newspaper);
    assert.ok(room >= 20, `${s.id} the newspaper page has too much text. That leaves the picture only ${room.toFixed(0)}% of the sheet's width in height, and it needs 20 or more. Shorten the headline or the text in the columns`);
  }
});

/** Is this photo stored on its side? Phones do that, and note it in the Exif data, so the browser turns the photo upright */
const onItsSide = (tiff) => {
  const little = tiff.toString('latin1', 0, 2) === 'II';
  const [u16, u32] = little ? ['readUInt16LE', 'readUInt32LE'] : ['readUInt16BE', 'readUInt32BE'];
  try {
    const list = tiff[u32](4);
    for (let i = 0; i < tiff[u16](list); i++) if (tiff[u16](list + 2 + i * 12) === 0x0112) return tiff[u16](list + 10 + i * 12) > 4;
  } catch { /* a damaged note counts as none, as it does in the browser */ }
  return false;
};
/** Width and height, read from the header of a WebP, PNG or JPG file */
const sizeOf = (b, name) => {
  const kind = b.toString('latin1', 12, 16);
  if (kind === 'VP8X') return [b.readUIntLE(24, 3) + 1, b.readUIntLE(27, 3) + 1];
  if (kind === 'VP8L') return [(b.readUInt32LE(21) & 0x3fff) + 1, ((b.readUInt32LE(21) >> 14) & 0x3fff) + 1];
  if (kind === 'VP8 ') return [b.readUInt16LE(26) & 0x3fff, b.readUInt16LE(28) & 0x3fff];
  if (kind === 'IHDR') return [b.readUInt32BE(16), b.readUInt32BE(20)];
  let turned = false;
  for (let at = 2; b[0] === 0xff && b[1] === 0xd8 && at + 9 < b.length && b[at] === 0xff; at += b[at + 1] === 0xff ? 1 : 2 + b.readUInt16BE(at + 2)) {
    const marker = b[at + 1];
    if (marker === 0xe1 && b.toString('latin1', at + 4, at + 8) === 'Exif') turned = onItsSide(b.subarray(at + 10));
    if (marker < 0xc0 || marker > 0xcf || [0xc4, 0xc8, 0xcc].includes(marker)) continue;
    const size = [b.readUInt16BE(at + 7), b.readUInt16BE(at + 5)];
    return turned ? size.reverse() : size;
  }
  throw new Error(`Can't tell the size of ${name}. Convert it to WebP, PNG or JPG`);
};
/** Height as a multiple of the width */
const ratioOf = (src) => {
  const [width, height] = sizeOf(readFileSync(path.join(ROOT, 'public', src)), src);
  return height / width;
};
test('the size of a picture is read right from every kind of file the clip can show', () => {
  const [u16, u32] = [(n) => [n >> 8, n & 255], (n) => [n >>> 24, (n >> 16) & 255, (n >> 8) & 255, n & 255]];
  const text = (s) => [...Buffer.from(s, 'latin1')];
  assert.deepEqual(sizeOf(Buffer.from([0x89, ...text('PNG\r\n\x1a\n'), ...u32(13), ...text('IHDR'), ...u32(1200), ...u32(800), 8, 6, 0, 0, 0])), [1200, 800]);
  // JPG: a table, a note from the phone about which way is up, then the size
  const jpg = (upright, order = 'MM') => {
    const [n16, n32] = order === 'MM' ? [u16, u32] : [(n) => u16(n).reverse(), (n) => u32(n).reverse()];
    const note = [...text('Exif\0\0'), ...text(order), ...n16(42), ...n32(8), ...n16(2), ...n16(0x010f), ...n16(2), ...n32(1), ...n32(0), ...n16(0x0112), ...n16(3), ...n32(1), ...n16(upright), 0, 0, ...n32(0)];
    return Buffer.from([0xff, 0xd8, 0xff, 0xc4, ...u16(4), 0, 0, 0xff, 0xff, 0xe1, ...u16(note.length + 2), ...note, 0xff, 0xc2, ...u16(17), 8, ...u16(3000), ...u16(4000), 3, ...Array(9).fill(0), 0xff, 0xd9]);
  };
  assert.deepEqual(sizeOf(jpg(1)), [4000, 3000]);
  for (const order of ['MM', 'II']) assert.deepEqual(sizeOf(jpg(6, order)), [3000, 4000], 'stored on its side, shown upright');
  const damaged = jpg(6);
  damaged.writeUInt32BE(0x7fffffff, damaged.indexOf('MM') + 4); // the note says that its list lies far behind the end of the file
  assert.deepEqual(sizeOf(damaged), [4000, 3000], 'the browser shows it as it is stored');
  assert.throws(() => sizeOf(Buffer.from('GIF89a, which is not a photo at all'), 'assets/x.gif'), /assets\/x\.gif.*WebP, PNG or JPG/);
});

/** Text that doesn't fit the free area of its paper piece. Returns a message with values that work (null = it fits) */
const spills = ({ text, xPercent, yPercent, size, font }, [x, y, w, h], ratio) => {
  const lines = text.split('\n');
  const em = emOf(text, font);
  // Real height of the letters: stacked tone marks are the tallest, then ordinary Thai, while English letters and digits are the lowest
  const tall = (lines.length - 1) * 1.25 + (stacked(lines[0]) ? 1.25 : /[ก-๙]/.test(text) ? 1.1 : 0.95);
  const most = Math.min(w / em, (h * ratio) / tall);
  if (size > most * 1.01) return `is too big for the space. Set size to ${Math.floor(most * 10) / 10} or shorten the text`;
  const off = Math.abs(xPercent - x) > (w - size * em) / 2 + w * 0.1 || Math.abs(yPercent - y) > (h - (size * tall) / ratio) / 2 + h * 0.1;
  return off ? `runs past the edge of the space. Use xPercent: ${x}, yPercent: ${y}` : null;
};

test('text on a paper piece (a tag, a screen, a shop sign) fits the free area of that piece', () => {
  for (const s of SCENES)
    for (const [src, texts] of [[s.fgSrc, s.fgTexts], ...(s.props ?? []).map((p) => [p.src, p.texts])]) {
      const room = src && PIECES[stem(src)]?.room;
      for (const t of (room && texts) || []) {
        const problem = spills(t, room, ratioOf(src));
        assert.equal(problem, null, `${s.id} "${t.text.replace('\n', ' ')}" on ${stem(src)} ${problem}`);
      }
    }
});

test('the check for text on a piece catches a shop name that is too long for its sign, and the values it suggests fit', () => {
  const [sign, tag] = [DRAWN.shop.room, DRAWN.tag.room];
  const [signRatio, tagRatio] = [1038 / 966, 286 / 752]; // proportions of the library pictures (this project may have replaced them)
  const at = ([xPercent, yPercent], text, size) => ({ text, xPercent, yPercent, size });
  const long = spills(at(sign, 'ก๋วยเตี๋ยวเรือสูตรคุณยาย ตลาดน้ำ', 11), sign, signRatio);
  assert.match(long, /Set size to \d/);
  assert.equal(spills(at(sign, 'ก๋วยเตี๋ยวเรือสูตรคุณยาย ตลาดน้ำ', Number(long.match(/size to ([\d.]+)/)[1])), sign, signRatio), null);
  assert.equal(spills(at(sign, 'ร้านกาแฟ', 10), sign, signRatio), null);
  assert.match(spills(at(tag, '15 g\nmedium grind', 12), tag, tagRatio), /Set size/, 'two lines cover the border of the tag');
  assert.equal(spills(at(tag, '15 g\nmedium grind', 9), tag, tagRatio), null);
  assert.match(spills({ ...at(tag, '45 บาท', 14), yPercent: 70 }, tag, tagRatio), /xPercent: \d+, yPercent: \d+/);
});

/** Strips of ground that end partway down the screen, so what is behind shows through underneath. Returns the piece's id, how far it falls short, and a fix that keeps the top edge where it is */
const floatingStrips = (scene, solidOf = (src) => PIECES[stem(src)]?.solid, ratio = ratioOf) => {
  const { camera: c, midgroundSrc: mid } = scene;
  const place = (id, src, width, depth, jitter, topOf) => {
    const solid = src && solidOf(src);
    if (!solid) return [];
    const [w, k] = [width * 10.8, scene.isFlatLay ? 1 - (1 - depth) * 0.2 : depth];
    const [h, y] = [w * ratio(src), topOf(w * ratio(src))];
    const views = [[c.scaleFrom, c.panYFrom], [c.scaleTo, c.panYTo]].map(([scale, pan = 0]) => (v) => 960 + (v - 960) * (1 + (scale - 1) * k) + pan * k);
    return [{ id, y, h, w, solid, floor: 1920 + 6 * jitter, edges: views.map((see) => [see(y + h * solid[0]), see(y + h * solid[1])]) }];
  };
  const props = ['back', 'mid', 'front'].flatMap((l) => (scene.props ?? []).filter((p) => (p.layer ?? 'front') === l && !p.rotateDeg));
  const strips = [
    ...place('midground', mid, scene.midgroundWidthPercent ?? 125, DEPTH.midground, 0, () => (scene.midgroundYPercent ?? 18) * 10.8),
    ...props.flatMap((p) => place(p.id, p.src, p.widthPercent, p.depth ?? PROP_DEPTH[p.layer ?? 'front'], p.jitterIntensity ?? 0.6, (h) => p.yPercent * 19.2 - h / 2)),
  ];
  return strips.flatMap((a, i) => {
    // The bottom edge has to be below the screen (with some spare, because the paper trembles), or covered by a strip in front of it
    const short = Math.max(...a.edges.map(([, end], cam) => Math.min(a.floor, ...strips.slice(i + 1).filter((b) => b.edges[cam][1] > end).map((b) => b.edges[cam][0] + 4)) - end));
    if (short <= 0) return [];
    const h = a.h + (short + 6) / a.solid[1];
    return [{ id: a.id, short: Math.ceil(short), widthPercent: Math.ceil((a.w * h) / a.h / 10.8), yPercent: Math.round((a.y + h / 2) / 1.92) / 10, midgroundYPercent: Math.ceil((a.y + (short + 6) / 0.9) / 10.8) }];
  });
};

test('strips of ground (earth, tablecloth, hills, skyline) never end partway down the screen: the bottom edge is below it or covered during the entire camera move', () => {
  const wrong = SCENES.flatMap((s) => floatingStrips(s).map((g) => {
    const fix = g.id === 'midground' ? `midgroundYPercent: ${g.midgroundYPercent}` : `widthPercent: ${g.widthPercent}, yPercent: ${g.yPercent} (the top edge stays where it is)`;
    return `${s.id} "${g.id}" ends partway down the screen, so what is behind it shows through underneath (${g.short}px). Change it to ${fix}`;
  }));
  assert.equal(wrong.length, 0, wrong.join('\n'));
});

test('the check for strips of ground finds a floating bottom edge and a gap between two strips, and the values it suggests fix both', () => {
  const check = (scene) => floatingStrips(scene, (src) => (src === 'strip' ? [0.1, 0.9] : undefined), () => 0.4);
  const strip = (more) => ({ id: 'ground', src: 'strip', xPercent: 50, layer: 'mid', ...more });
  for (const camera of [{ scaleFrom: 1, scaleTo: 1.06 }, { scaleFrom: 1.06, scaleTo: 1, panYTo: -12 }]) {
    const scene = { camera, props: [strip({ widthPercent: 140, yPercent: 82 }), { id: 'cup', src: 'cup', xPercent: 50, yPercent: 50, widthPercent: 40 }] };
    const [low] = check(scene);
    assert.equal(low.id, 'ground');
    const fixed = [strip({ widthPercent: low.widthPercent, yPercent: low.yPercent })];
    assert.deepEqual(check({ camera, props: fixed }), []);
    // The far strip ends before the near one begins, so sky shows between them
    const far = { camera, midgroundSrc: 'strip', midgroundWidthPercent: 140, midgroundYPercent: 60, props: fixed };
    const [gap] = check(far);
    assert.equal(gap.id, 'midground');
    assert.deepEqual(check({ ...far, midgroundYPercent: gap.midgroundYPercent }), []);
  }
});

test('a flower wipe always has a picture, even when only transitionOut was changed and no picture was named', () => {
  const bare = { id: 'x', transitionOut: 'BOTANICAL_WIPE' };
  assert.equal(wipeOf({ ...bare, wipePropSrc: 'assets/other.webp' }), 'assets/other.webp');
  assert.ok(existsSync(path.join(ROOT, 'public', wipeOf(bare))), String(wipeOf(bare)));
  assert.equal(wipeOf({ ...bare, transitionOut: 'SMASH_CUT' }), null);
});

test('every piece that lands has its sound on the frame where it reaches the paper, and no sound plays without a cause', () => {
  for (const it of items) {
    const { scene: s } = it;
    const want = [];
    if (s.fgSrc && (s.fgEntry ?? 'NONE') !== 'NONE') {
      const at = lands(it, s.fgDelay ?? 0, s.fgEntry);
      want.push(`paper_pop@${at}`);
      if (s.isFlashBeat) want.push(`thud_soft@${at}`);
    }
    if (s.newspaper) want.push(`paper_pop@${seen(it, s.newspaper.delayFrames ?? 0)}`);
    if (s.heroWord && (s.heroWordDelay ?? HERO_DELAY) >= 0) want.push(`click_tick@${seen(it, s.heroWordDelay ?? HERO_DELAY)}`);
    if (s.subtitleBottom) want.push(`paper_pop@${lands(it, s.subtitleBottomDelay ?? LABEL_DELAY)}`);
    for (const x of s.stickers ?? []) if (x.size >= 40) want.push(`paper_pop@${lands(it, x.delayFrames ?? STICKER_DELAY)}`);
    for (const p of s.props ?? []) {
      if (p.entry === 'STAMP') want.push(`thud_soft@${lands(it, p.delayFrames ?? 6)}`);
      else if (p.sound) want.push(`paper_pop@${lands(it, p.delayFrames ?? 6, p.entry)}`);
    }
    const hits = s.sfx.filter((c) => /paper_pop|thud_soft|click_tick/.test(c.src));
    assert.deepEqual(hits.map((c) => `${path.basename(c.src, '.wav')}@${c.atFrame}`).sort(), [...new Set(want)].sort(), s.id);
    for (const c of s.sfx) assert.ok(c.volume >= 0.3 && c.volume <= 0.7, `${s.id} ${c.src} has volume ${c.volume}`);
  }
});

test('the sound of a landing piece plays only after the scene has come into view', () => {
  for (const it of items)
    for (const c of it.scene.sfx.filter((x) => /paper_pop|thud_soft|click_tick/.test(x.src)))
      assert.ok(c.atFrame >= arrives(it), `${it.scene.id} ${c.src} plays at frame ${c.atFrame}, but the scene only appears at frame ${arrives(it)}`);
});

test('ids of scenes, and of the pieces within a scene, are unique', () => {
  const unique = (ids, where) => assert.equal(new Set(ids).size, ids.length, `${where}: ${ids}`);
  unique(SCENES.map((s) => s.id), 'scenes');
  for (const s of SCENES) {
    unique((s.props ?? []).map((p) => p.id), s.id);
    unique((s.stickers ?? []).map((x) => x.id), s.id);
  }
});
