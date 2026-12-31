// The two looks and the effects that both can use: series of drawings, hits, a piece's own path, light. These test the kit itself, not your clip
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { loadTs } from '../../scripts/load_ts.mjs';

const { drawingAt, drawingsOf, impactOf, IMPACT, moveAt, lightOf, layersOf, steamAt } = await loadTs('src/utils/effects.ts');
const { LOOKS } = await loadTs('src/config/looks.ts');
const { withSfx, SOUNDS } = await loadTs('src/utils/sound.ts');
const { edgeFilter } = await loadTs('src/utils/motion.tsx');
const { heroColorOf } = await loadTs('src/utils/heroSize.ts');
const { THEME } = await loadTs('src/config/theme.ts');

test('a series of drawings changes every 2 frames, and then repeats, stays or disappears', () => {
  const at = (more) => Array.from({ length: 10 }, (_, f) => drawingAt(f, { count: 3, ...more }));
  assert.deepEqual(at(), [1, 1, 2, 2, 3, 3, 1, 1, 2, 2]);
  assert.deepEqual(at({ after: 'stay' }), [1, 1, 2, 2, 3, 3, 3, 3, 3, 3]);
  assert.deepEqual(at({ after: 'gone' }), [1, 1, 2, 2, 3, 3, null, null, null, null]);
  assert.deepEqual(at({ hold: 3 }), [1, 1, 1, 2, 2, 2, 3, 3, 3, 1], 'on threes');
  assert.equal(drawingAt(-4, { count: 3 }), 1, 'before its time the first drawing waits');
  assert.equal(drawingAt(-1, { count: 3, after: 'gone' }), null, 'but a splash is not there before it happens');
});

test('the files of a series count up from the first one, with as many digits as its name has', () => {
  assert.deepEqual(drawingsOf('assets/tail_01.webp', { count: 3 }), ['assets/tail_01.webp', 'assets/tail_02.webp', 'assets/tail_03.webp']);
  assert.equal(drawingsOf('assets/tail_01.webp', { count: 12 }).at(-1), 'assets/tail_12.webp');
  assert.deepEqual(drawingsOf('assets/run_001.png', { count: 2 }), ['assets/run_001.png', 'assets/run_002.png']);
  assert.deepEqual(drawingsOf('assets/cat.webp', undefined), ['assets/cat.webp'], 'a single picture');
  assert.throws(() => drawingsOf('assets/tail.webp', { count: 3 }), /assets\/tail\.webp.*tail_01\.webp/);
});

test('a hit gives 3 high-contrast frames and a shake that dies down, and is over in half a second', () => {
  assert.equal(impactOf(-1), null);
  assert.equal(impactOf(IMPACT.shake), null);
  assert.ok(IMPACT.shake <= 12 && IMPACT.frames === 3);
  const all = Array.from({ length: IMPACT.shake }, (_, f) => impactOf(f));
  assert.deepEqual(all.map((x) => Boolean(x.filter)), all.map((_, f) => f < IMPACT.frames));
  assert.equal(new Set(all.slice(0, 3).map((x) => x.filter)).size, 3, 'light, dark, then on the way back');
  const size = ({ x, y }) => Math.hypot(x, y);
  assert.ok(size(all[0]) > 10 && size(all.at(-1)) < 4, `${size(all[0])} ${size(all.at(-1))}`);
  for (const { x, y, scale } of all) {
    assert.ok(Math.abs(x) <= 540 * (scale - 1) && Math.abs(y) <= 960 * (scale - 1), 'the picture grows just enough, so the shake never shows its edge');
    assert.ok(scale < 1.06);
  }
});

test('steam is there all the time, or waits for its dish and then rises', () => {
  assert.deepEqual([0, 5, 90].map((frame) => steamAt(frame)), [1, 1, 1]);
  assert.deepEqual([0, 8, 15, 22, 90].map((frame) => steamAt(frame, 8)), [0, 0, 0.5, 1, 1]);
});

test('a piece follows its own path: it waits at the first point, arrives on the frame, and rests at the last one', () => {
  const path = [{ frame: 4, y: -1200, rotate: 90 }, { frame: 20, y: 0, ease: 'in' }, { frame: 24, y: 40 }, { frame: 30 }];
  assert.deepEqual(moveAt(0, path), { x: 0, y: -1200, rotate: 90, scale: 1 });
  assert.deepEqual(moveAt(20, path), { x: 0, y: 0, rotate: 0, scale: 1 }, 'what a point leaves out is its resting value');
  assert.equal(moveAt(24, path).y, 40);
  assert.deepEqual(moveAt(99, path), { x: 0, y: 0, rotate: 0, scale: 1 });
  assert.ok(moveAt(12, path).y < -700, 'a fall starts slowly');
  assert.ok(moveAt(8, [{ frame: 0, x: 900 }, { frame: 16, ease: 'out' }]).x < 300, 'a glide ends slowly');
  assert.equal(moveAt(8, [{ frame: 0, x: 900 }, { frame: 16 }]).x, 450, 'and without ease it keeps the same speed');
  assert.deepEqual(moveAt(7, undefined), { x: 0, y: 0, rotate: 0, scale: 1 });
});

test('the paper look works as it always did, and the anime look has more distance between its layers', () => {
  const { paper, anime } = LOOKS;
  assert.deepEqual(paper.depth, { background: 0.35, midground: 0.65, word: 0.85, subject: 1, label: 1.05 });
  assert.deepEqual(paper.propDepth, { back: 0.75, mid: 0.94, front: 1.25 });
  assert.equal(paper.smoothCamera, false);
  assert.equal(paper.trembles, true);
  assert.equal(anime.depth.word, paper.depth.word, 'the size of the big word is worked out with this value, in both looks');
  assert.ok(anime.depth.background < 0.1 && anime.depth.midground < 0.2);
  assert.equal(anime.smoothCamera, true);
  assert.equal(anime.trembles, false);
});

test('only the paper look puts a torn paper edge on a raw picture, unless the piece asks for one', () => {
  assert.match(edgeFilter('assets/me.png', undefined, 'paper'), /torn/);
  assert.equal(edgeFilter('assets/me.webp', undefined, 'paper'), undefined);
  assert.equal(edgeFilter('assets/me.png', undefined, 'anime'), undefined);
  assert.equal(edgeFilter('assets/me.png', false, 'anime'), undefined);
  assert.match(edgeFilter('assets/me.png', true, 'anime'), /torn/);
});

test('the big word is red on paper and the color of light in the anime look, and your own color always wins', () => {
  const scene = { bgSrc: 'assets/nothing.webp', heroWord: 'Hi' };
  assert.equal(heroColorOf(scene), THEME.colors.vermilion);
  assert.equal(heroColorOf(scene, 'anime'), LOOKS.anime.word);
  for (const look of ['paper', 'anime']) assert.equal(heroColorOf({ ...scene, heroWordColor: '#123456' }, look), '#123456');
});

test('every effect takes the color of the one light in the scene, unless it has its own', () => {
  assert.equal(lightOf({ fx: { light: '#FFAA00' } }, 'anime'), '#FFAA00');
  for (const look of ['paper', 'anime']) assert.match(lightOf({}, look), /^#[0-9A-F]{6}$/i);
});

test('each look has its own sounds, and a hit booms on its own frame', () => {
  const scene = { id: 'x', durationSec: 3, transitionOut: 'SMASH_CUT', heroWord: 'Hi', heroWordDelay: 4, subtitleBottom: 'Hello there', fx: { impactAt: 20 } };
  for (const look of ['paper', 'anime']) {
    const { sfx } = withSfx(scene, 0, look);
    const names = sfx.map((c) => c.src.replace(/^sfx\/|\.wav$/g, ''));
    assert.ok(names.includes(SOUNDS[look].word) && names.includes(SOUNDS[look].land), `${look}: ${names}`);
    assert.equal(sfx.find((c) => c.src.includes(SOUNDS[look].hit)).atFrame, 20);
  }
  assert.notEqual(SOUNDS.paper.land, SOUNDS.anime.land);
  assert.deepEqual(withSfx(scene, 0).sfx, withSfx(scene, 0, 'paper').sfx, 'paper is the normal look');
});

test('the list of layers goes from the far end to the front and counts what really shows', () => {
  const scene = {
    id: 'x', bgSrc: 'assets/sky.webp', midgroundSrc: 'assets/clouds.webp', heroWord: 'HI', fgSrc: 'assets/cat.webp', fgShadow: 0.5,
    props: [{ id: 'city', src: 'assets/city.webp', layer: 'back', depth: 0.22 }, { id: 'poles', src: 'assets/poles.webp', layer: 'back', depth: 0.45 }, { id: 'wall', src: 'assets/wall.webp', layer: 'mid' }, { id: 'leaves', src: 'assets/leaves.webp' }],
    fx: { haze: 0.5, beams: 0.3, rim: 0.9, drift: { kind: 'petals' } },
  };
  const names = layersOf(scene, 'anime').map((l) => l.name);
  assert.deepEqual(names, ['background', 'midground', 'city', 'haze', 'poles', 'beams', 'big word', 'wall', 'shadow', 'subject', 'edge of light', 'light spilling over the edge', 'leaves', 'petals', 'glow', 'grain', 'dark edge']);
  const depths = layersOf(scene, 'anime').filter((l) => l.depth !== null).map((l) => l.depth);
  assert.deepEqual(depths, [...depths].sort((a, b) => a - b), 'farther layers come first');
  assert.deepEqual(layersOf({ id: 'x', bgSrc: 'assets/sky.webp' }, 'paper').map((l) => l.name), ['background', 'grain', 'dark edge']);
});
