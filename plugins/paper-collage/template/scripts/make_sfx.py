"""สร้างเพลงและเสียงประกอบทั้งหมดของคลิปด้วย numpy (ไม่มีเสียงของคนอื่น ใช้ได้เสรี)

ใช้: python scripts/make_sfx.py            -> เขียนลง public/sfx/
ต้องมีแค่ numpy รันกี่ครั้งก็ได้ไฟล์เดิมทุกไบต์ (ตั้ง seed ไว้)

อยากได้เพลงอื่น: แก้ทำนองใน music_bed() หรือวางไฟล์ WAV 48kHz ของคุณที่ public/sfx/ แล้วแก้ AUDIO.musicSrc
ใน src/data/storyboard.ts ถ้าเพลงไม่ใช่ 96 BPM ให้แก้ beatFrames ใน src/config/theme.ts ด้วย
"""
from __future__ import annotations

import sys
import wave
from pathlib import Path

import numpy as np

SR = 48_000
FPS = 24
OUT = Path(sys.argv[1]) if len(sys.argv) > 1 else Path(__file__).resolve().parents[1] / "public" / "sfx"


def seconds(n: float) -> int:
    return int(round(n * SR))


def limit(audio: np.ndarray, ceiling: float) -> np.ndarray:
    """กดเฉพาะยอดที่เกินเพดาน โดยลดเสียงลงล่วงหน้าอย่างนุ่ม ๆ เสียงรวมจึงดังขึ้นได้โดยไม่แตก"""
    need = np.minimum(1, ceiling / np.maximum(np.abs(audio).max(axis=1), 1e-9))
    size = seconds(0.05) | 1
    pad = np.pad(need, size // 2, constant_values=1)
    lowest = np.lib.stride_tricks.sliding_window_view(pad, size).min(axis=1)
    soft = np.convolve(np.pad(lowest, size // 2, mode="edge"), np.full(size, 1 / size), mode="valid")
    return audio * soft[:, None]


def save(name: str, audio: np.ndarray, peak: float) -> None:
    """ปรับยอดคลื่นให้ได้ระดับที่กำหนด แล้วเขียนเป็น WAV 16 บิต สเตอริโอ"""
    if audio.ndim == 1:
        audio = np.stack([audio, audio], axis=1)
    audio = audio / np.abs(audio).max() * peak
    data = np.clip(np.round(audio * 32767), -32768, 32767).astype("<i2")
    with wave.open(str(OUT / f"{name}.wav"), "wb") as f:
        f.setnchannels(2)
        f.setsampwidth(2)
        f.setframerate(SR)
        f.writeframes(data.tobytes())
    print(f"{name + '.wav':24s} {len(data) / SR:5.2f}s")


def swept_noise(length: float, centre, width: float, seed: int) -> np.ndarray:
    """เสียงลม: noise ที่กรองให้เหลือย่านความถี่รอบ centre(t) ซึ่งเลื่อนไปตามเวลา"""
    n, size, hop = seconds(length), 1024, 256
    noise = np.random.default_rng(seed).standard_normal(n + 2 * size)
    window = np.hanning(size + 1)[:-1]
    freqs = np.maximum(np.fft.rfftfreq(size, 1 / SR), 20.0)
    out, norm = np.zeros_like(noise), np.zeros_like(noise)
    for start in range(0, len(noise) - size, hop):
        t = np.clip((start + size / 2 - size) / n, 0, 1)
        band = np.exp(-0.5 * (np.log2(freqs / centre(t)) / width) ** 2)
        frame = np.fft.irfft(np.fft.rfft(noise[start : start + size] * window) * band, size)
        out[start : start + size] += frame * window
        norm[start : start + size] += window**2
    return (out / np.maximum(norm, 1e-3))[size : size + n]


def curve(length: float, points: list[tuple[float, float]]) -> np.ndarray:
    """เส้นความดังจากจุด (วินาที, ระดับ) โค้งนุ่มระหว่างจุด"""
    t = np.arange(seconds(length)) / SR
    xs, ys = zip(*points)
    k = np.clip(np.searchsorted(xs, t, side="right") - 1, 0, len(xs) - 2)
    x0, x1 = np.take(xs, k), np.take(xs, k + 1)
    p = np.clip((t - x0) / np.maximum(x1 - x0, 1e-6), 0, 1)
    p = p * p * (3 - 2 * p)
    return np.take(ys, k) * (1 - p) + np.take(ys, k + 1) * p


def stereo(audio: np.ndarray, pan) -> np.ndarray:
    """pan: -1 ซ้าย ถึง 1 ขวา เป็นตัวเลขหรือเส้นตามเวลาก็ได้"""
    angle = (np.asarray(pan) + 1) * np.pi / 4
    return np.stack([audio * np.cos(angle), audio * np.sin(angle)], axis=1) * np.sqrt(2)


# ------------------------------------------------------------------ เสียงประกอบ
def whoosh_fast() -> None:
    length, mid = 0.52, 6.5 / FPS
    air = swept_noise(length, lambda t: 420 * 2 ** (2.9 * np.exp(-(((t * length - mid) / 0.13) ** 2))), 0.62, 11)
    low = swept_noise(length, lambda t: 210, 0.5, 12)
    env = curve(length, [(0, 0), (mid * 0.55, 0.16), (mid, 1), (mid + 0.10, 0.30), (length, 0)])
    t = np.arange(len(air)) / SR
    save("whoosh_fast", stereo((air + 0.7 * low) * env, 0.55 * np.tanh((t - mid) * 9)), 0.82)


def riser_whoosh() -> None:
    length, mid = 0.86, 9 / FPS
    t = np.arange(seconds(length)) / SR
    rise = swept_noise(length, lambda x: 260 * 2 ** (3.6 * min(1.0, x * length / mid)), 0.5, 21)
    env = curve(length, [(0, 0), (mid * 0.6, 0.20), (mid, 1), (mid + 0.09, 0.22), (length, 0)])
    pitch = 170 * 2 ** (1.6 * np.minimum(1, t / mid))
    tone = np.sin(2 * np.pi * np.cumsum(pitch) / SR) * curve(length, [(0, 0), (mid, 0.32), (mid + 0.05, 0), (length, 0)])
    after = np.maximum(t - mid, 0)
    boom = np.sin(2 * np.pi * (46 * after + 34 * 0.07 * (1 - np.exp(-after / 0.07)))) * np.exp(-after / 0.13) * (t >= mid)
    save("riser_whoosh", stereo(rise * env + tone + 0.62 * boom, 0.0), 0.86)


def paper_rustle() -> None:
    length, mid = 0.70, 7 / FPS
    n = seconds(length)
    rng = np.random.default_rng(31)
    grains = np.zeros(n)
    for _ in range(150):  # กระดาษยับหลาย ๆ แผ่นเสียดกัน
        at = int(np.clip(rng.normal(mid, 0.12), 0, length - 0.03) * SR)
        size = int(rng.uniform(0.002, 0.018) * SR)
        burst = rng.standard_normal(size) * np.exp(-np.arange(size) / (size * 0.28)) * rng.uniform(0.2, 1)
        grains[at : at + size] += burst[: n - at]
    spectrum = np.fft.rfft(grains)
    f = np.fft.rfftfreq(n, 1 / SR)
    crackle = np.fft.irfft(spectrum * (f / 1700) ** 2 / (1 + (f / 1700) ** 2) / (1 + (f / 9500) ** 4), n)
    air = swept_noise(length, lambda t: 2300, 0.7, 32)
    env = curve(length, [(0, 0), (mid * 0.5, 0.3), (mid, 1), (mid + 0.16, 0.34), (length, 0)])
    mix = crackle / np.abs(crackle).max() * 0.8 + air / np.abs(air).max() * 0.75
    save("paper_rustle", stereo(mix * env, 0.35 * np.sin(np.arange(n) / SR * 9)), 0.78)


def paper_pop() -> None:
    t = np.arange(seconds(0.17)) / SR
    phase = 2 * np.pi * (170 * t + 300 * 0.022 * (1 - np.exp(-t / 0.022)))
    body = np.sin(phase) * np.exp(-t / 0.032)
    snap = swept_noise(0.17, lambda x: 2600, 0.6, 41) * np.exp(-t / 0.007)
    save("paper_pop", (body + 0.75 * snap / np.abs(snap).max()) * np.minimum(1, t / 0.0012), 0.80)


def thud_soft() -> None:
    t = np.arange(seconds(0.30)) / SR
    phase = 2 * np.pi * (58 * t + 95 * 0.030 * (1 - np.exp(-t / 0.030)))
    body = np.sin(phase) * np.exp(-t / 0.062)
    slap = swept_noise(0.30, lambda x: 950, 0.8, 51) * np.exp(-t / 0.030)
    save("thud_soft", (body + 2.0 * slap / np.abs(slap).max()) * np.minimum(1, t / 0.0015), 0.86)


def click_tick() -> None:
    t = np.arange(seconds(0.075)) / SR
    wood = sum(a * np.sin(2 * np.pi * f * t) * np.exp(-t / d) for f, a, d in ((1480, 1, 0.010), (2950, 0.6, 0.006), (4700, 0.35, 0.003)))
    save("click_tick", wood * np.minimum(1, t / 0.0005), 0.70)


def vintage_film_loop() -> None:
    """เสียงเครื่องฉายหนังเก่า ยาว 4 วินาที วนซ้ำได้: ทุกอย่างคำนวณแบบวงกลม จึงไม่มีรอยต่อ"""
    n = seconds(4.0)
    rng = np.random.default_rng(61)
    f = np.fft.rfftfreq(n, 1 / SR)
    noise = np.fft.rfft(rng.standard_normal((2, n)), axis=1)
    hiss = np.fft.irfft(noise * 1 / (1 + (f / 5200) ** 2) * (f / 260) ** 2 / (1 + (f / 260) ** 2), n, axis=1)
    hiss /= hiss.std()
    ticks = np.zeros(n)
    k = np.arange(seconds(0.02)) / SR
    for i in range(48):  # ฟันเฟืองดึงฟิล์ม 12 ครั้งต่อวินาที
        shot = np.sin(2 * np.pi * rng.uniform(900, 1250) * k) * np.exp(-k / 0.004) * rng.uniform(0.6, 1)
        ticks[(np.arange(len(k)) + int(i * n / 48 + rng.integers(0, 90))) % n] += shot
    dust = np.zeros(n)
    for _ in range(26):
        at = rng.integers(0, n)
        dust[(at + np.arange(40)) % n] += rng.standard_normal(40) * np.exp(-np.arange(40) / 9) * rng.uniform(0.4, 1)
    save("vintage_film_loop", (hiss * 0.10 + ticks * 0.42 + dust * 0.5).T, 0.72)


# ------------------------------------------------------------------ เพลงคลอ 96 BPM (1 จังหวะ = 15 เฟรม)
BEAT = 60 / 96
NOTE = {n: 440 * 2 ** ((i - 9) / 12) for i, n in enumerate("C C# D D# E F F# G G# A A# B".split())}


def hz(name: str) -> float:
    return NOTE[name[:-1]] * 2.0 ** (int(name[-1]) - 4)


class Mix:
    """วางเสียงซ้อนกันบนเส้นเวลา loop=True: หางเสียงที่เลยท้ายวนกลับไปต้น เพลงจึงต่อกันไม่มีรอย"""

    def __init__(self, length: float, loop: bool = False) -> None:
        self.dry = np.zeros((seconds(length), 2))
        self.wet = np.zeros((seconds(length), 2))
        self.loop = loop

    def add(self, sound: np.ndarray, at: float, level: float, pan: float = 0.0, send: float = 0.2) -> None:
        start = seconds(at)
        part = stereo(sound, pan) * level
        where = start + np.arange(len(part))
        if self.loop:
            where %= len(self.dry)
        else:
            part, where = part[: max(0, len(self.dry) - start)], where[: max(0, len(self.dry) - start)]
        self.dry[where] += part
        self.wet[where] += part * send

    def render(self) -> np.ndarray:
        """ห้องเล็ก ๆ ให้เครื่องดนตรีอยู่ที่เดียวกัน"""
        rng = np.random.default_rng(71)
        n = seconds(0.9)
        t = np.arange(n) / SR
        tail = rng.standard_normal((n, 2)) * np.exp(-t / 0.20)[:, None] * (t > 0.008)[:, None]
        size = len(self.wet) + (0 if self.loop else n)
        spectrum = np.fft.rfft(self.wet, size, axis=0) * np.fft.rfft(tail, size, axis=0)
        f = np.fft.rfftfreq(size, 1 / SR)[:, None]
        room = np.fft.irfft(spectrum / (1 + (f / 4200) ** 2) * (f / 300) ** 2 / (1 + (f / 300) ** 2), size, axis=0)
        return self.dry + room[: len(self.dry)] / np.sqrt((tail**2).sum() / 2)


def save_music(name: str, mix: Mix) -> None:
    """บีบยอดคลื่นนุ่ม ๆ ให้ดังสม่ำเสมอเมื่อฟังจากลำโพงมือถือ แล้วมนปลายแหลมแบบแผ่นเสียงเก่า"""
    audio = mix.render()
    audio = np.tanh(audio / np.abs(audio).max() * 2.6)
    f = np.fft.rfftfreq(len(audio), 1 / SR)[:, None]
    audio = np.fft.irfft(np.fft.rfft(audio, axis=0) / (1 + (f / 10_500) ** 4), len(audio), axis=0)
    audio /= np.abs(audio).max()
    n = len(audio)
    save(name, limit(np.concatenate([audio] * 3), 0.6)[n : 2 * n] if mix.loop else limit(audio, 0.6), 0.84)


def ranat(f: float, length: float = 0.55) -> np.ndarray:
    """ระนาด: ไม้ตีดังเป๊าะ เสียงสั้น โอเวอร์โทนห่างแบบแท่งไม้"""
    t = np.arange(seconds(length)) / SR
    tone = sum(a * np.sin(2 * np.pi * f * r * t) * np.exp(-t / d) for r, a, d in ((1, 1, 0.16), (3.93, 0.34, 0.045), (9.2, 0.12, 0.014)) if f * r < 20_000)
    knock = np.random.default_rng(int(f)).standard_normal(len(t)) * np.exp(-t / 0.0025) * 0.12
    return (tone + knock) * np.minimum(1, t / 0.0008)


def khim(f: float, length: float = 1.4) -> np.ndarray:
    """ขิม: สายโลหะตีด้วยไม้ เสียงใส หางยาว"""
    t = np.arange(seconds(length)) / SR
    out = np.zeros_like(t)
    for detune in (-0.0011, 0.0009):
        for k in range(1, 9):
            fk = f * (1 + detune) * k * np.sqrt(1 + 0.00035 * k * k)
            if fk < 18_000:
                out += np.sin(2 * np.pi * fk * t + k) * np.exp(-t * (1.6 + 0.9 * k)) / k**1.25
    return out * 0.5 * np.minimum(1, t / 0.001)


def bass(f: float, length: float = 0.55) -> np.ndarray:
    t = np.arange(seconds(length)) / SR
    tone = sum(np.sin(2 * np.pi * f * k * t) * np.exp(-t * (3.2 + 2.6 * k)) / k**1.1 for k in range(1, 7))
    return tone * np.minimum(1, t / 0.003) * np.minimum(1, (length - t) / 0.03)


def ching(is_open: bool) -> np.ndarray:
    """ฉิ่ง: เปิดกังวาน (ฉิ่ง) กับปิดสั้น (ฉับ)"""
    t = np.arange(seconds(1.1 if is_open else 0.12)) / SR
    decay = 0.36 if is_open else 0.022
    return sum(a * np.sin(2 * np.pi * f * t) * np.exp(-t / (decay * d)) for f, a, d in ((3180, 1, 1), (3202, 0.8, 0.9), (6120, 0.5, 0.5), (8950, 0.3, 0.3)))


def drum(low: float, high: float, decay: float, slap: float, seed: int) -> np.ndarray:
    t = np.arange(seconds(0.35)) / SR
    body = np.sin(2 * np.pi * (low * t + (high - low) * 0.025 * (1 - np.exp(-t / 0.025)))) * np.exp(-t / decay)
    return body + np.random.default_rng(seed).standard_normal(len(t)) * np.exp(-t / 0.004) * slap


def shaker(accent: bool) -> np.ndarray:
    t = np.arange(seconds(0.09)) / SR
    x = np.random.default_rng(81 + accent).standard_normal(len(t))
    x = np.diff(np.diff(x, prepend=0), prepend=0)
    return x * np.exp(-(((t - 0.018) / 0.014) ** 2)) * (0.30 if accent else 0.18)


def music_bed() -> None:
    """เพลงคลอ 8 ห้อง (20 วินาที) แต่งใหม่ บันไดเสียงห้าโน้ต วนต่อกันได้สนิท คลิปจะยาวเท่าไรก็ได้"""
    mix = Mix(8 * 4 * BEAT, loop=True)
    kick, tom, snap = drum(52, 128, 0.10, 0.05, 1), drum(118, 210, 0.085, 0.10, 2), drum(240, 420, 0.03, 0.55, 3)
    open_, closed = ching(True), ching(False)
    chords = [("G2", "D4 G4 B4"), ("E2", "B3 E4 G4"), ("C3", "E4 G4 C5"), ("D3", "D4 A4 D5")] * 2
    # ทำนองระนาด: (ตำแหน่งในห้องเป็นเขบ็ตสองชั้น 0-15, โน้ต)
    riff = [
        [(0, "B4"), (3, "D5"), (4, "E5"), (6, "D5"), (8, "G5"), (10, "E5"), (12, "D5"), (14, "B4")],
        [(0, "E5"), (2, "G5"), (3, "E5"), (6, "D5"), (8, "B4"), (11, "D5"), (12, "E5")],
        [(0, "G5"), (2, "E5"), (4, "G5"), (6, "A5"), (8, "G5"), (10, "E5"), (11, "D5"), (14, "E5")],
        [(0, "D5"), (2, "E5"), (4, "D5"), (6, "A4"), (8, "B4"), (10, "D5"), (12, "A4")],
        [(0, "D5"), (2, "G5"), (3, "A5"), (6, "B5"), (8, "A5"), (10, "G5"), (12, "E5"), (14, "D5")],
        [(0, "E5"), (3, "G5"), (4, "A5"), (6, "G5"), (8, "E5"), (10, "D5"), (12, "B4"), (14, "D5")],
        [(0, "E5"), (2, "D5"), (4, "E5"), (6, "G5"), (8, "A5"), (10, "G5"), (11, "E5"), (14, "G5")],
        [(0, "A5"), (2, "G5"), (3, "E5"), (6, "D5"), (8, "E5"), (10, "D5"), (12, "B4"), (14, "A4")],
    ]
    step = BEAT / 4
    for b, ((root, chord), notes) in enumerate(zip(chords, riff)):
        t0 = b * 4 * BEAT
        for s, name in notes:
            push = 0.012 if s % 4 == 3 else 0.0
            mix.add(ranat(hz(name)), t0 + s * step + push, 0.34 if s % 8 == 0 else 0.27, -0.22, 0.25)
            mix.add(ranat(hz(name) / 2), t0 + s * step + push + 0.007, 0.20, -0.30, 0.25)
        for s in (0, 6, 8, 14):
            mix.add(bass(hz(root) * (1.5 if s == 14 else 1)), t0 + s * step, 0.50 if s % 8 == 0 else 0.36, 0, 0.05)
        for i, name in enumerate(chord.split()):
            for s in (4, 12):
                mix.add(khim(hz(name)), t0 + s * step + i * 0.018, 0.15, 0.42, 0.35)
        for s, sound, level in ((0, kick, 0.75), (4, snap, 0.26), (7, tom, 0.22), (8, kick, 0.62), (10, kick, 0.34), (12, snap, 0.28), (15, tom, 0.26)):
            mix.add(sound, t0 + s * step, level, 0.08, 0.12)
        for s in range(0, 16, 2):
            mix.add(shaker(s % 4 == 2), t0 + s * step, 0.42, 0.5, 0.05)
        for beat in range(4):  # ฉิ่ง - ฉับ
            mix.add(closed if beat % 2 else open_, t0 + beat * BEAT, 0.050 if beat % 2 else 0.042, 0.3, 0.4)
    save_music("music_bed", mix)


if __name__ == "__main__":
    OUT.mkdir(parents=True, exist_ok=True)
    for make in (whoosh_fast, riser_whoosh, paper_rustle, paper_pop, thud_soft, click_tick, vintage_film_loop, music_bed):
        make()
