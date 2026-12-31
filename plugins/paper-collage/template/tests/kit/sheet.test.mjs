// The contact sheet (npm run sheet) and the filmstrip (npm run strip): two pictures for checking the whole clip by eye before the render
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { loadTs } from '../../scripts/load_ts.mjs';

const { SCENES } = await loadTs('src/data/storyboard.ts');
const { computeTimeline } = await loadTs('src/utils/timeline.ts');
const { SHEET_SIZE, STRIP_SIZE, momentsOf, placeOf, sheetSizeOf, stripPlaceOf, stripSizeOf, tilesOf } = await loadTs('src/ContactSheet.tsx');
const { items } = computeTimeline(SCENES);

test('the contact sheet starts with the cover, the frame that apps show before the clip plays, and has every scene after it', () => {
  const [cover, ...scenes] = tilesOf(items);
  assert.deepEqual(cover, { name: 'cover', frame: 0 });
  assert.deepEqual(scenes.map((tile) => tile.name), SCENES.map((s) => s.id));
  for (const [i, { frame }] of scenes.entries()) assert.ok(frame > items[i].from && frame < items[i].from + items[i].durationInFrames, `${scenes[i].name}: frame ${frame}`);
});

test('every picture has room on the contact sheet, however many scenes the clip has', () => {
  for (let tiles = 2; tiles <= 13; tiles++) {
    const size = sheetSizeOf(tiles);
    const places = Array.from({ length: tiles }, (_, i) => placeOf(i));
    assert.equal(new Set(places.map(({ left, top }) => `${left} ${top}`)).size, tiles, 'no picture lies on another');
    for (const { left, top, width, height } of places) assert.ok(left > 0 && top > 0 && left + width < size.width && top + height < size.height, `${tiles} pictures: ${left} ${top}`);
    assert.ok(size.height - Math.max(...places.map(({ top, height }) => top + height)) < 100, `${tiles} pictures: no empty row at the bottom`);
  }
  assert.deepEqual(SHEET_SIZE, sheetSizeOf(tilesOf(items).length));
});

test('the filmstrip shows how each scene builds up: just after it arrives, on the way, with everything in place, and as it leaves', () => {
  const camera = { scaleFrom: 1, scaleTo: 1 };
  const scene = (id, beats, transitionOut) => ({ id, voiceover: '', beats, camera, bgSrc: '', transitionOut });
  const { items: pretend, totalFrames } = computeTimeline([scene('a', 6, 'WHIP_PAN_LEFT'), scene('b', 1, 'SMASH_CUT'), scene('c', 5, 'BOTANICAL_WIPE'), scene('d', 4, 'SMASH_CUT')]);
  for (const list of [pretend, items])
    for (const item of list) {
      const frames = momentsOf(item);
      assert.ok(frames.length >= 4 && frames.length <= 6, `${item.scene.id}: ${frames}`);
      assert.deepEqual(frames, [...new Set(frames)].sort((a, b) => a - b), `${item.scene.id}: ${frames}`);
      assert.equal(frames[0], item.from + item.prevTransitionFrames, 'as soon as the scene before it is gone');
      assert.ok(frames.at(-1) < item.from + item.durationInFrames, 'the scene is still there in the last picture');
    }
  // In the middle of the whip pan, and on the very last frame of the clip
  assert.equal(momentsOf(pretend[0]).at(-1), pretend[0].from + pretend[0].durationInFrames - 4);
  assert.equal(momentsOf(pretend[3]).at(-1), totalFrames - 1);
});

test('every moment has room on the filmstrip, however many scenes the clip has', () => {
  for (let scenes = 1; scenes <= 11; scenes++) {
    const size = stripSizeOf(scenes);
    const places = Array.from({ length: scenes * 6 }, (_, i) => stripPlaceOf(Math.floor(i / 6), i % 6));
    for (const [i, a] of places.entries()) {
      assert.ok(a.left > 0 && a.top > 0 && a.left + a.width < size.width && a.top + a.height < size.height, `${scenes} scenes, picture ${i}`);
      for (const b of places.slice(0, i)) assert.ok(a.left >= b.left + b.width || b.left >= a.left + a.width || a.top >= b.top + b.height || b.top >= a.top + a.height, `${scenes} scenes: picture ${i} lies on another`);
    }
    assert.ok(Math.max(size.width, size.height) <= 2600, `${scenes} scenes: ${size.width}x${size.height} would be shrunk when someone looks at it`);
  }
  assert.deepEqual(STRIP_SIZE, stripSizeOf(items.length));
});
