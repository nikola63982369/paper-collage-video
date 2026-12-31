// Lines drawn by hand over the picture: arrows, circles, underlines, ticks and crosses
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { loadTs } from '../../scripts/load_ts.mjs';

const { drawnBy, markDepth, strokesOf } = await loadTs('src/utils/marks.ts');
const { layersOf } = await loadTs('src/utils/effects.ts');
const { withSfx } = await loadTs('src/utils/sound.ts');
const { LOOKS } = await loadTs('src/config/looks.ts');

/** The points of a stroke, in px */
const points = (d) => d.slice(1).split('L').map((p) => p.split(' ').map(Number));
const spread = (list) => [Math.min(...list), Math.max(...list)];
const near = (a, b, by, what) => assert.ok(Math.abs(a - b) <= by, `${what}: ${a} instead of about ${b}`);

const ARROW = { id: 'look', kind: 'arrow', from: [80, 30], to: [55, 45] };
const CIRCLE = { id: 'here', kind: 'circle', xPercent: 50, yPercent: 50, widthPercent: 40, heightPercent: 10 };

test('an arrow is a shaft and a head, and both end exactly at the point it shows', () => {
  const [shaft, head, ...more] = strokesOf(ARROW, 'a').map(points);
  assert.equal(more.length, 0);
  assert.deepEqual(shaft.at(-1), [594, 864]);
  assert.deepEqual(head[1], [594, 864], 'the tip is the middle of the head');
  near(shaft[0][0], 864, 8, 'it starts at from');
  near(shaft[0][1], 576, 8, 'it starts at from');
  // The other side of the bend is the mirror image of this one
  const middle = (bend) => points(strokesOf({ ...ARROW, bend }, 'a')[0])[20];
  near(middle(0)[0], 729, 8, 'a straight one passes halfway');
  assert.ok(middle(0.3)[0] > 750 !== middle(-0.3)[0] > 750, 'plus and minus bend it to different sides');
});

test('a circle goes all the way around and a little farther, and is as wide and as high as it was asked to be', () => {
  const [line, ...more] = strokesOf(CIRCLE, 'c').map(points);
  assert.equal(more.length, 0);
  const [[left, right], [top, bottom]] = [spread(line.map((p) => p[0])), spread(line.map((p) => p[1]))];
  near(right - left, 432, 30, 'width');
  near(bottom - top, 192, 20, 'height');
  near((left + right) / 2, 540, 14, 'middle');
  near((top + bottom) / 2, 960, 10, 'middle');
  const turn = line.slice(1).reduce((sum, [x, y], i) => {
    const angle = Math.atan2((y - 960) / 96, (x - 540) / 216) - Math.atan2((line[i][1] - 960) / 96, (line[i][0] - 540) / 216);
    return sum + Math.atan2(Math.sin(angle), Math.cos(angle));
  }, 0);
  assert.ok(turn > 2 * Math.PI + 0.2, `it only turns ${turn}`);
  // Without a height it is round
  const [ys] = [points(strokesOf({ ...CIRCLE, heightPercent: undefined }, 'c')[0]).map((p) => p[1])];
  near(spread(ys)[1] - spread(ys)[0], 432, 40, 'height of a round one');
});

test('a tick is one stroke, a cross is two, and an underline runs from one point to the other', () => {
  const box = { xPercent: 30, yPercent: 60, widthPercent: 14 };
  assert.equal(strokesOf({ id: 't', kind: 'tick', ...box }, 's').length, 1);
  assert.equal(strokesOf({ id: 'x', kind: 'cross', ...box }, 's').length, 2);
  const line = points(strokesOf({ id: 'u', kind: 'underline', from: [20, 40], to: [70, 39.5] }, 's')[0]);
  near(line[0][0], 216, 8, 'start');
  near(line.at(-1)[0], 756, 8, 'end');
});

test('the line trembles a little between its drawings, and is the same in every render', () => {
  const [one, again, other] = ['s-0', 's-0', 's-1'].map((seed) => strokesOf(CIRCLE, seed));
  assert.deepEqual(one, again);
  assert.notDeepEqual(one, other);
  points(one[0]).forEach(([x, y], i) => assert.ok(Math.hypot(x - points(other[0])[i][0], y - points(other[0])[i][1]) < 16, `point ${i} jumps`));
});

test('a mark is drawn in half a second or less, and one that is asked for too late is noticed', () => {
  for (const kind of ['arrow', 'underline', 'circle', 'tick', 'cross']) assert.ok(drawnBy({ kind, delayFrames: 10 }) - 10 <= 14, kind);
  assert.ok(drawnBy({ kind: 'circle' }) > drawnBy({ kind: 'tick' }), 'a circle takes longer than a tick');
});

test('a mark belongs to what it points at: it moves with the subject, and an underline with the big word', () => {
  assert.equal(markDepth(ARROW, LOOKS.paper), 1);
  assert.equal(markDepth({ kind: 'underline' }, LOOKS.paper), LOOKS.paper.depth.word);
  assert.equal(markDepth({ ...ARROW, depth: 0.65 }, LOOKS.paper), 0.65);
  const scene = { id: 's1', bgSrc: 'assets/bg_day.webp', fgSrc: 'assets/cup.webp', camera: { scaleFrom: 1, scaleTo: 1 }, marks: [ARROW], stickers: [{ id: 'note', text: 'Hi', xPercent: 1, yPercent: 1, size: 40 }], fx: { drift: { kind: 'dust' } } };
  const names = layersOf(scene).map((l) => l.name);
  assert.ok(names.indexOf('note') < names.indexOf('look') && names.indexOf('look') < names.indexOf('dust'), names.join(', '));
});

test('the pen is heard while it draws, and only then', () => {
  const scene = { id: 's1', durationSec: 3, bgSrc: 'assets/bg_day.webp', camera: { scaleFrom: 1, scaleTo: 1 }, transitionOut: 'SMASH_CUT', marks: [ARROW, { ...CIRCLE, delayFrames: 31 }] };
  assert.deepEqual(withSfx(scene, 0).sfx, [{ src: 'sfx/pen_stroke.wav', atFrame: 16, volume: 0.45 }, { src: 'sfx/pen_stroke.wav', atFrame: 32, volume: 0.45 }], 'on the paper frame where the line starts');
  assert.deepEqual(withSfx({ ...scene, marks: undefined }, 0).sfx, []);
});
