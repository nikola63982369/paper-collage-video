// The frame around the video (npm run render:workspace): its small timeline comes from the real clip, so it has to tell the truth
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { loadTs } from '../../scripts/load_ts.mjs';

const { firstWordAt } = await loadTs('src/components/OuterWrapper.tsx');

test('the bar of a scene on the text track starts with the first word of that scene', () => {
  const at = (scene, from = 0) => firstWordAt({ from, scene: { id: 'x', ...scene } });
  assert.equal(at({ heroWord: 'Eggs', heroWordDelay: -14 }), 0, 'a word that is there from the start');
  assert.equal(at({ heroWord: 'Hungry?', heroWordDelay: 0, isFlashBeat: true }, 240), 0, 'the one word of a flash scene');
  assert.equal(at({ heroWord: 'Eggs' }), 6, 'the usual delay is 5, and paper only moves on every second frame');
  assert.equal(at({ heroWord: 'Eggs' }, 57), 5, 'the same in a scene that starts on an odd frame');
  assert.equal(at({ subtitleBottom: 'Soft or hard' }), 14);
  assert.equal(at({ newspaper: { delayFrames: 4 } }), 4);
  assert.equal(at({ stickers: [{ id: 'a', text: 'New', delayFrames: 20 }, { id: 'b', text: 'Hot', delayFrames: 8 }] }), 8);
  assert.equal(at({ props: [{ id: 'egg' }, { id: 'tag', texts: [{ text: '6 min' }], delayFrames: 10 }] }), 10, 'a piece without words does not count');
  assert.equal(at({ fgSrc: 'assets/scale.webp', fgDelay: -2, fgTexts: [{ text: '15 g' }] }), 0);
  assert.equal(at({ heroWord: 'Eggs', heroWordDelay: 12, stickers: [{ id: 'a', text: 'New', delayFrames: 2 }] }), 2, 'whichever comes first');
  assert.equal(at({ props: [{ id: 'egg' }] }), null, 'a scene without words has no bar');
});
