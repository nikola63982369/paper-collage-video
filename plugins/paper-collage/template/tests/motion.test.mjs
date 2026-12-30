// Timing and movement: the faults people notice at once
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { loadTs } from '../scripts/load_ts.mjs';

const m = await loadTs(process.env.MOTION_FILE ?? 'src/utils/motion.tsx');
const FPS = 24;
const near = (a, b, msg) => assert.ok(Math.abs(a - b) < 0.01, `${msg}: ${a} is not ${b}`);

test('the picture inside a scene moves every 2 frames (12fps in a 24fps video)', () => {
  assert.deepEqual([0, 1, 2, 3, 4, 5].map((f) => m.posterizeFrame(f, FPS, 12)), [0, 0, 2, 2, 4, 4]);
});

test('all scenes move together on the even frames of the clip, even a scene that starts on an odd frame', () => {
  for (const start of [0, 57, 120, 177]) {
    for (let g = start + (start % 2); g < start + 40; g += 2) {
      assert.equal(m.paperFrame(g - start, start), m.paperFrame(g + 1 - start, start), `scene starts at ${start}, overall frame ${g}`);
      assert.equal(m.paperFrame(g - start, start), g - start, `scene starts at ${start}, overall frame ${g}: must not lag behind the picture`);
    }
  }
});

test('a piece with a delay appears on the frame its sound uses, and always starts from its first pose', () => {
  for (const start of [0, 57, 120, 177])
    for (const delay of [-3, 0, 5, 6, 13]) {
      const seen = m.firstSeen(delay, start);
      assert.ok(seen >= delay && seen < delay + 2, `${start} ${delay} -> ${seen}`);
      assert.equal(m.paperFrame(seen, start), seen, 'has to be a frame on which the picture really moves');
    }
});

test('a piece is hidden before its time, visible from then on, and ends at its real position and size', () => {
  for (const kind of ['SNAP_POP', 'SLIDE_UP', 'SLIDE_LEFT', 'SLIDE_RIGHT', 'DROP_DOWN', 'STAMP', 'FADE']) {
    assert.equal(m.getEntry(kind, -1, FPS).opacity, 0, kind);
    assert.ok(m.getEntry(kind, 0, FPS).opacity > 0, kind);
    const end = m.getEntry(kind, 48, FPS);
    for (const [key, rest] of Object.entries({ x: 0, y: 0, scale: 1, rotate: 0, opacity: 1 })) {
      assert.ok(Math.abs(end[key] - rest) < 0.5 / (key === 'scale' || key === 'opacity' ? 50 : 1), `${kind} ${key} ${end[key]}`);
    }
  }
  assert.ok(m.getEntry('SLIDE_LEFT', 0, FPS).x > 0, 'comes in from the right, moving left');
  assert.ok(m.getEntry('SLIDE_RIGHT', 0, FPS).x < 0, 'comes in from the left, moving right');
});

test('the frame that counts as "reached the paper" is the first one with the piece close to its place', () => {
  const off = (kind, k) => {
    const [a, z] = [m.getEntry(kind, k, FPS), m.getEntry(kind, 0, FPS)];
    return kind === 'STAMP' ? Math.abs(a.scale - 1) / (z.scale - 1) : Math.abs((a.x || a.y) / (z.x || z.y));
  };
  for (const [kind, frames] of Object.entries(m.CONTACT)) {
    assert.ok(off(kind, frames) < 0.25, `${kind} frame ${frames} is still ${off(kind, frames).toFixed(2)} away`);
    assert.ok(off(kind, frames - 2) > 0.25, `${kind} lands before frame ${frames}`);
  }
  assert.ok(m.CONTACT.STAMP > 0);
});

test('the paper grain changes at the rate that was set, and other values of posterizeFps work too', () => {
  for (const rate of [4, 5, 6, 8, 10, 12, 15, 16, 24]) {
    const ticks = Array.from({ length: 48 }, (_, f) => m.paperTick(f, FPS, rate));
    assert.ok(ticks.every(Number.isInteger), `${rate}fps: ${ticks}`);
    assert.equal(new Set(ticks).size, rate * 2, `${rate}fps over 2 seconds`);
  }
});

test('the paper trembles the same way in every render, and within the spec (2.5px / 1.2 degrees)', () => {
  for (let f = 0; f < 80; f++) {
    const a = m.getPaperJitter(f, FPS, 'x', 1);
    assert.deepEqual(a, m.getPaperJitter(f, FPS, 'x', 1));
    assert.ok(Math.abs(a.x) <= 2.5 && Math.abs(a.y) <= 2.5 && Math.abs(a.rotate) <= 1.2, JSON.stringify(a));
  }
});

for (const [type, axis, sign] of [
  ['WHIP_PAN_LEFT', 'xPercent', 1],
  ['WHIP_PAN_RIGHT', 'xPercent', -1],
  ['WHIP_PAN_UP', 'yPercent', 1],
  ['WHIP_PAN_DOWN', 'yPercent', -1],
]) {
  test(`${type}: the two scenes slide as one strip, without a gap or an overlap`, () => {
    const N = 7;
    const dur = 60;
    for (let k = 0; k <= N; k++) {
      const out = m.getTransitionOut(dur - N + k, dur, type, N);
      const inn = m.getTransitionIn(k, type, N);
      near((inn[axis] - out[axis]) * sign, 100, `frame ${k}`);
    }
    near(m.getTransitionOut(dur - N, dur, type, N)[axis], 0, 'starts at rest');
    near(m.getTransitionIn(N, type, N)[axis], 0, 'ends at rest');
  });

  test(`${type}: the blur is strongest halfway, and only along the direction of the move`, () => {
    const N = 8;
    const blur = Array.from({ length: N + 1 }, (_, k) => m.getTransitionIn(k, type, N));
    const main = axis === 'xPercent' ? 'blurX' : 'blurY';
    const other = axis === 'xPercent' ? 'blurY' : 'blurX';
    assert.equal(Math.max(...blur.map((b) => b[main])), blur[N / 2][main]);
    assert.ok(blur[N / 2][main] >= 24, `blur halfway: ${blur[N / 2][main]}`);
    assert.ok(blur.every((b) => b[other] === 0));
  });
}

test('ZOOM_PUSH: every frame shows exactly one scene, and neither scene is ever smaller than the screen', () => {
  const N = 8;
  const dur = 60;
  for (let k = 0; k < N; k++) {
    const out = m.getTransitionOut(dur - N + k, dur, 'ZOOM_PUSH', N);
    const inn = m.getTransitionIn(k, 'ZOOM_PUSH', N);
    assert.notEqual(out.visible, inn.visible, `frame ${k} has to show one scene`);
    // In a scene smaller than the screen, a tablecloth would end above the bottom edge, and the background would show under it
    for (const scene of [out, inn]) if (scene.visible) assert.ok(scene.scale >= 1, `frame ${k}: a scene is smaller than the screen: ${scene.scale}`);
  }
  assert.ok(m.getTransitionIn(N - 1, 'ZOOM_PUSH', N).scale < 1.02, 'has settled by its last frame, so nothing jumps after it');
});

test('BOTANICAL_WIPE: the flowers cover the whole screen for at least 2 frames, and the cut falls inside them', () => {
  for (const N of [8, 10]) {
    const full = [];
    for (let k = 0; k <= N; k++) {
      const { topPx } = m.getWipeBand(k, N);
      if (topPx + m.WIPE_BAND.opaqueFrom <= 0 && topPx + m.WIPE_BAND.opaqueTo >= 1920) full.push(k);
    }
    assert.ok(full.length >= 2, `covers the screen for only ${full.length} of ${N} frames`);
    assert.ok(full.includes(Math.floor(N / 2)), `the cut (frame ${Math.floor(N / 2)}) isn't covered: ${full}`);
    assert.ok(m.getWipeBand(0, N).topPx >= 1920, 'starts below the screen');
    assert.ok(m.getWipeBand(N, N).topPx + m.WIPE_BAND.heightPx <= 0, 'ends above the screen');
  }
});

test('WHIP_PAN: pieces that spill over the edge of the new scene don\'t show over the old one, while the old scene still spills so its blur has something to blur', () => {
  for (const type of ['WHIP_PAN_LEFT', 'WHIP_PAN_RIGHT', 'WHIP_PAN_UP', 'WHIP_PAN_DOWN']) {
    for (let k = 0; k < 7; k++) {
      assert.equal(m.getTransitionIn(k, type, 7).clip, true, `${type} frame ${k}`);
      assert.equal(m.getTransitionOut(53 + k, 60, type, 7).clip, false, `${type} frame ${k}`);
    }
    assert.equal(m.getTransitionIn(7, type, 7).clip, false);
  }
  assert.equal(m.getTransitionIn(6, 'ZOOM_PUSH', 8).clip, false);
});
