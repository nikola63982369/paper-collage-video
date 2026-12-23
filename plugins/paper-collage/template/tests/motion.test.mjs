// จังหวะและการเคลื่อนไหว: สิ่งที่ตาเห็นแล้วรู้ทันทีว่าพัง
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { loadTs } from '../scripts/load_ts.mjs';

const m = await loadTs(process.env.MOTION_FILE ?? 'src/utils/motion.tsx');
const FPS = 24;
const near = (a, b, msg) => assert.ok(Math.abs(a - b) < 0.01, `${msg}: ${a} ไม่เท่ากับ ${b}`);

test('ภาพในฉากขยับทีละ 2 เฟรม (12fps ในวิดีโอ 24fps)', () => {
  assert.deepEqual([0, 1, 2, 3, 4, 5].map((f) => m.posterizeFrame(f, FPS, 12)), [0, 0, 2, 2, 4, 4]);
});

test('ทุกฉากขยับพร้อมกันที่เฟรมคู่ของทั้งคลิป แม้ฉากจะเริ่มที่เฟรมคี่', () => {
  for (const start of [0, 57, 120, 177]) {
    for (let g = start + (start % 2); g < start + 40; g += 2) {
      assert.equal(m.paperFrame(g - start, start), m.paperFrame(g + 1 - start, start), `ฉากเริ่ม ${start} เฟรมรวม ${g}`);
      assert.equal(m.paperFrame(g - start, start), g - start, `ฉากเริ่ม ${start} เฟรมรวม ${g} ต้องไม่ช้ากว่าภาพจริง`);
    }
  }
});

test('ชิ้นที่ตั้ง delay ไว้โผล่ที่เฟรมเดียวกับที่เสียงใช้ และเริ่มแอนิเมชันจากท่าแรกเสมอ', () => {
  for (const start of [0, 57, 120, 177])
    for (const delay of [-3, 0, 5, 6, 13]) {
      const seen = m.firstSeen(delay, start);
      assert.ok(seen >= delay && seen < delay + 2, `${start} ${delay} -> ${seen}`);
      assert.equal(m.paperFrame(seen, start), seen, 'ต้องตกที่เฟรมที่ภาพขยับจริง');
    }
});

test('ชิ้นยังไม่ถึงเวลาต้องไม่เห็น ถึงเวลาแล้วต้องเห็น และจบที่ตำแหน่งกับขนาดจริง', () => {
  for (const kind of ['SNAP_POP', 'SLIDE_UP', 'SLIDE_LEFT', 'SLIDE_RIGHT', 'DROP_DOWN', 'STAMP', 'FADE']) {
    assert.equal(m.getEntry(kind, -1, FPS).opacity, 0, kind);
    assert.ok(m.getEntry(kind, 0, FPS).opacity > 0, kind);
    const end = m.getEntry(kind, 48, FPS);
    for (const [key, rest] of Object.entries({ x: 0, y: 0, scale: 1, rotate: 0, opacity: 1 })) {
      assert.ok(Math.abs(end[key] - rest) < 0.5 / (key === 'scale' || key === 'opacity' ? 50 : 1), `${kind} ${key} ${end[key]}`);
    }
  }
  assert.ok(m.getEntry('SLIDE_LEFT', 0, FPS).x > 0, 'เข้าจากขวาไปซ้าย');
  assert.ok(m.getEntry('SLIDE_RIGHT', 0, FPS).x < 0, 'เข้าจากซ้ายไปขวา');
});

test('เฟรมที่ถือว่า "ลงถึงกระดาษ" คือเฟรมแรกที่ชิ้นเข้าใกล้ที่จริงแล้ว', () => {
  const off = (kind, k) => {
    const [a, z] = [m.getEntry(kind, k, FPS), m.getEntry(kind, 0, FPS)];
    return kind === 'STAMP' ? Math.abs(a.scale - 1) / (z.scale - 1) : Math.abs((a.x || a.y) / (z.x || z.y));
  };
  for (const [kind, frames] of Object.entries(m.CONTACT)) {
    assert.ok(off(kind, frames) < 0.25, `${kind} เฟรม ${frames} ยังห่าง ${off(kind, frames).toFixed(2)}`);
    assert.ok(off(kind, frames - 2) > 0.25, `${kind} ลงก่อนเฟรม ${frames}`);
  }
  assert.ok(m.CONTACT.STAMP > 0);
});

test('ลายเกรนกระดาษเปลี่ยนตามอัตราเฟรมที่ตั้งไว้ ปรับ posterizeFps เป็นค่าอื่นแล้วไม่พัง', () => {
  for (const rate of [4, 5, 6, 8, 10, 12, 15, 16, 24]) {
    const ticks = Array.from({ length: 48 }, (_, f) => m.paperTick(f, FPS, rate));
    assert.ok(ticks.every(Number.isInteger), `${rate}fps: ${ticks}`);
    assert.equal(new Set(ticks).size, rate * 2, `${rate}fps ใน 2 วินาที`);
  }
});

test('การสั่นของกระดาษเหมือนเดิมทุกครั้งที่เรนเดอร์ และไม่เกินสเปก (2.5px / 1.2 องศา)', () => {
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
  test(`${type}: สองฉากเลื่อนติดกันเป็นแถบเดียว ไม่มีช่องว่างและไม่ทับกัน`, () => {
    const N = 7;
    const dur = 60;
    for (let k = 0; k <= N; k++) {
      const out = m.getTransitionOut(dur - N + k, dur, type, N);
      const inn = m.getTransitionIn(k, type, N);
      near((inn[axis] - out[axis]) * sign, 100, `เฟรมที่ ${k}`);
    }
    near(m.getTransitionOut(dur - N, dur, type, N)[axis], 0, 'เริ่มจากนิ่ง');
    near(m.getTransitionIn(N, type, N)[axis], 0, 'จบแล้วนิ่ง');
  });

  test(`${type}: เบลอแรงสุดกลางทาง และเบลอเฉพาะแกนที่เลื่อน`, () => {
    const N = 8;
    const blur = Array.from({ length: N + 1 }, (_, k) => m.getTransitionIn(k, type, N));
    const main = axis === 'xPercent' ? 'blurX' : 'blurY';
    const other = axis === 'xPercent' ? 'blurY' : 'blurX';
    assert.equal(Math.max(...blur.map((b) => b[main])), blur[N / 2][main]);
    assert.ok(blur[N / 2][main] >= 24, `เบลอกลางทาง ${blur[N / 2][main]}`);
    assert.ok(blur.every((b) => b[other] === 0));
  });
}

test('ZOOM_PUSH: ทุกเฟรมมีฉากเดียวที่มองเห็น และฉากนั้นเต็มจอเสมอ', () => {
  const N = 8;
  const dur = 60;
  for (let k = 0; k < N; k++) {
    const out = m.getTransitionOut(dur - N + k, dur, 'ZOOM_PUSH', N);
    const inn = m.getTransitionIn(k, 'ZOOM_PUSH', N);
    assert.notEqual(out.visible, inn.visible, `เฟรมที่ ${k} ต้องเห็นฉากเดียว`);
    if (out.visible) assert.ok(out.scale >= 1, `ฉากออกเล็กกว่าจอ ${out.scale}`);
    if (inn.visible) assert.ok(inn.scale * m.backdropBleed(inn.scale) >= 1, `ฉากเข้าเห็นขอบ ${inn.scale}`);
  }
});

test('BOTANICAL_WIPE: ดอกไม้บังเต็มจออย่างน้อย 2 เฟรม และจุดตัดอยู่ในช่วงที่บัง', () => {
  for (const N of [8, 10]) {
    const full = [];
    for (let k = 0; k <= N; k++) {
      const { topPx } = m.getWipeBand(k, N);
      if (topPx + m.WIPE_BAND.opaqueFrom <= 0 && topPx + m.WIPE_BAND.opaqueTo >= 1920) full.push(k);
    }
    assert.ok(full.length >= 2, `บังเต็มจอแค่ ${full.length} เฟรม จาก ${N}`);
    assert.ok(full.includes(Math.floor(N / 2)), `จุดตัด (เฟรม ${Math.floor(N / 2)}) ไม่ถูกบัง: ${full}`);
    assert.ok(m.getWipeBand(0, N).topPx >= 1920, 'เริ่มจากนอกจอด้านล่าง');
    assert.ok(m.getWipeBand(N, N).topPx + m.WIPE_BAND.heightPx <= 0, 'จบที่นอกจอด้านบน');
  }
});

test('WHIP_PAN: ชิ้นที่ล้นขอบของฉากใหม่ต้องไม่โผล่ทับฉากเก่า แต่ฉากเก่ายังล้นขอบให้เบลอมีภาพต่อ', () => {
  for (const type of ['WHIP_PAN_LEFT', 'WHIP_PAN_RIGHT', 'WHIP_PAN_UP', 'WHIP_PAN_DOWN']) {
    for (let k = 0; k < 7; k++) {
      assert.equal(m.getTransitionIn(k, type, 7).clip, true, `${type} เฟรมที่ ${k}`);
      assert.equal(m.getTransitionOut(53 + k, 60, type, 7).clip, false, `${type} เฟรมที่ ${k}`);
    }
    assert.equal(m.getTransitionIn(7, type, 7).clip, false);
  }
  assert.equal(m.getTransitionIn(6, 'ZOOM_PUSH', 8).clip, false);
});
