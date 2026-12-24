// The part of the player page that downloads a clip into memory: nothing gets lost or mixed up, whatever happens to the connection
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const page = readFileSync(new URL('../plugins/paper-collage/skills/share/page.html', import.meta.url), 'utf8');
const code = page.slice(page.indexOf('const kept = {}'), page.indexOf('// The fallback:'));
const pause = (ms) => new Promise((done) => setTimeout(done, ms));
const bytes = Buffer.from({ length: 20000 }, (_, i) => (i * 7 + (i >> 8)) & 255);

/** Runs the page's own code against a pretend server that sends the file 1000 bytes at a time. drop = the first connection breaks after this many bytes */
const open = (drop = Infinity) => {
  const asked = []; // the byte each request starts from
  let sent = 0;
  const fetch = async (file, { signal, headers }) => {
    let at = Number(headers.Range?.match(/\d+/)[0] ?? 0);
    const from = at;
    asked.push(from);
    const first = asked.length === 1;
    const body = new ReadableStream({
      start: (flow) => signal.addEventListener('abort', () => { try { flow.error(new Error('aborted')); } catch {} }),
      async pull(flow) {
        await pause(2);
        if (signal.aborted) return;
        if (first && at >= drop) flow.error(new Error('the connection broke'));
        else if (at >= bytes.length) flow.close();
        else {
          flow.enqueue(new Uint8Array(bytes.subarray(at, at += 1000)));
          sent += 1000;
        }
      },
    }, { highWaterMark: 0 });
    return new Response(body, { status: from ? 206 : 200, headers: { 'accept-ranges': 'bytes', ...(from && { 'content-range': `bytes ${from}-${bytes.length - 1}/${bytes.length}` }) } });
  };
  const { read } = new Function('fetch', 'size', 'nap', `${code}; return { read };`)(fetch, { 'clip.mp4': bytes.length }, () => pause(1));
  return { read, asked, sent: () => sent };
};
const whole = async (blob) => assert.ok(Buffer.from(await blob.arrayBuffer()).equals(bytes), `the file differs from the original (${blob.size} bytes instead of ${bytes.length})`);

test('someone who presses download while the same file is loading to be played gets the whole file, from the same download', async () => {
  const { read, asked } = open();
  const seen = [];
  const play = read('clip.mp4', () => {});
  await pause(20);
  const save = read('clip.mp4', (percent) => seen.push(percent));
  for (const blob of await Promise.all([play, save])) await whole(blob);
  assert.deepEqual(asked, [0]);
  assert.equal(seen.at(-1), 100, 'both see how far it is');
});

test('a download that one part of the page gives up goes on for the other part', async () => {
  const { read, asked } = open();
  const stop = new AbortController();
  const ahead = assert.rejects(read('clip.mp4', () => {}, stop));
  await pause(10);
  const play = read('clip.mp4', () => {});
  await pause(10);
  stop.abort();
  await ahead;
  await whole(await play);
  assert.deepEqual(asked, [0]);
});

test('a download that nobody needs anymore stops, and the next one goes on from the same byte', async () => {
  const { read, asked, sent } = open();
  const stop = new AbortController();
  const ahead = assert.rejects(read('clip.mp4', () => {}, stop));
  await pause(20);
  stop.abort();
  await ahead;
  const got = sent();
  await pause(20);
  assert.ok(got > 0 && sent() - got <= 1000, 'the connection is closed');
  await whole(await read('clip.mp4', () => {}));
  assert.equal(asked.length, 2);
  assert.ok(asked[1] > 0 && asked[1] <= sent());
});

test('when the connection breaks, the download goes on from the same byte', async () => {
  const { read, asked } = open(6000);
  await whole(await read('clip.mp4', () => {}));
  assert.deepEqual(asked, [0, 6000]);
});
