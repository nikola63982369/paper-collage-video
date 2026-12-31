// Reads timelines and caption files back, for the tests
import assert from 'node:assert/strict';

/** What a timeline file says, read the way the format is defined: the offset of a clip on top counts in the time of the clip under it. Times in seconds */
export const read = (xml) => {
  const plain = (s) => s.replace(/&(amp|lt|gt|quot|apos);/g, (_, name) => ({ amp: '&', lt: '<', gt: '>', quot: '"', apos: '\'' })[name]);
  const time = (t) => {
    assert.match(t, /^\d+(\/\d+)?s$/);
    const [n, d = 1] = t.slice(0, -1).split('/').map(Number);
    return n / d;
  };
  const [files, formats, clips, markers, open] = [{}, {}, [], [], []];
  let sequence;
  for (const [, close, tag, rest, alone] of xml.matchAll(/<(\/?)([\w-]+)((?:\s+[\w-]+="[^"]*")*)\s*(\/?)>/g)) {
    if (close) {
      assert.equal(open.pop().tag, tag);
      continue;
    }
    const a = { tag, ...Object.fromEntries([...rest.matchAll(/([\w-]+)="([^"]*)"/g)].map(([, name, value]) => [name, plain(value)])) };
    const parent = open[open.length - 1];
    if (tag === 'format') formats[a.id] = a;
    if (tag === 'asset') files[a.id] = a;
    if (tag === 'media-rep') parent.file = a.src;
    if (tag === 'sequence') sequence = a;
    if (tag === 'adjust-transform') parent.transform = a;
    if (tag === 'adjust-volume') parent.volume = a.amount;
    if (tag === 'asset-clip') {
      const source = files[a.ref];
      a.at = time(a.offset) + (parent.tag === 'asset-clip' ? parent.at - time(parent.start) : 0);
      clips.push(Object.assign(a, { source, from: time(a.start) - time(source.start), seconds: time(a.duration), lane: Number(a.lane ?? 0) }));
    }
    if (tag === 'marker') markers.push({ name: a.value, at: parent.at + time(a.start) - time(parent.start) });
    if (!alone) open.push(a);
  }
  assert.equal(open.length, 0);
  const about = ({ frameDuration, width, height }) => ({ fps: 1 / time(frameDuration), size: [Number(width), Number(height)] });
  return { clips, markers, name: open.name, ...about(formats[sequence.format]), seconds: time(sequence.duration), sequence, formatOf: (clip) => about(formats[clip.source.format]), startOf: (clip) => time(clip.source.start), lengthOf: (clip) => time(clip.source.duration) };
};
export const near = (got, want, most, what) => assert.ok(Math.abs(got - want) <= most, `${what} is ${got} and should be ${want}`);
export const whole = (n, what) => near(n, Math.round(n), 1e-4, what);

/** The captions as [from, to, text] */
export const captions = (srt) => srt.trim().split(/\n\n+/).map((block, i) => {
  const [number, times, ...text] = block.split('\n');
  assert.equal(Number(number), i + 1);
  const [from, to] = times.split(' --> ').map((clock) => {
    assert.match(clock, /^\d\d:[0-5]\d:[0-5]\d,\d{3}$/);
    const [h, m, s] = clock.replace(',', '.').split(':').map(Number);
    return h * 3600 + m * 60 + s;
  });
  return [from, to, text.join('\n')];
});
