// The contact sheet (npm run sheet): one picture for checking the whole clip by eye before the render
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { loadTs } from '../../scripts/load_ts.mjs';

const { SCENES } = await loadTs('src/data/storyboard.ts');
const { computeTimeline } = await loadTs('src/utils/timeline.ts');
const { SHEET_SIZE, placeOf, sheetSizeOf, tilesOf } = await loadTs('src/ContactSheet.tsx');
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
